import { WIDTH, HEIGHT } from './match.mjs';
import { ballContact, placeArcadeJ, placeBossLetters } from './letter-shapes.mjs';

const CEILING = 106;
const PADDLE_SPEED = 455;
const BALL_SIZE = 24;
const SCOOP_DURATION = 0.4;
const SCOOP_TURN = 0.9;
const SETTINGS = {
  easy:   { lives: 4, width: 178, speed: 295, bossSpeed: 70, assist: 0.44 },
  normal: { lives: 3, width: 148, speed: 345, bossSpeed: 95, assist: 0.33 },
  hard:   { lives: 2, width: 120, speed: 410, bossSpeed: 125, assist: 0.20 },
};

export function createArcade({ kind, difficulty = 'normal', random = Math.random, typeface = 'sans' }) {
  if (kind !== 'job' && kind !== 'boss') throw new RangeError('Unknown arcade chapter');
  const settings = SETTINGS[difficulty] ?? SETTINGS.normal;
  const state = createCourt(kind, settings, typeface);

  function action(name) {
    if (name === 'restart') {
      Object.assign(state, createCourt(kind, settings, typeface), { phase: 'ready' });
    } else if (name === 'start' && state.phase === 'intro') {
      state.phase = 'ready';
    } else if (name === 'start' && state.phase === 'ready') {
      state.phase = 'playing';
      prepareServe(state, settings, random);
    } else if (name === 'pause' && state.phase === 'playing') {
      state.phase = 'paused';
    } else if (name === 'resume' && state.phase === 'paused') {
      state.phase = 'playing';
    }
  }

  function step(seconds, controllers = {}) {
    if (!Number.isFinite(seconds)) return;
    let remaining = Math.min(0.1, seconds);
    while (remaining > 1e-9 && state.phase === 'playing') {
      // Even the fastest boss shot travels under three pixels per step.
      const dt = Math.min(remaining, 1 / 240);
      const intent = controllers.left?.(state) ?? 0;
      advanceCourt(state, settings, intent, dt);
      if (state.ball.y >= HEIGHT) {
        state.lives--;
        if (state.lives === 0) endRound(state, 'right');
        else prepareServe(state, settings, random);
      }
      remaining -= dt;
    }
  }
  return { state, action, step };
}

function createCourt(kind, settings, typeface) {
  const width = settings.width;
  const height = width * 0.55;
  const paddle = { x: (WIDTH - width) / 2, y: HEIGHT - height - 12, width, height, typeface };
  const boss = kind === 'boss' ? {
    x: 215, y: CEILING + 8, width: 220, height: 86,
    hp: 3, maxHp: 3, flash: 0, vx: settings.bossSpeed, typeface,
  } : null;
  const bricks = boss ? [] : createPackages();
  const total = boss ? boss.maxHp : bricks.length;
  const ball = {
    x: (WIDTH - BALL_SIZE) / 2, y: boss ? boss.y + boss.height : paddle.y - BALL_SIZE,
    width: BALL_SIZE, height: BALL_SIZE, vx: 0, vy: 0,
  };
  return {
    kind, phase: 'intro', winner: null, elapsed: 0, leftReturns: 0,
    lives: settings.lives, maxLives: settings.lives, remaining: total, total,
    paddle, ball, boss, bricks, serveRemaining: 0, serveVelocity: null,
    impact: null, scoopRemaining: 0,
  };
}

function createPackages() {
  return Array.from({ length: 8 }, (_, index) => {
    const row = Math.floor(index / 4);
    return {
      x: 37 + (index % 4) * 146, y: 148 + row * 60,
      width: 138, height: 46, row, active: true,
    };
  });
}

