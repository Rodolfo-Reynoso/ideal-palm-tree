import { createMatch } from '../src/js/game/match.mjs';

const otherSide = { left: 'right', right: 'left' };
const rematchDelay = 3;

export function createCourts({ random = Math.random } = {}) {
  const courts = new Set();

  function join() {
    let court = Array.from(courts).find(({ left, right }) => !left || !right);
    if (!court) {
      court = { left: null, right: null, replayIn: 0, announcement: 0 };
      courts.add(court);
      startRound(court);
    }

    const side = court.left ? 'right' : 'left';
    const player = { side, court, waiting: false, intent: 0 };
    court[side] = player;

    // Leave the current rally intact. A serve countdown is already a safe handoff.
    if (court.left && court.right) {
      if (court.match.state.serveRemaining > 0) startRound(court, 'challenger');
      else player.waiting = true;
    }
    return player;
  }

  function leave(player) {
    const { court, side } = player;
    if (court[side] !== player) return;
    court[side] = null;
    court.announcement = 0;
    const remaining = court[otherSide[side]];
    if (!remaining) courts.delete(court);
    else if (remaining.waiting) startRound(court);
  }

  function startRound(court, occasion) {
    court.match = createMatch({ random, power: 'grow' });
    court.match.action('start');
    court.match.action('start');
    if (court.left) court.left.waiting = false;
    if (court.right) court.right.waiting = false;
    court.announcement = occasion === 'challenger' ? 2.5 : 0;
    court.replayIn = 0;
  }

  function advance(seconds) {
    for (const court of courts) {
      const { match, left, right } = court;
      const challenger = left?.waiting || right?.waiting;
      if (court.replayIn > 0) {
        court.replayIn -= seconds;
        if (court.replayIn <= 0) startRound(court, challenger ? 'challenger' : 'rematch');
        continue;
      }

      court.announcement = Math.max(0, court.announcement - seconds);
      match.step(seconds, { left: controller(left), right: controller(right) });
      const { phase, serveRemaining } = match.state;
      if (challenger && (serveRemaining > 0 || phase === 'ended')) startRound(court, 'challenger');
      else if (phase === 'ended') court.replayIn = rematchDelay;
    }
  }

  return { join, leave, advance };
}

function controller(player) {
  if (!player || player.waiting) return null;
  return () => player.intent;
}

export function applyControls(player, intent, dash) {
  player.intent = intent;
  if (!dash || player.waiting) return;
  player.court.match.action(dash < 0 ? 'dash-up' : 'dash-down', player.side);
}

export function snapshot(player) {
  const { court, side, waiting } = player;
  const rival = court[otherSide[side]];
  const opponent = rival && !rival.waiting ? 'human' : 'bot';
  return {
    match: court.match.state, side, waiting, opponent,
    status: describeMatch(player, rival)
  };
}

function describeMatch({ court, side, waiting }, rival) {
  if (waiting) return 'Join on next point';
  if (court.replayIn > 0) {
    const result = court.match.state.winner === side ? 'You win' : 'You lose';
    return `${result} · rematch soon`;
  }
  if (!rival) return 'Bot · waiting for a rival';
  if (rival.waiting) return 'Rival joins next point';
  return court.announcement > 0 ? 'New challenger!' : 'Live match';
}
