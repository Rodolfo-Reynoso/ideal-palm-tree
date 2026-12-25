import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntro } from '../src/js/game/intro.mjs';
import { loadProgress, saveProgress } from '../src/js/game/progress.mjs';
import { chapters, freePlayRules } from '../src/js/game/story.mjs';

const chapterOrder = ['j', 'job', 'joy', 'oh', 'jon', 'john'];
const chapterRules = ['grow', 'job', 'dinger', 'boss', 'decoy', 'mix'];
const predictableServe = () => 0.27;

function readDialogue(flow, conversation) {
  assert.equal(flow.state.conversation, conversation);
  for (const line of flow.level[conversation]) {
    assert.deepEqual(flow.line, line);
    flow.action('advance');
  }
  assert.equal(flow.line, null);
}

// Use only the player's movement and swing inputs, including on the two horizontal courts.
function chaseBall(flow) {
  const { ball, paddle, left, serveRemaining } = flow.match.state;
  if (paddle) {
    if (serveRemaining) return 0;
    return steer(ball.x + ball.width / 2 - paddle.x - paddle.width / 2);
  }
  const distanceToPaddle = ball.x - left.x - left.width;
  if (left.dingerReady && ball.vx < 0 && distanceToPaddle < Math.abs(ball.vx) * 0.25) {
    flow.action('swing');
  }
  // Center a smash to avoid fouls and aim ordinary returns off the paddle edge.
  const offset = left.dingerReady || left.swingRemaining ? 0 : 40;
  return steer(ball.y + ball.height / 2 - left.y - left.height / 2 + offset);
}

function steer(distance) {
  return Math.abs(distance) < 4 ? 0 : Math.sign(distance);
}

function playRound(flow, controller = chaseBall) {
  flow.action('start');
  assert.equal(flow.match.state.phase, 'playing');
  const stage = flow.state.stage;
  for (let frame = 0; frame < 60 * 60; frame++) {
    const intent = controller(flow);
    flow.step(1 / 60, { left: () => intent });
    if (flow.state.stage !== stage) return;
  }
  assert.fail(`${flow.level.title} did not leave ${stage} within 60 seconds`);
}

for (const typeface of ['sans', 'serif', 'mono']) {
  test('all six chapters lead to the JohN reveal in ' + typeface, () => completeStory(typeface));
}

function completeStory(typeface) {
  const clears = [];
  const flow = createIntro({ typeface, random: predictableServe, onClear: index => clears.push(index) });
  assert.deepEqual(chapters.map(level => level.id), chapterOrder);
  for (const [index, chapter] of chapterOrder.entries()) {
    assert.equal(flow.level.id, chapter);
    assert.equal(flow.state.chapter, index);
    readDialogue(flow, 'opening');
    if (index === 0) {
      assert.equal(flow.state.stage, 'practice-ready');
      playRound(flow);
      readDialogue(flow, 'afterPractice');
      assert.deepEqual(clears, []);
    }
    assert.equal(flow.state.stage, 'match-ready');
    const game = flow.match.state;
    assert.equal(game.kind ?? game.power, chapterRules[index]);
    playRound(flow);
    assert.equal(game.winner, 'left');
    assert.equal(clears.length, index + 1);
    assert.equal(clears[index], index);
    if (game.kind) assert.equal(game.remaining, 0);
    else assert.equal(game.scores.left, chapter === 'john' ? 3 : 2);
    if (chapter === 'oh') {
      assert.equal(flow.line.speaker, 'OH');
      assert.equal(flow.sceneLevel.title, 'OH');
      assert.equal(flow.sceneLevel.opponentInitial, 'OH');
    }
    if (chapter === 'john') assert.equal(flow.level.win.at(-1).speaker, 'JohN');
    flow.action('next');
    assert.equal(flow.state.stage, 'dialogue');
    readDialogue(flow, 'win');
    assert.equal(flow.state.stage, chapter === 'john' ? 'complete' : 'cleared');
    flow.action('next');
  }
  assert.equal(flow.state.stage, 'complete');
  flow.action('replay');
  assert.equal(flow.level.id, 'j');
  assert.equal(flow.state.stage, 'dialogue');
  assert.equal(flow.state.conversation, 'opening');
  assert.deepEqual(clears, [0, 1, 2, 3, 4, 5]);
}

test('Chapter 6 keeps J and N upright through every serve, return and swing without a spin input', () => {
  const flow = createIntro({ chapter: 5, random: predictableServe });
  flow.action('skip');
  const { left, right } = flow.match.state;
  assert.equal(left.glyph, 'J');
  assert.equal(right.glyph, 'N');
  playRound(flow, current => {
    for (const paddle of [left, right]) {
      assert.equal(paddle.spinRemaining, 0);
      assert.equal(paddle.spinAngle, 0);
    }
    return chaseBall(current);
  });
  assert.equal(flow.match.state.scores.left, 3);
});

