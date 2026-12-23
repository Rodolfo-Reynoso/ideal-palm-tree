export const WIDTH = 650;
export const HEIGHT = 650;
const BALL_SPEED = 250;
const COLLISION_SPEED_INCREMENT = 10;
const BASE_HEIGHT = 104;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function circleContact(ball, rect, touching = false) {
  const radius = ball.width / 2, x = ball.x + radius, y = ball.y + radius;
  const dx = x - clamp(x, rect.x, rect.x + rect.width);
  const dy = y - clamp(y, rect.y, rect.y + rect.height);
  return touching ? dx * dx + dy * dy <= radius * radius : dx * dx + dy * dy < radius * radius;
}

// Controllers supply a vertical intent (-1..1). No DOM or network dependencies.
export function botIntent(state) {
  const delta = state.ball.y + state.ball.height / 2 - (state.right.y + state.right.height / 2);
  return Math.abs(delta) < 6 ? 0 : Math.sign(delta);
}

export function createMatch({ targetScore = 2, random = Math.random, practice = false } = {}) {
  const contacts = new Set();
  const paddle = (x) => ({ x, y: (HEIGHT - BASE_HEIGHT) / 2, width: 44,
    height: BASE_HEIGHT, boostRemaining: 0 });
  const state = { phase: 'intro', left: paddle(18), right: paddle(WIDTH - 62),
    ball: { x: 313, y: 313, width: 24, height: 24, vx: 0, vy: 0 },
    obstacle: { x: 280, y: 170, width: 90, height: 28, hits: 3, active: true },
    scores: { left: 0, right: 0 }, targetScore, winner: null, practice, leftReturns: 0,
    serveRemaining: 0, serveVelocity: null, lastPaddle: null, obstacleContact: false };

  function serve() {
    contacts.clear();
    Object.assign(state.ball, { x: (WIDTH - state.ball.width) / 2,
      y: (HEIGHT - state.ball.height) / 2, vx: 0, vy: 0 });
    // Pick once before the countdown so the cue and actual launch agree.
    const angle = (random() - 0.5) * 1.2;
    state.serveVelocity = {
      vx: Math.cos(angle) * BALL_SPEED * (random() < 0.5 ? -1 : 1),
      vy: Math.sin(angle) * BALL_SPEED,
    };
    if (practice) {
      // Same 250 px/s baseline; aim the unscored practice serve toward J.
      const dx = state.left.x + state.left.width - state.ball.x;
      const dy = state.left.y + state.left.height / 2 - (state.ball.y + state.ball.height / 2);
      const distance = Math.hypot(dx, dy);
      state.serveVelocity = { vx: dx / distance * BALL_SPEED, vy: dy / distance * BALL_SPEED };
    }
    state.serveRemaining = 1.2;
    state.lastPaddle = null;
    state.obstacleContact = false;
  }

  function action(name) {
    if (name === 'start' && state.phase === 'intro') state.phase = 'ready';
    else if (name === 'start' && state.phase === 'ready') { state.phase = 'playing'; serve(); }
    else if (name === 'pause' && state.phase === 'playing') state.phase = 'paused';
    else if (name === 'resume' && state.phase === 'paused') state.phase = 'playing';
    else if (name === 'restart') {
      Object.assign(state.left, paddle(18));
      Object.assign(state.right, paddle(WIDTH - 62));
      state.scores.left = state.scores.right = 0;
      state.obstacle.active = true;
      state.obstacle.hits = 3;
      state.winner = null;
      state.leftReturns = 0;
      state.phase = 'ready';
      serve();
    }
  }

  function point(side) {
    if (practice) { serve(); return; } // Misses are retries, never practice points.
    state.scores[side]++;
    if (state.scores[side] >= state.targetScore) {
      state.winner = side;
      state.phase = 'ended';
      state.ball.vx = state.ball.vy = 0;
      state.serveRemaining = 0;
      state.serveVelocity = null;
    } else serve();
  }

  function movePaddle(p, intent, speed, dt) {
    p.boostRemaining = Math.max(0, p.boostRemaining - dt);
    p.height = BASE_HEIGHT * (p.boostRemaining > 0 ? 1.5 : 1);
    p.y = clamp(p.y + clamp(intent, -1, 1) * speed * dt, 0, HEIGHT - p.height);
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
    const angle = offset * Math.PI * 0.36;
    const speed = Math.hypot(b.vx, b.vy) + (contacts.has(side) ? 0 : COLLISION_SPEED_INCREMENT);
    if (side === 'left' && !contacts.has(side)) state.leftReturns++;
    b.vx = Math.cos(angle) * speed * (side === 'left' ? 1 : -1);
    b.vy = Math.sin(angle) * speed;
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
    increaseBallSpeed();
    o.hits--;
    if (o.hits === 0) {
      o.active = false;
      if (state.lastPaddle) {
        const p = state[state.lastPaddle];
        p.boostRemaining = 15;
        p.height = BASE_HEIGHT * 1.5;
        p.y = clamp(p.y, 0, HEIGHT - p.height);
      }
    }
  }

  function tick(dt, controllers) {
    if (state.phase !== 'playing') return;
    movePaddle(state.left, controllers.left?.(state) ?? 0, 50, dt);
    movePaddle(state.right, controllers.right?.(state) ?? botIntent(state), 185, dt);
    if (state.serveRemaining > 0) {
      state.serveRemaining = Math.max(0, state.serveRemaining - dt);
      if (state.serveRemaining === 0) {
        Object.assign(state.ball, state.serveVelocity);
        state.serveVelocity = null;
      }
      return;
    }
    const b = state.ball, previous = { x: b.x, y: b.y };
    releaseSeparatedContacts();
    b.x += b.vx * dt;
    b.y += b.vy * dt;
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
  return { state, action, step };
}
