import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, WIDTH, HEIGHT } from '../src/js/game/match.mjs';
import { ballSpeedText } from '../src/js/game/debug.mjs';

const still = { left: () => 0, right: () => 0 };
const magnitude = b => Math.hypot(b.vx, b.vy);
const assertSpeed = (m, expected) => assert.ok(Math.abs(magnitude(m.state.ball) - expected) < 1e-7,
  `expected ${expected}, measured ${magnitude(m.state.ball)}`);
function launch(m) {
  for (let i = 0; i < 300 && m.state.serveRemaining > 0; i++) m.step(1 / 240, still);
  assert.equal(m.state.serveRemaining, 0);
}
function playing() {
  const m = createMatch({ random: () => 0.8 });
  m.action('start'); m.action('start'); launch(m);
  return m;
}
function hitPaddle(m, side, offset = 0) {
  const p = m.state[side], b = m.state.ball, speed = magnitude(b);
  Object.assign(b, { x: side === 'left' ? p.x + p.width + 0.05 : p.x - b.width - 0.05,
    y: p.y + p.height / 2 + offset * p.height / 2 - b.height / 2,
    vx: side === 'left' ? -speed : speed, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(m.state.lastPaddle, side);
  assert.equal(Math.sign(b.vx), side === 'left' ? 1 : -1);
}
function hitWall(m, side) {
  const b = m.state.ball, speed = magnitude(b);
  Object.assign(b, { x: 200, y: side === 'top' ? 0.05 : HEIGHT - b.height - 0.05,
    vx: speed * 0.6, vy: speed * 0.8 * (side === 'top' ? -1 : 1) });
  m.step(1 / 240, still);
  assert.equal(Math.sign(b.vy), side === 'top' ? 1 : -1);
}
function hitBonus(m) {
  const b = m.state.ball, o = m.state.obstacle, speed = magnitude(b);
  Object.assign(b, { x: o.x + 10, y: o.y - b.height - 0.05, vx: 0, vy: speed });
  m.step(1 / 240, still);
  assert.ok(b.vy < 0);
}

test('every solid collider adds exactly 10 to magnitude while retaining bounce angles', t => {
  const m = playing(), sequence = [magnitude(m.state.ball)];
  const events = ['left', 'top', 'bonus', 'right', 'bottom', 'bonus'];
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event === 'left' || event === 'right') {
      const offset = 0.5; hitPaddle(m, event, offset);
      const angle = offset * Math.PI * 0.36, speed = magnitude(m.state.ball);
      assert.ok(Math.abs(m.state.ball.vy / speed - Math.sin(angle)) < 1e-8);
    } else if (event === 'bonus') {
      hitBonus(m);
    } else {
      hitWall(m, event);
      assert.ok(Math.abs(Math.abs(m.state.ball.vx / m.state.ball.vy) - 0.75) < 1e-8);
    }
    assertSpeed(m, 250 + (i + 1) * 10);
    sequence.push(Number(magnitude(m.state.ball).toFixed(8)));
    assert.equal(ballSpeedText(m.state), `Ball speed: ${(250 + (i + 1) * 10).toFixed(1)} px/s`);
  }
  t.diagnostic(`serve -> ${events.join(' -> ')} measured px/s: ${sequence.join(' -> ')}`);
});

test('same paddle can add again after separation; overlapping contact frames cannot', () => {
  for (const side of ['left', 'right']) {
    const m = playing(), p = m.state[side], b = m.state.ball;
    hitPaddle(m, side); assertSpeed(m, 260);
    for (let i = 0; i < 4; i++) {
      Object.assign(b, { x: side === 'left' ? p.x + p.width - 0.1 : p.x - b.width + 0.1,
        vx: side === 'left' ? -260 : 260, vy: 0 });
      m.step(1 / 240, still); assertSpeed(m, 260);
    }
    Object.assign(b, { x: 300, y: 400, vx: 260, vy: 0 });
    m.step(1 / 240, still);
    hitPaddle(m, side); assertSpeed(m, 270);
  }
});

test('wall overlap and resting contact do not produce repeated increments', () => {
  for (const side of ['top', 'bottom']) {
    const m = playing(), b = m.state.ball;
    hitWall(m, side); assertSpeed(m, 260);
    for (let i = 0; i < 4; i++) {
      Object.assign(b, { x: 200, y: side === 'top' ? -0.1 : HEIGHT - b.height + 0.1,
        vx: 0, vy: side === 'top' ? -260 : 260 });
      m.step(1 / 240, still); assertSpeed(m, 260);
    }
    Object.assign(b, { x: 200, y: side === 'top' ? 0 : HEIGHT - b.height, vx: 260, vy: 0 });
    for (let i = 0; i < 8; i++) m.step(1 / 240, still);
    assertSpeed(m, 260);
    Object.assign(b, { x: 200, y: 300, vx: 260, vy: 0 }); m.step(1 / 240, still);
    hitWall(m, side); assertSpeed(m, 270);
  }
});

test('score and new match reset accelerated speed to the 250 serve baseline', () => {
  const m = playing();
  for (const scoringSide of ['left', 'right']) {
    hitPaddle(m, 'left'); hitWall(m, 'bottom'); assertSpeed(m, 270);
    Object.assign(m.state.ball, { x: scoringSide === 'left' ? WIDTH + 1 : -40,
      y: 500, vx: scoringSide === 'left' ? 270 : -270, vy: 0 });
    m.step(1 / 240, still);
    assertSpeed(m, 0); assert.equal(m.state.lastPaddle, null);
    assert.ok(Math.abs(Math.hypot(m.state.serveVelocity.vx, m.state.serveVelocity.vy) - 250) < 1e-8);
    const planned = { ...m.state.serveVelocity };
    m.action('pause'); m.step(0.1); assert.deepEqual(m.state.serveVelocity, planned);
    m.action('resume'); launch(m); assertSpeed(m, 250);
  }
  hitPaddle(m, 'right'); assertSpeed(m, 260);
  m.action('restart'); assertSpeed(m, 0);
  assert.equal(m.state.lastPaddle, null);
  m.action('start'); launch(m); assertSpeed(m, 250);
  hitPaddle(m, 'right'); assertSpeed(m, 260);
});

