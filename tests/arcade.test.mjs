import test from 'node:test';
import assert from 'node:assert/strict';
import { createArcade } from '../src/js/game/arcade.mjs';
import { placeBossLetters } from '../src/js/game/letter-shapes.mjs';
import { WIDTH, HEIGHT } from '../src/js/game/match.mjs';

function start(kind, difficulty = 'normal', serve = 0.75) {
  const game = createArcade({ kind, difficulty, random: () => serve });
  game.action('start');
  game.action('start');
  return game;
}

function followBall({ paddle, ball, serveRemaining }) {
  const distance = ball.x + ball.width / 2 - paddle.x - paddle.width / 2;
  if (serveRemaining > 0 || Math.abs(distance) < 5) return 0;
  return Math.sign(distance);
}

function playUntil(game, finished, control = followBall, fps = 60) {
  for (let frame = 0; frame < fps * 60; frame++) {
    if (finished(game.state)) return;
    // Read the ball once per rendered frame. The controller has no access to future shots.
    const direction = control(game.state);
    game.step(1 / fps, { left: () => direction });
  }
  assert.fail('Arcade objective not reached within one minute');
}

function dropOnJ(kind, fraction) {
  const game = start(kind);
  const { ball, paddle } = game.state;
  game.state.serveRemaining = 0;
  game.state.serveVelocity = null;
  ball.x = paddle.x + fraction * paddle.width - ball.width / 2;
  ball.y = paddle.y - ball.height - 1;
  ball.vx = 0;
  ball.vy = 345;
  return game;
}

for (const kind of ['job', 'boss']) {
  test(`${kind} only scoops on the actual curve of the sideways J`, () => {
    const game = dropOnJ(kind, 0.95);
    const { state } = game;
    const { ball, paddle } = state;
    game.step(1 / 60);
    assert.ok(ball.y + ball.height > paddle.y);
    assert.equal(state.leftReturns, 0, 'empty space above the hook cannot bounce the ball');
    assert.equal(state.impact, null);
    playUntil(game, s => s.leftReturns === 1, () => 0);
    assert.equal(state.impact.label, 'J · Scoop');
    assert.ok(state.impact.y > paddle.y);
    assert.ok(ball.vy < 0 && ball.vx > 0);
    for (let frame = 0; frame < 30; frame++) game.step(1 / 60);
    assert.equal(state.leftReturns, 1);
    assert.equal(state.scoopRemaining, 0);
    assert.equal(state.impact, null);
    assert.ok(ball.vy < 0 && ball.vx < 0, 'the rising shot curls back across the court');
    assert.ok(Math.abs(Math.hypot(ball.vx, ball.vy) - 345) < 1e-6);
  });

  test(`${kind} distinguishes a center catch from a bank at the left edge`, () => {
    const center = dropOnJ(kind, 0.5);
    const left = dropOnJ(kind, 0.17);
    for (const game of [center, left]) {
      game.step(1 / 60);
      assert.equal(game.state.leftReturns, 1);
      assert.equal(game.state.scoopRemaining, 0);
      assert.ok(game.state.ball.vy < 0);
    }
    assert.equal(center.state.impact.label, 'J · Aim');
    assert.equal(left.state.impact.label, 'J · Bank');
    assert.ok(left.state.ball.vx < -150);
  });

  test(`${kind} cannot return a falling ball from the underside of the J stem`, () => {
    const game = dropOnJ(kind, 0.5);
    const { ball, paddle } = game.state;
    ball.y = paddle.y + paddle.height * 0.22;
    playUntil(game, s => s.lives < s.maxLives, () => 0);
    assert.equal(game.state.leftReturns, 0);
    assert.equal(game.state.impact, null);
    assert.equal(game.state.scoopRemaining, 0);
  });

  test(`${kind} cannot slide the inside of the hook underneath a miss`, () => {
    const game = dropOnJ(kind, 0.55);
    const { ball, paddle } = game.state;
    ball.y = paddle.y + paddle.height * 0.57;
    game.step(1 / 30, { left: () => -1 });
    assert.equal(game.state.leftReturns, 0);
    assert.equal(game.state.impact, null);
    assert.ok(ball.vy > 0);
  });

  test(`${kind} holds its serve during pause, and the shot matches the preview`, () => {
    const game = createArcade({ kind, random: () => 0.75 });
    const { state } = game;
    game.step(0.1);
    assert.equal(state.phase, 'intro');
    game.action('start');
    assert.equal(state.phase, 'ready');
    game.action('start');
    const shot = { ...state.serveVelocity };
    assert.equal(Math.sign(shot.vy), kind === 'job' ? -1 : 1);
    game.action('pause');
    const frozen = structuredClone(state);
    game.step(2, { left: () => 1 });
    assert.deepEqual(state, frozen);
    game.action('resume');
    playUntil(game, s => !s.serveRemaining);
    assert.equal(state.serveVelocity, null);
    assert.deepEqual({ vx: state.ball.vx, vy: state.ball.vy }, shot);
  });

  test(`${kind} can be beaten through ordinary paddle movement on every difficulty`, () => {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      for (const fps of [30, 60, 144]) {
        for (const serve of [0.25, 0.75]) {
          const game = start(kind, difficulty, serve);
          playUntil(game, s => s.phase === 'ended', followBall, fps);
          const { state } = game;
          assert.equal(state.winner, 'left');
          assert.equal(state.remaining, 0);
          assert.equal(state.lives, state.maxLives);
          assert.ok(state.leftReturns > 0);
          assert.equal(state.bricks.some(brick => brick.active), false);
          if (state.boss) assert.equal(state.boss.hp, 0);
        }
      }
    }
  });

  test(`${kind} idle play runs out of lives, then restart restores all objectives`, () => {
    const game = start(kind);
    const { state } = game;
    playUntil(game, s => s.phase === 'ended', () => 0);
    assert.equal(state.winner, 'right');
    assert.equal(state.lives, 0);
    const finished = structuredClone(state);
    game.step(0.1, { left: () => -1 });
    assert.deepEqual(state, finished);
    game.action('restart');
    assert.equal(state.phase, 'ready');
    assert.equal(state.winner, null);
    assert.equal(state.lives, state.maxLives);
    assert.equal(state.remaining, kind === 'job' ? 8 : 3);
    assert.equal(state.leftReturns, 0);
    assert.equal(state.elapsed, 0);
  });
}

