import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntro } from '../src/js/game/intro.mjs';
import { createMatch, WIDTH, HEIGHT } from '../src/js/game/match.mjs';
import { placeLetter, ballContact } from '../src/js/game/letter-shapes.mjs';
import { alphabetStrokes } from '../src/js/game/alphabet-strokes.mjs';
import { alphabet } from '../src/js/game/roster.mjs';
import { bounceHint } from '../src/js/game/letter-rebounds.mjs';

const still = { left: () => 0, right: () => 0 };
const speed = ball => Math.hypot(ball.vx, ball.vy);

function practice(letter, practiceSide = 'left') {
  const flow = createIntro({ exhibition: 'grow', letter, practiceSide });
  flow.action('start');
  return flow.match;
}

function fireAt(game, side, height, pace = 250, angle = 0) {
  const state = game.state;
  const paddle = state[side];
  const ball = state.ball;
  state.serveRemaining = 0;
  state.serveVelocity = null;
  ball.x = side === 'left' ? paddle.x + paddle.width + 5 : paddle.x - ball.width - 5;
  ball.y = paddle.y + paddle.height * height - ball.height / 2;
  ball.vx = (side === 'left' ? -pace : pace) * Math.cos(angle);
  ball.vy = pace * Math.sin(angle);
  for (let step = 0; step < 150 && state.lastPaddle !== side; step++) game.step(1 / 240, still);
  assert.equal(state.lastPaddle, side, paddle.glyph + ' missed at ' + height);
  return ball;
}

test('the story tutorial and every rally use the actual protagonists, independently of online powers', () => {
  for (const [chapter, rival] of [[0, 'N'], [2, 'Y'], [4, 'N'], [5, 'N']]) {
    const flow = createIntro({ chapter });
    flow.action('skip');
    const state = flow.match.state;
    assert.equal(state.left.glyph, 'J');
    assert.equal(state.right.glyph, rival);
    assert.equal(state.left.letter, undefined);
  }
  const story = createIntro();
  story.action('advance');
  story.action('advance');
  assert.equal(story.match.state.left.glyph, 'J');
  assert.equal(createIntro({ exhibition: 'none' }).match.state.left.glyph, undefined);
  assert.equal(createMatch({ letters: { left: 'J', right: 'N' } }).state.left.glyph, undefined);
});

test('the ball fits through the opening of J, the middle of O and the gap above the Y fork', () => {
  for (const [glyph, x, y] of [['J', 24, 43], ['O', 37, 54], ['Y', 37, 12]]) {
    const shape = placeLetter({ x: 0, y: 0, width: 74, height: 108, glyph });
    assert.equal(ballContact(shape, { x: x - 12, y: y - 12, width: 24, height: 24 }), null, glyph);
  }
  const game = practice('L');
  const ball = fireAt(game, 'left', 0.5);
  assert.ok(ball.x < game.state.left.x + 23, 'shot must reach the thin upright of L');
  assert.equal(game.state.leftReturns, 1);
});

test('J automatically chops from the cap, drives from the stem and bends upward on the hook', () => {
  const cap = fireAt(practice('J'), 'left', 0.12);
  const stem = fireAt(practice('J'), 'left', 0.5);
  const game = practice('J');
  const hook = fireAt(game, 'left', 0.85);
  assert.ok(cap.vy > 140);
  assert.ok(Math.abs(stem.vy) < 1);
  assert.ok(hook.vy < 0);
  assert.equal(game.state.impact.label, 'J · Scoop');
  game.action('pause');
  const frozen = structuredClone(game.state);
  game.step(0.1, still);
  assert.deepEqual(game.state, frozen);
  game.action('resume');
  for (let i = 0; i < 4; i++) game.step(0.1, still);
  assert.ok(hook.vy < -165);
  assert.ok(Math.abs(speed(hook) - 260) < 1e-6);
  assert.equal(game.state.leftReturns, 1);
});

test('N crosses high and low hits, Y separates fork and stem, and a smash misses empty air', () => {
  function storyMatch(chapter) {
    const flow = createIntro({ chapter });
    flow.action('skip');
    flow.action('start');
    return flow.match;
  }
  assert.ok(fireAt(storyMatch(0), 'right', 0.18).vy > 0);
  assert.ok(fireAt(storyMatch(0), 'right', 0.82).vy < 0);
  assert.ok(fireAt(storyMatch(2), 'right', 0.18).vy < 0);
  assert.ok(fireAt(storyMatch(2), 'right', 0.82).vy > 0);
  const game = storyMatch(2);
  const state = game.state;
  state.serveRemaining = 0;
  state.dingerSide = 'left';
  Object.assign(state.ball, { x: state.right.x - 22, y: state.right.y + 69, vx: 700, vy: 0 });
  game.step(1 / 240, still);
  assert.equal(state.scores.left, 0);
  game.step(0.06, still);
  assert.equal(state.scores.left, 1);
});

