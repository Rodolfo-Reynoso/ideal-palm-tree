import { abilities } from './game/letters.mjs';
import { sharedSpinSeconds } from './game/powers.mjs';
import { get, setText } from './interface.mjs';
import { inviteLink } from './player.mjs';

const sharedSpin = {
  name: 'Spin',
  description: 'Rotate both letters for up to ' + sharedSpinSeconds + ' seconds, once per rally.',
};

export function clearCourtLabels() {
  get('game').classList.remove('networked', 'has-power');
  for (const id of ['invitation', 'entrance', 'power-readout', 'power-touch', 'link-text']) get(id).hidden = true;
  setText('room-code', '');
  setText('copy-link', 'Copy link');
  get('link-text').value = '';
}

export async function copyInvitation() {
  const code = get('room-code').textContent;
  if (!code) return;
  const link = inviteLink(location.origin, code);
  try {
    await navigator.clipboard.writeText(link);
    if (code !== get('room-code').textContent) return;
    setText('copy-link', 'Copied!');
    setTimeout(() => setText('copy-link', 'Copy link'), 1700);
  } catch {
    if (code !== get('room-code').textContent) return;
    const field = get('link-text');
    field.value = link;
    field.hidden = false;
    field.select();
  }
}

function announceChallenger(players, sound) {
  for (const side of ['left', 'right']) {
    const player = players[side];
    setText('ace-' + side, player.letter);
    setText('alias-' + side, player.name);
    setText('move-' + side, abilities[player.letter].name);
  }
  get('entrance').hidden = false;
  sound.challenger();
}

export function presentCourt(update, sound) {
  const { side, status, players, code, waiting, introRemaining, ranked, resultNote } = update;
  const player = players[side];
  const seat = side === 'left' ? 'Left' : 'Right';
  const intro = introRemaining > 0;
  if (intro && get('entrance').hidden) announceChallenger(players, sound);
  get('entrance').hidden = !intro;
  get('game').classList.add('networked');
  get('invitation').hidden = !code;
  setText('room-code', code);
  setText('chapter-number', seat + ' · ' + (code ? 'Private' : ranked ? 'Ranked' : 'Quick Play'));
  setText('chapter-title', waiting ? 'On deck' : 'You are ' + player.letter);
  setText('subtitle', status);
  setText('status', [seat, status, resultNote].filter(Boolean).join(' · '));
  setText('objective', waiting ? 'You’ll take the bot’s place after this point.' : 'First to two. Break the gold block to grow.');
  setText('bindings', '↑ ↓  Move    Shift  Dash');
  get('touch').hidden = waiting || intro || update.match.phase !== 'playing';
}

export function updatePower(state, side, waiting) {
  const paddle = state[side];
  const isSpin = state.power === 'mix';
  const power = isSpin ? sharedSpin : abilities[paddle?.letter];
  const enabled = !!power && !waiting;
  const wasEnabled = !get('power-readout').hidden;
  if (enabled !== wasEnabled) {
    get('game').classList.toggle('has-power', enabled);
    get('power-readout').hidden = !enabled;
    get('power-touch').hidden = !enabled;
  }
  if (!enabled) return;

  const available = isSpin ? state.spinReady : paddle.abilityReady;
  const remaining = isSpin ? paddle.spinRemaining : paddle.abilityRemaining;
  const ready = available && state.phase === 'playing' && !state.serveRemaining;
  const status = powerStatus(state, ready, paddle.abilityArmed, remaining);
  setText('touch-move', power.name);
  setText('ability-name', power.name);
  setText('power-key', status);
  const touchLabel = isSpin ? 'Spin' : 'Power';
  setText('power-touch', ready ? touchLabel : status);
  setText('ability-hint', power.description);
  const activate = get('activate');
  const touch = get('power-touch');
  const disabled = !ready;
  if (activate.disabled !== disabled) activate.disabled = disabled;
  if (touch.disabled !== disabled) touch.disabled = disabled;
  if (activate.title !== power.description) activate.title = power.description;
  const label = power.name + (ready ? ' power' : ' ' + status);
  if (touch.getAttribute('aria-label') !== label) touch.setAttribute('aria-label', label);
}

function powerStatus(state, ready, armed, remaining) {
  if (ready) return 'E';
  if (state.phase === 'paused') return 'Paused';
  if (state.phase === 'ended') return 'End';
  if (state.serveRemaining || state.phase !== 'playing') return 'Serve';
  if (armed) return 'Armed';
  if (remaining) return Math.ceil(remaining) + 's';
  return 'Used';
}
