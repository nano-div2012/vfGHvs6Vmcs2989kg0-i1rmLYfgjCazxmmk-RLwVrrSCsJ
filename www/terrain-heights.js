function catmull(a, b, c, d, t) {
  const value = 0.5 * ((2 * b) + (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (-a + 3 * b - 3 * c + d) * t * t * t);
  return Math.min(Math.max(b, c), Math.max(Math.min(b, c), value));
}

export function terrainSurfaceHeight(columns, x, z) {
  if (!columns.size) return 0;
  const gx = x / 4 - 0.5;
  const gz = z / 4 - 0.5;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  let maximum = 0;
  const rows = [];
  for (let dz = -1; dz <= 2; dz++) {
    const samples = [];
    for (let dx = -1; dx <= 2; dx++) {
      const height = Math.max(0, columns.get(`${ix + dx},${iz + dz}`)?.top || 0);
      maximum = Math.max(maximum, height);
      samples.push(height);
    }
    rows.push(catmull(...samples, gx - ix));
  }
  return Math.min(maximum, Math.max(0, catmull(...rows, gz - iz)));
}

// The renderer makes two triangles per 2-stud square. Interpolate those same
// triangles for collision instead of sampling the smooth source curve again.
function vertexHeight(columns, x, z, cache) {
  if (!cache) return terrainSurfaceHeight(columns, x, z);
  const key = `${x},${z}`;
  if (!cache.has(key)) cache.set(key, terrainSurfaceHeight(columns, x, z));
  return cache.get(key);
}

export function terrainMeshHeight(columns, x, z, cache = null) {
  if (!columns.size) return 0;
  const x0 = Math.floor(x / 2) * 2, z0 = Math.floor(z / 2) * 2;
  const tx = (x - x0) / 2, tz = (z - z0) / 2;
  const a = vertexHeight(columns, x0, z0, cache);
  const b = vertexHeight(columns, x0 + 2, z0, cache);
  const c = vertexHeight(columns, x0 + 2, z0 + 2, cache);
  const d = vertexHeight(columns, x0, z0 + 2, cache);
  if (Math.max(a, b, c, d) < 0.03) return 0;
  return tx + tz <= 1
    ? a * (1 - tx - tz) + b * tx + d * tz
    : b * (1 - tz) + d * (1 - tx) + c * (tx + tz - 1);
}

export function terrainFootHeight(columns, x, z, radius = 0.72) {
  return terrainHeightInRect(columns, x - radius, x + radius, z - radius, z + radius);
}

export function terrainHeightInRect(columns, minX, maxX, minZ, maxZ) {
  if (!columns.size) return 0;
  let possibleMax = 0, confirmedMax = 0;
  for (let cx = Math.floor((minX - 14) / 4); cx <= Math.floor((maxX + 14) / 4); cx++) {
    for (let cz = Math.floor((minZ - 14) / 4); cz <= Math.floor((maxZ + 14) / 4); cz++) {
      const top = columns.get(`${cx},${cz}`)?.top || 0;
      possibleMax = Math.max(possibleMax, top);
      if (cx * 4 + 2 >= minX && cx * 4 + 2 <= maxX && cz * 4 + 2 >= minZ && cz * 4 + 2 <= maxZ) {
        confirmedMax = Math.max(confirmedMax, top);
      }
    }
  }
  if (possibleMax === confirmedMax) return confirmedMax;
  const cache = new Map();
  const sample = (x, z) => terrainMeshHeight(columns, x, z, cache);
  // Small parts sample every mesh vertex. Large parts also sample their edges
  // and the terrain column peaks, without doing a huge grid on every drag.
  const xCount = Math.max(0, Math.floor(maxX / 2) - Math.ceil(minX / 2) + 1);
  const zCount = Math.max(0, Math.floor(maxZ / 2) - Math.ceil(minZ / 2) + 1);
  const stride = xCount * zCount > 256 ? Math.ceil(Math.sqrt(xCount * zCount / 256)) : 1;
  const xs = [minX, maxX], zs = [minZ, maxZ];
  for (let x = Math.ceil(minX / 2) * 2; x < maxX; x += 2 * stride) xs.push(x);
  for (let z = Math.ceil(minZ / 2) * 2; z < maxZ; z += 2 * stride) zs.push(z);
  let top = 0;
  for (const x of xs) for (const z of zs) top = Math.max(top, sample(x, z));
  // Triangle diagonals can cross a part's boundary between grid vertices.
  for (const z of [minZ, maxZ]) {
    const diagonalOffset = 2 - (z - Math.floor(z / 2) * 2);
    for (let x = Math.floor(minX / 2) * 2; x <= maxX; x += 2) {
      const crossing = x + diagonalOffset;
      if (crossing >= minX && crossing <= maxX) top = Math.max(top, sample(crossing, z));
    }
  }
  for (const x of [minX, maxX]) {
    const diagonalOffset = 2 - (x - Math.floor(x / 2) * 2);
    for (let z = Math.floor(minZ / 2) * 2; z <= maxZ; z += 2) {
      const crossing = z + diagonalOffset;
      if (crossing >= minZ && crossing <= maxZ) top = Math.max(top, sample(x, crossing));
    }
  }
  if (stride > 1) {
    for (let x = Math.ceil(minX / 2) * 2; x < maxX; x += 2) {
      top = Math.max(top, sample(x, minZ), sample(x, maxZ));
    }
    for (let z = Math.ceil(minZ / 2) * 2; z < maxZ; z += 2) {
      top = Math.max(top, sample(minX, z), sample(maxX, z));
    }
    top = Math.max(top, confirmedMax);
  }
  return top;
}
