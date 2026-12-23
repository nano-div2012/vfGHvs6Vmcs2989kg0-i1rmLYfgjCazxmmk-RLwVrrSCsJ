import * as THREE from 'three';
import { CSG } from 'https://esm.sh/three-csg-ts@3.1.13?external=three';

export function validUnionSources(value) {
  return Array.isArray(value) && value.length >= 1 && value.length <= 32 && value.some(item => !item.negate) && value.every(item =>
    item && typeof item.name === 'string' && item.name.length <= 60 &&
    /^#[0-9a-f]{6}$/i.test(item.color) && typeof item.material === 'string' &&
    ['position', 'size', 'rotation'].every(key => Array.isArray(item[key]) && item[key].length === 3 &&
      item[key].every(n => Number.isFinite(n) && Math.abs(n) <= 2000)) &&
    item.size.every(n => n >= 0.001 && n <= 2000));
}

export function createSolidGeometry(part) {
  if (part.className !== 'UnionOperation' || !validUnionSources(part.unionSources)) {
    if (part.geometryType === 'sphere') return new THREE.SphereGeometry(0.5, 24, 16);
    if (part.geometryType === 'cylinder') {
      const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
      geometry.rotateZ(Math.PI / 2);
      return geometry;
    }
    if (part.geometryType === 'wedge' || part.geometryType === 'cornerWedge') return wedgeGeometry(part.geometryType === 'cornerWedge');
    return new THREE.BoxGeometry(1, 1, 1);
  }
  let solid = null;
  for (const source of [...part.unionSources.filter(item => !item.negate), ...part.unionSources.filter(item => item.negate)]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    mesh.position.fromArray(source.position);
    mesh.scale.fromArray(source.size);
    mesh.rotation.set(...source.rotation.map(THREE.MathUtils.degToRad));
    mesh.updateMatrix();
    try {
      solid = solid ? source.negate ? CSG.subtract(solid, mesh) : CSG.union(solid, mesh) : mesh;
    } catch (error) { console.warn('Could not combine solid', error); }
  }
  const geometry = solid?.geometry?.clone() || new THREE.BoxGeometry(1, 1, 1);
  if (solid?.matrix) geometry.applyMatrix4(solid.matrix);
  return geometry;
}

export function createPartGeometry(part) {
  const geometry = createSolidGeometry(part);
  if (part.className !== 'UnionOperation') {
    const scale = Array.isArray(part.meshScale) ? part.meshScale : [1, 1, 1];
    const offset = Array.isArray(part.meshOffset) ? part.meshOffset : [0, 0, 0];
    geometry.scale(...scale.map(value => Number.isFinite(value) ? value : 1));
    geometry.translate(...offset.map(value => Number.isFinite(value) ? value : 0));
  }
  geometry.userData.partGeometryType = part.geometryType || (part.className === 'UnionOperation' ? 'union' : 'block');
  return geometry;
}

function wedgeGeometry(corner = false) {
  const geometry = new THREE.BufferGeometry();
  const vertices = [];
  const faces = corner
    ? [
      [[-.5,-.5,-.5],[.5,-.5,-.5],[-.5,-.5,.5]],
      [[-.5,-.5,-.5],[-.5,.5,-.5],[.5,-.5,-.5]],
      [[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,-.5]],
      [[.5,-.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5]]
    ]
    : [
      [[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]], [[-.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]],
      [[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]], [[-.5,-.5,-.5],[.5,.5,-.5],[.5,-.5,-.5]],
      [[.5,-.5,-.5],[.5,.5,-.5],[.5,-.5,.5]],
      [[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,-.5]],
      [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,-.5]], [[-.5,-.5,.5],[.5,.5,-.5],[-.5,.5,-.5]]
    ];
  for (const face of faces) for (const point of face) vertices.push(...point);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

export function makeUnion(parts) {
  const positives = parts.filter(part => !part.negate);
  if (!positives.length || parts.length < 2 || parts.length > 32) return null;
  const bounds = new THREE.Box3();
  for (const part of parts) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    mesh.position.fromArray(part.position);
    mesh.scale.fromArray(part.size);
    mesh.rotation.set(...part.rotation.map(THREE.MathUtils.degToRad));
    mesh.updateMatrixWorld();
    bounds.expandByObject(mesh);
    mesh.geometry.dispose();
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const first = positives[0];
  return {
    id: crypto.randomUUID(), name: parts.some(item => item.name === 'Handle') ? 'Handle' : 'Union', className: 'UnionOperation', parentId: first.parentId,
    position: center.toArray(), size: size.toArray(), rotation: [0, 0, 0], color: first.color,
    material: first.material, anchored: parts.every(part => part.anchored), decals: [],
    unionSources: parts.map(part => ({ name: part.name, position: part.position.map((n, i) => (n - center.toArray()[i]) / size.toArray()[i]),
      size: part.size.map((n, i) => n / size.toArray()[i]), rotation: [...part.rotation], color: part.color,
      material: part.material, negate: !!part.negate }))
  };
}

export function separateUnion(part) {
  if (part.className !== 'UnionOperation' || !validUnionSources(part.unionSources)) return [];
  const transform = new THREE.Euler(...part.rotation.map(THREE.MathUtils.degToRad));
  return part.unionSources.map(source => {
    const offset = new THREE.Vector3(...source.position.map((n, i) => n * part.size[i])).applyEuler(transform);
    return { id: crypto.randomUUID(), name: source.name || 'Part', className: 'Part', parentId: part.parentId,
      position: part.position.map((n, i) => n + offset.toArray()[i]),
      size: source.size.map((n, i) => n * part.size[i]),
      rotation: source.rotation.map((n, i) => n + part.rotation[i]), color: source.color,
      material: source.material, anchored: part.anchored, negate: !!source.negate, decals: [] };
  });
}
