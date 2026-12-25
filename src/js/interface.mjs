import archivoLicense from '@fontsource/archivo-black/LICENSE';
import barlowLicense from '@fontsource/barlow-condensed/LICENSE';
import spaceLicense from '@fontsource/space-grotesk/LICENSE';
import serifLicense from '@fontsource/fraunces/LICENSE';
import monoLicense from '@fontsource/jetbrains-mono/LICENSE';
import { abilities } from './game/letters.mjs';
import { chapters, freePlayRules } from './game/story.mjs';

export const get = id => document.getElementById(id);
const pad = value => String(value).padStart(2, '0');

export function setText(id, value) {
  const target = get(id);
  if (target.textContent !== value) target.textContent = value;
}

export function updateMenu({ cleared, difficulty, sound, music, typeface, pendingWin }) {
  get('difficulty').value = difficulty;
  document.documentElement.dataset.typeface = typeface;
  for (const button of document.querySelectorAll('[data-face]')) {
    button.setAttribute('aria-pressed', String(button.dataset.face === typeface));
  }
  const complete = cleared === chapters.length && pendingWin === undefined;
  const chapter = pendingWin ?? cleared % chapters.length;
  const action = complete ? 'Replay story' : cleared ? 'Continue story' : 'Begin story';
  get('story').querySelector('span').textContent = action;
  setText('tally', pad(cleared) + ' / 06');
  setText('record', complete ? 'All six chapters complete' : 'Chapter ' + pad(chapter + 1) + '   /   ' + chapters[chapter].subtitle);
  setText('excerpt', '“' + (complete ? 'Same time tomorrow?' : chapters[chapter].excerpt) + '”');
  get('music').setAttribute('aria-pressed', String(music));
  get('music').title = music ? 'Mute story music' : 'Enable story music';
  get('audio').setAttribute('aria-pressed', String(sound));
  get('audio').setAttribute('aria-label', sound ? 'Mute sound' : 'Turn on sound');
  get('audio').querySelector('use').setAttribute('href', sound ? '#sound' : '#muted');
  return chapter;
}

export function openModal(tag, title) {
  get('modal').removeAttribute('data-view');
  setText('modal-tag', tag);
  setText('modal-title', title);
  get('modal-content').replaceChildren();
  if (!get('modal').open) get('modal').showModal();
  get('modal').scrollTop = 0;
  return get('modal-content');
}

export function showHelp() {
  const content = openModal('Field guide', 'How to play');
  const sections = [
    ['Story', 'Help J find a name across six chapters. Choose Sans, Serif or Mono on the cover to change the type and the playable strokes. The music note toggles the score. The speaker mutes all sound.'],
    ['Pong', 'Move with W / S or ↑ / ↓. Aim a return with the edge of the paddle. Double-tap a direction or hold it and press Shift to dash. You move at half speed for a second afterward.'],
    ['Letter paddles', 'Only the strokes hit the ball in Story and Letter practice. On the left, J’s hook curls it up, the middle drives it straight and the cap chops down. N crosses lanes. Y’s fork hits high and its stem hits low. Switch sides in Letter practice to try the other edge of the same letter.'],
    ['Special moves', 'Break the gold block for a 15-second growth boost. In Dingers and All powers, press Space just before contact. Aim straight to avoid a foul. Only solid balls score.'],
    ['Optional spin', 'In Chapter 6 and All powers, press E or tap Spin after the serve to rotate both letters once per rally. The letters straighten when the timer runs out or the point ends.'],
    ['Letter powers', 'Pick an initial in Play online or Free play → Letter practice. Press E or tap Power once per rally after the serve. The gold block is a separate boost.'],
    ['Online play', 'Join a public court or create a private one. Share the code or copy the link while you’re on court. Both players need to move in a match for the result to count.'],
    ['JoB & OH⁻', 'Move with A / D or ← / →. A centered catch aims at a target. Hit with the edges to steer.'],
    ['Touch and mouse', 'Hold a direction button or drag on the court. Dash while moving, or stand still to dash toward the ball. Tap Swing just before a return.'],
    ['Game controls', 'Enter continues dialogue. P or Esc pauses solo play. Wins unlock chapters on this device. Online matches keep running while you’re away.'],
  ];
  for (const [heading, text] of sections) {
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = heading;
    p.append(strong, text);
    content.append(p);
  }
  const credits = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = 'Font licenses';
  const licenses = document.createElement('small');
  licenses.textContent = [archivoLicense, barlowLicense, spaceLicense, serifLicense, monoLicense].join('\n\n');
  credits.append(title, licenses);
  content.append(credits);
}

