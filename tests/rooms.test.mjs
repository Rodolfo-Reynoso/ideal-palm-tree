import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createCourts, applyControls, snapshot } from '../server/courts.mjs';
import { createGameServer } from '../server/game-server.mjs';
import { createRecords } from '../server/records.mjs';

const amy = 'a'.repeat(43);
const alex = 'b'.repeat(43);

function pair(t, { privateRoom = false, rivalId = alex } = {}) {
  const records = createRecords();
  t.after(() => records.close());
  const courts = createCourts({ random: () => 0.27, records });
  const left = courts.join({ mode: privateRoom ? 'create' : 'quick', name: 'Amy', letter: 'A' }, amy);
  const code = snapshot(left).code;
  const right = courts.join({ mode: privateRoom ? 'private' : 'quick', name: 'Alex', letter: 'A', code }, rivalId);
  return { courts, left, right, records, code };
}

function movePlayers({ courts, left, right }) {
  courts.advance(2);
  applyControls(left, -1);
  applyControls(right, 1);
  courts.advance(1 / 60);
  applyControls(left, 0);
  applyControls(right, 0);
}

function scoreFinalPoint({ courts, left }) {
  const match = snapshot(left).match;
  match.serveRemaining = 0;
  match.scores.left = 1;
  Object.assign(match.ball, { x: 660, vx: 250, vy: 0 });
  courts.advance(1 / 60);
  assert.equal(match.phase, 'ended');
}

test('private rooms isolate friends, reject a third player and expire after both leave', () => {
  const courts = createCourts();
  const host = courts.join({ mode: 'create', name: '  Señor   Ñ  ', letter: 'ñ' }, amy);
  const { code, players } = snapshot(host);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.deepEqual(players.left, { name: 'Señor Ñ', letter: 'Ñ', bot: false });
  assert.equal(snapshot(courts.join()).code, '');
  assert.equal(snapshot(host).opponent, 'bot');
  const guest = courts.join({ mode: 'private', code: code.toLowerCase() }, alex);
  assert.equal(snapshot(guest).opponent, 'human');
  assert.equal(snapshot(guest).ranked, false);
  assert.throws(() => courts.join({ mode: 'private', code }), { status: 409 });
  courts.leave(host);
  assert.equal(snapshot(guest).opponent, 'bot');
  assert.equal(snapshot(guest).introRemaining, 0);
  assert.equal(snapshot(guest).players.left.name, 'Bot');
  const stranger = courts.join();
  assert.equal(snapshot(stranger).code, '');
  assert.equal(snapshot(guest).opponent, 'bot');
  const friend = courts.join({ mode: 'private', code });
  assert.equal(snapshot(friend).side, 'left');
  courts.leave(friend);
  courts.leave(guest);
  assert.throws(() => courts.join({ mode: 'private', code }), { status: 404 });
});

test('simultaneous private rooms keep unique codes and cannot fill each other', () => {
  const courts = createCourts();
  const codes = new Set();
  for (let i = 0; i < 12; i++) {
    const room = snapshot(courts.join({ mode: 'create' }));
    assert.equal(room.opponent, 'bot');
    codes.add(room.code);
  }
  assert.equal(codes.size, 12);
});

test('duplicate initials stay on opposite sides and the challenger cue freezes the full new serve', t => {
  const { courts, left, right } = pair(t);
  assert.equal(snapshot(left).ranked, true);
  assert.deepEqual(snapshot(left).players, {
    left: { name: 'Amy', letter: 'A', bot: false },
    right: { name: 'Alex', letter: 'A', bot: false },
  });
  const state = snapshot(left);
  assert.equal(state.introRemaining, 2);
  assert.equal(JSON.stringify(state).includes(amy), false);
  const opening = structuredClone(state.match);
  applyControls(left, 1, 1, true);
  courts.advance(1.9);
  assert.deepEqual(snapshot(right).match, opening);
  assert.ok(snapshot(right).introRemaining > 0);
  courts.advance(0.11);
  assert.equal(snapshot(right).introRemaining, 0);
  courts.advance(0.05);
  assert.ok(snapshot(right).match.left.y > opening.left.y);
  assert.ok(snapshot(right).match.serveRemaining < opening.serveRemaining);
});

test('a pending guest cannot move or activate a power until the next point', () => {
  const courts = createCourts();
  const left = courts.join({ name: 'Pip' }, amy);
  assert.equal(snapshot(left).players.left.letter, 'P');
  const current = snapshot(left).match;
  current.serveRemaining = 0;
  const right = courts.join({ name: 'Red', letter: 'R' }, alex);
  const prior = structuredClone(current);
  applyControls(right, 1, -1, true);
  assert.deepEqual(current, prior);
  assert.equal(snapshot(right).waiting, true);
  assert.equal(snapshot(left).players.right.bot, true);
  assert.equal(snapshot(left).ranked, false);
  Object.assign(current.ball, { x: 660, vx: 250, vy: 0 });
  courts.advance(1 / 60);
  assert.equal(snapshot(left).introRemaining, 2);
  assert.equal(snapshot(left).players.right.letter, 'R');
  assert.equal(snapshot(left).ranked, true);
  assert.deepEqual(snapshot(right).match.scores, { left: 0, right: 0 });
  assert.equal(snapshot(left).recorded, false);
});

