import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, HEIGHT } from '../src/js/game/match.mjs';

const still = { left: () => 0, right: () => 0 };
const down = { left: () => 1, right: () => 1 };

function startMatch(power, options) {
  const game = createMatch({ power, random: () => 0.5, ...options });
  game.action('start');
  game.action('start');
  return game;
}

function launch(power, options) {
  const game = startMatch(power, options);
  while (game.state.serveRemaining) game.step(1 / 240, still);
  return game;
}

function advance(game, seconds, controllers = still) {
  const frames = Math.round(seconds * 100);
  for (let frame = 0; frame < frames; frame++) game.step(0.01, controllers);
}

function approachPaddle(game, side, offset = 0) {
  const { ball } = game.state;
  const paddle = game.state[side];
  const fromLeft = side === 'left';
  Object.assign(ball, {
    x: fromLeft ? paddle.x + paddle.width + 0.1 : paddle.x - ball.width - 0.1,
    y: paddle.y + (paddle.height - ball.height) / 2 + offset,
    vx: fromLeft ? -250 : 250, vy: 0,
  });
}

function assertClose(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-6, `Expected ${expected} but got ${value}`);
}

test('both human paddles move at equal speed, dash 96 px and recover at half speed for one second', () => {
  const game = launch('none');
  const { left, right } = game.state;
  game.state.ball.vx = 0;
  game.action('dash-down');
  game.action('dash-up', 'right');
  advance(game, 0.12);
  assertClose(left.y, 273 + 96);
  assertClose(right.y, 273 - 96);
  game.action('dash-up');
  assert.equal(left.dashRemaining, 0);
  advance(game, 0.5, down);
  assertClose(left.y, 369 + 185 * 0.5);
  assertClose(right.y, 177 + 185 * 0.5);
  game.action('pause');
  advance(game, 2, down);
  assertClose(right.recoveryRemaining, 0.5);
  game.action('resume');
  advance(game, 0.5, down);
  advance(game, 0.1, down);
  assertClose(right.y, 177 + 185 + 37);
  assert.equal(left.y + left.height, HEIGHT);
  game.action('dash-up');
  assert.ok(left.dashRemaining > 0);
});

test('serve, pause, practice and restart keep abilities from carrying over', () => {
  const game = startMatch('mix');
  game.action('dash-up');
  game.action('swing');
  assert.equal(game.state.left.dashRemaining, 0);
  assert.equal(game.state.left.swingRemaining, 0);
  advance(game, 1.3);
  game.action('dash-up');
  game.action('swing');
  game.action('pause');
  const paused = structuredClone(game.state);
  advance(game, 1);
  assert.deepEqual(game.state, paused);
  game.action('restart');
  assert.equal(game.state.decoys.length, 0);
  assert.equal(game.state.left.swingRemaining, 0);
  assert.equal(game.state.left.dashRemaining, 0);
  const practice = launch('mix', { practice: true });
  practice.action('dash-down');
  assert.equal(practice.state.left.dashRemaining, 0);
  assert.equal(practice.state.obstacle.active, false);
  assert.equal(practice.state.power, 'none');
});

test('Dingers Only scores a centered swing through either paddle or past a defender', () => {
  for (const side of ['left', 'right']) {
    for (const misses of [true, false]) {
      const game = launch('dinger');
      approachPaddle(game, side);
      if (misses) game.state[side === 'left' ? 'right' : 'left'].y = 0;
      game.action('swing', side);
      game.step(0.01, still);
      assert.equal(game.state.dingerSide, side);
      assert.ok(Math.abs(game.state.ball.vx) >= 700);
      advance(game, 0.9);
      assert.equal(game.state.scores[side], 1);
      assert.equal(game.state.dingerSide, null);
      assert.equal(game.state.notice, 'Home run!');
      assert.ok(game.state.serveRemaining > 0);
    }
  }
});

test('an angled smash hitting the wall awards one point to the opponent', () => {
  const game = launch('dinger');
  game.action('swing');
  approachPaddle(game, 'left', 49);
  advance(game, 1);
  assert.equal(game.state.notice, 'Foul!');
  assert.deepEqual(game.state.scores, { left: 0, right: 1 });
});

test('a missed swing has a cooldown and ordinary returns still work', () => {
  const game = launch('dinger');
  game.action('swing');
  advance(game, 0.56);
  game.action('swing');
  assert.equal(game.state.left.swingRemaining, 0);
  approachPaddle(game, 'left');
  game.step(0.01, still);
  assert.equal(game.state.dingerSide, null);
  assert.equal(game.state.ball.vx, 260);
  advance(game, 1);
  assert.equal(game.state.left.dingerReady, true);
});

test('decoys cannot score, collide, or extend a rally, and expire after 12 seconds', () => {
  const game = launch('decoy');
  const { ball, decoys } = game.state;
  ball.vx = 0;
  assert.equal(decoys.length, 2);
  assert.ok(decoys[0].vy * decoys[1].vy < 0);
  advance(game, 5);
  assert.deepEqual(game.state.scores, { left: 0, right: 0 });
  assert.equal(game.state.lastPaddle, null);
  assert.equal(ball.x, 313);
  advance(game, 7);
  assert.equal(game.state.decoys.length, 0);
  assert.equal(game.state.decoyRemaining, 0);
});

