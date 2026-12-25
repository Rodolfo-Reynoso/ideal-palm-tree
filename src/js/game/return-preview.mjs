import { createMatch, HEIGHT, WIDTH } from './match.mjs';
import { placeLetter } from './letter-shapes.mjs';
import { paintLetter, coral, mint } from './letter-art.mjs';

const still = { left: () => 0, right: () => 0 };

// Sample real serves into the upper, middle and lower strokes. The guide
// stays accurate as the shapes and their angles change during playtesting.
export function drawReturnPreview(canvas, glyph, side, typeface = 'sans') {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  // Move the viewport rather than flipping the letter or reusing a left-side path.
  const left = side === 'left';
  c.translate(left ? 0 : canvas.width - WIDTH, (canvas.height - HEIGHT) / 2);
  const game = createMatch({ paddleLetters: { [side]: glyph }, typeface, power: 'none', random: () => 0.5 });
  paintLetter(c, placeLetter(game.state[side]), left ? coral : mint);
  for (const height of [0.14, 0.5, 0.86]) traceReturn(c, game, side, height);
  c.restore();
}

function traceReturn(c, game, side, height) {
  game.action('restart');
  game.action('start');
  const paddle = game.state[side];
  const ball = game.state.ball;
  const left = side === 'left';
  game.state.serveRemaining = 0;
  ball.x = left ? paddle.x + paddle.width + 5 : paddle.x - ball.width - 5;
  ball.y = paddle.y + paddle.height * height - ball.height / 2;
  ball.vx = left ? -250 : 250;
  const radius = ball.width / 2;
  c.beginPath();
  for (let i = 0; i < 120; i++) {
    game.step(1 / 120, still);
    if (game.state.lastPaddle !== side) continue;
    c.lineTo(ball.x + radius, ball.y + radius);
    const distanceFromEdge = left ? ball.x + radius : WIDTH - ball.x - radius;
    if (distanceFromEdge >= c.canvas.width - 20 ||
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