test('all 27 silhouettes have distinct return profiles and an automatic skill with no power input', () => {
  assert.deepEqual(Object.keys(alphabetStrokes), alphabet);
  const profiles = new Set();
  for (const glyph of alphabet) {
    assert.ok(bounceHint(glyph));
    const angles = [];
    for (const height of [0.14, 0.5, 0.86]) {
      const game = practice(glyph);
      const ball = fireAt(game, 'left', height);
      assert.equal(game.state.leftReturns, 1);
      assert.ok(ball.vx > 0);
      assert.ok(Math.abs(speed(ball) - 260) < 1e-6);
      assert.ok(game.state.impact.label.startsWith(glyph + ' · '));
      angles.push(Math.round(Math.atan2(ball.vy, ball.vx) * 180 / Math.PI));
    }
    profiles.add(angles.join(','));
  }
  assert.equal(profiles.size, alphabet.length);
});

test('only asymmetric letters change the flight of a shot when switching sides', () => {
  const symmetric = 'AHIMOTUVWXY';
  for (const glyph of alphabet) {
    let hasDifferentReturn = false;
    for (const height of [0.14, 0.3, 0.5, 0.7, 0.86]) {
      const left = fireAt(practice(glyph), 'left', height);
      const right = fireAt(practice(glyph, 'right'), 'right', height);
      assert.ok(left.vx > 0 && right.vx < 0, glyph);
      assert.ok(Math.abs(speed(left) - speed(right)) < 1e-6, glyph);
      if (Math.abs(left.vy - right.vy) > 1e-6) hasDifferentReturn = true;
    }
    assert.equal(hasDifferentReturn, !symmetric.includes(glyph), glyph);
  }
});

test('J stays upright on the right so the ball can reach its pocket or flick off the tip', () => {
  const pocket = practice('J', 'right');
  const middle = fireAt(pocket, 'right', 0.5);
  assert.ok(middle.x > pocket.state.right.x + 25);
  assert.equal(pocket.state.impact.label, 'J · Pocket');
  assert.equal(middle.vy, 0);

  const tip = practice('J', 'right');
  const flick = fireAt(tip, 'right', 0.86);
  assert.equal(tip.state.impact.label, 'J · Flick');
  assert.ok(flick.vy < -175);
});

test('switching sides reverses the low return on L and the diagonal shot on Z', () => {
  assert.ok(fireAt(practice('L'), 'left', 0.86).vy < 0);
  assert.ok(fireAt(practice('L', 'right'), 'right', 0.86).vy > 0);
  assert.ok(fireAt(practice('Z'), 'left', 0.5).vy < 0);
  assert.ok(fireAt(practice('Z', 'right'), 'right', 0.5).vy > 0);
});

test('deep shots leave through the opening without crossing another stroke or scoring a second hit', () => {
  for (const [glyph, side, height, angle] of [['E', 'left', 76, 0], ['J', 'right', 27, 0.6]]) {
    const game = practice(glyph, side);
    const shape = placeLetter(game.state[side]);
    const ball = fireAt(game, side, height / 108, 250, angle);
    assert.equal(game.state.impact.label, glyph + ' · Rebound');
    assert.ok(Math.abs(ball.vy + 260 * Math.sin(angle)) < 1e-6);
    for (let frame = 0; frame < 90; frame++) {
      game.step(1 / 240, still);
      assert.ok((ballContact(shape, ball)?.depth ?? 0) < 0.25, glyph);
      assert.ok(Math.abs(speed(ball) - 260) < 1e-6, glyph);
    }
  }
});

test('rotation and growth transform the same strokes that receive the shot', () => {
  const paddle = { x: 18, y: 0, width: 74, height: 162, glyph: 'J', spinAngle: Math.PI / 2 };
  const shape = placeLetter(paddle, { width: WIDTH, height: HEIGHT });
  assert.ok(shape.x + shape.left - shape.radius >= -1e-8);
  const hook = shape.strokes[1].at(-1);
  const hit = ballContact(shape, {
    x: shape.x + hook.x - 12, y: shape.y + hook.y - 12, width: 24, height: 24,
  });
  assert.ok(hit.v >= 70);
  assert.equal(hit.stroke, 1);
});

test('a fast shot reaches a narrow stroke and the active power still overrides its normal flight', () => {
  const game = practice('L');
  for (let i = 0; i < 13; i++) game.step(0.1, still);
  game.action('ability');
  const ball = fireAt(game, 'left', 0.9, 2400);
  assert.ok(ball.vx > 2400);
  assert.equal(ball.vy, 0);
  assert.equal(game.state.left.abilityArmed, false);
  assert.equal(game.state.leftReturns, 1);
});
