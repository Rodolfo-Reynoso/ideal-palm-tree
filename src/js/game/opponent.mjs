const challenges = {
  easy: { speed: 140, reaction: 0.25 },
  normal: { speed: 185, reaction: 0.16 },
  hard: { speed: 245, reaction: 0.09 },
};

function centerY(body) {
  return body.y + body.height / 2;
}

export function botIntent(state, side = 'right', target = centerY(state.ball)) {
  const delta = target - centerY(state[side]);
  return Math.abs(delta) < 6 ? 0 : Math.sign(delta);
}

export function createOpponent(difficulty) {
  const { speed, reaction } = challenges[difficulty] ?? challenges.normal;
  let target, untilLook = 0;

  function reset() {
    target = undefined;
    untilLook = 0;
  }

  function intent(state, side, dt) {
    if (untilLook <= 0) {
      // Sample only at reaction intervals. Sudden angle changes can fool the
      // opponent without a random mistake roll on every animation frame.
      target = centerY(state.ball);
      // An exactly horizontal serve can otherwise rally forever against an idle player.
      if (state.ball.vx && Math.abs(state.ball.vy) < 1) {
        target += side === 'left' ? 16 : -16;
      }
      untilLook += reaction;
    }
    untilLook -= dt;
    return botIntent(state, side, target);
  }

  return { speed, reset, intent };
}
