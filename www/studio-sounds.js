import * as THREE from 'three';
import { isInServerStorage, validAssetId } from './studio-world.js';

export function startStudioSounds(world, camera, listener, loader, studioParts) {
  const sounds = new Map();
  if (!world) return { play() {}, stop() {}, setVolume() {}, destroy() {} };
  const partMeshes = new Map(studioParts.map(({ part, mesh }) => [part.id, mesh]));
  const modelParents = new Map((world.models || []).map(model => [model.id, model.parentId]));
  const findHost = item => {
    let id = item.parentId;
    while (id) {
      if (partMeshes.has(id)) return partMeshes.get(id);
      if (modelParents.has(id)) {
        const child = (world.parts || []).find(part => {
          let parent = part.parentId;
          while (modelParents.has(parent)) {
            if (parent === id) return true;
            parent = modelParents.get(parent);
          }
          return parent === id;
        });
        if (child && partMeshes.has(child.id)) return partMeshes.get(child.id);
      }
      id = modelParents.get(id);
    }
    return null;
  };
  const start = entry => {
    if (window.gameUpdateRequired || !entry.ready || !entry.wantsPlay || listener.context.state !== 'running') return;
    try {
      if (entry.audio.isPlaying) return;
      entry.audio.play();
      if (!entry.item.looped) entry.wantsPlay = false;
    } catch (error) { console.warn('Could not play game sound', error); }
  };
  const remove = entry => {
    entry.wantsPlay = false;
    if (entry.audio.isPlaying) entry.audio.stop();
    entry.audio.parent?.remove(entry.audio);
    sounds.delete(entry.item.id);
  };
  const sync = (activeWorld = world) => {
    partMeshes.clear();
    for (const { part, mesh } of studioParts) partMeshes.set(part.id, mesh);
    modelParents.clear();
    for (const model of world.models || []) modelParents.set(model.id, model.parentId);
    const active = new Set();
    for (const item of activeWorld.instances || []) {
      if (item.className !== 'Sound' || !validAssetId(item.soundId) || isInServerStorage(item, activeWorld)) continue;
      active.add(item.id);
      const host = findHost(item);
      const previous = sounds.get(item.id);
      if (previous?.host === host) continue;
      const oldBuffer = previous?.audio.buffer;
      const wantsPlay = previous?.wantsPlay ?? item.playing !== false;
      if (previous) remove(previous);
      const audio = host ? new THREE.PositionalAudio(listener) : new THREE.Audio(listener);
      audio.setVolume(item.volume);
      audio.setLoop(!!item.looped);
      if (host) {
        audio.setRefDistance(10);
        audio.setMaxDistance(item.maxDistance);
        audio.setRolloffFactor(1);
        host.add(audio);
      } else camera.add(audio);
      const entry = { item, audio, host, ready: !!oldBuffer, wantsPlay };
      sounds.set(item.id, entry);
      if (oldBuffer) { audio.setBuffer(oldBuffer); start(entry); }
      else loader.load(`/api/sound-assets/${item.soundId.slice('lrpblxassetid://'.length)}`,
        buffer => { if (sounds.get(item.id) !== entry) return; audio.setBuffer(buffer); entry.ready = true; start(entry); },
        undefined, error => console.warn(`Could not load sound ${item.name}`, error));
    }
    for (const entry of [...sounds.values()]) if (!active.has(entry.item.id)) remove(entry);
  };
  sync();
  const find = target => [...sounds.values()].find(entry => entry.item.id === target || entry.item.name === target);
  const flush = () => { for (const entry of sounds.values()) start(entry); };
  const resume = () => {
    if (window.gameUpdateRequired) return;
    listener.context.resume().then(flush).catch(() => {});
  };
  window.addEventListener('pointerdown', resume);
  window.addEventListener('keydown', resume);
  return {
    sync,
    play(target) { const entry = find(String(target)); if (!entry || window.gameUpdateRequired) return; if (entry.audio.isPlaying) entry.audio.stop(); entry.wantsPlay = true; listener.context.resume().then(() => start(entry)).catch(() => {}); },
    stop(target) { const entry = find(String(target)); if (!entry) return; entry.wantsPlay = false; if (entry.audio.isPlaying) entry.audio.stop(); },
    setVolume(target, volume) { const entry = find(String(target)); if (entry && Number.isFinite(Number(volume))) entry.audio.setVolume(Math.max(0, Math.min(1, Number(volume)))); },
    destroy(target) {
      const entry = find(String(target));
      if (!entry) return;
      remove(entry);
    }
  };
}
