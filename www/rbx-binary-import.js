import { decode } from './vendor/rbxBinaryParser.js';
import { parseRbxlx } from './rbxlx-import.js';

const xml = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const scalar = (name, value) => `<string name="${xml(name)}">${xml(value)}</string>`;
const vector = (tag, name, value, keys) => `<${tag} name="${xml(name)}">${keys.map(key => `<${key}>${number(value?.[key])}</${key}>`).join('')}</${tag}>`;
const SUPPORTED_BINARY_PROPERTIES = new Set(['Name', 'Anchored', 'CFrame', 'CoordinateFrame', 'Position', 'Orientation', 'Size', 'Color3', 'Color', 'Color3uint8', 'BrickColor', 'Material', 'Shape', 'MeshId', 'TextureID', 'TextureId', 'MeshType', 'Scale', 'Offset', 'Image', 'Texture', 'Face', 'Enabled', 'BackgroundColor3', 'BackgroundTransparency', 'BorderColor3', 'BorderSizePixel', 'AnchorPoint', 'Text', 'TextColor3', 'TextSize', 'TextScaled', 'Font', 'FontFace', 'Visible', 'Source', 'SoundId', 'Volume', 'RollOffMaxDistance', 'Looped', 'Playing', 'PlayOnStart', 'Thickness']);

function property(name, value) {
  if (value == null) return '';
  if (name === 'CFrame' || name === 'CoordinateFrame') {
    const parts = value.Components || [];
    const p = value.Position || {};
    const rotations = ['R00', 'R01', 'R02', 'R10', 'R11', 'R12', 'R20', 'R21', 'R22'];
    const coordinates = ['X', 'Y', 'Z'].map(key => `<${key}>${number(p[key])}</${key}>`).join('');
    const matrix = rotations.map((key, index) => `<${key}>${number(parts[index + 3] ?? (index % 4 === 0 ? 1 : 0))}</${key}>`).join('');
    return `<CoordinateFrame name="${name}">${coordinates}${matrix}</CoordinateFrame>`;
  }
  if (['Size', 'Position'].includes(name) && value?.X && value?.Y && typeof value.X === 'object' && typeof value.Y === 'object') {
    const axis = key => `<${key}S>${number(value[key]?.Scale)}</${key}S><${key}O>${number(value[key]?.Offset)}</${key}O>`;
    return `<UDim2 name="${name}">${axis('X')}${axis('Y')}</UDim2>`;
  }
  if (['Size', 'Position', 'Orientation', 'Scale', 'Offset'].includes(name) && typeof value === 'object') {
    return vector('Vector3', name, value, ['X', 'Y', 'Z']);
  }
  if (['Color3', 'Color3uint8', 'Color', 'BackgroundColor3', 'BorderColor3', 'TextColor3', 'Ambient', 'OutdoorAmbient'].includes(name) && typeof value === 'object') {
    const tag = name === 'Color3uint8' ? 'Color3uint8' : 'Color3';
    return vector(tag, name === 'Color3' ? 'Color' : name, value, ['R', 'G', 'B']);
  }
  if (name === 'AnchorPoint' && typeof value === 'object') return vector('Vector2', name, value, ['X', 'Y']);
  if (typeof value === 'boolean') return `<bool name="${name}">${value}</bool>`;
  if (typeof value === 'number') return `<double name="${name}">${number(value)}</double>`;
  if (typeof value === 'string') return scalar(name, value);
  if (name === 'FontFace' && typeof value === 'object') return scalar(name, value.Family || value.family || 'Arial');
  return '';
}

function binaryItem(instance, state) {
  if (++state.count > 100000) throw new Error('This Roblox file contains too many instances to import.');
  const className = typeof instance?.ClassName === 'string' ? instance.ClassName : '';
  if (!className) return '';
  const properties = Object.entries(instance).filter(([key]) => SUPPORTED_BINARY_PROPERTIES.has(key)).map(([key, value]) => property(key, value)).join('');
  const children = (instance.Children || []).map(child => binaryItem(child, state)).join('');
  const opening = `<Item class="${xml(className)}"><Properties>${properties}</Properties>`;
  const closing = '</Item>';
  state.outputSize += opening.length + closing.length;
  if (state.outputSize > 15000000) throw new Error('The decoded Roblox file expands beyond the 15 MB import limit.');
  return `${opening}${children}${closing}`;
}

export function parseBinaryRobloxFile(buffer, fileName, viewport) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 32 || buffer.byteLength > 30000000) throw new Error('Choose a Roblox binary file under 30 MB.');
  const roots = decode(buffer);
  if (!Array.isArray(roots) || roots.length === 0) throw new Error('This Roblox binary file contains no importable instances.');
  const state = { count: 0, outputSize: 0 };
  const body = roots.map(root => binaryItem(root, state)).join('');
  if (!body) throw new Error('This Roblox binary file contains no readable instances.');
  return parseRbxlx(`<roblox version="4">${body}</roblox>`, fileName, viewport);
}
