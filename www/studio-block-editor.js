import { BLOCK_ACTIONS, BLOCK_TRIGGERS, actionById, blockTargets, triggerById } from './studio-blocks.js';
import { PART_MATERIAL_NAMES } from './part-materials.js';

function groupedSelect(items, value, onChange, ariaLabel) {
  const select = document.createElement('select');
  select.setAttribute('aria-label', ariaLabel);
  let group;
  let lastGroup = '';
  for (const item of items) {
    if (item.group !== lastGroup) {
      group = document.createElement('optgroup');
      group.label = item.group;
      select.append(group);
      lastGroup = item.group;
    }
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.label;
    option.disabled = !!item.disabled;
    group.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

function targetSelect(world, kind, current, onChange, preferred = '', onCreateTarget = null) {
  if (kind === 'variable') {
    const input = document.createElement('input');
    input.className = 'block-target';
    input.setAttribute('aria-label', 'Variable name');
    input.placeholder = 'variable name';
    input.maxLength = 40;
    input.value = current || '';
    input.addEventListener('input', () => onChange(input.value));
    return input;
  }
  const select = document.createElement('select');
  select.className = 'block-target';
  select.setAttribute('aria-label', `${kind} instance`);
  const candidates = blockTargets(world, kind);
  if (!candidates.length) {
    const guiClass = { button: 'TextButton', image: 'ImageButton', text: 'TextLabel', gui: 'Frame' }[kind];
    const option = new Option(guiClass ? `Add a ${guiClass} to choose one` : `Insert a ${kind} first`, '');
    select.append(option);
    select.disabled = true;
    if (guiClass && onCreateTarget) {
      const holder = document.createElement('span');
      holder.className = 'block-target-create';
      const add = miniButton('+', `Add ${guiClass} to StarterGui`, () => onCreateTarget(kind));
      add.classList.add('block-create-target');
      holder.append(select, add);
      return holder;
    }
    return select;
  }
  const empty = new Option(`Choose ${kind}…`, '');
  select.append(empty);
  for (const item of candidates) {
    const option = new Option(`${item.name} · ${item.className}`, item.id);
    select.append(option);
  }
  if (current && !candidates.some(item => item.id === current)) {
    const legacy = candidates.find(item => item.name === current);
    if (legacy) current = legacy.id;
    else select.append(new Option(`Missing: ${current}`, current));
  }
  if (!current) {
    const suggestion = candidates.find(item => item.id === preferred) || (candidates.length === 1 ? candidates[0] : null);
    if (suggestion) { current = suggestion.id; onChange(current); }
  }
  select.value = current || '';
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

function valueInput(kind, value, placeholder, onChange) {
  if (kind === 'parent') {
    const select = document.createElement('select');
    select.className = 'block-value';
    select.setAttribute('aria-label', 'New parent');
    for (const name of ['Workspace', 'ServerStorage', 'StarterGui', 'StarterPack']) select.append(new Option(name, name));
    select.value = value || 'Workspace';
    if (!value) onChange(select.value);
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }
  if (kind === 'material') {
    const select = document.createElement('select');
    select.className = 'block-value';
    select.setAttribute('aria-label', 'Part material');
    select.append(new Option('Choose material…', ''));
    for (const name of PART_MATERIAL_NAMES) select.append(new Option(name, name));
    select.value = value || '';
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }
  const input = document.createElement('input');
  input.className = 'block-value';
  input.setAttribute('aria-label', placeholder || 'Value');
  input.placeholder = placeholder || 'Value';
  input.value = value || '';
  input.maxLength = 500;
  if (kind === 'number') { input.type = 'number'; input.step = 'any'; }
  if (kind === 'color') { input.type = 'text'; input.pattern = '#[0-9a-fA-F]{6}'; }
  input.addEventListener('input', () => onChange(input.value));
  return input;
}

function miniButton(label, title, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'block-mini';
  button.textContent = label;
  button.title = title;
  button.setAttribute('aria-label', title);
  button.addEventListener('click', onClick);
  return button;
}

export function renderBlockEditor(container, script, world, notify, createTarget = null) {
  container.replaceChildren();
  if (!script) return;
  const rerender = () => renderBlockEditor(container, script, world, notify, createTarget);
  const heading = document.createElement('div');
  heading.className = 'blocks-heading';
  heading.textContent = `${script.connectors.length} event ${script.connectors.length === 1 ? 'stack' : 'stacks'} · actions run top to bottom · use {name} to insert a variable`;
  container.append(heading);
  script.connectors.forEach((rule, ruleIndex) => {
    const stack = document.createElement('section');
    stack.className = 'block-stack';
    const hat = document.createElement('div');
    hat.className = 'block-hat';
    const eventLabel = document.createElement('span');
    eventLabel.textContent = 'WHEN';
    hat.append(eventLabel, groupedSelect(BLOCK_TRIGGERS, rule.trigger, value => { rule.trigger = value; rule.triggerTarget = ''; rerender(); }, 'Event'));
    const trigger = triggerById.get(rule.trigger);
    if (trigger?.target) hat.append(targetSelect(world, trigger.target, rule.triggerTarget, value => { rule.triggerTarget = value; }, script.parentId, kind => {
      const id = createTarget?.(kind);
      if (id) { rule.triggerTarget = id; rerender(); }
    }));
    if (trigger?.value) hat.append(valueInput(trigger.value, rule.triggerTarget, trigger.placeholder, value => { rule.triggerTarget = value; }));
    hat.append(miniButton('×', 'Delete event stack', () => { script.connectors.splice(ruleIndex, 1); rerender(); }));
    stack.append(hat);
    rule.actions ||= [];
    rule.actions.forEach((step, actionIndex) => {
      const action = actionById.get(step.action) || BLOCK_ACTIONS[0];
      const row = document.createElement('div');
      row.className = `block-action block-${action.group.toLowerCase()}`;
      row.draggable = true;
      row.title = 'Drag to reorder this action';
      row.addEventListener('dragstart', event => {
        event.dataTransfer.setData('text/plain', `${ruleIndex}:${actionIndex}`);
        event.dataTransfer.effectAllowed = 'move';
        row.classList.add('dragging');
      });
      row.addEventListener('dragend', () => row.classList.remove('dragging'));
      row.addEventListener('dragover', event => {
        const [fromRule] = (event.dataTransfer.types.includes('text/plain') ? event.dataTransfer.getData('text/plain') : '').split(':');
        if (fromRule && Number(fromRule) !== ruleIndex) return;
        event.preventDefault();
        row.classList.add('drop-target');
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-target'));
      row.addEventListener('drop', event => {
        event.preventDefault();
        row.classList.remove('drop-target');
        const [sourceRule, sourceAction] = event.dataTransfer.getData('text/plain').split(':').map(Number);
        if (sourceRule !== ruleIndex || !Number.isInteger(sourceAction) || sourceAction === actionIndex || sourceAction < 0 || sourceAction >= rule.actions.length) return;
        const [moved] = rule.actions.splice(sourceAction, 1);
        rule.actions.splice(actionIndex, 0, moved);
        rerender();
      });
      const line = document.createElement('div');
      line.className = 'block-action-line';
      line.append(groupedSelect(BLOCK_ACTIONS, step.action, value => { step.action = value; step.actionTarget = ''; step.value = ''; rerender(); }, 'Action'));
      if (action.target) line.append(targetSelect(world, action.target, step.actionTarget, value => { step.actionTarget = value; }, script.parentId, kind => {
        const id = createTarget?.(kind);
        if (id) { step.actionTarget = id; rerender(); }
      }));
      if (action.value) line.append(valueInput(action.value, step.value, action.placeholder, value => { step.value = value; }));
      const controls = document.createElement('span');
      controls.className = 'block-controls';
      const up = miniButton('↑', 'Move action up', () => { [rule.actions[actionIndex - 1], rule.actions[actionIndex]] = [rule.actions[actionIndex], rule.actions[actionIndex - 1]]; rerender(); });
      up.disabled = actionIndex === 0;
      const down = miniButton('↓', 'Move action down', () => { [rule.actions[actionIndex + 1], rule.actions[actionIndex]] = [rule.actions[actionIndex], rule.actions[actionIndex + 1]]; rerender(); });
      down.disabled = actionIndex === rule.actions.length - 1;
      controls.append(up, down, miniButton('×', 'Delete action', () => { rule.actions.splice(actionIndex, 1); rerender(); }));
      line.append(controls);
      row.append(line);
      stack.append(row);
    });
    const add = document.createElement('button');
    add.className = 'block-add-action';
    add.type = 'button';
    add.textContent = '+ Add action';
    add.addEventListener('click', () => {
      if (rule.actions.length >= 30) return notify('A stack can have up to 30 actions.');
      rule.actions.push({ id: crypto.randomUUID(), action: 'hint', actionTarget: '', value: 'Hello!' });
      rerender();
      stack.scrollIntoView({ block: 'nearest' });
    });
    stack.append(add);
    container.append(stack);
  });
}
