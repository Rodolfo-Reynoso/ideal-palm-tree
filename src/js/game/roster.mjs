import { abilities } from './letters.mjs';

export const alphabet = Object.keys(abilities);

export function isNickname(name) {
  return typeof name === 'string' && !!name.trim() && /^[\p{L}\p{N} ._'’-]{1,16}$/u.test(name);
}

export function initials(name) {
  const words = name.normalize('NFC').trim().toUpperCase().split(/[\s-]+/);
  const letters = words.map(word => {
    const first = Array.from(word).find(character => /\p{L}/u.test(character));
    if (first === 'Ñ') return first;
    return first?.normalize('NFD')[0];
  }).filter(letter => alphabet.includes(letter));
  return [...new Set([letters[0], letters.at(-1)].filter(Boolean))];
}
