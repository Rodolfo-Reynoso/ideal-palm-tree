import { get, openModal, setText } from './interface.mjs';
import { bounceHint } from './game/letter-rebounds.mjs';
import { drawReturnPreview } from './game/return-preview.mjs';
import { abilities } from './game/letters.mjs';
import { alphabet, initials, isNickname } from './game/roster.mjs';
import { normalizeCode, readPlayer, rememberPlayer } from './player.mjs';

export function choosePlayer({ storage, join, practice, invite = '', typeface = 'sans' }) {
  const content = openModal(practice ? 'Free play' : 'Play online', practice ? 'Letter practice' : 'Pick your player');
  get('modal').dataset.view = 'profile';
  content.append(get('player-entry').content.cloneNode(true));
  const profile = readPlayer(storage);
  const name = get('nickname');
  name.value = profile.name;
  let chosen = profile.letter;
  let side = 'left';
  const selected = () => chosen || initials(name.value)[0] || (practice ? 'J' : '');

  function showPracticeShot(letter) {
    for (const button of get('practice-side').children) {
      button.setAttribute('aria-pressed', String(button.dataset.side === side));
    }
    get('bounce-guide').dataset.side = side;
    setText('bounce-hint', bounceHint(letter, side));
    drawReturnPreview(get('bounce-preview'), letter, side, typeface);
  }

  function paintChoice() {
    const letter = selected();
    const choices = initials(name.value);
    const auto = !chosen;
    for (const button of get('roster').children) {
      const active = button.textContent === letter;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('initial', !active && choices.includes(button.textContent));
    }
    const reset = get('from-name');
    reset.disabled = auto && choices.length < 2;
    reset.textContent = choices.length > 1 ? 'Initials ' + choices.join(' / ') : choices.length ? 'Use ' + choices[0] : 'Auto';
    if (practice) showPracticeShot(letter);
    setText('picked', letter || '?');
    setText('power-title', letter ? abilities[letter].name : 'Guest');
    setText('power-description', letter ? abilities[letter].description : 'Get J on the left or N on the right, or choose any letter above.');
  }

  for (const letter of alphabet) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = letter;
    button.title = abilities[letter].name;
    button.onclick = () => { chosen = letter; paintChoice(); };
    get('roster').append(button);
  }
  for (const button of get('practice-side').children) {
    button.onclick = () => {
      side = button.dataset.side;
      showPracticeShot(selected());
    };
  }
  name.oninput = () => { chosen = ''; paintChoice(); };
  get('from-name').onclick = () => {
    const [first, last] = initials(name.value);
    chosen = last && selected() === first ? last : '';
    paintChoice();
  };

  function setMode(isInvite) {
    get('practice-side').hidden = !practice;
    get('bounce-guide').hidden = !practice;
    get('picked').hidden = !!practice;
    get('from-name').hidden = !!practice;
    get('nickname').hidden = !!practice;
    get('profile').querySelector('label[for=nickname]').hidden = !!practice;
    get('code-entry').hidden = !isInvite;
    get('back-online').hidden = !isInvite;
    get('room-buttons').hidden = isInvite || !!practice;
    get('entry-error').hidden = true;
    setText('modal-title', practice ? 'Letter practice' : isInvite ? 'Join a friend' : 'Pick your player');
    setText('play-now', practice ? 'Play against bot' : isInvite ? 'Join private room' : 'Join court · Quick Play');
    setText('privacy', practice ? 'Switch sides to try the other edge. Press E or tap Power once per rally.' :
      isInvite ? 'Only people with the code can join. Private results stay off the public leaderboard.' :
      'Quick Play shows your nickname to rivals and on the public leaderboard. Use an alias. Stats stay with this browser.');
    if (isInvite && !get('invite-code').value) get('invite-code').focus();
  }

  function warn(message, input) {
    setText('entry-error', message);
    get('entry-error').hidden = false;
    input.focus();
  }

  function enter(mode) {
    const code = normalizeCode(get('invite-code').value);
    const letter = selected();
    if (practice) {
      get('modal').close();
      return practice(letter, side);
    }
    const nickname = name.value.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (nickname && !isNickname(nickname)) {
      return warn('Use letters, numbers, spaces, periods, apostrophes, _ or -.', name);
    }
    if (mode === 'private' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
      return warn('Enter the eight letters and digits from your friend’s code.', get('invite-code'));
    }
    const entry = { mode };
    if (letter) entry.letter = letter;
    if (nickname) entry.name = nickname;
    if (mode === 'private') entry.code = code;
    rememberPlayer(storage, { name: nickname, letter: chosen });
    get('modal').close();
    join(entry);
  }

  get('profile').onsubmit = event => {
    event.preventDefault();
    enter(get('code-entry').hidden ? 'quick' : 'private');
  };
  get('host-room').onclick = () => enter('create');
  get('join-code').onclick = () => setMode(true);
  get('back-online').onclick = () => setMode(false);
  get('invite-code').value = invite;
  paintChoice();
  setMode(!!invite);
}

function node(tag, text, className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = className;
  return el;
}

function showTotals(content, totals) {
  const grid = node('div', '', 'totals');
  const rate = totals.played ? Math.round(totals.wins * 100 / totals.played) + '%' : '—';
  for (const [label, value] of [['Wins', totals.wins], ['Losses', totals.losses], ['Win rate', rate],
    ['Streak', totals.streak], ['Best', totals.bestStreak], ['Points', totals.pointsFor + '–' + totals.pointsAgainst]]) {
    const item = node('div', '');
    item.append(node('strong', value), node('small', label));
    grid.append(item);
  }
  content.append(grid);
}

function leaderboard(rows) {
  if (!rows.length) return node('p', 'No completed public matches yet. Play a human opponent to get on the board.');
  const table = node('table', '', 'leaders');
  const heading = table.createTHead().insertRow();
  for (const title of ['#', 'Player', 'W', 'L', 'Best']) heading.append(node('th', title));
  const body = table.createTBody();
  for (const entry of rows) {
    const line = body.insertRow();
    line.insertCell().textContent = entry.rank;
    line.insertCell().append(node('b', entry.letter), node('span', entry.name));
    for (const value of [entry.wins, entry.losses, entry.bestStreak]) line.insertCell().textContent = value;
  }
  return table;
}

export async function showStandings() {
  const content = openModal('Quick Play', 'Leaderboard');
  get('modal').dataset.view = 'records';
  const loading = node('p', 'Loading scores…');
  content.append(loading);
  try {
    const response = await fetch('/api/online/records', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Scores unavailable');
    const { me, privateStats, leaders } = await response.json();
    if (!loading.isConnected) return;
    loading.remove();
    content.append(node('h3', me.rank ? 'Your rank · #' + me.rank : 'Your Quick Play stats'));
    showTotals(content, me);
    const friends = node('details', '');
    friends.append(node('summary', 'Private match stats · ' + privateStats.played + (privateStats.played === 1 ? ' game' : ' games')));
    showTotals(friends, privateStats);
    content.append(friends, node('h3', 'Top 10'), leaderboard(leaders));
    content.append(node('p', 'Ranked by wins, then best win streak and point difference. Only completed matches between two different browser profiles count. Both players must move.', 'fine-print'));
    content.append(node('p', 'Your record uses a cookie in this browser. Clearing it or changing devices starts a separate record.', 'fine-print'));
  } catch {
    loading.textContent = 'Couldn’t load scores. Please try again.';
    if (loading.isConnected) {
      const retry = node('button', 'Retry', 'option');
      retry.onclick = showStandings;
      content.append(retry);
    }
  }
}
