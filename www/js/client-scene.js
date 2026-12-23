import { cloneAvatarRig, loadNoobRig, loadR15Rig, THREE } from './roblox-rig.js';

const palette = { sky: 0x9bdff4, grass: 0x787d82, soil: 0x554b40, water: 0x278db4 };

function makeBox(parent, size, position, color, options = {}) {
  const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function nameTag(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = 'rgba(17, 29, 40, .72)';
  context.beginPath();
  context.roundRect(8, 8, 368, 80, 18);
  context.fill();
  context.fillStyle = '#fff';
  context.font = '600 38px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(name.slice(0, 20), 192, 49);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(3.1, 0.78, 1);
  sprite.position.set(0, 5.05, 0);
  return sprite;
}

function buildWalkJoints(model) {
  const joints = [];
  const staticParts = [];
  model.traverse((node) => {
    if (node.isBone) {
      const name = node.name.toLowerCase().replace(/[^a-z]/g, '');
      if (name.endsWith('end')) return;
      const isLeft = name.includes('left');
      const isArm = name.includes('arm') || name.includes('hand');
      const isLeg = name.includes('leg') || name.includes('foot');
      if (isArm || isLeg) joints.push({ node, baseX: node.rotation.x, phase: isLeft === isLeg ? Math.PI : 0 });
      return;
    }
    if (!node.isMesh || node.isSkinnedMesh || !node.geometry) return;
    const name = node.name.toLowerCase().replace(/[^a-z]/g, '');
    const isLeft = name.startsWith('left');
    const isArm = /^(left|right)(upper|lower)?(arm|hand)$/.test(name);
    const isLeg = /^(left|right)(upper|lower)?(leg|foot)$/.test(name);
    if (!isArm && !isLeg) return;
    staticParts.push({ node, isLeft, isLeg });
  });
  staticParts.forEach(({ node, isLeft, isLeg }) => {
    node.geometry.computeBoundingBox();
    const center = node.geometry.boundingBox.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.position.copy(node.position).add(center);
    pivot.name = `${node.name}WalkPivot`;
    node.parent.add(pivot);
    pivot.add(node);
    node.position.sub(center);
    node.updateMatrix();
    joints.push({ node: pivot, baseX: pivot.rotation.x, phase: isLeft === isLeg ? Math.PI : 0 });
  });
  return joints;
}

export async function initClientScene(canvas, options) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.sky);
  scene.fog = new THREE.Fog(palette.sky, 190, 450);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
  const touchDevice = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touchDevice, powerPreference: touchDevice ? 'default' : 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchDevice ? 1.5 : 2));
  renderer.shadowMap.enabled = !touchDevice;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;

  scene.add(new THREE.HemisphereLight(0xeaf8ff, 0x85836f, 2.05));
  const sun = new THREE.DirectionalLight(0xfff9ec, 2.75);
  sun.position.set(-26, 42, 25);
  sun.castShadow = !touchDevice;
  sun.shadow.mapSize.set(touchDevice ? 1024 : 2048, touchDevice ? 1024 : 2048);
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  const skyFaces = [
    'sky-r1-c1.jpg', 'sky-r1-c0.jpg', 'sky-r0-c1.jpg',
    'sky-r2-c1.jpg', 'sky-r0-c0.jpg', 'sky-r2-c0.jpg'
  ].map((file) => new URL(`../images/Client/Skybox/${file}`, import.meta.url).href);
  try {
    const skybox = await new THREE.CubeTextureLoader().loadAsync(skyFaces);
    skybox.colorSpace = THREE.SRGBColorSpace;
    scene.background = skybox;
  } catch (error) {
    console.warn('The supplied skybox could not be loaded.', error);
  }

  const baseplate = new THREE.Group();
  scene.add(baseplate);
  const studioGray = options.studioPreview;
  makeBox(baseplate, [120, 1.1, 120], [0, -0.55, 0], studioGray ? 0x59626b : palette.soil, { castShadow: false });
  const studs = new THREE.TextureLoader().load(new URL('../images/Textures/baseplate-studs.webp', import.meta.url).href);
  studs.wrapS = studs.wrapT = THREE.RepeatWrapping;
  studs.repeat.set(32, 32);
  studs.colorSpace = THREE.SRGBColorSpace;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(118, 118), new THREE.MeshStandardMaterial({
    color: studioGray ? 0x77828b : palette.grass,
    map: studioGray ? null : studs,
    roughness: 1,
    metalness: 0
  }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.015;
  top.receiveShadow = true;
  baseplate.add(top);
  if (!studioGray) {
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: palette.water, roughness: 0.74 }));
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -1.13;
    scene.add(ocean);
  }
  if (studioGray) {
    const grid = new THREE.GridHelper(118, 59, 0x596872, 0x647985);
    grid.position.y = 0.04;
    grid.material.transparent = true;
    grid.material.opacity = 0.18;
    scene.add(grid);
  }

  const sceneParts = new THREE.Group();
  scene.add(sceneParts);
  (options.parts || []).forEach((part) => {
    const w = Math.max(0.15, Number(part.w) || 1);
    const h = Math.max(0.15, Number(part.h) || 1);
    const d = Math.max(0.15, Number(part.d) || 1);
    const color = /^#[0-9a-f]{6}$/i.test(part.color || '') ? part.color : '#75818a';
    const mesh = makeBox(sceneParts, [w, h, d], [Number(part.x) || 0, h / 2 + 0.12, Number(part.z) || 0], color);
    mesh.rotation.y = (Number(part.rotation) || 0) * Math.PI / 180;
  });

  const rig = options.rig === 'R15' ? await loadR15Rig() : await loadNoobRig();
  const actors = new Map();
  function addActor(id, name, tint) {
    const root = new THREE.Group();
    const model = cloneAvatarRig(rig);
    if (tint) {
      model.traverse((node) => {
        if (node.isMesh && node.material) node.material = node.material.clone();
      });
    }
    root.add(model);
    if (id !== 'self') root.add(nameTag(name));
    scene.add(root);
    const clips = model.animations || [];
    let mixer = null;
    if (clips.length) {
      mixer = new THREE.AnimationMixer(model);
      const walk = clips.find((clip) => /walk|run/i.test(clip.name)) || clips[0];
      mixer.clipAction(walk).play();
    }
    const walkJoints = buildWalkJoints(model);
    const entry = { root, model, mixer, walkJoints, lastX: 0, lastZ: 0, walkUntil: 0, tint };
    actors.set(id, entry);
    return entry;
  }
  const self = addActor('self', options.username || 'Player');
  const localActors = new Map();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const cameraTarget = new THREE.Vector3();
  const cameraPosition = new THREE.Vector3();
  let cameraYaw = 0;
  let cameraPitch = 0.26;
  let cameraPointer = null;
  let previousPointerX = 0;
  let previousPointerY = 0;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cameraPointer = event.pointerId;
    previousPointerX = event.clientX;
    previousPointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== cameraPointer) return;
    cameraYaw -= (event.clientX - previousPointerX) * 0.006;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch - (event.clientY - previousPointerY) * 0.005, -0.12, 1.05);
    previousPointerX = event.clientX;
    previousPointerY = event.clientY;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => canvas.addEventListener(name, (event) => {
    if (event.pointerId === cameraPointer) cameraPointer = null;
  }));
  let lastNow = performance.now();

  function update(state) {
    const now = performance.now();
    const delta = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    self.root.position.set(state.worldX, 0.12 + state.jump * 1.5, state.worldZ);
    if (state.dx || state.dz) self.root.rotation.y = Math.atan2(state.dx, state.dz) + Math.PI;
    if (self.mixer) self.mixer.update(delta * (!state.paused && (state.dx || state.dz) ? 1 : 0.22));
    else {
      const walking = !state.paused && Boolean(state.dx || state.dz);
      self.model.position.y = walking ? Math.abs(Math.sin(now * 0.012)) * 0.04 : 0;
      self.walkJoints.forEach(({ node, baseX, phase }) => {
        node.rotation.x = baseX + (walking ? Math.sin(now * 0.012 + phase) * 0.55 : 0);
      });
    }

    const active = new Set(['self']);
    (state.localActors || []).forEach((actor, index) => {
      const id = String(actor.id);
      active.add(id);
      let entry = localActors.get(id);
      if (!entry) {
        entry = addActor(id, actor.username || 'Player', actor.color);
        localActors.set(id, entry);
      }
      entry.root.position.set(Number(actor.x) || 0, 0.12, Number(actor.z) || 0);
      const actorX = Number(actor.x) || 0;
      const actorZ = Number(actor.z) || 0;
      if (Math.hypot(actorX - entry.lastX, actorZ - entry.lastZ) > 0.001) entry.walkUntil = now + 180;
      entry.lastX = actorX;
      entry.lastZ = actorZ;
      entry.root.rotation.y += (0 - entry.root.rotation.y) * Math.min(1, delta * 4);
      if (entry.mixer) entry.mixer.update(delta);
      else {
        const walking = now < entry.walkUntil;
        entry.walkJoints.forEach(({ node, baseX, phase }) => {
          node.rotation.x = baseX + (walking ? Math.sin(now * 0.012 + phase) * 0.55 : 0);
        });
      }
      entry.root.userData.actorIndex = index;
    });
    for (const [id, entry] of localActors) {
      if (!active.has(id)) {
        scene.remove(entry.root);
        localActors.delete(id);
        actors.delete(id);
      }
    }

    cameraTarget.set(state.worldX, 2.25 + state.jump * 1.2, state.worldZ - 0.6);
    const orbitDistance = 14.5;
    const horizontalDistance = orbitDistance * Math.cos(cameraPitch);
    cameraPosition.set(
      state.worldX + Math.sin(cameraYaw) * horizontalDistance,
      cameraTarget.y + Math.sin(cameraPitch) * orbitDistance + state.jump * 0.4,
      cameraTarget.z + Math.cos(cameraYaw) * horizontalDistance
    );
    camera.position.lerp(cameraPosition, 1 - Math.exp(-delta * 5));
    camera.lookAt(cameraTarget);
    renderer.render(scene, camera);
  }

  window.addEventListener('pagehide', () => {
    resizeObserver.disconnect();
    renderer.dispose();
  }, { once: true });
  return { update, getCameraYaw: () => cameraYaw };
}
