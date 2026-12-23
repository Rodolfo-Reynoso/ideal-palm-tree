import { createRallyPowers } from './powers.mjs';
import { createLetterPowers } from './letters.mjs';
import { createOpponent } from './opponent.mjs';
export { botIntent } from './opponent.mjs';

export const WIDTH = 650;
export const HEIGHT = 650;
const BALL_SPEED = 250;
const COLLISION_SPEED_INCREMENT = 10;
const BASE_HEIGHT = 104;
const PLAYER_SPEED = 370;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function createPaddle(x) {
  return { x, y: (HEIGHT - BASE_HEIGHT) / 2, width: 44, height: BASE_HEIGHT, boostRemaining: 0 };
}

function resizePaddle(paddle, height) {
  const centerY = paddle.y + paddle.height / 2;
  paddle.height = height;
  paddle.y = clamp(centerY - height / 2, 0, HEIGHT - height);
}

function circleContact(ball, rect, touching = false) {
  const radius = ball.width / 2, x = ball.x + radius, y = ball.y + radius;
  const dx = x - clamp(x, rect.x, rect.x + rect.width);
  const dy = y - clamp(y, rect.y, rect.y + rect.height);
  return touching ? dx * dx + dy * dy <= radius * radius : dx * dx + dy * dy < radius * radius;
}

