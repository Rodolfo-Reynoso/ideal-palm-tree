import { chapters } from './story.mjs';

const key = 'john-pong:campaign:1';

export function loadProgress(storage) {
  const defaults = { cleared: 0, difficulty: 'normal', sound: true, music: true, typeface: 'sans' };
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (Number.isInteger(saved?.cleared)) defaults.cleared = Math.max(0, Math.min(chapters.length, saved.cleared));
    if (['easy', 'normal', 'hard'].includes(saved?.difficulty)) defaults.difficulty = saved.difficulty;
    if (typeof saved?.sound === 'boolean') defaults.sound = saved.sound;
    if (typeof saved?.music === 'boolean') defaults.music = saved.music;
    if (['sans', 'serif', 'mono'].includes(saved?.typeface)) defaults.typeface = saved.typeface;
    if (saved?.pendingWin === defaults.cleared - 1 && defaults.cleared > 0) defaults.pendingWin = saved.pendingWin;
  } catch {
    // Storage is optional in private browsing and embedded contexts.
  }
  return defaults;
}

export function saveProgress(storage, progress) {
  try {
    storage.setItem(key, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
