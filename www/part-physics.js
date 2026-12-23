import * as CANNON from 'cannon-es';
import { addTerrainPhysicsBody } from './terrain-physics.js';

const STEP = 1 / 120;
const PART_SHAPE_GEOMETRIES = new Set(['sphere', 'cylinder', 'wedge', 'cornerWedge']);

function polyhedronShape(size, rawVertices, rawFaces) {
  const vertices = rawVertices.map(([x, y, z]) => new CANNON.Vec3(x * size[0], y * size[1], z * size[2]));
  const center = vertices.reduce((sum, vertex) => sum.vadd(vertex), new CANNON.Vec3()).scale(1 / vertices.length);
  const faces = rawFaces.map(face => {
    const [a, b, c] = face.map(index => vertices[index]);
    const normal = b.vsub(a).cross(c.vsub(a));
    const faceCenter = face.reduce((sum, index) => sum.vadd(vertices[index]), new CANNON.Vec3()).scale(1 / face.length);
    return normal.dot(faceCenter.vsub(center)) < 0 ? [...face].reverse() : face;
  });
  const centeredVertices = vertices.map(vertex => vertex.vsub(center));
  return { shape: new CANNON.ConvexPolyhedron({ vertices: centeredVertices, faces }), offset: center };
}

function createBallHull() {
  const t = (1 + Math.sqrt(5)) / 2;
  const vertices = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]]
    .map(([x, y, z]) => { const length = Math.hypot(x, y, z); return [x / length, y / length, z / length]; });
  let faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const midpoints = new Map();
  const midpoint = (a, b) => {
    const key = `${Math.min(a,b)}:${Math.max(a,b)}`;
    if (!midpoints.has(key)) {
      const one = vertices[a], two = vertices[b];
      const point = one.map((value, axis) => (value + two[axis]) / 2);
      const length = Math.hypot(...point);
      midpoints.set(key, vertices.push(point.map(value => value / length)) - 1);
    }
    return midpoints.get(key);
  };
  faces = faces.flatMap(([a, b, c]) => {
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]];
  });
  return { vertices, faces };
}
const BALL_HULL = createBallHull();
const WEDGE_HULL = {
  vertices: [[-.5,-.5,-.5],[.5,-.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[-.5,.5,-.5],[.5,.5,-.5]],
  faces: [[0,1,3,2],[0,4,5,1],[0,2,4],[1,5,3],[4,2,3,5]]
};
const CORNER_WEDGE_HULL = {
  vertices: [[-.5,-.5,-.5],[.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,-.5]],
  faces: [[0,1,2],[0,3,1],[0,2,3],[1,3,2]]
};

function createDynamicPartShape(part, size) {
  if (part.geometryType === 'sphere') {
    if (Math.max(...size) - Math.min(...size) < 0.001) return { shape: new CANNON.Sphere(size[0] / 2) };
    return polyhedronShape(size, BALL_HULL.vertices.map(([x,y,z]) => [x * 0.5, y * 0.5, z * 0.5]), BALL_HULL.faces);
  }
  if (part.geometryType === 'cylinder' && Math.abs(size[1] - size[2]) < 0.001) {
    const orientation = new CANNON.Quaternion();
    orientation.setFromEuler(0, 0, Math.PI / 2);
    return { shape: new CANNON.Cylinder(size[1] / 2, size[1] / 2, size[0], 24), orientation };
  }
  if (part.geometryType === 'cylinder') {
    const segments = 16;
    const vertices = [];
    for (const x of [-0.5, 0.5]) for (let i = 0; i < segments; i++) {
      const angle = i * Math.PI * 2 / segments;
      vertices.push([x, Math.cos(angle) * 0.5, Math.sin(angle) * 0.5]);
    }
    const faces = [Array.from({ length: segments }, (_, i) => i), Array.from({ length: segments }, (_, i) => segments + i)];
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      faces.push([i, next, segments + next, segments + i]);
    }
    return polyhedronShape(size, vertices, faces);
  }
  const hull = part.geometryType === 'cornerWedge' ? CORNER_WEDGE_HULL : WEDGE_HULL;
  return polyhedronShape(size, hull.vertices, hull.faces);
}