test('losing any chapter preserves the current chapter and allows a fresh retry or dialogue replay', () => {
  for (const [chapter, id] of chapterOrder.entries()) {
    const flow = createIntro({ chapter, random: predictableServe, onClear: () => assert.fail('Loss unlocked a chapter') });
    flow.action('skip');
    const lostMatch = flow.match;
    playRound(flow, () => 0);
    assert.equal(lostMatch.state.winner, 'right');
    readDialogue(flow, 'lose');
    flow.action('next');
    assert.equal(flow.state.stage, 'retry');
    flow.action('skip');
    assert.equal(flow.state.stage, 'match-ready');
    assert.notEqual(flow.match, lostMatch);
    assert.equal(flow.match.state.winner, null);
    assert.equal(flow.level.id, id);
    flow.action('start');
    flow.action('hold');
    assert.equal(flow.match.state.phase, 'paused');
    flow.action('restart');
    assert.equal(flow.level.id, id);
    assert.deepEqual(flow.line, flow.level.opening[0]);
  }
});

test('every free play rule can finish and restart without advancing the story', () => {
  const modes = ['grow', 'none', 'giant', 'spin', 'dinger', 'decoy', 'mix'];
  assert.deepEqual(Object.keys(freePlayRules).sort(), modes.slice().sort());
  for (const exhibition of modes) {
    const flow = createIntro({
      exhibition, random: predictableServe, onClear: () => assert.fail('Free play unlocked a chapter'),
    });
    assert.equal(flow.state.stage, 'freeplay-ready');
    assert.equal(flow.match.state.power, exhibition);
    playRound(flow);
    assert.equal(flow.state.stage, 'freeplay-end');
    assert.equal(flow.match.state.winner, 'left');
    assert.equal(flow.line, null);
    flow.action('restart');
    assert.equal(flow.match.state.power, exhibition);
    assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
    flow.action('replay');
    assert.equal(flow.state.mode, 'story');
    assert.equal(flow.level.id, 'j');
  }
});

test('saved chapter progress, sound and difficulty survive a new session', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const progress = { cleared: 3, difficulty: 'hard', sound: false, music: false, typeface: 'mono' };
  assert.equal(saveProgress(storage, progress), true);
  const loaded = loadProgress(storage);
  assert.deepEqual(loaded, progress);
  const resumed = createIntro({ chapter: loaded.cleared, difficulty: loaded.difficulty });
  assert.equal(resumed.level.id, 'oh');
  assert.equal(resumed.match.state.maxLives, 2);
  assert.equal(saveProgress(storage, { ...progress, cleared: chapters.length }), true);
  assert.equal(loadProgress(storage).cleared, chapters.length);
});

test('existing Chapter 6 saves keep their settings and ignore stale victory bookmarks', () => {
  const previous = { cleared: 5, difficulty: 'hard', sound: false };
  for (const pendingWin of [undefined, -1, 1, 5, '4']) {
    const storage = { getItem: () => JSON.stringify({ ...previous, pendingWin }) };
    assert.deepEqual(loadProgress(storage), { ...previous, music: true, typeface: 'sans' });
  }
});

test('a bookmarked victory returns to the scene without replaying the match or awarding a second win', () => {
  for (const chapter of chapters.keys()) {
    const saved = { cleared: chapter + 1, pendingWin: chapter };
    const progress = loadProgress({ getItem: () => JSON.stringify(saved) });
    const flow = createIntro({ chapter: progress.pendingWin, resumeWin: true, onClear: assert.fail });
    const ball = { ...flow.match.state.ball };
    flow.action('start');
    flow.step(1);
    assert.deepEqual(flow.match.state.ball, ball);
    readDialogue(flow, 'win');
    assert.equal(flow.state.stage, chapter === chapters.length - 1 ? 'complete' : 'cleared');
  }
});

test('invalid and unavailable storage cannot block a new campaign or select a missing chapter', () => {
  const defaults = { cleared: 0, difficulty: 'normal', sound: true, music: true, typeface: 'sans' };
  const denied = () => { throw new Error('Storage unavailable'); };
  assert.equal(saveProgress({ setItem: denied }, defaults), false);
  assert.deepEqual(loadProgress({ getItem: denied }), defaults);
  assert.deepEqual(loadProgress({ getItem: () => '{' }), defaults);
  const invalid = { cleared: -3, difficulty: 'missing', sound: 'false', music: 0, typeface: 'unknown' };
  assert.deepEqual(loadProgress({ getItem: () => JSON.stringify(invalid) }), defaults);
  assert.equal(loadProgress({ getItem: () => '{"cleared":90}' }).cleared, chapters.length);
});
