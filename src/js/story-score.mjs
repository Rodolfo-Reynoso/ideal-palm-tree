// The four movements of Room for One More share a recording. Keep the
// current phrase going across dialogue, retries and adjacent chapters.
const movementByChapter = [0, 1, 1, 2, 2, 3];
const movementSeconds = 36;
const crossfadeSeconds = 1.2;
const muteSeconds = 0.035;

function sceneVolume(flow) {
  // The tutorial also pauses the simulation while J and N talk.
  if (flow.state.stage === 'dialogue') return 0.72;
  if (flow.match.state.phase === 'paused') return 0.16;
  if (flow.match.state.phase === 'playing') return 0.54;
  return 0.72;
}

export function createStoryScore(context, url) {
  let recording, loading, requested, current;
  const voices = new Set();

  function sync(flow) {
    const movement = movementByChapter[flow?.state.chapter];
    if (movement === undefined) {
      requested = undefined;
      // Muting during a crossfade must silence the outgoing voice too.
      for (const voice of voices) fadeOut(voice, muteSeconds);
      current = undefined;
      return;
    }
    const entering = !requested;
    requested = { movement, volume: sceneVolume(flow) };
    if (recording) return playRequestedScene();
    // If a download fails, retry on the next visit, never on each line.
    if (entering) loading ??= loadRecording().finally(() => { loading = undefined; });
    return loading;
  }

  async function loadRecording() {
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      recording = await context.decodeAudioData(await response.arrayBuffer());
    } catch {
      // A missing or unsupported soundtrack must never block a match.
      return;
    }
    // The player may have left, muted, or changed chapters during decoding.
    if (requested) playRequestedScene();
  }

  function playRequestedScene() {
    const { movement, volume } = requested;
    if (current?.movement === movement) {
      if (current.volume !== volume) fadeTo(current, volume, 0.4);
      return;
    }
    const transition = current ? crossfadeSeconds : 0.15;
    if (current) fadeOut(current, transition);
    current = startMovement(movement);
    fadeTo(current, volume, transition);
  }

  function startMovement(movement) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = recording;
    source.loop = true;
    source.loopStart = movement * movementSeconds;
    source.loopEnd = Math.min(recording.duration, source.loopStart + movementSeconds);
    source.connect(gain).connect(context.destination);
    const voice = { source, gain, movement };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    source.start(context.currentTime, source.loopStart);
    return voice;
  }

  function fadeOut(voice, seconds) {
    fadeTo(voice, 0, seconds);
    voice.source.stop(context.currentTime + seconds);
  }

  function fadeTo(voice, volume, seconds) {
    voice.volume = volume;
    // Six time constants leave the outgoing audio below the noise floor.
    voice.gain.gain.setTargetAtTime(volume, context.currentTime, seconds / 6);
  }

  return { sync };
}
