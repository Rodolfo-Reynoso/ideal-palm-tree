import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourts, snapshot } from '../server/courts.mjs';
import { alphabet, initials, isNickname } from '../src/js/game/roster.mjs';
import { inviteCode, inviteLink, readPlayer, rememberPlayer } from '../src/js/player.mjs';
import { createIntro } from '../src/js/game/intro.mjs';

test('the picker and the court agree on accented names, Ñ and guest seats', () => {
  assert.equal(alphabet.join(''), 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ');
  assert.deepEqual(initials('  Ángel   Luis N\u0303andú '), ['A', 'Ñ']);
  assert.deepEqual(initials('Jo-Jo'), ['J']);
  assert.deepEqual(initials('123'), []);
  assert.equal(isNickname('O’Neil'), true);
  assert.equal(isNickname('too long to be an alias'), false);
  const courts = createCourts();
  const first = courts.join({ name: 'Ángel Ñandú' });
  courts.join();
  const { players } = snapshot(first);
  assert.equal(players.left.letter, 'A');
  assert.equal(players.right.letter, 'N');
});

test('a shared invitation carries only a room code and accepts a pasted code with separators', () => {
  const link = inviteLink('https://example.test/', '23AB45CD');
  assert.equal(link, 'https://example.test/#room=23AB45CD');
  assert.equal(inviteCode(new URL(link).hash), '23AB45CD');
  assert.equal(inviteCode('#room=23ab-45cd'), '23AB45CD');
  assert.equal(inviteCode('#settings'), '');
});

test('guest play still works with blocked or damaged local storage', () => {
  const guest = { name: '', letter: '' };
  assert.deepEqual(readPlayer(), guest);
  assert.deepEqual(readPlayer({ getItem: () => '{' }), guest);
  assert.deepEqual(readPlayer({ getItem: () => '{"name":"Player","letter":"@"}' }), guest);
  assert.doesNotThrow(() => rememberPlayer(undefined, guest));
});

test('letter practice always restores the chosen power on restart without unlocking a chapter', () => {
  let cleared = false;
  const game = createIntro({ exhibition: 'grow', letter: 'Ñ', onClear: () => { cleared = true; } });
  for (let round = 0; round < 2; round++) {
    const state = game.match.state;
    assert.equal(state.left.letter, 'Ñ');
    assert.equal(state.right.letter, null);
    game.action('start');
    for (let frame = 0; frame < 80; frame++) game.step(1 / 60);
    assert.equal(state.left.abilityReady, true);
    game.action('ability');
    assert.equal(state.left.abilityArmed, true);
    game.action('restart');
  }
  assert.equal(cleared, false);
});