function prepareServe(state, settings, random) {
  const { paddle, boss, ball } = state;
  state.impact = null;
  state.scoopRemaining = 0;
  paddle.x = (WIDTH - paddle.width) / 2;
  ball.x = (WIDTH - BALL_SIZE) / 2;
  ball.y = boss ? boss.y + boss.height : paddle.y - BALL_SIZE;
  ball.vx = ball.vy = 0;
  const direction = random() < 0.5 ? -1 : 1;
  if (boss) {
    boss.x = (WIDTH - boss.width) / 2;
    boss.vx = direction * Math.abs(boss.vx);
  }
  state.serveRemaining = 1.2;
  const speed = settings.speed + (boss ? (boss.maxHp - boss.hp) * 30 : 0);
  const angle = direction * (boss ? 0.28 : 0.24);
  state.serveVelocity = {
    vx: Math.sin(angle) * speed,
    vy: Math.cos(angle) * speed * (boss ? 1 : -1),
  };
}

function advanceCourt(state, settings, intent, dt) {
  const { paddle, ball, boss } = state;
  state.elapsed += dt;
  if (state.impact) {
    state.impact.remaining -= dt;
    if (state.impact.remaining <= 0) state.impact = null;
  }
  const movement = Math.max(-1, Math.min(1, intent)) * PADDLE_SPEED * dt;
  paddle.x = Math.max(0, Math.min(WIDTH - paddle.width, paddle.x + movement));

  if (state.serveRemaining > 0) {
    if (!boss) ball.x = centerX(paddle) - BALL_SIZE / 2;
    state.serveRemaining = Math.max(0, state.serveRemaining - dt);
    if (state.serveRemaining <= 1e-9) {
      state.serveRemaining = 0;
      Object.assign(ball, state.serveVelocity);
      state.serveVelocity = null;
    }
    return;
  }
  if (boss) moveBoss(boss, dt);
  curlScoop(state, dt);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  bounceOffWalls(state);
  catchWithJ(state, settings);
  if (boss) strikeBoss(state, settings);
  else breakPackage(state);
}

function centerX(body) {
  return body.x + body.width / 2;
}

function touches(ball, target) {
  const dx = Math.max(0, Math.abs(centerX(ball) - centerX(target)) - target.width / 2);
  const dy = Math.max(0, Math.abs(ball.y + BALL_SIZE / 2 - target.y - target.height / 2) - target.height / 2);
  return dx * dx + dy * dy <= (BALL_SIZE / 2) ** 2;
}

function bounceOffWalls(state) {
  const { ball } = state;
  if (ball.x < 0 || ball.x + BALL_SIZE > WIDTH) {
    state.scoopRemaining = 0;
    ball.x = Math.max(0, Math.min(ball.x, WIDTH - BALL_SIZE));
    ball.vx *= -1;
  }
  if (ball.y < CEILING) {
    state.scoopRemaining = 0;
    ball.y = CEILING;
    ball.vy = Math.abs(ball.vy);
  }
}

function catchWithJ(state, settings) {
  const { ball, paddle } = state;
  if (ball.vy <= 0 || ball.y + BALL_SIZE < paddle.y) return;
  const hit = ballContact(placeArcadeJ(paddle), ball);
  // The inner tip points upward too. Sliding that tip under a miss would
  // send the ball back through the stem, so only the leading half can catch.
  if (!hit || hit.ny >= 0 || hit.y > paddle.y + paddle.height / 2) return;
  ball.x = Math.max(0, Math.min(WIDTH - BALL_SIZE, ball.x + hit.nx * hit.depth));
  ball.y += hit.ny * hit.depth;
  state.leftReturns++;
  const speed = Math.hypot(ball.vx, ball.vy);
  const { angle, label } = chooseReturn(state, settings, hit, speed);
  state.impact = { x: hit.x, y: hit.y, remaining: 0.24, label };
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.cos(angle) * speed;
}

function chooseReturn(state, settings, hit, speed) {
  const { paddle } = state;
  const offset = (hit.x - centerX(paddle)) / (paddle.width / 2);
  if (offset > 0 && hit.nx > 0.04) {
    state.scoopRemaining = SCOOP_DURATION;
    return { angle: hit.nx * 0.24, label: 'J · Scoop' };
  }
  // A centered catch aims for a live target, so the final package needn't take dozens of rallies.
  if (Math.abs(offset) <= settings.assist) {
    return { angle: aimAtTarget(state, speed), label: 'J · Aim' };
  }
  return { angle: offset * Math.PI / 3, label: 'J · Bank' };
}

