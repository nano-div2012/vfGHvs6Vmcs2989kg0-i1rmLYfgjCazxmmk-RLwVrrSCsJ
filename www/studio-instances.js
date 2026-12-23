export const SERVICES = [
  { id: 'startergui', name: 'StarterGui', icon: '▤' },
  { id: 'serverscriptservice', name: 'ServerScriptService', icon: '▧' },
  { id: 'serverstorage', name: 'ServerStorage', icon: '▥' },
  { id: 'starterpack', name: 'StarterPack', icon: '▣' },
  { id: 'starterplayer', name: 'StarterPlayer', icon: '♟' },
  { id: 'startercharacterscripts', name: 'StarterCharacterScripts', icon: '▧', parentId: 'starterplayer' },
  { id: 'starterplayerscripts', name: 'StarterPlayerScripts', icon: '▧', parentId: 'starterplayer' }
];
export const SERVICE_IDS = new Set(SERVICES.map(service => service.id));
export const GUI_CLASSES = new Set(['ScreenGui', 'Frame', 'TextButton', 'ImageButton', 'TextLabel']);
export const DRAWABLE_GUI_CLASSES = new Set(['Frame', 'TextButton', 'ImageButton', 'TextLabel']);
export const INSTANCE_CLASSES = new Set([...GUI_CLASSES, 'Hint', 'Message', 'Script', 'LocalScript', 'Sound', 'Tool', 'ClickDetector']);
export const UI_FONTS = ['Arial', 'Source Sans Pro', 'Georgia', 'Courier New', 'Trebuchet MS', 'Verdana'];
const COLOR = /^#[0-9a-f]{6}$/i;
const ASSET = /^lrpblxassetid:\/\/[0-9a-f-]{36}$/i;
const between = (value, min, max, fallback) => value != null && Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
export const SCRIPT_LANGUAGES = ['javascript', 'luau'];
import { triggerById, actionById } from './studio-blocks.js';
export const CONNECTOR_TRIGGERS = [...triggerById.keys()];
export const CONNECTOR_ACTIONS = [...actionById.keys()];
export const NEW_LUAU_SOURCE = '-- Luau game API: game.hint("Hello")\n';
export function newConnector() {
  return { id: crypto.randomUUID(), trigger: 'start', triggerTarget: '', actions: [{ id: crypto.randomUUID(), action: 'hint', actionTarget: '', value: 'Hello!' }] };
}
export function normalizeConnectors(raw) {
  if (!Array.isArray(raw) || raw.length > 60) throw new Error('A script can have up to 60 connectors.');
  return raw.map((rule, index) => {
    if (!rule || !triggerById.has(rule.trigger) || typeof rule.triggerTarget !== 'string' || rule.triggerTarget.length > 500) throw new Error(`Block stack ${index + 1} is invalid.`);
    const rawActions = Array.isArray(rule.actions) ? rule.actions : [{ action: rule.action, actionTarget: rule.actionTarget, value: rule.value }];
    if (rawActions.length > 30) throw new Error(`Block stack ${index + 1} has too many actions.`);
    const actions = rawActions.map((step, actionIndex) => {
      if (!step || !actionById.has(step.action) || typeof step.actionTarget !== 'string' || step.actionTarget.length > 500 || typeof step.value !== 'string' || step.value.length > 500) throw new Error(`Action ${actionIndex + 1} in stack ${index + 1} is invalid.`);
      return { id: typeof step.id === 'string' && step.id.length <= 80 ? step.id : crypto.randomUUID(), action: step.action, actionTarget: step.actionTarget, value: step.value };
    });
    return { id: typeof rule.id === 'string' && rule.id.length <= 80 ? rule.id : crypto.randomUUID(), trigger: rule.trigger, triggerTarget: rule.triggerTarget, actions };
  });
}

