import '@fontsource/archivo-black/latin-400.css';
import '@fontsource/barlow-condensed/latin-900.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/fraunces/latin-500.css';
import '@fontsource/fraunces/latin-900.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-800.css';
import '../styles/main.sass';
import '../styles/online.sass';
import '../styles/story.sass';
import scoreUrl from '../audio/room-for-one-more.mp3';
import { createStoryArt } from './story-art.mjs';
import { canvas, c } from './components/config';
import { createIntro } from './game/intro.mjs';
import { chapters, level } from './game/story.mjs';
import { createInput } from './game/input.mjs';
import { render } from './game/render.mjs';
import { ballSpeedText } from './game/debug.mjs';
import { loadProgress, saveProgress } from './game/progress.mjs';
import { createSound } from './sound.mjs';
import { connectOnline } from './online.mjs';
import { choosePlayer, showStandings } from './lobby.mjs';
import { inviteCode } from './player.mjs';
import { clearCourtLabels, copyInvitation, presentCourt, updatePower } from './court-display.mjs';
import { get, setText, updateMenu, showHelp, showChapters, showRules,
  sceneContent, showPanel, updateSidebar, effectText } from './interface.mjs';

let storage;
try { storage = window.localStorage; } catch { /* Session-only progress. */ }
const progress = loadProgress(storage);
const audio = createSound(progress, scoreUrl);
const cover = createStoryArt(get('cover'));
const stageArt = createStoryArt(get('stage'));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let flow, connection, remote, lastScene, dragTarget;
let previousTime = performance.now();

const input = createInput(window, {
  onAction: name => {
    if (name === 'start' && !get('panel').hidden) get('primary').click();
    else act(name);
  },
  onBlur: hold, onAdvance: () => act('advance'),
  isDialogue: () => !!flow?.line, isHorizontal: () => !!flow?.level.kind,
  enabled: () => !get('game').hidden && !get('modal').open,
  isPlaying: () => currentGame()?.phase === 'playing',
});

startGame().catch(error => {
  console.error(error);
  setText('load-message', 'Couldn’t start the game.');
  get('retry').hidden = false;
});

async function startGame() {
  preventTouchSelection();
  bindMenu();
  bindCourt();
  const chapter = updateMenu(progress);
  await waitForCoverFonts();
  cover.setScene(chapter, progress.typeface);
  document.documentElement.removeAttribute('data-loading');
  openInvite();
  window.addEventListener('hashchange', openInvite);
  requestAnimationFrame(frame);
}

function preventTouchSelection() {
  const touchScreen = window.matchMedia('(any-pointer: coarse), (hover: none)');
  function keepGestureInGame(event) {
    if (!touchScreen.matches && event.pointerType !== 'touch') return;
    // Nicknames, room codes and the manual copy field need native editing commands.
    if (event.target instanceof HTMLInputElement) return;
    event.preventDefault();
  }

  document.addEventListener('selectstart', keepGestureInGame);
  document.addEventListener('dragstart', keepGestureInGame);
  document.addEventListener('contextmenu', keepGestureInGame);
}

async function waitForCoverFonts() {
  // Lay out the saved typeface before asking which fonts are still loading.
  get('menu').getBoundingClientRect();
  // A stalled font should never keep the player out of the game.
  let timeout;
  const fallback = new Promise(resolve => { timeout = setTimeout(resolve, 6000); });
  await Promise.race([document.fonts.ready, fallback]);
  clearTimeout(timeout);
}

function openInvite() {
  const invite = inviteCode(location.hash);
  if (!invite || !get('game').hidden) return;
  choosePlayer({ storage, join: joinCourt, invite });
  history.replaceState(null, '', location.pathname + location.search);
}

function currentGame() {
  return flow?.match.state || remote?.match;
}

function playerSide() {
  return remote?.side ?? flow?.playerSide;
}

function storePreferences() {
  refreshCover();
  audio.syncScore(flow);
  if (!saveProgress(storage, progress)) setText('record', 'Progress saved for this session');
}

function refreshCover() {
  const chapter = updateMenu(progress);
  if (get('game').hidden) cover.setScene(chapter, progress.typeface);
}

