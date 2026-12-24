import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntro } from '../src/js/game/intro.mjs';
import { bounceHint } from '../src/js/game/letter-rebounds.mjs';
import { WIDTH } from '../src/js/game/match.mjs';
import { alphabet } from '../src/js/game/roster.mjs';

function choosePractice(letter, practiceSide) {
  return createIntro({
    exhibition: 'grow', letter, practiceSide, random: () => 0.7,
    onClear: () => assert.fail('Letter practice advanced the story'),
  });
}

function launch(flow) {
  flow.action('start');
  for (let i = 0; i < 13; i++) flow.step(0.1);
  assert.equal(flow.match.state.serveRemaining, 0);
}

test('all practice letters keep their glyph, power and hint on either side, including N against N', () => {
  for (const letter of alphabet) {
    for (const side of ['left', 'right']) {
      const flow = choosePractice(letter, side);
      const rival = side === 'left' ? 'right' : 'left';
      const { state } = flow.match;
      assert.equal(flow.playerSide, side);
      assert.equal(state[side].glyph, letter);
      assert.equal(state[side].letter, letter);
      assert.equal(state[rival].glyph, 'N');
      assert.equal(state[rival].letter, null);
      assert.equal(flow.level.players[side].bot, false);
      assert.equal(flow.level.players[rival].bot, true);
      assert.ok(flow.level.objective.includes(bounceHint(letter, side)));
      assert.ok(flow.level.subtitle.includes(side));
    }
  }
});

test('movement, dash and an active power belong to the right player while the left bot tracks the ball', () => {
  const flow = choosePractice('N', 'right');
  launch(flow);
  const { left, right, ball } = flow.match.state;
  const startY = right.y;
  ball.y = 520;
  flow.step(0.1, { right: () => -1 });
  flow.step(0.1, { right: () => -1 });
  assert.ok(right.y < startY);
  assert.ok(left.y > startY);
  flow.action('dash-up');
  assert.ok(right.dashRemaining > 0);
  assert.equal(left.dashRemaining, 0);
  flow.action('ability');
  assert.ok(right.abilityRemaining > 0);
  assert.equal(left.abilityRemaining, 0);
  assert.equal(left.height, right.height * 0.75);
  flow.action('pause');
  const frozen = structuredClone(flow.match.state);
  flow.step(0.1, { right: () => 1 });
  assert.deepEqual(flow.match.state, frozen);
  flow.action('restart');
  assert.equal(flow.playerSide, 'right');
  launch(flow);
  assert.equal(flow.match.state.right.abilityReady, true);
  assert.equal(flow.match.state.left.abilityReady, false);
});

test('a win or loss on the right allows a rematch with the same seats and a fresh score', () => {
  for (const winner of ['left', 'right']) {
    const flow = choosePractice('J', 'right');
    launch(flow);
    const { state } = flow.match;
    state.scores[winner] = 1;
    const leftWon = winner === 'left';
    state.ball.x = leftWon ? WIDTH + 1 : -state.ball.width - 1;
    state.ball.vx = leftWon ? 250 : -250;
    flow.step(0.01);
    assert.equal(state.winner, winner);
    assert.equal(flow.state.stage, 'freeplay-end');
    flow.action('restart');
    assert.equal(flow.state.stage, 'freeplay-ready');
    assert.deepEqual(flow.match.state.scores, { left: 0, right: 0 });
    assert.equal(flow.match.state.right.glyph, 'J');
    assert.equal(flow.match.state.left.glyph, 'N');
  }
});

test('the default seat is left and story replay clears the practice seats', () => {
  assert.equal(choosePractice('L').playerSide, 'left');
  const flow = choosePractice('L', 'right');
  flow.action('replay');
  assert.equal(flow.playerSide, 'left');
  assert.equal(flow.level.players, undefined);
  assert.equal(flow.match.state.left.glyph, 'J');
  const classic = createIntro({ exhibition: 'none', practiceSide: 'right' });
  assert.equal(classic.playerSide, 'left');
  assert.equal(classic.match.state.left.glyph, undefined);
});
