import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { newWorld, normalizeWorld, newSpawnDecal, validAssetId, SPAWN_DECAL_TEXTURE, BASEPLATE_TOP_Y, isInServerStorage } from './studio-world.js';
import { createTerrainRenderer, terrainMapFromCells, cellsFromTerrainMap, terrainCellCount, terrainKey, terrainSurfaceHeight, terrainHeightInRect, TERRAIN_LIMIT, TERRAIN_XZ_LIMIT, TERRAIN_Y_MIN, TERRAIN_Y_MAX } from './terrain.js';
import { createPartMaterial, setPartTextureScale } from './part-materials.js';
import { createPartGeometry, makeUnion, separateUnion } from './solid-geometry.js';
import { populateRobloxMesh } from './roblox-mesh.js';
import { applyDecals, clearDecals } from './decals.js';
import { COLOR_ROWS, NEUTRAL_COLORS } from './studio-colors.js';
import { SERVICES, GUI_CLASSES, DRAWABLE_GUI_CLASSES, INSTANCE_CLASSES, canParentInstance, createInstance, newConnector, NEW_LUAU_SOURCE } from './studio-instances.js';
import { renderGameGui } from './studio-gui.js';
import { buildAiUi } from './studio-ai-ui.js';
import { parseRbxlx } from './rbxlx-import.js';
import { parseBinaryRobloxFile } from './rbx-binary-import.js';
import { enhanceRbxlxImport } from './rbxlx-ai.js';
import { copyStudioSelection, pasteStudioSelection } from './studio-clipboard.js';
import { DEFAULT_AVATAR, normalizeAvatar, FACES } from './avatar-appearance.js';
import { CATALOG_HATS } from './catalog-data.js';
import { prepareCharacterTemplate, createCharacterParts, createCharacterRig, removeCharacterRig } from './character-rig.js';
import { createToolGripEditor } from './tool-grip-editor.js';
import { saveDraft, getDraft, listDrafts, deleteDraft } from './studio-autosave.js';
import { renderBlockEditor } from './studio-block-editor.js';

const host = (() => {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
      ? window.parent.__woahsimHost
      : null;
  } catch { return null; }
})();
const accountSessionHeaders = () => {
  const token = localStorage.getItem('rbx-app-session');
  return token ? { 'x-app-session': token } : {};
};
const uploadStudioAsset = (path, file, contentType = file.type) => fetch(path, {
  method: 'POST',
  headers: { 'Content-Type': contentType, ...accountSessionHeaders() },
  body: file
});

document.querySelector('.studio-close').addEventListener('click', async event => {
  event.preventDefault();
  try {
    await saveDraftIfChanged();
    if (host) host.navigate('develop');
    else window.location.href = './index.html';
  } catch (error) { reportAutosaveError(error); }
});

const viewport = document.getElementById('viewport');
const canvas = document.getElementById('studio-canvas');
const selectionBox = document.getElementById('selection-box');
const playFrame = document.getElementById('playtest-frame');
const message = document.getElementById('studio-message');
const explorer = document.getElementById('explorer-parts');
const fileMenu = document.getElementById('file-menu');
const fileToggle = document.getElementById('file-toggle');
const openFile = document.getElementById('open-file');
const rbxlxFile = document.getElementById('rbxlx-file');
const rbxlxDialog = document.getElementById('rbxlx-dialog');
const rbxlxStatus = document.getElementById('rbxlx-status');
const rbxlxReport = document.getElementById('rbxlx-report');
const publishDialog = document.getElementById('publish-dialog');
const autosaveDialog = document.getElementById('autosave-dialog');
const autosaveList = document.getElementById('autosave-list');
const properties = document.getElementById('part-properties');
const propertiesEmpty = document.getElementById('properties-empty');
const decalProperties = document.getElementById('decal-properties');
const insertMenu = document.getElementById('insert-menu');
const colorButton = document.getElementById('part-color');
const propertyColorButton = document.getElementById('prop-color');
const colorPalette = document.getElementById('color-palette');
const colorPaletteGrid = document.getElementById('color-palette-grid');
const anchorButton = document.getElementById('anchor-part');
const playButton = document.getElementById('play-studio');
const stopButton = document.getElementById('stop-studio');
const guiLayer = document.getElementById('studio-gui-layer');
const instanceProperties = document.getElementById('instance-properties');
const scriptEditor = document.getElementById('script-editor');
const scriptSource = document.getElementById('script-source');
const scriptCodingMode = document.getElementById('script-coding-mode');
const scriptLanguage = document.getElementById('script-language');
const connectorList = document.getElementById('connector-list');

let world = newWorld();
let fileName = 'Game.txt';
let publishedGameId = null;
let draftId = null;
let draftNumber = null;
let lastDraftSnapshot = null;
let autosaveReady = false;
let autosaveTimer = null;
let autosaveQueue = Promise.resolve();
let autosaveFailed = false;
let selectedPart = null;
let selectedModel = null;
let selectedBaseplate = false;
const selectedPartIds = new Set();
let selectedDecal = null;
let selectedInstance = null;
let selectedCharacterChild = null;
let studioClipboard = null;
let clipboardPasteNumber = 0;
let guiDrag = null;
let selectedFace = 'Top';
let insertParentId = 'workspace';
let selectedTool = 'select';
let playtesting = false;
let user = null;
let defaultColor = '#a3a2a5';
let colorPaletteAnchor = null;
const meshes = new Map();
const characterRigs = new Map();
const characterTags = document.createElement('div');
characterTags.className = 'studio-character-tags';
viewport.append(characterTags);
let characterTemplatePromise = null;
function loadCharacterTemplate() {
  characterTemplatePromise ||= new GLTFLoader().loadAsync('r6_roblox_noob_animated.glb')
    .then(gltf => ({ template: prepareCharacterTemplate(gltf.scene), animations: gltf.animations }));
  return characterTemplatePromise;
}
const toolGripDialog = document.getElementById('tool-grip-dialog');
const toolGripEditor = createToolGripEditor(toolGripDialog, loadCharacterTemplate);
toolGripDialog.addEventListener('tool-grip-saved', event => { applyPartToMesh(event.detail.handle); setMessage('Tool grip and Handle size saved'); });
const selectionHelpers = new Map();
let terrainMap = new Map();
let terrainCells = 0;
let terrainMode = 'add';
let terrainStroke = null;
let terrainStrokeY = null;
const terrainUndo = [];
const terrainRedo = [];

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a9d8ee');
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
camera.position.set(58, 43, 58);
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 0, 0);
orbit.enableDamping = true;
orbit.maxDistance = 480;
orbit.minDistance = 5;
orbit.mouseButtons.LEFT = null;
orbit.mouseButtons.RIGHT = null;
orbit.update();
const freecamKeys = new Set();
const freecamForward = new THREE.Vector3();
const freecamRight = new THREE.Vector3();
const freecamMovement = new THREE.Vector3();
let lookingAround = false;
let freecamYaw = 0;
let freecamPitch = 0;
let lastFrameTime = 0;
scene.add(new THREE.HemisphereLight(0xdcecff, 0xf3e8d9, 1.7));
const sunlight = new THREE.DirectionalLight(0xfff7e8, 2.2);
sunlight.position.set(-60, 100, 80);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -85;
sunlight.shadow.camera.right = 85;
sunlight.shadow.camera.top = 85;
sunlight.shadow.camera.bottom = -85;
scene.add(sunlight);

const skyFaces = ['lf', 'rt', 'up', 'dn', 'ft', 'bk'];
const sky = new THREE.Mesh(new THREE.BoxGeometry(850, 850, 850), skyFaces.map(face => {
  const texture = new THREE.TextureLoader().load(`skybox/roblox-default/${face}.png`);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, depthWrite: false, color: world.skyColor || '#ffffff' });
}));
scene.add(sky);

const studs = new THREE.TextureLoader().load('data:image/png;base64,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');
studs.colorSpace = THREE.SRGBColorSpace;
studs.wrapS = studs.wrapT = THREE.RepeatWrapping;
studs.repeat.set(256, 256);
const baseplate = new THREE.Mesh(new THREE.BoxGeometry(512, 2, 512), [
  new THREE.MeshLambertMaterial({ color: '#635f62' }),
  new THREE.MeshLambertMaterial({ color: '#635f62' }),
  new THREE.MeshLambertMaterial({ map: studs, color: '#c6b8cc' }),
  new THREE.MeshLambertMaterial({ color: '#635f62' }),
  new THREE.MeshLambertMaterial({ color: '#635f62' }),
  new THREE.MeshLambertMaterial({ color: '#635f62' })
]);
baseplate.position.y = -1;
baseplate.receiveShadow = true;
baseplate.visible = world.baseplateEnabled !== false;
scene.add(baseplate);
const terrainRenderer = createTerrainRenderer(scene);
const terrainPartBounds = new THREE.Box3();
function terrainLiftForMesh(mesh) {
  if (!terrainRenderer.columns.size || !mesh.visible) return 0;
  mesh.updateMatrixWorld(true);
  terrainPartBounds.setFromObject(mesh);
  const top = terrainHeightInRect(terrainRenderer.columns,
    terrainPartBounds.min.x, terrainPartBounds.max.x, terrainPartBounds.min.z, terrainPartBounds.max.z);
  return top > 0.05 ? Math.max(0, top - terrainPartBounds.min.y) : 0;
}
function liftMeshAboveTerrain(mesh) {
  const penetration = terrainLiftForMesh(mesh);
  const lift = penetration > 0.00001 ? Math.ceil(penetration - 0.00001) : 0;
  if (lift) mesh.position.y += lift;
  return lift;
}
const brushOutline = new THREE.Mesh(
  new THREE.RingGeometry(1.85, 2.05, 64),
  new THREE.MeshBasicMaterial({ color: 0xffd442, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false })
);
brushOutline.rotation.x = -Math.PI / 2;
brushOutline.visible = false;
brushOutline.renderOrder = 20;
scene.add(brushOutline);

const transform = new TransformControls(camera, canvas);
scene.add(transform.getHelper ? transform.getHelper() : transform);
const modelPivot = new THREE.Object3D();
scene.add(modelPivot);
transform.setTranslationSnap(1);
transform.setScaleSnap(1);
transform.setRotationSnap(THREE.MathUtils.degToRad(15));
for (const [id, apply, max] of [
  ['move-snap', value => { transform.setTranslationSnap(value || null); transform.setScaleSnap(value || null); }, 64],
  ['rotate-snap', value => transform.setRotationSnap(value ? THREE.MathUtils.degToRad(value) : null), 180]
]) document.getElementById(id).addEventListener('change', event => {
  const value = Number(event.target.value);
  if (!Number.isFinite(value) || value < 0 || value > max) { event.target.value = id === 'move-snap' ? 1 : 15; return; }
  apply(value);
});
let transformStart = null;
let snapToParts = false;
const snapPartsButton = document.getElementById('snap-to-parts');
snapPartsButton.addEventListener('click', () => {
  snapToParts = !snapToParts;
  snapPartsButton.classList.toggle('active', snapToParts);
  snapPartsButton.setAttribute('aria-pressed', String(snapToParts));
  setMessage(`Snap to parts ${snapToParts ? 'on' : 'off'}`);
});

function snapScaledPartToNeighbors(mesh, startSize) {
  const candidate = new THREE.Box3();
  const neighbor = new THREE.Box3();
  const axes = ['x', 'y', 'z'];
  for (const axis of axes) {
    if (Math.abs(mesh.scale[axis] - startSize[axis]) < 0.001) continue;
    mesh.updateMatrixWorld(true);
    candidate.setFromObject(mesh);
    let nearest = null;
    for (const other of [baseplate, ...meshes.values()]) {
      if (other === mesh || !other.visible) continue;
      other.updateMatrixWorld(true);
      neighbor.setFromObject(other);
      if (axes.some(otherAxis => otherAxis !== axis &&
          Math.min(candidate.max[otherAxis], neighbor.max[otherAxis]) - Math.max(candidate.min[otherAxis], neighbor.min[otherAxis]) <= 0)) continue;
      for (const [face, target] of [
        [candidate.max[axis], neighbor.min[axis]], [candidate.min[axis], neighbor.max[axis]],
        [candidate.max[axis], neighbor.max[axis]], [candidate.min[axis], neighbor.min[axis]]
      ]) {
        const delta = target - face;
        if (Math.abs(delta) <= 0.6 && (nearest === null || Math.abs(delta) < Math.abs(nearest))) nearest = delta;
      }
    }
    if (nearest !== null) mesh.position[axis] += nearest;
  }
}

transform.addEventListener('dragging-changed', event => {
  orbit.enabled = !event.value && !lookingAround;
  if (!event.value && selectedModel && selectedTool === 'scale') {
    modelPivot.scale.set(1, 1, 1);
    attachModelPivot();
  }
  if (event.value && selectedPart) {
    const mesh = meshes.get(selectedPart.id);
    transformStart = mesh ? { position: mesh.position.clone(), size: mesh.scale.clone() } : null;
  } else if (event.value && selectedModel && ['move', 'scale'].includes(selectedTool)) {
    transformStart = { position: modelPivot.position.clone(), bounds: modelBounds(selectedModel).getSize(new THREE.Vector3()),
      parts: getModelParts(selectedModel).map(part => ({ part, position: [...part.position], size: [...part.size] })),
      origin: selectedModel.character ? [...selectedModel.character.origin] : null };
  } else transformStart = null;
});
transform.addEventListener('objectChange', () => {
  if (selectedModel && selectedTool === 'move' && transformStart?.parts) {
    const delta = modelPivot.position.clone().sub(transformStart.position);
    delta.set(Math.round(delta.x), Math.round(delta.y), Math.round(delta.z));
    for (const entry of transformStart.parts) {
      entry.part.position = entry.position.map((value, index) => value + delta.getComponent(index));
      applyPartToMesh(entry.part);
    }
    if (transformStart.origin) selectedModel.character.origin = transformStart.origin.map((value, index) => value + delta.getComponent(index));
    let lift = 0;
    for (const entry of transformStart.parts) {
      const mesh = meshes.get(entry.part.id);
      if (mesh) lift = Math.max(lift, terrainLiftForMesh(mesh));
    }
    if (lift > 0.00001) {
      delta.y += Math.ceil(lift - 0.00001);
      for (const entry of transformStart.parts) {
        entry.part.position = entry.position.map((value, index) => value + delta.getComponent(index));
        applyPartToMesh(entry.part);
      }
      if (transformStart.origin) selectedModel.character.origin = transformStart.origin.map((value, index) => value + delta.getComponent(index));
    }
    modelPivot.position.copy(transformStart.position).add(delta);
    return;
  }
  if (selectedModel && selectedTool === 'scale' && transformStart?.parts) {
    const raw = modelPivot.scale;
    const factors = ['x', 'y', 'z'].map((axis, i) => {
      const length = transformStart.bounds.getComponent(i);
      return length > 0.001 ? Math.max(1, Math.round(length * Math.max(0.01, raw[axis]))) / length : 1;
    });
    const updates = transformStart.parts.map(entry => ({
      part: entry.part,
      position: entry.position.map((value, i) => +(transformStart.position.getComponent(i) + (value - transformStart.position.getComponent(i)) * factors[i]).toFixed(3)),
      size: entry.size.map((value, i) => +(value * factors[i]).toFixed(3))
    }));
    if (updates.some(({ position, size }) => position.some(value => Math.abs(value) > 2000) || size.some(value => value < 0.2 || value > 512))) return;
    for (const entry of updates) { entry.part.position = entry.position; entry.part.size = entry.size; applyPartToMesh(entry.part); }
    if (transformStart.origin) selectedModel.character.origin = transformStart.origin.map((value, index) =>
      transformStart.position.getComponent(index) + (value - transformStart.position.getComponent(index)) * factors[index]);
    refreshSelectionHelpers();
    showProperties();
    return;
  }
  if (!selectedPart) return;
  const mesh = meshes.get(selectedPart.id);
  if (transformStart && selectedTool === 'move') {
    for (const axis of ['x', 'y', 'z']) {
      mesh.position[axis] = transformStart.position[axis] + Math.round(mesh.position[axis] - transformStart.position[axis]);
    }
    liftMeshAboveTerrain(mesh);
  }
  if (transformStart && selectedTool === 'scale') {
    for (const axis of ['x', 'y', 'z']) {
      mesh.scale[axis] = Math.max(0.2, transformStart.size[axis] + Math.round(mesh.scale[axis] - transformStart.size[axis]));
    }
    if (snapToParts) snapScaledPartToNeighbors(mesh, transformStart.size);
  }
  selectedPart.position = mesh.position.toArray().map(value => +value.toFixed(3));
  selectedPart.size = mesh.scale.toArray().map(value => Math.max(0.2, +Math.abs(value).toFixed(3)));
  mesh.scale.fromArray(selectedPart.size);
  setPartTextureScale(mesh, selectedPart.size);
  selectedPart.rotation = [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z].map(value => +(THREE.MathUtils.radToDeg(value)).toFixed(2));
  showProperties();
});

function setMessage(text) { message.textContent = text; scheduleAutosave(); }

