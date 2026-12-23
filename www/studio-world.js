import { TERRAIN_LIMIT, TERRAIN_XZ_LIMIT, TERRAIN_Y_MIN, TERRAIN_Y_MAX, terrainMapFromCells, cellsFromTerrainMap, terrainCellCount } from './terrain.js';
import { PART_MATERIAL_NAMES } from './part-materials.js';
import { BODY_PARTS, normalizeAvatar } from './avatar-appearance.js';
import { normalizeInstances } from './studio-instances.js';
import { validUnionSources } from './solid-geometry.js';

export const SPAWN_DECAL_TEXTURE = 'data:image/png;base64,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';
export const BASEPLATE_TOP_Y = 0;
export const DECAL_FACES = ['Front', 'Back', 'Left', 'Right', 'Top', 'Bottom'];
export const validAssetId = value => typeof value === 'string' && /^lrpblxassetid:\/\/[0-9a-f-]{36}$/i.test(value);
const GEOMETRY_TYPES = new Set(['sphere', 'cylinder', 'wedge', 'cornerWedge', 'mesh']);

export function isInServerStorage(item, world) {
  const parents = new Map([...(world.parts || []), ...(world.models || []), ...(world.instances || [])].map(node => [node.id, node.parentId]));
  let parentId = item.parentId;
  const seen = new Set();
  while (parentId && !seen.has(parentId)) {
    if (parentId === 'serverstorage' || parentId === 'starterpack') return true;
    seen.add(parentId);
    parentId = parents.get(parentId);
  }
  return false;
}

export function newSpawnDecal() {
  return { id: crypto.randomUUID(), name: 'Decal', face: 'Top', texture: SPAWN_DECAL_TEXTURE };
}

export function newWorld() {
  return { version: 1, name: 'Game', description: '', skyColor: '#ffffff', baseplateEnabled: true, parts: [{
    id: crypto.randomUUID(), name: 'SpawnLocation', className: 'SpawnLocation', parentId: 'workspace',
    position: [0, BASEPLATE_TOP_Y + 0.5, 0], size: [6, 1, 6], rotation: [0, 0, 0],
    color: '#8bb8cf', material: 'Plastic', anchored: true, spawnDecalAdded: true, decals: [newSpawnDecal()]
  }], models: [], instances: [], terrain: [] };
}

