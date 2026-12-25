import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../src/js/sound.mjs';
import { createIntro } from '../src/js/game/intro.mjs';

function mockPlayer(t) {
  const sources = [];
  const preferences = { sound: true, music: true };
  const context = {
    currentTime: 0,
    state: 'running',
    createGain() {
      return {
        gain: {
          setTargetAtTime(volume) { this.target = volume; },
        },
        connect() {}, disconnect() {},
      };
    },
    createBufferSource() {
      const source = {
        connect(gain) { this.gain = gain.gain; return gain; },
        disconnect() {},
        start(when, offset) { this.offset = offset; },
        stop(when) { this.stoppedAt = when; },
      };
      sources.push(source);
      return source;
    },
    async decodeAudioData() { return { duration: 144 }; },
  };
  globalThis.window = { AudioContext: function () { return context; } };
  globalThis.document = { hidden: false };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('music'));
  const player = createSound(preferences, 'score.mp3');
  return { player, preferences, request, context, sources };
}

test('only story after a gesture loads music, and each pair of related chapters shares its loop', async t => {
  const { player, request, sources } = mockPlayer(t);
  player.syncScore(createIntro());
  assert.equal(request.mock.callCount(), 0);
  player.syncScore();
  player.unlock();
  player.syncScore(createIntro({ exhibition: 'grow' }));
  assert.equal(request.mock.callCount(), 0);
  for (let chapter = 0; chapter < 6; chapter++) {
    const flow = createIntro({ chapter });
    await player.syncScore(flow);
    flow.action('advance');
    await player.syncScore(flow);
    player.select();
  }
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(sources.map(s => [s.loop, s.offset, s.loopStart, s.loopEnd]), [
    [true, 0, 0, 36], [true, 36, 36, 72], [true, 72, 72, 108], [true, 108, 108, 144],
  ]);
  assert.ok(sources[0].stoppedAt > 0);
  assert.ok(sources.at(-1).gain.target > 0);
  player.syncScore();
  assert.ok(sources.every(s => s.stoppedAt < 0.1 && s.gain.target === 0));
});

test('dialogue, gameplay and pause change volume without restarting the movement', async t => {
  const { player, sources } = mockPlayer(t);
  const flow = createIntro();
  player.unlock();
  await player.syncScore(flow);
  const piano = sources[0].gain;
  const dialogue = piano.target;
  flow.action('skip');
  flow.action('start');
  player.syncScore(flow);
  const match = piano.target;
  assert.ok(match < dialogue);
  flow.action('pause');
  player.syncScore(flow);
  assert.ok(piano.target > 0 && piano.target < match);
  flow.action('pause');
  player.syncScore(flow);
  assert.equal(piano.target, match);
  assert.equal(sources.length, 1);
});

test('an in-flight decode follows the latest chapter and respects mute and visibility changes', async t => {
  const { player, sources, context, preferences } = mockPlayer(t);
  const decoding = Promise.withResolvers();
  context.decodeAudioData = () => decoding.promise;
  player.unlock();
  const pending = player.syncScore(createIntro());
  const finale = createIntro({ chapter: 5 });
  player.syncScore(finale);
  decoding.resolve({ duration: 144 });
  await pending;
  assert.deepEqual(sources.map(s => s.offset), [108]);
  for (const [target, key] of [[preferences, 'music'], [preferences, 'sound'], [document, 'hidden']]) {
    target[key] = !target[key];
    player.syncScore(finale);
    assert.equal(sources.at(-1).gain.target, 0);
    target[key] = !target[key];
    player.syncScore(finale);
    assert.ok(sources.at(-1).gain.target > 0);
  }
});

test('leaving story before loading completes cannot start music on another court', async t => {
  const { player, sources } = mockPlayer(t);
  player.unlock();
  const pending = player.syncScore(createIntro());
  player.syncScore();
  await pending;
  assert.equal(sources.length, 0);
});

test('failed downloads retry on another visit, without fetching on each line', async t => {
  const { player, request, sources } = mockPlayer(t);
  request.mock.mockImplementationOnce(async () => { throw new Error('Offline'); });
  player.unlock();
  const flow = createIntro();
  await player.syncScore(flow);
  flow.action('advance');
  await player.syncScore(flow);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(sources.length, 0);
  player.syncScore();
  await player.syncScore(flow);
  assert.equal(request.mock.callCount(), 2);
  assert.equal(sources.length, 1);
});

test('missing or undecodable music leaves the story silent', async t => {
  const { player, request, sources, context } = mockPlayer(t);
  request.mock.mockImplementationOnce(async () => new Response('', { status: 404 }));
  context.decodeAudioData = async () => { throw new Error('Unsupported'); };
  player.unlock();
  await player.syncScore(createIntro());
  player.syncScore();
  await player.syncScore(createIntro());
  assert.equal(sources.length, 0);
});
