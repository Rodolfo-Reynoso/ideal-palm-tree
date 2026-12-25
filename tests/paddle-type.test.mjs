import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntro } from '../src/js/game/intro.mjs';
import { placeLetter, placeBossLetters, ballContact } from '../src/js/game/letter-shapes.mjs';
import { alphabet } from '../src/js/game/roster.mjs';

const stationary = { left: () => 0, right: () => 0 };

test('the selectable faces have different playable contours, including the narrow strokes', () => {
  const paddle = { glyph: 'J', x: 0, y: 0, width: 74, height: 108 };
  function touches(typeface, x, y) {
    const shape = placeLetter({ ...paddle, typeface });
    return !!ballContact(shape, { x, y, width: 0, height: 0 });
  }
  for (const face of ['sans', 'serif', 'mono']) {
    assert.equal(touches(face, 68, 54), face === 'sans', 'outer edge of the rounded stem');
    assert.equal(touches(face, 49, 54), face === 'serif', 'inside edge of the serif stem');
    assert.equal(touches(face, 14, 10), face === 'mono', 'long cap on the coding face');
    assert.equal(touches(face, 25, 54), false, 'open pocket');
  }
  assert.equal(touches('serif', 68, 8), true);
  assert.equal(touches('serif', 68, 10), false, 'the thin cap must not inherit the stem width');
});

function fireAt(typeface, letter, practiceSide, height, speed = 250, angle = 0) {
  const game = createIntro({ typeface, letter, practiceSide, exhibition: 'grow' });
  game.action('start');
  const state = game.match.state;
  const { ball } = state;
  const paddle = state[practiceSide];
  const left = practiceSide === 'left';
  assert.equal(paddle.typeface, typeface);
  state.serveRemaining = 0;
  ball.x = left ? paddle.x + paddle.width + 5 : paddle.x - ball.width - 5;
  ball.y = paddle.y + paddle.height * height - ball.height / 2;
  ball.vx = (left ? -speed : speed) * Math.cos(angle);
  ball.vy = speed * Math.sin(angle);
  for (let step = 0; step < 120 && !state.lastPaddle; step++) game.step(1 / 240, stationary);
  assert.equal(state.lastPaddle, practiceSide, letter);
  assert.ok(left ? ball.vx > 0 : ball.vx < 0);
  return state;
}

test('fast grazing shots catch the fine serif and the corner of a monospace hook', () => {
  const foot = fireAt('serif', 'L', 'left', 60 / 108, 2400, 0.2);
  assert.equal(foot.impact.label, 'L · Boot');
  const tip = fireAt('mono', 'J', 'right', 51 / 108, 2400, 0.2);
  assert.equal(tip.impact.label, 'J · Flick');
});

function returnProfile(typeface, letter, side) {
  return [0.14, 0.5, 0.86].map(height => {
    const { ball } = fireAt(typeface, letter, side, height);
    return Math.round(Math.atan2(ball.vy, Math.abs(ball.vx)) * 180 / Math.PI);
  });
}

for (const typeface of ['serif', 'mono']) {
  test(typeface + ' keeps all 27 return profiles distinct and respects letter asymmetry', () => {
    const profiles = new Set();
    for (const letter of alphabet) {
      const left = returnProfile(typeface, letter, 'left');
      const right = returnProfile(typeface, letter, 'right');
      const same = left.every((angle, index) => angle === right[index]);
      assert.equal(same, 'AHIMOTUVWXY'.includes(letter), letter);
      profiles.add(left.join(','));
    }
    assert.equal(profiles.size, 27);
  });

  test(typeface + ' keeps J’s hook on the same stroke when enlarged and rotated', () => {
    const shape = placeLetter({ x: 18, y: 0, width: 74, height: 162, spinAngle: Math.PI / 2,
      glyph: 'J', typeface }, { width: 650, height: 650 });
    assert.ok(shape.x + shape.left - shape.radius >= -1e-8);
    const tip = shape.strokes.at(-1).at(-1);
    const hit = ballContact(shape, {
      x: shape.x + tip.x - 12, y: shape.y + tip.y - 12, width: 24, height: 24,
    });
    assert.equal(hit.stroke, 1);
    assert.ok(hit.u < 24 && hit.v >= 70);
  });

  test(typeface + ' follows the sideways J and leaves a playable opening between H’s legs', () => {
    const flow = createIntro({ chapter: 3, typeface });
    flow.action('skip');
    flow.action('start');
    const { boss, paddle, ball } = flow.match.state;
    assert.equal(paddle.typeface, typeface);
    assert.equal(boss.typeface, typeface);
    const [, h] = placeBossLetters(boss);
    ball.x = h.shape.x - ball.width / 2;
    ball.y = boss.y + boss.height - ball.height;
    assert.equal(ballContact(h.shape, ball), null);
    ball.y = h.shape.y;
    assert.equal(ballContact(h.shape, ball).stroke, 1);
    flow.action('restart');
    assert.equal(flow.match.state.paddle.typeface, typeface);
  });
}
