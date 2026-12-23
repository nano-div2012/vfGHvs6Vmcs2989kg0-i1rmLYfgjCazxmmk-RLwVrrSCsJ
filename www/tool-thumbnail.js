import * as THREE from 'three';
import { createToolVisual } from './tool-visual.js';

export function makeToolThumbnails(entries) {
  const images = new Map();
  const candidates = entries.filter(entry => entry.handle && !entry.tool.image && !entry.tool.linkedSword);
  if (!candidates.length) return images;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(96, 96);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6a6a6a, 2.5));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(-4, 8, 6);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
    for (const entry of candidates) {
      const visual = createToolVisual(entry.handle, entry.parts);
      scene.add(visual);
      const bounds = new THREE.Box3().setFromObject(visual);
      if (!bounds.isEmpty()) {
        const center = bounds.getCenter(new THREE.Vector3());
        const longest = Math.max(0.5, ...bounds.getSize(new THREE.Vector3()).toArray());
        camera.position.copy(center).add(new THREE.Vector3(1.3, 0.9, 1.5).normalize().multiplyScalar(longest * 1.9));
        camera.lookAt(center);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        images.set(entry.tool.id, renderer.domElement.toDataURL('image/png'));
      }
      scene.remove(visual);
      visual.traverse(object => { if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); } });
    }
  } catch (error) { console.warn('Tool thumbnail unavailable', error); }
  finally { renderer?.dispose(); renderer?.forceContextLoss(); }
  return images;
}