function bindMenu() {
  document.addEventListener('pointerdown', audio.unlock);
  document.addEventListener('keydown', audio.unlock);
  document.addEventListener('click', event => {
    if (event.target.closest('button')) audio.select();
  });
  get('story').onclick = () => startSolo({
    chapter: progress.pendingWin ?? progress.cleared % chapters.length,
    resumeWin: progress.pendingWin !== undefined,
  });
  get('chapters').onclick = () => showChapters(progress.cleared, chapter => startSolo({ chapter }));
  get('choose-free').onclick = () => showRules(
    exhibition => startSolo({ exhibition }),
    () => choosePlayer({
      storage, typeface: progress.typeface,
      practice: (letter, practiceSide) => startSolo({ exhibition: 'grow', letter, practiceSide }),
    }),
  );
  get('choose-online').onclick = () => choosePlayer({ storage, join: joinCourt });
  get('rankings').onclick = showStandings;
  get('home').onclick = goHome;
  get('help').onclick = () => { hold(); showHelp(); };
  get('close').onclick = () => get('modal').close();
  get('modal').onclick = event => {
    if (event.target !== get('modal')) return;
    const { left, right, top, bottom } = event.target.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      get('modal').close();
    }
  };
  get('difficulty').onchange = event => {
    progress.difficulty = event.target.value;
    storePreferences();
  };
  for (const button of document.querySelectorAll('[data-face]')) {
    button.onclick = () => {
      progress.typeface = button.dataset.face;
      storePreferences();
    };
  }
  get('music').onclick = () => {
    progress.music = !progress.music;
    audio.unlock();
    storePreferences();
  };
  get('audio').onclick = () => {
    progress.sound = !progress.sound;
    audio.unlock();
    storePreferences();
  };
  get('fullscreen').hidden = !document.fullscreenEnabled;
  get('fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { get('fullscreen').hidden = true; }
  };
  document.addEventListener('fullscreenchange', () => {
    get('fullscreen').setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  });
}

function bindCourt() {
  get('copy-link').onclick = copyInvitation;
  get('activate').onclick = get('power-touch').onclick = () => act('ability');
  get('pause').onclick = () => act('pause');
  get('leave').onclick = goHome;
  get('skip').onclick = () => act('skip');
  get('swing').onclick = () => act('swing');
  get('boost').onclick = () => {
    const state = currentGame();
    const paddle = state[playerSide()];
    const towardBall = state.ball.y + state.ball.height / 2 < paddle.y + paddle.height / 2 ? -1 : 1;
    act((direction() || towardBall) < 0 ? 'dash-up' : 'dash-down');
  };
  for (const [id, sign] of [['negative', -1], ['positive', 1]]) {
    const button = get(id);
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      input.steer(sign);
    };
    button.onlostpointercapture = () => input.steer(0);
    button.onkeydown = event => {
      if (['Space', 'Enter'].includes(event.code)) input.steer(sign);
    };
    button.onkeyup = () => input.steer(0);
    button.onblur = () => { if (!button.matches(':active')) input.steer(0); };
  }
  canvas.onpointerdown = event => {
    canvas.setPointerCapture(event.pointerId);
    aimAtPointer(event);
  };
  canvas.onpointermove = event => {
    if (canvas.hasPointerCapture(event.pointerId)) aimAtPointer(event);
  };
  canvas.onlostpointercapture = () => { dragTarget = undefined; };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hold();
    audio.syncScore(flow);
  });
  window.addEventListener('pagehide', () => { if (connection) goHome(); });
  get('ball-speed').hidden = !new URLSearchParams(location.search).has('debug');
}

function aimAtPointer(event) {
  const rect = canvas.getBoundingClientRect();
  const fraction = flow?.level.kind ? (event.clientX - rect.left) / rect.width : (event.clientY - rect.top) / rect.height;
  dragTarget = fraction * 650;
}

function direction() {
  const state = currentGame();
  if (dragTarget === undefined || !state) return input.intent();
  const paddle = state.paddle || state[playerSide()];
  const center = state.kind ? paddle.x + paddle.width / 2 : paddle.y + paddle.height / 2;
  const offset = dragTarget - center;
  return Math.abs(offset) < (remote ? 13 : 4) ? 0 : Math.sign(offset);
}

function releaseControls() {
  dragTarget = undefined;
  input.clear();
  connection?.send(0);
}

function hold() {
  releaseControls();
  if (flow) act('hold');
}

function showCourt(visible) {
  releaseControls();
  audio.reset();
  clearCourtLabels();
  get('menu').hidden = visible;
  get('menu-footer').hidden = visible;
  get('game').hidden = !visible;
  get('setting').hidden = true;
  get('panel').hidden = true;
  get('touch').hidden = true;
  get('skip').hidden = true;
  get('pause').hidden = true;
  lastScene = null;
  previousTime = performance.now();
  window.scrollTo(0, 0);
}

