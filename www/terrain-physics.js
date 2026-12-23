import * as CANNON from 'cannon-es';
import { terrainSurfaceHeight } from './terrain-heights.js';

// A heightfield can be shared by the separate part and character debris worlds.
export function createTerrainPhysicsSurface(columns) {
  if (!columns.size) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const key of columns.keys()) {
    const [x, z] = key.split(',').map(Number);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  minX--; minZ--; maxX += 2; maxZ += 2;
  const data = [];
  for (let x = minX * 4; x <= maxX * 4; x += 2) {
    const row = [];
    for (let z = maxZ * 4; z >= minZ * 4; z -= 2) row.push(terrainSurfaceHeight(columns, x, z));
    data.push(row);
  }
  return {
    shape: new CANNON.Heightfield(data, { elementSize: 2 }),
    position: new CANNON.Vec3(minX * 4, 0, maxZ * 4),
    quaternion: new CANNON.Quaternion().setFromEuler(-Math.PI / 2, 0, 0)
  };
}

export function addTerrainPhysicsBody(world, surface, material, collisionFilterMask = 2) {
  if (!surface) return null;
  const body = new CANNON.Body({ mass: 0, material, collisionFilterGroup: 1, collisionFilterMask });
  body.addShape(surface.shape);
  body.position.copy(surface.position);
  body.quaternion.copy(surface.quaternion);
  world.addBody(body);
  return body;
}
