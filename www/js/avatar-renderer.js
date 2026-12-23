import { loadNoobRig, loadR15Rig, THREE } from './roblox-rig.js';

const canvas = document.querySelector('#avatar-r6-render');
const fallback = document.querySelector('#avatar-main-render');
if (canvas && fallback) {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
    camera.position.set(0, 2.25, 10.7);
    camera.lookAt(0, 2.1, 0);
    scene.add(new THREE.HemisphereLight(0xeaf8ff, 0x665e43, 2));
    const keyLight = new THREE.DirectionalLight(0xfff2d8, 3.4);
    keyLight.position.set(-4, 7, 6);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x9bd6ff, 1.3);
    fillLight.position.set(4, 3, -3);
    scene.add(fillLight);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.35, 40),
      new THREE.MeshBasicMaterial({ color: 0x152535, transparent: true, opacity: 0.17, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    scene.add(shadow);

    const holder = new THREE.Group();
    scene.add(holder);
    let state = window.__avatarPreviewState || { rig: 'R6', scales: {} };
    let loadedRig = '';
    let rigRequest = 0;
    let turn = 0;
    let dragging = false;
    let lastPointerX = 0;
    let previousFrame = performance.now();

    async function loadSelectedRig() {
      const desiredRig = state.rig === 'R15' ? 'R15' : 'R6';
      if (desiredRig === loadedRig) return;
      const requestId = ++rigRequest;
      const nextModel = desiredRig === 'R15' ? await loadR15Rig() : await loadNoobRig();
      if (requestId !== rigRequest) return;
      holder.clear();
      holder.add(nextModel);
      loadedRig = desiredRig;
      renderer.render(scene, camera);
    }
    function applyState(nextState) {
      state = nextState || state;
      canvas.hidden = false;
      fallback.hidden = true;
      const preview = document.querySelector('#avatar-thumbnail-box');
      preview?.classList.toggle('r6-rendering', state.rig !== 'R15');
      preview?.classList.toggle('r15-rendering', state.rig === 'R15');
      const scales = state.scales || {};
      holder.scale.set((Number(scales.width) || 100) / 100, (Number(scales.height) || 100) / 100, (Number(scales.width) || 100) / 100);
      holder.rotation.y = turn + Math.PI;
      loadSelectedRig().catch((error) => console.warn('The selected avatar rig could not load.', error));
    }
    function resize() {
      if (canvas.hidden) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    }
    window.addEventListener('avatar-render:update', (event) => applyState(event.detail));
    canvas.addEventListener('pointerdown', (event) => {
      dragging = true;
      lastPointerX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      turn += (event.clientX - lastPointerX) * 0.012;
      lastPointerX = event.clientX;
      holder.rotation.y = turn + Math.PI;
      renderer.render(scene, camera);
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('pointercancel', () => { dragging = false; });
    new ResizeObserver(resize).observe(canvas.parentElement);
    applyState(state);
    resize();
    function frame(now) {
      const delta = Math.min(0.05, (now - previousFrame) / 1000);
      previousFrame = now;
      if (!dragging) {
        turn += delta * 0.16;
        holder.rotation.y = turn + Math.PI;
        renderer.render(scene, camera);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch (error) {
    console.warn('The 3D avatar preview could not load.', error);
    fallback.hidden = false;
    canvas.hidden = true;
  }
}