function curlScoop(state, dt) {
  if (!state.scoopRemaining) return;
  const { ball } = state;
  const elapsed = Math.min(dt, state.scoopRemaining);
  state.scoopRemaining -= elapsed;
  const speed = Math.hypot(ball.vx, ball.vy);
  const angle = Math.atan2(ball.vx, -ball.vy) - SCOOP_TURN * elapsed / SCOOP_DURATION;
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.cos(angle) * speed;
}

function aimAtTarget({ boss, ball, bricks }, speed) {
  if (boss) {
    const rise = ball.y - boss.y - boss.height;
    const travelTime = Math.hypot(centerX(boss) - centerX(ball), rise) / speed;
    return Math.atan2(bossPosition(boss, travelTime) + boss.width / 2 - centerX(ball), rise);
  }
  const distance = brick => Math.abs(centerX(brick) - centerX(ball));
  const target = bricks.filter(brick => brick.active).sort((a, b) => distance(a) - distance(b))[0];
  return Math.atan2(centerX(target) - centerX(ball), ball.y - target.y - target.height);
}

function breakPackage(state) {
  const { ball, bricks } = state;
  const brick = bricks.find(box => box.active && touches(ball, box));
  if (!brick) return;
  state.scoopRemaining = 0;
  brick.active = false;
  state.remaining--;
  if (state.remaining === 0) return endRound(state, 'left');
  const dx = centerX(ball) - centerX(brick);
  const dy = ball.y + BALL_SIZE / 2 - brick.y - brick.height / 2;
  if (Math.abs(dx) - brick.width / 2 > Math.abs(dy) - brick.height / 2) {
    ball.vx = Math.sign(dx) * Math.abs(ball.vx);
  } else {
    ball.vy = Math.sign(dy) * Math.abs(ball.vy);
  }
}

// Mirror a future position at the rails so a centered return can lead a moving boss.
function bossPosition(boss, seconds) {
  const x = boss.x + boss.vx * seconds;
  const right = WIDTH - boss.width;
  if (x < 0) return -x;
  return x > right ? right * 2 - x : x;
}

function moveBoss(boss, dt) {
  const x = bossPosition(boss, dt);
  if (boss.x + boss.vx * dt !== x) boss.vx *= -1;
  boss.x = x;
  boss.flash = Math.max(0, boss.flash - dt);
}

function strikeBoss(state, settings) {
  const { boss, ball } = state;
  if (ball.vy >= 0 || ball.y > boss.y + boss.height) return;
  for (const { letter, shape } of placeBossLetters(boss)) {
    const hit = ballContact(shape, ball);
    if (hit) return resolveBossHit(state, settings, letter, hit);
  }
}

function resolveBossHit(state, settings, letter, hit) {
  const { boss, ball } = state;
  state.scoopRemaining = 0;
  state.impact = { x: hit.x, y: hit.y, remaining: 0.24, label: letter === 'O' ? 'O · Wide' : 'H · Drop' };
  boss.hp--;
  boss.flash = 0.24;
  state.remaining = boss.hp;
  if (boss.hp === 0) return endRound(state, 'left');

  boss.vx *= -1.2;
  ball.x += hit.nx * hit.depth;
  ball.y += hit.ny * hit.depth;
  const speed = settings.speed + (boss.maxHp - boss.hp) * 30;
  if (letter === 'H') {
    ball.vx = 0;
    ball.vy = speed;
    return;
  }
  const { paddle } = state;
  const targetX = centerX(paddle) < WIDTH / 2 ? WIDTH * 0.75 : WIDTH * 0.25;
  const angle = Math.atan2(targetX - centerX(ball), paddle.y - BALL_SIZE - ball.y);
  ball.vx = Math.sin(angle) * speed;
  ball.vy = Math.cos(angle) * speed;
}

function endRound(state, winner) {
  state.winner = winner;
  state.phase = 'ended';
  state.ball.vx = state.ball.vy = 0;
  state.serveRemaining = 0;
  state.serveVelocity = null;
}
