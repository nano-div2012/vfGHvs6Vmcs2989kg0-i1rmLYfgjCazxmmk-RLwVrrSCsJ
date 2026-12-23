import * as THREE from 'three';
import { terrainSurfaceHeight } from './terrain-heights.js';
export { terrainSurfaceHeight, terrainMeshHeight, terrainFootHeight, terrainHeightInRect } from './terrain-heights.js';

export const TERRAIN_CELL_SIZE = 4;
// Each saved entry is a filled column, not an individual hidden voxel.
export const TERRAIN_LIMIT = 10000000;
export const TERRAIN_XZ_LIMIT = 128;
export const TERRAIN_Y_MIN = -32;
export const TERRAIN_Y_MAX = 255;
export const TERRAIN_MATERIALS = {
  grass: 'grass-top', ground: 'ground', rock: 'rock', sand: 'sand-top',
  slate: 'slate', concrete: 'concrete-top', brick: 'brick',
  woodplanks: 'woodplanks', glacier: 'glacier-top', snow: 'snow',
  sandstone: 'sandstone-top', mud: 'mud', basalt: 'basalt',
  crackedlava: 'crackedlava', asphalt: 'asphalt-top',
  cobblestone: 'cobblestone-top', ice: 'ice-top',
  leafygrass: 'leafygrass-top', salt: 'salt-top',
  limestone: 'limestone-top', pavement: 'pavement-top',
  water: null,
  // Keep material names from the first editor readable in saved worlds.
  granite: 'rock', iron: 'concrete-top', aluminum: 'concrete-top',
  gold: 'sandstone-top', woodplank: 'woodplanks', woodlog: 'woodplanks', gravel: 'ground',
  cinderblock: 'concrete-top', mossystone: 'ground',
  cement: 'concrete-top', redplastic: 'brick', blueplastic: 'slate'
};

export const terrainKey = (x, z) => `${x},${z}`;
export function terrainMapFromCells(cells) {
  const map = new Map();
  for (const [x, y, z, material] of cells) {
    const key = terrainKey(x, z);
    const previous = map.get(key);
    // Older files stored individual voxels. Their visible top becomes the column.
    if (!previous || y >= previous.y) map.set(key, { y, material });
  }
  return map;
}
export function cellsFromTerrainMap(map) {
  return [...map].map(([key, column]) => {
    const [x, z] = key.split(',').map(Number);
    return [x, column.y, z, column.material];
  });
}
export function terrainCellCount(map) {
  let count = 0;
  for (const column of map.values()) count += Math.max(1, column.y + 1);
  return count;
}

export function terrainColumns(map) {
  const columns = new Map();
  for (const [key, column] of map) {
    if (column.material === 'water') continue;
    columns.set(key, { ...column, top: (column.y + 1) * 4 });
  }
  return columns;
}

function surfaceMaterial(columns, x, z) {
  const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
  const direct = columns.get(`${cx},${cz}`);
  if (direct) return direct.material;
  let closest = null;
  let distance = Infinity;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const candidate = columns.get(`${cx + dx},${cz + dz}`);
    if (!candidate) continue;
    const d = (x - (cx + dx + 0.5) * 4) ** 2 + (z - (cz + dz + 0.5) * 4) ** 2;
    if (d < distance) { closest = candidate; distance = d; }
  }
  return closest?.material || 'grass';
}

