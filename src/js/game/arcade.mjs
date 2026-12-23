import { WIDTH, HEIGHT } from './match.mjs';

const CEILING = 106;
const PADDLE_SPEED = 455;
const BALL_SIZE = 24;
const SETTINGS = {
  easy:   { lives: 4, width: 178, speed: 295, bossSpeed: 70, assist: 0.44 },
  normal: { lives: 3, width: 148, speed: 345, bossSpeed: 95, assist: 0.33 },
  hard:   { lives: 2, width: 120, speed: 410, bossSpeed: 125, assist: 0.20 },
};

export function createArcade({ kind, difficulty = 'normal', random = Math.random }) {
  if (kind !== 'job' && kind !== 'boss') throw new RangeError('Unknown arcade chapter');
  const settings = SETTINGS[difficulty] ?? SETTINGS.normal;
  const state = createCourt(kind, settings);

  function action(name) {
    if (name === 'restart') {
      Object.assign(state, createCourt(kind, settings), { phase: 'ready' });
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

function createCourt(kind, settings) {
  const paddle = { x: (WIDTH - settings.width) / 2, y: 594, width: settings.width, height: 24 };
  const boss = kind === 'boss' ? {
    x: 215, y: CEILING + 8, width: 220, height: 86,
    hp: 3, maxHp: 3, flash: 0, vx: settings.bossSpeed,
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
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  bounceOffWalls(ball);
  if (ball.vy > 0 && ball.y + BALL_SIZE / 2 <= paddle.y && touches(ball, paddle)) {
    returnShot(state, settings);
  }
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

function bounceOffWalls(ball) {
  if (ball.x < 0 || ball.x + BALL_SIZE > WIDTH) {
    ball.x = Math.max(0, Math.min(ball.x, WIDTH - BALL_SIZE));
    ball.vx *= -1;
  }
  if (ball.y < CEILING) {
    ball.y = CEILING;
    ball.vy = Math.abs(ball.vy);
  }
}

function returnShot(state, settings) {
  const { ball, paddle } = state;
  ball.y = paddle.y - BALL_SIZE;
  state.leftReturns++;
  const offset = (centerX(ball) - centerX(paddle)) / (paddle.width / 2);
  const speed = Math.hypot(ball.vx, ball.vy);
  // A centered catch aims for a live target, so the final package needn't take dozens of rallies.
  const angle = Math.abs(offset) <= settings.assist
    ? aimAtTarget(state, speed)
    : Math.max(-1, Math.min(1, offset)) * Math.PI / 3;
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
  const { boss, ball, paddle } = state;
  if (ball.vy >= 0 || !touches(ball, boss)) return;
  boss.hp--;
  boss.flash = 0.24;
  state.remaining = boss.hp;
  if (boss.hp === 0) return endRound(state, 'left');

  // Each charge lost sends a faster shot toward the player's unguarded side.
  boss.vx *= -1.2;
  ball.y = boss.y + boss.height;
  const targetX = centerX(paddle) < WIDTH / 2 ? WIDTH * 0.75 : WIDTH * 0.25;
  const angle = Math.atan2(targetX - centerX(ball), paddle.y - BALL_SIZE - ball.y);
  const speed = settings.speed + (boss.maxHp - boss.hp) * 30;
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
