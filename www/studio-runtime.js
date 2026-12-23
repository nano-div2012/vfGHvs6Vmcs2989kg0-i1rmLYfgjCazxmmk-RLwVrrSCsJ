import { createInstance, canParentInstance, GUI_CLASSES, UI_FONTS } from './studio-instances.js';
import { renderGameGui } from './studio-gui.js';
import { setPartTextureScale, createPartMaterial, PART_MATERIAL_NAMES } from './part-materials.js';
import { isInServerStorage } from './studio-world.js';
import { clearDecals } from './decals.js';

const COLOR = /^#[0-9a-f]{6}$/i;
const asset = /^lrpblxassetid:\/\/[0-9a-f-]{36}$/i;
const clamp = (value, min, max) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : null;

export function startStudioRuntime(world, layer, studioParts, sounds, onPartChanged = () => {}, onPartDestroyed = () => {}, onModelDestroyed = () => {}, onPartCreated = () => {}, onModelVisibilityChanged = () => {}) {
  if (!world) return;
  const instances = (world.instances || []).map(item => ({ ...item }));
  const runtimeWorld = { ...world, instances };
  const parts = world.parts || [];
  const models = world.models || [];
  const byName = target => instances.find(item => item.id === target) || instances.find(item => item.name === target);
  const partByName = target => studioParts.find(item => item.part.id === target) || studioParts.find(item => item.part.name === target);
  const activeNode = target => [...instances, ...parts, ...models].find(item => item.id === target) || [...instances, ...parts, ...models].find(item => item.name === target);
  const toolIds = new Set(instances.filter(item => item.className === 'Tool').map(item => item.id));
  const refreshPartVisibility = () => {
    const byId = new Map([...parts, ...models, ...instances].map(item => [item.id, item]));
    for (const part of parts) {
      if (part.characterBone) continue;
      let parentId = part.parentId;
      let toolPart = false;
      while (byId.has(parentId)) {
        if (toolIds.has(parentId)) { toolPart = true; break; }
        parentId = byId.get(parentId).parentId;
      }
      const visible = !part.characterBone && !part.negate && !toolPart && !isInServerStorage(part, runtimeWorld);
      const rendered = studioParts.find(item => item.part.id === part.id);
      if (visible && !rendered) onPartCreated(part);
      else if (!visible && rendered) {
        onPartDestroyed(rendered);
        clearDecals(rendered.mesh);
        rendered.mesh.parent?.remove(rendered.mesh);
        rendered.mesh.traverse(object => {
          object.geometry?.dispose?.();
          for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) material.dispose?.();
        });
        studioParts.splice(studioParts.indexOf(rendered), 1);
      }
    }
  };
  const destroyedIds = new Set();
  const destroyedNames = new Set();
  const tweens = new Map();
  const scriptFrames = new Map();
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const frame of tweens.values()) cancelAnimationFrame(frame);
    tweens.clear();
    clearTimeout(messageTimer);
    for (const frame of scriptFrames.keys()) frame.remove();
    scriptFrames.clear();
    readyFrames.clear();
    pendingEvents.clear();
  };
  const readyFrames = new Set();
  const pendingEvents = new Map();
  const broadcast = (name, detail = {}) => {
    if (stopped) return;
    const payload = { type: 'woahsim:event', name, id: detail.id || '', target: detail.name || detail.key || '' };
    for (const frame of scriptFrames.keys()) {
      if (readyFrames.has(frame)) frame.contentWindow?.postMessage(payload, '*');
      else if (name !== 'characterSpawn') {
        const pending = pendingEvents.get(frame) || [];
        if (pending.length < 20) pending.push(payload);
        pendingEvents.set(frame, pending);
      }
    }
  };
  for (const name of ['characterSpawn', 'partTouch', 'partClick', 'toolEquip', 'toolActivate', 'keyPress']) {
    document.addEventListener(`game:${name}`, event => broadcast(name, event.detail || {}));
  }
  let characterFrame = null;
  let messageTimer = 0;
  let hintOverride = null;
  let messageOverride = null;
  let commandCount = 0;
  let commandWindow = performance.now();
  const draw = () => {
    renderGameGui(runtimeWorld, layer, { onButton(item) {
      for (const frame of scriptFrames.keys()) frame.contentWindow?.postMessage({ type: 'woahsim:button-click', id: item.id, name: item.name }, '*');
      broadcast('buttonClick', item);
    } });
    for (const [kind, override] of [['hint', hintOverride], ['message', messageOverride]]) {
      if (override === null) continue;
      let element = layer.querySelector(`.lb-${kind}`);
      if (!element) { element = document.createElement('div'); element.className = `lb-${kind}`; layer.append(element); }
      element.textContent = override;
      element.hidden = !override;
    }
  };
  draw();
  const ephemeral = (kind, text, duration) => {
    const value = String(text).slice(0, 500);
    if (kind === 'hint') hintOverride = value;
    else messageOverride = value;
    draw();
    if (kind === 'message') {
      clearTimeout(messageTimer);
      if (value) messageTimer = setTimeout(() => { messageOverride = null; draw(); }, clamp(duration, 100, 30000) || 3000);
    }
  };
  const update = (target, props) => {
    const item = byName(String(target));
    if (!item) return;
    Object.assign(item, props);
    draw();
  };
  const destroyInstance = target => {
    const root = activeNode(String(target));
    if (!root || ['Script', 'LocalScript'].includes(root.className)) return;
    const allNodes = [...instances, ...parts, ...models];
    const doomed = new Set([root.id]);
    let added;
    do {
      added = false;
      for (const node of allNodes) if (doomed.has(node.parentId) && !doomed.has(node.id)) { doomed.add(node.id); added = true; }
    } while (added);
    const removed = allNodes.filter(node => doomed.has(node.id));
    for (const id of doomed) for (const key of ['size', 'transparency']) {
      const tweenKey = `${id}:${key}`;
      if (tweens.has(tweenKey)) cancelAnimationFrame(tweens.get(tweenKey));
      tweens.delete(tweenKey);
    }
    for (const node of removed) { destroyedIds.add(node.id); destroyedNames.add(node.name); }
    for (const node of removed) {
      if (models.includes(node)) onModelDestroyed(node);
      if (node.className === 'Sound') sounds?.destroy?.(node.id);
      if (node.className === 'Tool') document.dispatchEvent(new CustomEvent('game:destroy-tool', { detail: { id: node.id } }));
      const partItem = studioParts.find(item => item.part.id === node.id);
      if (partItem) {
        onPartDestroyed(partItem);
        clearDecals(partItem.mesh);
        partItem.mesh.parent?.remove(partItem.mesh);
        partItem.mesh.traverse(object => {
          object.geometry?.dispose?.();
          for (const material of (Array.isArray(object.material) ? object.material : object.material ? [object.material] : [])) material.dispose?.();
        });
        studioParts.splice(studioParts.indexOf(partItem), 1);
      }
    }
    for (let index = instances.length - 1; index >= 0; index--) if (doomed.has(instances[index].id)) instances.splice(index, 1);
    for (let index = parts.length - 1; index >= 0; index--) if (doomed.has(parts[index].id)) parts.splice(index, 1);
    for (let index = models.length - 1; index >= 0; index--) if (doomed.has(models[index].id)) models.splice(index, 1);
    draw();
    for (const node of removed) broadcast('instanceDestroyed', { id: node.id, name: node.name });
  };
  const queryInstance = (action, target) => {
    const name = String(target || '').slice(0, 80);
    if (action === 'isDestroyed') return destroyedIds.has(name) || (!activeNode(name) && destroyedNames.has(name));
    const node = activeNode(name);
    if (action === 'exists') return !!node;
    if (!node) return false;
    if (action === 'isVisible') {
      if (node.className === 'ScreenGui') return node.enabled !== false;
      if (GUI_CLASSES.has(node.className)) return node.visible !== false;
      return partByName(node.id)?.mesh.visible === true;
    }
    if (action === 'isAnchored') return parts.includes(node) && node.anchored !== false;
    return false;
  };
  const handleCommand = data => {
    const now = performance.now();
    if (now - commandWindow > 1000) { commandWindow = now; commandCount = 0; }
    if (++commandCount > 150) return;
    const a = Array.isArray(data.args) ? data.args : [];
    const target = a[0];
    switch (data.action) {
      case 'reparentInstance': {
        const node = activeNode(String(target));
        const parentNames = { Workspace: 'workspace', ServerStorage: 'serverstorage', StarterGui: 'startergui', StarterPack: 'starterpack' };
        const parentId = parentNames[a[1]] || String(a[1] || '');
        if (!node || node.id === parentId) break;
        const allNodes = [...parts, ...models, ...instances];
        let ancestor = allNodes.find(item => item.id === parentId);
        while (ancestor) {
          if (ancestor.id === node.id) return;
          ancestor = allNodes.find(item => item.id === ancestor.parentId);
        }
        const allowed = instances.includes(node)
          ? canParentInstance(node.className, parentId, instances, [...parts, ...models])
          : models.includes(node) ? ['workspace', 'serverstorage'].includes(parentId)
          : ['workspace', 'serverstorage'].includes(parentId);
        if (!allowed) break;
        node.parentId = parentId;
        refreshPartVisibility();
        for (const model of models) if (model.character) onModelVisibilityChanged(model, !isInServerStorage(model, runtimeWorld));
        sounds?.sync?.(runtimeWorld);
        if (node.className === 'Tool') document.dispatchEvent(new CustomEvent('game:reparent-tool', { detail: { id: node.id, parentId } }));
        draw();
        break;
      }
      case 'tweenPart': {
        const partItem = partByName(String(target));
        const props = a[1];
        const seconds = clamp(a[2], 0.01, 30);
        if (!partItem || !props || typeof props !== 'object' || seconds == null) break;
        for (const key of ['size', 'transparency']) {
          const to = props[key];
          const valid = key === 'size'
            ? Array.isArray(to) && to.length === 3 && to.every(n => Number.isFinite(n) && n >= .2 && n <= 512)
            : Number.isFinite(to) && to >= 0 && to <= 1;
          if (!valid) continue;
          const tweenKey = `${partItem.part.id}:${key}`;
          if (tweens.has(tweenKey)) cancelAnimationFrame(tweens.get(tweenKey));
          const from = key === 'size' ? [...partItem.part.size] : partItem.part.transparency || 0;
          const started = performance.now();
          const step = now => {
            if (stopped || destroyedIds.has(partItem.part.id)) return;
            const t = Math.min(1, (now - started) / (seconds * 1000));
            const eased = t * t * (3 - 2 * t);
            const value = key === 'size' ? from.map((n, i) => n + (to[i] - n) * eased) : from + (to - from) * eased;
            handleCommand({ action: 'setPart', args: [partItem.part.id, { [key]: value }] });
            if (t < 1) tweens.set(tweenKey, requestAnimationFrame(step));
            else tweens.delete(tweenKey);
          };
          tweens.set(tweenKey, requestAnimationFrame(step));
        }
        break;
      }
      case 'create': {
        const [className, name, parent, properties] = a;
        if (!GUI_CLASSES.has(className) || instances.length >= 500) return;
        const serviceNames = { StarterGui: 'startergui' };
        const parentId = serviceNames[parent] || byName(String(parent))?.id || parent;
        if (!canParentInstance(className, parentId, instances, parts)) return;
        const item = createInstance(className, parentId);
        item.name = String(name || className).slice(0, 60);
        if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
          for (const key of ['x', 'y', 'width', 'height', 'outlineWidth', 'textSize', 'backgroundTransparency']) {
            if (properties[key] != null && key in item) {
              const limits = key === 'backgroundTransparency' ? [0, 1] : key === 'outlineWidth' ? [0, 20] : key === 'textSize' ? [6, 96] : [0, 2000];
              item[key] = clamp(properties[key], ...limits) ?? item[key];
            }
          }
          for (const key of ['backgroundColor', 'outlineColor', 'textColor']) if (COLOR.test(properties[key]) && key in item) item[key] = properties[key];
          if (typeof properties.text === 'string' && 'text' in item) item.text = properties.text.slice(0, 1000);
          if (typeof properties.image === 'string' && asset.test(properties.image) && 'image' in item) item.image = properties.image;
          if ('visible' in item) item.visible = properties.visible !== false;
          if ('enabled' in item) item.enabled = properties.enabled !== false;
          if (UI_FONTS.includes(properties.font) && 'font' in item) item.font = properties.font;
        }
        instances.push(item);
        draw();
        break;
      }
      case 'setText': if (byName(String(target))) update(target, { text: String(a[1]).slice(0, 1000) }); break;
      case 'appendText': {
        const item = byName(String(target));
        if (item && typeof item.text === 'string') update(target, { text: (item.text + String(a[1])).slice(0, 1000) });
        break;
      }
      case 'setVisible': {
        const item = byName(String(target));
        if (item) update(target, item.className === 'ScreenGui' ? { enabled: !!a[1] } : { visible: !!a[1] });
        break;
      }
      case 'toggleVisible': {
        const item = byName(String(target));
        if (item) update(target, item.className === 'ScreenGui' ? { enabled: item.enabled === false } : { visible: item.visible === false });
        break;
      }
      case 'setColor': if (COLOR.test(a[1]) && byName(String(target))) update(target, { backgroundColor: a[1] }); break;
      case 'setTextColor': if (COLOR.test(a[1]) && byName(String(target))) update(target, { textColor: a[1] }); break;
      case 'setImage': {
        const item = byName(String(target));
        if (item?.className === 'ImageButton' && (a[1] === '' || asset.test(a[1]))) update(target, { image: a[1] });
        break;
      }
      case 'setGui': {
        const item = byName(String(target));
        const props = a[1];
        if (!item || !GUI_CLASSES.has(item.className) || !props || typeof props !== 'object' || Array.isArray(props)) break;
        const next = {};
        for (const [key, min, max] of [['textSize', 6, 96], ['backgroundTransparency', 0, 1], ['outlineWidth', 0, 20]]) {
          if (key in item && props[key] != null) next[key] = clamp(props[key], min, max);
        }
        for (const key of ['backgroundColor', 'outlineColor', 'textColor']) if (key in item && COLOR.test(props[key])) next[key] = props[key];
        if (Object.keys(next).length) update(target, next);
        break;
      }
      case 'setPosition': {
        const x = clamp(a[1], 0, 2000), y = clamp(a[2], 0, 2000);
        if (x != null && y != null && byName(String(target))) update(target, { x, y });
        break;
      }
      case 'setSize': {
        const width = clamp(a[1], 1, 2000), height = clamp(a[2], 1, 2000);
        if (width != null && height != null && byName(String(target))) update(target, { width, height });
        break;
      }
      case 'setPart': {
        const partItem = partByName(String(target));
        const props = a[1];
        if (!partItem || !props || typeof props !== 'object') return;
        if (Array.isArray(props.position) && props.position.length === 3 && props.position.every(value => Number.isFinite(value) && Math.abs(value) <= 2000)) {
          partItem.part.position = [...props.position]; partItem.mesh.position.fromArray(props.position);
        }
        if (Array.isArray(props.size) && props.size.length === 3 && props.size.every(value => Number.isFinite(value) && value >= .2 && value <= 512)) {
          partItem.part.size = [...props.size]; partItem.mesh.scale.fromArray(props.size); setPartTextureScale(partItem.mesh, props.size);
        }
        if (Array.isArray(props.rotation) && props.rotation.length === 3 && props.rotation.every(value => Number.isFinite(value) && Math.abs(value) <= 3600)) {
          partItem.part.rotation = [...props.rotation]; partItem.mesh.rotation.set(...props.rotation.map(value => value * Math.PI / 180));
        }
        if (COLOR.test(props.color)) {
          partItem.part.color = props.color;
          for (const material of (Array.isArray(partItem.mesh.material) ? partItem.mesh.material : [partItem.mesh.material])) material.color?.set(props.color);
        }
        if (PART_MATERIAL_NAMES.includes(props.material)) {
          partItem.part.material = props.material;
          const oldMaterial = partItem.mesh.material;
          partItem.mesh.material = createPartMaterial(partItem.part);
          for (const material of (Array.isArray(oldMaterial) ? oldMaterial : [oldMaterial])) material.dispose();
        }
        if (props.transparency != null) {
          const transparency = clamp(props.transparency, 0, 1);
          if (transparency != null) partItem.part.transparency = transparency;
        }
        if (partItem.part.transparency != null) for (const material of (Array.isArray(partItem.mesh.material) ? partItem.mesh.material : [partItem.mesh.material])) {
          material.transparent = partItem.part.localMesh ? true : partItem.part.transparency > 0;
          material.opacity = partItem.part.localMesh ? 0 : 1 - partItem.part.transparency;
          material.needsUpdate = true;
        }
        if (partItem.part.localMesh) partItem.mesh.traverse(object => {
          if (object === partItem.mesh || !object.isMesh) return;
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            material.transparent = partItem.part.transparency > 0;
            material.opacity = 1 - partItem.part.transparency;
            material.depthWrite = partItem.part.transparency < 1;
            material.needsUpdate = true;
          }
        });
        if (typeof props.anchored === 'boolean') partItem.part.anchored = props.anchored;
        onPartChanged(partItem, props);
        break;
      }
      case 'hint': ephemeral('hint', a[0], 0); break;
      case 'message': ephemeral('message', a[0], a[1]); break;
      case 'playSound': sounds?.play(target); break;
      case 'stopSound': sounds?.stop(target); break;
      case 'setSoundVolume': sounds?.setVolume(target, a[1]); break;
      case 'destroyInstance': destroyInstance(target); break;
      case 'teleportPlayer': {
        const point = a.slice(0, 3).map(Number);
        if (point.length === 3 && point.every(value => Number.isFinite(value) && Math.abs(value) <= 2000)) document.dispatchEvent(new CustomEvent('game:teleport', { detail: { position: point } }));
        break;
      }
      case 'damagePlayer': {
        const amount = clamp(a[0], 0, 100);
        if (amount != null) document.dispatchEvent(new CustomEvent('game:damage', { detail: { amount } }));
        break;
      }
      case 'healPlayer': {
        const amount = clamp(a[0], 0, 100);
        if (amount != null) document.dispatchEvent(new CustomEvent('game:heal', { detail: { amount } }));
        break;
      }
      case 'jumpPlayer': document.dispatchEvent(new Event('game:jump')); break;
      case 'equipTool': document.dispatchEvent(new CustomEvent('game:equip-tool', { detail: { target: String(target) } })); break;
      case 'unequipTool': document.dispatchEvent(new CustomEvent('game:equip-tool', { detail: { target: '' } })); break;
      case 'log': {
        const line = String(a[0]).slice(0, 1000);
        console.info('[Game script]', line);
        if (new URLSearchParams(location.search).has('studio')) window.parent.postMessage({ type: 'studio:script-log', text: line }, location.origin);
        break;
      }
    }
  };
  const scripts = instances.filter(item => ['Script', 'LocalScript'].includes(item.className) && item.enabled !== false && !isInServerStorage(item, world) && (item.codingMode === 'connectors' ? item.connectors?.length : item.source.trim()));
  if (!scripts.length) return { destroyInstance, stop };
  const characterScripts = scripts.filter(item => item.parentId === 'startercharacterscripts');
  const placeScripts = scripts.filter(item => item.parentId !== 'startercharacterscripts');
  function launch(group) {
    if (!group.length) return null;
    const frame = document.createElement('iframe');
    frame.src = './script-sandbox.html';
    frame.sandbox = 'allow-scripts';
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
    scriptFrames.set(frame, group);
    pendingEvents.set(frame, []);
    document.body.append(frame);
    return frame;
  }
  window.addEventListener('message', event => {
    if (stopped) return;
    const entry = [...scriptFrames.entries()].find(([frame]) => event.source === frame.contentWindow);
    if (!entry || !event.data) return;
    const [frame, group] = entry;
    if (event.data.type === 'woahsim:sandbox-ready') {
      readyFrames.add(frame);
      frame.contentWindow.postMessage({ type: 'woahsim:run-scripts', scripts: group.map(({ id, name, className, source, codingMode, language, connectors }) => ({ id, name, className, source, codingMode, language, connectors })) }, '*');
      frame.contentWindow.postMessage({ type: 'woahsim:event', name: 'characterSpawn', id: '', target: '' }, '*');
      for (const pending of pendingEvents.get(frame) || []) frame.contentWindow.postMessage(pending, '*');
      pendingEvents.delete(frame);
    } else if (event.data.type === 'woahsim:script-command') handleCommand(event.data);
    else if (event.data.type === 'woahsim:script-query' && Number.isSafeInteger(event.data.requestId)) {
      frame.contentWindow.postMessage({ type: 'woahsim:script-query-result', requestId: event.data.requestId, value: queryInstance(event.data.action, event.data.target) }, '*');
    }
  });
  launch(placeScripts);
  characterFrame = launch(characterScripts);
  if (characterScripts.length) document.addEventListener('game:character-respawn', () => {
    if (characterFrame) { scriptFrames.delete(characterFrame); readyFrames.delete(characterFrame); pendingEvents.delete(characterFrame); characterFrame.remove(); }
    characterFrame = launch(characterScripts);
  });
  document.addEventListener('game:character-respawn', () => broadcast('characterSpawn'));
  return { destroyInstance, stop };
}
