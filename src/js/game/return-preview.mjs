import { createMatch, HEIGHT } from './match.mjs';
import { placeLetter } from './letter-shapes.mjs';
import { paintLetter, coral } from './letter-art.mjs';

// Sample real serves into the upper, middle and lower strokes. The guide
// stays accurate as the shapes and their angles change during playtesting.
export function drawReturnPreview(canvas, glyph) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  c.translate(0, (canvas.height - HEIGHT) / 2);
  const game = createMatch({ paddleLetters: { left: glyph }, power: 'none', random: () => 0.5 });
  paintLetter(c, placeLetter(game.state.left), coral);
  for (const height of [0.14, 0.5, 0.86]) traceReturn(c, game, height);
  c.restore();
}

function traceReturn(c, game, height) {
  game.action('restart');
  game.action('start');
  const { left, ball } = game.state;
  game.state.serveRemaining = 0;
  ball.x = left.x + left.width + 5;
  ball.y = left.y + left.height * height - ball.height / 2;
  ball.vx = -250;
  const radius = ball.width / 2;
  c.beginPath();
  for (let i = 0; i < 120; i++) {
    game.step(1 / 120);
    if (game.state.lastPaddle !== 'left') continue;
    c.lineTo(ball.x + radius, ball.y + radius);
    if (ball.x + radius >= c.canvas.width - 20 ||
        Math.abs(ball.y + radius - HEIGHT / 2) >= c.canvas.height / 2 - 12) break;
  }
  c.setLineDash([5, 7]);
  c.lineWidth = 4;
  c.strokeStyle = '#ffce4d';
  c.stroke();
  c.fillStyle = '#fff7e1';
  c.beginPath();
  c.arc(ball.x + radius, ball.y + radius, 7, 0, Math.PI * 2);
  c.fill();
}
