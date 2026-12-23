import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, WIDTH, HEIGHT } from '../src/js/game/match.mjs';
import { createInput } from '../src/js/game/input.mjs';
import { render } from '../src/js/game/render.mjs';
import { level } from '../src/js/game/story.mjs';

const stationary = { left: () => 0, right: () => 0 };
function playing() {
  const match = createMatch({ random: () => 0.75 });
  match.action('start'); match.action('start');
  match.state.serveRemaining = 0;
  return match;
}
function advance(match, seconds, fps = 60, controllers = stationary) {
  for (let i = 0; i < Math.round(seconds * fps); i++) match.step(1 / fps, controllers);
}

test('intro, ready, playing, pause, resume, ending and restart are explicit transitions', () => {
  const m = createMatch();
  m.step(0.1); assert.equal(m.state.phase, 'intro');
  m.action('pause'); assert.equal(m.state.phase, 'intro');
  m.action('start'); assert.equal(m.state.phase, 'ready');
  m.action('start'); assert.equal(m.state.phase, 'playing');
  m.action('pause');
  const snapshot = structuredClone(m.state);
  advance(m, 2); assert.deepEqual(m.state, snapshot);
  m.action('resume'); assert.equal(m.state.phase, 'playing');
  for (let i = 0; i < 2; i++) {
    m.state.serveRemaining = 0;
    Object.assign(m.state.ball, { x: WIDTH + 1, y: 500, vx: 230, vy: 0 });
    m.step(1 / 60, stationary);
  }
  assert.equal(m.state.scores.left, 2); assert.equal(m.state.winner, 'left');
  assert.equal(m.state.phase, 'ended');
  const ended = structuredClone(m.state); advance(m, 1); assert.deepEqual(m.state, ended);
  m.action('restart');
  assert.equal(m.state.phase, 'ready'); assert.equal(m.state.winner, null);
  assert.deepEqual(m.state.scores, { left: 0, right: 0 });
  assert.equal(m.state.obstacle.hits, 3); assert.equal(m.state.obstacle.active, true);
  assert.equal(m.state.left.boostRemaining, 0);
});

test('left exit awards right, holds the serve, and resets last contact safely', () => {
  const m = playing(); m.state.lastPaddle = 'left';
  Object.assign(m.state.ball, { x: -40, y: 500, vx: -230, vy: 0 });
  m.step(1 / 60, stationary);
  assert.equal(m.state.scores.right, 1); assert.equal(m.state.lastPaddle, null);
  assert.equal(m.state.ball.vx, 0); assert.equal(m.state.obstacle.hits, 3);
  const { ball: b, obstacle: o } = m.state;
  assert.ok(b.y >= o.y + o.height);
  advance(m, 1); assert.equal(b.vx, 0); assert.equal(m.state.scores.right, 1);
  advance(m, 0.3); assert.notEqual(b.vx, 0);
});

test('movement covers equal distances at 30, 60 and 144 Hz and clamps at walls', () => {
  const positions = [30, 60, 144].map(fps => {
    const m = playing(); Object.assign(m.state.ball, { x: 300, y: 500, vx: 40, vy: 0 });
    advance(m, 0.5, fps, { left: () => -1, right: () => 0 });
    return [m.state.left.y, m.state.ball.x];
  });
  for (const p of positions) {
    assert.ok(Math.abs(p[0] - (273 - 370 * 0.5)) < 0.00001);
    assert.ok(Math.abs(p[1] - 320) < 0.00001);
  }
  const m = playing(); m.state.left.y = 10; advance(m, 2, 60, { left: () => -1, right: () => 1 });
  assert.equal(m.state.left.y, 0); assert.equal(m.state.right.y + m.state.right.height, HEIGHT);
});

test('both paddle faces bounce once, resolve overlap, and ignore outgoing balls', () => {
  for (const side of ['left', 'right']) {
    const m = playing(), p = m.state[side], b = m.state.ball;
    Object.assign(b, { x: side === 'left' ? p.x + p.width + 1 : p.x - b.width - 1,
      y: p.y + p.height / 2 - b.height / 2, vx: side === 'left' ? -230 : 230, vy: 0 });
    m.step(1 / 60, stationary);
    assert.equal(Math.sign(b.vx), side === 'left' ? 1 : -1);
    assert.equal(m.state.lastPaddle, side);
    const direction = Math.sign(b.vx); m.step(1 / 60, stationary);
    assert.equal(Math.sign(b.vx), direction);
    b.x = side === 'left' ? p.x + p.width - 1 : p.x - b.width + 1;
    m.step(1 / 240, stationary); assert.equal(Math.sign(b.vx), direction);
  }
});

