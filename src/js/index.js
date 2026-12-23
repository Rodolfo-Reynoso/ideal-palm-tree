import '../styles/main.sass';
import { c } from './components/config';
import { createIntro } from './game/intro.mjs';
import { createInput } from './game/input.mjs';
import { render } from './game/render.mjs';
import { level, dialogue } from './game/story.mjs';
import { ballSpeedText } from './game/debug.mjs';
import { placeSpeechBubble } from './game/speech.mjs';

const flow = createIntro();
const element = id => document.getElementById(id);
const panel = document.querySelector('.panel'), court = document.querySelector('.court');
const heading = element('scene-title'), copy = element('scene-copy'), primary = element('primary');
const pause = element('pause'), restart = element('restart'), skip = element('skip');
const bubble = element('speech-bubble'), advance = element('advance');
const tail = element('speech-tail');
let shownScene;
function act(name) { flow.action(name); input.clear(); updateScene(); }
const input = createInput(window, { onAction: name => act(name === 'start' && flow.match.state.phase === 'paused' ? 'pause' : name),
  onBlur: () => act('hold'), isDialogue: () => !!flow.line, onAdvance: () => act('advance') });
document.addEventListener('visibilitychange', () => { if (document.hidden) act('hold'); });
advance.addEventListener('click', () => act('advance'));
bubble.addEventListener('click', event => { if (!event.target.closest('button')) act('advance'); });
primary.addEventListener('click', () => {
  const { stage } = flow.state;
  act(stage === 'demo-end' ? 'replay' : stage === 'freeplay-end' ? 'freeplay' :
    flow.match.state.phase === 'paused' ? 'pause' : 'start');
});
pause.addEventListener('click', () => act('pause'));
restart.addEventListener('click', () => act('restart'));
skip.addEventListener('click', () => act('skip'));
element('freeplay').addEventListener('click', () => act('freeplay'));
element('back-story').addEventListener('click', () => act('replay'));

function positionBubble() {
  const line = flow.line;
  if (!line) return;
  const side = line.speaker === 'J' ? 'left' : 'right', p = flow.match.state[side];
  const scaleX = court.clientWidth / 650, scaleY = court.clientHeight / 650;
  const placement = placeSpeechBubble({ side, anchorX: (p.x + p.width / 2) * scaleX,
    anchorY: (p.y + p.height / 2) * scaleY, courtWidth: court.clientWidth, courtHeight: court.clientHeight,
    width: bubble.offsetWidth, height: bubble.offsetHeight, gap: (p.width / 2 + 12) * scaleX });
  bubble.style.left = `${placement.left}px`; bubble.style.top = `${placement.top}px`;
  bubble.dataset.side = side;
  tail.style.left = `${side === 'left' ? placement.left - 7 : placement.left + bubble.offsetWidth - 7}px`;
  tail.style.top = `${placement.top + placement.tailY - 7}px`;
  tail.dataset.side = side;
}
new ResizeObserver(positionBubble).observe(court);

function updateScene() {
  const { stage, mode, conversation, line: index } = flow.state;
  const match = flow.match.state, paused = match.phase === 'paused' && !flow.line;
  const key = `${stage}/${conversation}/${index}/${match.phase}`;
  if (shownScene === key) return;
  shownScene = key; input.clear();
  bubble.hidden = !flow.line;
  tail.hidden = !flow.line;
  panel.hidden = !!flow.line || (['practice', 'match', 'freeplay'].includes(stage) && !paused);
  pause.disabled = !['practice', 'match', 'freeplay'].includes(stage);
  pause.textContent = paused ? 'Resume' : 'Pause';
  restart.textContent = mode === 'story' ? 'Replay intro' : 'Restart';
  element('freeplay').hidden = mode === 'freeplay';
  element('back-story').hidden = mode !== 'freeplay';
  skip.hidden = mode !== 'story' || !['dialogue', 'practice-ready', 'practice'].includes(stage) ||
    (stage === 'dialogue' && ['win', 'lose'].includes(conversation));
  element('mode-hint').textContent = mode === 'freeplay' ? 'Free play - first to two.' :
    stage === 'practice' ? 'Practice: move J, then return once. Misses are free retries.' : 'Chapter 01 - experimental dialogue';
  if (flow.line) {
    element('speaker').textContent = flow.line.speaker;
    element('dialogue-line').textContent = flow.line.text;
    element('line-progress').textContent = `${index + 1} / ${dialogue[conversation].length}`;
    positionBubble(); advance.focus({ preventScroll: true });
    element('status').textContent = `${flow.line.speaker}: ${flow.line.text}`;
    return;
  }
  const scenes = {
    'practice-ready': ['A return, not an exam', 'Move with W / S or Up / Down. Return the ball once after moving. Missing costs nothing; try again or skip practice.', 'Start practice'],
    'match-ready': ['Now it counts', level.objective, 'Start match'],
    'freeplay-ready': ['J versus N', level.objective, 'Start match'],
    'freeplay-end': [match.winner === 'left' ? 'J takes the round' : 'N takes the round', 'First to two. Ready for another?', 'Play again'],
    'demo-end': ['Next: JoB', 'J heads toward work with more questions than qualifications. End of this experimental demo.', 'Replay intro'],
  };
  const scene = paused ? ['Take a breath', 'The court is waiting. Resume when you are ready.', 'Resume'] : scenes[stage];
  if (scene) {
    [heading.textContent, copy.textContent, primary.textContent] = scene;
    primary.focus({ preventScroll: true });
  }
  element('status').textContent = stage === 'practice' ? 'Move J, then return once. No points in practice.' :
    scene ? scene[0] : 'Match in progress. First to two.';
}

let previousTime;
function frame(time) {
  const elapsed = previousTime === undefined ? 0 : (time - previousTime) / 1000;
  previousTime = time; flow.step(elapsed, { left: input.intent });
  const opening = flow.state.stage === 'dialogue' && flow.state.conversation === 'opening';
  render(c, flow.match.state, level, { showOpponent: flow.showOpponent, showBall: flow.showOpponent,
    showObstacle: !opening, showScores: !opening && !flow.match.state.practice });
  updateScene(); positionBubble();
  const text = ballSpeedText(flow.match.state);
  if (element('ball-speed').textContent !== text) element('ball-speed').textContent = text;
  requestAnimationFrame(frame);
}
updateScene(); requestAnimationFrame(frame);