export function createTerrainRenderer(scene) {
  const group = new THREE.Group();
  group.name = 'Terrain';
  scene.add(group);
  const loader = new THREE.TextureLoader();
  const materials = Object.fromEntries(Object.entries(TERRAIN_MATERIALS).filter(([, tile]) => tile).map(([name, tile]) => {
    const texture = loader.load(`assets/terrain/${tile}.webp`);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return [name, new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide })];
  }));
  const waterMaterial = new THREE.MeshPhongMaterial({ color: '#4b95ad', transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, shininess: 80 });
  let columns = new Map();
  const chunks = new Map();
  const CHUNK_SIZE = 16;
  const chunkKey = (x, z) => `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;

  function removeChunk(key) {
    const chunk = chunks.get(key);
    if (!chunk) return;
    chunk.traverse(object => { if (object.isMesh) object.geometry.dispose(); });
    group.remove(chunk);
    chunks.delete(key);
  }

  function buildChunk(map, chunkX, chunkZ) {
    const chunk = new THREE.Group();
    const buffers = new Map();
    const heightCache = new Map();
    const height = (x, z) => {
      const key = `${x},${z}`;
      if (!heightCache.has(key)) heightCache.set(key, terrainSurfaceHeight(columns, x, z));
      return heightCache.get(key);
    };
    function vertex(buffer, x, z, y) {
      const slopeX = (height(x + 0.15, z) - height(x - 0.15, z)) / 0.3;
      const slopeZ = (height(x, z + 0.15) - height(x, z - 0.15)) / 0.3;
      const length = Math.hypot(slopeX, 1, slopeZ);
      buffer.position.push(x, y, z);
      buffer.normal.push(-slopeX / length, 1 / length, -slopeZ / length);
      buffer.uv.push(x / 4, z / 4);
    }
    for (let cellX = chunkX * CHUNK_SIZE; cellX < (chunkX + 1) * CHUNK_SIZE; cellX++) {
      for (let cellZ = chunkZ * CHUNK_SIZE; cellZ < (chunkZ + 1) * CHUNK_SIZE; cellZ++) {
      let nearby = false;
      for (let dx = -1; dx <= 1 && !nearby; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (columns.has(`${cellX + dx},${cellZ + dz}`)) { nearby = true; break; }
      }
      if (!nearby) continue;
      for (let sx = 0; sx < 2; sx++) for (let sz = 0; sz < 2; sz++) {
        const x0 = cellX * 4 + sx * 2, z0 = cellZ * 4 + sz * 2;
        const x1 = x0 + 2, z1 = z0 + 2;
        const a = height(x0, z0), b = height(x1, z0), c = height(x1, z1), d = height(x0, z1);
        if (Math.max(a, b, c, d) < 0.03) continue;
        const material = surfaceMaterial(columns, x0 + 1, z0 + 1);
        if (!buffers.has(material)) buffers.set(material, { position: [], normal: [], uv: [] });
        const buffer = buffers.get(material);
        vertex(buffer, x0, z0, a); vertex(buffer, x0, z1, d); vertex(buffer, x1, z0, b);
        vertex(buffer, x1, z0, b); vertex(buffer, x0, z1, d); vertex(buffer, x1, z1, c);
      }
      }
    }
    for (const [name, buffer] of buffers) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffer.position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffer.normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffer.uv, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, materials[name] || materials.grass);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      chunk.add(mesh);
    }
    const water = [];
    for (const [key, column] of map) {
      if (column.material !== 'water') continue;
      const [x, z] = key.split(',').map(Number);
      if (chunkKey(x, z) !== `${chunkX},${chunkZ}`) continue;
      const cx = x * 4, cz = z * 4, top = (column.y + 1) * 4;
      water.push(cx, top, cz, cx, top, cz + 4, cx + 4, top, cz,
        cx + 4, top, cz, cx, top, cz + 4, cx + 4, top, cz + 4);
    }
    if (water.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(water, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, waterMaterial);
      mesh.userData.water = true;
      chunk.add(mesh);
    }
    if (chunk.children.length) {
      const key = `${chunkX},${chunkZ}`;
      chunks.set(key, chunk);
      group.add(chunk);
    }
  }

  function rebuild(map, dirtyKeys = null) {
    const affected = new Set();
    if (!dirtyKeys) {
      for (const key of chunks.keys()) removeChunk(key);
      columns = terrainColumns(map);
      for (const key of columns.keys()) {
        const [x, z] = key.split(',').map(Number);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) affected.add(chunkKey(x + dx, z + dz));
      }
      for (const [key, column] of map) {
        if (column.material !== 'water') continue;
        const [x, z] = key.split(',').map(Number);
        affected.add(chunkKey(x, z));
      }
    } else {
      for (const key of dirtyKeys) {
        const [x, z] = key.split(',').map(Number);
        const column = map.get(key);
        if (column && column.material !== 'water') columns.set(key, { ...column, top: (column.y + 1) * 4 });
        else columns.delete(key);
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) affected.add(chunkKey(x + dx, z + dz));
      }
    }
    for (const key of affected) {
      removeChunk(key);
      const [x, z] = key.split(',').map(Number);
      buildChunk(map, x, z);
    }
  }
  return { group, rebuild, get columns() { return columns; } };
}
