import { createInstance, canParentInstance } from './studio-instances.js';

const PART_CLASSES = new Set(['Part', 'SpawnLocation', 'MeshPart', 'UnionOperation', 'WedgePart', 'CornerWedgePart', 'TrussPart', 'Seat', 'VehicleSeat']);
const UI_CLASSES = new Set(['ScreenGui', 'Frame', 'TextButton', 'TextLabel', 'ImageButton', 'ImageLabel', 'TextBox']);
const MATERIALS = new Set(['Plastic', 'SmoothPlastic', 'Wood', 'WoodPlanks', 'Brick', 'Concrete', 'Metal', 'DiamondPlate', 'CorrodedMetal', 'Grass', 'Sand', 'Slate', 'Cobblestone', 'Pebble', 'Granite', 'Marble', 'Fabric', 'Ice', 'Aluminum', 'Neon']);
const MATERIAL_TOKENS = { 256: 'Plastic', 272: 'SmoothPlastic', 288: 'Neon', 512: 'Wood', 528: 'WoodPlanks', 784: 'Marble', 800: 'Slate', 816: 'Concrete', 832: 'Granite', 848: 'Brick', 864: 'Pebble', 880: 'Cobblestone', 1040: 'CorrodedMetal', 1056: 'DiamondPlate', 1088: 'Metal', 1280: 'Grass', 1296: 'Sand', 1312: 'Fabric', 1536: 'Ice' };
const BRICK_COLORS = { 1: '#f2f3f3', 21: '#c4281c', 23: '#0d69ac', 24: '#f5cd30', 26: '#1b2a35', 28: '#287f47', 102: '#6d6e6c', 103: '#a3a2a5', 104: '#c7c1b7', 105: '#e5e4df', 194: '#a3a2a5', 199: '#635f62' };
const FACES = ['Right', 'Top', 'Back', 'Left', 'Bottom', 'Front'];
const MESH_TYPES = { 0: 'sphere', 1: 'block', 2: 'wedge', 3: 'sphere', 4: 'cylinder', 5: 'mesh', 6: 'block' };
const clamp = (value, min, max, fallback) => value !== '' && value != null && Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
const elements = node => Array.from(node?.childNodes || []).filter(child => child.nodeType === 1);
const child = (node, tag) => elements(node).find(item => item.localName === tag || item.tagName === tag);
const itemChildren = node => elements(node).filter(item => item.localName === 'Item' || item.tagName === 'Item');
const text = node => node?.textContent?.trim() || '';
const prop = (item, name) => elements(child(item, 'Properties')).find(node => node.getAttribute('name')?.toLowerCase() === name.toLowerCase());
const propText = (item, name) => {
  const node = prop(item, name);
  return text(child(node, 'url') || node);
};
const propNum = (item, name, fallback = 0) => clamp(propText(item, name), -1e9, 1e9, fallback);
const propBool = (item, name, fallback = false) => prop(item, name) ? propText(item, name).toLowerCase() === 'true' : fallback;
const vec3 = (node, fallback) => node ? ['X', 'Y', 'Z'].map((axis, i) => clamp(text(child(node, axis)), -2000, 2000, fallback[i])) : [...fallback];
const hex = n => Math.round(clamp(n, 0, 255, 0)).toString(16).padStart(2, '0');

function color(node, fallback = '#ffffff') {
  if (!node) return fallback;
  const r = child(node, 'R'), g = child(node, 'G'), b = child(node, 'B');
  if (r && g && b) {
    const scale = node.localName === 'Color3uint8' ? 1 : 255;
    return `#${hex(Number(text(r)) * scale)}${hex(Number(text(g)) * scale)}${hex(Number(text(b)) * scale)}`;
  }
  const value = Number(text(node));
  return Number.isFinite(value) ? `#${hex((value >>> 16) & 255)}${hex((value >>> 8) & 255)}${hex(value & 255)}` : fallback;
}

