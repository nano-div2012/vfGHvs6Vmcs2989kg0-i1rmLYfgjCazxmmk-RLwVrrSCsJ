import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createToolVisual } from './tool-visual.js';
import { HOLD_ARM_ROTATION } from './tool-pose.js';
import { DEFAULT_AVATAR, applyAvatarAppearance } from './avatar-appearance.js';

export function createToolGripEditor(dialog, loadTemplate) {
  const viewport = dialog.querySelector('#tool-grip-viewport');
  const values = dialog.querySelector('#tool-grip-values');
  let editor = null;
  function close(save) {
    if (!editor) return;
    if (save) {
      editor.tool.gripPosition = editor.grip.position.toArray().map(n => Math.round(THREE.MathUtils.clamp(n, -360, 360) * 100) / 100);
      editor.tool.gripRotation = editor.grip.rotation.toArray().slice(0, 3).map(n => Math.round(THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(n) + 180, 360) * 10) / 10 - 180);
      editor.handle.size = [...editor.size];
      dialog.dispatchEvent(new CustomEvent('tool-grip-saved', { detail: { handle: editor.handle } }));
    }
    cancelAnimationFrame(editor.frame);
    editor.controls.dispose();
    editor.orbit.dispose();
    editor.visual.traverse(object => { if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); } });
    editor.floor.geometry.dispose();
    editor.floor.material.dispose();
    editor.floorTexture.dispose();
    editor.model.traverse(object => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    editor.renderer.dispose();
    viewport.replaceChildren();
    editor = null;
    dialog.close();
  }
  dialog.querySelector('#tool-grip-close').addEventListener('click', () => close(false));
  dialog.querySelector('#tool-grip-cancel').addEventListener('click', () => close(false));
  dialog.querySelector('#tool-grip-save').addEventListener('click', () => close(true));
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(false); });
  for (const [id, mode] of [['tool-grip-move', 'translate'], ['tool-grip-rotate', 'rotate']]) {
    dialog.querySelector(`#${id}`).addEventListener('click', () => {
      if (!editor) return;
      editor.controls.setMode(mode);
      dialog.querySelector('#tool-grip-move').classList.toggle('active', mode === 'translate');
      dialog.querySelector('#tool-grip-rotate').classList.toggle('active', mode === 'rotate');
    });
  }
  async function open(tool, handle, parts) {
    if (editor) close(false);
    const { template } = await loadTemplate();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#b5d8ec');
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb1a9a2, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-7, 12, 8);
    scene.add(sun);
    const floorTexture = new THREE.TextureLoader().load('data:image/png;base64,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');
    floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(12, 12);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 1, 24), new THREE.MeshLambertMaterial({ color: '#bdb4bd', map: floorTexture }));
    floor.position.y = -0.5;
    scene.add(floor);
    const model = cloneSkeleton(template);
    model.traverse(object => {
      if (!object.isMesh) return;
      object.material = Array.isArray(object.material) ? object.material.map(material => material.clone()) : object.material.clone();
    });
    await applyAvatarAppearance(model, DEFAULT_AVATAR);
    scene.add(model);
    let arm;
    model.traverse(object => { if (object.name === 'Right Arm_03') arm = object; });
    if (!arm) throw new Error('Character right arm is unavailable');
    arm.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...HOLD_ARM_ROTATION)));
    const grip = new THREE.Group();
    grip.position.fromArray(tool.gripPosition || [0, 1.1, 0]);
    grip.rotation.set(...(tool.gripRotation || [0, 0, 0]).map(THREE.MathUtils.degToRad));
    const visual = createToolVisual(handle, parts);
    grip.add(visual);
    const sizeInputs = [...dialog.querySelectorAll('#tool-grip-size input')];
    const originalSize = [...handle.size];
    const size = [...originalSize];
    sizeInputs.forEach((input, axis) => {
      input.value = size[axis];
      input.oninput = () => {
        const value = Number(input.value);
        if (!Number.isFinite(value) || value < .2 || value > 512) return;
        size[axis] = value;
        visual.scale.set(...size.map((n, index) => n / originalSize[index]));
      };
    });
    arm.add(grip);
    const width = viewport.clientWidth || 520, height = viewport.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 100);
    camera.position.set(9, 7, 11);
    camera.lookAt(0, 3, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    viewport.append(renderer.domElement);
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(0, 3, 0);
    orbit.update();
    const controls = new TransformControls(camera, renderer.domElement);
    controls.attach(grip);
    controls.setMode('translate');
    controls.setSpace('local');
    controls.setSize(0.7);
    scene.add(controls.getHelper ? controls.getHelper() : controls);
    controls.addEventListener('dragging-changed', event => { orbit.enabled = !event.value; });
    const updateValues = () => { values.textContent = `${grip.position.toArray().map(n => n.toFixed(1)).join(', ')} · ${grip.rotation.toArray().slice(0, 3).map(n => Math.round(THREE.MathUtils.radToDeg(n))).join('°, ')}°`; };
    controls.addEventListener('objectChange', updateValues);
    updateValues();
    editor = { tool, handle, size, grip, controls, orbit, renderer, visual, floor, floorTexture, model, frame: 0 };
    dialog.querySelector('#tool-grip-move').classList.add('active');
    dialog.querySelector('#tool-grip-rotate').classList.remove('active');
    function frame() {
      if (!editor) return;
      editor.frame = requestAnimationFrame(frame);
      orbit.update();
      renderer.render(scene, camera);
    }
    frame();
  }
  return { open, close };
}
