import * as THREE from 'three';
import { createPartMaterial } from './part-materials.js';
import { createPartGeometry } from './solid-geometry.js';
import { applyDecals } from './decals.js';
import { populateRobloxMesh } from './roblox-mesh.js';

export function createToolVisual(handle, parts) {
  const group = new THREE.Group();
  const handleRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(...handle.rotation.map(THREE.MathUtils.degToRad)));
  const handleFrame = new THREE.Matrix4().compose(new THREE.Vector3(...handle.position), handleRotation, new THREE.Vector3(1, 1, 1));
  const inverseHandle = handleFrame.invert();
  for (const part of parts) {
    if (part.negate) continue;
    const mesh = new THREE.Mesh(createPartGeometry(part), createPartMaterial(part));
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation.map(THREE.MathUtils.degToRad)));
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(...part.position), rotation, new THREE.Vector3(...part.size));
    frame.premultiply(inverseHandle);
    frame.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    applyDecals(mesh, part);
    group.add(mesh);
    populateRobloxMesh(mesh, part);
  }
  return group;
}