function partColor(item) {
  return color(prop(item, 'Color') || prop(item, 'Color3') || prop(item, 'Color3uint8'), BRICK_COLORS[propNum(item, 'BrickColor', -1)] || '#a3a2a5');
}

function cframe(item) {
  const frame = prop(item, 'CFrame') || prop(item, 'CoordinateFrame');
  if (!frame) return { position: vec3(prop(item, 'Position'), [0, 3, 0]), rotation: vec3(prop(item, 'Orientation'), [0, 0, 0]) };
  const position = vec3(frame, [0, 3, 0]);
  const matrix = ['R00', 'R01', 'R02', 'R10', 'R11', 'R12', 'R20', 'R21', 'R22'].map((name, index) => clamp(text(child(frame, name)), -1, 1, index % 4 === 0 ? 1 : 0));
  const y = Math.asin(Math.max(-1, Math.min(1, matrix[2])));
  const x = Math.abs(matrix[2]) < 0.9999999 ? Math.atan2(-matrix[5], matrix[8]) : Math.atan2(matrix[7], matrix[4]);
  const z = Math.abs(matrix[2]) < 0.9999999 ? Math.atan2(-matrix[1], matrix[0]) : 0;
  return { position, rotation: [x, y, z].map(value => +(value * 180 / Math.PI).toFixed(3)) };
}

function udim2(node, parentSize, fallback) {
  if (!node) return fallback;
  return [
    clamp(text(child(node, 'XS')), -10, 10, 0) * parentSize[0] + clamp(text(child(node, 'XO')), -2000, 2000, 0),
    clamp(text(child(node, 'YS')), -10, 10, 0) * parentSize[1] + clamp(text(child(node, 'YO')), -2000, 2000, 0)
  ];
}

function font(item) {
  const family = `${propText(item, 'FontFace')} ${propText(item, 'Font')}`.toLowerCase();
  if (family.includes('sourcesans')) return 'Source Sans Pro';
  if (family.includes('courier') || family.includes('code')) return 'Courier New';
  if (family.includes('georgia') || family.includes('antique')) return 'Georgia';
  if (family.includes('trebuchet')) return 'Trebuchet MS';
  if (family.includes('verdana')) return 'Verdana';
  return 'Arial';
}

function imageReference(item) {
  return propText(item, 'Image') || propText(item, 'Texture') || propText(item, 'TextureID') || '';
}