test('obstacle counts distinct impacts, resolves entry face and expires a real boost', () => {
  const m = playing(), b = m.state.ball, o = m.state.obstacle;
  m.state.lastPaddle = 'left';
  for (let i = 0; i < 3; i++) {
    b.x = 200; b.y = 400; b.vx = b.vy = 0;
    m.step(1 / 240, stationary); // leave previous contact
    Object.assign(b, { x: o.x + 10, y: o.y - b.height - 0.2, vx: 0, vy: 230 });
    m.step(1 / 240, stationary);
    assert.equal(o.hits, 2 - i); assert.ok(b.vy < 0);
    advance(m, 0.1); assert.equal(o.hits, 2 - i);
  }
  assert.equal(o.active, false); assert.equal(m.state.left.height, 156);
  b.vx = b.vy = 0; b.x = 300; b.y = 450;
  advance(m, 10); assert.equal(m.state.left.height, 156);
  m.action('pause'); const remaining = m.state.left.boostRemaining;
  advance(m, 3); assert.equal(m.state.left.boostRemaining, remaining);
  m.action('resume'); advance(m, 5.1); assert.equal(m.state.left.height, 104);
});

test('side entry on obstacle reverses horizontal velocity without repeating damage', () => {
  const m = playing(), b = m.state.ball, o = m.state.obstacle;
  Object.assign(b, { x: o.x - b.width - 0.2, y: o.y + 2, vx: 230, vy: 0 });
  m.step(1 / 240, stationary); assert.ok(b.vx < 0); assert.equal(o.hits, 2);
  advance(m, 0.1); assert.equal(o.hits, 2);
});

test('top and bottom walls clamp and bounce; long resume gaps are bounded', () => {
  const m = playing(), b = m.state.ball;
  Object.assign(b, { x: 200, y: 0.1, vx: 0, vy: -230 });
  m.step(1 / 60); assert.ok(b.y >= 0 && b.vy > 0);
  Object.assign(b, { x: 200, y: HEIGHT - b.height - 0.1, vx: 0, vy: 230 });
  m.step(1 / 60); assert.ok(b.y + b.height <= HEIGHT && b.vy < 0);
  b.vx = 100; b.vy = 0; const before = b.x; m.step(30);
  assert.ok(Math.abs(b.x - before - 10) < 1e-8);
});

test('held keys combine, releasing one preserves another, blur clears, repeat ignores actions', () => {
  const target = new EventTarget(); let actions = 0, blurred = 0;
  const input = createInput(target, { onAction: () => actions++, onBlur: () => blurred++ });
  const emit = (type, code, repeat = false) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { code, repeat }); target.dispatchEvent(event); return event;
  };
  assert.equal(emit('keydown', 'KeyW').defaultPrevented, true);
  assert.equal(input.intent(), -1); emit('keydown', 'KeyS'); assert.equal(input.intent(), 0);
  emit('keyup', 'KeyS'); assert.equal(input.intent(), -1);
  emit('keydown', 'ArrowUp'); emit('keyup', 'KeyW'); assert.equal(input.intent(), -1);
  emit('keydown', 'KeyP', true); assert.equal(actions, 0);
  emit('keydown', 'KeyP'); assert.equal(actions, 1);
  target.dispatchEvent(new Event('blur')); assert.equal(input.intent(), 0); assert.equal(blurred, 1);
  input.destroy(); emit('keydown', 'KeyS'); assert.equal(input.intent(), 0);
});

test('rendering does not mutate simulation, including boosted paddle geometry', () => {
  const m = playing(); m.state.left.height = 156; m.state.left.boostRemaining = 15;
  const snapshot = structuredClone(m.state);
  const context = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ?
    () => ({ addColorStop() {} }) : () => {} });
  render(context, m.state, level);
  assert.deepEqual(m.state, snapshot);
});

test('left and right serve cues launch the exact preselected vector at speed 250 after pause', () => {
  for (const sideRandom of [0.1, 0.9]) {
    let calls = 0;
    const m = createMatch({ random: () => ++calls % 2 ? 0.8 : sideRandom });
    m.action('start'); assert.equal(calls, 0);
    m.action('start'); assert.equal(calls, 2);
    const planned = { ...m.state.serveVelocity };
    assert.equal(Math.sign(planned.vx), sideRandom < 0.5 ? -1 : 1);
    assert.ok(Math.abs(Math.hypot(planned.vx, planned.vy) - 250) < 1e-8);
    assert.equal(m.state.ball.vx, 0); assert.equal(m.state.ball.vy, 0);
    advance(m, 0.5); assert.deepEqual(m.state.serveVelocity, planned);
    m.action('pause'); const remaining = m.state.serveRemaining;
    advance(m, 2); assert.equal(m.state.serveRemaining, remaining);
    assert.deepEqual(m.state.serveVelocity, planned);
    m.action('resume');
    for (let i = 0; i < 300 && m.state.serveRemaining > 0; i++) m.step(1 / 240, stationary);
    assert.equal(m.state.serveRemaining, 0);
    assert.equal(m.state.ball.vx, planned.vx); assert.equal(m.state.ball.vy, planned.vy);
    assert.equal(m.state.serveVelocity, null); assert.equal(calls, 2);
  }
});

