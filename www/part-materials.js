import * as THREE from 'three';

// Diffuse maps extracted from the archived 2016 Roblox desktop client.
const TEXTURES = {
  Wood: 'wood', WoodPlanks: 'woodplanks', Brick: 'brick', Concrete: 'concrete',
  Metal: 'metal', DiamondPlate: 'diamondplate', Grass: 'grass', Fabric: 'fabric',
  Marble: 'marble', CorrodedMetal: 'rust', Cobblestone: 'cobblestone',
  Pebble: 'pebble', Granite: 'granite', Sand: 'sand', Slate: 'slate'
};
export const PART_MATERIAL_NAMES = [
  'Plastic', 'SmoothPlastic', 'Wood', 'WoodPlanks', 'Brick', 'Concrete',
  'Metal', 'DiamondPlate', 'CorrodedMetal', 'Grass', 'Sand', 'Slate',
  'Cobblestone', 'Pebble', 'Granite', 'Marble', 'Fabric', 'Ice', 'Aluminum', 'Neon'
];
const textureCache = new Map();
const loader = new THREE.TextureLoader();

export function createPartMaterial(part) {
  const name = PART_MATERIAL_NAMES.includes(part.material) ? part.material : 'Plastic';
  const transparency = part.localMesh ? 1 : Math.max(0, Math.min(1, Number(part.transparency) || 0));
  const options = { color: part.color, transparent: transparency > 0, opacity: 1 - transparency, depthWrite: transparency < 1 };
  const file = TEXTURES[name];
  if (file) {
    if (!textureCache.has(file)) {
      const texture = loader.load(`assets/part-materials/${file}.webp`);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      textureCache.set(file, texture);
    }
    options.map = textureCache.get(file);
  }
  if (name === 'Neon') return new THREE.MeshBasicMaterial(options);
  if (name === 'SmoothPlastic') return new THREE.MeshPhongMaterial({ ...options, shininess: 55 });
  if (name === 'Ice') return new THREE.MeshPhongMaterial({ ...options, shininess: 95, transparent: true, opacity: 0.78 });
  if (name === 'Metal' || name === 'DiamondPlate' || name === 'CorrodedMetal' || name === 'Aluminum') {
    return new THREE.MeshPhongMaterial({ ...options, shininess: name === 'Aluminum' ? 90 : 42 });
  }
  return new THREE.MeshLambertMaterial(options);
}

export function setPartTextureScale(mesh, size) {
  const geometry = mesh.geometry;
  const shape = geometry.userData.partGeometryType;
  if (shape === 'mesh') return;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  let uv = geometry.getAttribute('uv');
  const tileSize = 8;
  if (uv && !geometry.userData.basePartUvs) geometry.userData.basePartUvs = new Float32Array(uv.array);
  const baseUvs = geometry.userData.basePartUvs;

  if (shape === 'sphere' && uv) {
    const around = Math.PI * (size[0] + size[2]) / 2 / tileSize;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, baseUvs[i * 2] * around, baseUvs[i * 2 + 1] * size[1] / tileSize);
  } else if (shape === 'cylinder' && uv && normal) {
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(normal.getX(i)) > 0.5) {
        uv.setXY(i, position.getY(i) * size[1] / tileSize, position.getZ(i) * size[2] / tileSize);
      } else {
        const around = Math.PI * (size[1] + size[2]) / 2 / tileSize;
        uv.setXY(i, baseUvs[i * 2] * around, baseUvs[i * 2 + 1] * size[0] / tileSize);
      }
    }
  } else {
    if (!uv) {
      uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
      geometry.setAttribute('uv', uv);
    }
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const nx = Math.abs(normal?.getX(i) || 0), ny = Math.abs(normal?.getY(i) || 0), nz = Math.abs(normal?.getZ(i) || 0);
      if (nx >= ny && nx >= nz) uv.setXY(i, z * size[2] / tileSize, y * size[1] / tileSize);
      else if (ny >= nz) uv.setXY(i, x * size[0] / tileSize, z * size[2] / tileSize);
      else uv.setXY(i, x * size[0] / tileSize, y * size[1] / tileSize);
    }
  }
  uv.needsUpdate = true;
}