function assetId(value) {
  const source = String(value || '').trim();
  return source.match(/(?:rbxassetid:\/\/|[?&]id=|^)(\d{1,20})(?:$|[&#])/i)?.[1] ||
    source.match(/(?:rbxassetid:\/\/|[?&]id=|^)(\d{1,20})$/i)?.[1] || '';
}

function meshType(value) {
  const source = String(value || '').trim();
  const named = source.split('.').at(-1).toLowerCase();
  const names = { head: 'sphere', torso: 'block', wedge: 'wedge', sphere: 'sphere', cylinder: 'cylinder', filemesh: 'mesh', brick: 'block' };
  return names[named] || MESH_TYPES[Number(source)] || 'block';
}

export function parseRbxlx(xmlText, fileName = 'Imported Game.rbxlx', viewport = { width: 900, height: 600 }, Parser = globalThis.DOMParser) {
  if (typeof xmlText !== 'string' || xmlText.length > 30000000) throw new Error('.rbxlx file is too large (30 MB limit).');
  if (/<!DOCTYPE/i.test(xmlText)) throw new Error('XML documents with a DOCTYPE cannot be imported.');
  if (!Parser) throw new Error('XML parser is unavailable.');
  const document = new Parser().parseFromString(xmlText, 'application/xml');
  if (document.getElementsByTagName('parsererror').length || document.documentElement?.localName?.toLowerCase() !== 'roblox') throw new Error('Choose a valid XML .rbxlx place file.');
  const world = { version: 1, name: fileName.replace(/\.(?:rbxlx|rbxmx|rbxl|rbxm)$/i, '').slice(0, 60) || 'Imported Game', description: '', skyColor: '#ffffff', parts: [], models: [], instances: [], terrain: [] };
  const report = { approximated: new Set(), skipped: new Map(), toolNames: [], imageNames: [], meshAssets: [], unknownMaterials: 0, skyAssets: [], scriptSources: [], aiNotes: '' };
  const countSkip = className => report.skipped.set(className, (report.skipped.get(className) || 0) + 1);
  const safeName = (item, fallback) => (propText(item, 'Name') || fallback).slice(0, 60);
  const width = clamp(viewport.width, 320, 2000, 900), height = clamp(viewport.height, 240, 2000, 600);
  let scriptSourceChars = 0;

  function addScript(item, parentId) {
    if (world.instances.length >= 500) return countSkip(item.getAttribute('class'));
    const className = item.getAttribute('class') === 'LocalScript' ? 'LocalScript' : 'Script';
    const validParent = canParentInstance(className, parentId, world.instances, [...world.parts, ...world.models]);
    const script = createInstance(className, validParent ? parentId : className === 'Script' ? 'serverscriptservice' : 'starterplayerscripts');
    script.name = safeName(item, className);
    script.enabled = false;
    script.language = 'luau';
    const originalSource = propText(item, 'Source') || '';
    script.source = originalSource.slice(0, Math.min(20000, Math.max(0, 100000 - scriptSourceChars)));
    scriptSourceChars += script.source.length;
    if (script.source.length < originalSource.length) report.approximated.add('Long script sources were shortened for the place limit');
    script.sourceByLanguage.luau = script.source;
    world.instances.push(script);
    report.scriptSources.push({ id: script.id, name: script.name, source: script.source, parentId: script.parentId });
  }

  function addPart(item, parentId) {
    if (world.parts.length >= 250) return countSkip(item.getAttribute('class'));
    const sourceClass = item.getAttribute('class');
    const spawn = sourceClass === 'SpawnLocation';
    const transform = cframe(item);
    const size = vec3(prop(item, 'Size') || prop(item, 'size'), spawn ? [6, 1, 6] : [4, 2, 4]).map(value => clamp(Math.abs(value), 0.2, 512, 4));
    const materialValue = propText(item, 'Material');
    const materialName = materialValue.split('.').at(-1);
    const decodedMaterial = MATERIALS.has(materialName) ? materialName : MATERIAL_TOKENS[Number(materialValue)];
    const material = decodedMaterial || 'Plastic';
    if (!decodedMaterial) report.unknownMaterials++;
    const partShape = sourceClass === 'WedgePart' ? 'wedge' : sourceClass === 'CornerWedgePart' ? 'cornerWedge' : '';
    const shapeValue = propText(item, 'Shape').split('.').at(-1).toLowerCase();
    const shape = shapeValue === 'ball' || shapeValue === '0' ? 'sphere'
      : shapeValue === 'cylinder' || shapeValue === '2' ? 'cylinder' : '';
    const part = { id: crypto.randomUUID(), name: safeName(item, sourceClass), className: spawn ? 'SpawnLocation' : 'Part', parentId, position: transform.position, size, rotation: transform.rotation, color: partColor(item), material, anchored: propBool(item, 'Anchored', true), spawnDecalAdded: spawn, decals: [] };
    if (sourceClass === 'MeshPart') {
      part.geometryType = 'mesh';
      part.meshAssetId = assetId(propText(item, 'MeshId'));
      if (part.meshAssetId) report.meshAssets.push(part.meshAssetId);
      else report.approximated.add(`MeshPart ${part.name} has no downloadable MeshId and became a box`);
      part.meshTextureAssetId = assetId(propText(item, 'TextureID'));
    } else if (partShape || shape) part.geometryType = partShape || shape;
    if (spawn) part.decals.push({ id: crypto.randomUUID(), name: 'Decal', face: 'Top', texture: 'data:image/png;base64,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' });
    if (!['Part', 'SpawnLocation', 'MeshPart', 'WedgePart', 'CornerWedgePart'].includes(sourceClass)) report.approximated.add(`${sourceClass} geometry became a box`);
    for (const childItem of itemChildren(item)) {
      const childClass = childItem.getAttribute('class');
      if (childClass === 'Decal' || childClass === 'Texture') {
        const asset = imageReference(childItem);
        const face = FACES[Math.round(propNum(childItem, 'Face', 1))] || 'Top';
        if (part.decals.length < 100) part.decals.push({ id: crypto.randomUUID(), name: safeName(childItem, 'Decal'), face, texture: /SpawnLocation\.png/i.test(asset) ? 'data:image/png;base64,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' : '' });
        if (asset && !/SpawnLocation\.png/i.test(asset)) { report.imageNames.push(safeName(childItem, 'Decal')); report.approximated.add('Roblox image IDs need replacement images'); }
      } else if (['SpecialMesh', 'BlockMesh', 'CylinderMesh'].includes(childClass)) {
        if (childClass === 'BlockMesh') part.geometryType = 'block';
        else if (childClass === 'CylinderMesh') part.geometryType = 'cylinder';
        else {
          part.geometryType = meshType(propText(childItem, 'MeshType'));
          const meshId = assetId(propText(childItem, 'MeshId'));
          if (meshId) { part.meshAssetId = meshId; report.meshAssets.push(meshId); }
          part.meshTextureAssetId = assetId(propText(childItem, 'TextureId'));
          if (part.geometryType === 'mesh' && !meshId) {
            part.geometryType = 'block';
            report.approximated.add(`SpecialMesh ${part.name} has no downloadable MeshId and became a box`);
          }
        }
        part.meshScale = vec3(prop(childItem, 'Scale'), [1, 1, 1]).map(value => clamp(value, -100, 100, 1));
        part.meshOffset = vec3(prop(childItem, 'Offset'), [0, 0, 0]).map(value => clamp(value, -200, 200, 0));
      }
    }
    world.parts.push(part);
    return part;
  }

  function addUi(item, parentId, parentSize) {
    if (world.instances.length >= 500) return countSkip(item.getAttribute('class'));
    const sourceClass = item.getAttribute('class');
    const className = sourceClass === 'ImageLabel' || sourceClass === 'TextBox' ? 'TextLabel' : sourceClass === 'ImageButton' && imageReference(item) ? 'TextButton' : sourceClass;
    if (!['ScreenGui', 'Frame', 'TextButton', 'ImageButton', 'TextLabel'].includes(className)) return null;
    const gui = createInstance(className, parentId);
    gui.name = safeName(item, sourceClass);
    if (className === 'ScreenGui') gui.enabled = propBool(item, 'Enabled', true);
    else {
      const [rawWidth, rawHeight] = udim2(prop(item, 'Size'), parentSize, [gui.width, gui.height]);
      gui.width = clamp(rawWidth, 1, 2000, gui.width);
      gui.height = clamp(rawHeight, 1, 2000, gui.height);
      const [x, y] = udim2(prop(item, 'Position'), parentSize, [gui.x, gui.y]);
      const anchor = child(prop(item, 'AnchorPoint'), 'X') ? [Number(text(child(prop(item, 'AnchorPoint'), 'X'))), Number(text(child(prop(item, 'AnchorPoint'), 'Y')))] : [0, 0];
      gui.x = clamp(x - anchor[0] * gui.width, 0, 2000, gui.x);
      gui.y = clamp(y - anchor[1] * gui.height, 0, 2000, gui.y);
      gui.backgroundColor = color(prop(item, 'BackgroundColor3'), gui.backgroundColor);
      gui.backgroundTransparency = clamp(propText(item, 'BackgroundTransparency'), 0, 1, gui.backgroundTransparency);
      gui.outlineColor = color(prop(item, 'BorderColor3'), gui.outlineColor);
      gui.outlineWidth = clamp(propText(item, 'BorderSizePixel'), 0, 20, gui.outlineWidth);
      gui.text = (propText(item, 'Text') || gui.name).slice(0, 1000);
      gui.textColor = color(prop(item, 'TextColor3'), gui.textColor);
      gui.textSize = clamp(propText(item, 'TextSize'), 6, 96, gui.textSize);
      if (propBool(item, 'TextScaled')) gui.textSize = clamp(gui.height * 0.52, 6, 96, gui.textSize);
      gui.font = font(item);
      gui.visible = propBool(item, 'Visible', true);
      for (const stroke of itemChildren(item).filter(childItem => childItem.getAttribute('class') === 'UIStroke')) {
        gui.outlineWidth = clamp(propText(stroke, 'Thickness'), 0, 20, 1);
        gui.outlineColor = color(prop(stroke, 'Color'), gui.outlineColor);
      }
      if (sourceClass === 'ImageButton' || sourceClass === 'ImageLabel') {
        gui.text = gui.name;
        report.imageNames.push(gui.name);
        report.approximated.add('Roblox image UI became labeled controls');
      }
      if (sourceClass === 'TextBox') report.approximated.add('TextBox became a read-only label');
    }
    world.instances.push(gui);
    return gui;
  }

  function walk(item, parentId, parentSize = [width, height]) {
    const className = item.getAttribute('class') || '';
    if (className === 'Folder' && !['workspace', 'baseplate', 'serverstorage'].includes(parentId) && !world.models.some(node => node.id === parentId)) {
      report.approximated.add('Non-world Folders were flattened');
      for (const nested of itemChildren(item)) walk(nested, parentId, parentSize);
      return;
    }
    if (className === 'Model' || className === 'Folder') {
      if (world.models.length >= 250) { countSkip(className); return; }
      const model = { id: crypto.randomUUID(), name: safeName(item, className), className: 'Model', parentId: ['workspace', 'baseplate', 'serverstorage'].includes(parentId) || world.models.some(node => node.id === parentId) ? parentId : 'workspace' };
      world.models.push(model);
      if (className === 'Folder') report.approximated.add('Folders became Models');
      for (const nested of itemChildren(item)) walk(nested, model.id, parentSize);
      return;
    }
    if (PART_CLASSES.has(className)) {
      const part = addPart(item, parentId);
      if (part) for (const nested of itemChildren(item)) if (!['Decal', 'Texture', 'SpecialMesh', 'BlockMesh', 'CylinderMesh'].includes(nested.getAttribute('class'))) walk(nested, part.id, parentSize);
      return;
    }
    if (UI_CLASSES.has(className)) {
      const uiParent = className === 'ScreenGui' ? 'startergui' : parentId;
      const gui = addUi(item, uiParent, parentSize);
      if (gui) for (const nested of itemChildren(item)) if (nested.getAttribute('class') !== 'UIStroke') walk(nested, gui.id, gui.className === 'ScreenGui' ? [width, height] : [gui.width, gui.height]);
      return;
    }
    if (className === 'Script' || className === 'LocalScript' || className === 'ModuleScript') {
      addScript(item, parentId);
      if (className === 'ModuleScript') report.approximated.add('ModuleScripts were kept as disabled scripts; require() modules may need manual adaptation');
      return;
    }
    if (className === 'Sky') {
      for (const property of ['SkyboxBk', 'SkyboxDn', 'SkyboxFt', 'SkyboxLf', 'SkyboxRt', 'SkyboxUp']) {
        const asset = propText(item, property);
        if (asset) report.skyAssets.push(asset);
      }
      if (report.skyAssets.length) {
        if (world.skyColor === '#ffffff') world.skyColor = '#b7cee9';
        report.approximated.add('Custom skybox became a sky tint');
      }
      return;
    }
    if (className === 'Atmosphere') {
      world.skyColor = color(prop(item, 'Color'), world.skyColor);
      report.approximated.add('Atmosphere became a sky tint');
      return;
    }
    if (className === 'Lighting') {
      const ambient = color(prop(item, 'OutdoorAmbient') || prop(item, 'Ambient'), '#ffffff');
      if (ambient !== '#ffffff') world.skyColor = ambient;
      for (const nested of itemChildren(item)) walk(nested, parentId, parentSize);
      return;
    }
    if (className === 'Tool') {
      if (world.instances.length >= 500) return countSkip('Tool');
      const toolParent = canParentInstance('Tool', parentId, world.instances, [...world.parts, ...world.models]) ? parentId : 'starterpack';
      const tool = createInstance('Tool', toolParent);
      tool.name = safeName(item, 'Tool');
      const image = imageReference(item);
      if (/^lrpblxassetid:\/\/[0-9a-f-]{36}$/i.test(image)) tool.image = image;
      else if (image) { report.imageNames.push(tool.name); report.approximated.add('Roblox tool image IDs need Woahsim image assets'); }
      world.instances.push(tool);
      report.toolNames.push(tool.name);
      for (const nested of itemChildren(item)) walk(nested, tool.id, parentSize);
      return;
    }
    if (className === 'Sound') {
      if (world.instances.length >= 500) return countSkip('Sound');
      const parent = canParentInstance('Sound', parentId, world.instances, [...world.parts, ...world.models]) ? parentId : 'workspace';
      const sound = createInstance('Sound', parent);
      sound.name = safeName(item, 'Sound');
      const sourceId = propText(item, 'SoundId');
      if (/^lrpblxassetid:\/\/[0-9a-f-]{36}$/i.test(sourceId)) sound.soundId = sourceId;
      else if (sourceId) report.approximated.add('Roblox sound IDs need a Woahsim audio upload');
      sound.volume = clamp(propText(item, 'Volume'), 0, 1, sound.volume);
      sound.maxDistance = clamp(propText(item, 'RollOffMaxDistance'), 5, 1000, sound.maxDistance);
      sound.looped = propBool(item, 'Looped');
      sound.playing = propBool(item, 'Playing', propBool(item, 'PlayOnStart', true));
      world.instances.push(sound);
      return;
    }
    if (className === 'Terrain') { countSkip('Terrain'); return; }
    if (className === 'SurfaceGui' || className === 'BillboardGui') {
      if (world.instances.length >= 500) return countSkip(className);
      const screen = createInstance('ScreenGui', 'startergui');
      screen.name = safeName(item, className);
      world.instances.push(screen);
      report.approximated.add(`${className} became a screen overlay`);
      for (const nested of itemChildren(item)) walk(nested, screen.id, [width, height]);
      return;
    }
    if (className === 'Decal' || className === 'Texture') return;
    if (className === 'UICorner' || className === 'UIAspectRatioConstraint' || className === 'UIListLayout' || className === 'UIPadding' || className === 'UIScale') { report.approximated.add(`${className} layout was simplified`); return; }
    if (className === 'Workspace' || className === 'StarterGui' || className === 'ServerScriptService' || className === 'ServerStorage' || className === 'ReplicatedStorage' || className === 'StarterPlayerScripts' || className === 'StarterCharacterScripts' || className === 'StarterPlayer' || className === 'StarterPack') {
      const serviceParent = { Workspace: 'workspace', StarterGui: 'startergui', ServerScriptService: 'serverscriptservice', ServerStorage: 'serverstorage', ReplicatedStorage: 'serverstorage', StarterPlayerScripts: 'starterplayerscripts', StarterCharacterScripts: 'startercharacterscripts', StarterPlayer: 'starterplayer', StarterPack: 'starterpack' }[className];
      if (className === 'ReplicatedStorage') report.approximated.add('ReplicatedStorage became ServerStorage');
      for (const nested of itemChildren(item)) walk(nested, serviceParent, parentSize);
      return;
    }
    if (className === 'Camera' || className === 'Players' || className === 'ReplicatedFirst') return;
    if (itemChildren(item).length) for (const nested of itemChildren(item)) walk(nested, parentId, parentSize);
    else countSkip(className || 'Unknown');
  }

  for (const item of itemChildren(document.documentElement)) walk(item, 'workspace');
  if (report.imageNames.length) report.approximated.add(`${report.imageNames.length} image reference${report.imageNames.length === 1 ? '' : 's'} need replacement art`);
  return { world, report };
}
