import * as THREE from 'three';

// Roblox classic clothing uses a 585 × 559 image. These are the colored
// panels in the shirt and pants guides, in image pixel coordinates.
const WIDTH = 585;
const HEIGHT = 559;
const TORSO = {
  top: [231, 8, 128, 64],
  left: [165, 74, 64, 128],
  front: [231, 74, 128, 128],
  right: [361, 74, 64, 128],
  back: [427, 74, 128, 128],
  bottom: [231, 204, 128, 64]
};
const LEFT_LIMB = {
  top: [217, 289, 64, 64],
  right: [19, 355, 64, 128],
  back: [85, 355, 64, 128],
  left: [151, 355, 64, 128],
  front: [217, 355, 64, 128],
  bottom: [217, 484, 64, 64]
};
const RIGHT_LIMB = {
  top: [308, 289, 64, 64],
  front: [308, 355, 64, 128],
  right: [373, 355, 64, 128],
  back: [439, 355, 64, 128],
  left: [505, 355, 64, 128],
  bottom: [308, 484, 64, 64]
};
const PANELS = [null, TORSO, LEFT_LIMB, RIGHT_LIMB, LEFT_LIMB, RIGHT_LIMB];

function clamp01(value) { return Math.min(1, Math.max(0, value)); }

function faceOf(a, b, c) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const normal = ab.cross(ac);
  const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
  if (y >= x && y >= z) return normal.y >= 0 ? 'top' : 'bottom';
  if (x >= z) return normal.x >= 0 ? 'right' : 'left';
  return normal.z >= 0 ? 'front' : 'back';
}

function coordinates(face, p, min, max) {
  const along = (value, a, b) => clamp01((value - a) / (b - a || 1));
  const x = along(p.x, min.x, max.x);
  const y = along(p.y, min.y, max.y);
  const z = along(p.z, min.z, max.z);
  if (face === 'front') return [x, 1 - y];
  if (face === 'back') return [1 - x, 1 - y];
  if (face === 'right') return [1 - z, 1 - y];
  if (face === 'left') return [z, 1 - y];
  if (face === 'top') return [x, z];
  return [x, 1 - z];
}

export function mapClassicClothingUvs(geometry) {
  const result = geometry.toNonIndexed();
  const position = result.getAttribute('position');
  const uv = result.getAttribute('uv');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const group of result.groups) {
    const panel = PANELS[group.materialIndex];
    if (!panel) continue; // Keep the head's original UVs for its face decal.
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (let i = group.start; i < group.start + group.count; i++) {
      a.fromBufferAttribute(position, i);
      min.min(a);
      max.max(a);
    }
    for (let i = group.start; i < group.start + group.count; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      const face = faceOf(a, b, c);
      const [left, top, width, height] = panel[face];
      for (let j = i; j < i + 3; j++) {
        a.fromBufferAttribute(position, j);
        const [u, v] = coordinates(face, a, min, max);
        uv.setXY(j, (left + u * width) / WIDTH, (top + v * height) / HEIGHT);
      }
    }
  }
  uv.needsUpdate = true;
  return result;
}

export function makeClothingTexture(color, shirt, pants, part) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Only one garment covers each part, so transparent template pixels
  // always reveal the selected body color beneath them.
  const garment = part === 'Torso_00' ? shirt || pants : part.includes('Arm') ? shirt : pants;
  if (garment) ctx.drawImage(garment, 0, 0, WIDTH, HEIGHT);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}
