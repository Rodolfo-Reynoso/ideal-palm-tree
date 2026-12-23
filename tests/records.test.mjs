import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRecords } from '../server/records.mjs';
import { createGameServer } from '../server/game-server.mjs';

function createBoard(t) {
  const records = createRecords();
  t.after(() => records.close());
  return records;
}

function identify(records, cookie = '', secure = false) {
  const headers = { cookie, 'x-forwarded-proto': secure ? 'https' : 'http' };
  let setCookie;
  const playerId = records.identify({ headers }, {
    setHeader(name, value) {
      assert.equal(name, 'Set-Cookie');
      setCookie = value;
    },
  });
  return { playerId, setCookie, cookie: setCookie?.split(';')[0] || cookie };
}

function player(records, name = 'Guest', letter = 'G') {
  return { name, letter, playerId: identify(records).playerId };
}

function win(records, left, right, loserScore = 0, privateRoom = false) {
  const scores = { left: 2, right: loserScore };
  assert.equal(records.finish({ left, right, scores, privateRoom }), true);
}

test('a device receives a private host cookie that survives another request', t => {
  const records = createBoard(t);
  const first = identify(records, '', true);
  assert.match(first.setCookie, /^__Host-johnpong=/);
  assert.match(first.setCookie, /; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure$/);
  assert.ok(!first.setCookie.includes(first.playerId));
  const same = identify(records, 'other=1; ' + first.cookie + '; last=yes', true);
  assert.equal(same.playerId, first.playerId);
  assert.equal(same.setCookie, undefined);
  assert.notEqual(identify(records, first.cookie).playerId, first.playerId);
  assert.notEqual(identify(records, '', true).playerId, first.playerId);
  const broken = first.cookie.slice(0, -2) + '!!';
  assert.notEqual(identify(records, broken, true).playerId, first.playerId);
  const local = identify(records);
  assert.doesNotMatch(local.setCookie, /; Secure/);
  assert.equal(identify(records, local.cookie).playerId, local.playerId);
});

test('public results update both players, rename by device and preserve best streak on a loss', t => {
  const records = createBoard(t);
  const left = player(records, 'Ñandú', 'Ñ');
  const right = player(records, 'Ñandú', 'Ñ');
  win(records, left, right, 1);
  win(records, left, right);
  left.name = 'Blue';
  left.letter = 'B';
  assert.equal(records.finish({ left, right, scores: { left: 1, right: 2 } }), true);
  assert.deepEqual(records.get(left.playerId).me, {
    name: 'Blue', letter: 'B', played: 3, wins: 2, losses: 1, pointsFor: 5,
    pointsAgainst: 3, streak: 0, bestStreak: 2, rank: 1,
  });
  const rival = records.get(right.playerId).me;
  assert.deepEqual(rival, {
    name: 'Ñandú', letter: 'Ñ', played: 3, wins: 1, losses: 2, pointsFor: 3,
    pointsAgainst: 5, streak: 1, bestStreak: 1, rank: 2,
  });
  assert.deepEqual(records.get(left.playerId).leaders[1], rival);
  assert.equal(records.get(left.playerId).privateStats.played, 0);
});

test('private wins and aliases stay out of the public board and never rename public profiles', t => {
  const records = createBoard(t);
  const left = player(records, 'Player One');
  const right = player(records, 'Player Two');
  win(records, left, right);
  const before = records.get(left.playerId);
  const friend = { ...left, name: 'Secret name', letter: 'S' };
  win(records, right, friend, 1, true);
  const saved = records.get(left.playerId);
  assert.deepEqual(saved.me, before.me);
  assert.deepEqual(saved.leaders, before.leaders);
  assert.equal(saved.privateStats.name, friend.name);
  assert.equal(saved.privateStats.losses, 1);
  assert.equal(saved.privateStats.rank, null);
  const spectator = records.get(player(records).playerId);
  assert.equal(spectator.privateStats.played, 0);
  assert.equal(spectator.me.rank, null);
  assert.doesNotMatch(JSON.stringify(spectator), /Secret name|playerId|cookie/i);
  assert.ok(!JSON.stringify(spectator).includes(left.playerId));
});

