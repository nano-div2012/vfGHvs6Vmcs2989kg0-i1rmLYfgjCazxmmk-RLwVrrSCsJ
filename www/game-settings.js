const STORAGE_KEY = 'woahsim-game-settings-v1';
const DEFAULTS = { graphicsMode: 'automatic', graphicsQuality: 5, sensitivity: 4, volume: 8, shiftLockEnabled: false };
const level = (value, fallback, min = 1) => Number.isInteger(value) && value >= min && value <= 10 ? value : fallback;

export function gameVolumeGain(volume) {
  const normalized = Math.max(0, Math.min(10, Number(volume) || 0)) / 10;
  return Math.sqrt(normalized);
}

export function loadGameSettings() {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { /* Use defaults. */ }
  return {
    graphicsMode: stored.graphicsMode === 'manual' ? 'manual' : 'automatic',
    graphicsQuality: level(stored.graphicsQuality, DEFAULTS.graphicsQuality),
    sensitivity: level(stored.sensitivity, DEFAULTS.sensitivity),
    volume: level(stored.volume, DEFAULTS.volume, 0),
    shiftLockEnabled: stored.shiftLockEnabled === true
  };
}

export function saveGameSettings(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* Settings still work for this session. */ }
}