let preferredSwatch = null;
function updatePaletteSelection() {
  const color = selectedPart?.color || defaultColor;
  let match = preferredSwatch?.dataset.color === color ? preferredSwatch : null;
  if (!match) match = [...colorPaletteGrid.children].find(button => button.dataset.color === color);
  for (const button of colorPaletteGrid.children) {
    const active = button === match;
    button.classList.toggle('selected', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

function setPartColor(color, swatch = null) {
  defaultColor = color;
  preferredSwatch = swatch;
  if (selectedPart) {
    selectedPart.color = color;
    applyPartToMesh(selectedPart);
  }
  document.getElementById('color-swatch').style.background = color;
  document.getElementById('prop-color-swatch').style.background = color;
  updatePaletteSelection();
  setMessage(`Color ${color.toUpperCase()} selected`);
}

function closeColorPalette() {
  colorPalette.hidden = true;
  colorButton.setAttribute('aria-expanded', 'false');
  propertyColorButton.setAttribute('aria-expanded', 'false');
  colorPaletteAnchor = null;
}

function openColorPalette(anchor) {
  if (!colorPalette.hidden && colorPaletteAnchor === anchor) return closeColorPalette();
  colorPaletteAnchor = anchor;
  updatePaletteSelection();
  const scale = Math.min(1, (window.innerWidth - 20) / 374, (window.innerHeight - 20) / 364);
  colorPaletteGrid.style.transform = `scale(${scale})`;
  colorPalette.style.width = `${Math.ceil(364 * scale + 10)}px`;
  colorPalette.style.height = `${Math.ceil(354 * scale + 10)}px`;
  colorPalette.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = colorPalette.offsetWidth;
  const height = colorPalette.offsetHeight;
  colorPalette.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
  colorPalette.style.top = `${Math.max(8, rect.bottom + height + 4 <= window.innerHeight ? rect.bottom + 4 : rect.top - height - 4)}px`;
  colorButton.setAttribute('aria-expanded', String(anchor === colorButton));
  propertyColorButton.setAttribute('aria-expanded', String(anchor === propertyColorButton));
}

function addPaletteSwatch(color, centerX, centerY) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'palette-swatch';
  button.dataset.color = color;
  button.style.left = `${centerX - 14}px`;
  button.style.top = `${centerY - 14}px`;
  button.style.setProperty('--swatch', color);
  button.title = color.toUpperCase();
  button.setAttribute('aria-label', `Color ${color.toUpperCase()}`);
  button.addEventListener('click', () => {
    setPartColor(color, button);
    closeColorPalette();
  });
  colorPaletteGrid.append(button);
}
COLOR_ROWS.forEach((row, rowIndex) => {
  const countOffset = Math.min(rowIndex, 12 - rowIndex);
  row.forEach((color, column) => addPaletteSwatch(color, 98 - 14 * countOffset + 28 * column, 19 + 24 * rowIndex));
});
NEUTRAL_COLORS.forEach((color, column) => addPaletteSwatch(color, 28 + 28 * column, 338));
colorButton.addEventListener('click', () => openColorPalette(colorButton));
propertyColorButton.addEventListener('click', () => openColorPalette(propertyColorButton));
document.addEventListener('pointerdown', event => {
  if (!colorPalette.hidden && !colorPalette.contains(event.target) && event.target !== colorButton &&
      !colorButton.contains(event.target) && event.target !== propertyColorButton && !propertyColorButton.contains(event.target)) {
    closeColorPalette();
  }
});

function resizeViewport() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resizeViewport).observe(viewport);
resizeViewport();

function animate(time) {
  requestAnimationFrame(animate);
  const delta = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.05) : 0;
  lastFrameTime = time;
  if (playtesting) return;
  if (!lookingAround) orbit.update();
  if (freecamKeys.size) {
    camera.getWorldDirection(freecamForward);
    freecamRight.crossVectors(freecamForward, camera.up).normalize();
    freecamMovement.set(0, 0, 0);
    if (freecamKeys.has('KeyW')) freecamMovement.add(freecamForward);
    if (freecamKeys.has('KeyS')) freecamMovement.sub(freecamForward);
    if (freecamKeys.has('KeyD')) freecamMovement.add(freecamRight);
    if (freecamKeys.has('KeyA')) freecamMovement.sub(freecamRight);
    if (freecamMovement.lengthSq()) {
      freecamMovement.normalize().multiplyScalar(36 * delta);
      camera.position.add(freecamMovement);
      orbit.target.add(freecamMovement);
    }
  }
  sky.position.copy(camera.position);
  for (const helper of selectionHelpers.values()) helper.update();
  for (const [id, instance] of characterRigs) {
    const model = world.models.find(item => item.id === id);
    if (!model) continue;
    instance.hidden = isInServerStorage(model, world);
    instance.update(delta);
    const tag = instance.tag;
    const head = world.parts.find(part => part.parentId === id && part.characterBone === 'Head_01');
    tag.hidden = instance.hidden || !model.character.showNameTag || !head;
    if (!tag.hidden) {
      const point = new THREE.Vector3(...head.position);
      point.y += head.size[1] * 0.65;
      point.project(camera);
      tag.hidden = point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      if (!tag.hidden) {
        tag.textContent = model.name;
        tag.style.left = `${(point.x + 1) * viewport.clientWidth / 2}px`;
        tag.style.top = `${(1 - point.y) * viewport.clientHeight / 2}px`;
      }
    }
  }
  renderer.render(scene, camera);
}
animate();

function applyPartToMesh(part) {
  const mesh = meshes.get(part.id);
  if (!mesh) return;
  mesh.position.fromArray(part.position);
  mesh.scale.fromArray(part.size);
  if (part.className !== 'UnionOperation') setPartTextureScale(mesh, part.size);
  mesh.rotation.set(...part.rotation.map(THREE.MathUtils.degToRad));
  if (mesh.userData.materialName !== part.material) {
    mesh.material.dispose();
    mesh.material = part.characterBone ? new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }) : part.negate ? new THREE.MeshLambertMaterial({ color: '#ed5b57', transparent: true, opacity: 0.55, depthWrite: false }) : createPartMaterial(part);
    mesh.userData.materialName = part.material;
  }
  if (!part.characterBone) mesh.material.color.set(part.negate ? '#ed5b57' : part.color);
  if (!part.characterBone && !part.localMesh) {
    mesh.material.transparent = (part.transparency || 0) > 0;
    mesh.material.opacity = 1 - (part.transparency || 0);
    mesh.material.depthWrite = (part.transparency || 0) < 1;
  }
  if (part.localMesh) mesh.traverse(object => {
    if (object === mesh || !object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      material.transparent = (part.transparency || 0) > 0;
      material.opacity = 1 - (part.transparency || 0);
      material.depthWrite = (part.transparency || 0) < 1;
      material.needsUpdate = true;
    }
  });
  mesh.visible = !isInServerStorage(part, world);
}

function refreshStorageVisibility() {
  for (const part of world.parts) {
    const mesh = meshes.get(part.id);
    if (mesh) mesh.visible = !isInServerStorage(part, world);
  }
  if (selectedPart && !meshes.get(selectedPart.id)?.visible) transform.detach();
  if (selectedModel) attachModelPivot();
  refreshSelectionHelpers();
}

function createMesh(part) {
  const mesh = new THREE.Mesh(createPartGeometry(part), part.characterBone
    ? new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }) : part.negate
      ? new THREE.MeshLambertMaterial({ color: '#ed5b57', transparent: true, opacity: 0.55, depthWrite: false }) : createPartMaterial(part));
  mesh.userData.materialName = part.material;
  mesh.castShadow = !part.characterBone;
  mesh.receiveShadow = !part.characterBone;
  mesh.userData.partId = part.id;
  meshes.set(part.id, mesh);
  scene.add(mesh);
  applyPartToMesh(part);
  applyDecals(mesh, part);
  populateRobloxMesh(mesh, part, () => meshes.get(part.id) === mesh);
}

async function ensureCharacterRig(model) {
  if (!model.character || characterRigs.has(model.id)) return;
  try {
    const { template, animations } = await loadCharacterTemplate();
    if (!world.models.includes(model) || characterRigs.has(model.id)) return;
    const parts = world.parts.filter(part => part.parentId === model.id && part.characterBone);
    const instance = createCharacterRig(template, animations, model, parts, scene);
    const tag = document.createElement('span');
    tag.className = 'studio-character-tag';
    characterTags.append(tag);
    instance.tag = tag;
    characterRigs.set(model.id, instance);
  } catch (error) {
    console.warn('Could not load character model', error);
    setMessage('Could not load character model');
  }
}

function removeCharacterModel(id) {
  const instance = characterRigs.get(id);
  if (!instance) return;
  instance.tag.remove();
  removeCharacterRig(instance, scene);
  characterRigs.delete(id);
}

function renderExplorer() {
  explorer.replaceChildren();
  function row(label, icon, depth, onSelect, parentId, dragId, selected, canInsert) {
    const element = document.createElement('div');
    element.className = 'explorer-row';
    element.style.paddingLeft = `${17 + depth * 15}px`;
    element.dataset.depth = depth;
    element.dataset.parentId = parentId || '';
    if (dragId) {
      element.draggable = true;
      element.addEventListener('dragstart', event => {
        event.dataTransfer.setData('text/plain', dragId);
        event.dataTransfer.effectAllowed = 'move';
      });
    }
    const select = document.createElement('button');
    select.type = 'button';
    select.className = `explorer-item${selected ? ' selected' : ''}`;
    const symbol = document.createElement('span');
    symbol.className = 'explorer-icon';
    symbol.textContent = icon;
    const name = document.createElement('span');
    name.className = 'explorer-label';
    name.textContent = label;
    select.append(symbol, name);
    select.addEventListener('click', onSelect);
    element.append(select);
    if (canInsert) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'explorer-add';
      add.textContent = '+';
      add.title = `Insert into ${label}`;
      add.setAttribute('aria-label', add.title);
      add.addEventListener('click', event => { event.stopPropagation(); openInsertMenu(add, parentId); });
      element.append(add);
    }
    if (parentId) enableDrop(element, parentId);
    explorer.append(element);
  }
  const renderInstanceChildren = (parentId, depth) => {
    for (const item of (world.instances || []).filter(instance => instance.parentId === parentId)) {
      const icon = { ScreenGui: '▤', Frame: '▣', TextButton: '▰', ImageButton: '▧', TextLabel: 'T', Hint: '!', Message: '◈', Script: '☰', LocalScript: '☷', Sound: '♫', Tool: '⚒', ClickDetector: '☞' }[item.className];
      row(item.name || item.className, icon, depth, () => selectInstance(item), item.id, item.id, selectedInstance?.id === item.id, true);
      if (item.className === 'Tool') renderChildren(item.id, depth + 1);
      renderInstanceChildren(item.id, depth + 1);
    }
  };
  if (world.baseplateEnabled !== false) row('Baseplate', '▦', 0, () => selectBaseplate(), 'baseplate', null, selectedBaseplate, true);
  const renderChildren = (parentId, depth) => {
    for (const model of world.models.filter(item => item.parentId === parentId)) {
      row(model.name || 'Model', '◇', depth, () => selectModel(model), model.id, model.id, selectedModel?.id === model.id, true);
      if (model.character) {
        row('Humanoid', '♟', depth + 1, () => selectCharacterChild(model, 'humanoid'), null, null,
          selectedCharacterChild?.model === model && selectedCharacterChild.kind === 'humanoid', false);
        for (const clothing of model.character.clothing) {
          row('Clothing', '▧', depth + 1, () => selectCharacterChild(model, 'clothing', clothing), null, null,
            selectedCharacterChild?.item === clothing, false);
        }
      }
      renderInstanceChildren(model.id, depth + 1);
      renderChildren(model.id, depth + 1);
    }
    for (const part of world.parts.filter(item => item.parentId === parentId)) {
      row(part.name || part.className, part.className === 'SpawnLocation' ? '✣' : '▣', depth,
        event => selectPart(part, event.ctrlKey || event.metaKey), part.id, part.id, selectedPartIds.has(part.id) && !selectedDecal, true);
      for (const decal of part.decals || []) {
        row(decal.name || 'Decal', '▧', depth + 1, () => selectDecal(part, decal), null,
          decal.id, selectedDecal?.id === decal.id, false);
      }
      if (part.characterBone === 'Head_01') {
        const model = world.models.find(item => item.id === part.parentId);
        if (model?.character) {
          row('face', '▧', depth + 1, () => selectCharacterChild(model, 'face', model.character.face), null, null,
            selectedCharacterChild?.model === model && selectedCharacterChild.kind === 'face', false);
          if (model.character.avatar?.hat) row(CATALOG_HATS.find(item => item.id === model.character.avatar.hat)?.name || 'Hat', '♧', depth + 1, () => selectCharacterChild(model, 'hat'), null, null,
            selectedCharacterChild?.model === model && selectedCharacterChild.kind === 'hat', false);
        }
      }
      renderInstanceChildren(part.id, depth + 1);
      renderChildren(part.id, depth + 1);
    }
  };
  if (world.baseplateEnabled !== false) renderChildren('baseplate', 1);
  if (world.baseplateEnabled !== false) renderInstanceChildren('baseplate', 1);
  row(`Terrain (${terrainCells.toLocaleString()} cells)`, '▦', 0, () => selectTool('terrain'), null, null, false, false);
  renderChildren('workspace', 0);
  renderInstanceChildren('workspace', 0);
  for (const service of SERVICES.filter(item => !item.parentId)) {
    row(service.name, service.icon, 0, () => selectInstance(null), service.id, null, false, service.id !== 'starterplayer');
    if (service.id === 'starterplayer') {
      for (const folder of SERVICES.filter(item => item.parentId === 'starterplayer')) {
        row(folder.name, folder.icon, 1, () => selectInstance(null), folder.id, null, false, true);
        renderInstanceChildren(folder.id, 2);
      }
    } else {
      if (service.id === 'serverstorage') renderChildren(service.id, 1);
      renderInstanceChildren(service.id, 1);
    }
  }
  filterExplorer();
}

function filterExplorer() {
  const query = document.getElementById('explorer-search').value.trim().toLowerCase();
  const rows = [...explorer.querySelectorAll('.explorer-row')];
  if (!query) { for (const row of rows) row.hidden = false; return; }
  const visible = new Set();
  rows.forEach((row, index) => {
    if (!row.querySelector('.explorer-label')?.textContent.toLowerCase().includes(query)) return;
    visible.add(index);
    let depth = Number(row.dataset.depth);
    for (let previous = index - 1; previous >= 0 && depth > 0; previous--) {
      const parentDepth = Number(rows[previous].dataset.depth);
      if (parentDepth < depth) { visible.add(previous); depth = parentDepth; }
    }
  });
  rows.forEach((row, index) => { row.hidden = !visible.has(index); });
}
document.getElementById('explorer-search').addEventListener('input', filterExplorer);

function enableDrop(element, parentId) {
  element.addEventListener('dragover', event => {
    if (playtesting) return;
    event.preventDefault();
    element.classList.add('drag-over');
  });
  element.addEventListener('dragleave', () => element.classList.remove('drag-over'));
  element.addEventListener('drop', event => {
    event.preventDefault();
    element.classList.remove('drag-over');
    const id = event.dataTransfer.getData('text/plain');
    const instance = (world.instances || []).find(item => item.id === id);
    if (instance) {
      if (!canParentInstance(instance.className, parentId, world.instances, [...world.parts, ...world.models])) return;
      let ancestor = world.instances.find(item => item.id === parentId);
      while (ancestor) {
        if (ancestor.id === instance.id) return;
        ancestor = world.instances.find(item => item.id === ancestor.parentId);
      }
      instance.parentId = parentId;
      refreshStorageVisibility();
      renderExplorer();
      renderGuiPreview();
      setMessage(`${instance.name} moved`);
      return;
    }
    const model = world.models.find(item => item.id === id);
    if (model) {
      if (!['workspace', 'baseplate', 'serverstorage'].includes(parentId) && !world.models.some(item => item.id === parentId)) return;
      let ancestor = world.models.find(item => item.id === parentId);
      while (ancestor) {
        if (ancestor.id === model.id) return;
        ancestor = world.models.find(item => item.id === ancestor.parentId);
      }
      model.parentId = parentId;
      refreshStorageVisibility();
      renderExplorer();
      setMessage(`${model.name} moved`);
      return;
    }
    const part = world.parts.find(item => item.id === id);
    if (part) {
      if (!['workspace', 'baseplate', 'serverstorage'].includes(parentId) && !world.parts.some(item => item.id === parentId) && !world.models.some(item => item.id === parentId) && !world.instances.some(item => item.id === parentId && item.className === 'Tool')) return;
      if (part.id === parentId) return;
      let ancestor = [...world.parts, ...world.models].find(item => item.id === parentId);
      while (ancestor) {
        if (ancestor.id === part.id) return;
        ancestor = [...world.parts, ...world.models].find(item => item.id === ancestor.parentId);
      }
      part.parentId = parentId;
      refreshStorageVisibility();
      renderExplorer();
      setMessage(`${part.name} moved`);
      return;
    }
    if (parentId === 'workspace' || parentId === 'baseplate') return;
    const source = world.parts.find(item => item.decals?.some(decal => decal.id === id));
    const target = world.parts.find(item => item.id === parentId);
    if (!source || !target) return;
    const decal = source.decals.find(item => item.id === id);
    if (source !== target) {
      source.decals.splice(source.decals.indexOf(decal), 1);
      target.decals.push(decal);
      applyDecals(meshes.get(source.id), source);
      applyDecals(meshes.get(target.id), target);
    }
    selectDecal(target, decal);
    setMessage(`Decal moved to ${target.name}`);
  });
}
enableDrop(document.getElementById('workspace-row'), 'workspace');