export function createInstance(className, parentId) {
  const base = { id: crypto.randomUUID(), name: className, className, parentId };
  if (className === 'Script' || className === 'LocalScript') return { ...base, enabled: true, codingMode: 'connectors', language: 'javascript', source: '// JavaScript game API: game.hint("Hello");\n', sourceByLanguage: { javascript: '// JavaScript game API: game.hint("Hello");\n', luau: NEW_LUAU_SOURCE }, connectors: [newConnector()] };
  if (className === 'Sound') return { ...base, soundId: '', volume: 0.5, looped: false, playing: true, maxDistance: 80 };
  if (className === 'Tool') return { ...base, image: '', showItemIcon: true, gripPosition: [0, 1.1, 0], gripRotation: [0, 0, 0], linkedSword: false };
  if (className === 'ClickDetector') return { ...base, maxActivationDistance: 32 };
  if (className === 'Hint' || className === 'Message') return { ...base, text: className === 'Hint' ? 'Hint' : 'Message' };
  if (className === 'ScreenGui') return { ...base, enabled: true };
  return {
    ...base, visible: true, x: 80, y: 80, width: className === 'Frame' ? 260 : 180,
    height: className === 'Frame' ? 150 : 48, backgroundColor: className === 'Frame' ? '#f2f2f2' : '#ffffff',
    backgroundTransparency: 0, outlineColor: '#222222', outlineWidth: className === 'Frame' ? 1 : 0,
    text: className === 'TextButton' ? 'Button' : className === 'TextLabel' ? 'Label' : '',
    textColor: '#222222', textSize: 18, font: 'Arial', image: ''
  };
}

export function canParentInstance(className, parentId, instances = [], parts = []) {
  const parent = instances.find(item => item.id === parentId);
  const parentClass = parent?.className || parentId;
  const partParent = parts.some(part => part.id === parentId);
  if (className === 'Hint' || className === 'Message') return parentId === 'workspace';
  if (className === 'Tool') return ['workspace', 'baseplate', 'serverstorage', 'starterpack'].includes(parentId) || parentClass === 'Model';
  if (className === 'ClickDetector') return parts.some(part => part.id === parentId && ['Part', 'SpawnLocation', 'UnionOperation'].includes(part.className));
  if (className === 'Sound') return partParent || GUI_CLASSES.has(parentClass) || ['workspace', 'baseplate', 'serverstorage', 'startergui'].includes(parentId);
  if (className === 'ScreenGui') return ['startergui', 'serverstorage'].includes(parentId);
  if (DRAWABLE_GUI_CLASSES.has(className)) return parentClass === 'ScreenGui' || parentClass === 'Frame';
  if (className === 'Script' || className === 'LocalScript') {
    if (parentId === 'starterplayerscripts') return className === 'LocalScript';
    return partParent || parentClass === 'Tool' || ['workspace', 'serverscriptservice', 'serverstorage', 'startergui', 'startercharacterscripts'].includes(parentId)
      || GUI_CLASSES.has(parentClass);
  }
  return false;
}

