const handlers = new Map();
const eventHandlers = new Map();
const pendingQueries = new Map();
let nextQueryId = 1;
function queryInstance(action, target) {
  return new Promise(resolve => {
    const requestId = nextQueryId++;
    const timer = setTimeout(() => { pendingQueries.delete(requestId); resolve(false); }, 2000);
    pendingQueries.set(requestId, value => { clearTimeout(timer); resolve(value === true); });
    window.parent.postMessage({ type: 'woahsim:script-query', requestId, action, target: String(target || '') }, '*');
  });
}
function transferable(value, depth = 0) {
  if (depth > 8 || value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => transferable(item, depth + 1));
  if (typeof value.get === 'function' && typeof value[Symbol.iterator] === 'function') {
    const entries = [...value].map(([key, item]) => [key, transferable(item, depth + 1)]);
    if (entries.length && entries.every(([key]) => Number.isInteger(key) && key >= 1 && key <= entries.length)) return entries.sort((a, b) => a[0] - b[0]).map(([, item]) => item);
    return Object.fromEntries(entries.map(([key, item]) => [String(key), item]));
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, transferable(item, depth + 1)]));
}
const send = (action, args) => window.parent.postMessage({ type: 'woahsim:script-command', action, args: args.map(arg => transferable(arg)) }, '*');
const game = Object.freeze({
  create(className, name, parent, properties = {}) { send('create', [className, name, parent, properties]); },
  setText(target, text) { send('setText', [target, text]); },
  setVisible(target, visible) { send('setVisible', [target, visible]); },
  setColor(target, color) { send('setColor', [target, color]); },
  setGui(target, properties) { send('setGui', [target, properties]); },
  setImage(target, image) { send('setImage', [target, image]); },
  setPosition(target, x, y) { send('setPosition', [target, x, y]); },
  setSize(target, width, height) { send('setSize', [target, width, height]); },
  setPart(target, properties) { send('setPart', [target, properties]); },
  tweenPart(target, properties, seconds = 1) { send('tweenPart', [target, properties, seconds]); },
  reparent(target, parent) { send('reparentInstance', [target, parent]); },
  hint(text) { send('hint', [text]); },
  message(text, duration = 3000) { send('message', [text, duration]); },
  playSound(target) { send('playSound', [target]); },
  stopSound(target) { send('stopSound', [target]); },
  setSoundVolume(target, volume) { send('setSoundVolume', [target, volume]); },
  teleportPlayer(x, y, z) { send('teleportPlayer', [x, y, z]); },
  damagePlayer(amount) { send('damagePlayer', [amount]); },
  healPlayer(amount) { send('healPlayer', [amount]); },
  jumpPlayer() { send('jumpPlayer', []); },
  equipTool(target) { send('equipTool', [target]); },
  unequipTool() { send('unequipTool', []); },
  destroy(target) { send('destroyInstance', [target]); },
  isDestroyed(target) { return queryInstance('isDestroyed', target); },
  exists(target) { return queryInstance('exists', target); },
  isVisible(target) { return queryInstance('isVisible', target); },
  isAnchored(target) { return queryInstance('isAnchored', target); },
  on(eventName, target, callback) {
    if (typeof target === 'function') { callback = target; target = ''; }
    if (typeof callback !== 'function') return;
    const key = `${String(eventName)}:${String(target || '')}`;
    if (!eventHandlers.has(key)) eventHandlers.set(key, []);
    eventHandlers.get(key).push(callback);
  },
  onClick(target, callback) {
    if (typeof callback !== 'function') return;
    const key = String(target);
    if (!handlers.has(key)) handlers.set(key, []);
    handlers.get(key).push(callback);
    const partKey = `partClick:${key}`;
    if (!eventHandlers.has(partKey)) eventHandlers.set(partKey, []);
    eventHandlers.get(partKey).push(callback);
  },
  log(...values) { send('log', [values.map(value => String(value)).join(' ')]); }
});
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
const activeLuauStates = [];
let luauLoaderPromise;
function ensureLuauLoader() {
  return luauLoaderPromise ||= new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'vendor/luau-web-loader.js';
    tag.onload = resolve;
    tag.onerror = () => reject(new Error('Luau runtime could not load.'));
    document.head.append(tag);
  });
}
function numbers(value, count) {
  const points = String(value).split(',').map(item => Number(item.trim()));
  return points.length === count && points.every(Number.isFinite) ? points : null;
}
function interpolate(value, variables) {
  return String(value || '').replace(/\{([A-Za-z_][\w ]{0,39})\}/g, (_, name) => String(variables.get(name.trim()) ?? ''));
}
async function runAction(rule, variables) {
  const target = String(rule.actionTarget || '').trim();
  const value = interpolate(rule.value, variables);
  switch (rule.action) {
    case 'hint': game.hint(value); break;
    case 'message': game.message(value); break;
    case 'log': game.log(value); break;
    case 'wait': await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(30000, Number(value) * 1000 || 0)))); break;
    case 'setVariable': if (target) variables.set(target.slice(0, 40), value); break;
    case 'changeVariable': if (target && Number.isFinite(Number(value))) variables.set(target.slice(0, 40), Math.max(-1e9, Math.min(1e9, (Number(variables.get(target)) || 0) + Number(value)))); break;
    case 'showVariable': if (target) game.hint(String(variables.get(target) ?? '')); break;
    case 'destroyInstance': if (target) game.destroy(target); break;
    case 'reparentInstance': if (target) game.reparent(target, value); break;
    case 'setText': if (target) game.setText(target, value); break;
    case 'appendText': if (target) send('appendText', [target, value]); break;
    case 'show': if (target) game.setVisible(target, true); break;
    case 'hide': if (target) game.setVisible(target, false); break;
    case 'toggle': if (target) send('toggleVisible', [target]); break;
    case 'setColor': if (target && /^#[0-9a-f]{6}$/i.test(value)) game.setColor(target, value); break;
    case 'setTextColor': if (target && /^#[0-9a-f]{6}$/i.test(value)) send('setTextColor', [target, value]); break;
    case 'setTextSize': if (target && Number.isFinite(Number(value))) game.setGui(target, { textSize: Number(value) }); break;
    case 'setUITransparency': if (target && Number.isFinite(Number(value))) game.setGui(target, { backgroundTransparency: Number(value) }); break;
    case 'setOutlineColor': if (target && /^#[0-9a-f]{6}$/i.test(value)) game.setGui(target, { outlineColor: value }); break;
    case 'setOutlineWidth': if (target && Number.isFinite(Number(value))) game.setGui(target, { outlineWidth: Number(value) }); break;
    case 'setImage': if (target) game.setImage(target, value); break;
    case 'setPartColor': if (target && /^#[0-9a-f]{6}$/i.test(value)) game.setPart(target, { color: value }); break;
    case 'moveUI': if (target && numbers(value, 2)) game.setPosition(target, ...numbers(value, 2)); break;
    case 'resizeUI': if (target && numbers(value, 2)) game.setSize(target, ...numbers(value, 2)); break;
    case 'movePart': if (target && numbers(value, 3)) game.setPart(target, { position: numbers(value, 3) }); break;
    case 'resizePart': if (target && numbers(value, 3)) game.setPart(target, { size: numbers(value, 3) }); break;
    case 'resizePartSmooth': if (target && numbers(value, 4)) { const [x, y, z, seconds] = numbers(value, 4); const duration = Math.max(.01, Math.min(30, seconds)); game.tweenPart(target, { size: [x, y, z] }, duration); await new Promise(resolve => setTimeout(resolve, duration * 1000)); } break;
    case 'rotatePart': if (target && numbers(value, 3)) game.setPart(target, { rotation: numbers(value, 3) }); break;
    case 'anchorPart': if (target) game.setPart(target, { anchored: true }); break;
    case 'unanchorPart': if (target) game.setPart(target, { anchored: false }); break;
    case 'setMaterial': if (target) game.setPart(target, { material: value }); break;
    case 'setPartTransparency': if (target && Number.isFinite(Number(value))) game.setPart(target, { transparency: Number(value) }); break;
    case 'setPartTransparencySmooth': if (target && numbers(value, 2)) { const [transparency, seconds] = numbers(value, 2); const duration = Math.max(.01, Math.min(30, seconds)); game.tweenPart(target, { transparency }, duration); await new Promise(resolve => setTimeout(resolve, duration * 1000)); } break;
    case 'playSound': if (target) game.playSound(target); break;
    case 'stopSound': if (target) game.stopSound(target); break;
    case 'setSoundVolume': if (target && Number.isFinite(Number(value))) game.setSoundVolume(target, Number(value)); break;
    case 'equipTool': if (target) game.equipTool(target); break;
    case 'unequipTool': game.unequipTool(); break;
    case 'teleportPlayer': if (numbers(value, 3)) game.teleportPlayer(...numbers(value, 3)); break;
    case 'damagePlayer': if (Number.isFinite(Number(value))) game.damagePlayer(Number(value)); break;
    case 'healPlayer': if (Number.isFinite(Number(value))) game.healPlayer(Number(value)); break;
    case 'jumpPlayer': game.jumpPlayer(); break;
  }
}
function runConnectors(script) {
  const variables = new Map();
  for (const rule of script.connectors || []) {
    const actions = Array.isArray(rule.actions) ? rule.actions : [rule];
    let timerRunning = false;
    const runStack = async () => {
      if (rule.trigger === 'timer' && timerRunning) return;
      timerRunning = true;
      try {
        for (let index = 0; index < actions.length; index++) {
          const action = actions[index];
          const key = String(action.actionTarget || '').trim();
          if (action.action === 'stopStack') break;
          if (action.action === 'ifEqual') {
            if (String(variables.get(key) ?? '') !== interpolate(action.value, variables)) index++;
          } else if (action.action === 'ifGreater') {
            if (!(Number(variables.get(key)) > Number(interpolate(action.value, variables)))) index++;
          } else if (action.action === 'ifDestroyed') {
            if (!await game.isDestroyed(key)) index++;
          } else if (action.action === 'ifExists') {
            if (!await game.exists(key)) index++;
          } else if (action.action === 'ifVisible') {
            if (!await game.isVisible(key)) index++;
          } else if (action.action === 'ifAnchored') {
            if (!await game.isAnchored(key)) index++;
          } else if (action.action === 'repeatNext') {
            const next = actions[index + 1];
            const count = Math.max(0, Math.min(50, Math.floor(Number(interpolate(action.value, variables)) || 0)));
            if (next && !['repeatNext', 'ifEqual', 'ifGreater', 'ifDestroyed', 'ifExists', 'ifVisible', 'ifAnchored', 'stopStack'].includes(next.action)) for (let repeat = 0; repeat < count; repeat++) await runAction(next, variables);
            index++;
          } else await runAction(action, variables);
        }
      } finally { timerRunning = false; }
    };
    const execute = () => { Promise.resolve(runStack()).catch(error => game.log(`${script.name}: ${error?.message || error}`)); };
    const target = String(rule.triggerTarget || '').trim();
    if (rule.trigger === 'start') execute();
    else if (rule.trigger === 'timer') {
      const seconds = Math.max(0.1, Math.min(60, Number(target) || 1));
      setInterval(execute, seconds * 1000);
    } else if (rule.trigger === 'buttonClick' && target) game.onClick(target, execute);
    else if (rule.trigger === 'characterSpawn') game.on('characterSpawn', execute);
    else if (rule.trigger === 'keyPress' && target) game.on('keyPress', target.toUpperCase(), execute);
    else if (target) game.on(rule.trigger, target, execute);
  }
}
async function runLuau(script) {
  await ensureLuauLoader();
  const { LuauState } = await window.loadLuauWeb();
  const state = await LuauState.createAsync({ game, script: Object.freeze({ name: script.name, id: script.id, className: script.className }) });
  activeLuauStates.push(state);
  const run = state.loadstring(String(script.source || ''), script.name || 'Script', true);
  await Promise.resolve(run());
}
window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  const data = event.data;
  if (data?.type === 'woahsim:run-scripts') {
    for (const script of data.scripts || []) {
      try {
        const result = script.codingMode === 'connectors' ? runConnectors(script)
          : script.language === 'luau' ? runLuau(script)
          : new AsyncFunction('game', 'script', String(script.source || ''))(game, Object.freeze({ name: script.name, id: script.id, className: script.className }));
        Promise.resolve(result)
          .catch(error => send('log', [`${script.name}: ${error?.message || error}`]));
      } catch (error) { send('log', [`${script.name}: ${error?.message || error}`]); }
    }
  } else if (data?.type === 'woahsim:script-query-result') {
    const resolve = pendingQueries.get(data.requestId);
    if (resolve) { pendingQueries.delete(data.requestId); resolve(data.value); }
  } else if (data?.type === 'woahsim:button-click') {
    for (const key of [data.id, data.name]) for (const callback of handlers.get(String(key)) || []) {
      try { Promise.resolve(callback()).catch(error => send('log', [`Button ${key}: ${error?.message || error}`])); }
      catch (error) { send('log', [`Button ${key}: ${error?.message || error}`]); }
    }
  } else if (data?.type === 'woahsim:event') {
    const name = String(data.name || '');
    const targets = [String(data.id || ''), String(data.target || ''), ''];
    for (const key of new Set(targets.map(target => `${name}:${target}`))) for (const callback of eventHandlers.get(key) || []) {
      try { Promise.resolve(callback(data)).catch(error => send('log', [`${name}: ${error?.message || error}`])); }
      catch (error) { send('log', [`${name}: ${error?.message || error}`]); }
    }
  }
});
window.parent.postMessage({ type: 'woahsim:sandbox-ready' }, '*');
