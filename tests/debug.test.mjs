import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, WIDTH } from '../src/js/game/match.mjs';
import { ballSpeedText } from '../src/js/game/debug.mjs';

const still = { left: () => 0, right: () => 0 };
function launch(m) {
  for (let i = 0; i < 300 && m.state.serveRemaining > 0; i++) m.step(1 / 240, still);
  assert.equal(m.state.serveRemaining, 0);
}

test('debug counter measures actual velocity magnitude, including diagonals, signs and fractions', () => {
  const m = createMatch();
  Object.assign(m.state.ball, { vx: -150, vy: 200 });
  m.state.ballSpeed = 999; // A configured speed must not override measured velocity.
  assert.equal(ballSpeedText(m.state), 'Ball speed: 250.0 px/s');
  Object.assign(m.state.ball, { vx: 3, vy: -4 });
  assert.equal(ballSpeedText(m.state), 'Ball speed: 5.0 px/s');
  Object.assign(m.state.ball, { vx: -12.345, vy: 0 });
  assert.equal(ballSpeedText(m.state), 'Ball speed: 12.3 px/s');
});

test('intro, stationary serve, launch, and pause show measured speed with accurate state labels', () => {
  const m = createMatch({ random: () => 0.8 });
  assert.equal(ballSpeedText(m.state), 'Ball speed: 0.0 px/s');
  m.action('start'); m.action('start');
  assert.equal(ballSpeedText(m.state), 'Ball speed: 0.0 px/s · next serve: 250.0 px/s');
  m.action('pause');
  const pausedServe = ballSpeedText(m.state);
  assert.equal(pausedServe, 'Ball speed: 0.0 px/s · paused (stored velocity) · next serve: 250.0 px/s');
  m.step(0.1); assert.equal(ballSpeedText(m.state), pausedServe);
  m.action('resume'); launch(m);
  assert.equal(ballSpeedText(m.state), 'Ball speed: 250.0 px/s');
  m.action('pause');
  assert.equal(ballSpeedText(m.state), 'Ball speed: 250.0 px/s · paused (stored velocity)');
  m.action('resume'); assert.equal(ballSpeedText(m.state), 'Ball speed: 250.0 px/s');
});

test('point, restart, and match ending update the counter without retaining old velocity', () => {
  const m = createMatch({ random: () => 0.8 });
  m.action('start'); m.action('start'); launch(m);
  Object.assign(m.state.ball, { x: WIDTH + 1, y: 500, vx: 600, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(ballSpeedText(m.state), 'Ball speed: 0.0 px/s · next serve: 250.0 px/s');
  launch(m);
  Object.assign(m.state.ball, { x: WIDTH + 1, y: 500, vx: 600, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(m.state.phase, 'ended');
  assert.equal(ballSpeedText(m.state), 'Ball speed: 0.0 px/s · match ended');
  m.action('restart');
  assert.equal(ballSpeedText(m.state), 'Ball speed: 0.0 px/s · next serve: 250.0 px/s');
});

test('measurement does not mutate match state', () => {
  const m = createMatch();
  const before = structuredClone(m.state);
  ballSpeedText(m.state); assert.deepEqual(m.state, before);
});

test('counter follows real paddle-collision velocities without changing gameplay', t => {
  const m = createMatch({ random: () => 0.8 });
  m.action('start'); m.action('start'); launch(m);
  const measured = [Number(Math.hypot(m.state.ball.vx, m.state.ball.vy).toFixed(8))];
  for (const side of ['left', 'right', 'left', 'right', 'left', 'right']) {
    const p = m.state[side], b = m.state.ball;
    const incomingSpeed = Math.hypot(b.vx, b.vy);
    Object.assign(b, { x: side === 'left' ? p.x + p.width + 0.05 : p.x - b.width - 0.05,
      y: p.y + p.height / 2 - b.height / 2 + 10,
      vx: side === 'left' ? -incomingSpeed : incomingSpeed, vy: 0 });
    m.step(1 / 240, still);
    assert.equal(m.state.lastPaddle, side);
    assert.equal(Math.sign(b.vx), side === 'left' ? 1 : -1);
    const magnitude = Math.hypot(b.vx, b.vy);
    measured.push(Number(magnitude.toFixed(8)));
    assert.equal(ballSpeedText(m.state), `Ball speed: ${magnitude.toFixed(1)} px/s`);
  }
  t.diagnostic(`Measured launch -> alternating paddle hits (px/s): ${measured.join(' -> ')}`);
});
