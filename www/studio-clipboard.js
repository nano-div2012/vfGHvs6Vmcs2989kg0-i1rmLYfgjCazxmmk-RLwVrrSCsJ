const clone = value => structuredClone(value);
const newId = () => crypto.randomUUID();

export function copyStudioSelection(world, selectedIds) {
  const nodes = [...world.models, ...world.parts, ...world.instances];
  const copyable = new Set([...world.models, ...world.parts].map(item => item.id));
  const roots = [...new Set(selectedIds)].filter(id => copyable.has(id));
  if (!roots.length) return null;

  const included = new Set(roots);
  let added;
  do {
    added = false;
    for (const item of nodes) {
      if (included.has(item.parentId) && !included.has(item.id)) {
        included.add(item.id);
        added = true;
      }
    }
  } while (added);

  return {
    roots,
    models: clone(world.models.filter(item => included.has(item.id))),
    parts: clone(world.parts.filter(item => included.has(item.id))),
    instances: clone(world.instances.filter(item => included.has(item.id)))
  };
}

export function pasteStudioSelection(world, clipboard, pasteNumber) {
  if (!clipboard) return null;
  if (world.parts.length + clipboard.parts.length > 250) throw new Error('Part limit reached (250).');
  if (world.models.length + clipboard.models.length > 250) throw new Error('Model limit reached (250).');
  if (world.instances.length + clipboard.instances.length > 500) throw new Error('Instance limit reached (500).');

  const sourceNodes = [...clipboard.models, ...clipboard.parts, ...clipboard.instances];
  const idMap = new Map(sourceNodes.map(item => [item.id, newId()]));
  const existingParents = new Set(['workspace', 'baseplate', 'serverstorage', 'startergui', 'serverscriptservice', 'starterplayerscripts', 'startercharacterscripts', ...world.models.map(item => item.id), ...world.parts.map(item => item.id), ...world.instances.map(item => item.id)]);
  const parentFor = parentId => idMap.get(parentId) || (existingParents.has(parentId) ? parentId : 'workspace');
  const duplicate = item => ({ ...clone(item), id: idMap.get(item.id), parentId: parentFor(item.parentId) });

  const models = clipboard.models.map(item => {
    const model = duplicate(item);
    if (model.character) {
      model.character.origin[0] = Math.max(-2000, Math.min(2000, model.character.origin[0] + pasteNumber * 4));
      model.character.face.id = newId();
      model.character.clothing = model.character.clothing.map(entry => ({ ...entry, id: newId() }));
    }
    return model;
  });
  const parts = clipboard.parts.map(item => {
    const part = duplicate(item);
    part.position[0] = Math.max(-2000, Math.min(2000, part.position[0] + pasteNumber * 4));
    part.decals = (part.decals || []).map(decal => ({ ...decal, id: newId() }));
    return part;
  });
  const instances = clipboard.instances.map(item => {
    const instance = duplicate(item);
    if (instance.connectors) instance.connectors = instance.connectors.map(rule => ({
      ...rule,
      id: newId(),
      triggerTarget: idMap.get(rule.triggerTarget) || rule.triggerTarget,
      ...(Array.isArray(rule.actions) ? { actions: rule.actions.map(step => ({ ...step, id: newId(), actionTarget: idMap.get(step.actionTarget) || step.actionTarget })) }
        : { actionTarget: idMap.get(rule.actionTarget) || rule.actionTarget })
    }));
    return instance;
  });
  return { models, parts, instances, rootIds: clipboard.roots.map(id => idMap.get(id)) };
}
