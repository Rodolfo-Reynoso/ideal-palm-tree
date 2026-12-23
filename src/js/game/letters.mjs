// The picker and court share these rules. A return power stays armed until contact.
export const abilities = {
  A: { name: 'Apex', description: 'Fire your next return upward at a 40° angle with 15% extra speed.', onReturn: true },
  B: { name: 'Brake', description: 'Slow the live ball by 30%, down to a minimum of 150 px/s.' },
  C: { name: 'Crosscut', description: 'Reverse your usual return angle on the next hit and add 20% speed.', onReturn: true },
  D: { name: 'Doubles', description: 'Send two hollow decoys with your next return for 4 seconds.', onReturn: true },
  E: { name: 'Elastic', description: 'Grow your paddle by 40% for 4 seconds.', duration: 4, reach: 1.4 },
  F: { name: 'Fleet', description: 'Move 50% faster for 3 seconds.', duration: 3, pace: 1.5 },
  G: { name: 'Gravity', description: 'Curve your next return downward for up to a second.', onReturn: true },
  H: { name: 'Homing', description: 'Jump up to 140 pixels toward the ball’s current height.' },
  I: { name: 'Ice', description: 'Slow your rival’s movement by 25% for 2 seconds.', duration: 2, rivalPace: 0.75 },
  J: { name: 'Jet', description: 'Add 40% speed to your next return.', onReturn: true },
  K: { name: 'Keep Away', description: 'Aim your next return into open space above or below your rival.', onReturn: true },
  L: { name: 'Laser', description: 'Drive your next return straight across the court 25% faster.', onReturn: true },
  M: { name: 'Magnet', description: 'For 3 seconds, let go of movement to drift toward the incoming ball.', duration: 3 },
  N: { name: 'Narrow', description: 'Shrink your rival’s paddle by 25% for 3 seconds.', duration: 3, rivalReach: 0.75 },
  Ñ: { name: 'Tilde', description: 'Make your next return weave in a wave for up to a second.', onReturn: true },
  O: { name: 'Orbit', description: 'Double the ball’s size for 5 seconds.', duration: 5 },
  P: { name: 'Pivot', description: 'Snap to the center and move 35% faster for 1.5 seconds.', duration: 1.5, pace: 1.35 },
  Q: { name: 'Quickstep', description: 'Clear dash recovery and dash without the slowdown for 3 seconds.', duration: 3 },
  R: { name: 'Ricochet', description: 'Bank your next shot off the nearer wall for a 35% speed boost.', onReturn: true },
  S: { name: 'Surge', description: 'Accelerate your next return by up to 55% over its first second.', onReturn: true },
  T: { name: 'Tilt', description: 'Spin your rival’s letter for 3 seconds, changing their return angle.', duration: 3 },
  U: { name: 'Updraft', description: 'Curve your next return upward for up to a second.', onReturn: true },
  V: { name: 'Volley', description: 'Give every return 20% extra speed for 6 seconds.', duration: 6, paceOnReturn: 1.2 },
  W: { name: 'Wall', description: 'Grow 65% taller but move 20% slower for 3 seconds.', duration: 3, reach: 1.65, pace: 0.8 },
  X: { name: 'Xpress', description: 'Hit your next return 60% faster, then move at half speed for a second.', onReturn: true },
  Y: { name: 'Yank', description: 'Drive your next return downward at a 40° angle with 15% extra speed.', onReturn: true },
  Z: { name: 'Zigzag', description: 'Reverse the vertical direction of your next shot at the center line.', onReturn: true },
};

const other = { left: 'right', right: 'left' };
const sides = ['left', 'right'];
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const centerY = body => body.y + body.height / 2;
const speedOf = ball => Math.hypot(ball.vx, ball.vy);

// A speed power cannot slow an already faster rally. Normal impact acceleration is uncapped.
function boost(ball, multiplier) {
  const speed = speedOf(ball);
  if (!speed || speed >= 650) return;
  const scale = Math.min(multiplier, 650 / speed);
  ball.vx *= scale;
  ball.vy *= scale;
}

function steer(ball, angle) {
  // Keep a horizontal component so even a very steep shot reaches the other player.
  const heading = clamp(angle, -1.24, 1.24);
  const speed = speedOf(ball);
  ball.vx = Math.sign(ball.vx) * speed * Math.cos(heading);
  ball.vy = speed * Math.sin(heading);
}

function active(paddle) {
  return paddle.abilityRemaining > 0 ? abilities[paddle.letter] : null;
}

function resetAbility(paddle) {
  paddle.abilityReady = false;
  paddle.abilityArmed = false;
  paddle.abilityRemaining = 0;
}

