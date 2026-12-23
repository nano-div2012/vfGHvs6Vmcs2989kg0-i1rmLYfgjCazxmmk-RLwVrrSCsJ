import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { canonicalBodyPartName, updateCharacterColliders } from './collision.js';
import { addTerrainPhysicsBody } from './terrain-physics.js';

const BODY_PARTS = [
  'Head_01', 'Torso_00', 'Left Arm_02',
  'Right Arm_03', 'Left Leg_04', 'Right Leg_05'
];
const STEP = 1 / 60;

function createPhysicsWorld(terrainSurface) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -196.2, 0) });
  world.allowSleep = true;
  world.solver.iterations = 18;

  const bodyMaterial = new CANNON.Material('avatar-parts');
  const floorMaterial = new CANNON.Material('baseplate');
  world.addContactMaterial(new CANNON.ContactMaterial(bodyMaterial, floorMaterial, {
    friction: 0.72,
    restitution: 0.16
  }));
  world.addContactMaterial(new CANNON.ContactMaterial(bodyMaterial, bodyMaterial, {
    friction: 0.56,
    restitution: 0.12
  }));

  const floor = new CANNON.Body({ mass: 0, material: floorMaterial });
  floor.position.set(0, -1, 0);
  floor.addShape(new CANNON.Box(new CANNON.Vec3(256, 1, 256)));
  world.addBody(floor);
  const terrain = addTerrainPhysicsBody(world, terrainSurface, floorMaterial, 1);
  return { world, bodyMaterial, floor, terrain };
}

// Freeze the skinned mesh at the instant of death. Each section keeps the
// position and rotation of its animated bone before physics takes over.
export function createCharacterDebris(model, scene, collisionTargets = [], terrainSurface = null) {
  let source;
  model.traverse((object) => { if (object.isSkinnedMesh) source = object; });
  if (!source) return [];
  model.updateWorldMatrix(true, true);
  // SkinnedMesh updates its bind inverse in updateMatrixWorld, so refresh it
  // after updating the full parent and bone hierarchy.
  source.updateMatrixWorld(true);

  const geometry = source.geometry;
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uvs = geometry.getAttribute('uv');
  const joints = geometry.getAttribute('skinIndex');
  const index = geometry.index;
  const frames = new Map();
  const framesByName = new Map();
  for (let i = 0; i < source.skeleton.bones.length; i++) {
    const bone = source.skeleton.bones[i];
    const name = canonicalBodyPartName(bone.name);
    if (!name) continue;
    const position = bone.getWorldPosition(new THREE.Vector3());
    const quaternion = bone.getWorldQuaternion(new THREE.Quaternion());
    const deformation = source.matrixWorld.clone()
      .multiply(source.bindMatrixInverse)
      .multiply(bone.matrixWorld)
      .multiply(source.skeleton.boneInverses[i])
      .multiply(source.bindMatrix);
    const frame = {
      name, position, quaternion,
      inverseQuaternion: quaternion.clone().invert(),
      deformation,
      normalMatrix: new THREE.Matrix3().getNormalMatrix(deformation)
    };
    frames.set(i, frame);
    framesByName.set(name, frame);
  }

  const posedPositions = new Array(positions.count);
  const posedNormals = new Array(positions.count);
  const partNames = new Array(positions.count);
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    const frame = frames.get(joints.getX(i));
    if (!frame) continue;
    partNames[i] = frame.name;
    point.fromBufferAttribute(positions, i).applyMatrix4(frame.deformation);
    posedPositions[i] = point.clone();
    if (normals) {
      normal.fromBufferAttribute(normals, i).applyMatrix3(frame.normalMatrix).normalize();
      posedNormals[i] = normal.clone();
    }
  }

  const sections = new Map(BODY_PARTS.map((name) => [name, { positions: [], normals: [], uvs: [] }]));
  const triangleCount = index ? index.count : positions.count;
  for (let i = 0; i + 2 < triangleCount; i += 3) {
    const vertices = [index ? index.getX(i) : i, index ? index.getX(i + 1) : i + 1, index ? index.getX(i + 2) : i + 2];
    const section = sections.get(partNames[vertices[0]]);
    if (!section) continue;
    const frame = framesByName.get(partNames[vertices[0]]);
    for (const vertex of vertices) {
      const p = point.copy(posedPositions[vertex]).sub(frame.position).applyQuaternion(frame.inverseQuaternion);
      section.positions.push(p.x, p.y, p.z);
      if (normals) {
        const n = normal.copy(posedNormals[vertex]).applyQuaternion(frame.inverseQuaternion).normalize();
        section.normals.push(n.x, n.y, n.z);
      }
      if (uvs) section.uvs.push(uvs.getX(vertex), uvs.getY(vertex));
    }
  }

  const { world, bodyMaterial, floor, terrain } = createPhysicsWorld(terrainSurface);
  const pieces = [];
  pieces.world = world;
  pieces.floor = floor;
  pieces.terrain = terrain;
  pieces.collisionProxies = [];
  for (const [name, data] of sections) {
    if (!data.positions.length) continue;
    const frame = framesByName.get(name);
    if (!frame) continue;
    const bounds = new THREE.Box3();
    for (let i = 0; i < data.positions.length; i += 3) {
      bounds.expandByPoint(point.set(data.positions[i], data.positions[i + 1], data.positions[i + 2]));
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    for (let i = 0; i < data.positions.length; i += 3) {
      data.positions[i] -= center.x;
      data.positions[i + 1] -= center.y;
      data.positions[i + 2] -= center.z;
    }

    const partGeometry = new THREE.BufferGeometry();
    partGeometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    if (normals) partGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
    else partGeometry.computeVertexNormals();
    if (uvs) partGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
    partGeometry.computeBoundingBox();
    const sourceMaterial = Array.isArray(source.material)
      ? source.material.find((item) => item.userData.avatarPart === name) || source.material[0]
      : source.material;
    const material = sourceMaterial.clone();
    // Detached pieces must not inherit the local character's camera fade shader.
    material.onBeforeCompile = THREE.Material.prototype.onBeforeCompile;
    material.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey;
    delete material.userData.localFadeUniform;
    material.transparent = false;
    material.depthWrite = true;
    material.needsUpdate = true;
    material.side = THREE.DoubleSide;
    material.flatShading = false;
    const mesh = new THREE.Mesh(partGeometry, material);
    mesh.name = name;
    mesh.position.copy(center).applyQuaternion(frame.quaternion).add(frame.position);
    mesh.quaternion.copy(frame.quaternion);
    mesh.castShadow = true;
    scene.add(mesh);

    const mass = Math.max(0.7, size.x * size.y * size.z);
    const body = new CANNON.Body({
      mass,
      material: bodyMaterial,
      linearDamping: 0.12,
      angularDamping: 0.32,
      allowSleep: true,
      sleepSpeedLimit: 0.18,
      sleepTimeLimit: 0.7
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(
      Math.max(0.05, size.x * 0.48),
      Math.max(0.05, size.y * 0.48),
      Math.max(0.05, size.z * 0.48)
    )));
    if (name === 'Head_01') {
      // The box can tip from real contacts, while strong damping helps it settle
      // instead of continuing to roll when it lands on a flat face.
      body.angularDamping = 0.88;
    }
    body.position.set(mesh.position.x, mesh.position.y, mesh.position.z);
    body.quaternion.set(frame.quaternion.x, frame.quaternion.y, frame.quaternion.z, frame.quaternion.w);
    world.addBody(body);
    pieces.push({ name, mesh, body });
  }

  const center = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  for (const target of collisionTargets) {
    if (!target?.group || !target.colliders?.length) continue;
    updateCharacterColliders(target.group, target.colliders);
    for (const part of target.colliders) {
      const halfExtents = new THREE.Vector3(
        (part.max.x - part.min.x) * 0.5,
        (part.max.y - part.min.y) * 0.5,
        (part.max.z - part.min.z) * 0.5
      );
      center.set(
        (part.max.x + part.min.x) * 0.5,
        (part.max.y + part.min.y) * 0.5,
        (part.max.z + part.min.z) * 0.5
      ).applyMatrix4(part.bone.matrixWorld);
      part.bone.getWorldScale(scale);
      halfExtents.multiply(scale).set(
        Math.max(0.04, halfExtents.x),
        Math.max(0.04, halfExtents.y),
        Math.max(0.04, halfExtents.z)
      );
      part.bone.getWorldQuaternion(quaternion);
      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        material: bodyMaterial
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(halfExtents.x, halfExtents.y, halfExtents.z)));
      body.position.set(center.x, center.y, center.z);
      body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
      world.addBody(body);
      pieces.collisionProxies.push({ target, part, body });
    }
  }

  const torso = pieces.find((piece) => piece.name === 'Torso_00')?.mesh.position || model.getWorldPosition(new THREE.Vector3());
  for (const [index, piece] of pieces.entries()) {
    const outward = piece.mesh.position.clone().sub(torso);
    outward.y = 0;
    if (outward.lengthSq() < 0.01) {
      const angle = index * 2.39996323;
      outward.set(Math.cos(angle), 0, Math.sin(angle));
    }
    outward.normalize();
    piece.body.velocity.set(outward.x * 2.7, piece.name === 'Head_01' ? 5 : 1.6, outward.z * 2.7);
    if (piece.name === 'Head_01') piece.body.angularVelocity.set(0, 0, 0);
    else piece.body.angularVelocity.set(outward.z * 1.8, 0.6, -outward.x * 1.8);
  }
  return pieces;
}