export function normalizeInstances(input, parts, occupiedIds = new Set()) {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > 500) throw new Error('Place has too many instances.');
  const instances = input.map((raw, index) => {
    if (!raw || !INSTANCE_CLASSES.has(raw.className)) throw new Error(`Instance ${index + 1} has an unknown class.`);
    const defaults = createInstance(raw.className, raw.parentId);
    const id = typeof raw.id === 'string' && raw.id.length <= 80 ? raw.id : crypto.randomUUID();
    if (occupiedIds.has(id) || SERVICE_IDS.has(id) || id === 'workspace' || id === 'baseplate') throw new Error('Place contains duplicate instance IDs.');
    occupiedIds.add(id);
    const instance = {
      ...defaults, id,
      name: typeof raw.name === 'string' ? raw.name.slice(0, 60) : defaults.name,
      parentId: typeof raw.parentId === 'string' ? raw.parentId : 'workspace'
    };
    if (raw.className === 'Script' || raw.className === 'LocalScript') {
      if (typeof raw.source !== 'string' || raw.source.length > 20000) throw new Error(`Script ${index + 1} is too large.`);
      instance.source = raw.source;
      instance.enabled = raw.enabled !== false;
      instance.codingMode = raw.codingMode === 'connectors' ? 'connectors' : 'script';
      instance.language = SCRIPT_LANGUAGES.includes(raw.language) ? raw.language : 'javascript';
      instance.sourceByLanguage = {
        javascript: typeof raw.sourceByLanguage?.javascript === 'string' ? raw.sourceByLanguage.javascript.slice(0, 20000) : instance.language === 'javascript' ? raw.source : defaults.source,
        luau: typeof raw.sourceByLanguage?.luau === 'string' ? raw.sourceByLanguage.luau.slice(0, 20000) : instance.language === 'luau' ? raw.source : NEW_LUAU_SOURCE
      };
      instance.sourceByLanguage[instance.language] = raw.source;
      instance.connectors = raw.connectors == null ? defaults.connectors : normalizeConnectors(raw.connectors);
    } else if (raw.className === 'Sound') {
      instance.soundId = typeof raw.soundId === 'string' && (raw.soundId === '' || ASSET.test(raw.soundId)) ? raw.soundId : '';
      instance.volume = between(raw.volume, 0, 1, defaults.volume);
      instance.maxDistance = between(raw.maxDistance, 5, 1000, defaults.maxDistance);
      instance.looped = raw.looped === true;
      instance.playing = raw.playing !== false;
    } else if (raw.className === 'Tool') {
      instance.image = typeof raw.image === 'string' && (raw.image === '' || ASSET.test(raw.image)) ? raw.image : '';
      instance.showItemIcon = raw.showItemIcon !== false;
      for (const key of ['gripPosition', 'gripRotation']) {
        const values = raw[key];
        instance[key] = Array.isArray(values) && values.length === 3 && values.every(value => Number.isFinite(value) && Math.abs(value) <= 360)
          ? [...values] : [...defaults[key]];
      }
      instance.linkedSword = raw.linkedSword === true;
    } else if (raw.className === 'ClickDetector') {
      instance.maxActivationDistance = between(raw.maxActivationDistance, 1, 256, 32);
    } else if (raw.className === 'Hint' || raw.className === 'Message') {
      instance.text = typeof raw.text === 'string' ? raw.text.slice(0, 500) : defaults.text;
    } else if (raw.className === 'ScreenGui') {
      instance.enabled = raw.enabled !== false;
    } else {
      instance.visible = raw.visible !== false;
      for (const key of ['x', 'y', 'width', 'height']) instance[key] = between(raw[key], 0, 2000, defaults[key]);
      instance.width = Math.max(1, instance.width);
      instance.height = Math.max(1, instance.height);
      for (const key of ['backgroundColor', 'outlineColor', 'textColor']) instance[key] = COLOR.test(raw[key]) ? raw[key].toLowerCase() : defaults[key];
      instance.backgroundTransparency = between(raw.backgroundTransparency, 0, 1, defaults.backgroundTransparency);
      instance.outlineWidth = between(raw.outlineWidth, 0, 20, defaults.outlineWidth);
      instance.textSize = between(raw.textSize, 6, 96, defaults.textSize);
      instance.font = UI_FONTS.includes(raw.font) ? raw.font : defaults.font;
      instance.text = typeof raw.text === 'string' ? raw.text.slice(0, 1000) : defaults.text;
      instance.image = typeof raw.image === 'string' && (raw.image === '' || ASSET.test(raw.image)) ? raw.image : '';
    }
    return instance;
  });
  const byId = new Map(instances.map(item => [item.id, item]));
  for (const instance of instances) {
    if (!canParentInstance(instance.className, instance.parentId, instances, parts)) throw new Error(`${instance.name} has an invalid parent.`);
    const visited = new Set([instance.id]);
    let parent = byId.get(instance.parentId);
    while (parent) {
      if (visited.has(parent.id)) throw new Error('Place contains an instance parenting cycle.');
      visited.add(parent.id);
      parent = byId.get(parent.parentId);
    }
  }
  return instances;
}
