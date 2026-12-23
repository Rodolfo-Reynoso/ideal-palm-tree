import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, HEIGHT, WIDTH } from '../src/js/game/match.mjs';
import { abilities } from '../src/js/game/letters.mjs';

const alphabet = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const still = { left: () => 0, right: () => 0 };
const down = { left: () => 1, right: () => 1 };
const magnitude = ball => Math.hypot(ball.vx, ball.vy);
const heading = ball => Math.atan2(ball.vy, Math.abs(ball.vx));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' ≠ ' + expected);

function play(left, right = null, options = {}) {
  const game = createMatch({ letters: { left, right }, power: 'none', random: () => 0.5, ...options });
  game.action('start');
  game.action('start');
  return game;
}

function launch(game) {
  for (let i = 0; i < 300 && game.state.serveRemaining; i++) game.step(1 / 240, still);
  assert.equal(game.state.serveRemaining, 0);
  return game;
}

function advance(game, seconds, controller = still) {
  for (let i = 0; i < Math.round(seconds * 100); i++) game.step(0.01, controller);
}

function returnBall(game, side = 'left', offset = 0) {
  const { ball } = game.state;
  const paddle = game.state[side];
  const left = side === 'left';
  Object.assign(ball, {
    x: left ? paddle.x + paddle.width + 0.1 : paddle.x - ball.width - 0.1,
    y: paddle.y + (paddle.height - ball.height) / 2 + offset,
    vx: left ? -250 : 250, vy: 0,
  });
  game.step(0.001, still);
  assert.equal(game.state.lastPaddle, side);
  assert.equal(Math.sign(ball.vx), left ? 1 : -1);
  return ball;
}

function shot(letter, offset = 0) {
  const game = launch(play(letter));
  game.action('ability');
  returnBall(game, 'left', offset);
  return game;
}

test('every letter has a distinct card and can activate once per rally on either side', () => {
  assert.deepEqual(Object.keys(abilities), [...alphabet]);
  assert.equal(new Set(Object.values(abilities).map(card => card.name)).size, alphabet.length);
  for (const letter of alphabet) {
    const game = play(letter, letter);
    const { left, right, ball } = game.state;
    assert.ok(abilities[letter].description);
    game.action('ability');
    assert.equal(left.abilityReady, false);
    assert.equal(game.state.notice, '');
    launch(game);
    for (const side of ['left', 'right']) {
      const player = game.state[side];
      assert.equal(player.abilityReady, true);
      game.action('ability', side);
      assert.equal(player.abilityReady, false);
      assert.equal(player.abilityArmed, !!abilities[letter].onReturn);
      assert.equal(game.state.notice, letter + ' · ' + abilities[letter].name);
      const activated = structuredClone(game.state);
      game.action('ability', side);
      assert.deepEqual(game.state, activated);
    }
    game.action('pause');
    const paused = structuredClone(game.state);
    advance(game, 1);
    assert.deepEqual(game.state, paused);
    game.action('resume');
    if (abilities[letter].onReturn) {
      returnBall(game);
      assert.equal(left.abilityArmed, false);
      assert.equal(right.abilityArmed, true);
      returnBall(game, 'right');
      assert.equal(right.abilityArmed, false);
    }
    assert.deepEqual(game.state.scores, { left: 0, right: 0 });
    Object.assign(ball, { x: WIDTH + 2, vx: 260, vy: 0 });
    game.step(0.01, still);
    assert.equal(game.state.scores.left, 1);
    for (const paddle of [left, right]) {
      assert.equal(paddle.height, 104);
      assert.equal(paddle.abilityRemaining, 0);
      assert.equal(paddle.abilityReady, false);
      assert.equal(paddle.abilityArmed, false);
    }
    launch(game);
    assert.equal(left.abilityReady, true);
    assert.equal(right.abilityReady, true);
    assert.equal(ball.width, 24);
    assert.equal(game.state.decoys.length, 0);
  }
});