export function updateCharacterDebris(pieces, dt) {
  if (!pieces.world || dt <= 0) return;
  for (const { target, part, body } of pieces.collisionProxies || []) {
    updateCharacterColliders(target.group, target.colliders);
    const center = new THREE.Vector3(
      (part.max.x + part.min.x) * 0.5,
      (part.max.y + part.min.y) * 0.5,
      (part.max.z + part.min.z) * 0.5
    ).applyMatrix4(part.bone.matrixWorld);
    const previous = body.position.clone();
    body.position.set(center.x, center.y, center.z);
    body.velocity.set(
      (center.x - previous.x) / dt,
      (center.y - previous.y) / dt,
      (center.z - previous.z) / dt
    );
    const quaternion = part.bone.getWorldQuaternion(new THREE.Quaternion());
    body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    body.aabbNeedsUpdate = true;
  }
  if (pieces.collisionProxies?.length) pieces.world.broadphase.dirty = true;
  pieces.world.step(STEP, Math.min(dt, 1), 60);
  for (const piece of pieces) {
    const { body, mesh } = piece;
    const position = body.interpolatedPosition || body.position;
    const quaternion = body.interpolatedQuaternion || body.quaternion;
    mesh.position.set(position.x, position.y, position.z);
    mesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
  }
}

export function disposeCharacterDebris(pieces, scene) {
  for (const piece of pieces) {
    scene.remove(piece.mesh);
    piece.mesh.geometry.dispose();
    piece.mesh.material.dispose();
    pieces.world?.removeBody(piece.body);
  }
  for (const proxy of pieces.collisionProxies || []) {
    pieces.world?.removeBody(proxy.body);
  }
  if (pieces.collisionProxies) pieces.collisionProxies.length = 0;
  if (pieces.world && pieces.floor) pieces.world.removeBody(pieces.floor);
  if (pieces.world && pieces.terrain) pieces.world.removeBody(pieces.terrain);
}
