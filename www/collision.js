import * as THREE from 'three';

const CORNER_BITS = [
  [0, 0, 0], [0, 0, 1], [0, 1, 0], [0, 1, 1],
  [1, 0, 0], [1, 0, 1], [1, 1, 0], [1, 1, 1]
];
const rigidParts = new Set(['Torso_00', 'Head_01', 'Left Arm_02', 'Right Arm_03', 'Left Leg_04', 'Right Leg_05']);
const bodyPartNames = new Map([...rigidParts].map((name) => [name.replace(/[^a-z0-9]/gi, '').toLowerCase(), name]));

export function canonicalBodyPartName(name) {
  return bodyPartNames.get(String(name || '').replace(/[^a-z0-9]/gi, '').toLowerCase()) || null;
}

function skinnedMeshOf(model) {
  let found;
  model.traverse((child) => { if (child.isSkinnedMesh) found = child; });
  return found;
}

// Every vertex in this GLB has one skin weight of 1. Skin the bind-pose
// vertices first: the raw GLB positions are not where the visible body lands.
// Then store each body's bounds in its bone's local space for animation.
export function buildCharacterColliderTemplate(model) {
  model.updateMatrixWorld(true);
  const mesh = skinnedMeshOf(model);
  const positions = mesh.geometry.getAttribute('position');
  const skinIndices = mesh.geometry.getAttribute('skinIndex');
  const inverseBones = mesh.skeleton.bones.map((bone) => bone.matrixWorld.clone().invert());
  const bounds = new Map();
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    const boneIndex = skinIndices.getX(i);
    const name = canonicalBodyPartName(mesh.skeleton.bones[boneIndex].name);
    if (!name) continue;
    point.fromBufferAttribute(positions, i);
    mesh.applyBoneTransform(i, point);
    point.applyMatrix4(mesh.matrixWorld).applyMatrix4(inverseBones[boneIndex]);
    if (!bounds.has(name)) bounds.set(name, new THREE.Box3());
    bounds.get(name).expandByPoint(point);
  }
  return [...bounds].map(([name, box]) => ({ name, min: box.min.clone(), max: box.max.clone() }));
}

export function createCharacterColliders(model, template) {
  const mesh = skinnedMeshOf(model);
  return template.map(({ name, min, max }) => {
    const bone = mesh.skeleton.bones.find((item) => canonicalBodyPartName(item.name) === name);
    return { name, bone, min, max, corners: Array.from({ length: 8 }, () => new THREE.Vector3()), minY: 0, maxY: 0, centerX: 0, centerZ: 0 };
  });
}

export function updateCharacterColliders(model, parts) {
  model.updateMatrixWorld(true);
  for (const part of parts) {
    let sumX = 0;
    let sumZ = 0;
    part.minY = Infinity;
    part.maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      const [x, y, z] = CORNER_BITS[i];
      const corner = part.corners[i].set(x ? part.max.x : part.min.x, y ? part.max.y : part.min.y, z ? part.max.z : part.min.z).applyMatrix4(part.bone.matrixWorld);
      part.minY = Math.min(part.minY, corner.y);
      part.maxY = Math.max(part.maxY, corner.y);
      sumX += corner.x;
      sumZ += corner.z;
    }
    part.centerX = sumX / 8;
    part.centerZ = sumZ / 8;
  }
}

function projection(part, x, z) {
  let min = Infinity;
  let max = -Infinity;
  for (const corner of part.corners) {
    const value = corner.x * x + corner.z * z;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

// SAT on the horizontal projections of the two oriented 3D body parts.
// The returned vector is the shortest horizontal movement that separates them.
export function horizontalContact(a, b) {
  if (Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) <= 0.001) return null;
  let bestDepth = Infinity;
  let bestX = 0;
  let bestZ = 0;
  for (const part of [a, b]) {
    for (const end of [1, 2, 4]) {
      const edgeX = part.corners[end].x - part.corners[0].x;
      const edgeZ = part.corners[end].z - part.corners[0].z;
      const length = Math.hypot(edgeX, edgeZ);
      if (length < 0.0001) continue;
      const axisX = -edgeZ / length;
      const axisZ = edgeX / length;
      const one = projection(a, axisX, axisZ);
      const two = projection(b, axisX, axisZ);
      const positive = two.max - one.min;
      const negative = one.max - two.min;
      if (positive <= 0.001 || negative <= 0.001) return null;
      const direction = positive < negative ? 1 : -1;
      const depth = Math.min(positive, negative);
      if (depth < bestDepth) {
        bestDepth = depth;
        bestX = axisX * direction;
        bestZ = axisZ * direction;
      }
    }
  }
  return { x: bestX * (bestDepth + 0.002), z: bestZ * (bestDepth + 0.002), depth: bestDepth };
}

export function projectedPartsOverlap(a, b) {
  // Ignore height for a foot landing on the top of another body part.
  const savedMin = a.minY;
  const savedMax = a.maxY;
  a.minY = b.minY;
  a.maxY = b.maxY;
  const overlap = horizontalContact(a, b) !== null;
  a.minY = savedMin;
  a.maxY = savedMax;
  return overlap;
}
