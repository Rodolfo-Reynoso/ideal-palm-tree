import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntro } from '../src/js/game/intro.mjs';
import { createMatch, WIDTH } from '../src/js/game/match.mjs';
import { dialogue, level } from '../src/js/game/story.mjs';
import { createInput } from '../src/js/game/input.mjs';
import { placeSpeechBubble } from '../src/js/game/speech.mjs';
import { render } from '../src/js/game/render.mjs';

const still = { left: () => 0, right: () => 0 };
const make = () => createIntro({ random: () => 0.8 });
function openPractice(flow) {
  flow.action('advance'); flow.action('advance');
  assert.equal(flow.state.stage, 'practice-ready');
  flow.action('start');
}
function leftReturn(flow) {
  const s = flow.match.state, p = s.left;
  s.serveRemaining = 0; s.serveVelocity = null;
  Object.assign(s.ball, { x: p.x + p.width + 0.05, y: p.y + p.height / 2 - s.ball.height / 2, vx: -250, vy: 0 });
  flow.step(1 / 240, still);
}
function score(flow, side) {
  const s = flow.match.state;
  s.serveRemaining = 0; s.serveVelocity = null;
  Object.assign(s.ball, { x: side === 'left' ? WIDTH + 1 : -40, y: 500,
    vx: side === 'left' ? 250 : -250, vy: 0 });
  flow.step(1 / 240, still);
}

test('J opens alone, N arrives, and reading dialogue never runs physics or serves', () => {
  const flow = make();
  assert.equal(flow.showOpponent, false);
  assert.equal(flow.line.speaker, 'J');
  assert.equal(flow.line.text, 'Everyone calls me J. It always feels like they stopped halfway.');
  const before = structuredClone(flow.match.state);
  flow.step(60, { left: () => 1 }); flow.action('start'); flow.action('pause');
  assert.deepEqual(flow.match.state, before); assert.equal(flow.state.stage, 'dialogue');
  flow.action('advance'); assert.equal(flow.showOpponent, true);
  assert.equal(flow.line.speaker, 'N');
  assert.equal(flow.line.text, 'Are you going to stand there, or return that?');
  flow.action('advance'); assert.equal(flow.state.stage, 'practice-ready');
  flow.step(60, still); assert.equal(flow.match.state.phase, 'ready');
  assert.equal(flow.match.state.ball.vx, 0);
  const openingLines = Object.values(dialogue).filter(Array.isArray).flat();
  assert.ok(openingLines.every(line => !/\bOH\b/.test(line.text)));
});

test('practice is unscored, retries misses, then requires movement and a return', () => {
  const flow = make(); openPractice(flow);
  assert.equal(flow.match.state.practice, true); assert.equal(flow.match.state.obstacle.active, false);
  assert.ok(flow.match.state.serveVelocity.vx < 0);
  assert.ok(Math.abs(Math.hypot(...Object.values(flow.match.state.serveVelocity)) - 250) < 1e-8);
  for (let i = 0; i < 5; i++) score(flow, i % 2 ? 'left' : 'right');
  assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
  assert.equal(flow.match.state.winner, null); assert.equal(flow.state.stage, 'practice');
  flow.step(0.05, { left: () => -1, right: () => 0 });
  assert.equal(flow.state.practiceMoved, true);
  leftReturn(flow);
  assert.equal(flow.state.stage, 'dialogue'); assert.equal(flow.state.conversation, 'afterPractice');
  assert.equal(flow.match.state.phase, 'paused');
  const paused = structuredClone(flow.match.state); flow.step(30, { left: () => 1 });
  assert.deepEqual(flow.match.state, paused);
  flow.action('advance'); flow.action('advance');
  assert.equal(flow.state.stage, 'match-ready'); assert.equal(flow.match.state.phase, 'ready');
  assert.equal(flow.match.state.practice, false); assert.equal(flow.match.state.obstacle.active, true);
  assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
  flow.action('start'); assert.equal(flow.state.stage, 'match');
  assert.ok(Math.abs(Math.hypot(...Object.values(flow.match.state.serveVelocity)) - 250) < 1e-8);
});

test('an automatic practice return before moving does not satisfy the lesson', () => {
  const flow = make(); openPractice(flow); leftReturn(flow);
  assert.equal(flow.state.stage, 'practice'); assert.equal(flow.state.practiceMoved, false);
  flow.step(0.05, { left: () => 1, right: () => 0 });
  assert.equal(flow.state.stage, 'practice');
  leftReturn(flow); assert.equal(flow.state.conversation, 'afterPractice');
});