const PART_SHAPES = { Wedge: 'wedge', 'Corner Wedge': 'cornerWedge', Cylinder: 'cylinder', Ball: 'sphere' };
function openInsertMenu(button, parentId, shapesOnly = false) {
  insertParentId = parentId;
  const partParent = world.parts.some(part => part.id === parentId);
  const modelParent = world.models.some(model => model.id === parentId);
  const toolParent = world.instances.some(item => item.id === parentId && item.className === 'Tool');
  const characterParent = world.models.find(model => model.id === parentId && model.character);
  insertMenu.replaceChildren();
  const choices = [];
  if (shapesOnly) choices.push(...Object.keys(PART_SHAPES));
  else {
    const canInsertPart = ['workspace', 'baseplate', 'serverstorage'].includes(parentId) || partParent || modelParent || toolParent;
    if (['workspace', 'baseplate', 'serverstorage'].includes(parentId) || partParent || modelParent) choices.push('Part', 'SpawnLocation');
    if (toolParent) choices.push('Part');
    if (canInsertPart) choices.push(...Object.keys(PART_SHAPES));
  }
  if (!shapesOnly) {
    if (['workspace', 'baseplate', 'serverstorage'].includes(parentId) || modelParent) choices.push('Model', 'Character');
    if (partParent) choices.push('Decal');
    if (characterParent && characterParent.character.clothing.length < 2) choices.push('Clothing');
    for (const className of INSTANCE_CLASSES) if (canParentInstance(className, parentId, world.instances, [...world.parts, ...world.models])) choices.push(className);
  }
  for (const kind of choices) {
    const option = document.createElement('button');
    option.type = 'button';
    option.dataset.insert = kind;
    option.textContent = kind;
    insertMenu.append(option);
  }
  if (!choices.length) return;
  insertMenu.hidden = false;
  const rect = button.getBoundingClientRect();
  insertMenu.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 150))}px`;
  insertMenu.style.top = `${Math.max(4, Math.min(rect.bottom, window.innerHeight - Math.min(400, choices.length * 28 + 8)))}px`;
}
document.querySelector('[data-insert-parent="workspace"]').addEventListener('click', event => openInsertMenu(event.currentTarget, 'workspace'));
document.addEventListener('pointerdown', event => {
  if (!insertMenu.hidden && !insertMenu.contains(event.target) && !event.target.closest('.explorer-add')) {
    insertMenu.hidden = true;
    insertMenu.dataset.shapeMenu = 'false';
    partShapeButton.setAttribute('aria-expanded', 'false');
  }
});
insertMenu.addEventListener('click', event => {
  const kind = event.target.closest('[data-insert]')?.dataset.insert;
  if (!kind) return;
  insertMenu.hidden = true;
  insertMenu.dataset.shapeMenu = 'false';
  partShapeButton.setAttribute('aria-expanded', 'false');
  if (kind === 'Decal') addDecal(insertParentId);
  else if (kind === 'Clothing') addCharacterClothing(insertParentId);
  else if (kind === 'Character') openCharacterDialog(insertParentId);
  else if (kind === 'Model') addModel(insertParentId);
  else if (PART_SHAPES[kind]) addPart('Part', insertParentId, PART_SHAPES[kind]);
  else if (kind === 'Part' || kind === 'SpawnLocation') addPart(kind, insertParentId);
  else addInstance(kind, insertParentId);
});

function showProperties() {
  const multi = selectedPartIds.size > 1;
  const characterProperties = document.getElementById('character-properties');
  characterProperties.hidden = !selectedCharacterChild;
  document.getElementById('delete-baseplate').hidden = !selectedBaseplate;
  properties.hidden = !selectedPart || !!selectedDecal || multi;
  decalProperties.hidden = !selectedDecal;
  document.getElementById('model-properties').hidden = !selectedModel;
  instanceProperties.hidden = !selectedInstance;
  document.getElementById('instance-tool-row').hidden = selectedInstance?.className !== 'Tool';
  if (selectedInstance?.className === 'Tool') {
    document.getElementById('tool-show-item-icon').checked = selectedInstance.showItemIcon !== false;
    document.getElementById('tool-image').value = selectedInstance.image || '';
  }
  propertiesEmpty.hidden = !!selectedPart && !multi || !!selectedDecal || !!selectedInstance || !!selectedModel || !!selectedCharacterChild;
  document.getElementById('properties-empty').textContent = selectedBaseplate ? 'Baseplate selected' : multi ? `${selectedPartIds.size} parts selected · Ctrl+G to group` : 'Select an instance';
  if (selectedModel) {
    document.getElementById('model-name').value = selectedModel.name;
    document.getElementById('character-anchor-row').hidden = !selectedModel.character;
    document.getElementById('character-anchor').checked = selectedModel.character?.anchored !== false;
    document.getElementById('model-ungroup').hidden = !!selectedModel.character;
    anchorButton.classList.toggle('active', !!selectedModel.character?.anchored);
    anchorButton.setAttribute('aria-pressed', String(!!selectedModel.character?.anchored));
    const size = modelBounds(selectedModel).getSize(new THREE.Vector3());
    for (const [axis, value] of [['x', size.x], ['y', size.y], ['z', size.z]]) document.getElementById(`model-size-${axis}`).value = Math.round(value);
    return;
  }
  if (selectedCharacterChild) {
    renderCharacterProperties(characterProperties);
    return;
  }
  const anchored = selectedModel?.character ? selectedModel.character.anchored : selectedPart?.anchored;
  anchorButton.classList.toggle('active', !!anchored);
  anchorButton.setAttribute('aria-pressed', String(!!anchored));
  document.getElementById('color-swatch').style.background = selectedPart?.color || defaultColor;
  updatePaletteSelection();
  if (selectedInstance) {
    const item = selectedInstance;
    document.getElementById('instance-name').value = item.name;
    const script = item.className === 'Script' || item.className === 'LocalScript';
    const screen = item.className === 'ScreenGui';
    const drawable = DRAWABLE_GUI_CLASSES.has(item.className);
    const textItem = ['Hint', 'Message', 'TextButton', 'TextLabel'].includes(item.className);
    document.getElementById('instance-enabled-row').hidden = !script && !screen;
    document.getElementById('instance-enabled').checked = item.enabled !== false;
    document.getElementById('instance-visible-row').hidden = !drawable;
    document.getElementById('instance-visible').checked = item.visible !== false;
    document.getElementById('instance-text-row').hidden = !textItem;
    document.getElementById('instance-text').maxLength = ['Hint', 'Message'].includes(item.className) ? 500 : 1000;
    document.getElementById('instance-text').value = item.text || '';
    document.getElementById('instance-layout').hidden = !drawable;
    document.getElementById('instance-text-style').hidden = !['TextButton', 'TextLabel'].includes(item.className);
    document.getElementById('instance-image-row').hidden = item.className !== 'ImageButton';
    document.getElementById('instance-image-upload-row').hidden = item.className !== 'ImageButton';
    document.getElementById('instance-add-script-row').hidden = !GUI_CLASSES.has(item.className);
    document.getElementById('instance-script-row').hidden = !script;
    document.getElementById('instance-sound-row').hidden = item.className !== 'Sound';
    document.getElementById('instance-click-distance-row').hidden = item.className !== 'ClickDetector';
    if (item.className === 'ClickDetector') document.getElementById('instance-click-distance').value = item.maxActivationDistance;
    if (item.className === 'Sound') {
      document.getElementById('instance-soundId').value = item.soundId || '';
      document.getElementById('instance-sound-volume').value = item.volume;
      document.getElementById('instance-sound-distance').value = item.maxDistance;
      document.getElementById('instance-sound-looped').checked = item.looped;
      document.getElementById('instance-sound-playing').checked = item.playing;
    }
    if (drawable) for (const key of ['x', 'y', 'width', 'height', 'backgroundColor', 'backgroundTransparency', 'outlineWidth', 'outlineColor', 'textColor', 'textSize', 'font', 'image']) {
      document.getElementById(`instance-${key}`).value = item[key];
    }
    return;
  }
  if (selectedDecal) {
    document.getElementById('decal-name').value = selectedDecal.name;
    document.getElementById('decal-face').value = selectedDecal.face;
    document.getElementById('decal-texture').value = selectedDecal.texture;
    return;
  }
  if (!selectedPart) return;
  document.getElementById('prop-name').value = selectedPart.name;
  for (const [id, array, index] of [
    ['x', 'position', 0], ['y', 'position', 1], ['z', 'position', 2],
    ['sx', 'size', 0], ['sy', 'size', 1], ['sz', 'size', 2],
    ['rx', 'rotation', 0], ['ry', 'rotation', 1], ['rz', 'rotation', 2]
  ]) document.getElementById(`prop-${id}`).value = selectedPart[array][index];
  document.getElementById('prop-color-swatch').style.background = selectedPart.color;
  document.getElementById('prop-insert-face').value = selectedFace;
  document.getElementById('prop-material').value = selectedPart.material;
  document.getElementById('prop-transparency').value = selectedPart.transparency || 0;
  document.getElementById('prop-anchor').checked = selectedPart.anchored;
}

function characterImageUrl(value) {
  return /^lrpblxassetid:\/\/[0-9a-f-]{36}$/i.test(value || '')
    ? `/api/decal-assets/${value.slice('lrpblxassetid://'.length)}` : value;
}

function renderCharacterProperties(container) {
  const { model, kind, item } = selectedCharacterChild;
  const character = model.character;
  container.replaceChildren();
  if (kind === 'humanoid') {
    container.innerHTML = '<div class="property-group">Humanoid</div><div class="character-image-tools"><button id="character-nametag" type="button"></button></div><label class="property-row"><span>Enable Animations</span><input id="character-animations" type="checkbox"></label>';
    container.querySelector('#character-nametag').textContent = character.showNameTag ? 'Turn Off Nametag' : 'Turn On Nametag';
    container.querySelector('#character-animations').checked = character.animations;
    container.querySelector('#character-nametag').addEventListener('click', () => {
      character.showNameTag = !character.showNameTag;
      showProperties();
    });
    container.querySelector('#character-animations').addEventListener('change', event => { character.animations = event.target.checked; });
    return;
  }
  if (kind === 'clothing') {
    container.innerHTML = '<div class="property-group">Clothing</div><label class="property-row"><span>Type</span><select id="character-clothing-type"><option>Shirt</option><option>Pants</option></select></label><div class="character-image-tools"><img id="character-clothing-preview" alt="Clothing template"><button id="character-clothing-clear" type="button" title="Remove template">×</button><button id="character-clothing-add" type="button" title="Add template">+</button></div>';
    container.querySelector('#character-clothing-type').value = item.type;
    container.querySelector('#character-clothing-type').addEventListener('change', event => {
      item.type = event.target.value;
      characterRigs.get(model.id)?.refreshAppearance();
    });
    const preview = container.querySelector('#character-clothing-preview');
    if (item.template) preview.src = item.template;
    preview.hidden = !item.template;
    container.querySelector('#character-clothing-clear').hidden = !item.template;
    container.querySelector('#character-clothing-add').hidden = !!item.template;
    container.querySelector('#character-clothing-clear').addEventListener('click', () => {
      item.template = '';
      characterRigs.get(model.id)?.refreshAppearance();
      showProperties();
    });
    container.querySelector('#character-clothing-add').addEventListener('click', () => document.getElementById('character-clothing-file').click());
    return;
  }
  if (kind === 'face') {
    container.innerHTML = '<div class="property-group">face</div><label class="property-row"><span>Image asset ID</span><input id="character-face-id" type="text" placeholder="lrpblxassetid://…"></label><div class="character-image-tools"><img id="character-face-preview" alt="Face image"><button id="character-face-clear" type="button" title="Remove custom face">×</button><button id="character-face-add" type="button" title="Upload face">+</button></div>';
    const face = character.face;
    const field = container.querySelector('#character-face-id');
    field.value = face.image;
    field.addEventListener('change', () => {
      const value = field.value.trim();
      if (value && !validAssetId(value) && !value.startsWith('https://')) { setMessage('Enter an image asset ID or HTTPS image URL'); return showProperties(); }
      face.image = value;
      characterRigs.get(model.id)?.refreshAppearance();
      showProperties();
    });
    container.querySelector('#character-face-preview').src = characterImageUrl(face.image) || FACES[character.avatar.face]?.image || FACES.default.image;
    container.querySelector('#character-face-clear').hidden = !face.image;
    container.querySelector('#character-face-clear').addEventListener('click', () => {
      face.image = '';
      characterRigs.get(model.id)?.refreshAppearance();
      showProperties();
    });
    container.querySelector('#character-face-add').addEventListener('click', () => document.getElementById('character-face-file').click());
    return;
  }
  if (kind === 'hat') {
    container.innerHTML = '<div class="property-group">Hat</div>';
    const label = document.createElement('div');
    label.className = 'property-row';
    label.textContent = character.avatar.hat || 'No hat';
    container.append(label);
  }
}

function getModelParts(model) {
  const nodes = new Map([...world.parts, ...world.models].map(item => [item.id, item]));
  return world.parts.filter(part => {
    let parent = nodes.get(part.parentId);
    while (parent) {
      if (parent.id === model.id) return true;
      parent = nodes.get(parent.parentId);
    }
    return false;
  });
}

function modelForPart(part) {
  const models = new Map(world.models.map(model => [model.id, model]));
  return models.get(part.parentId) || null;
}

function modelBounds(model) {
  const bounds = new THREE.Box3();
  for (const part of getModelParts(model)) {
    const mesh = meshes.get(part.id);
    if (mesh?.visible) bounds.expandByObject(mesh);
  }
  return bounds;
}

function resizeModel(model, factors, center) {
  const updates = getModelParts(model).map(part => ({
    part,
    position: part.position.map((value, i) => +(center.getComponent(i) + (value - center.getComponent(i)) * factors[i]).toFixed(3)),
    size: part.size.map((value, i) => +(value * factors[i]).toFixed(3))
  }));
  if (updates.some(({ position, size }) => position.some(value => Math.abs(value) > 2000) || size.some(value => value < 0.2 || value > 512))) {
    setMessage('Model scale exceeds the part size or position limit');
    return false;
  }
  for (const update of updates) {
    update.part.position = update.position;
    update.part.size = update.size;
    applyPartToMesh(update.part);
  }
  if (model.character) model.character.origin = model.character.origin.map((value, index) =>
    center.getComponent(index) + (value - center.getComponent(index)) * factors[index]);
  refreshSelectionHelpers();
  return true;
}

function attachModelPivot() {
  if (!selectedModel || !['move', 'scale'].includes(selectedTool) || isInServerStorage(selectedModel, world)) return transform.detach();
  const parts = getModelParts(selectedModel);
  if (!parts.length) return transform.detach();
  const bounds = modelBounds(selectedModel);
  if (bounds.isEmpty()) return transform.detach();
  bounds.getCenter(modelPivot.position);
  modelPivot.scale.set(1, 1, 1);
  transform.setMode(selectedTool === 'scale' ? 'scale' : 'translate');
  transform.attach(modelPivot);
}

function refreshSelectionHelpers() {
  for (const helper of selectionHelpers.values()) {
    scene.remove(helper);
    helper.geometry.dispose();
    helper.material.dispose();
  }
  selectionHelpers.clear();
  for (const id of selectedModel ? getModelParts(selectedModel).map(part => part.id) : selectedPartIds) {
    const mesh = meshes.get(id);
    if (!mesh?.visible) continue;
    const helper = new THREE.BoxHelper(mesh, 0x3d9bff);
    helper.material.depthTest = false;
    helper.renderOrder = 18;
    scene.add(helper);
    selectionHelpers.set(id, helper);
  }
  if (selectedBaseplate && baseplate.visible) {
    const helper = new THREE.BoxHelper(baseplate, 0x3d9bff);
    helper.material.depthTest = false;
    helper.renderOrder = 18;
    scene.add(helper);
    selectionHelpers.set('baseplate', helper);
  }
}

function selectBaseplate() {
  selectedCharacterChild = null;
  selectedBaseplate = true;
  selectedPart = null;
  selectedPartIds.clear();
  selectedModel = null;
  selectedDecal = null;
  selectedInstance = null;
  scriptEditor.hidden = true;
  transform.detach();
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
}

function selectPart(part, additive = false) {
  selectedCharacterChild = null;
  if (part?.id !== selectedPart?.id) selectedFace = 'Top';
  if (!additive || !part) selectedPartIds.clear();
  if (part && additive && selectedPartIds.has(part.id)) selectedPartIds.delete(part.id);
  else if (part) selectedPartIds.add(part.id);
  selectedPart = selectedPartIds.has(part?.id) ? part : world.parts.find(item => selectedPartIds.has(item.id)) || null;
  selectedModel = null;
  selectedBaseplate = false;
  selectedDecal = null;
  selectedInstance = null;
  scriptEditor.hidden = true;
  if (selectedPart && selectedPartIds.size === 1 && selectedTool !== 'select' && selectedTool !== 'terrain' && meshes.get(selectedPart.id)?.visible) transform.attach(meshes.get(selectedPart.id));
  else transform.detach();
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
}

function selectPartSet(ids, additive = false) {
  selectedCharacterChild = null;
  if (!additive) selectedPartIds.clear();
  for (const id of ids) selectedPartIds.add(id);
  selectedPart = world.parts.find(item => selectedPartIds.has(item.id)) || null;
  selectedModel = null;
  selectedBaseplate = false;
  selectedDecal = null;
  selectedInstance = null;
  scriptEditor.hidden = true;
  if (selectedPart && selectedPartIds.size === 1 && !['select', 'terrain'].includes(selectedTool) && meshes.get(selectedPart.id)?.visible) {
    transform.setMode({ move: 'translate', scale: 'scale', rotate: 'rotate' }[selectedTool]);
    transform.attach(meshes.get(selectedPart.id));
  } else transform.detach();
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
  setMessage(`${selectedPartIds.size} part${selectedPartIds.size === 1 ? '' : 's'} selected`);
}

function selectModel(model) {
  selectedCharacterChild = null;
  selectedModel = model;
  selectedBaseplate = false;
  selectedPart = null;
  selectedPartIds.clear();
  selectedDecal = null;
  selectedInstance = null;
  attachModelPivot();
  scriptEditor.hidden = true;
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
}

function selectDecal(part, decal) {
  selectedCharacterChild = null;
  selectedPart = part;
  selectedPartIds.clear();
  selectedModel = null;
  selectedBaseplate = false;
  selectedDecal = decal;
  selectedInstance = null;
  scriptEditor.hidden = true;
  selectedFace = decal.face;
  transform.detach();
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
}

function selectInstance(item) {
  selectedCharacterChild = null;
  selectedPart = null;
  selectedPartIds.clear();
  selectedModel = null;
  selectedBaseplate = false;
  selectedDecal = null;
  selectedInstance = item;
  transform.detach();
  refreshSelectionHelpers();
  scriptEditor.hidden = !(item && (item.className === 'Script' || item.className === 'LocalScript'));
  if (!scriptEditor.hidden) {
    document.getElementById('script-editor-title').textContent = item.name;
    renderScriptEditor();
  }
  renderExplorer();
  showProperties();
}

function selectCharacterChild(model, kind, item = null) {
  selectedPart = null;
  selectedPartIds.clear();
  selectedModel = null;
  selectedBaseplate = false;
  selectedDecal = null;
  selectedInstance = null;
  selectedCharacterChild = { model, kind, item };
  scriptEditor.hidden = true;
  transform.detach();
  refreshSelectionHelpers();
  renderExplorer();
  showProperties();
}

function renderScriptEditor() {
  const item = selectedInstance;
  if (!item || !['Script', 'LocalScript'].includes(item.className)) return;
  item.codingMode ||= 'script';
  item.language ||= 'javascript';
  item.connectors ||= [newConnector()];
  item.sourceByLanguage ||= { javascript: item.language === 'javascript' ? item.source : '// JavaScript game API: game.hint("Hello");\n', luau: item.language === 'luau' ? item.source : NEW_LUAU_SOURCE };
  scriptCodingMode.value = item.codingMode;
  scriptLanguage.value = item.language;
  scriptSource.value = item.source;
  const connectorMode = item.codingMode === 'connectors';
  document.getElementById('script-language-label').hidden = connectorMode;
  scriptSource.hidden = connectorMode;
  document.getElementById('connector-editor').hidden = !connectorMode;
  document.getElementById('script-api-footer').hidden = connectorMode;
  if (connectorMode) renderConnectors();
}

function renderConnectors() {
  const item = selectedInstance;
  renderBlockEditor(connectorList, item, world, setMessage, createBlockTarget);
}

function createBlockTarget(kind) {
  if (playtesting) return null;
  const className = { button: 'TextButton', image: 'ImageButton', text: 'TextLabel', gui: 'Frame' }[kind];
  if (!className) return null;
  let screen = world.instances.find(item => item.className === 'ScreenGui' && item.parentId === 'startergui');
  if (world.instances.length + (screen ? 1 : 2) > 500) {
    setMessage('A place can have up to 500 instances.');
    return null;
  }
  if (!screen) {
    screen = createInstance('ScreenGui', 'startergui');
    world.instances.push(screen);
  }
  const target = createInstance(className, screen.id);
  world.instances.push(target);
  renderGuiPreview();
  renderExplorer();
  setMessage(`${className} added to ${screen.name}`);
  return target.id;
}

function finishGuiDrag() {
  const drag = guiDrag;
  if (!drag) return;
  guiDrag = null;
  drag.element.removeEventListener('pointermove', drag.onMove);
  drag.element.removeEventListener('pointerup', drag.onEnd);
  drag.element.removeEventListener('pointercancel', drag.onEnd);
  drag.element.removeEventListener('lostpointercapture', drag.onEnd);
  if (drag.element.hasPointerCapture(drag.pointerId)) drag.element.releasePointerCapture(drag.pointerId);
  drag.element.classList.remove('is-dragging');
  if (drag.moved) setMessage(`${drag.item.name} moved to ${drag.item.x}, ${drag.item.y}`);
}

function startGuiDrag(item, event, element) {
  selectInstance(item);
  if (playtesting || event.button !== 0 || !DRAWABLE_GUI_CLASSES.has(item.className)) return;
  finishGuiDrag();
  event.preventDefault();
  const parent = element.parentElement;
  const maxX = Math.max(0, Math.min(2000, parent.clientWidth - item.width));
  const maxY = Math.max(0, Math.min(2000, parent.clientHeight - item.height));
  const drag = {
    item, element, pointerId: event.pointerId, startClientX: event.clientX, startClientY: event.clientY,
    startX: item.x, startY: item.y, moved: false,
    onMove(move) {
      if (move.pointerId !== drag.pointerId) return;
      move.preventDefault();
      const x = Math.max(0, Math.min(maxX, drag.startX + Math.round(move.clientX - drag.startClientX)));
      const y = Math.max(0, Math.min(maxY, drag.startY + Math.round(move.clientY - drag.startClientY)));
      if (x === item.x && y === item.y) return;
      item.x = x;
      item.y = y;
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      document.getElementById('instance-x').value = x;
      document.getElementById('instance-y').value = y;
      drag.moved = true;
    },
    onEnd(end) { if (end.pointerId === drag.pointerId) finishGuiDrag(); }
  };
  guiDrag = drag;
  element.classList.add('is-dragging');
  element.setPointerCapture(event.pointerId);
  element.addEventListener('pointermove', drag.onMove);
  element.addEventListener('pointerup', drag.onEnd);
  element.addEventListener('pointercancel', drag.onEnd);
  element.addEventListener('lostpointercapture', drag.onEnd);
}

function renderGuiPreview() {
  finishGuiDrag();
  renderGameGui(world, guiLayer, { onSelect: startGuiDrag });
}

function clearWorld() {
  finishPartDrag();
  finishGuiDrag();
  selectPart(null);
  for (const id of characterRigs.keys()) removeCharacterModel(id);
  terrainStroke = null;
  terrainStrokeY = null;
  brushOutline.visible = false;
  for (const mesh of meshes.values()) {
    scene.remove(mesh);
    clearDecals(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  meshes.clear();
  terrainMap.clear();
  terrainCells = 0;
  terrainDirty.clear();
  terrainRenderer.rebuild(terrainMap);
  terrainUndo.length = terrainRedo.length = 0;
  updateTerrainHistory();
}

function loadWorld(input, openedName = 'Game.txt') {
  const parsed = normalizeWorld(input);
  publishedGameId = null;
  stopPlaytest();
  clearWorld();
  world = parsed;
  baseplate.visible = world.baseplateEnabled !== false;
  for (const material of sky.material) material.color.set(world.skyColor || '#ffffff');
  terrainMap = terrainMapFromCells(world.terrain);
  terrainCells = terrainCellCount(terrainMap);
  terrainRenderer.rebuild(terrainMap);
  fileName = openedName;
  for (const part of world.parts) createMesh(part);
  for (const model of world.models.filter(item => item.character)) ensureCharacterRig(model);
  renderExplorer();
  renderGuiPreview();
  document.getElementById('document-tab').textContent = fileName;
  draftId = null;
  draftNumber = null;
  if (autosaveReady) lastDraftSnapshot = JSON.stringify(snapshotWorld());
  setMessage(`${world.parts.length} part${world.parts.length === 1 ? '' : 's'} loaded`);
}

function addPart(kind = 'Part', parentId = 'workspace', geometryType = '') {
  if (playtesting) return;
  const count = world.parts.length;
  const spawnCount = world.parts.filter(part => part.className === 'SpawnLocation').length;
  const shapeName = Object.keys(PART_SHAPES).find(name => PART_SHAPES[name] === geometryType);
  const part = {
    id: crypto.randomUUID(), name: world.instances.some(item => item.id === parentId && item.className === 'Tool') &&
      !world.parts.some(item => item.parentId === parentId && item.name === 'Handle') ? 'Handle' : shapeName || kind, className: kind, parentId,
    ...(geometryType ? { geometryType } : {}),
    position: kind === 'SpawnLocation'
      ? [(spawnCount % 8) * 8, BASEPLATE_TOP_Y + .5, Math.floor(spawnCount / 8) * 8]
      : [(count % 5) * 5 - 10, 3, -Math.floor(count / 5) * 5],
    size: kind === 'SpawnLocation' ? [6, 1, 6] : [4, 2, 4], rotation: [0, 0, 0],
    color: kind === 'SpawnLocation' ? '#8bb8cf' : defaultColor, material: 'Plastic', anchored: true,
    spawnDecalAdded: kind === 'SpawnLocation', decals: kind === 'SpawnLocation' ? [newSpawnDecal()] : []
  };
  world.parts.push(part);
  createMesh(part);
  selectPart(part);
  selectTool('move');
  setMessage(`${shapeName || kind} inserted`);
}
document.getElementById('add-part').addEventListener('click', () => addPart());
const toolboxPanel = document.getElementById('toolbox-panel');
const toolboxToggle = document.getElementById('toolbox-toggle');
function setToolboxOpen(open) {
  toolboxPanel.hidden = !open;
  toolboxToggle.setAttribute('aria-expanded', String(open));
}
toolboxToggle.addEventListener('click', () => { if (!playtesting) setToolboxOpen(toolboxPanel.hidden); });
document.getElementById('toolbox-close').addEventListener('click', () => setToolboxOpen(false));
document.getElementById('toolbox-sword').addEventListener('click', () => {
  if (playtesting) return;
  const tool = createInstance('Tool', 'starterpack');
  tool.name = 'Linked Sword';
  tool.linkedSword = true;
  tool.gripPosition = [0, 0.75, 0];
  tool.gripRotation = [0, 0, 0];
  const handle = {
    id: crypto.randomUUID(), name: 'Handle', className: 'Part', parentId: tool.id,
    position: [0, 4, 0], size: [1, 1, 1], rotation: [0, 0, 0],
    color: '#c4d4e4', material: 'Metal', anchored: false, decals: [],
    geometryType: 'mesh', localMesh: 'roblox_linked_sword.glb'
  };
  world.instances.push(tool);
  world.parts.push(handle);
  createMesh(handle);
  selectInstance(tool);
  setToolboxOpen(false);
  setMessage('Linked Sword added to StarterPack');
});
const partShapeButton = document.getElementById('add-part-shapes');
partShapeButton.addEventListener('click', () => {
  const willOpen = insertMenu.hidden || insertMenu.dataset.shapeMenu !== 'true';
  insertMenu.dataset.shapeMenu = String(willOpen);
  partShapeButton.setAttribute('aria-expanded', String(willOpen));
  if (willOpen) openInsertMenu(partShapeButton, 'workspace', true);
  else insertMenu.hidden = true;
});

let characterParentId = 'workspace';
function openCharacterDialog(parentId = 'workspace') {
  if (playtesting) return;
  characterParentId = parentId;
  const dialog = document.getElementById('character-dialog');
  document.getElementById('character-username').value = user?.username && user.username !== 'anonymous' ? user.username : '';
  dialog.showModal();
  document.getElementById('character-username').focus();
}
document.getElementById('add-character').addEventListener('click', () => openCharacterDialog());
document.getElementById('character-cancel').addEventListener('click', () => document.getElementById('character-dialog').close());
document.getElementById('character-form').addEventListener('submit', async event => {
  event.preventDefault();
  const dialog = document.getElementById('character-dialog');
  const username = document.getElementById('character-username').value.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9_]{1,60}$/.test(username)) return setMessage('Enter a valid username');
  dialog.close();
  if (world.parts.length + 6 > 250 || world.models.length >= 250) return setMessage('Model or part limit reached');
  try {
    setMessage(`Loading @${username}…`);
    const [response, { template }] = await Promise.all([
      fetch(`/api/public-avatar/${encodeURIComponent(username)}`), loadCharacterTemplate()
    ]);
    if (!response.ok) throw new Error('Could not load that avatar');
    const data = await response.json();
    const avatar = normalizeAvatar(data.avatar || DEFAULT_AVATAR);
    const count = world.models.filter(item => item.character).length;
    const x = 8 + (count % 5) * 7, z = -Math.floor(count / 5) * 7;
    const origin = [x, terrainSurfaceHeight(terrainRenderer.columns, x, z), z];
    const model = { id: crypto.randomUUID(), name: username, className: 'Model', parentId: characterParentId,
      character: { username, origin, avatar, anchored: true, showNameTag: true, animations: false,
        clothing: [
          { id: crypto.randomUUID(), type: 'Shirt', template: avatar.shirt || '' },
          { id: crypto.randomUUID(), type: 'Pants', template: avatar.pants || '' }
        ], face: { id: crypto.randomUUID(), image: '' } }
    };
    const parts = createCharacterParts(template, model.id, origin, avatar);
    world.models.push(model);
    world.parts.push(...parts);
    for (const part of parts) createMesh(part);
    await ensureCharacterRig(model);
    selectModel(model);
    selectTool('move');
    setMessage(data.avatar ? `${username} inserted` : `${username} inserted with a classic avatar (no saved Woahsim appearance)`);
  } catch (error) {
    setMessage(error.message || 'Could not insert character');
  }
});

document.getElementById('character-clothing-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  const selection = selectedCharacterChild;
  if (!file || selection?.kind !== 'clothing') return;
  try {
    const response = await uploadStudioAsset('/api/clothing-upload', file);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not upload clothing');
    selection.item.template = result.url;
    characterRigs.get(selection.model.id)?.refreshAppearance();
    showProperties();
  } catch (error) { setMessage(error.message || 'Could not upload clothing'); }
});
document.getElementById('character-face-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  const selection = selectedCharacterChild;
  if (!file || selection?.kind !== 'face') return;
  try {
    const response = await uploadStudioAsset('/api/decal-assets', file);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not upload face');
    selection.model.character.face.image = result.assetId;
    characterRigs.get(selection.model.id)?.refreshAppearance();
    showProperties();
  } catch (error) { setMessage(error.message || 'Could not upload face'); }
});

function addModel(parentId = 'workspace') {
  if (playtesting || world.models.length >= 250) return;
  if (!['workspace', 'baseplate', 'serverstorage'].includes(parentId) && !world.models.some(item => item.id === parentId)) return;
  const model = { id: crypto.randomUUID(), name: 'Model', className: 'Model', parentId };
  world.models.push(model);
  selectModel(model);
  setMessage('Model inserted');
}

function addCharacterClothing(parentId) {
  const model = world.models.find(item => item.id === parentId && item.character);
  if (!model || model.character.clothing.length >= 2) return;
  const type = model.character.clothing.some(item => item.type === 'Shirt') ? 'Pants' : 'Shirt';
  const item = { id: crypto.randomUUID(), type, template: '' };
  model.character.clothing.push(item);
  selectCharacterChild(model, 'clothing', item);
}

function groupSelectedParts() {
  if (playtesting || !selectedPartIds.size) return;
  if (world.models.length >= 250) return setMessage('Model limit reached');
  const parts = world.parts.filter(item => selectedPartIds.has(item.id));
  if (!parts.length) return;
  const parentId = parts.every(item => item.parentId === parts[0].parentId) ? parts[0].parentId : 'workspace';
  const model = { id: crypto.randomUUID(), name: 'Model', className: 'Model', parentId: world.parts.some(item => item.id === parentId) ? 'workspace' : parentId };
  world.models.push(model);
  for (const part of parts) part.parentId = model.id;
  refreshStorageVisibility();
  selectModel(model);
  setMessage(`${parts.length} part${parts.length === 1 ? '' : 's'} grouped`);
}

function removePartMesh(part) {
  const mesh = meshes.get(part.id);
  if (!mesh) return;
  scene.remove(mesh);
  clearDecals(mesh);
  mesh.geometry.dispose();
  mesh.material.dispose();
  meshes.delete(part.id);
}

document.getElementById('negate-parts').addEventListener('click', () => {
  if (playtesting || !selectedPartIds.size) return setMessage('Select a part to negate');
  const parts = world.parts.filter(item => selectedPartIds.has(item.id) && item.className === 'Part' && !item.characterBone);
  if (!parts.length) return setMessage('Select a Part to negate');
  for (const part of parts) {
    part.negate = !part.negate;
    meshes.get(part.id).userData.materialName = null;
    applyPartToMesh(part);
  }
  setMessage(parts.some(item => item.negate) ? 'Negative part ready · select it with another part and click Union' : 'Negation removed');
});
document.getElementById('union-parts').addEventListener('click', () => {
  if (playtesting) return;
  const parts = world.parts.filter(item => selectedPartIds.has(item.id) && item.className === 'Part' && !item.characterBone);
  if (parts.length < 2) return setMessage('Select two or more parts, then click Union');
  if (parts.length > 32 || parts.some(item => item.className === 'UnionOperation')) return setMessage('Union supports up to 32 Parts');
  if (!parts.every(item => item.parentId === parts[0].parentId)) return setMessage('Move parts into the same parent before unioning');
  const union = makeUnion(parts);
  if (!union) return setMessage('Union needs at least one regular Part');
  for (const part of parts) removePartMesh(part);
  const ids = new Set(parts.map(item => item.id));
  world.parts = world.parts.filter(item => !ids.has(item.id));
  world.parts.push(union);
  createMesh(union);
  selectPart(union);
  setMessage('Union created');
});
document.getElementById('separate-parts').addEventListener('click', () => {
  if (playtesting || selectedPart?.className !== 'UnionOperation') return setMessage('Select a Union to separate');
  const union = selectedPart;
  const parts = separateUnion(union);
  if (!parts.length) return setMessage('Union has no saved source parts');
  removePartMesh(union);
  world.parts.splice(world.parts.indexOf(union), 1, ...parts);
  for (const part of parts) createMesh(part);
  selectPartSet(parts.map(item => item.id));
  setMessage('Union separated');
});

function ungroupSelectedModel() {
  const model = selectedModel;
  if (playtesting || !model || model.character) return;
  for (const item of [...world.parts, ...world.models, ...world.instances]) {
    if (item.parentId !== model.id) continue;
    item.parentId = canParentInstance(item.className, model.parentId, world.instances, [...world.parts, ...world.models]) || item.className === 'Model' || world.parts.includes(item)
      ? model.parentId : 'workspace';
  }
  world.models.splice(world.models.indexOf(model), 1);
  refreshStorageVisibility();
  selectModel(null);
  renderGuiPreview();
  setMessage(`${model.name} ungrouped`);
}

function copySelectedParts() {
  if (playtesting || selectedDecal) return;
  const ids = selectedModel ? [selectedModel.id] : [...selectedPartIds];
  if (!ids.length) return;
  studioClipboard = copyStudioSelection(world, ids);
  clipboardPasteNumber = 0;
  if (studioClipboard) setMessage(`${studioClipboard.parts.length} part${studioClipboard.parts.length === 1 ? '' : 's'} copied`);
}

function pasteCopiedParts() {
  if (playtesting || !studioClipboard) return;
  let pasted;
  try { pasted = pasteStudioSelection(world, studioClipboard, clipboardPasteNumber + 1); }
  catch (error) { setMessage(error.message || 'Could not paste parts'); return; }
  clipboardPasteNumber++;
  world.models.push(...pasted.models);
  world.parts.push(...pasted.parts);
  world.instances.push(...pasted.instances);
  for (const part of pasted.parts) createMesh(part);
  for (const model of pasted.models.filter(item => item.character)) ensureCharacterRig(model);
  renderGuiPreview();
  const rootModel = pasted.models.find(item => pasted.rootIds.includes(item.id));
  if (rootModel) selectModel(rootModel);
  else {
    const roots = pasted.parts.filter(item => pasted.rootIds.includes(item.id));
    selectPart(roots[0] || pasted.parts[0] || null);
    for (const part of roots.slice(1)) selectedPartIds.add(part.id);
    if (roots.length > 1) { transform.detach(); refreshSelectionHelpers(); renderExplorer(); showProperties(); }
  }
  setMessage(`${pasted.parts.length} part${pasted.parts.length === 1 ? '' : 's'} pasted`);
}
document.getElementById('model-ungroup').addEventListener('click', ungroupSelectedModel);
document.getElementById('model-name').addEventListener('change', event => {
  if (!selectedModel) return;
  selectedModel.name = event.target.value.trim().slice(0, 60) || 'Model';
  renderExplorer();
  showProperties();
});
document.getElementById('character-anchor').addEventListener('change', event => {
  if (!selectedModel?.character) return;
  selectedModel.character.anchored = event.target.checked;
  for (const part of getModelParts(selectedModel)) part.anchored = event.target.checked;
});

function addDecal(parentId) {
  if (playtesting) return;
  const part = world.parts.find(item => item.id === parentId) || selectedPart;
  if (!part) return;
  const decal = { id: crypto.randomUUID(), name: 'Decal', face: selectedPart?.id === part.id ? selectedFace : 'Top', texture: '' };
  part.decals.push(decal);
  selectDecal(part, decal);
  setMessage(`Decal inserted on ${decal.face} face`);
}

function addInstance(className, parentId) {
  if (playtesting || !canParentInstance(className, parentId, world.instances, [...world.parts, ...world.models])) return;
  const item = createInstance(className, parentId);
  world.instances.push(item);
  renderGuiPreview();
  selectInstance(item);
  setMessage(`${className} inserted`);
}

function selectTool(tool) {
  selectedTool = tool;
  const editingTerrain = tool === 'terrain';
  document.getElementById('terrain-panel').hidden = !editingTerrain;
  viewport.classList.toggle('terrain-active', editingTerrain);
  if (!editingTerrain) brushOutline.visible = false;
  document.querySelectorAll('[data-tool]').forEach(button => {
    const active = button.dataset.tool === tool;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (selectedPart && selectedPartIds.size === 1 && !selectedDecal && tool !== 'select' && !editingTerrain && meshes.get(selectedPart.id)?.visible) {
    transform.setMode({ move: 'translate', scale: 'scale', rotate: 'rotate' }[tool]);
    transform.attach(meshes.get(selectedPart.id));
  } else if (selectedModel) attachModelPivot();
  else transform.detach();
}
document.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => selectTool(button.dataset.tool)));

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerStart = null;
let partDrag = null;
const partDragPoint = new THREE.Vector3();
function showSelectionBox(start, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.max(rect.left, Math.min(rect.right, clientX));
  const y = Math.max(rect.top, Math.min(rect.bottom, clientY));
  selectionBox.hidden = false;
  selectionBox.style.left = `${Math.min(start.x, x) - rect.left}px`;
  selectionBox.style.top = `${Math.min(start.y, y) - rect.top}px`;
  selectionBox.style.width = `${Math.abs(x - start.x)}px`;
  selectionBox.style.height = `${Math.abs(y - start.y)}px`;
}
function partsInSelectionBox(start, endX, endY) {
  const rect = canvas.getBoundingClientRect();
  const selection = {
    minX: Math.min(start.x, endX) - rect.left, maxX: Math.max(start.x, endX) - rect.left,
    minY: Math.min(start.y, endY) - rect.top, maxY: Math.max(start.y, endY) - rect.top
  };
  camera.updateMatrixWorld();
  const bounds = new THREE.Box3();
  const found = [];
  for (const part of world.parts) {
    const mesh = meshes.get(part.id);
    if (!mesh?.visible) continue;
    mesh.updateMatrixWorld(true);
    bounds.setFromObject(mesh);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const corner = new THREE.Vector3(x, y, z);
      if (corner.clone().applyMatrix4(camera.matrixWorldInverse).z >= -camera.near) continue;
      corner.project(camera);
      const screenX = (corner.x + 1) * rect.width / 2;
      const screenY = (1 - corner.y) * rect.height / 2;
      minX = Math.min(minX, screenX); maxX = Math.max(maxX, screenX);
      minY = Math.min(minY, screenY); maxY = Math.max(maxY, screenY);
    }
    if (maxX >= selection.minX && minX <= selection.maxX && maxY >= selection.minY && minY <= selection.maxY) found.push(part.id);
  }
  return found;
}
function setCanvasRay(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}
function finishPartDrag(releasePointer = true) {
  if (!partDrag) return;
  if (releasePointer && canvas.hasPointerCapture(partDrag.pointerId)) canvas.releasePointerCapture(partDrag.pointerId);
  if (partDrag.moved) setMessage(partDrag.parts.length === 1 ? `${partDrag.part.name} moved` : `${partDrag.parts.length} parts moved`);
  partDrag = null;
  canvas.style.cursor = '';
  orbit.enabled = !lookingAround && !transform.dragging;
}
let terrainRenderPending = false;
const terrainDirty = new Set();
function scheduleTerrainRender(keys) {
  for (const key of keys) terrainDirty.add(key);
  if (terrainRenderPending) return;
  terrainRenderPending = true;
  requestAnimationFrame(() => {
    terrainRenderPending = false;
    if (terrainDirty.size) terrainRenderer.rebuild(terrainMap, terrainDirty);
    terrainDirty.clear();
    renderExplorer();
  });
}
function updateTerrainHistory() {
  document.getElementById('terrain-undo').disabled = !terrainUndo.length;
  document.getElementById('terrain-redo').disabled = !terrainRedo.length;
}
function commitTerrainStroke() {
  if (!terrainStroke) return;
  const changes = [...terrainStroke].filter(([, change]) => change.before !== change.after);
  terrainStroke = null;
  terrainStrokeY = null;
  if (!changes.length) return;
  terrainUndo.push(changes);
  if (terrainUndo.length > 50) terrainUndo.shift();
  terrainRedo.length = 0;
  updateTerrainHistory();
  setMessage(`${changes.length} terrain cell${changes.length === 1 ? '' : 's'} edited`);
}
function applyTerrainHistory(from, to, field) {
  commitTerrainStroke();
  const changes = from.pop();
  if (!changes) return;
  for (const [key, change] of changes) {
    if (change[field] === undefined) terrainMap.delete(key);
    else terrainMap.set(key, change[field]);
  }
  terrainCells = terrainCellCount(terrainMap);
  to.push(changes);
  scheduleTerrainRender(changes.map(([key]) => key));
  updateTerrainHistory();
}
document.getElementById('terrain-undo').addEventListener('click', () => applyTerrainHistory(terrainUndo, terrainRedo, 'before'));
document.getElementById('terrain-redo').addEventListener('click', () => applyTerrainHistory(terrainRedo, terrainUndo, 'after'));
document.getElementById('terrain-close').addEventListener('click', () => selectTool('select'));
document.querySelectorAll('[data-terrain-mode]').forEach(button => button.addEventListener('click', () => {
  terrainMode = button.dataset.terrainMode;
  document.querySelectorAll('[data-terrain-mode]').forEach(item => {
    const active = item === button;
    item.classList.toggle('active', active);
    item.setAttribute('aria-pressed', String(active));
  });
}));
document.getElementById('terrain-size').addEventListener('input', event => {
  document.getElementById('terrain-size-value').value = event.target.value;
});
function terrainTarget(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  let hit = raycaster.intersectObjects(baseplate.visible ? [terrainRenderer.group, baseplate] : [terrainRenderer.group], true)[0];
  if (!hit && terrainMode === 'add' && !baseplate.visible) {
    const point = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (point) hit = { object: baseplate, point };
  }
  if (!hit || (hit.object === baseplate && terrainMode !== 'add')) return null;
  const x = Math.floor(hit.point.x / 4), z = Math.floor(hit.point.z / 4);
  const column = terrainRenderer.columns.get(`${x},${z}`);
  let y = terrainMode === 'add' ? (column ? column.y + 1 : 0) : column?.y;
  if (hit.object.userData.water) {
    const waterY = Math.floor((hit.point.y - 0.05) / 4);
    y = terrainMode === 'add' ? waterY + 1 : waterY;
  }
  if (y === undefined) return null;
  const cell = [x, y, z];
  if (Math.abs(cell[0]) > TERRAIN_XZ_LIMIT || cell[1] < TERRAIN_Y_MIN || cell[1] > TERRAIN_Y_MAX || Math.abs(cell[2]) > TERRAIN_XZ_LIMIT) return null;
  return cell;
}
function brushTerrain(cell) {
  const size = Number(document.getElementById('terrain-size').value);
  const material = document.getElementById('terrain-material').value;
  let changed = false;
  const changedKeys = [];
  for (let dx = -size + 1; dx < size; dx++) for (let dz = -size + 1; dz < size; dz++) {
    if (dx * dx + dz * dz >= size * size) continue;
    const x = cell[0] + dx, y = cell[1], z = cell[2] + dz;
    if (Math.abs(x) > TERRAIN_XZ_LIMIT || Math.abs(z) > TERRAIN_XZ_LIMIT) continue;
    const key = terrainKey(x, z);
    const before = terrainMap.get(key);
    if (terrainMode === 'add' && before && before.y >= y) continue;
    if (terrainMode !== 'add' && before === undefined) continue;
    const after = terrainMode === 'subtract'
      ? (before.y <= 0 ? undefined : { y: before.y - 1, material: before.material })
      : { y: terrainMode === 'paint' ? before.y : y, material };
    if (before?.y === after?.y && before?.material === after?.material) continue;
    const added = (after ? Math.max(1, after.y + 1) : 0) - (before ? Math.max(1, before.y + 1) : 0);
    if (terrainCells + added > TERRAIN_LIMIT) {
      setMessage(`Terrain limit reached (${TERRAIN_LIMIT.toLocaleString()} cells)`);
      continue;
    }
    if (!terrainStroke.has(key)) terrainStroke.set(key, { before, after });
    else terrainStroke.get(key).after = after;
    if (after === undefined) terrainMap.delete(key);
    else terrainMap.set(key, after);
    terrainCells += added;
    changed = true;
    changedKeys.push(key);
  }
  if (changed) scheduleTerrainRender(changedKeys);
}
function moveTerrainPointer(event) {
  if (selectedTool !== 'terrain' || playtesting) return;
  const cell = terrainTarget(event);
  brushOutline.visible = !!cell;
  if (!cell) return;
  if (terrainStroke && terrainMode !== 'paint') {
    if (terrainStrokeY === null) terrainStrokeY = cell[1];
    else cell[1] = terrainStrokeY;
  }
  const radiusScale = Number(document.getElementById('terrain-size').value) * 2 - 1;
  brushOutline.scale.set(radiusScale, radiusScale, radiusScale);
  brushOutline.position.set(cell[0] * 4 + 2,
    terrainSurfaceHeight(terrainRenderer.columns, cell[0] * 4 + 2, cell[2] * 4 + 2) + 0.2,
    cell[2] * 4 + 2);
  if (terrainStroke) brushTerrain(cell);
}
canvas.addEventListener('pointermove', moveTerrainPointer);
canvas.addEventListener('pointerleave', () => { if (!terrainStroke) brushOutline.visible = false; });
function stopLookingAround() {
  lookingAround = false;
  orbit.enabled = !transform.dragging;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('pointerdown', event => {
  if (playtesting) return;
  canvas.focus();
  if (event.button === 2) {
    event.preventDefault();
    pointerStart = null;
    selectionBox.hidden = true;
    camera.getWorldDirection(freecamForward);
    freecamYaw = Math.atan2(-freecamForward.x, -freecamForward.z);
    freecamPitch = Math.asin(THREE.MathUtils.clamp(-freecamForward.y, -1, 1));
    lookingAround = true;
    orbit.enabled = false;
    try {
      Promise.resolve(canvas.requestPointerLock?.()).then(() => {
        if (!lookingAround && document.pointerLockElement === canvas) document.exitPointerLock();
      }).catch(() => {});
    } catch { /* Mouse drag still works if pointer lock is unavailable. */ }
  } else if (event.button === 0) {
    if (selectedTool === 'terrain') {
      event.preventDefault();
      orbit.enabled = false;
      terrainStroke = new Map();
      terrainStrokeY = null;
      canvas.setPointerCapture(event.pointerId);
      moveTerrainPointer(event);
      return;
    }
    if (!transform.dragging && (selectedTool === 'select' || selectedTool === 'move')) {
      setCanvasRay(event);
      const hit = raycaster.intersectObjects([...meshes.values()].filter(mesh => mesh.visible), false)[0];
      const part = hit && world.parts.find(item => item.id === hit.object.userData.partId);
      if (part) {
        const model = modelForPart(part);
        const additive = event.ctrlKey || event.metaKey;
        const keepGroup = !model && !additive && selectedPartIds.size > 1 && selectedPartIds.has(part.id);
        if (model) selectModel(model);
        else if (!keepGroup) selectPart(part, additive);
        selectedFace = ['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back'][hit.face?.materialIndex] || 'Top';
        showProperties();
        if (additive && !model) { pointerStart = null; selectionBox.hidden = true; return; }
        const draggingParts = model ? getModelParts(model).filter(item => meshes.get(item.id)?.visible)
          : keepGroup ? world.parts.filter(item => selectedPartIds.has(item.id) && meshes.get(item.id)?.visible) : [part];
        partDrag = {
          pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
          part, model, parts: draggingParts.map(item => ({ part: item, position: meshes.get(item.id).position.clone() })), hitPoint: hit.point.clone(),
          plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y), moved: false
        };
        pointerStart = null;
        selectionBox.hidden = true;
        orbit.enabled = false;
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = 'grabbing';
        return;
      }
    }
    if (transform.dragging) return;
    pointerStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, additive: event.ctrlKey || event.metaKey };
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', event => {
  if (pointerStart && event.pointerId === pointerStart.pointerId && !transform.dragging &&
      Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 4) {
    showSelectionBox(pointerStart, event.clientX, event.clientY);
  }
  if (!partDrag || event.pointerId !== partDrag.pointerId || playtesting) return;
  if (!partDrag.moved && Math.hypot(event.clientX - partDrag.startX, event.clientY - partDrag.startY) <= 3) return;
  partDrag.moved = true;
  setCanvasRay(event);
  if (!raycaster.ray.intersectPlane(partDrag.plane, partDragPoint)) return;
  const deltaX = Math.round(partDragPoint.x - partDrag.hitPoint.x);
  const deltaZ = Math.round(partDragPoint.z - partDrag.hitPoint.z);
  for (const entry of partDrag.parts) {
    const mesh = meshes.get(entry.part.id);
    if (!mesh) continue;
    mesh.position.set(entry.position.x + deltaX, entry.position.y, entry.position.z + deltaZ);
  }
  let lift = 0;
  for (const entry of partDrag.parts) {
    const mesh = meshes.get(entry.part.id);
    if (mesh) lift = Math.max(lift, terrainLiftForMesh(mesh));
  }
  for (const entry of partDrag.parts) {
    const mesh = meshes.get(entry.part.id);
    if (!mesh) continue;
    mesh.position.y += Math.ceil(Math.max(0, lift - 0.00001));
    entry.part.position = mesh.position.toArray().map(value => +value.toFixed(3));
  }
  if (partDrag.model && selectedModel?.id === partDrag.model.id) attachModelPivot();
  showProperties();
});
document.addEventListener('pointermove', event => {
  if (!lookingAround || playtesting) return;
  freecamYaw -= event.movementX * 0.003;
  freecamPitch = THREE.MathUtils.clamp(freecamPitch + event.movementY * 0.003, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  freecamForward.set(
    -Math.sin(freecamYaw) * Math.cos(freecamPitch),
    -Math.sin(freecamPitch),
    -Math.cos(freecamYaw) * Math.cos(freecamPitch)
  );
  const distance = camera.position.distanceTo(orbit.target);
  orbit.target.copy(camera.position).addScaledVector(freecamForward, distance);
  camera.lookAt(orbit.target);
});
document.addEventListener('pointerup', event => {
  if (event.button === 2 && lookingAround) stopLookingAround();
});
document.addEventListener('pointerlockchange', () => {
  if (lookingAround && document.pointerLockElement !== canvas) stopLookingAround();
  else if (!lookingAround && document.pointerLockElement === canvas) document.exitPointerLock();
});
window.addEventListener('blur', () => {
  freecamKeys.clear();
  finishPartDrag();
  pointerStart = null;
  selectionBox.hidden = true;
  if (lookingAround) stopLookingAround();
});
canvas.addEventListener('blur', () => freecamKeys.clear());
canvas.addEventListener('pointerup', event => {
  if (partDrag && event.pointerId === partDrag.pointerId) {
    finishPartDrag(false);
    return;
  }
  if (event.button === 0 && terrainStroke) {
    commitTerrainStroke();
    orbit.enabled = !lookingAround;
    return;
  }
  if (event.button !== 0 || !pointerStart || event.pointerId !== pointerStart.pointerId) return;
  const start = pointerStart;
  pointerStart = null;
  selectionBox.hidden = true;
  if (canvas.hasPointerCapture(start.pointerId)) canvas.releasePointerCapture(start.pointerId);
  if (transform.dragging) return;
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) {
    selectPartSet(partsInSelectionBox(start, event.clientX, event.clientY), start.additive);
    return;
  }
  setCanvasRay(event);
  const hit = raycaster.intersectObjects([...meshes.values(), baseplate].filter(mesh => mesh.visible), false)[0];
  const part = hit ? world.parts.find(item => item.id === hit.object.userData.partId) : null;
  if (part) {
    const model = modelForPart(part);
    if (model && !(selectedTool === 'rotate' && part.characterBone === 'Head_01')) selectModel(model);
    else selectPart(part, start.additive);
  }
  else if (hit?.object === baseplate && !start.additive) selectBaseplate();
  else if (!start.additive) selectPart(null);
  if (part && hit?.face && !selectedModel) {
    selectedFace = ['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back'][hit.face.materialIndex] || 'Top';
    showProperties();
    setMessage(`${part.name} · ${selectedFace} face selected`);
  }
});
canvas.addEventListener('pointercancel', () => { finishPartDrag(); pointerStart = null; selectionBox.hidden = true; commitTerrainStroke(); orbit.enabled = !lookingAround; });

anchorButton.addEventListener('click', () => {
  if (selectedModel?.character) {
    selectedModel.character.anchored = !selectedModel.character.anchored;
    for (const part of getModelParts(selectedModel)) part.anchored = selectedModel.character.anchored;
    showProperties();
    return;
  }
  if (!selectedPart) return;
  selectedPart.anchored = !selectedPart.anchored;
  showProperties();
});

document.getElementById('prop-name').addEventListener('change', event => {
  if (!selectedPart) return;
  selectedPart.name = event.target.value.trim().slice(0, 60) || selectedPart.className;
  renderExplorer();
  showProperties();
});
for (const [id, array, index] of [
  ['x', 'position', 0], ['y', 'position', 1], ['z', 'position', 2],
  ['sx', 'size', 0], ['sy', 'size', 1], ['sz', 'size', 2],
  ['rx', 'rotation', 0], ['ry', 'rotation', 1], ['rz', 'rotation', 2]
]) {
  document.getElementById(`prop-${id}`).addEventListener('change', event => {
    if (!selectedPart) return;
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return showProperties();
    selectedPart[array][index] = array === 'size' ? Math.max(0.2, Math.min(512, value)) : Math.max(-2000, Math.min(2000, value));
    applyPartToMesh(selectedPart);
    showProperties();
  });
}
document.getElementById('prop-insert-face').addEventListener('change', event => {
  selectedFace = event.target.value;
  if (selectedPart) setMessage(`${selectedPart.name} · ${selectedFace} face selected`);
});
document.getElementById('prop-material').addEventListener('change', event => {
  if (!selectedPart) return;
  selectedPart.material = event.target.value;
  applyPartToMesh(selectedPart);
});
document.getElementById('prop-transparency').addEventListener('change', event => {
  if (!selectedPart) return;
  const value = Number(event.target.value);
  if (!Number.isFinite(value)) return showProperties();
  selectedPart.transparency = Math.max(0, Math.min(1, value));
  applyPartToMesh(selectedPart);
  showProperties();
});
document.getElementById('instance-click-distance').addEventListener('change', event => {
  if (selectedInstance?.className !== 'ClickDetector') return;
  const value = Number(event.target.value);
  if (!Number.isFinite(value)) return showProperties();
  selectedInstance.maxActivationDistance = Math.max(1, Math.min(256, value));
  showProperties();
});
document.getElementById('prop-anchor').addEventListener('change', event => {
  if (!selectedPart) return;
  selectedPart.anchored = event.target.checked;
  showProperties();
});
document.getElementById('decal-name').addEventListener('change', event => {
  if (!selectedDecal) return;
  selectedDecal.name = event.target.value.trim().slice(0, 60) || 'Decal';
  renderExplorer();
  showProperties();
});
document.getElementById('decal-face').addEventListener('change', event => {
  if (!selectedDecal) return;
  selectedDecal.face = event.target.value;
  selectedFace = selectedDecal.face;
  applyDecals(meshes.get(selectedPart.id), selectedPart);
  setMessage(`Decal moved to ${selectedFace} face`);
});
document.getElementById('instance-name').addEventListener('change', event => {
  if (!selectedInstance) return;
  selectedInstance.name = event.target.value.trim().slice(0, 60) || selectedInstance.className;
  if (!scriptEditor.hidden) document.getElementById('script-editor-title').textContent = selectedInstance.name;
  renderExplorer();
  showProperties();
});
for (const axis of ['x', 'y', 'z']) document.getElementById(`model-size-${axis}`).addEventListener('change', event => {
  if (!selectedModel) return;
  const bounds = modelBounds(selectedModel);
  const size = bounds.getSize(new THREE.Vector3());
  const wanted = Math.round(Number(event.target.value));
  if (!Number.isFinite(wanted) || wanted < 1 || wanted > 2000 || size[axis] < 0.001) return showProperties();
  const factors = [1, 1, 1];
  factors[['x', 'y', 'z'].indexOf(axis)] = wanted / size[axis];
  resizeModel(selectedModel, factors, bounds.getCenter(new THREE.Vector3()));
  attachModelPivot();
  showProperties();
});
for (const key of ['enabled', 'visible', 'text', 'x', 'y', 'width', 'height', 'backgroundColor', 'backgroundTransparency', 'outlineWidth', 'outlineColor', 'textColor', 'textSize', 'font', 'image']) {
  const field = document.getElementById(`instance-${key}`);
  field.addEventListener('change', async () => {
    const item = selectedInstance;
    if (!item) return;
    let value = field.type === 'checkbox' ? field.checked : field.value;
    if (field.type === 'number') {
      value = Number(value);
      if (!Number.isFinite(value)) return showProperties();
      const min = Number(field.min), max = Number(field.max);
      value = Math.max(min, Math.min(max, value));
      if (key !== 'backgroundTransparency') value = Math.round(value);
    }
    if (key === 'image' && value) {
      if (!validAssetId(value)) { setMessage('Use an image asset ID such as lrpblxassetid://…'); return showProperties(); }
      try {
        const response = await fetch(`/api/decal-assets/${value.slice('lrpblxassetid://'.length)}?meta=1`);
        if (!response.ok) throw new Error('Image asset not found. Sound asset IDs cannot be images.');
        if (selectedInstance !== item) return;
      } catch (error) { setMessage(error.message); return showProperties(); }
    }
    item[key] = value;
    renderGuiPreview();
    showProperties();
  });
}
scriptSource.addEventListener('input', () => {
  if (selectedInstance && ['Script', 'LocalScript'].includes(selectedInstance.className)) {
    selectedInstance.source = scriptSource.value.slice(0, 20000);
    selectedInstance.sourceByLanguage ||= {};
    selectedInstance.sourceByLanguage[selectedInstance.language || 'javascript'] = selectedInstance.source;
  }
});
scriptCodingMode.addEventListener('change', () => {
  if (!selectedInstance || !['Script', 'LocalScript'].includes(selectedInstance.className)) return;
  selectedInstance.codingMode = scriptCodingMode.value;
  renderScriptEditor();
});
scriptLanguage.addEventListener('change', () => {
  const item = selectedInstance;
  if (!item || !['Script', 'LocalScript'].includes(item.className)) return;
  item.sourceByLanguage ||= {};
  item.sourceByLanguage[item.language || 'javascript'] = item.source;
  item.language = scriptLanguage.value;
  item.source = item.sourceByLanguage[item.language] ?? (item.language === 'luau' ? NEW_LUAU_SOURCE : '// JavaScript game API: game.hint("Hello");\n');
  renderScriptEditor();
});
document.getElementById('connector-add').addEventListener('click', () => {
  const item = selectedInstance;
  if (!item || !['Script', 'LocalScript'].includes(item.className)) return;
  if (item.connectors.length >= 60) return setMessage('A script can have up to 60 event stacks.');
  item.connectors.push(newConnector());
  renderConnectors();
});
scriptSource.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const start = scriptSource.selectionStart, end = scriptSource.selectionEnd;
  scriptSource.setRangeText('  ', start, end, 'end');
  scriptSource.dispatchEvent(new Event('input'));
});
document.getElementById('instance-image-upload').addEventListener('click', () => document.getElementById('instance-image-file').click());
document.getElementById('instance-image-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  const item = selectedInstance;
  if (!file || item?.className !== 'ImageButton') return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    setMessage('Choose a PNG, JPEG, WebP, or GIF under 5 MB');
    return;
  }
  try {
    const response = await uploadStudioAsset('/api/decal-assets', file);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed');
    if (!world.instances.includes(item)) return;
    item.image = result.assetId;
    renderGuiPreview();
    if (selectedInstance === item) showProperties();
    setMessage(`Image saved as ${result.assetId}`);
  } catch (error) { setMessage(error.message || 'Could not upload image'); }
});
document.getElementById('tool-show-item-icon').addEventListener('change', event => {
  if (selectedInstance?.className !== 'Tool') return;
  selectedInstance.showItemIcon = event.target.checked;
});
document.getElementById('tool-image').addEventListener('change', async event => {
  const tool = selectedInstance;
  if (tool?.className !== 'Tool') return;
  const value = event.target.value.trim().toLowerCase();
  if (value && !validAssetId(value)) { setMessage('Use an image asset ID such as lrpblxassetid://…'); return showProperties(); }
  if (value) {
    try {
      const response = await fetch(`/api/decal-assets/${value.slice('lrpblxassetid://'.length)}?meta=1`);
      if (!response.ok) throw new Error('Image asset not found');
    } catch (error) { setMessage(error.message); return showProperties(); }
  }
  if (selectedInstance !== tool) return;
  tool.image = value;
  showProperties();
  setMessage('Tool image updated');
});
document.getElementById('tool-image-upload').addEventListener('click', () => document.getElementById('tool-image-file').click());
document.getElementById('tool-image-file').addEventListener('change', async event => {
  const tool = selectedInstance;
  const file = event.target.files?.[0];
  event.target.value = '';
  if (tool?.className !== 'Tool' || !file) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024)
    return setMessage('Choose a PNG, JPEG, WebP, or GIF under 5 MB');
  try {
    const response = await uploadStudioAsset('/api/decal-assets', file);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed');
    if (!world.instances.includes(tool)) return;
    tool.image = result.assetId;
    if (selectedInstance === tool) showProperties();
    setMessage(`Tool image saved as ${result.assetId}`);
  } catch (error) { setMessage(error.message || 'Could not upload image'); }
});
document.getElementById('tool-grip-open').addEventListener('click', async () => {
  const tool = selectedInstance;
  if (tool?.className !== 'Tool') return;
  const handle = world.parts.find(part => part.parentId === tool.id && part.name === 'Handle' && ['Part', 'UnionOperation'].includes(part.className));
  if (!handle) return setMessage('Add a Part or Union named Handle inside this Tool first');
  try {
    toolGripDialog.showModal();
    await toolGripEditor.open(tool, handle, world.parts.filter(part => part.parentId === tool.id));
  } catch (error) {
    toolGripDialog.close();
    setMessage(error.message || 'Could not open Tool Grip Editor');
  }
});
document.getElementById('instance-soundId').addEventListener('change', async event => {
  const item = selectedInstance;
  if (item?.className !== 'Sound') return;
  const value = event.target.value.trim().toLowerCase();
  if (value && !validAssetId(value)) { setMessage('Use a sound asset ID such as lrpblxassetid://…'); return showProperties(); }
  if (value) {
    try {
      const response = await fetch(`/api/sound-assets/${value.slice('lrpblxassetid://'.length)}?meta=1`);
      if (!response.ok) throw new Error('Sound asset not found. Image asset IDs cannot be sounds.');
    } catch (error) { setMessage(error.message); return showProperties(); }
  }
  if (selectedInstance !== item) return;
  item.soundId = value;
  showProperties();
});
for (const [id, key, min, max] of [['volume', 'volume', 0, 1], ['distance', 'maxDistance', 5, 1000]]) {
  document.getElementById(`instance-sound-${id}`).addEventListener('change', event => {
    if (selectedInstance?.className !== 'Sound') return;
    const value = Number(event.target.value);
    if (Number.isFinite(value)) selectedInstance[key] = Math.max(min, Math.min(max, value));
    showProperties();
  });
}
for (const key of ['looped', 'playing']) document.getElementById(`instance-sound-${key}`).addEventListener('change', event => {
  if (selectedInstance?.className !== 'Sound') return;
  selectedInstance[key] = event.target.checked;
});
document.getElementById('instance-sound-upload').addEventListener('click', () => document.getElementById('instance-sound-file').click());
document.getElementById('instance-sound-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  const item = selectedInstance;
  if (!file || item?.className !== 'Sound') return;
  const type = file.type || ({ mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg' }[file.name.split('.').pop().toLowerCase()]);
  if (!['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg'].includes(type) || file.size > 10 * 1024 * 1024) return setMessage('Choose an MP3, WAV, or OGG file under 10 MB');
  try {
    const response = await uploadStudioAsset('/api/sound-assets', file, type);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed');
    if (!world.instances.includes(item)) return;
    item.soundId = result.assetId;
    if (selectedInstance === item) showProperties();
    setMessage(`Sound saved as ${result.assetId}`);
  } catch (error) { setMessage(error.message || 'Could not upload sound'); }
});
let soundPreview = null;
document.getElementById('instance-sound-stop').addEventListener('click', () => {
  if (!soundPreview) return;
  soundPreview.pause();
  soundPreview.currentTime = 0;
  soundPreview = null;
  setMessage('Sound preview stopped');
});
document.getElementById('instance-sound-preview').addEventListener('click', () => {
  const item = selectedInstance;
  if (item?.className !== 'Sound' || !validAssetId(item.soundId)) return;
  if (soundPreview) { soundPreview.pause(); soundPreview = null; }
  const audio = new Audio(`/api/sound-assets/${item.soundId.slice('lrpblxassetid://'.length)}`);
  audio.volume = item.volume;
  soundPreview = audio;
  audio.addEventListener('ended', () => { if (soundPreview === audio) soundPreview = null; }, { once: true });
  audio.play().catch(() => { if (soundPreview === audio) setMessage('Sound preview could not play'); });
});
document.getElementById('script-editor-close').addEventListener('click', () => { scriptEditor.hidden = true; });
document.getElementById('open-script-editor').addEventListener('click', () => {
  if (!selectedInstance || !['Script', 'LocalScript'].includes(selectedInstance.className)) return;
  scriptEditor.hidden = false;
  renderScriptEditor();
  if (selectedInstance.codingMode !== 'connectors') scriptSource.focus();
});
document.getElementById('gui-add-local-script').addEventListener('click', () => {
  if (selectedInstance && GUI_CLASSES.has(selectedInstance.className)) addInstance('LocalScript', selectedInstance.id);
});
document.getElementById('gui-add-script').addEventListener('click', () => {
  if (selectedInstance && GUI_CLASSES.has(selectedInstance.className)) addInstance('Script', selectedInstance.id);
});
document.getElementById('decal-texture').addEventListener('change', async event => {
  const decal = selectedDecal;
  const part = selectedPart;
  if (!decal || !part) return;
  const entered = event.target.value.trim();
  const value = entered === SPAWN_DECAL_TEXTURE ? entered : entered.toLowerCase();
  if (value && value !== SPAWN_DECAL_TEXTURE && !validAssetId(value)) {
    event.target.value = decal.texture;
    setMessage('Use an image asset ID such as lrpblxassetid://…');
    return;
  }
  try {
    if (value && value !== SPAWN_DECAL_TEXTURE) {
      const id = value.slice('lrpblxassetid://'.length);
      const response = await fetch(`/api/decal-assets/${id}?meta=1`);
      if (!response.ok) throw new Error('Image asset not found. Sound asset IDs cannot be decals.');
      const asset = await response.json();
      if (asset.kind !== 'image') throw new Error('This asset is not an image.');
    }
    if (!part.decals.includes(decal)) return;
    decal.texture = value;
    applyDecals(meshes.get(part.id), part);
    if (selectedDecal === decal) showProperties();
    setMessage(value ? 'Decal image applied' : 'Decal image removed');
  } catch (error) {
    if (selectedDecal === decal) event.target.value = decal.texture;
    setMessage(error.message || 'Could not use this image asset');
  }
});
const decalFile = document.getElementById('decal-file');
document.getElementById('decal-upload-button').addEventListener('click', () => decalFile.click());
decalFile.addEventListener('change', async () => {
  const file = decalFile.files?.[0];
  const decal = selectedDecal;
  const part = selectedPart;
  decalFile.value = '';
  if (!file || !decal || !part) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    setMessage('Choose a PNG, JPEG, WebP, or GIF under 5 MB');
    return;
  }
  const button = document.getElementById('decal-upload-button');
  button.disabled = true;
  setMessage('Uploading decal image…');
  try {
    const response = await uploadStudioAsset('/api/decal-assets', file);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Upload failed');
    if (!part.decals.includes(decal)) return;
    decal.texture = result.assetId;
    applyDecals(meshes.get(part.id), part);
    if (selectedDecal === decal) showProperties();
    setMessage(`Decal saved as ${result.assetId}`);
  } catch (error) {
    setMessage(error.message || 'Could not upload decal image');
  } finally {
    button.disabled = false;
  }
});

function deleteSelected() {
  if (playtesting) return;
  if (selectedCharacterChild) {
    const { model, kind, item } = selectedCharacterChild;
    if (kind === 'clothing') model.character.clothing = model.character.clothing.filter(entry => entry !== item);
    else if (kind === 'face') model.character.face.image = '';
    else if (kind === 'hat') model.character.avatar.hat = null;
    else return;
    characterRigs.get(model.id)?.refreshAppearance();
    selectCharacterChild(model, 'humanoid');
    if (kind === 'hat') setMessage('Hat deleted');
    return;
  }
  if (selectedBaseplate) {
    world.baseplateEnabled = false;
    baseplate.visible = false;
    for (const item of [...world.parts, ...world.models, ...world.instances]) {
      if (item.parentId === 'baseplate') item.parentId = 'workspace';
    }
    selectPart(null);
    setMessage('Baseplate deleted');
    return;
  }
  if (selectedModel) {
    const doomed = new Set([selectedModel.id]);
    let changed;
    do {
      changed = false;
      for (const item of [...world.models, ...world.parts, ...world.instances]) if (doomed.has(item.parentId) && !doomed.has(item.id)) { doomed.add(item.id); changed = true; }
    } while (changed);
    for (const part of world.parts.filter(item => doomed.has(item.id))) {
      const mesh = meshes.get(part.id);
      if (mesh) { scene.remove(mesh); clearDecals(mesh); mesh.geometry.dispose(); mesh.material.dispose(); meshes.delete(part.id); }
    }
    for (const id of doomed) removeCharacterModel(id);
    world.parts = world.parts.filter(item => !doomed.has(item.id));
    world.models = world.models.filter(item => !doomed.has(item.id));
    world.instances = world.instances.filter(item => !doomed.has(item.id));
    selectModel(null);
    renderGuiPreview();
    setMessage('Model deleted');
    return;
  }
  if (selectedInstance) {
    const doomed = new Set([selectedInstance.id]);
    let changed;
    do {
      changed = false;
      for (const item of [...world.instances, ...world.parts, ...world.models]) if (doomed.has(item.parentId) && !doomed.has(item.id)) { doomed.add(item.id); changed = true; }
    } while (changed);
    for (const part of world.parts.filter(item => doomed.has(item.id))) removePartMesh(part);
    for (const id of doomed) removeCharacterModel(id);
    world.parts = world.parts.filter(item => !doomed.has(item.id));
    world.models = world.models.filter(item => !doomed.has(item.id));
    world.instances = world.instances.filter(item => !doomed.has(item.id));
    selectInstance(null);
    renderGuiPreview();
    setMessage('Instance deleted');
    return;
  }
  if (!selectedPart) return;
  if (selectedDecal) {
    selectedPart.decals.splice(selectedPart.decals.indexOf(selectedDecal), 1);
    applyDecals(meshes.get(selectedPart.id), selectedPart);
    const part = selectedPart;
    selectPart(part);
    setMessage('Decal deleted');
    return;
  }
  const doomed = new Set(selectedPartIds);
  if (!doomed.size) return;
  let changed;
  do {
    changed = false;
    for (const item of world.instances) if (doomed.has(item.parentId) && !doomed.has(item.id)) { doomed.add(item.id); changed = true; }
  } while (changed);
  world.instances = world.instances.filter(item => !doomed.has(item.id));
  const parents = new Map([...world.parts, ...world.models].map(item => [item.id, item.parentId]));
  for (const child of [...world.parts, ...world.models]) {
    if (doomed.has(child.id)) continue;
    while (doomed.has(child.parentId)) child.parentId = parents.get(child.parentId) || 'workspace';
  }
  for (const id of selectedPartIds) {
    const mesh = meshes.get(id);
    if (!mesh) continue;
    scene.remove(mesh);
    clearDecals(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    meshes.delete(id);
  }
  const count = selectedPartIds.size;
  world.parts = world.parts.filter(part => !selectedPartIds.has(part.id));
  selectPart(null);
  renderGuiPreview();
  setMessage(`${count} part${count === 1 ? '' : 's'} deleted`);
}
document.getElementById('delete-baseplate').addEventListener('click', deleteSelected);

function snapshotWorld() {
  return { version: 1, name: world.name, description: world.description, skyColor: world.skyColor, baseplateEnabled: world.baseplateEnabled !== false, terrain: cellsFromTerrainMap(terrainMap), models: world.models.map(item => ({ ...item })), instances: world.instances.map(item => ({ ...item })), parts: world.parts.map(part => ({
    id: part.id, name: part.name, position: [...part.position], size: [...part.size],
    rotation: [...part.rotation], color: part.color, material: part.material, anchored: part.anchored, transparency: part.transparency || 0,
    ...(part.geometryType ? { geometryType: part.geometryType } : {}),
    ...(part.meshAssetId ? { meshAssetId: part.meshAssetId } : {}),
    ...(part.localMesh ? { localMesh: part.localMesh } : {}),
    ...(part.meshTextureAssetId ? { meshTextureAssetId: part.meshTextureAssetId } : {}),
    ...(part.meshScale ? { meshScale: [...part.meshScale] } : {}),
    ...(part.meshOffset ? { meshOffset: [...part.meshOffset] } : {}),
    className: part.className, parentId: part.parentId, characterBone: part.characterBone, spawnDecalAdded: part.spawnDecalAdded,
    negate: !!part.negate, ...(part.unionSources ? { unionSources: part.unionSources.map(source => ({ ...source, position: [...source.position], size: [...source.size], rotation: [...source.rotation] })) } : {}),
    decals: part.decals.map(decal => ({ ...decal }))
  })) };
}

function scheduleAutosave() {
  if (!autosaveReady || publishedGameId || playtesting) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => { saveDraftIfChanged().catch(reportAutosaveError); }, 750);
}

function reportAutosaveError(error) {
  console.warn('Studio auto-save failed', error);
  if (!autosaveFailed) {
    autosaveFailed = true;
    message.textContent = 'Auto-save is unavailable in this browser.';
  }
}

function saveDraftIfChanged() {
  if (!autosaveReady || publishedGameId || playtesting) return autosaveQueue;
  const serialized = JSON.stringify(snapshotWorld());
  if (serialized === lastDraftSnapshot) return autosaveQueue;
  const id = draftId ||= crypto.randomUUID();
  const accountId = user?.id || 'guest';
  autosaveQueue = autosaveQueue.catch(() => {}).then(async () => {
    const number = draftNumber || Math.max(0, ...(await listDrafts(accountId)).map(draft => draft.number || 0)) + 1;
    await saveDraft({ id, accountId, number, updatedAt: Date.now(), world: serialized });
    if (draftId === id) {
      draftNumber = number;
      lastDraftSnapshot = serialized;
    }
    autosaveFailed = false;
  });
  return autosaveQueue;
}

async function openAutosavedGames() {
  autosaveList.replaceChildren();
  try {
    await saveDraftIfChanged();
    const drafts = await listDrafts(user?.id || 'guest');
    if (!drafts.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No auto saved games yet.';
      autosaveList.append(empty);
    }
    for (const draft of drafts) {
      const button = document.createElement('button');
      button.type = 'button';
      const title = document.createElement('strong');
      title.textContent = `Draft ${draft.number}`;
      const date = document.createElement('time');
      date.dateTime = new Date(draft.updatedAt).toISOString();
      date.textContent = new Date(draft.updatedAt).toLocaleString();
      button.append(title, date);
      button.addEventListener('click', async () => {
        try {
          await saveDraftIfChanged();
          const saved = await getDraft(draft.id);
          if (!saved) throw new Error('Draft could not be found.');
          loadWorld(JSON.parse(saved.world), `Draft ${saved.number}.txt`);
          draftId = saved.id;
          draftNumber = saved.number;
          lastDraftSnapshot = JSON.stringify(snapshotWorld());
          autosaveDialog.close();
          setMessage(`Draft ${saved.number} opened`);
        } catch (error) { reportAutosaveError(error); }
      });
      autosaveList.append(button);
    }
  } catch (error) { reportAutosaveError(error); }
  autosaveDialog.showModal();
}
document.getElementById('autosave-close').addEventListener('click', () => autosaveDialog.close());

function downloadWorld(name) {
  const blob = new Blob([JSON.stringify(snapshotWorld(), null, 2)], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.endsWith('.txt') ? name : `${name}.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setMessage(`Saved ${link.download}`);
}

