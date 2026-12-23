// Gameplay collision uses a steady upright shape. Animated avatar limbs are
// deliberately excluded so their changing poses cannot shove other players.
export const PLAYER_COLLISION_HEIGHT = 5.1;
export const PLAYER_SIDE_RADIUS = 1.55;
export const PLAYER_SUPPORT_RADIUS = 1.35;

export function resolvePlayerSideMotion(startX, startZ, targetX, targetZ, obstacles, radius = PLAYER_SIDE_RADIUS) {
  let x = startX;
  let z = startZ;
  let moveX = targetX - startX;
  let moveZ = targetZ - startZ;
  const padding = 0.001;

  // A moving or newly spawned player can already overlap us at the start of
  // the frame. Separate once using the steady centers before sweeping motion.
  for (const obstacle of obstacles) {
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius + padding) continue;
    const nx = distance > 0.0001 ? dx / distance : (Math.abs(moveX) > 0.0001 ? Math.sign(moveX) : 1);
    const nz = distance > 0.0001 ? dz / distance : 0;
    x = obstacle.x + nx * (radius + padding);
    z = obstacle.z + nz * (radius + padding);
  }

  // Sweep the desired movement against each player, then keep the tangent.
  // This prevents tunneling and lets a player slide along another avatar.
  for (let pass = 0; pass < 4; pass++) {
    const lengthSquared = moveX * moveX + moveZ * moveZ;
    if (lengthSquared < 1e-10) break;
    let first = null;
    for (const obstacle of obstacles) {
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      const toward = dx * moveX + dz * moveZ;
      if (toward >= 0) continue;
      const discriminant = toward * toward - lengthSquared * (dx * dx + dz * dz - radius * radius);
      if (discriminant < 0) continue;
      const time = (-toward - Math.sqrt(discriminant)) / lengthSquared;
      if (time >= 0 && time <= 1 && (!first || time < first.time)) first = { time, obstacle };
    }
    if (!first) {
      x += moveX;
      z += moveZ;
      break;
    }
    x += moveX * first.time;
    z += moveZ * first.time;
    const dx = x - first.obstacle.x;
    const dz = z - first.obstacle.z;
    const distance = Math.hypot(dx, dz) || 1;
    const nx = dx / distance;
    const nz = dz / distance;
    x += nx * padding;
    z += nz * padding;
    moveX *= 1 - first.time;
    moveZ *= 1 - first.time;
    const inward = Math.min(0, moveX * nx + moveZ * nz);
    moveX -= inward * nx;
    moveZ -= inward * nz;
  }
  return { x, z };
}
