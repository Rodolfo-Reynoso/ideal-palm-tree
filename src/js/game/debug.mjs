// Read the actual velocity, not a configured or intended speed. No rule changes.
export function ballSpeedText(state) {
  const speed = Math.hypot(state.ball.vx, state.ball.vy).toFixed(1);
  let text = `Ball speed: ${speed} px/s`;
  if (state.phase === 'paused') text += ' · paused (stored velocity)';
  else if (state.phase === 'ended') text += ' · match ended';
  if (state.serveRemaining > 0 && state.serveVelocity) {
    const next = Math.hypot(state.serveVelocity.vx, state.serveVelocity.vy).toFixed(1);
    text += ` · next serve: ${next} px/s`;
  }
  return text;
}