function setFileMenu(open) {
  fileMenu.hidden = !open;
  fileToggle.setAttribute('aria-expanded', String(open));
}
fileToggle.addEventListener('click', () => setFileMenu(fileMenu.hidden));
document.addEventListener('pointerdown', event => {
  if (!fileMenu.hidden && !fileMenu.contains(event.target) && event.target !== fileToggle) setFileMenu(false);
});

async function startPlaytest() {
  if (playtesting) return;
  try {
    user ||= host?.user || await (host?.websim || window.websim)?.getUser();
    const response = await fetch('/api/avatar');
    const saved = response.ok ? await response.json() : null;
    window.__woahsimHost = { user, websim: host?.websim || window.websim,
      avatar: normalizeAvatar(saved?.avatar || host?.avatar || JSON.parse(localStorage.getItem('woahsim-avatar') || 'null')) };
  } catch (error) {
    window.__woahsimHost = { user, websim: host?.websim || window.websim, avatar: normalizeAvatar(host?.avatar || DEFAULT_AVATAR) };
  }
  finishPartDrag();
  finishGuiDrag();
  freecamKeys.clear();
  if (lookingAround) stopLookingAround();
  selectPart(null);
  const playtestWorld = snapshotWorld();
  window.__woahsimPlaytestWorld = playtestWorld;
  try { sessionStorage.setItem('woahsim-studio-world', JSON.stringify(playtestWorld)); }
  catch (error) { console.warn('Could not cache Studio playtest world', error); }
  setToolboxOpen(false);
  playtesting = true;
  document.getElementById('terrain-panel').hidden = true;
  brushOutline.visible = false;
  canvas.hidden = true;
  characterTags.hidden = true;
  guiLayer.hidden = true;
  playFrame.hidden = false;
  playFrame.src = `./game.html?studio=1&run=${Date.now()}`;
  playButton.disabled = true;
  stopButton.disabled = false;
  setMessage('Playtesting in Studio');
}
function stopPlaytest() {
  if (!playtesting) return;
  playtesting = false;
  window.__woahsimPlaytestWorld = null;
  document.getElementById('terrain-panel').hidden = selectedTool !== 'terrain';
  playFrame.src = 'about:blank';
  playFrame.hidden = true;
  canvas.hidden = false;
  characterTags.hidden = false;
  guiLayer.hidden = false;
  playButton.disabled = false;
  stopButton.disabled = true;
  resizeViewport();
  setMessage('Playtest stopped');
}
playButton.addEventListener('click', startPlaytest);
stopButton.addEventListener('click', stopPlaytest);
const outputPanel = document.getElementById('studio-output');
const outputToggle = document.getElementById('output-toggle');
const outputLines = document.getElementById('output-lines');
function showOutput(show) {
  outputPanel.hidden = !show;
  outputToggle.classList.toggle('active', show);
  outputToggle.setAttribute('aria-pressed', String(show));
  requestAnimationFrame(resizeViewport);
}
outputToggle.addEventListener('click', () => showOutput(outputPanel.hidden));
document.getElementById('output-close').addEventListener('click', () => showOutput(false));
document.getElementById('output-clear').addEventListener('click', () => outputLines.replaceChildren());
function addOutputLine(value) {
  const line = document.createElement('div');
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString();
  line.append(time, document.createTextNode(String(value).slice(0, 1000)));
  outputLines.append(line);
  while (outputLines.childElementCount > 200) outputLines.firstElementChild.remove();
  outputLines.scrollTop = outputLines.scrollHeight;
  showOutput(true);
}
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin || event.source !== playFrame.contentWindow) return;
  if (event.data?.type === 'studio:stop') stopPlaytest();
  if (event.data?.type === 'studio:script-log') { setMessage(`Script: ${event.data.text}`); addOutputLine(event.data.text); }
});