test('A, Y, C, K and L steer a real return using both halves of the court', () => {
  const apex = shot('A').state.ball;
  near(heading(apex), -40 * Math.PI / 180);
  near(magnitude(apex), 260 * 1.15);
  const yank = shot('Y').state.ball;
  near(heading(yank), 40 * Math.PI / 180);
  near(magnitude(yank), 260 * 1.15);
  const cut = shot('C', 26).state.ball;
  near(heading(cut), -Math.PI * 0.18);
  near(magnitude(cut), 260 * 1.2);
  const keep = launch(play('K'));
  keep.state.right.y = 60;
  keep.action('ability');
  const ball = returnBall(keep);
  near(325 + ball.vy / ball.vx * (588 - 62 - ball.width), 60 + 52 + 160);
  const laser = shot('L', -38).state.ball;
  near(laser.vx, 325);
  near(laser.vy, 0);
});

test('J, X, V and S change speed with different costs and timing', () => {
  near(magnitude(shot('J').state.ball), 364);
  const express = shot('X');
  near(magnitude(express.state.ball), 416);
  advance(express, 0.1, down);
  near(express.state.left.y, 273 + 18.5);
  const volley = shot('V');
  near(magnitude(volley.state.ball), 312);
  advance(volley, 0.1);
  near(magnitude(returnBall(volley)), 312);
  volley.state.ball.vx = 0;
  advance(volley, 6);
  near(magnitude(returnBall(volley)), 260);
  const surge = shot('S');
  near(magnitude(surge.state.ball), 260);
  advance(surge, 0.5);
  near(magnitude(surge.state.ball), 260 * 1.275);
  advance(surge, 0.5);
  near(magnitude(surge.state.ball), 403);

  const contested = launch(play('S', 'B'));
  contested.action('ability');
  returnBall(contested);
  advance(contested, 0.5);
  contested.action('ability', 'right');
  advance(contested, 0.5);
  near(magnitude(contested.state.ball), 403 * 0.7);
});

test('G, U and Ñ bend the shot, Z changes direction once, and R powers up after a wall', () => {
  for (const letter of ['G', 'U', 'Ñ']) {
    const game = shot(letter);
    advance(game, 0.25);
    const ball = game.state.ball;
    assert.equal(Math.sign(ball.vy), letter === 'U' ? -1 : 1);
    near(magnitude(ball), 260);
    advance(game, 0.5);
    assert.equal(Math.sign(ball.vy), letter === 'G' ? 1 : -1);
  }
  const zigzag = shot('Z');
  const zig = zigzag.state.ball;
  assert.ok(zig.vy > 0);
  advance(zigzag, 1.1);
  assert.ok(zig.vy < 0);
  const downward = zig.vy;
  advance(zigzag, 0.2);
  near(zig.vy, downward);
  const bounced = shot('Z', 26);
  bounced.state.ball.y = HEIGHT - 25;
  advance(bounced, 0.1);
  assert.ok(bounced.state.ball.vy < 0);
  advance(bounced, 1.1);
  assert.ok(bounced.state.ball.vy > 0);
  const bank = shot('R');
  const ball = bank.state.ball;
  assert.ok(ball.vy > 0);
  advance(bank, 1.55);
  assert.ok(ball.vy < 0);
  near(magnitude(ball), 260 * 1.35 + 10);
});

test('E, N and W compose with the gold block, stay in bounds and expire independently', () => {
  const game = launch(play('E', 'N'));
  const { left } = game.state;
  left.boostRemaining = 10;
  left.y = HEIGHT - left.height;
  game.state.ball.vx = 0;
  game.action('ability');
  game.action('ability', 'right');
  near(left.height, 104 * 1.5 * 1.4 * 0.75);
  advance(game, 3, down);
  near(left.height, 104 * 1.5 * 1.4);
  near(left.y + left.height, HEIGHT);
  advance(game, 1, down);
  near(left.height, 156);
  assert.ok(left.y + left.height <= HEIGHT);
  advance(game, 0.1, down);
  near(left.y + left.height, HEIGHT);
  const wall = launch(play('W'));
  wall.action('ability');
  near(wall.state.left.height, 104 * 1.65);
  advance(wall, 0.1, down);
  near(wall.state.left.y + wall.state.left.height / 2, 325 + 37 * 0.8);
});

