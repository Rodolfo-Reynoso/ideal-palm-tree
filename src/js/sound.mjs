import { createStoryScore } from './story-score.mjs';

export function createSound(preferences, scoreUrl) {
  let audio, score, story;
  let last;

  function unlock() {
    if (!preferences.sound || !window.AudioContext) return;
    if (!audio) {
      try { audio = new window.AudioContext(); } catch { return; }
      if (scoreUrl) score = createStoryScore(audio, scoreUrl);
      syncScore(story);
    }
    if (audio.state === 'suspended' || audio.state === 'interrupted') audio.resume().catch(() => {});
  }

  function syncScore(flow) {
    story = flow?.state.mode === 'story' ? flow : undefined;
    if (!score) return;
    const audible = preferences.sound && preferences.music !== false && !document.hidden;
    return score.sync(audible ? story : undefined);
  }

  function select() {
    if (!story) tone(690);
  }

  function tone(frequency, length = 0.07, delay = 0, type = 'triangle') {
    if (!audio || !preferences.sound || audio.state !== 'running') return;
    const start = audio.currentTime + delay;
    const speaker = audio.createOscillator();
    const gain = audio.createGain();
    speaker.type = type;
    speaker.frequency.setValueAtTime(frequency, start);
    speaker.frequency.exponentialRampToValueAtTime(frequency * 0.84, start + length);
    gain.gain.setValueAtTime(0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    speaker.connect(gain).connect(audio.destination);
    speaker.start(start);
    speaker.stop(start + length);
  }

  function watch(state, side) {
    const sample = {
      phase: state.phase, vx: state.ball.vx, vy: state.ball.vy, targets: state.remaining ?? state.obstacle.hits,
      lives: state.lives, score: state.scores?.[side], boost: state[side]?.dashRemaining,
    };
    const previous = last;
    last = sample;
    if (!previous || previous.phase !== 'playing') return;
    if (state.phase === 'ended') {
      const melody = state.winner === side ? [523, 659, 784, 1047] : [392, 330, 261];
      melody.forEach((note, i) => tone(note, 0.23, i * 0.09));
    } else if (sample.score > previous.score) {
      tone(523); tone(784, 0.18, 0.08);
    } else if (sample.lives < previous.lives || (state.serveRemaining && previous.vx)) tone(175, 0.25);
    else if (sample.targets < previous.targets) { tone(784); tone(987, 0.14, 0.05); }
    else if (sample.boost && !previous.boost) tone(1280, 0.15);
    else if (previous.vx * sample.vx < 0 || previous.vy * sample.vy < 0) tone(sample.vx < 0 ? 375 : 570, 0.1);
  }

  function challenger() {
    [196, 294, 392, 587, 784].forEach((note, i) => tone(note, 0.25, i * 0.075, 'triangle'));
  }

  return { unlock, syncScore, watch, challenger, select, reset: () => { last = null; } };
}