function captureIcon() {
  if (terrainDirty.size) {
    terrainRenderer.rebuild(terrainMap, terrainDirty);
    terrainDirty.clear();
  }
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  const icon = document.createElement('canvas');
  icon.width = icon.height = 400;
  const context = icon.getContext('2d');
  const side = Math.min(canvas.width, canvas.height);
  context.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, 400, 400);
  return icon.toDataURL('image/png');
}

function openPublishDialog() {
  if (playtesting) stopPlaytest();
  document.getElementById('publish-name').value = world.name === 'Game' ? '' : world.name;
  document.getElementById('publish-description').value = world.description;
  publishDialog.querySelector('h2').textContent = publishedGameId ? 'Update Published Game' : 'Publish To WOAHSIM As';
  document.getElementById('publish-submit').textContent = publishedGameId ? 'Save Game' : 'Publish';
  publishDialog.showModal();
  document.getElementById('publish-name').focus();
}
document.getElementById('publish-cancel').addEventListener('click', () => publishDialog.close());
let savingPublishedGame = false;
async function savePublishedGame(name = world.name, description = world.description) {
  if (savingPublishedGame) return false;
  savingPublishedGame = true;
  const saveButton = fileMenu.querySelector('[data-file="save"]');
  saveButton.disabled = true;
  try {
    if (!user?.username || user.username === 'anonymous') throw new Error('Sign in to save games.');
    const savedWorld = snapshotWorld();
    savedWorld.name = name;
    savedWorld.description = description;
    const response = await fetch(`/api/published-games/${encodeURIComponent(publishedGameId)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', ...accountSessionHeaders() },
      body: JSON.stringify({ name, description, world: savedWorld })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Save failed');
    world.name = name;
    world.description = description;
    setMessage(`Saved ${name} to WOAHSIM`);
    return true;
  } catch (error) {
    setMessage(error.message || 'Save failed');
    return false;
  } finally {
    savingPublishedGame = false;
    saveButton.disabled = false;
  }
}
document.getElementById('publish-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = document.getElementById('publish-name').value.trim();
  if (!name) return;
  const button = document.getElementById('publish-submit');
  button.disabled = true;
  button.textContent = publishedGameId ? 'Saving...' : 'Publishing...';
  try {
    if (publishedGameId) {
      if (await savePublishedGame(name, document.getElementById('publish-description').value.trim())) publishDialog.close();
      return;
    }
    if (!user?.username || user.username === 'anonymous') throw new Error('Sign in to publish games.');
    const description = document.getElementById('publish-description').value.trim();
    const publishedWorld = snapshotWorld();
    publishedWorld.name = name;
    publishedWorld.description = description;
    const response = await fetch('/api/published-games', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...accountSessionHeaders() },
      body: JSON.stringify({ name, description, world: publishedWorld, icon: captureIcon() })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Publish failed');
    publishedGameId = result.game.id;
    world.name = name;
    world.description = description;
    if (draftId) {
      try { await deleteDraft(draftId); } catch (error) { console.warn('Could not clear published draft', error); }
      draftId = null;
      draftNumber = null;
    }
    publishDialog.close();
    setMessage(`Saved ${name} to WOAHSIM`);
  } catch (error) {
    setMessage(error.message || 'Publish failed');
  } finally {
    button.disabled = false;
    button.textContent = publishedGameId ? 'Save Game' : 'Publish';
  }
});

const fileActions = {
  async new() { try { await saveDraftIfChanged(); loadWorld(newWorld()); setMessage('New game opened'); } catch (error) { reportAutosaveError(error); } },
  open() { openFile.click(); },
  'auto-saved': openAutosavedGames,
  rbxlx() { rbxlxFile.click(); },
  save() { if (publishedGameId) savePublishedGame(); else downloadWorld(fileName); },
  'save-as'() {
    const requested = window.prompt('Save game as', fileName);
    if (!requested) return;
    fileName = requested.trim().replace(/[\\/:*?"<>|]/g, '_');
    if (!fileName.toLowerCase().endsWith('.txt')) fileName += '.txt';
    document.getElementById('document-tab').textContent = fileName;
    downloadWorld(fileName);
  },
  publish: openPublishDialog
};
fileMenu.querySelectorAll('[data-file]').forEach(button => button.addEventListener('click', () => {
  setFileMenu(false);
  fileActions[button.dataset.file]();
}));
openFile.addEventListener('change', async () => {
  const file = openFile.files?.[0];
  if (!file) return;
  try { const opened = JSON.parse(await file.text()); await saveDraftIfChanged(); loadWorld(opened, file.name); }
  catch (error) { setMessage(error.message || 'Could not open file'); }
  openFile.value = '';
});

let rbxlxBusy = false;
document.getElementById('rbxlx-close').addEventListener('click', () => rbxlxDialog.close());
rbxlxFile.addEventListener('change', async () => {
  const file = rbxlxFile.files?.[0];
  rbxlxFile.value = '';
  if (!file || rbxlxBusy) return;
  rbxlxBusy = true;
  const close = document.getElementById('rbxlx-close');
  close.disabled = true;
  rbxlxReport.textContent = '';
  rbxlxStatus.textContent = 'Reading Roblox place or model…';
  if (!rbxlxDialog.open) rbxlxDialog.showModal();
  try {
    const extension = file.name.match(/\.(rbxlx|rbxmx|rbxl|rbxm)$/i)?.[1]?.toLowerCase();
    if (!extension) throw new Error('Choose an .rbxl, .rbxm, .rbxlx, or .rbxmx file.');
    if (file.size > 30000000) throw new Error('Roblox files are limited to 30 MB.');
    const viewport = { width: guiLayer.clientWidth, height: guiLayer.clientHeight };
    const imported = extension === 'rbxlx' || extension === 'rbxmx'
      ? parseRbxlx(await file.text(), file.name, viewport)
      : parseBinaryRobloxFile(await file.arrayBuffer(), file.name, viewport);
    rbxlxStatus.textContent = 'AI is adapting scripts and missing features…';
    await new Promise(resolve => requestAnimationFrame(resolve));
    let adaptation;
    try { adaptation = await enhanceRbxlxImport(imported, window.websim || host?.websim, { width: guiLayer.clientWidth, height: guiLayer.clientHeight }); }
    catch (error) { adaptation = { translated: 0, nativeTranslated: 0, disabled: imported.report.scriptSources.length, addedUi: 0, note: `Script adaptation stopped: ${error?.message || error}.` }; }
    rbxlxStatus.textContent = 'Checking imported place…';
    const normalized = normalizeWorld(imported.world);
    await saveDraftIfChanged();
    loadWorld(normalized, `${normalized.name}.txt`);
    const { report } = imported;
    const lines = [
      `${normalized.parts.length} parts · ${normalized.models.length} models · ${normalized.instances.filter(item => !['Script', 'LocalScript'].includes(item.className)).length} UI instances`,
      report.meshAssets.length ? `${report.meshAssets.length} 3D mesh asset${report.meshAssets.length === 1 ? '' : 's'} linked; publicly downloadable meshes load in preview and gameplay.` : '',
      report.unknownMaterials ? `${report.unknownMaterials} unrecognized material${report.unknownMaterials === 1 ? '' : 's'} changed to Plastic.` : '',
      `${adaptation.translated} AI-converted + ${adaptation.nativeTranslated || 0} native Luau-compatible scripts enabled; ${adaptation.disabled ?? Math.max(0, report.scriptSources.length - adaptation.translated)} remain disabled.`,
      adaptation.addedUi ? `${adaptation.addedUi} extra UI elements added by AI.` : '',
      report.toolNames.length ? `${report.toolNames.length} Tool instance${report.toolNames.length === 1 ? '' : 's'} imported. StarterPack tools are granted at spawn; world pickups need a Handle.` : '',
      report.imageNames.length ? `${report.imageNames.length} Roblox image references need replacement art or uploaded Woahsim assets.` : '',
      report.skyAssets.length ? 'Custom skybox approximated with a sky tint.' : '',
      report.approximated.size ? `Other approximations: ${[...report.approximated].slice(0, 10).join('; ')}.` : '',
      report.skipped.size ? `Not imported: ${[...report.skipped].map(([name, count]) => `${count} ${name}`).join(', ')}.` : '',
      adaptation.note ? `AI: ${adaptation.note}` : ''
    ].filter(Boolean);
    rbxlxReport.textContent = lines.join('\n\n');
    rbxlxStatus.textContent = `${normalized.name} is ready in Studio`;
    setMessage(`${normalized.name} imported from .${extension}`);
  } catch (error) {
    rbxlxStatus.textContent = 'Import could not finish';
    rbxlxReport.textContent = error?.message || 'Could not read this Roblox file.';
    setMessage(rbxlxReport.textContent);
  } finally { rbxlxBusy = false; close.disabled = false; }
});
const aiPanel = document.getElementById('ai-builder-panel');
const aiToggle = document.getElementById('ai-builder-toggle');
const aiPrompt = document.getElementById('ai-builder-prompt');
const aiAnswer = document.getElementById('ai-builder-answer');
const aiApply = document.getElementById('ai-builder-apply');
let aiCode = '';
let aiUiSpecs = [];
let aiLanguage = 'javascript';
let aiHistory = [];
function setAiOpen(open) {
  aiPanel.hidden = !open;
  aiToggle.classList.toggle('active', open);
  aiToggle.setAttribute('aria-pressed', String(open));
  if (open) aiPrompt.focus();
}
aiToggle.addEventListener('click', () => setAiOpen(aiPanel.hidden));
document.getElementById('ai-builder-close').addEventListener('click', () => setAiOpen(false));
document.getElementById('ai-builder-form').addEventListener('submit', async event => {
  event.preventDefault();
  const request = aiPrompt.value.trim();
  if (!request) return;
  const button = document.getElementById('ai-builder-generate');
  button.disabled = true;
  aiApply.hidden = true;
  aiCode = '';
  aiUiSpecs = [];
  aiAnswer.textContent = 'Building…';
  const current = selectedInstance && ['Script', 'LocalScript'].includes(selectedInstance.className) ? selectedInstance : null;
  aiLanguage = current?.language === 'luau' ? 'luau' : 'javascript';
  const context = {
    viewport: { width: Math.round(guiLayer.clientWidth), height: Math.round(guiLayer.clientHeight) },
    selectedScript: current ? { name: current.name, className: current.className, source: current.source.slice(0, 6000) } : null,
    ui: world.instances.filter(item => GUI_CLASSES.has(item.className)).map(item => ({ name: item.name, className: item.className, id: item.id, parentId: item.parentId, x: item.x, y: item.y, width: item.width, height: item.height })).slice(0, 80),
    parts: world.parts.map(item => ({ name: item.name, id: item.id })).slice(0, 80)
  };
  try {
    const ai = host?.websim || window.websim;
    if (!ai?.chat?.completions?.create) throw new Error('AI Builder is unavailable right now.');
    const messages = [
      { role: 'system', content: `You are Woahsim Studio's builder. Return editable Studio UI instances in the ui array when the user requests UI, menus, HUDs, labels, buttons, or panels. A ScreenGui has parent "StarterGui"; every Frame, TextButton, ImageButton, or TextLabel has the exact name of an existing or newly generated ScreenGui or Frame as parent. Give every generated UI item a unique name that differs from existing UI names. Use the viewport dimensions in the place context to keep the UI visible. Use pixel x/y/width/height, #rrggbb colors, 0–20 pixel outlineWidth, and fonts Arial, Source Sans Pro, Georgia, Courier New, Trebuchet MS, or Verdana. Create a coherent visible hierarchy; do not substitute game.create calls for editable UI. Use code only for behavior the UI needs, or for a pure coding request. Code language: ${aiLanguage === 'luau' ? 'Luau (use function() end and Luau tables; no Roblox services, Instance.new or task.wait)' : 'JavaScript (async function body)'}. The script has a global game object: game.setText(nameOrId,text), game.setVisible(nameOrId,boolean), game.setColor(nameOrId,hexColor), game.setPosition(nameOrId,x,y), game.setSize(nameOrId,width,height), game.setPart(nameOrId,properties), game.tweenPart(nameOrId,properties,seconds), game.reparent(nameOrId,serviceName), game.destroy(nameOrId), game.hint(text), game.message(text,durationMs), game.playSound(nameOrId), game.stopSound(nameOrId), game.setSoundVolume(nameOrId,volume), game.onClick(nameOrId,callback), game.log(text), game.create(className,name,parentNameOrId,properties). For clickable generated buttons use their exact names in game.onClick. No direct DOM, network, or Roblox API access. Reparenting uses the safe game.reparent API. Return only a JSON object with explanation (string), code (string, empty if no script is needed), and ui (array, empty if no UI is needed). Each UI item must have className, name, and parent strings; optional fields are x, y, width, height, backgroundColor, backgroundTransparency, outlineColor, outlineWidth, text, textColor, textSize, font, image, visible, and enabled.` },
      ...aiHistory.slice(-4),
      { role: 'user', content: `Current place: ${JSON.stringify(context)}\nRequest: ${request}` }
    ];
    let completion;
    try {
      completion = await ai.chat.completions.create({ messages, json: true });
    } catch (error) {
      if (!/provider returned error/i.test(String(error?.message || error))) throw error;
      completion = await ai.chat.completions.create({ messages });
    }
    const content = completion.content.trim();
    const result = JSON.parse(content.startsWith('```')
      ? content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '') : content);
    if (!result || typeof result.explanation !== 'string' || typeof result.code !== 'string' || !Array.isArray(result.ui)) {
      throw new Error('AI Builder returned an incomplete result. Please try again.');
    }
    aiCode = result.code.slice(0, 20000);
    aiUiSpecs = result.ui;
    buildAiUi(aiUiSpecs, world.instances, [...world.parts, ...world.models]);
    aiAnswer.textContent = `${result.explanation}\n\n${aiUiSpecs.length ? `UI instances: ${aiUiSpecs.map(item => item.name).join(', ')}` : ''}${aiCode ? `\n\n${aiCode}` : ''}`.trim();
    aiApply.hidden = !aiCode && !aiUiSpecs.length;
    aiApply.textContent = aiUiSpecs.length ? `Add ${aiUiSpecs.length} UI item${aiUiSpecs.length === 1 ? '' : 's'}${aiCode ? ' + script' : ''}` : current ? `Apply to ${current.name}` : 'Create LocalScript with this code';
    aiHistory.push({ role: 'user', content: request }, { role: 'assistant', content: JSON.stringify({
      explanation: result.explanation.slice(0, 500), code: aiCode.slice(0, 5000), ui: aiUiSpecs.slice(0, 25)
    }) });
    aiHistory = aiHistory.slice(-4);
  } catch (error) {
    aiAnswer.textContent = error?.message || 'AI Builder could not generate code. Please try again.';
  } finally { button.disabled = false; }
});
aiApply.addEventListener('click', () => {
  if (!aiCode && !aiUiSpecs.length) return;
  let created;
  try { created = buildAiUi(aiUiSpecs, world.instances, [...world.parts, ...world.models]); }
  catch (error) { setMessage(error.message || 'Could not add UI'); return; }
  const existingScript = selectedInstance && ['Script', 'LocalScript'].includes(selectedInstance.className) ? selectedInstance : null;
  if (aiCode && !existingScript && world.instances.length + created.length >= 500) { setMessage('Instance limit reached'); return; }
  world.instances.push(...created);
  if (!aiCode) {
    renderGuiPreview();
    selectInstance(created.find(item => item.className !== 'ScreenGui') || created[0]);
    aiApply.hidden = true;
    setMessage(`${created.length} UI item${created.length === 1 ? '' : 's'} added`);
    return;
  }
  let item = existingScript;
  if (!item) {
    item = createInstance('LocalScript', 'starterplayerscripts');
    item.name = 'AI Builder Script';
    world.instances.push(item);
  }
  item.source = aiCode;
  item.codingMode = 'script';
  item.language = aiLanguage;
  item.sourceByLanguage ||= {};
  item.sourceByLanguage[aiLanguage] = aiCode;
  renderGuiPreview();
  selectInstance(created.find(node => node.className !== 'ScreenGui') || item);
  aiApply.hidden = true;
  setMessage(`${created.length ? `${created.length} UI items and ` : ''}code added`);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { setFileMenu(false); closeColorPalette(); }
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  if (!playtesting && document.activeElement === canvas && !event.ctrlKey && !event.metaKey && !event.altKey && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
    event.preventDefault();
    freecamKeys.add(event.code);
  }
  if (!typing && event.key === 'Delete') deleteSelected();
  if (!typing && !playtesting && event.key === 'F2') {
    const inputId = selectedInstance ? 'instance-name' : selectedModel ? 'model-name' : selectedDecal ? 'decal-name' : selectedPart ? 'prop-name' : null;
    if (inputId) { event.preventDefault(); const input = document.getElementById(inputId); input.focus(); input.select(); }
  }
  if (!typing && !playtesting && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'f') {
    const bounds = new THREE.Box3();
    if (selectedModel) bounds.copy(modelBounds(selectedModel));
    else for (const id of selectedPartIds) {
      const mesh = meshes.get(id);
      if (mesh) bounds.union(new THREE.Box3().setFromObject(mesh));
    }
    if (!bounds.isEmpty()) {
      event.preventDefault();
      const center = bounds.getCenter(new THREE.Vector3());
      const radius = Math.max(5, bounds.getSize(new THREE.Vector3()).length() * 1.5);
      const direction = camera.position.clone().sub(orbit.target).normalize();
      orbit.target.copy(center);
      camera.position.copy(center).addScaledVector(direction, radius);
      orbit.update();
    }
  }
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (!typing && !playtesting && !event.altKey && ['1', '2', '3', '4'].includes(key)) {
    event.preventDefault();
    selectTool({ '1': 'select', '2': 'move', '3': 'scale', '4': 'rotate' }[key]);
    return;
  }
  if (!typing && !playtesting && !event.altKey && key === 'd' && (selectedModel || selectedPartIds.size)) {
    event.preventDefault();
    copySelectedParts();
    pasteCopiedParts();
    return;
  }
  if (!typing && !playtesting && !event.altKey && key === 'a') {
    event.preventDefault();
    selectPartSet(world.parts.filter(part => meshes.get(part.id)?.visible).map(part => part.id));
    return;
  }
  if (!typing && !playtesting && !event.altKey && key === 'c' && !event.shiftKey &&
      (selectedModel || (selectedPartIds.size && !selectedDecal))) {
    event.preventDefault();
    copySelectedParts();
    return;
  }
  if (!typing && !playtesting && !event.altKey && key === 'v' && !event.shiftKey && studioClipboard) {
    event.preventDefault();
    if (!event.repeat) pasteCopiedParts();
    return;
  }
  if (!typing && !playtesting && key === 'g') { event.preventDefault(); groupSelectedParts(); return; }
  if (!typing && !playtesting && key === 'u' && selectedModel) { event.preventDefault(); ungroupSelectedModel(); return; }
  if (!typing && selectedTool === 'terrain' && key === 'z') {
    event.preventDefault();
    if (event.shiftKey) applyTerrainHistory(terrainRedo, terrainUndo, 'after');
    else applyTerrainHistory(terrainUndo, terrainRedo, 'before');
    return;
  }
  if (!typing && selectedTool === 'terrain' && key === 'y') {
    event.preventDefault();
    applyTerrainHistory(terrainRedo, terrainUndo, 'after');
    return;
  }
  const action = key === 's' ? event.shiftKey ? 'save-as' : 'save' : key === 'o' ? 'open' : key === 'n' ? 'new' : null;
  if (action) { event.preventDefault(); fileActions[action](); }
});
document.addEventListener('keyup', event => freecamKeys.delete(event.code));

