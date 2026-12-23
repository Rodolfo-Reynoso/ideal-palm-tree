import { alphabet } from './game/roster.mjs';

const key = 'john-pong:player:1';

export function readPlayer(storage) {
  try {
    const player = JSON.parse(storage.getItem(key));
    if (typeof player?.name === 'string' && (!player.letter || alphabet.includes(player.letter))) return player;
  } catch { /* A guest can always play without local storage. */ }
  return { name: '', letter: '' };
}

export function rememberPlayer(storage, { name, letter }) {
  try {
    storage.setItem(key, JSON.stringify({ name, letter }));
  } catch { /* Session-only input. */ }
}

export function normalizeCode(code) {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

export function inviteCode(hash) {
  return normalizeCode(new URLSearchParams(hash.slice(1)).get('room') || '');
}

export function inviteLink(origin, code) {
  const url = new URL('/', origin);
  url.hash = 'room=' + code;
  return url.href;
}