test('a bot, waiting player, invalid identity or same-browser match cannot change the board', t => {
  const records = createBoard(t);
  const left = player(records), other = player(records);
  const scores = { left: 2, right: 1 };
  for (const right of [
    left, null, { ...other, bot: true }, { ...other, waiting: true }, { ...other, playerId: null },
    { ...other, name: '<script>' }, { ...other, name: 'x'.repeat(17) }, { ...other, letter: 'Æ' },
  ]) assert.equal(records.finish({ left, right, scores }), false);
  for (const leftScore of [-1, 0, 1, '2', 3, NaN]) {
    assert.equal(records.finish({ left, right: other, scores: { left: leftScore, right: 1 } }), false);
  }
  assert.equal(records.finish({ left, right: other, scores: { left: 2, right: 2 } }), false);
  assert.deepEqual(records.get(left.playerId).leaders, []);
});

test('standings order wins, best streak and point difference and include personal ranks beyond ten', t => {
  const records = createBoard(t);
  const other = player(records);
  const a = player(records, 'Streak');
  const b = player(records, 'Even');
  const c = player(records, 'Close');
  win(records, a, other, 1);
  win(records, a, other, 1);
  for (const [challenger, loserScore] of [[b, 0], [c, 1]]) {
    win(records, challenger, other, loserScore);
    win(records, player(records), challenger);
    win(records, challenger, other, loserScore);
  }
  for (let i = 0; i < 12; i++) win(records, player(records), other);
  const { me, leaders } = records.get(other.playerId);
  assert.equal(leaders.length, 10);
  assert.equal(me.rank, 18);
  assert.deepEqual(leaders.slice(0, 3).map(row => row.name), ['Streak', 'Even', 'Close']);
  assert.deepEqual(leaders.map(row => row.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(records.get(c.playerId).me.rank, 3);
});

test('a restarted server recovers private stats only for the original browser and ignores query IDs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'johnpong-test-'));
  const folder = join(root, 'scores');
  const dbPath = join(folder, 'players.sqlite');
  const records = createRecords({ path: dbPath });
  const account = identify(records, '', true);
  const first = { playerId: account.playerId, name: 'Private tester', letter: 'P' };
  const second = player(records);
  win(records, first, second, 1, true);
  win(records, { ...first, name: 'Public tester' }, second);
  records.close();

  const server = createGameServer({ dbPath });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const route = 'http://127.0.0.1:' + server.address().port + '/api/online/records';
  const headers = { 'x-forwarded-proto': 'https' };
  try {
    const mine = await fetch(route, { headers: { ...headers, cookie: account.cookie } });
    assert.equal(mine.status, 200);
    assert.equal(mine.headers.get('cache-control'), 'no-store');
    const result = await mine.json();
    assert.equal(result.privateStats.name, first.name);
    assert.equal(result.privateStats.wins, 1);
    assert.equal(result.me.wins, 1);
    const anonymous = await fetch(route + '?playerId=' + first.playerId, { headers });
    assert.match(anonymous.headers.get('set-cookie'), /; Secure$/);
    const other = await anonymous.json();
    assert.equal(other.me.played, 0);
    assert.equal(other.privateStats.played, 0);
    assert.deepEqual(other.leaders, result.leaders);
    assert.ok(!JSON.stringify(other).includes(first.name));
    const write = await fetch(route, { method: 'POST', body: JSON.stringify({ wins: 24 }) });
    assert.equal(write.status, 405);
    const crossSite = await fetch(route, { headers: { origin: 'https://example.invalid' } });
    assert.equal(crossSite.status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
    unlinkSync(dbPath);
    rmdirSync(folder);
    rmdirSync(root);
  }
});
