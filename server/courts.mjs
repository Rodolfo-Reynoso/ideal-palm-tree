import { randomInt } from 'node:crypto';
import { alphabet, initials, isNickname } from '../src/js/game/roster.mjs';
import { createMatch } from '../src/js/game/match.mjs';

const otherSide = { left: 'right', right: 'left' };
const defaultLetter = { left: 'J', right: 'N' };
const inviteAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const challengerSeconds = 2;
const rematchDelay = 3;

export class JoinError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validateJoin({ mode = 'quick', name = '', letter = '', code = '' }) {
  if (!['quick', 'create', 'private'].includes(mode)) throw new JoinError(400, 'Choose a court type.');
  if (typeof name !== 'string' || typeof letter !== 'string') throw new JoinError(400, 'Check your player details.');
  name = name.normalize('NFC').trim().replace(/ +/g, ' ');
  if (name && !isNickname(name)) {
    throw new JoinError(400, 'Use up to 16 letters, numbers, spaces or simple punctuation.');
  }
  letter = letter.normalize('NFC').trim().toUpperCase();
  if (letter && !alphabet.includes(letter)) throw new JoinError(400, 'Pick a letter from A to Z or Ñ.');
  if (typeof code !== 'string') throw new JoinError(400, 'Check the invite code.');
  code = code.trim().toUpperCase();
  if (mode === 'private' && !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
    throw new JoinError(400, 'Enter the eight-character invite code.');
  }
  if (mode !== 'private' && code) throw new JoinError(400, 'Use a private court to join by code.');
  const [initial] = initials(name);
  return { mode, name: name || 'Guest', letter: letter || initial, code };
}