function partShapeFaces(part, mesh) {
  const geometry = mesh.geometry;
  const positions = geometry.getAttribute('position');
  if (!positions) return null;
  const sourceIndices = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: positions.count }, (_, i) => i);
  const vertices = [];
  const vertexIndices = new Map();
  const indexFor = sourceIndex => {
    const point = [positions.getX(sourceIndex) * part.size[0], positions.getY(sourceIndex) * part.size[1], positions.getZ(sourceIndex) * part.size[2]];
    const key = point.map(value => Math.round(value * 100000)).join(',');
    if (!vertexIndices.has(key)) {
      vertexIndices.set(key, vertices.length);
      vertices.push(new CANNON.Vec3(...point));
    }
    return vertexIndices.get(key);
  };
  const triangles = [];
  for (let i = 0; i + 2 < sourceIndices.length; i += 3) {
    const face = sourceIndices.slice(i, i + 3).map(indexFor);
    if (new Set(face).size === 3) triangles.push(face);
  }
  if (!vertices.length || !triangles.length) return null;
  const center = vertices.reduce((sum, vertex) => sum.vadd(vertex), new CANNON.Vec3()).scale(1 / vertices.length);
  const faces = [];
  const seen = new Set();
  for (let [a, b, c] of triangles) {
    const key = [a, b, c].sort((one, two) => one - two).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const one = vertices[a], two = vertices[b], three = vertices[c];
    const ab = two.vsub(one), ac = three.vsub(one);
    const normal = ab.cross(ac);
    if (normal.lengthSquared() < 1e-10) continue;
    const faceCenter = one.vadd(two).vadd(three).scale(1 / 3);
    if (normal.dot(faceCenter.vsub(center)) < 0) [b, c] = [c, b];
    faces.push([a, b, c]);
  }
  return faces.length ? { vertices, faces } : null;
}