function goHome() {
  connection?.close();
  flow = remote = connection = undefined;
  showCourt(false);
  audio.syncScore(undefined);
  refreshCover();
}

function startSolo(options) {
  showCourt(true);
  flow = createIntro({ ...options, typeface: progress.typeface, difficulty: progress.difficulty, onClear: index => {
    if (index < progress.cleared) return;
    progress.cleared = index + 1;
    progress.pendingWin = index;
    storePreferences();
  } });
  updateScene();
}

function joinCourt(profile) {
  connection?.close();
  connection = remote = undefined;
  showCourt(true);
  updateSidebar(level, 'online');
  setText('chapter-title', 'J vs N');
  setText('subtitle', 'Joining court…');
  c.clearRect(0, 0, canvas.width, canvas.height);
  showPanel({ tag: 'Online', title: 'Finding a court', copy: 'Connecting…', label: 'Cancel', action: goHome });
  connection = connectOnline({
    profile,
    onState(update) {
      remote = update;
      if (!get('panel').hidden) get('primary').blur();
      get('panel').hidden = true;
      presentCourt(update, audio);
    },
    onError(error) {
      connection = remote = undefined;
      get('touch').hidden = true;
      clearCourtLabels();
      showPanel({ tag: 'Online', title: 'Court closed', copy: error.message,
        label: 'Choose court', action: () => {
          goHome();
          choosePlayer({ storage, join: joinCourt, invite: profile.code });
        }, extra: 'Main menu', alternate: goHome });
    },
  });
}

function act(name) {
  if (connection) {
    if (name === 'ability') connection.ability();
    if (name === 'dash-up' || name === 'dash-down') connection.dash(name === 'dash-up' ? -1 : 1);
    return;
  }
  if (!flow) return;
  flow.action(name);
  updateScene();
}

function updateScene() {
  const { chapter, mode, stage, conversation, line } = flow.state;
  const game = flow.match.state;
  const key = [chapter, mode, stage, conversation, line, game.phase].join('/');
  if (key === lastScene) return;
  lastScene = key;
  releaseControls();
  audio.syncScore(flow);
  if (progress.pendingWin === chapter && mode === 'story' && (stage === 'complete' || stage === 'cleared')) {
    delete progress.pendingWin;
    storePreferences();
  }
  updateSidebar(flow.sceneLevel, mode, chapter, game.practice);
  const playing = game.phase === 'playing';
  get('skip').hidden = !(stage === 'practice-ready' || stage === 'practice' ||
    (stage === 'dialogue' && ['opening', 'afterPractice'].includes(conversation)));
  get('pause').hidden = !playing;
  get('touch').hidden = !playing;
  const scene = sceneContent(flow, act, goHome);
  if (flow.line) stageArt.setScene(chapter, progress.typeface, flow);
  get('setting').hidden = !flow.line;
  if (scene) return showPanel(scene);
  get('panel').hidden = true;
  document.activeElement?.blur();
  setText('status', flow.level.title + '. ' + get('objective').textContent);
}

function frame(now) {
  const seconds = Math.min((now - previousTime) / 1000, 0.1);
  previousTime = now;
  if (flow) {
    const intent = direction();
    flow.step(seconds, { [flow.playerSide]: () => intent });
    updateScene();
  } else if (remote) connection.send(direction());
  if (currentGame()) paintGame();
  else if (!get('menu').hidden && !reducedMotion.matches && !get('modal').open) cover.animate(now);
  requestAnimationFrame(frame);
}

function paintGame() {
  const state = currentGame();
  const side = playerSide();
  const opening = flow?.state.stage === 'dialogue' && flow.state.conversation === 'opening';
  const visibleRival = flow?.showOpponent ?? true;
  render(c, state, flow?.level || level, {
    showOpponent: visibleRival, showBall: visibleRival, players: remote?.players ?? flow?.level.players, side,
    showScores: !opening && !state.practice, showObstacle: !opening, motion: !reducedMotion.matches,
  });
  audio.watch(state, side);
  updatePower(state, side, remote?.waiting);
  setText('active-effects', remote?.resultNote || effectText(state, side));
  if (!get('ball-speed').hidden) setText('ball-speed', ballSpeedText(state));
}