test('serve speed resets to 250 after either player scores and when starting a new match', () => {
  const m = createMatch({ targetScore: 5, random: () => 0.8 });
  const checkServe = () => {
    assert.ok(m.state.serveRemaining > 0);
    assert.equal(m.state.ball.vx, 0); assert.equal(m.state.ball.vy, 0);
    const planned = { ...m.state.serveVelocity };
    assert.ok(Math.abs(Math.hypot(planned.vx, planned.vy) - 250) < 1e-8);
    for (let i = 0; i < 300 && m.state.serveRemaining > 0; i++) m.step(1 / 240, stationary);
    assert.equal(m.state.serveRemaining, 0);
    assert.ok(Math.abs(Math.hypot(m.state.ball.vx, m.state.ball.vy) - 250) < 1e-8);
    assert.deepEqual({ vx: m.state.ball.vx, vy: m.state.ball.vy }, planned);
    assert.equal(m.state.serveVelocity, null);
  };
  m.action('start'); m.action('start'); checkServe();
  for (const scoringSide of ['left', 'right']) {
    Object.assign(m.state.ball, { x: scoringSide === 'left' ? WIDTH + 1 : -40,
      y: 500, vx: scoringSide === 'left' ? 800 : -800, vy: 120 });
    m.step(1 / 240, stationary);
    assert.equal(m.state.scores[scoringSide], 1);
    checkServe();
  }
  Object.assign(m.state.ball, { vx: 800, vy: 120 });
  m.action('restart');
  assert.equal(m.state.phase, 'ready');
  assert.deepEqual(m.state.scores, { left: 0, right: 0 });
  assert.ok(Math.abs(Math.hypot(m.state.serveVelocity.vx, m.state.serveVelocity.vy) - 250) < 1e-8);
  m.action('start'); checkServe();
});

test('a new point and restart replace the pending serve and clear stale directions at match end', () => {
  const values = [0.7, 0.1, 0.3, 0.9, 0.6, 0.1, 0.4, 0.9];
  const m = createMatch({ random: () => values.shift() });
  m.action('start'); m.action('start');
  const first = { ...m.state.serveVelocity };
  m.state.serveRemaining = 0;
  Object.assign(m.state.ball, { x: WIDTH + 1, y: 500, vx: 450, vy: 0 });
  m.step(1 / 240, stationary);
  assert.equal(m.state.scores.left, 1); assert.ok(m.state.serveRemaining > 0);
  assert.ok(first.vx < 0 && m.state.serveVelocity.vx > 0);
  assert.ok(first.vy > 0 && m.state.serveVelocity.vy < 0);
  m.action('restart');
  assert.deepEqual(m.state.scores, { left: 0, right: 0 });
  assert.equal(m.state.phase, 'ready'); assert.ok(m.state.serveVelocity.vx < 0);
  m.action('start'); assert.ok(m.state.serveVelocity.vx > 0);
  m.state.scores.left = 1; m.state.serveRemaining = 0;
  Object.assign(m.state.ball, { x: WIDTH + 1, y: 500, vx: 450, vy: 0 });
  m.step(1 / 240, stationary);
  assert.equal(m.state.phase, 'ended'); assert.equal(m.state.serveVelocity, null);
});

test('renderer centers the arrow 50 logical pixels above the ball, uses its vector and hides at launch', () => {
  for (const sideRandom of [0.1, 0.9]) {
    let calls = 0;
    const m = createMatch({ random: () => ++calls % 2 ? 0.8 : sideRandom });
    m.action('start'); m.action('start');
    const operations = [];
    const c = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ?
      () => ({ addColorStop() {} }) : (...args) => operations.push([key, ...args]) });
    const before = structuredClone(m.state);
    render(c, m.state, level); assert.deepEqual(m.state, before);
    assert.deepEqual(operations.find(op => op[0] === 'translate'), ['translate', 325, 275]);
    assert.deepEqual(operations.find(op => op[0] === 'rotate'),
      ['rotate', Math.atan2(m.state.serveVelocity.vy, m.state.serveVelocity.vx)]);
    m.action('pause'); operations.length = 0; render(c, m.state, level);
    assert.ok(operations.some(op => op[0] === 'translate'));
    m.action('resume');
    for (let i = 0; i < 300 && m.state.serveRemaining > 0; i++) m.step(1 / 240, stationary);
    operations.length = 0; render(c, m.state, level);
    assert.ok(!operations.some(op => op[0] === 'translate'));
  }
});
