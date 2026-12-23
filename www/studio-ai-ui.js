import { canParentInstance, createInstance, DRAWABLE_GUI_CLASSES, GUI_CLASSES, UI_FONTS } from './studio-instances.js';

const COLOR = /^#[0-9a-f]{6}$/i;
const IMAGE = /^lrpblxassetid:\/\/[0-9a-f-]{36}$/i;
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value)));

export const aiUiSchema = {
  type: 'object',
  properties: {
    className: { type: 'string', enum: ['ScreenGui', 'Frame', 'TextButton', 'ImageButton', 'TextLabel'] },
    name: { type: 'string' }, parent: { type: 'string' },
    x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
    backgroundColor: { type: 'string' }, backgroundTransparency: { type: 'number' },
    outlineColor: { type: 'string' }, outlineWidth: { type: 'number' },
    text: { type: 'string' }, textColor: { type: 'string' }, textSize: { type: 'number' },
    font: { type: 'string' }, image: { type: 'string' }, visible: { type: 'boolean' }, enabled: { type: 'boolean' }
  },
  required: ['className', 'name', 'parent'], additionalProperties: false
};

export function buildAiUi(specs, existingInstances, parts = []) {
  if (!Array.isArray(specs) || specs.length > 80 || existingInstances.length + specs.length > 500) throw new Error('AI UI exceeds the instance limit.');
  const names = new Set();
  const created = specs.map((spec, index) => {
    if (!spec || !GUI_CLASSES.has(spec.className) || typeof spec.name !== 'string' || !spec.name.trim()) throw new Error(`AI UI item ${index + 1} is invalid.`);
    const name = spec.name.trim().slice(0, 60);
    if (names.has(name) || existingInstances.some(item => item.name === name)) throw new Error(`UI name ${name} is already in use.`);
    names.add(name);
    const item = createInstance(spec.className, 'startergui');
    item.name = name;
    if (spec.className === 'ScreenGui') item.enabled = spec.enabled !== false;
    if (DRAWABLE_GUI_CLASSES.has(spec.className)) {
      for (const [key, min, max] of [['x', 0, 2000], ['y', 0, 2000], ['width', 1, 2000], ['height', 1, 2000], ['backgroundTransparency', 0, 1], ['outlineWidth', 0, 20], ['textSize', 6, 96]]) {
        if (spec[key] != null && Number.isFinite(Number(spec[key]))) item[key] = clamp(spec[key], min, max);
      }
      for (const key of ['backgroundColor', 'outlineColor', 'textColor']) if (COLOR.test(spec[key])) item[key] = spec[key].toLowerCase();
      if (UI_FONTS.includes(spec.font)) item.font = spec.font;
      if (typeof spec.text === 'string') item.text = spec.text.slice(0, 1000);
      if (typeof spec.image === 'string' && IMAGE.test(spec.image)) item.image = spec.image;
      item.visible = spec.visible !== false;
    }
    return item;
  });
  for (let index = 0; index < created.length; index++) {
    const item = created[index];
    const spec = specs[index];
    const requested = String(spec.parent || (item.className === 'ScreenGui' ? 'StarterGui' : '')).trim();
    const parent = created.find(candidate => candidate.name === requested || candidate.id === requested)
      || existingInstances.find(candidate => candidate.id === requested || candidate.name === requested);
    item.parentId = requested === 'StarterGui' || requested === 'startergui' ? 'startergui' : parent?.id || requested;
    if (!canParentInstance(item.className, item.parentId, [...existingInstances, ...created], parts)) throw new Error(`${item.name} needs a ScreenGui or Frame parent.`);
    const seen = new Set([item.id]);
    let ancestor = created.find(candidate => candidate.id === item.parentId);
    while (ancestor) {
      if (seen.has(ancestor.id)) throw new Error('AI UI contains a parenting cycle.');
      seen.add(ancestor.id);
      ancestor = created.find(candidate => candidate.id === ancestor.parentId);
    }
  }
  return created;
}
