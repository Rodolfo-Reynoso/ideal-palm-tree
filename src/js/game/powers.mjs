const DASH_TIME = 0.12;
const DASH_DISTANCE = 96;
const SWING_WINDOW = 0.55;
const BALL_SIZE = 24;
export const sharedSpinSeconds = 4;

function countdown(remaining, seconds) {
  const next = remaining - seconds;
  return next < 1e-9 ? 0 : next;
}

function resizeBall(ball, diameter) {
  // A fading effect must not move the ball's center or change its heading.
  ball.x += (ball.width - diameter) / 2;
  ball.y += (ball.height - diameter) / 2;
  ball.width = ball.height = diameter;
}

function moveDecoy(ball, dt, court) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.x < 0 || ball.x + ball.width > court.width) {
    ball.x = Math.max(0, Math.min(ball.x, court.width - ball.width));
    ball.vx *= -1;
  }
  if (ball.y < 0 || ball.y + ball.height > court.height) {
    ball.y = Math.max(0, Math.min(ball.y, court.height - ball.height));
    ball.vy *= -1;
  }
}

export function createRallyPowers(state, court) {
  const enabled = effect => state.power === effect || state.power === 'mix';

  function prepareServe() {
    resetSpin();
    state.dingerSide = null;
    state.decoys = [];
    state.decoyRemaining = 0;
    state.giantRemaining = enabled('giant') ? 30 : 0;
    resizeBall(state.ball, state.giantRemaining ? BALL_SIZE * 2 : BALL_SIZE);
    for (const paddle of [state.left, state.right]) {
      Object.assign(paddle, {
        dashDirection: 0, dashRemaining: 0, recoveryRemaining: 0,
        dingerReady: enabled('dinger'), swingRemaining: 0, swingCooldown: 0,
      });
    }
  }

  function setGiant(seconds) {
    state.giantRemaining = seconds;
    resizeBall(state.ball, seconds ? BALL_SIZE * 2 : BALL_SIZE);
    state.ball.y = Math.max(0, Math.min(state.ball.y, court.height - state.ball.height));
  }

  function launch() {
    if (enabled('decoy')) spawnDecoys(12);
    // Only the dedicated Spin cycle rule starts a rotation on its own.
    if (state.power === 'spin') spinBoth(12);
    if (state.power === 'mix') state.spinReady = true;
  }

  function spinBoth(seconds) {
    state.left.spinRemaining = seconds;
    state.right.spinRemaining = seconds;
  }

  function resetSpin() {
    if (state.power === 'mix') state.spinReady = false;
    for (const paddle of [state.left, state.right]) {
      paddle.spinRemaining = 0;
      paddle.spinAngle = 0;
    }
  }

  function spawnDecoys(seconds) {
    state.decoyRemaining = seconds;
    if (!seconds) {
      state.decoys = [];
      return;
    }
    const { ball } = state;
    const heading = Math.atan2(ball.vy, ball.vx);
    const speed = Math.hypot(ball.vx, ball.vy);
    // Only the solid ball ever enters collision detection or changes the score.
    state.decoys = [-0.44, 0.44].map(offset => ({
      ...ball, vx: speed * Math.cos(heading + offset), vy: speed * Math.sin(heading + offset),
    }));
  }

  function activate(name, side) {
    if (state.phase !== 'playing' || state.serveRemaining || state.practice) return;
    if (name === 'ability' && state.spinReady) {
      state.spinReady = false;
      spinBoth(sharedSpinSeconds);
      return;
    }
    const paddle = state[side];
    if (name === 'swing' && paddle.dingerReady && !state.dingerSide) {
      paddle.dingerReady = false;
      paddle.swingRemaining = SWING_WINDOW;
    }
    if (name !== 'dash-up' && name !== 'dash-down') return;
    if (paddle.dashRemaining || paddle.recoveryRemaining) return;
    paddle.dashDirection = name === 'dash-up' ? -1 : 1;
    paddle.dashRemaining = DASH_TIME;
  }

  function travel(paddle, velocity, dt) {
    // Partition a step spanning the transition so the burst and recovery have
    // the same distance and duration at all render rates.
    const burst = Math.min(dt, paddle.dashRemaining);
    if (burst) {
      paddle.dashRemaining = countdown(paddle.dashRemaining, burst);
      const quickstep = paddle.letter === 'Q' && paddle.abilityRemaining > 0;
      if (!paddle.dashRemaining && !quickstep) paddle.recoveryRemaining = 1;
    }
    const movement = dt - burst;
    const recovery = Math.min(movement, paddle.recoveryRemaining);
    paddle.recoveryRemaining = countdown(paddle.recoveryRemaining, recovery);
    const distance = paddle.dashDirection * DASH_DISTANCE * (burst / DASH_TIME);
    return distance + velocity * (movement - recovery / 2);
  }

  function step(dt) {
    state.noticeRemaining = countdown(state.noticeRemaining, dt);
    if (!state.noticeRemaining) state.notice = '';
    if (state.serveRemaining) return;

    if (state.giantRemaining) {
      state.giantRemaining = countdown(state.giantRemaining, dt);
      if (!state.giantRemaining) resizeBall(state.ball, BALL_SIZE);
    }
    if (state.decoyRemaining) {
      state.decoyRemaining = countdown(state.decoyRemaining, dt);
      if (!state.decoyRemaining) state.decoys = [];
      for (const decoy of state.decoys) moveDecoy(decoy, dt, court);
    }
    for (const paddle of [state.left, state.right]) {
      if (paddle.spinRemaining) {
        paddle.spinRemaining = countdown(paddle.spinRemaining, dt);
        const direction = paddle === state.left ? 1 : -1;
        paddle.spinAngle = paddle.spinRemaining ? direction * paddle.spinRemaining * Math.PI : 0;
      }
      if (paddle.swingRemaining) {
        paddle.swingRemaining = countdown(paddle.swingRemaining, dt);
        if (!paddle.swingRemaining) paddle.swingCooldown = 1;
      } else if (paddle.swingCooldown) {
        paddle.swingCooldown = countdown(paddle.swingCooldown, dt);
        if (!paddle.swingCooldown) paddle.dingerReady = true;
      }
    }
  }

  function announce(message) {
    state.notice = message;
    state.noticeRemaining = 1.2;
  }

  function returnShot(side, angle, speed) {
    const paddle = state[side];
    if (paddle.swingRemaining) {
      paddle.swingRemaining = 0;
      state.dingerSide = side;
      announce('Dinger!');
      return { angle, speed: Math.max(700, speed * 1.6) };
    }
    const spin = Math.sin(paddle.spinAngle) * 0.18;
    return { angle: angle + spin, speed };
  }

  return { prepareServe, launch, resetSpin, spawnDecoys, setGiant, activate, travel, step, announce, returnShot };
}