export function createPartPhysics(items, terrainSurface, player, hasBaseplate = true) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -196.2, 0) });
  world.allowSleep = true;
  world.solver.iterations = 16;
  world.defaultContactMaterial.friction = 0.62;
  world.defaultContactMaterial.restitution = 0.08;

  if (hasBaseplate) {
    const floor = new CANNON.Body({ mass: 0, collisionFilterGroup: 1, collisionFilterMask: 2 });
    floor.position.set(0, -1, 0);
    floor.addShape(new CANNON.Box(new CANNON.Vec3(256, 1, 256)));
    world.addBody(floor);
  }

  addTerrainPhysicsBody(world, terrainSurface);

  function makeBody(item, previousBody = null) {
    const { part, mesh } = item;
    const size = part.size;
    const anchored = part.anchored !== false;
    const bodyPositionOffset = new CANNON.Vec3();
    const body = new CANNON.Body({
      mass: anchored ? 0 : Math.max(0.5, Math.min(5000, size[0] * size[1] * size[2] * 0.7)),
      collisionFilterGroup: anchored ? 1 : 2,
      collisionFilterMask: anchored ? 2 : 7,
      linearDamping: 0.05,
      angularDamping: 0.18
    });
    if (part.className === 'UnionOperation' && anchored) {
      const geometry = mesh.geometry;
      const positions = geometry.getAttribute('position');
      const vertices = [];
      for (let i = 0; i < positions.count; i++) vertices.push(positions.getX(i) * size[0], positions.getY(i) * size[1], positions.getZ(i) * size[2]);
      const indices = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: positions.count }, (_, i) => i);
      body.addShape(new CANNON.Trimesh(vertices, indices));
    } else if (PART_SHAPE_GEOMETRIES.has(part.geometryType)) {
      if (anchored) {
        const shape = partShapeFaces(part, mesh);
        if (shape) body.addShape(new CANNON.Trimesh(
          shape.vertices.flatMap(vertex => [vertex.x, vertex.y, vertex.z]), shape.faces.flat()));
        else body.addShape(new CANNON.Box(new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2)));
      } else {
        const collision = createDynamicPartShape(part, size);
        body.addShape(collision.shape, new CANNON.Vec3(), collision.orientation);
        if (collision.offset) bodyPositionOffset.copy(collision.offset);
      }
    } else body.addShape(new CANNON.Box(new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2)));
    body.quaternion.set(mesh.quaternion.x, mesh.quaternion.y, mesh.quaternion.z, mesh.quaternion.w);
    const rotatedOffset = body.quaternion.vmult(bodyPositionOffset);
    body.position.set(mesh.position.x + rotatedOffset.x, mesh.position.y + rotatedOffset.y, mesh.position.z + rotatedOffset.z);
    item.bodyPositionOffset = bodyPositionOffset;
    if (previousBody && !anchored) {
      body.velocity.copy(previousBody.velocity);
      body.angularVelocity.copy(previousBody.angularVelocity);
    }
    world.addBody(body);
    item.body = body;
  }

  for (const item of items) makeBody(item);

  function sync(item, changed = {}) {
    if (!item.body) return;
    if ('anchored' in changed || 'size' in changed) {
      const previousBody = item.body;
      world.removeBody(previousBody);
      makeBody(item, previousBody);
    } else if ('position' in changed) {
      const offset = item.body.quaternion.vmult(item.bodyPositionOffset || new CANNON.Vec3());
      item.body.position.set(item.mesh.position.x + offset.x, item.mesh.position.y + offset.y, item.mesh.position.z + offset.z);
      item.body.previousPosition.copy(item.body.position);
      item.body.interpolatedPosition.copy(item.body.position);
      item.body.velocity.set(0, 0, 0);
      item.body.angularVelocity.set(0, 0, 0);
      item.body.aabbNeedsUpdate = true;
      item.body.wakeUp();
    }
  }

  const character = new CANNON.Body({
    mass: 0,
    type: CANNON.Body.KINEMATIC,
    collisionFilterGroup: 4,
    collisionFilterMask: 2
  });
  character.addShape(new CANNON.Box(new CANNON.Vec3(0.78, 2.4, 0.78)));
  character.position.set(player.position.x, player.position.y + 2.4, player.position.z);
  world.addBody(character);
  const previousPlayer = { x: player.position.x, y: player.position.y, z: player.position.z };
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

  function update(dt, characterActive = true) {
    if (dt <= 0) return;
    character.collisionFilterMask = characterActive ? 2 : 0;
    character.velocity.set(
      clamp((player.position.x - previousPlayer.x) / dt, 25),
      clamp((player.position.y - previousPlayer.y) / dt, 75),
      clamp((player.position.z - previousPlayer.z) / dt, 25)
    );
    character.position.set(player.position.x, player.position.y + 2.4, player.position.z);
    world.step(STEP, Math.min(dt, 0.05), 6);
    character.position.set(player.position.x, player.position.y + 2.4, player.position.z);
    character.velocity.set(0, 0, 0);
    previousPlayer.x = player.position.x;
    previousPlayer.y = player.position.y;
    previousPlayer.z = player.position.z;
    for (const item of items) {
      if (item.part.anchored) continue;
      item.mesh.quaternion.copy(item.body.quaternion);
      const offset = item.body.quaternion.vmult(item.bodyPositionOffset || new CANNON.Vec3());
      item.mesh.position.set(item.body.position.x - offset.x, item.body.position.y - offset.y, item.body.position.z - offset.z);
      item.part.position[0] = item.body.position.x;
      item.part.position[1] = item.body.position.y;
      item.part.position[2] = item.body.position.z;
    }
  }
  return { update, sync, add: makeBody, remove(item) { if (item.body) { world.removeBody(item.body); item.body = null; } } };
}
