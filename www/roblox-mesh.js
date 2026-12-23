import * as THREE from 'three';

const meshRequests = new Map();
const meshTextures = new Map();
const textureLoader = new THREE.TextureLoader();
const MAX_MESH_BYTES = 12 * 1024 * 1024;
const MAX_VERTICES = 250000;
const MAX_FACES = 350000;

export function robloxAssetId(value) {
  const source = String(value || '').trim();
  const match = source.match(/(?:rbxassetid:\/\/|[?&]id=|^)(\d{1,20})(?:$|[&#])/i) ||
    source.match(/(?:rbxassetid:\/\/|[?&]id=|^)(\d{1,20})$/i);
  return match?.[1] || '';
}

function checkedCount(count, maximum, label) {
  if (!Number.isInteger(count) || count < 1 || count > maximum) throw new Error(`Roblox mesh has an invalid ${label} count.`);
  return count;
}

function normalizeGeometry(geometry) {
  const position = geometry.getAttribute('position');
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (!position?.count || !bounds || !Number.isFinite(bounds.min.x)) throw new Error('Roblox mesh has no usable vertices.');
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const axes = [size.x || 1, size.y || 1, size.z || 1];
  const normal = geometry.getAttribute('normal');
  for (let index = 0; index < position.count; index++) {
    const x = (position.getX(index) - center.x) / axes[0];
    const y = (position.getY(index) - center.y) / axes[1];
    const z = (position.getZ(index) - center.z) / axes[2];
    position.setXYZ(index, x, y, z);
    if (normal) {
      const vector = new THREE.Vector3(normal.getX(index) * axes[0], normal.getY(index) * axes[1], normal.getZ(index) * axes[2]).normalize();
      normal.setXYZ(index, vector.x, vector.y, vector.z);
    }
  }
  position.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
  else geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function parseAsciiMesh(bytes, version, offset) {
  const source = new TextDecoder().decode(bytes.subarray(offset));
  const lines = source.split(/\r?\n/);
  const faceCount = checkedCount(Number.parseInt(lines[0], 10), MAX_FACES, 'face');
  const vectors = [...source.matchAll(/\[([^\]]+)\]/g)].map(match => match[1].split(',').map(Number));
  if (vectors.length !== faceCount * 9 || vectors.some(vector => vector.length !== 3 || vector.some(value => !Number.isFinite(value))))
    throw new Error('Roblox mesh has invalid ASCII vertex data.');
  const positions = [], normals = [], uvs = [];
  const scale = version === '1.00' ? 0.5 : 1;
  for (let index = 0; index < vectors.length; index += 3) {
    const vertex = vectors[index], normal = vectors[index + 1], uv = vectors[index + 2];
    positions.push(vertex[0] * scale, vertex[1] * scale, vertex[2] * scale);
    normals.push(...normal);
    uvs.push(uv[0], version === '1.00' ? 1 - uv[1] : uv[1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return normalizeGeometry(geometry);
}

export function parseRobloxMesh(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!bytes.byteLength || bytes.byteLength > MAX_MESH_BYTES) throw new Error('Roblox mesh file is empty or too large.');
  const headerText = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 64)));
  const headerMatch = headerText.match(/^version (1\.\d\d|2\.\d\d|3\.\d\d|4\.\d\d|5\.\d\d)\r?\n/);
  if (!headerMatch) throw new Error('Roblox returned an unsupported mesh format.');
  const version = headerMatch[1];
  const offset = headerMatch[0].length;
  if (version === '1.00' || version === '1.01') return parseAsciiMesh(bytes, version, offset);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const readU16 = at => view.getUint16(at, true);
  const readU32 = at => view.getUint32(at, true);
  const headerSize = version.startsWith('2.') ? 12 : version.startsWith('3.') ? 16 : version.startsWith('4.') ? 24 : 32;
  if (offset + headerSize > bytes.length || readU16(offset) !== headerSize) throw new Error('Roblox mesh header is invalid.');
  const vertexStride = version.startsWith('4.') || version.startsWith('5.') ? 40 : bytes[offset + 2];
  const faceStride = version.startsWith('4.') || version.startsWith('5.') ? 12 : bytes[offset + 3];
  const vertexCount = checkedCount(readU32(offset + (version.startsWith('3.') ? 8 : version.startsWith('2.') ? 4 : 4)), MAX_VERTICES, 'vertex');
  const faceCount = checkedCount(readU32(offset + (version.startsWith('3.') ? 12 : 8)), MAX_FACES, 'face');
  const lodCount = version.startsWith('2.') ? 0 : version.startsWith('3.') ? readU16(offset + 6) : readU16(offset + 12);
  const boneCount = version.startsWith('4.') || version.startsWith('5.') ? readU16(offset + 14) : 0;
  const boneNamesSize = version.startsWith('4.') || version.startsWith('5.') ? readU32(offset + 16) : 0;
  const subsetCount = version.startsWith('4.') || version.startsWith('5.') ? readU16(offset + 20) : 0;
  if (![36, 40].includes(vertexStride) || faceStride !== 12) throw new Error('Roblox mesh uses an unsupported vertex layout.');
  let cursor = offset + headerSize;
  const vertexBytes = vertexCount * vertexStride;
  const faceBytes = faceCount * faceStride;
  if (cursor + vertexBytes + faceBytes + lodCount * 4 > bytes.length) throw new Error('Roblox mesh data is truncated.');
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  for (let index = 0; index < vertexCount; index++) {
    const start = cursor + index * vertexStride;
    for (let axis = 0; axis < 3; axis++) {
      const value = view.getFloat32(start + axis * 4, true);
      const normal = view.getFloat32(start + 12 + axis * 4, true);
      if (!Number.isFinite(value) || !Number.isFinite(normal)) throw new Error('Roblox mesh contains invalid vertex data.');
      positions[index * 3 + axis] = value;
      normals[index * 3 + axis] = normal;
    }
    uvs[index * 2] = view.getFloat32(start + 24, true);
    uvs[index * 2 + 1] = view.getFloat32(start + 28, true);
  }
  cursor += vertexBytes;
  const indices = new Uint32Array(faceCount * 3);
  for (let index = 0; index < faceCount * 3; index++) {
    const vertexIndex = readU32(cursor + index * 4);
    if (vertexIndex >= vertexCount) throw new Error('Roblox mesh contains an invalid face.');
    indices[index] = vertexIndex;
  }
  cursor += faceBytes;
  let renderFaceCount = faceCount;
  if (lodCount) {
    const lods = Array.from({ length: lodCount }, (_, index) => readU32(cursor + index * 4));
    const firstLodFaces = lods.length > 1 ? lods[1] : faceCount;
    if (firstLodFaces > 0 && firstLodFaces <= faceCount) renderFaceCount = firstLodFaces;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0, renderFaceCount * 3), 1));
  return normalizeGeometry(geometry);
}

