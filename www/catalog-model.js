import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASEBALL_CAP } from './catalog-data.js';

const sourcePromises = new Map();
const pngPreviews = new Map();

async function hatSource(item) {
  if (!sourcePromises.has(item.id)) {
    sourcePromises.set(item.id, new GLTFLoader().loadAsync(item.model).then(gltf => {
      const source = gltf.scene;
      if (item.id === 'shaggy') {
        // Shaggy's texture is effectively opaque (no fully transparent pixels),
        // but the GLB declares BLEND. That makes the layered hair surfaces sort
        // as a transparent object and show through one another on the avatar.
        source.traverse((object) => {
          if (!object.isMesh || !object.material) return;
          const makeOpaque = (material) => {
            material.transparent = false;
            material.depthWrite = true;
            material.needsUpdate = true;
            return material;
          };
          object.material = Array.isArray(object.material)
            ? object.material.map(makeOpaque)
            : makeOpaque(object.material);
        });
      }
      return source;
    }));
  }
  return sourcePromises.get(item.id);
}

export async function createNormalizedHat(item) {
  const source = (await hatSource(item)).clone(true);
  source.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(source);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const factor = 2.35 / Math.max(size.x, size.z);
  source.scale.setScalar(factor);
  source.position.copy(center).multiplyScalar(-factor);
  const pivot = new THREE.Group();
  pivot.add(source);
  return pivot;
}

export function createNormalizedCap() {
  return createNormalizedHat(BASEBALL_CAP);
}

export async function renderCapPreview(target, { interactive = false, item = BASEBALL_CAP, png = false } = {}) {
  const previewKey = `${item.id}:${target.clientWidth || 75}x${target.clientHeight || 75}`;
  if (png && pngPreviews.has(previewKey)) {
    const image = new Image();
    image.src = pngPreviews.get(previewKey);
    image.alt = `3D preview of ${item.name}`;
    target.replaceChildren(image);
    return;
  }
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd0d8e0, 2.1));
  const light = new THREE.DirectionalLight(0xffffff, 2.4);
  light.position.set(-4, 7, 7);
  scene.add(light);
  scene.add(await createNormalizedHat(item));

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(2.2, 1.5, 3.5);
  camera.lookAt(0, 0, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xffffff, 0);
  renderer.domElement.setAttribute('aria-label', `3D preview of ${item.name}`);
  if (png) {
    const width = Math.max(1, target.clientWidth || 75);
    const height = Math.max(1, target.clientHeight || 75);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    const image = new Image();
    image.src = renderer.domElement.toDataURL('image/png');
    image.alt = `3D preview of ${item.name}`;
    pngPreviews.set(previewKey, image.src);
    renderer.dispose();
    target.replaceChildren(image);
    return;
  }
  target.replaceChildren(renderer.domElement);
  const draw = () => renderer.render(scene, camera);
  const resize = () => {
    const width = Math.max(1, target.clientWidth);
    const height = Math.max(1, target.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(target);
  if (interactive) {
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 10;
    controls.addEventListener('change', draw);
    renderer.domElement.style.cursor = 'grab';
  } else {
    renderer.domElement.style.pointerEvents = 'none';
  }
  resize();
}