function makeInvite(rooms) {
  let code;
  do {
    code = Array.from({ length: 8 }, () => inviteAlphabet[randomInt(inviteAlphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

export function createCourts({ random = Math.random, records } = {}) {
  const courts = new Set();
  const privateRooms = new Map();

  function findCourt({ mode, code }) {
    if (mode === 'private') {
      const room = privateRooms.get(code);
      if (!room) throw new JoinError(404, 'This private court has closed or the code is incorrect.');
      if (room.left && room.right) throw new JoinError(409, 'That court is full. Wait for a seat to open.');
      return room;
    }
    if (mode === 'quick') {
      for (const room of courts) {
        if (!room.code && (!room.left || !room.right)) return room;
      }
    }
    const room = { left: null, right: null, code: mode === 'create' ? makeInvite(privateRooms) : '' };
    courts.add(room);
    if (room.code) privateRooms.set(room.code, room);
    return room;
  }

  function join(request = {}, playerId) {
    const profile = validateJoin(request);
    const court = findCourt(profile);
    const side = court.left ? 'right' : 'left';
    const player = {
      side, court, playerId, name: profile.name, letter: profile.letter || defaultLetter[side],
      waiting: false, moved: false, intent: 0,
    };
    court[side] = player;

    if (!court.match) startRound(court);
    else if (court.match.state.serveRemaining > 0) startRound(court, 'challenger');
    else player.waiting = true;
    return player;
  }

  function leave(player) {
    const { court, side } = player;
    if (court[side] !== player) return;
    court[side] = null;
    court.introRemaining = 0;
    const remaining = court[otherSide[side]];
    if (!remaining) {
      courts.delete(court);
      if (court.code) privateRooms.delete(court.code);
    } else if (remaining.waiting) {
      startRound(court);
    } else {
      // The replacement bot inherits the rally, but not the departing player's power.
      court.match.setLetter(side, null);
    }
  }

  function startRound(court, occasion) {
    const letters = { left: court.left?.letter ?? null, right: court.right?.letter ?? null };
    court.match = createMatch({ random, power: 'grow', letters });
    court.match.action('start');
    court.match.action('start');
    for (const player of [court.left, court.right]) {
      if (player) {
        player.waiting = false;
        player.moved = false;
      }
    }
    court.introRemaining = occasion === 'challenger' ? challengerSeconds : 0;
    court.replayIn = 0;
    court.recorded = false;
    court.resultNote = '';
  }

  function advanceCourt(court, seconds) {
    const { match, left, right } = court;
    const challenger = left?.waiting || right?.waiting;
    if (court.replayIn > 0) {
      court.replayIn -= seconds;
      if (court.replayIn <= 0) startRound(court, challenger ? 'challenger' : 'rematch');
      return;
    }
    if (court.introRemaining > 0) {
      court.introRemaining = Math.max(0, court.introRemaining - seconds);
      return;
    }

    const moving = [left, right].filter(player => player && !player.waiting && !player.moved &&
      (player.intent || match.state[player.side].dashRemaining));
    const before = { left: match.state.left.y, right: match.state.right.y };
    match.step(seconds, { left: controller(left), right: controller(right) });
    for (const player of moving) {
      if (match.state[player.side].y !== before[player.side]) player.moved = true;
    }

    const { phase, serveRemaining } = match.state;
    if (challenger && (serveRemaining > 0 || phase === 'ended')) {
      startRound(court, 'challenger');
    } else if (phase === 'ended') {
      court.replayIn = rematchDelay;
      court.resultNote = saveResult(court, records);
    }
  }

  function advance(seconds) {
    for (const court of courts) advanceCourt(court, seconds);
  }

  return { join, leave, advance };
}

function hasDistinctPlayers({ left, right }) {
  return !!(left?.playerId && right?.playerId && left.playerId !== right.playerId &&
    !left.waiting && !right.waiting);
}

function saveResult(court, records) {
  const { left, right, match } = court;
  if (!left || !right) return 'Bot match · unranked';
  if (!hasDistinctPlayers(court)) return 'Same profile · unranked';
  if (!left.moved || !right.moved) return 'Both players must move to record a result';
  if (!records) return 'Stats unavailable';
  try {
    court.recorded = records.finish({ left, right, scores: match.state.scores, privateRoom: !!court.code });
  } catch (error) {
    console.error('Unable to save match result', error.code);
    return 'Could not save result';
  }
  if (!court.recorded) return 'Result not saved';
  return court.code ? 'Private result saved' : 'Ranked result saved';
}

function controller(player) {
  if (!player || player.waiting) return null;
  return () => player.intent;
}

export function applyControls(player, intent, dash, ability = false) {
  const { court, side } = player;
  if (court[side] !== player || player.waiting) return;
  player.intent = intent;
  if (court.introRemaining > 0 || court.replayIn > 0) return;
  if (dash) court.match.action(dash < 0 ? 'dash-up' : 'dash-down', side);
  if (ability) court.match.action('ability', side);
}

function identifySeat(court, side) {
  const player = court[side];
  if (!player || player.waiting) return { name: 'Bot', letter: defaultLetter[side], bot: true };
  return { name: player.name, letter: player.letter, bot: false };
}

export function snapshot(player) {
  const { court, side, waiting } = player;
  const rival = court[otherSide[side]];
  const opponent = rival && !rival.waiting ? 'human' : 'bot';
  return {
    match: court.match.state, side, waiting, opponent,
    players: { left: identifySeat(court, 'left'), right: identifySeat(court, 'right') },
    code: court.code, introRemaining: court.introRemaining, ranked: !court.code && hasDistinctPlayers(court),
    recorded: !waiting && court.recorded, resultNote: waiting ? '' : court.resultNote,
    status: describeMatch(player, rival)
  };
}

function describeMatch({ court, side, waiting }, rival) {
  if (waiting) return court.replayIn > 0 ? 'Joining next match' : 'Join on next point';
  if (court.replayIn > 0) {
    const result = court.match.state.winner === side ? 'You win' : 'You lose';
    return result + ' · rematch soon';
  }
  if (!rival) return court.code ? 'Bot · waiting for a friend' : 'Bot · waiting for a rival';
  if (rival.waiting) return 'Rival joins next point';
  return court.introRemaining > 0 ? 'New challenger!' : 'Live match';
}
