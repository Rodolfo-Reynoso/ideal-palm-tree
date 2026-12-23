export function createSound(preferences) {
  let audio;
  let last;

  function unlock() {
    if (!preferences.sound || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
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

  return { unlock, watch, challenger, select: () => tone(690), reset: () => { last = null; } };
}