test('JoB lets the player position the serve and clamps the paddle at both ends', () => {
  const game = start('job');
  const { paddle, ball } = game.state;
  for (let i = 0; i < 10; i++) game.step(0.1, { left: () => -1 });
  assert.equal(paddle.x, 0);
  assert.equal(ball.x + ball.width / 2, paddle.width / 2);
  for (let i = 0; i < 12; i++) game.step(0.1, { left: () => 1 });
  assert.equal(paddle.x + paddle.width, WIDTH);
});

test('cleared packages stay cleared on the next life', () => {
  const game = start('job');
  const { state } = game;
  playUntil(game, s => s.remaining < s.total);
  const packages = structuredClone(state.bricks);
  assert.equal(state.remaining, 7);
  state.ball.y = HEIGHT + 1;
  game.step(1 / 60);
  assert.equal(state.lives, 2);
  assert.deepEqual(state.bricks, packages);
  assert.equal(state.remaining, 7);
  assert.ok(state.serveRemaining > 0);
});

function sendAtBoss(aimX) {
  const game = start('boss');
  const { boss, ball } = game.state;
  game.state.serveRemaining = 0;
  game.state.serveVelocity = null;
  boss.vx = 0;
  const [o, h] = placeBossLetters(boss);
  ball.x = aimX(o.shape, h.shape) - ball.width / 2;
  ball.y = boss.y + boss.height + 1;
  ball.vx = 0;
  ball.vy = -345;
  return game;
}

test('O angles wide toward the open side while H drives straight down', () => {
  const wide = sendAtBoss(o => o.x);
  const drop = sendAtBoss((o, h) => h.x + h.right);
  for (const game of [wide, drop]) {
    game.step(1 / 60);
    assert.equal(game.state.boss.hp, 2);
    assert.ok(game.state.ball.vy > 0);
    assert.ok(Math.abs(Math.hypot(game.state.ball.vx, game.state.ball.vy) - 375) < 1e-6);
  }
  assert.equal(wide.state.impact.label, 'O · Wide');
  assert.ok(wide.state.ball.vx < 0);
  assert.equal(drop.state.impact.label, 'H · Drop');
  assert.equal(drop.state.ball.vx, 0);
  const otherSide = sendAtBoss(o => o.x);
  otherSide.state.paddle.x = 0;
  otherSide.step(1 / 60);
  assert.ok(otherSide.state.ball.vx > 0);
});

test('the ball can travel between the legs of H until it meets the crossbar', () => {
  const game = sendAtBoss((o, h) => h.x);
  const { ball, boss } = game.state;
  game.step(0.08);
  assert.ok(ball.y + ball.height < boss.y + boss.height);
  assert.ok(ball.vy < 0);
  assert.equal(boss.hp, 3);
  assert.equal(game.state.impact, null);
  game.step(0.06);
  assert.equal(boss.hp, 2);
  assert.equal(game.state.impact.label, 'H · Drop');
  assert.ok(ball.vy > 0);
});

test('the minus indicator beside H has no invisible collision surface', () => {
  const game = sendAtBoss((o, h) => h.x + h.right + 35);
  playUntil(game, s => s.ball.vy > 0, () => 0);
  assert.equal(game.state.boss.hp, 3);
  assert.equal(game.state.impact, null);
  assert.ok(game.state.ball.y < game.state.boss.y);
});

test('OH loses one charge per hit and sends progressively faster counterattacks', () => {
  const game = start('boss');
  const { state } = game;
  let speed = Math.hypot(state.serveVelocity.vx, state.serveVelocity.vy);
  for (const hp of [2, 1]) {
    playUntil(game, s => s.boss.hp === hp);
    assert.equal(state.remaining, hp);
    assert.ok(state.boss.flash > 0);
    assert.ok(state.ball.vy > 0);
    const counterSpeed = Math.hypot(state.ball.vx, state.ball.vy);
    assert.ok(counterSpeed > speed);
    speed = counterSpeed;
    game.action('pause');
    const frozen = structuredClone(state);
    game.step(0.1);
    assert.deepEqual(state, frozen);
    game.action('resume');
  }
  playUntil(game, s => s.phase === 'ended');
  assert.equal(state.winner, 'left');
  assert.equal(state.leftReturns, 3);
  assert.equal(state.boss.hp, 0);
});