test('winning the opening match unlocks JoB while a loss offers another match against N', () => {
  for (const winner of ['left', 'right']) {
    const flow = make(); flow.action('skip');
    assert.equal(flow.state.stage, 'match-ready'); flow.action('start');
    score(flow, winner); assert.equal(flow.state.stage, 'match');
    assert.equal(flow.match.state.scores[winner], 1);
    score(flow, winner); assert.equal(flow.match.state.scores[winner], 2);
    assert.equal(flow.match.state.phase, 'ended'); assert.equal(flow.state.stage, 'dialogue');
    assert.equal(flow.state.conversation, winner === 'left' ? 'win' : 'lose');
    const completed = structuredClone(flow.match.state); flow.step(120, still);
    assert.deepEqual(flow.match.state, completed);
    const lines = [];
    while (flow.line) { lines.push(flow.line.text); flow.action('advance'); }
    assert.ok(lines.some(line => line.includes('JoB')));
    assert.equal(flow.state.stage, winner === 'left' ? 'cleared' : 'retry');
    flow.step(120, still); assert.deepEqual(flow.match.state, completed);
    flow.action('next');
    if (winner === 'left') {
      assert.equal(flow.level.id, 'job');
      assert.equal(flow.state.stage, 'dialogue');
      assert.equal(flow.line.speaker, 'B');
      assert.equal(flow.match.state.remaining, 8);
    } else {
      assert.equal(flow.state.stage, 'retry');
      flow.action('skip');
      assert.equal(flow.state.stage, 'match-ready');
      assert.equal(flow.level.id, 'j');
      assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
    }
    flow.action('replay'); assert.equal(flow.state.stage, 'dialogue'); assert.equal(flow.state.conversation, 'opening');
    assert.equal(flow.state.line, 0); assert.equal(flow.showOpponent, false);
    assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
  }
});

test('free play stays independent and replay restores the story cleanly', () => {
  const flow = make(); flow.action('freeplay');
  assert.equal(flow.state.mode, 'freeplay'); assert.equal(flow.state.stage, 'freeplay-ready');
  flow.action('start'); score(flow, 'right'); score(flow, 'right');
  assert.equal(flow.state.stage, 'freeplay-end'); assert.equal(flow.line, null);
  flow.action('restart'); assert.equal(flow.state.stage, 'freeplay-ready');
  assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
  flow.action('replay'); assert.equal(flow.state.mode, 'story'); assert.equal(flow.showOpponent, false);
});

test('Enter and Space advance once and held advance keys cannot accidentally start practice', () => {
  const target = new EventTarget(), flow = make(); let starts = 0;
  const input = createInput(target, { isDialogue: () => !!flow.line,
    onAdvance: () => flow.action('advance'), onAction: name => { starts++; flow.action(name); } });
  const key = (code, repeat = false) => {
    const e = new Event('keydown', { cancelable: true }); Object.assign(e, { code, repeat });
    target.dispatchEvent(e); return e;
  };
  assert.equal(key('Enter').defaultPrevented, true); assert.equal(flow.state.line, 1);
  key('Enter', true); assert.equal(flow.state.line, 1);
  assert.equal(key('Space').defaultPrevented, true); assert.equal(flow.state.stage, 'practice-ready');
  assert.equal(key('Space', true).defaultPrevented, true);
  assert.equal(key('Enter', true).defaultPrevented, true);
  assert.equal(starts, 0); assert.equal(flow.match.state.ball.vx, 0);
  key('Enter'); assert.equal(starts, 1); assert.equal(flow.state.stage, 'practice');
  input.destroy();
});

test('speech bubbles stay within desktop/mobile courts near either character and edge', () => {
  for (const size of [650, 294, 240]) for (const side of ['left', 'right']) for (const y of [0, size / 2, size]) {
    const width = Math.min(320, size - 60), height = Math.min(220, size - 16);
    const p = placeSpeechBubble({ side, anchorX: side === 'left' ? 40 / 650 * size : 610 / 650 * size,
      anchorY: y, courtWidth: size, courtHeight: size, width, height });
    assert.ok(p.left >= 8 && p.left + width <= size - 8);
    assert.ok(p.top >= 8 && p.top + height <= size - 8);
    assert.ok(p.tailY >= 16 && p.tailY <= height - 16);
  }
});

test('renderer draws a filled round ball with collision radius and can show J alone', () => {
  const match = createMatch(), calls = [];
  const c = new Proxy({}, { get: (_, key) => key === 'createLinearGradient' ?
    () => ({ addColorStop() {} }) : (...args) => calls.push([key, ...args]) });
  assert.equal(match.state.ball.width, match.state.ball.height);
  render(c, match.state, level);
  const b = match.state.ball;
  assert.deepEqual(calls.find(call => call[0] === 'arc'), ['arc', b.x + b.width / 2, b.y + b.height / 2, b.width / 2, 0, Math.PI * 2]);
  assert.ok(calls.some(call => call[0] === 'fill'));
  assert.ok(!calls.some(call => call[0] === 'fillText' && call[1] === 'OH'));
  calls.length = 0;
  render(c, match.state, level, { showOpponent: false, showBall: false, showObstacle: false, showScores: false });
  assert.ok(!calls.some(call => call[0] === 'arc' || (call[0] === 'fillText' && call[1] === 'N')));
});

test('circle collision ignores empty bounding-box corners and still accelerates on a real hit', () => {
  const m = createMatch(), s = m.state;
  m.action('start'); m.action('start'); s.serveRemaining = 0; s.serveVelocity = null;
  Object.assign(s.ball, { x: s.left.x + s.left.width - 1, y: s.left.y - s.ball.height + 1, vx: -250, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(s.lastPaddle, null); assert.equal(s.ball.vx, -250);
  Object.assign(s.ball, { x: s.left.x + s.left.width + 0.05,
    y: s.left.y + s.left.height / 2 - s.ball.height / 2, vx: -250, vy: 0 });
  m.step(1 / 240, still);
  assert.equal(s.lastPaddle, 'left'); assert.ok(Math.abs(Math.hypot(s.ball.vx, s.ball.vy) - 260) < 1e-8);
});