test('F and I modify opposite movement speeds, P recenters and H cannot jump out of bounds', () => {
  const sprint = launch(play('F', 'I'));
  sprint.action('ability');
  sprint.action('ability', 'right');
  advance(sprint, 0.1, down);
  near(sprint.state.left.y, 273 + 37 * 1.5 * 0.75);
  near(sprint.state.right.y, 273 + 37);
  const jump = launch(play('P', 'H'));
  jump.state.left.y = 0;
  jump.state.right.y = 80;
  jump.state.ball.y = 0;
  jump.action('ability');
  jump.action('ability', 'right');
  near(jump.state.right.y, 0);
  near(jump.state.left.y, 273);
  advance(jump, 0.1, down);
  near(jump.state.left.y, 273 + 37 * 1.35);
});

test('M only assists an idle paddle against an incoming ball and Q clears dash recovery', () => {
  const assist = launch(play('M', 'Q'));
  const { ball, left, right } = assist.state;
  Object.assign(ball, { y: 120, vx: -250 });
  assist.action('ability');
  assist.action('dash-down', 'right');
  advance(assist, 0.2);
  near(left.y, 273 - 160 * 0.2);
  assert.ok(right.recoveryRemaining > 0);
  assist.action('ability', 'right');
  assert.equal(right.recoveryRemaining, 0);
  assist.action('dash-up', 'right');
  advance(assist, 0.12, down);
  near(right.y, 273);
  near(right.recoveryRemaining, 0);
  near(left.y, 273 - 160 * 0.2 + 370 * 0.12);
});

test('B brakes without changing direction, T spins the rival and D decoys cannot score', () => {
  const game = launch(play('B', 'T'));
  Object.assign(game.state.ball, { vx: -200, vy: 150 });
  game.action('ability');
  near(game.state.ball.vx, -140);
  near(game.state.ball.vy, 105);
  game.action('ability', 'right');
  advance(game, 0.5);
  assert.ok(game.state.left.spinAngle > 0);
  assert.equal(game.state.right.spinAngle, 0);
  assert.ok(returnBall(game).vy > 0);
  const doubles = shot('D');
  assert.equal(doubles.state.decoys.length, 2);
  doubles.state.ball.vx = 0;
  advance(doubles, 4);
  assert.equal(doubles.state.decoys.length, 0);
  assert.deepEqual(doubles.state.scores, { left: 0, right: 0 });
});

test('O growth respects the ceiling and survives a duplicate owner leaving', () => {
  const game = launch(play('O', 'O'));
  const { ball } = game.state;
  Object.assign(ball, { vx: 0, y: 0 });
  game.action('ability');
  assert.equal(ball.width, 48);
  assert.equal(ball.y, 0);
  advance(game, 1);
  game.action('ability', 'right');
  game.setLetter('left', null);
  assert.equal(ball.width, 48);
  advance(game, 5);
  assert.equal(ball.width, 24);
});

test('the final point clears active letter effects without a new serve', () => {
  const game = launch(play('E', 'O', { targetScore: 1 }));
  game.action('ability');
  game.action('ability', 'right');
  const { left, ball } = game.state;
  assert.ok(left.height > 104);
  assert.equal(ball.width, 48);
  Object.assign(ball, { x: WIDTH + 1, vx: 250 });
  game.step(0.01, still);
  assert.equal(game.state.phase, 'ended');
  assert.equal(left.height, 104);
  assert.equal(ball.width, 24);
  assert.equal(left.abilityReady, false);
});

test('leaving removes unspent, armed and timed powers, while restart refreshes the remaining players', () => {
  const game = launch(play('N', 'J'));
  game.action('ability');
  game.action('ability', 'right');
  assert.equal(game.state.right.height, 78);
  game.setLetter('left', null);
  game.setLetter('right', null);
  assert.equal(game.state.right.height, 104);
  assert.equal(game.state.right.abilityArmed, false);
  assert.equal(game.state.left.abilityReady, false);
  game.setLetter('right', 'Ñ');
  game.action('restart');
  assert.equal(game.state.right.abilityReady, false);
  game.action('start');
  launch(game);
  assert.equal(game.state.right.abilityReady, true);
  assert.equal(game.state.left.abilityReady, false);
  const before = structuredClone(game.state);
  game.action('ability');
  assert.deepEqual(game.state, before);
  for (const options of [{ practice: true }, { letters: null }, { letters: { left: 'constructor' } }]) {
    const testGame = launch(play('J', null, options));
    const snapshot = structuredClone(testGame.state);
    testGame.action('ability');
    assert.deepEqual(testGame.state, snapshot);
  }
});
