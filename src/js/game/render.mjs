import { WIDTH, HEIGHT } from './match.mjs';

export function render(c, state, level, { showOpponent = true, showBall = true, showObstacle = true, showScores = true } = {}) {
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const background = c.createLinearGradient(0, 0, WIDTH, HEIGHT);
  background.addColorStop(0, '#090e25'); background.addColorStop(1, '#172d58');
  c.fillStyle = background; c.fillRect(0, 0, WIDTH, HEIGHT);
  c.strokeStyle = '#ffffff18'; c.setLineDash([5, 12]);
  c.beginPath(); c.moveTo(WIDTH / 2, 110); c.lineTo(WIDTH / 2, HEIGHT - 20); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#f3f3f0'; c.font = '18px sans-serif';
  if (showScores) {
    c.fillText(level.playerInitial, 150, 35); c.fillText(level.opponentInitial, 500, 35);
    c.font = '36px sans-serif'; c.fillText(state.scores.left, 150, 75); c.fillText(state.scores.right, 500, 75);
  }
  for (const [p, initial, color] of [[state.left, level.playerInitial, '#f5f4ed'], [state.right, level.opponentInitial, '#87dfb6']]) {
    if (p === state.right && !showOpponent) continue;
    // Visible backing equals collision geometry; glyph metrics never change physics.
    c.fillStyle = p.boostRemaining > 0 ? '#e8bd4240' : '#ffffff18'; c.fillRect(p.x, p.y, p.width, p.height);
    c.strokeStyle = color; c.strokeRect(p.x, p.y, p.width, p.height);
    c.fillStyle = color; c.font = `${p.height * 0.95}px sans-serif`;
    c.fillText(initial, p.x + p.width / 2, p.y + p.height / 2, p.width - 6);
  }
  if (showObstacle && state.obstacle.active) {
    const o = state.obstacle;
    c.fillStyle = '#ebc45a'; c.fillRect(o.x, o.y, o.width, o.height);
    c.fillStyle = '#111a2c'; c.font = '16px sans-serif';
    c.fillText(`${o.hits} hits`, o.x + o.width / 2, o.y + o.height / 2);
  }
  const b = state.ball;
  if (showBall) {
    c.fillStyle = '#f3f3f0';
    c.beginPath(); c.arc(b.x + b.width / 2, b.y + b.height / 2, b.width / 2, 0, Math.PI * 2); c.fill();
  }
  if (showBall && ['playing', 'paused'].includes(state.phase) && state.serveRemaining > 0 && state.serveVelocity) {
    c.save();
    c.translate(b.x + b.width / 2, b.y + b.height / 2 - 50);
    c.rotate(Math.atan2(state.serveVelocity.vy, state.serveVelocity.vx));
    c.strokeStyle = '#ebc45a'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0);
    c.moveTo(14, -8); c.lineTo(22, 0); c.lineTo(14, 8); c.stroke();
    c.restore();
  }
  if (state.phase === 'playing' && state.serveRemaining > 0) {
    c.font = '18px sans-serif'; c.fillText(`Serve in ${Math.ceil(state.serveRemaining)}`, WIDTH / 2, HEIGHT / 2 + 48);
  }
  c.restore();
}