export function createLetterPowers(state, letters, court, powers) {
  const { ball } = state;
  let flight;
  for (const side of sides) setLetter(side, letters[side]);

  function setLetter(side, letter) {
    const paddle = state[side];
    if (flight?.side === side) flight = null;
    if (active(paddle)) clearEffect(side);
    paddle.letter = typeof letter === 'string' && Object.hasOwn(abilities, letter) ? letter : null;
    resetAbility(paddle);
  }

  function clearEffect(side) {
    const { letter } = state[side];
    const rival = state[other[side]];
    if (letter === 'T') {
      rival.spinRemaining = 0;
      rival.spinAngle = 0;
    }
    // Concurrent copies of a shared effect last until both players' timers expire.
    if (rival.letter === letter && active(rival)) return;
    if (letter === 'O') powers.setGiant(0);
    if (letter === 'D') powers.spawnDecoys(0);
  }

  function reset() {
    flight = null;
    for (const side of sides) {
      if (active(state[side])) clearEffect(side);
      resetAbility(state[side]);
    }
  }

  function launch() {
    for (const side of sides) {
      const paddle = state[side];
      paddle.abilityReady = !!paddle.letter;
    }
  }

  function activate(side) {
    const paddle = state[side];
    if (!paddle.abilityReady || state.phase !== 'playing' || state.serveRemaining) return;
    const { letter } = paddle;
    const ability = abilities[letter];
    paddle.abilityReady = false;
    paddle.abilityArmed = !!ability.onReturn;
    paddle.abilityRemaining = ability.duration ?? 0;
    powers.announce(letter + ' · ' + ability.name);
    switch (letter) {
      case 'B': {
        const speed = speedOf(ball);
        if (speed <= 150) break;
        const scale = Math.max(0.7, 150 / speed);
        ball.vx *= scale;
        ball.vy *= scale;
        break;
      }
      case 'H':
        paddle.y += clamp(centerY(ball) - centerY(paddle), -140, 140);
        paddle.y = clamp(paddle.y, 0, court.height - paddle.height);
        break;
      case 'O': powers.setGiant(ability.duration); break;
      case 'P': paddle.y = (court.height - paddle.height) / 2; break;
      case 'Q': paddle.recoveryRemaining = 0; break;
      case 'T': state[other[side]].spinRemaining = ability.duration; break;
    }
  }

  function reach(side) {
    const own = active(state[side]);
    const rival = active(state[other[side]]);
    return (own?.reach ?? 1) * (rival?.rivalReach ?? 1);
  }

  function velocity(side, inputSpeed) {
    const paddle = state[side];
    const own = active(paddle);
    const rival = active(state[other[side]]);
    const incoming = side === 'left' ? ball.vx < 0 : ball.vx > 0;
    if (own && paddle.letter === 'M' && !inputSpeed && incoming) {
      inputSpeed = clamp((centerY(ball) - centerY(paddle)) * 12, -160, 160);
    }
    return inputSpeed * (own?.pace ?? 1) * (rival?.rivalPace ?? 1);
  }

  function onReturn(side) {
    flight = null;
    const paddle = state[side];
    const rival = state[other[side]];
    const angle = Math.atan2(ball.vy, Math.abs(ball.vx));
    const { letter } = paddle;
    const current = active(paddle);
    if (current?.paceOnReturn) boost(ball, current.paceOnReturn);
    if (!paddle.abilityArmed) return;
    paddle.abilityArmed = false;
    switch (letter) {
      case 'A':
      case 'Y':
        steer(ball, (letter === 'A' ? -1 : 1) * 40 * Math.PI / 180);
        boost(ball, 1.15);
        break;
      case 'C':
        steer(ball, -angle);
        boost(ball, 1.2);
        break;
      case 'D':
        paddle.abilityRemaining = 4;
        powers.spawnDecoys(4);
        break;
      case 'J': boost(ball, 1.4); break;
      case 'K': {
        const openSide = centerY(rival) < court.height / 2 ? 1 : -1;
        const target = centerY(rival) + openSide * 160;
        const run = Math.abs(rival.x - paddle.x) - paddle.width - ball.width;
        steer(ball, Math.atan2(target - centerY(ball), run));
        break;
      }
      case 'L':
        steer(ball, 0);
        boost(ball, 1.25);
        break;
      case 'X':
        boost(ball, 1.6);
        paddle.recoveryRemaining = 1;
        break;
      case 'G':
      case 'Ñ':
      case 'R':
      case 'S':
      case 'U':
      case 'Z':
        if (letter === 'R') steer(ball, centerY(ball) < court.height / 2 ? -0.95 : 0.95);
        if (letter === 'Z' && Math.abs(angle) < 0.24) steer(ball, angle < 0 ? -0.24 : 0.24);
        flight = { side, letter, angle, elapsed: 0 };
        break;
    }
  }

  function step(dt) {
    for (const side of sides) {
      const paddle = state[side];
      if (!paddle.abilityRemaining) continue;
      paddle.abilityRemaining = Math.max(0, paddle.abilityRemaining - dt);
      if (paddle.abilityRemaining < 1e-9) paddle.abilityRemaining = 0;
    }
    if (flight) advanceShot(dt);
  }

  function advanceShot(dt) {
    const { letter, side, angle } = flight;
    if (letter === 'R') return;
    if (letter === 'Z') {
      const center = ball.x + ball.width / 2;
      const crossed = side === 'left' ? center >= court.width / 2 : center <= court.width / 2;
      if (crossed) {
        ball.vy *= -1;
        flight = null;
      }
      return;
    }
    const previous = flight.elapsed;
    const time = Math.min(1, previous + dt);
    flight.elapsed = time;
    if (letter === 'S') {
      // Scale the current speed so Brake still works partway through the ramp.
      boost(ball, (1 + 0.55 * time) / (1 + 0.55 * previous));
    } else if (letter === 'Ñ') {
      steer(ball, angle + 0.68 * Math.sin(time * 2 * Math.PI));
    } else {
      steer(ball, angle + (letter === 'G' ? 1 : -1) * time * 0.85);
    }
    if (time === 1) flight = null;
  }

  function onBounce(surface) {
    if (surface === 'wall' && flight?.letter === 'Z') return;
    if (surface === 'wall' && flight?.letter === 'R') boost(ball, 1.35);
    flight = null;
  }

  return { activate, launch, reset, setLetter, step, onReturn, onBounce, reach, velocity };
}