function addOption(content, name, detail, select, locked = false) {
  const button = document.createElement('button');
  button.className = 'option';
  button.disabled = locked;
  const detailText = document.createElement('small');
  detailText.textContent = detail;
  button.append(name, detailText);
  button.addEventListener('click', () => {
    get('modal').close();
    select();
  });
  content.append(button);
}

export function showChapters(cleared, choose) {
  const content = openModal('Story mode', 'Chapters');
  chapters.forEach((chapter, index) => {
    const locked = index > cleared;
    const name = pad(index + 1) + '   ' + (locked ? '???' : chapter.title);
    const detail = locked ? 'Locked' : index < cleared ? '✓ Replay' : chapter.subtitle;
    addOption(content, name, detail, () => choose(index), locked);
  });
  content.querySelectorAll('button')[Math.min(cleared, chapters.length - 1)].focus();
}

export function showRules(choose, practice) {
  const content = openModal('Free play', 'Pick a rule');
  addOption(content, 'Letter practice', '27 powers', practice);
  for (const [power, [name]] of Object.entries(freePlayRules)) {
    addOption(content, name, power === 'mix' ? 'First to 3' : 'First to 2', () => choose(power));
  }
}

export function showPanel({ tag, title, copy, label, action, extra, alternate, speaker }) {
  get('panel').hidden = false;
  get('stage').hidden = !speaker;
  get('panel').classList.toggle('dialogue', !!speaker);
  get('panel').dataset.side = speaker === 'J' || speaker === 'JohN' ? 'left' : 'right';
  setText('kicker', tag);
  setText('scene-title', title);
  setText('scene-copy', copy);
  setText('primary', label);
  get('primary').onclick = action;
  get('primary').disabled = !action;
  get('secondary').hidden = !extra;
  setText('secondary', extra || '');
  get('secondary').onclick = alternate || null;
  get('primary').focus({ preventScroll: true });
  setText('status', [title, copy].join('. '));
}

export function sceneContent(flow, act, home) {
  const { chapter, stage, conversation, line } = flow.state;
  const { level, match } = flow;
  if (flow.line) {
    const { text, speaker } = flow.line;
    return {
      tag: pad(line + 1) + ' / ' + pad(level[conversation].length), title: speaker,
      copy: text, label: flow.line.prompt || 'Continue →', speaker, action: () => act('advance'),
    };
  }
  if (match.state.phase === 'paused') {
    return { tag: 'Paused', title: 'Take a breath', copy: level.subtitle,
      label: 'Resume', action: () => act('pause'), extra: 'Restart', alternate: () => act('restart') };
  }
  if (stage === 'practice-ready') {
    return { tag: 'Warm-up', title: 'Return one ball', copy: 'Move J up or down. The ball has to touch the letter. Try a straight hit with the stem or scoop it up with the hook. Misses are free.',
      label: 'Start practice', action: () => act('start') };
  }
  if (stage.endsWith('-ready')) {
    return { tag: level.arena || 'Free play', title: level.title, copy: level.objective,
      label: level.kind ? 'Start level' : 'Start match', action: () => act('start') };
  }
  if (stage === 'cleared') {
    const next = chapters[chapter + 1];
    return { tag: 'Chapter clear', title: flow.sceneLevel.title, copy: 'Up next — ' + next.subtitle,
      label: 'Next · ' + next.title, action: () => act('next'), extra: 'Replay chapter', alternate: () => act('restart') };
  }
  if (stage === 'complete') {
    return { tag: 'The end', title: 'JohN', copy: 'On Thursday, two balls arrive in the mail. Each says “Just in case.”',
      label: 'Main menu', action: home, extra: 'Replay story', alternate: () => act('replay') };
  }
  if (stage === 'retry') {
    return { tag: level.title, title: 'Try again', copy: level.kind ? 'Catch the ball in the middle of J to aim, or use its hook for a scoop.' :
      'Try J’s hook for an upward scoop or the cap for a chop past ' + level.opponentInitial + '.',
      label: 'Retry level', action: () => act('skip'), extra: 'Main menu', alternate: home };
  }
  if (stage === 'freeplay-end') {
    return { tag: 'Full time', title: match.state.winner === flow.playerSide ? 'You win!' : 'Rival wins',
      copy: level.title, label: 'Rematch', action: () => act('restart'), extra: 'Main menu', alternate: home };
  }
}