export function createMatch({
  targetScore = 2, random = Math.random, practice = false, power = 'grow', difficulty = 'normal', letters = null,
} = {}) {
  const contacts = new Set();
  const bots = { left: createOpponent(difficulty), right: createOpponent(difficulty) };
  const hasBlock = !practice && (power === 'grow' || power === 'mix');
  const state = { phase: 'intro', left: createPaddle(18), right: createPaddle(WIDTH - 62),
    ball: { x: 313, y: 313, width: 24, height: 24, vx: 0, vy: 0 },
    obstacle: { x: 280, y: 170, width: 90, height: 28, hits: 3, active: hasBlock },
    power: practice ? 'none' : power, difficulty, notice: '', noticeRemaining: 0,
    scores: { left: 0, right: 0 }, targetScore, winner: null, practice, leftReturns: 0,
    serveRemaining: 0, serveVelocity: null, lastPaddle: null, obstacleContact: false };

  const court = { width: WIDTH, height: HEIGHT };
  const powers = createRallyPowers(state, court);
  const initials = letters && !practice ? createLetterPowers(state, letters, court, powers) : null;
  powers.prepareServe();

  function serve() {
    contacts.clear();
    bots.left.reset();
    bots.right.reset();
    initials?.reset();
    powers.prepareServe();
    if (initials) refreshPaddleSizes();
    Object.assign(state.ball, { x: (WIDTH - state.ball.width) / 2,
      y: (HEIGHT - state.ball.height) / 2, vx: 0, vy: 0 });
    // Pick once before the countdown so the cue and actual launch agree.
    state.serveVelocity = practice ? practiceServe() : randomServe();
    state.serveRemaining = 1.2;
    state.lastPaddle = null;
    state.obstacleContact = false;
  }

  function randomServe() {
    const angle = (random() - 0.5) * 1.2;
    return {
      vx: Math.cos(angle) * BALL_SPEED * (random() < 0.5 ? -1 : 1),
      vy: Math.sin(angle) * BALL_SPEED,
    };
  }

  function practiceServe() {
    const dx = state.left.x + state.left.width - state.ball.x;
    const dy = state.left.y + state.left.height / 2 - (state.ball.y + state.ball.height / 2);
    const distance = Math.hypot(dx, dy);
    return { vx: dx / distance * BALL_SPEED, vy: dy / distance * BALL_SPEED };
  }

  function restart() {
    Object.assign(state.left, createPaddle(18));
    Object.assign(state.right, createPaddle(WIDTH - 62));
    state.scores.left = state.scores.right = 0;
    state.obstacle.active = hasBlock;
    state.obstacle.hits = 3;
    state.winner = null;
    state.notice = '';
    state.noticeRemaining = 0;
    state.leftReturns = 0;
    state.phase = 'ready';
    serve();
  }

  function action(name, side = 'left') {
    if (side !== 'left' && side !== 'right') return;
    if (name === 'start' && state.phase === 'intro') state.phase = 'ready';
    else if (name === 'start' && state.phase === 'ready') { state.phase = 'playing'; serve(); }
    else if (name === 'pause' && state.phase === 'playing') state.phase = 'paused';
    else if (name === 'resume' && state.phase === 'paused') state.phase = 'playing';
    else if (name === 'restart') restart();
    else if (name === 'ability' && initials) {
      initials.activate(side);
      refreshPaddleSizes();
    } else powers.activate(name, side);
  }

  function point(side) {
    if (practice) { serve(); return; } // Misses are retries, never practice points.
    state.scores[side]++;
    if (state.scores[side] >= state.targetScore) {
      state.winner = side;
      initials?.reset();
      if (initials) refreshPaddleSizes();
      state.phase = 'ended';
      state.ball.vx = state.ball.vy = 0;
      state.serveRemaining = 0;
      state.serveVelocity = null;
    } else serve();
  }

  function setLetter(side, letter) {
    if (!initials || (side !== 'left' && side !== 'right')) return;
    initials.setLetter(side, letter);
    refreshPaddleSizes();
  }

  function refreshPaddleSizes() {
    sizePaddle('left');
    sizePaddle('right');
  }

  function sizePaddle(side) {
    const paddle = state[side];
    const base = BASE_HEIGHT * (paddle.boostRemaining > 0 ? 1.5 : 1);
    const height = base * (initials?.reach(side) ?? 1);
    if (paddle.height !== height) resizePaddle(paddle, height);
  }

  function movePaddle(side, controller, dt) {
    const p = state[side];
    const bot = bots[side];
    const intent = controller ? controller(state) : bot.intent(state, side, dt);
    const speed = controller ? PLAYER_SPEED : bot.speed;
    if (p.boostRemaining > 0) {
      p.boostRemaining = Math.max(0, p.boostRemaining - dt);
    }
    sizePaddle(side);
    const input = clamp(intent, -1, 1) * speed;
    const velocity = initials ? initials.velocity(side, input) : input;
    const distance = powers.travel(p, velocity, dt);
    p.y = clamp(p.y + distance, 0, HEIGHT - p.height);
  }

  function paddleBounce(p, side, previous) {
    const b = state.ball;
    const incoming = side === 'left' ? b.vx < 0 : b.vx > 0;
    const crossedFace = side === 'left' ? previous.x >= p.x + p.width && b.x <= p.x + p.width :
      previous.x + b.width <= p.x && b.x + b.width >= p.x;
    const fraction = side === 'left' ?
      (p.x + p.width - previous.x) / (b.x - previous.x) :
      (p.x - b.width - previous.x) / (b.x - previous.x);
    const crossingY = previous.y + (b.y - previous.y) * fraction + b.height / 2;
    const flatFaceCrossing = crossedFace && crossingY >= p.y && crossingY <= p.y + p.height;
    if (!incoming || !(circleContact(b, p) || flatFaceCrossing)) return;
    b.x = side === 'left' ? p.x + p.width : p.x - b.width;
    const offset = clamp((b.y + b.height / 2 - p.y - p.height / 2) / (p.height / 2), -1, 1);
    const incomingSpeed = Math.hypot(b.vx, b.vy);
    const bounceSpeed = incomingSpeed + (contacts.has(side) ? 0 : COLLISION_SPEED_INCREMENT);
    const { angle, speed } = powers.returnShot(side, offset * Math.PI * 0.36, bounceSpeed);
    if (side === 'left' && !contacts.has(side)) state.leftReturns++;
    b.vx = Math.cos(angle) * speed * (side === 'left' ? 1 : -1);
    b.vy = Math.sin(angle) * speed;
    initials?.onReturn(side);
    contacts.add(side);
    state.lastPaddle = side;
  }

  function releaseSeparatedContacts() {
    const b = state.ball;
    for (const side of ['left', 'right']) {
      const p = state[side];
      if (!circleContact(b, p, true)) contacts.delete(side);
    }
    if (b.y > 0) contacts.delete('top');
    if (b.y + b.height < HEIGHT) contacts.delete('bottom');
  }

  function wallBounce(side) {
    const b = state.ball;
    const incoming = side === 'top' ? b.vy < 0 : b.vy > 0;
    b.y = side === 'top' ? 0 : HEIGHT - b.height;
    if (!incoming) return;
    b.vy = -b.vy;
    initials?.onBounce('wall');
    if (!contacts.has(side)) increaseBallSpeed();
    contacts.add(side);
  }

  function increaseBallSpeed() {
    const b = state.ball, speed = Math.hypot(b.vx, b.vy);
    if (speed === 0) return;
    const scale = (speed + COLLISION_SPEED_INCREMENT) / speed;
    b.vx *= scale; b.vy *= scale;
  }

  function obstacleBounce(previous) {
    const b = state.ball, o = state.obstacle;
    const contact = o.active && circleContact(b, o);
    if (!contact) { state.obstacleContact = false; return; }
    if (state.obstacleContact) return;
    state.obstacleContact = true;
    let face;
    if (previous.y + b.height <= o.y) face = 'top';
    else if (previous.y >= o.y + o.height) face = 'bottom';
    else if (previous.x + b.width <= o.x) face = 'left';
    else if (previous.x >= o.x + o.width) face = 'right';
    else face = [['left', b.x + b.width - o.x], ['right', o.x + o.width - b.x],
      ['top', b.y + b.height - o.y], ['bottom', o.y + o.height - b.y]]
      .sort((a, b) => a[1] - b[1])[0][0];
    if (face === 'top') { b.y = o.y - b.height; b.vy = -Math.abs(b.vy); }
    if (face === 'bottom') { b.y = o.y + o.height; b.vy = Math.abs(b.vy); }
    if (face === 'left') { b.x = o.x - b.width; b.vx = -Math.abs(b.vx); }
    if (face === 'right') { b.x = o.x + o.width; b.vx = Math.abs(b.vx); }
    initials?.onBounce('block');
    increaseBallSpeed();
    o.hits--;
    if (o.hits) return;
    o.active = false;
    if (!state.lastPaddle) return;
    const paddle = state[state.lastPaddle];
    paddle.boostRemaining = 15;
    sizePaddle(state.lastPaddle);
    powers.announce('Paddle +50%');
  }

  function resolveDinger() {
    const { ball, dingerSide } = state;
    const defender = dingerSide === 'left' ? 'right' : 'left';
    const foul = ball.y <= 0 || ball.y + ball.height >= HEIGHT;
    const passed = ball.x + ball.width < 0 || ball.x > WIDTH;
    if (!foul && !passed && !circleContact(ball, state[defender])) return;
    state.dingerSide = null;
    powers.announce(foul ? 'Foul!' : 'Home run!');
    point(foul ? defender : dingerSide);
  }

  const stationary = () => 0;
  function tick(dt, { left = stationary, right = null }) {
    if (state.phase !== 'playing') return;
    powers.step(dt);
    initials?.step(dt);
    movePaddle('left', left, dt);
    movePaddle('right', right, dt);
    if (state.serveRemaining > 0) {
      state.serveRemaining = Math.max(0, state.serveRemaining - dt);
      if (state.serveRemaining === 0) {
        Object.assign(state.ball, state.serveVelocity);
        state.serveVelocity = null;
        powers.launchDecoys();
        initials?.launch();
      }
      return;
    }
    const b = state.ball, previous = { x: b.x, y: b.y };
    releaseSeparatedContacts();
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (state.dingerSide) {
      resolveDinger();
      return;
    }
    if (b.y <= 0) wallBounce('top');
    if (b.y + b.height >= HEIGHT) wallBounce('bottom');
    paddleBounce(state.left, 'left', previous);
    paddleBounce(state.right, 'right', previous);
    obstacleBounce(previous);
    if (b.x + b.width < 0) point('right');
    else if (b.x > WIDTH) point('left');
  }

  function step(seconds, controllers = {}) {
    // Bound tab-resume gaps. Limit travel per substep, not velocity, so fast
    // rallies cannot skip a paddle or cross several walls in one collision check.
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    let remaining = Math.min(seconds, 0.1);
    while (remaining > 1e-9 && state.phase === 'playing') {
      const b = state.ball;
      const speed = Math.hypot(b.vx, b.vy);
      const safeTravel = Math.min(b.width, b.height) / 4;
      const dt = Math.min(remaining, 1 / 240, safeTravel / Math.max(speed, 1));
      tick(dt, controllers);
      remaining -= dt;
    }
  }
  return { state, action, step, setLetter };
}
