import { createRallyPowers } from './powers.mjs';
import { createLetterPowers } from './letters.mjs';
import { placeLetter, ballContact, letterWidth, letterHeight } from './letter-shapes.mjs';
import { chooseLetterShot, startBend, bendShot, clearsStrokes } from './letter-rebounds.mjs';
import { createOpponent } from './opponent.mjs';
export { botIntent } from './opponent.mjs';

export const WIDTH = 650;
export const HEIGHT = 650;
const BALL_SPEED = 250;
const COLLISION_SPEED_INCREMENT = 10;
const BASE_HEIGHT = 104;
const PLAYER_SPEED = 370;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function createPaddle(side, glyph, typeface) {
  const width = glyph ? letterWidth : 44;
  const height = glyph ? letterHeight : BASE_HEIGHT;
  const x = side === 'left' ? 18 : WIDTH - width - 18;
  const paddle = { x, y: (HEIGHT - height) / 2, width, height, boostRemaining: 0 };
  if (glyph) Object.assign(paddle, { glyph, typeface });
  return paddle;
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
  paddleLetters = {}, typeface = 'sans',
} = {}) {
  const contacts = new Set();
  const bots = { left: createOpponent(difficulty), right: createOpponent(difficulty) };
  const hasBlock = !practice && (power === 'grow' || power === 'mix');
  const state = { phase: 'intro',
    left: createPaddle('left', paddleLetters.left, typeface),
    right: createPaddle('right', paddleLetters.right, typeface),
    ball: { x: 313, y: 313, width: 24, height: 24, vx: 0, vy: 0 },
    obstacle: { x: 280, y: 170, width: 90, height: 28, hits: 3, active: hasBlock },
    power: practice ? 'none' : power, difficulty, notice: '', noticeRemaining: 0,
    scores: { left: 0, right: 0 }, targetScore, winner: null, practice, leftReturns: 0,
    serveRemaining: 0, serveVelocity: null, lastPaddle: null, obstacleContact: false };

  const court = { width: WIDTH, height: HEIGHT };
  let bend = null;
  const powers = createRallyPowers(state, court);
  const initials = letters && !practice ? createLetterPowers(state, letters, court, powers) : null;
  powers.prepareServe();

  function serve() {
    contacts.clear();
    bend = null;
    if (state.left.glyph) state.impact = null;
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
    Object.assign(state.left, createPaddle('left', paddleLetters.left, typeface));
    Object.assign(state.right, createPaddle('right', paddleLetters.right, typeface));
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
      powers.resetSpin();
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
    const base = (paddle.glyph ? letterHeight : BASE_HEIGHT) * (paddle.boostRemaining > 0 ? 1.5 : 1);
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

  function paddleBounce(side, previous) {
    const paddle = state[side];
    const ball = state.ball;
    const direction = side === 'left' ? 1 : -1;
    if (ball.vx * direction >= 0) return;
    const strike = paddle.glyph
      ? strikeLetter(paddle, direction)
      : strikeFlatPaddle(paddle, direction, previous);
    if (!strike) return;

    const incoming = { vx: ball.vx, vy: ball.vy };
    const speed = Math.hypot(incoming.vx, incoming.vy);
    const faster = speed + (contacts.has(side) ? 0 : COLLISION_SPEED_INCREMENT);
    const angle = paddle.swingRemaining ? aimByHeight(paddle) : strike.angle;
    const returned = powers.returnShot(side, angle, faster);
    if (side === 'left' && !contacts.has(side)) state.leftReturns++;
    ball.vx = direction * Math.cos(returned.angle) * returned.speed;
    ball.vy = Math.sin(returned.angle) * returned.speed;
    // A charged shot owns the flight until contact. A passive curve must
    // never steer a deliberate smash or an armed letter power off course.
    bend = state.dingerSide || paddle.abilityArmed ? null : startBend(strike.bend);
    initials?.onReturn(side);
    if (strike.shape && !clearsStrokes(strike.shape, ball, bend)) {
      returnThroughOpening(paddle, previous, incoming);
    }
    contacts.add(side);
    state.lastPaddle = side;
  }

  function returnThroughOpening(paddle, previous, incoming) {
    // A ball that entered through a narrow gap can retrace its path with
    // the normal speed boost, without awarding another hit.
    const ball = state.ball;
    const scale = Math.hypot(ball.vx, ball.vy) / Math.hypot(incoming.vx, incoming.vy);
    ball.x = previous.x;
    ball.y = previous.y;
    ball.vx = -incoming.vx * scale;
    ball.vy = -incoming.vy * scale;
    bend = null;
    state.impact.label = paddle.glyph + ' · Rebound';
  }

  function nearbyLetter(paddle) {
    // The fastest checks stay cheap while the ball crosses open court.
    const reach = Math.hypot(paddle.width, paddle.height) / 2 + state.ball.width;
    const dx = paddle.x + paddle.width / 2 - state.ball.x - state.ball.width / 2;
    if (Math.abs(dx) > reach && !paddle.spinRemaining) return null;
    return placeLetter(paddle, court);
  }

  function strikeLetter(paddle, direction) {
    const ball = state.ball;
    const shape = nearbyLetter(paddle);
    if (!shape) return null;
    const hit = ballContact(shape, ball);
    if (!hit) return null;
    const approaching = ball.vx * hit.nx + ball.vy * hit.ny < 0;
    if (hit.nx * direction < 0 && !approaching) return null;
    ball.x += hit.nx * hit.depth;
    ball.y = clamp(ball.y + hit.ny * hit.depth, 0, HEIGHT - ball.height);
    const shot = chooseLetterShot(paddle.glyph, hit, ball);
    const name = paddle.swingRemaining ? 'Smash' : shot.name;
    state.impact = { x: hit.x, y: hit.y, remaining: 0.42, label: paddle.glyph + ' · ' + name };
    return { ...shot, shape };
  }

  function strikeFlatPaddle(paddle, direction, previous) {
    const ball = state.ball;
    const face = direction > 0 ? paddle.x + paddle.width : paddle.x - ball.width;
    const fraction = (face - previous.x) / (ball.x - previous.x);
    const crossingY = previous.y + (ball.y - previous.y) * fraction + ball.height / 2;
    const crossed = fraction >= 0 && fraction <= 1 && crossingY >= paddle.y && crossingY <= paddle.y + paddle.height;
    if (!crossed && !circleContact(ball, paddle)) return null;
    ball.x = face;
    return { angle: aimByHeight(paddle) };
  }

  function aimByHeight(paddle) {
    const ball = state.ball;
    const offset = (ball.y + ball.height / 2 - paddle.y - paddle.height / 2) / (paddle.height / 2);
    return clamp(offset, -1, 1) * Math.PI * 0.36;
  }

  function touchingPaddle(paddle, includeEdge = false) {
    if (paddle.glyph) {
      const shape = nearbyLetter(paddle);
      return shape && !!ballContact(shape, state.ball);
    }
    return circleContact(state.ball, paddle, includeEdge);
  }

  function releaseSeparatedContacts() {
    const b = state.ball;
    for (const side of ['left', 'right']) {
      if (contacts.has(side) && !touchingPaddle(state[side], true)) contacts.delete(side);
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
    bend = null;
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
    bend = null;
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
    if (!foul && !passed && !touchingPaddle(state[defender])) return;
    state.dingerSide = null;
    powers.announce(foul ? 'Foul!' : 'Home run!');
    point(foul ? defender : dingerSide);
  }

  const stationary = () => 0;
  function tick(dt, { left = stationary, right = null }) {
    if (state.phase !== 'playing') return;
    if (state.impact) {
      state.impact.remaining -= dt;
      if (state.impact.remaining <= 0) state.impact = null;
    }
    if (bend) {
      bendShot(state.ball, bend, dt);
      if (bend.remaining <= 0) bend = null;
    }
    powers.step(dt);
    initials?.step(dt);
    movePaddle('left', left, dt);
    movePaddle('right', right, dt);
    if (state.serveRemaining > 0) {
      state.serveRemaining = Math.max(0, state.serveRemaining - dt);
      if (state.serveRemaining === 0) {
        Object.assign(state.ball, state.serveVelocity);
        state.serveVelocity = null;
        powers.launch();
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
    paddleBounce('left', previous);
    paddleBounce('right', previous);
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
      // Sample the same two-pixel intervals used to check the way out of a
      // letter. A fast ball can otherwise skim past the tip of a fine serif.
      const safeTravel = state.left.glyph || state.right.glyph ? 2 : Math.min(b.width, b.height) / 4;
      const dt = Math.min(remaining, 1 / 240, safeTravel / Math.max(speed, 1));
      tick(dt, controllers);
      remaining -= dt;
    }
  }
  return { state, action, step, setLetter };
}
