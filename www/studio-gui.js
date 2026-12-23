import { DRAWABLE_GUI_CLASSES } from './studio-instances.js';

const ASSET = /^lrpblxassetid:\/\/([0-9a-f-]{36})$/i;
function imageUrl(value) {
  const id = ASSET.exec(value || '')?.[1];
  return id ? `/api/decal-assets/${id}` : '';
}
function rgba(color, transparency) {
  const rgb = color.slice(1).match(/.{2}/g).map(value => parseInt(value, 16));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${1 - transparency})`;
}
function styleElement(element, item) {
  element.style.left = `${item.x}px`;
  element.style.top = `${item.y}px`;
  element.style.width = `${item.width}px`;
  element.style.height = `${item.height}px`;
  element.style.background = rgba(item.backgroundColor, item.backgroundTransparency);
  element.style.border = `${item.outlineWidth}px solid ${item.outlineColor}`;
  element.style.color = item.textColor;
  element.style.fontSize = `${item.textSize}px`;
  element.style.fontFamily = `"${item.font}", sans-serif`;
  element.hidden = item.visible === false;
}

export function renderGameGui(world, layer, { onSelect = null, onButton = null } = {}) {
  layer.replaceChildren();
  const elements = new Map();
  const instances = world.instances || [];
  function drawChildren(parentId, target) {
    for (const item of instances.filter(node => node.parentId === parentId && DRAWABLE_GUI_CLASSES.has(node.className))) {
      const element = document.createElement(item.className.endsWith('Button') ? 'button' : 'div');
      if (element.tagName === 'BUTTON') element.type = 'button';
      element.className = `lb-gui-object lb-${item.className.toLowerCase()}`;
      element.dataset.instanceId = item.id;
      styleElement(element, item);
      if (item.className === 'ImageButton' && imageUrl(item.image)) {
        const img = document.createElement('img');
        img.className = 'lb-gui-image';
        img.src = imageUrl(item.image);
        img.alt = '';
        element.append(img);
      }
      if (item.className === 'TextLabel' || item.className === 'TextButton') {
        const text = document.createElement('span');
        text.className = 'lb-gui-text';
        text.textContent = item.text;
        element.append(text);
      }
      if (onSelect) element.addEventListener('pointerdown', event => { event.stopPropagation(); onSelect(item, event, element); });
      if (onButton && item.className.endsWith('Button')) element.addEventListener('click', () => onButton(item));
      elements.set(item.id, element);
      target.append(element);
      if (item.className === 'Frame') drawChildren(item.id, element);
    }
  }
  for (const screen of instances.filter(item => item.className === 'ScreenGui' && item.parentId === 'startergui')) {
    const group = document.createElement('div');
    group.className = 'lb-screen-gui';
    group.hidden = screen.enabled === false;
    group.dataset.instanceId = screen.id;
    elements.set(screen.id, group);
    layer.append(group);
    drawChildren(screen.id, group);
  }
  const hint = instances.find(item => item.className === 'Hint' && item.parentId === 'workspace');
  if (hint) {
    const element = document.createElement('div');
    element.className = 'lb-hint';
    element.textContent = hint.text;
    element.dataset.instanceId = hint.id;
    if (onSelect) element.addEventListener('pointerdown', event => { event.stopPropagation(); onSelect(hint, event, element); });
    elements.set(hint.id, element);
    layer.append(element);
  }
  const message = instances.find(item => item.className === 'Message' && item.parentId === 'workspace');
  if (message) {
    const element = document.createElement('div');
    element.className = 'lb-message';
    element.textContent = message.text;
    element.dataset.instanceId = message.id;
    if (onSelect) element.addEventListener('pointerdown', event => { event.stopPropagation(); onSelect(message, event, element); });
    elements.set(message.id, element);
    layer.append(element);
  }
  return elements;
}