export function prepareImportedMeshGeometry(geometry, part) {
  const scale = Array.isArray(part.meshScale) ? part.meshScale : [1, 1, 1];
  const offset = Array.isArray(part.meshOffset) ? part.meshOffset : [0, 0, 0];
  geometry.scale(...scale.map(value => Number.isFinite(value) ? value : 1));
  geometry.translate(...offset.map(value => Number.isFinite(value) ? value : 0));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

let linkedSwordScene;
function loadLinkedSword() {
  linkedSwordScene ||= import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) =>
    new GLTFLoader().loadAsync('./roblox_linked_sword.glb').then(gltf => gltf.scene));
  return linkedSwordScene;
}

export function populateRobloxMesh(mesh, part, isCurrent = () => true) {
  if (part.localMesh === 'roblox_linked_sword.glb') {
    mesh.material.transparent = true;
    mesh.material.opacity = 0;
    mesh.material.depthWrite = false;
    loadLinkedSword().then(scene => {
      if (!isCurrent()) return;
      const visual = scene.clone(true);
      visual.traverse(object => {
        if (!object.isMesh) return;
        object.geometry = object.geometry.clone();
        object.geometry.computeVertexNormals();
        object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
        object.castShadow = true;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          material.transparent = (part.transparency || 0) > 0;
          material.opacity = 1 - (part.transparency || 0);
          material.depthWrite = (part.transparency || 0) < 1;
        }
      });
      mesh.add(visual);
    }).catch(error => console.warn('Could not load Linked Sword mesh:', error));
    return;
  }
  if (part.meshTextureAssetId) {
    const id = robloxAssetId(part.meshTextureAssetId);
    if (id) {
      if (!meshTextures.has(id)) {
        const texture = textureLoader.load(`/api/roblox-image/${id}`, undefined, undefined, error => {
          console.warn(`Could not load Roblox mesh texture ${id}:`, error?.message || 'image unavailable');
          meshTextures.delete(id);
        });
        texture.colorSpace = THREE.SRGBColorSpace;
        meshTextures.set(id, texture);
      }
      mesh.material.map = meshTextures.get(id);
      mesh.material.needsUpdate = true;
    }
  }
  if (part.meshAssetId) {
    loadRobloxMeshGeometry(part.meshAssetId).then(geometry => {
      if (!isCurrent() || !mesh.parent) {
        geometry.dispose();
        return;
      }
      mesh.geometry.dispose();
      mesh.geometry = prepareImportedMeshGeometry(geometry, part);
    }).catch(error => console.warn(`Could not load Roblox mesh ${part.meshAssetId}:`, error.message));
  }
}

export async function loadRobloxMeshGeometry(assetId) {
  const id = robloxAssetId(assetId);
  if (!id) throw new Error('Mesh asset ID is missing or invalid.');
  if (!meshRequests.has(id)) {
    const request = fetch(`/api/roblox-mesh/${id}`).then(async response => {
      if (!response.ok) throw new Error(`Roblox mesh ${id} could not be loaded (${response.status}).`);
      const bytes = await response.arrayBuffer();
      return parseRobloxMesh(bytes);
    }).catch(error => {
      meshRequests.delete(id);
      throw error;
    });
    meshRequests.set(id, request);
  }
  return (await meshRequests.get(id)).clone();
}