test('giant ball changes real contact geometry and shrinks about its center after 30 seconds', () => {
  const game = launch('giant');
  const { ball } = game.state;
  assert.equal(ball.width, 48);
  ball.vx = 0;
  advance(game, 29.9);
  assert.equal(ball.height, 48);
  advance(game, 0.1);
  assert.equal(ball.width, 24);
  assert.equal(ball.height, 24);
  assert.equal(ball.x, 313);
  assert.equal(ball.y, 313);

  const giant = launch('giant');
  approachPaddle(giant, 'left', 70);
  advance(giant, 0.08);
  assert.equal(giant.state.lastPaddle, 'left');
});

test('the dedicated Spin cycle rule still rotates automatically and changes returns for 12 seconds', () => {
  const spin = launch('spin');
  const expired = launch('spin');
  expired.state.ball.vx = 0;
  advance(spin, 0.5);
  advance(expired, 12);
  for (const game of [spin, expired]) {
    approachPaddle(game, 'left');
    game.step(0.01, still);
    assert.equal(game.state.lastPaddle, 'left');
  }
  assert.ok(Math.abs(spin.state.ball.vy) > 40);
  assert.equal(expired.state.ball.vy, 0);
  assert.equal(expired.state.left.spinAngle, 0);
});

test('shared spin requires a live rally and turns both paddles for four seconds at most once', () => {
  const game = startMatch('mix');
  const { left, right, ball } = game.state;
  game.action('ability');
  assert.equal(left.spinRemaining, 0);
  advance(game, 1.3);
  ball.vx = 0;
  advance(game, 1);
  assert.equal(left.spinAngle, 0);
  assert.equal(right.spinAngle, 0);
  assert.equal(game.state.spinReady, true);

  game.action('pause');
  game.action('ability');
  assert.equal(game.state.spinReady, true);
  game.action('resume');
  game.action('ability');
  assert.equal(game.state.spinReady, false);
  assert.equal(left.spinRemaining, 4);
  assert.equal(right.spinRemaining, 4);
  advance(game, 0.5);
  assert.ok(Math.abs(Math.sin(left.spinAngle)) > 0.99);
  assert.equal(left.spinAngle, -right.spinAngle);
  game.action('pause');
  advance(game, 2);
  assertClose(left.spinRemaining, 3.5);
  game.action('resume');
  game.action('ability');
  advance(game, 3.5);
  game.action('ability');
  for (const paddle of [left, right]) {
    assert.equal(paddle.spinRemaining, 0);
    assert.equal(paddle.spinAngle, 0);
  }
});

test('a point ends shared spin immediately, including the winning point', () => {
  const game = launch('mix');
  const { left, right, ball } = game.state;
  for (const score of [1, 2]) {
    game.action('ability');
    advance(game, 0.25);
    assert.ok(left.spinRemaining > 0 && right.spinRemaining > 0);
    Object.assign(ball, { x: -ball.width - 1, vx: -250 });
    game.step(0.01, still);
    assert.equal(game.state.scores.right, score);
    assert.equal(game.state.spinReady, false);
    for (const paddle of [left, right]) {
      assert.equal(paddle.spinRemaining, 0);
      assert.equal(paddle.spinAngle, 0);
    }
    advance(game, 1.3);
  }
  assert.equal(game.state.phase, 'ended');
  game.action('restart');
  assert.equal(left.spinRemaining, 0);
  assert.equal(right.spinRemaining, 0);
});

test('the final rally combines powers and refreshes them when the next point begins', () => {
  const game = launch('mix');
  const { ball, left, obstacle } = game.state;
  assert.equal(ball.width, 48);
  assert.equal(game.state.decoys.length, 2);
  assert.equal(left.spinRemaining, 0);
  assert.equal(game.state.right.spinRemaining, 0);
  assert.equal(game.state.spinReady, true);
  assert.equal(left.dingerReady, true);
  assert.equal(obstacle.active, true);
  approachPaddle(game, 'left');
  game.action('swing');
  advance(game, 1);
  assert.equal(game.state.scores.left, 1);
  assert.equal(left.dingerReady, true);
  assert.equal(game.state.spinReady, false);
  assert.equal(game.state.decoys.length, 0);
  advance(game, 1.3);
  assert.equal(game.state.decoys.length, 2);
  assert.equal(game.state.spinReady, true);
  assert.equal(left.spinAngle, 0);
  assert.equal(game.state.right.spinAngle, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(game.state)), game.state);
});

test('bots track with delayed reactions, difficulty affects speed and either side can fill a vacancy', () => {
  const speeds = [];
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const game = launch('none', { difficulty });
    const { left, right, ball } = game.state;
    const bots = { left: null, right: null };
    ball.vx = 0;
    game.step(0.01, bots);
    ball.y = 20;
    advance(game, 0.05, bots);
    assert.equal(left.y, 273);
    assert.equal(right.y, 273);
    advance(game, 0.4, bots);
    assertClose(left.y, right.y);
    speeds.push(273 - left.y);
  }
  assert.ok(speeds[0] > 0 && speeds[0] < speeds[1] && speeds[1] < speeds[2]);
});

test('a centered horizontal serve against an idle player does not rally forever', () => {
  const game = startMatch('none');
  advance(game, 10, {});
  assert.ok(game.state.scores.right > 0);
});