export function normalizeWorld(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.parts) || input.parts.length > 2000) {
    throw new Error('This is not a Woahsim Studio game file.');
  }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 60) : 'Game';
  const description = typeof input.description === 'string' ? input.description.slice(0, 1000) : '';
  const skyColor = /^#[0-9a-f]{6}$/i.test(input.skyColor || '') ? input.skyColor.toLowerCase() : '#ffffff';
  const ids = new Set();
  const parts = input.parts.map((part, index) => {
    const arrays = [part?.position, part?.size, part?.rotation];
    if (!part || !arrays.every(array => Array.isArray(array) && array.length === 3) ||
        typeof part.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(part.color)) {
      throw new Error(`Part ${index + 1} is invalid.`);
    }
    const position = part.position.map(Number);
    const size = part.size.map(Number);
    const rotation = part.rotation.map(Number);
    if (!position.every(value => Number.isFinite(value) && Math.abs(value) <= 2000) ||
        !size.every(value => Number.isFinite(value) && value >= 0.2 && value <= 512) ||
        !rotation.every(value => Number.isFinite(value) && Math.abs(value) <= 3600)) {
      throw new Error(`Part ${index + 1} has invalid transform values.`);
    }
    const id = typeof part.id === 'string' && part.id.length <= 80 ? part.id : crypto.randomUUID();
    if (ids.has(id)) throw new Error('Place contains duplicate instance IDs.');
    ids.add(id);
    const originalDecals = part.decals ?? [];
    if (!Array.isArray(originalDecals) || originalDecals.length > 100) throw new Error(`Part ${index + 1} has invalid decals.`);
    const decals = [...originalDecals];
    if (part.className === 'SpawnLocation' && part.spawnDecalAdded !== true && !decals.some(decal => decal?.face === 'Top')) {
      decals.push(newSpawnDecal());
    }
    if (decals.length > 100) throw new Error(`Part ${index + 1} has too many decals.`);
    return {
      id,
      name: typeof part.name === 'string' ? part.name.slice(0, 60) : 'Part',
      className: ['SpawnLocation', 'UnionOperation'].includes(part.className) ? part.className : 'Part',
      parentId: typeof part.parentId === 'string' ? part.parentId : 'workspace',
      position, size, rotation,
      color: part.color.toLowerCase(),
      transparency: Number.isFinite(part.transparency) ? Math.max(0, Math.min(1, part.transparency)) : 0,
      material: PART_MATERIAL_NAMES.includes(part.material) ? part.material : 'Plastic',
      ...(GEOMETRY_TYPES.has(part.geometryType) ? { geometryType: part.geometryType } : {}),
      ...(typeof part.meshAssetId === 'string' && /^\d{1,20}$/.test(part.meshAssetId) ? { meshAssetId: part.meshAssetId } : {}),
      ...(part.localMesh === 'roblox_linked_sword.glb' ? { localMesh: part.localMesh } : {}),
      ...(typeof part.meshTextureAssetId === 'string' && /^\d{1,20}$/.test(part.meshTextureAssetId) ? { meshTextureAssetId: part.meshTextureAssetId } : {}),
      ...(Array.isArray(part.meshScale) && part.meshScale.length === 3 && part.meshScale.every(value => Number.isFinite(value) && Math.abs(value) <= 100)
        ? { meshScale: [...part.meshScale] } : {}),
      ...(Array.isArray(part.meshOffset) && part.meshOffset.length === 3 && part.meshOffset.every(value => Number.isFinite(value) && Math.abs(value) <= 200)
        ? { meshOffset: [...part.meshOffset] } : {}),
      anchored: part.anchored !== false,
      negate: part.negate === true,
      ...(part.className === 'UnionOperation' && validUnionSources(part.unionSources) ? { unionSources: part.unionSources.map(source => ({ ...source, position: [...source.position], size: [...source.size], rotation: [...source.rotation] })) } : {}),
      ...(BODY_PARTS.includes(part.characterBone) ? { characterBone: part.characterBone } : {}),
      spawnDecalAdded: part.className === 'SpawnLocation',
      decals: decals.map((decal, decalIndex) => {
        if (!decal || !DECAL_FACES.includes(decal.face) ||
            (decal.texture && decal.texture !== SPAWN_DECAL_TEXTURE && !validAssetId(decal.texture))) {
          throw new Error(`Decal ${decalIndex + 1} on part ${index + 1} is invalid.`);
        }
        const decalId = typeof decal.id === 'string' && decal.id.length <= 80 ? decal.id : crypto.randomUUID();
        if (ids.has(decalId)) throw new Error('Place contains duplicate instance IDs.');
        ids.add(decalId);
        return { id: decalId, name: typeof decal.name === 'string' ? decal.name.slice(0, 60) : 'Decal', face: decal.face, texture: decal.texture || '' };
      })
    };
  });
  const rawModels = input.models ?? [];
  if (!Array.isArray(rawModels) || rawModels.length > 250) throw new Error('Place has too many models.');
  const models = rawModels.map((raw, index) => {
    if (!raw || typeof raw.id !== 'string' || raw.id.length > 80 || ids.has(raw.id) || ['workspace', 'baseplate', 'serverstorage', 'starterpack', 'startergui', 'serverscriptservice', 'starterplayer', 'starterplayerscripts', 'startercharacterscripts'].includes(raw.id) ||
        typeof raw.name !== 'string' || raw.name.length > 60 || typeof raw.parentId !== 'string') throw new Error(`Model ${index + 1} is invalid.`);
    ids.add(raw.id);
    const model = { id: raw.id, name: raw.name || 'Model', className: 'Model', parentId: raw.parentId };
    if (raw.character) {
      const c = raw.character;
      const origin = Array.isArray(c.origin) && c.origin.length === 3 && c.origin.every(value => Number.isFinite(value) && Math.abs(value) <= 2000)
        ? [...c.origin] : [0, 0, 0];
      const clothing = Array.isArray(c.clothing) ? c.clothing.slice(0, 2).filter(item =>
        item && ['Shirt', 'Pants'].includes(item.type) &&
        typeof item.template === 'string' && item.template.length <= 2048 &&
        (!item.template || item.template.startsWith('https://') || /^\.?\/?[\w./-]+\.png$/.test(item.template))
      ).map(item => ({ id: typeof item.id === 'string' ? item.id.slice(0, 80) : crypto.randomUUID(), type: item.type, template: item.template })) : [];
      const faceImage = typeof c.face?.image === 'string' && c.face.image.length <= 2048 &&
        (!c.face.image || c.face.image.startsWith('https://') || validAssetId(c.face.image)) ? c.face.image : '';
      model.character = {
        username: typeof c.username === 'string' ? c.username.slice(0, 60) : '',
        origin, avatar: normalizeAvatar(c.avatar), anchored: c.anchored !== false,
        showNameTag: c.showNameTag !== false, animations: c.animations === true,
        clothing, face: { id: typeof c.face?.id === 'string' ? c.face.id.slice(0, 80) : crypto.randomUUID(), image: faceImage }
      };
    }
    return model;
  });
  const nodesById = new Map([...parts, ...models].map(item => [item.id, item]));
  for (const part of parts) {
    if (!['workspace', 'baseplate', 'serverstorage'].includes(part.parentId) && !nodesById.has(part.parentId) &&
        !(input.instances || []).some(item => item?.className === 'Tool' && item.id === part.parentId)) part.parentId = 'workspace';
  }
  for (const node of [...parts, ...models]) {
    if (node.className === 'Model' && !['workspace', 'baseplate', 'serverstorage'].includes(node.parentId) && nodesById.get(node.parentId)?.className !== 'Model') throw new Error(`${node.name} has an invalid parent.`);
    const visited = new Set([node.id]);
    let parent = nodesById.get(node.parentId);
    while (parent) {
      if (visited.has(parent.id)) throw new Error('Place contains an instance parenting cycle.');
      visited.add(parent.id);
      parent = nodesById.get(parent.parentId);
    }
  }
  const terrain = input.terrain ?? [];
  const materials = new Set(['grass', 'ground', 'rock', 'sand', 'slate', 'concrete', 'brick', 'woodplanks', 'glacier', 'snow', 'sandstone', 'mud', 'basalt', 'crackedlava', 'asphalt', 'cobblestone', 'ice', 'leafygrass', 'salt', 'limestone', 'pavement', 'water', 'granite', 'iron', 'aluminum', 'gold', 'woodplank', 'woodlog', 'gravel', 'cinderblock', 'mossystone', 'cement', 'redplastic', 'blueplastic']);
  if (!Array.isArray(terrain) || terrain.length > 100000) throw new Error('Terrain file has too many column records.');
  const occupied = new Set();
  const cells = terrain.map((cell, index) => {
    if (!Array.isArray(cell) || cell.length !== 4 || !materials.has(cell[3]) ||
        !cell.slice(0, 3).every(Number.isInteger)) throw new Error(`Terrain cell ${index + 1} is invalid.`);
    const [x, y, z, material] = cell;
    if (Math.abs(x) > TERRAIN_XZ_LIMIT || y < TERRAIN_Y_MIN || y > TERRAIN_Y_MAX || Math.abs(z) > TERRAIN_XZ_LIMIT) {
      throw new Error(`Terrain cell ${index + 1} is out of bounds.`);
    }
    const key = `${x},${y},${z}`;
    if (occupied.has(key)) throw new Error('Terrain contains overlapping cells.');
    occupied.add(key);
    return [x, y, z, material];
  });
  const columns = terrainMapFromCells(cells);
  if (terrainCellCount(columns) > TERRAIN_LIMIT) throw new Error('Terrain exceeds 10,000,000 cells.');
  const instances = normalizeInstances(input.instances, [...parts, ...models], ids);
  if (input.baseplateEnabled === false) {
    for (const item of [...parts, ...models, ...instances]) if (item.parentId === 'baseplate') item.parentId = 'workspace';
  }
  return { version: 1, name: name || 'Game', description, skyColor, baseplateEnabled: input.baseplateEnabled !== false, parts, models, instances, terrain: cellsFromTerrainMap(columns) };
}