test('public matches record exactly once and reset after rematch', t => {
  const match = pair(t);
  movePlayers(match);
  scoreFinalPoint(match);
  assert.equal(snapshot(match.left).recorded, true);
  assert.equal(snapshot(match.right).recorded, true);
  assert.equal(match.records.get(amy).me.wins, 1);
  assert.equal(match.records.get(alex).me.losses, 1);
  assert.equal(match.records.get(amy).privateStats.played, 0);
  match.courts.advance(2.9);
  assert.equal(match.records.get(amy).me.wins, 1);
  match.courts.advance(0.2);
  assert.equal(snapshot(match.left).recorded, false);
  assert.equal(snapshot(match.left).resultNote, '');
  assert.equal(snapshot(match.left).introRemaining, 0);
  scoreFinalPoint(match);
  assert.equal(match.records.get(amy).me.wins, 1);
  assert.match(snapshot(match.left).resultNote, /must move/);
});

test('arriving during the result screen waits for a clean match without claiming that result', t => {
  const match = pair(t);
  movePlayers(match);
  scoreFinalPoint(match);
  const { courts, left, right } = match;
  courts.leave(right);
  const newcomer = courts.join({ name: 'Cory' }, 'c'.repeat(43));
  assert.equal(snapshot(left).recorded, true);
  assert.equal(snapshot(newcomer).waiting, true);
  assert.equal(snapshot(newcomer).recorded, false);
  assert.equal(snapshot(newcomer).resultNote, '');
  courts.advance(3);
  assert.equal(snapshot(newcomer).waiting, false);
  assert.equal(snapshot(newcomer).introRemaining, 2);
  assert.deepEqual(snapshot(newcomer).match.scores, { left: 0, right: 0 });
});

test('a friend match persists privately and never enters the public leaderboard', t => {
  const match = pair(t, { privateRoom: true });
  movePlayers(match);
  scoreFinalPoint(match);
  assert.equal(snapshot(match.right).ranked, false);
  assert.equal(snapshot(match.right).recorded, true);
  assert.match(snapshot(match.right).resultNote, /Private/);
  assert.equal(match.records.get(amy).privateStats.wins, 1);
  assert.equal(match.records.get(alex).privateStats.losses, 1);
  assert.deepEqual(match.records.get(alex).leaders, []);
});

test('same-profile games, bot coverage and idle opponents never count', t => {
  const same = pair(t, { rivalId: amy });
  movePlayers(same);
  scoreFinalPoint(same);
  assert.equal(snapshot(same.left).ranked, false);
  assert.equal(snapshot(same.left).recorded, false);
  assert.deepEqual(same.records.get(amy).leaders, []);

  const abandoned = pair(t);
  movePlayers(abandoned);
  abandoned.courts.leave(abandoned.right);
  scoreFinalPoint(abandoned);
  assert.equal(snapshot(abandoned.left).recorded, false);
  assert.deepEqual(abandoned.records.get(amy).leaders, []);

  const idle = pair(t);
  idle.courts.advance(2);
  applyControls(idle.left, 1);
  idle.courts.advance(1 / 60);
  scoreFinalPoint(idle);
  assert.equal(snapshot(idle.left).recorded, false);
  assert.match(snapshot(idle.left).resultNote, /must move/);
  assert.deepEqual(idle.records.get(amy).leaders, []);
});

test('HTTP requests reject invalid invites and unsafe profile input without occupying a court', async t => {
  const server = createGameServer({ maxPlayers: 4 });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/online/';
  const join = profile => fetch(base + 'join', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile),
  });
  for (const profile of [
    { name: '<iframe>' }, { name: 'A'.repeat(17) }, { letter: 'fake' }, { letter: 8 },
    { mode: 'private', code: 'short' }, { mode: 'quick', code: 'ABCDEFGH' }, { mode: 'bogus' },
  ]) {
    const rejected = await join(profile);
    assert.equal(rejected.status, 400);
    assert.ok((await rejected.json()).error);
  }
  assert.equal((await join({ mode: 'private', code: 'ABCDEFGH' })).status, 404);
  const records = await fetch(base + 'records');
  assert.equal(records.status, 200);
  assert.match(records.headers.get('set-cookie'), /HttpOnly/);
  assert.deepEqual((await records.json()).leaders, []);
  const host = await join({ mode: 'create', name: 'Al', letter: 'Q' });
  assert.equal(host.status, 200);
  const reader = host.body.getReader();
  let packet = '';
  const decoder = new TextDecoder();
  while (packet.split('\n').length < 3) packet += decoder.decode((await reader.read()).value);
  const state = JSON.parse(packet.split('\n')[1]);
  assert.equal(state.players.left.letter, 'Q');
  assert.equal(state.players.left.name, 'Al');
  const guest = await join({ mode: 'private', code: state.code });
  assert.equal(guest.status, 200);
  assert.equal((await join({ mode: 'private', code: state.code })).status, 409);
  await guest.body.cancel();
  await reader.cancel();
});
