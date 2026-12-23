import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createCourts, applyControls, snapshot } from '../server/courts.mjs';
import { createGameServer } from '../server/game-server.mjs';
import { connectOnline } from '../src/js/online.mjs';

test('a mid-rally arrival waits for a point, then both humans start at zero', () => {
  const courts = createCourts();
  const first = courts.join();
  const previous = snapshot(first).match;
  previous.serveRemaining = 0;
  previous.scores.left = 1;
  const second = courts.join();
  assert.equal(snapshot(second).waiting, true);
  assert.equal(snapshot(first).opponent, 'bot');
  assert.equal(snapshot(second).match, previous);
  const third = courts.join();
  assert.notEqual(snapshot(third).match, previous);
  assert.equal(snapshot(third).opponent, 'bot');

  Object.assign(previous.ball, { x: 660, vx: 250, vy: 0 });
  courts.advance(1 / 60);
  assert.equal(snapshot(second).waiting, false);
  assert.equal(snapshot(first).opponent, 'human');
  assert.deepEqual(snapshot(first).match.scores, { left: 0, right: 0 });
  assert.equal(snapshot(first).match, snapshot(second).match);
  assert.ok(snapshot(first).match.serveRemaining > 0);
});

test('losing a player keeps the other seat, resumes bot play and reopens the court', () => {
  const courts = createCourts();
  const left = courts.join();
  const right = courts.join();
  const before = snapshot(left).match;
  courts.leave(left);
  assert.equal(snapshot(right).match, before);
  assert.equal(snapshot(right).opponent, 'bot');
  assert.equal(snapshot(right).side, 'right');
  const replacement = courts.join();
  assert.equal(snapshot(replacement).side, 'left');
  assert.equal(snapshot(right).opponent, 'human');
  courts.leave(left);
  assert.equal(snapshot(right).opponent, 'human');
  courts.leave(replacement);
  courts.leave(right);
  assert.equal(snapshot(courts.join()).side, 'left');
});

test('when the only active player leaves, a waiting challenger takes over immediately', () => {
  const courts = createCourts();
  const left = courts.join();
  snapshot(left).match.serveRemaining = 0;
  const right = courts.join();
  courts.leave(left);
  assert.equal(snapshot(right).waiting, false);
  assert.equal(snapshot(right).opponent, 'bot');
  assert.ok(snapshot(right).match.serveRemaining > 0);
});

test('the result stays visible for both players, then a clean rematch begins', () => {
  const courts = createCourts();
  const left = courts.join();
  const right = courts.join();
  const previous = snapshot(left).match;
  courts.advance(2);
  applyControls(right, 1, 0);
  previous.serveRemaining = 0;
  previous.scores.left = 1;
  Object.assign(previous.ball, { x: 660, vx: 250, vy: 0 });
  courts.advance(1 / 60);
  assert.match(snapshot(left).status, /win/);
  assert.match(snapshot(right).status, /lose/);
  courts.advance(2);
  assert.equal(snapshot(left).match.phase, 'ended');
  courts.advance(1.5);
  assert.equal(snapshot(left).match.phase, 'playing');
  assert.deepEqual(snapshot(right).match.scores, { left: 0, right: 0 });
});

async function startCourt(t) {
  const server = createGameServer({ maxPlayers: 2 });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return (path, options) => fetch(base + path, options);
}

async function waitFor(check) {
  const deadline = performance.now() + 5000;
  while (!check()) {
    if (performance.now() > deadline) assert.fail('Timed out waiting for a live court update');
    await delay(20);
  }
}

test('two live network clients control their own paddles and leave without a stale seat', async t => {
  const request = await startCourt(t);
  const errors = [];
  function join() {
    const client = connectOnline({
      onState: frame => { client.frame = frame; },
      onError: error => errors.push(error)
    }, request);
    t.after(client.close);
    return client;
  }
  const left = join();
  await waitFor(() => left.frame?.opponent === 'bot');
  const right = join();
  await waitFor(() => left.frame?.opponent === 'human' && right.frame?.opponent === 'human');
  assert.equal(left.frame.side, 'left');
  assert.equal(right.frame.side, 'right');

  await waitFor(() => left.frame.introRemaining === 0 && right.frame.introRemaining === 0);
  const opening = left.frame.match;
  const start = opening.left.y;
  left.send(-1);
  right.send(1);
  await waitFor(() => [left, right].every(({ frame }) =>
    frame.match.left.y < start && frame.match.right.y > start));
  left.send(0);
  right.send(0);
  assert.equal(opening.left.y, start, 'the stream must preserve earlier snapshots');
  assert.equal(left.frame.match.left.height, opening.left.height);
  await waitFor(() => !left.frame.match.serveRemaining && !right.frame.match.serveRemaining);
  assert.equal(left.frame.match.serveVelocity, null);
  assert.equal(right.frame.match.left.abilityReady, true);
  left.ability();
  await waitFor(() => right.frame.match.left.abilityReady === false);
  assert.equal(right.frame.match.right.abilityReady, true);
  right.dash(-1);
  await waitFor(() => left.frame.match.right.recoveryRemaining > 0);
  assert.equal(left.frame.match.left.recoveryRemaining, 0);
  const full = await request('/api/online/join', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal(full.status, 503);
  right.close();
  await waitFor(() => left.frame.opponent === 'bot');
  assert.equal(left.frame.match.right.letter, null);
  assert.equal(left.frame.match.right.abilityReady, false);
  assert.equal(left.frame.match.left.letter, 'J');
  const next = join();
  await waitFor(() => next.frame?.side === 'right');
  assert.deepEqual(errors, []);
});

test('the online endpoint enforces origin, size, session and movement constraints', async t => {
  const request = await startCourt(t);
  const post = (path, body, headers = {}) => request('/api/online/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
  assert.equal((await post('join', {}, { origin: 'https://another-game.invalid' })).status, 403);
  assert.equal((await post('join', 'a'.repeat(400))).status, 413);
  assert.equal((await post('input', { id: 'unknown', sequence: 1, intent: 1 })).status, 410);
  assert.equal((await request('/server/index.mjs')).status, 404);
  const session = await post('join', {});
  const reader = session.body.getReader();
  const { value } = await reader.read();
  const { id } = JSON.parse(new TextDecoder().decode(value).split('\n')[0]);
  assert.equal((await post('input', { id, sequence: 1, intent: 25 })).status, 400);
  assert.equal((await post('input', { id, sequence: 2, intent: 0, dash: -99 })).status, 400);
  assert.equal((await post('input', { id, sequence: 3, intent: 0, ability: 'yes' })).status, 400);
  assert.equal((await post('input', { id, sequence: 3, intent: 0, ability: true })).status, 204);
  await reader.cancel();
});