test('uncapped high-speed motion cannot tunnel through paddles or skip wall impacts', () => {
  for (const side of ['left', 'right']) {
    const m = playing(), b = m.state.ball;
    m.state.obstacle.active = false;
    Object.assign(b, { x: 300, y: m.state[side].y + m.state[side].height / 2 - b.height / 2,
      vx: side === 'left' ? -100000 : 100000, vy: 0 });
    m.step(1 / 240, still);
    assertSpeed(m, 100010);
    assert.equal(Math.sign(b.vx), side === 'left' ? 1 : -1);
    assert.deepEqual(m.state.scores, { left: 0, right: 0 });
    assert.ok(b.x >= m.state.left.x + m.state.left.width && b.x + b.width <= m.state.right.x);
  }
  const m = playing(), b = m.state.ball;
  Object.assign(b, { x: 200, y: 300, vx: 0, vy: -100000 });
  m.step(0.02, still); // top, bottom, top: three distinct impacts
  assertSpeed(m, 100030); assert.ok(b.y >= 0 && b.y + b.height <= HEIGHT);
  Object.assign(b, { x: 300, y: 400, vx: 700, vy: 0 });
  hitPaddle(m, 'left'); assertSpeed(m, 710);
});

test('three bonus impacts each add ten and preserve the existing enlargement reward', () => {
  const m = playing(), b = m.state.ball, o = m.state.obstacle;
  hitPaddle(m, 'left'); assertSpeed(m, 260);
  for (let i = 0; i < 3; i++) {
    const speed = magnitude(b);
    Object.assign(b, { x: 200, y: 400, vx: 0, vy: speed }); m.step(1 / 240, still);
    hitBonus(m); assertSpeed(m, 270 + i * 10);
    assert.equal(o.hits, 2 - i); assert.equal(m.state.lastPaddle, 'left');
  }
  assert.equal(o.active, false); assert.equal(m.state.left.height, 156);
  assert.equal(m.state.left.boostRemaining, 15);
  hitPaddle(m, 'left'); assertSpeed(m, 300);
  // The destroyed block no longer collides or changes speed.
  Object.assign(b, { x: o.x + 10, y: o.y - b.height - 0.05, vx: 0, vy: 300 });
  m.step(1 / 240, still); assertSpeed(m, 300); assert.equal(o.hits, 0);
});

test('continued bonus overlap does not repeat acceleration or consume extra durability', () => {
  const m = playing(), b = m.state.ball, o = m.state.obstacle;
  hitBonus(m); assertSpeed(m, 260); assert.equal(o.hits, 2);
  for (let i = 0; i < 5; i++) {
    Object.assign(b, { x: o.x + 10, y: o.y - b.height + 0.05, vx: 0, vy: 260 });
    m.step(1 / 240, still); assertSpeed(m, 260); assert.equal(o.hits, 2);
  }
  m.action('pause'); const before = structuredClone(m.state);
  m.step(0.1, still); assert.deepEqual(m.state, before);
  m.action('resume');
  Object.assign(b, { x: 200, y: 400, vx: 0, vy: 260 }); m.step(1 / 240, still);
  hitBonus(m); assertSpeed(m, 270); assert.equal(o.hits, 1);
});

test('bonus impacts on all four faces add ten without altering reflected trajectory', () => {
  for (const face of ['top', 'bottom', 'left', 'right']) {
    const m = playing(), b = m.state.ball, o = m.state.obstacle;
    const vertical = face === 'top' || face === 'bottom';
    const vx = vertical ? 180 : (face === 'left' ? 240 : -240);
    const vy = vertical ? (face === 'top' ? 240 : -240) : 180;
    Object.assign(b, { x: vertical ? o.x + 20 : (face === 'left' ? o.x - b.width - 0.05 : o.x + o.width + 0.05),
      y: vertical ? (face === 'top' ? o.y - b.height - 0.05 : o.y + o.height + 0.05) : o.y + 1,
      vx, vy });
    m.step(1 / 240, still); assertSpeed(m, 310); assert.equal(o.hits, 2);
    assert.ok(Math.abs(b.vx / 310 - vx / 300 * (vertical ? 1 : -1)) < 1e-8);
    assert.ok(Math.abs(b.vy / 310 - vy / 300 * (vertical ? -1 : 1)) < 1e-8);
  }
});

test('high-speed bonus impact is caught once and a following point resets its speed', () => {
  const m = playing(), b = m.state.ball, o = m.state.obstacle;
  Object.assign(b, { x: 200, y: o.y + 1, vx: 100000, vy: 0 });
  m.step(0.0006, still);
  assertSpeed(m, 100010); assert.ok(b.vx < 0); assert.equal(o.hits, 2);
  assert.ok(b.x + b.width <= o.x);
  Object.assign(b, { x: WIDTH + 1, y: 500, vx: 100010, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(m.state.scores.left, 1); assertSpeed(m, 0);
  assert.ok(Math.abs(Math.hypot(m.state.serveVelocity.vx, m.state.serveVelocity.vy) - 250) < 1e-8);
  launch(m); assertSpeed(m, 250);
});
