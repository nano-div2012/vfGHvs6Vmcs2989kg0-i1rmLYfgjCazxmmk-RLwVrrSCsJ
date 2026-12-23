// Shared block vocabulary for Studio, place validation, and the playtest sandbox.
export const BLOCK_TRIGGERS = [
  { id: 'start', label: 'when game starts', group: 'Events' },
  { id: 'characterSpawn', label: 'when character spawns', group: 'Events' },
  { id: 'instanceDestroyed', label: 'when instance is destroyed', group: 'Events', target: 'instance' },
  { id: 'buttonClick', label: 'when button clicked', group: 'GUI', target: 'button' },
  { id: 'partTouch', label: 'when player touches part', group: 'Parts', target: 'part' },
  { id: 'partClick', label: 'when part clicked', group: 'Parts', target: 'part' },
  { id: 'toolEquip', label: 'when tool equipped', group: 'Tools', target: 'tool' },
  { id: 'toolActivate', label: 'when tool activated', group: 'Tools', target: 'tool' },
  { id: 'keyPress', label: 'when key pressed', group: 'Input', value: 'key', placeholder: 'E' },
  { id: 'timer', label: 'every seconds', group: 'Time', value: 'number', placeholder: '2' }
];

export const BLOCK_ACTIONS = [
  { id: 'hint', label: 'show hint', group: 'Game', value: 'text', placeholder: 'Hello!' },
  { id: 'message', label: 'show message', group: 'Game', value: 'text', placeholder: 'Welcome!' },
  { id: 'log', label: 'print to Output', group: 'Game', value: 'text', placeholder: 'Hello!' },
  { id: 'wait', label: 'wait seconds', group: 'Control', value: 'number', placeholder: '1' },
  { id: 'ifEqual', label: 'if variable equals → next action', group: 'Control', target: 'variable', value: 'text', placeholder: 'value' },
  { id: 'ifGreater', label: 'if variable greater than → next action', group: 'Control', target: 'variable', value: 'number', placeholder: '10' },
  { id: 'ifDestroyed', label: 'if instance is destroyed → next action', group: 'Control', target: 'instance' },
  { id: 'ifExists', label: 'if instance exists → next action', group: 'Control', target: 'instance' },
  { id: 'ifVisible', label: 'if GUI is visible → next action', group: 'Control', target: 'gui' },
  { id: 'ifAnchored', label: 'if part is anchored → next action', group: 'Control', target: 'part' },
  { id: 'repeatNext', label: 'repeat next action', group: 'Control', value: 'number', placeholder: '5' },
  { id: 'stopStack', label: 'stop this stack', group: 'Control' },
  { id: 'setVariable', label: 'set variable', group: 'Variables', target: 'variable', value: 'text', placeholder: 'value' },
  { id: 'changeVariable', label: 'change variable by', group: 'Variables', target: 'variable', value: 'number', placeholder: '1' },
  { id: 'showVariable', label: 'show variable in hint', group: 'Variables', target: 'variable' },
  { id: 'destroyInstance', label: 'destroy instance', group: 'Instances', target: 'instance' },
  { id: 'reparentInstance', label: 'move instance to', group: 'Instances', target: 'instance', value: 'parent', placeholder: 'Workspace' },
  { id: 'setText', label: 'set text', group: 'GUI', target: 'text', value: 'text', placeholder: 'Hello!' },
  { id: 'appendText', label: 'append text', group: 'GUI', target: 'text', value: 'text', placeholder: 'more text' },
  { id: 'show', label: 'show', group: 'GUI', target: 'gui' },
  { id: 'hide', label: 'hide', group: 'GUI', target: 'gui' },
  { id: 'toggle', label: 'toggle visibility', group: 'GUI', target: 'gui' },
  { id: 'setColor', label: 'set background color', group: 'GUI', target: 'gui', value: 'color', placeholder: '#ff6600' },
  { id: 'setTextColor', label: 'set text color', group: 'GUI', target: 'text', value: 'color', placeholder: '#ffffff' },
  { id: 'setTextSize', label: 'set text size', group: 'GUI', target: 'text', value: 'number', placeholder: '24' },
  { id: 'setUITransparency', label: 'set transparency 0–1', group: 'GUI', target: 'gui', value: 'number', placeholder: '0.5' },
  { id: 'setOutlineColor', label: 'set outline color', group: 'GUI', target: 'gui', value: 'color', placeholder: '#000000' },
  { id: 'setOutlineWidth', label: 'set outline width', group: 'GUI', target: 'gui', value: 'number', placeholder: '2' },
  { id: 'setImage', label: 'set button image', group: 'GUI', target: 'image', value: 'text', placeholder: 'lrpblxassetid://…' },
  { id: 'moveUI', label: 'move to X, Y', group: 'GUI', target: 'gui', value: 'vec2', placeholder: '80, 80' },
  { id: 'resizeUI', label: 'resize to W, H', group: 'GUI', target: 'gui', value: 'vec2', placeholder: '200, 50' },
  { id: 'setPartColor', label: 'set part color', group: 'Parts', target: 'part', value: 'color', placeholder: '#ff6600' },
  { id: 'movePart', label: 'move part to X, Y, Z', group: 'Parts', target: 'part', value: 'vec3', placeholder: '0, 5, 0' },
  { id: 'resizePart', label: 'resize part to X, Y, Z', group: 'Parts', target: 'part', value: 'vec3', placeholder: '4, 1, 4' },
  { id: 'resizePartSmooth', label: 'resize smoothly X, Y, Z, seconds', group: 'Parts', target: 'part', value: 'vec4', placeholder: '4, 1, 4, 1' },
  { id: 'rotatePart', label: 'rotate part to X, Y, Z', group: 'Parts', target: 'part', value: 'vec3', placeholder: '0, 90, 0' },
  { id: 'anchorPart', label: 'anchor part', group: 'Parts', target: 'part' },
  { id: 'unanchorPart', label: 'unanchor part', group: 'Parts', target: 'part' },
  { id: 'setMaterial', label: 'set material', group: 'Parts', target: 'part', value: 'material', placeholder: 'Neon' },
  { id: 'setPartTransparency', label: 'set transparency 0–1', group: 'Parts', target: 'part', value: 'number', placeholder: '0.5' },
  { id: 'setPartTransparencySmooth', label: 'fade transparency to value, seconds', group: 'Parts', target: 'part', value: 'vec2', placeholder: '1, 1' },
  { id: 'playSound', label: 'play sound', group: 'Sound', target: 'sound' },
  { id: 'stopSound', label: 'stop sound', group: 'Sound', target: 'sound' },
  { id: 'setSoundVolume', label: 'set volume 0–1', group: 'Sound', target: 'sound', value: 'number', placeholder: '0.5' },
  { id: 'equipTool', label: 'equip tool', group: 'Tools', target: 'tool' },
  { id: 'unequipTool', label: 'unequip tool', group: 'Tools' },
  { id: 'teleportPlayer', label: 'teleport player to X, Y, Z', group: 'Player', value: 'vec3', placeholder: '0, 5, 0' },
  { id: 'damagePlayer', label: 'damage player', group: 'Player', value: 'number', placeholder: '10' },
  { id: 'healPlayer', label: 'heal player', group: 'Player', value: 'number', placeholder: '10' },
  { id: 'jumpPlayer', label: 'make player jump', group: 'Player' }
];

export const triggerById = new Map(BLOCK_TRIGGERS.map(item => [item.id, item]));
export const actionById = new Map(BLOCK_ACTIONS.map(item => [item.id, item]));
export function blockTargets(world, kind) {
  const instances = world.instances || [];
  if (kind === 'instance') return [
    ...(world.parts || []).filter(part => !part.characterBone).map(item => ({ id: item.id, name: item.name, className: item.className })),
    ...(world.models || []).map(item => ({ id: item.id, name: item.name, className: item.className || 'Model' })),
    ...instances.filter(item => !['Script', 'LocalScript'].includes(item.className))
  ];
  if (kind === 'part') return (world.parts || []).filter(part => !part.characterBone).map(item => ({ id: item.id, name: item.name, className: item.className }));
  const classNames = {
    button: ['TextButton', 'ImageButton'],
    image: ['ImageButton'],
    gui: ['ScreenGui', 'Frame', 'TextButton', 'ImageButton', 'TextLabel'],
    text: ['TextButton', 'TextLabel'],
    tool: ['Tool'], sound: ['Sound']
  }[kind] || [];
  return instances.filter(item => classNames.includes(item.className));
}