for (const part of world.parts) createMesh(part);
renderExplorer();
showProperties();
renderGuiPreview();
const initialDraftSnapshot = JSON.stringify(snapshotWorld());
try {
  user = host?.user || await (host?.websim || window.websim)?.getUser();
} catch (error) {
  console.warn('Could not load Studio user', error);
}
const editingPlaceId = new URLSearchParams(location.search).get('place');
const templateName = new URLSearchParams(location.search).get('template');
if (editingPlaceId) {
  try {
    const response = await fetch(`/api/published-games/${encodeURIComponent(editingPlaceId)}?edit=1`, { headers: accountSessionHeaders() });
    if (!response.ok) throw new Error('Game could not be loaded');
    const { game } = await response.json();
    if (!game.canEdit) throw new Error('Only the game owner can edit it');
    loadWorld(game.world, `${game.name}.txt`);
    world.name = game.name;
    world.description = game.description;
    publishedGameId = game.id;
    setMessage(`Editing ${game.name}`);
  } catch (error) { setMessage(error.message || 'Game could not be loaded'); }
} else if (templateName === 'natural-disaster-survival') {
  try {
    const response = await fetch('./natural-disaster-survival.json');
    if (!response.ok) throw new Error('Natural Disaster Survival could not be loaded');
    const template = await response.json();
    loadWorld(template, `${template.name}.txt`);
    setMessage('Natural Disaster Survival opened in Studio');
  } catch (error) { setMessage(error.message || 'Could not load Natural Disaster Survival'); }
}
lastDraftSnapshot = editingPlaceId ? JSON.stringify(snapshotWorld()) : initialDraftSnapshot;
autosaveReady = true;
scheduleAutosave();
setInterval(() => { saveDraftIfChanged().catch(reportAutosaveError); }, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveDraftIfChanged().catch(reportAutosaveError);
});
window.addEventListener('pagehide', () => { saveDraftIfChanged().catch(reportAutosaveError); });