export function updateSidebar(level, mode, chapter, practice) {
  get('game').dataset.mode = mode;
  const arcade = !!level.kind;
  const swing = ['dinger', 'mix'].includes(level.power);
  const heading = mode === 'story' ? 'Chapter ' + pad(chapter + 1) + ' / 06' : mode === 'online' ? 'Online' : 'Free play';
  setText('chapter-number', level.practiceSide ? 'Letter practice' : practice ? 'Warm-up' : heading);
  setText('chapter-title', level.title);
  setText('setting', level.setting || '');
  const standardFreePlay = mode === 'freeplay' && !level.practiceSide;
  setText('subtitle', standardFreePlay ? 'First to ' + level.targetScore : level.subtitle);
  setText('objective', practice ? 'Move J. Aim with the stem, or catch the ball on the hook to scoop it up.' : level.objective);
  setText('bindings', arcade ? '← →   /   A D     Move' : '↑ ↓   /   W S     Move' +
    (practice ? '' : '\nDouble-tap    Dash') + (swing ? '\nSpace    Swing' : ''));
  get('swing').hidden = !swing;
  get('boost').hidden = arcade || practice;
  for (const [id, arrow, direction] of [
    ['negative', arcade ? '←' : '↑', arcade ? 'left' : 'up'],
    ['positive', arcade ? '→' : '↓', arcade ? 'right' : 'down'],
  ]) {
    setText(id, arrow);
    get(id).setAttribute('aria-label', 'Move ' + direction);
  }
  setText('active-effects', '');
}

export function effectText(state, side) {
  if (state.kind || state.practice) return '';
  const paddle = state[side];
  const rival = state[side === 'left' ? 'right' : 'left'];
  const effects = [];
  const rivalMove = abilities[rival.letter];
  const showingRival = rivalMove && (rival.abilityArmed || rival.abilityRemaining > 0);
  if (state.notice && !(showingRival && state.notice === rival.letter + ' · ' + rivalMove.name)) effects.push(state.notice);
  if (showingRival) {
    const status = rival.abilityArmed ? 'armed' : Math.ceil(rival.abilityRemaining) + 's';
    effects.push('Rival ' + rivalMove.name + ' ' + status);
  }
  if (paddle.swingRemaining) effects.push('Swing!');
  else if (paddle.dingerReady) effects.push('Swing ready');
  else if (paddle.swingCooldown) effects.push('Recharging');
  if (paddle.recoveryRemaining) effects.push('Recovering');
  for (const [name, seconds] of [
    ['Growth', paddle.boostRemaining], ['Rival growth', rival.boostRemaining],
    ['Giant', state.giantRemaining], ['Spin', paddle.spinRemaining], ['Fakes', state.decoyRemaining],
  ]) if (seconds > 0) effects.push(name + ' ' + Math.ceil(seconds) + 's');
  return effects.join(' · ');
}
