import { WIDTH, HEIGHT } from './match.mjs';
import { placeLetter, placeArcadeJ, placeBossLetters } from './letter-shapes.mjs';
import { paintLetter, paintImpact, coral, mint, gold } from './letter-art.mjs';

const court = { width: WIDTH, height: HEIGHT };

const paper = '#fff7e1';
const orange = '#ff654a';
const yellow = '#ffce4d';
const sky = '#64dccd';
const dark = '#142137';

function label(c, text, x, y, size, color = paper, max = WIDTH) {
  c.fillStyle = color;
  c.font = '900 ' + size + 'px "Barlow Condensed", sans-serif';
  c.fillText(text, x, y, max);
}

function box(c, body, color, radius = 6) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(body.x, body.y, body.width, body.height, radius);
  c.fill();
}

function paintCourt(c, level) {
  c.fillStyle = ({ job: '#153c43', joy: '#362647', oh: '#2a2547', jon: '#193249', john: '#272442' })[level.id] || dark;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.fillStyle = '#ffffff12';
  for (let x = 13; x < WIDTH; x += 26)
    for (let y = 13; y < HEIGHT; y += 26) c.fillRect(x, y, 2, 2);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeStyle = '#fff7e137';
  c.lineWidth = 2;
  c.setLineDash([8, 10]);
  c.beginPath();
  c.moveTo(level.kind ? 0 : WIDTH / 2, level.kind ? 104 : 0);
  c.lineTo(level.kind ? WIDTH : WIDTH / 2, level.kind ? 104 : HEIGHT);
  c.stroke();
  c.setLineDash([]);
}

function drawPaddle(c, paddle, letter, ink) {
  if (paddle.glyph) return drawLetterPaddle(c, paddle, ink === orange ? coral : mint);
  drawClassicPaddle(c, paddle, letter, ink);
}

function drawLetterPaddle(c, paddle, colors) {
  const glowing = paddle.swingRemaining || paddle.dashRemaining;
  const powered = glowing || paddle.boostRemaining || paddle.abilityArmed || paddle.abilityRemaining;
  const shape = placeLetter(paddle, court);
  paintLetter(c, shape, powered ? gold : colors, glowing);
  if (paddle.recoveryRemaining) {
    const span = 42 * paddle.recoveryRemaining;
    const y = shape.y + shape.bottom + shape.radius + 7;
    c.fillStyle = paper;
    c.fillRect(shape.x - span / 2, y > HEIGHT - 5 ? shape.y + shape.top - 20 : y, span, 4);
  }
}

function drawClassicPaddle(c, paddle, letter, ink) {
  const midX = paddle.x + paddle.width / 2;
  const midY = paddle.y + paddle.height / 2;
  const powered = paddle.swingRemaining || paddle.dashRemaining || paddle.boostRemaining || paddle.abilityArmed || paddle.abilityRemaining;
  const color = powered ? yellow : ink;
  if (paddle.swingRemaining || paddle.dashRemaining) {
    c.shadowColor = color;
    c.shadowBlur = 20;
  }
  box(c, paddle, color, 10);
  c.shadowBlur = 0;
  c.save();
  if (paddle.spinRemaining) {
    c.translate(midX, midY);
    c.rotate(paddle.spinAngle);
    label(c, letter, 0, 0, 48, dark, 36);
  } else {
    label(c, letter, midX, midY, 54, dark, 36);
  }
  c.restore();
  if (paddle.recoveryRemaining) {
    c.fillStyle = dark;
    c.fillRect(paddle.x + 5, paddle.y + 6, 34 * paddle.recoveryRemaining, 5);
  }
}

function drawPlayerLabel(c, player, seat, mine, paddle) {
  const color = seat === 'left' ? '#ff9784' : sky;
  const x = seat === 'left' ? 112 : WIDTH - 112;
  label(c, player.name, x, 39, 28, paper, 180);
  const badge = mine ? 'YOU' : player.bot ? 'BOT' : 'RIVAL';
  label(c, badge + '  /  ' + player.letter, x, 71, 21, color, 180);
  if (paddle.abilityReady || paddle.abilityArmed || paddle.abilityRemaining) {
    c.fillStyle = paddle.abilityReady ? color : yellow;
    c.fillRect(x - 26, 89, 52, 4);
  }
}

function drawRally(c, state, level, { showOpponent, showScores, showObstacle, players, side }) {
  if (players) {
    for (const seat of ['left', 'right']) {
      drawPlayerLabel(c, players[seat], seat, side === seat && !players[seat].bot, state[seat]);
    }
  }
  if (showScores) {
    label(c, state.scores.left, 253, 60, 72, '#ff9784');
    label(c, state.scores.right, 397, 60, 72, sky);
  }
  if (showObstacle && state.obstacle.active) {
    const block = state.obstacle;
    box(c, block, yellow, 5);
    for (let i = 0; i < block.hits; i++) {
      c.fillStyle = dark;
      c.fillRect(block.x + 14 + 23 * i, block.y + 8, 16, 12);
    }
  }
  drawPaddle(c, state.left, players?.left.letter || level.playerInitial || 'J', orange);
  if (showOpponent) drawPaddle(c, state.right, players?.right.letter || level.opponentInitial, sky);
}

function drawPackages(c, bricks, remaining) {
  for (const brick of bricks) {
    if (!brick.active) continue;
    box(c, brick, brick.row ? '#e69048' : '#eeb96a', 4);
    c.fillStyle = '#ffdd9a';
    c.fillRect(brick.x + 56, brick.y, 24, 46);
    c.fillStyle = '#fff6d9';
    c.fillRect(brick.x + 88, brick.y + 11, 36, 24);
    c.fillStyle = dark;
    if (remaining === 1) {
      label(c, 'TO J', brick.x + brick.width / 2, brick.y + brick.height / 2, 28, dark);
      continue;
    }
    for (const mark of [0, 3, 5, 9, 13, 15, 19, 22]) c.fillRect(brick.x + 93 + mark, brick.y + 16, 1.8, 14);
    label(c, '↑↑', brick.x + 25, brick.y + 23, 23, dark);
  }
}

function drawBoss(c, boss) {
  const charged = { face: '#d0a3ff', edge: '#9362d0' };
  const flash = { face: paper, edge: '#edc8ff' };
  const colors = boss.hp === 0 ? mint : boss.flash > 0 ? flash : charged;
  for (const { shape } of placeBossLetters(boss)) paintLetter(c, shape, colors, boss.flash > 0);
  if (boss.hp) {
    const x = boss.x + boss.width / 2 + 71;
    c.fillStyle = yellow;
    for (let i = 0; i < boss.hp; i++) c.fillRect(x + i * 12, boss.y + 7, 10, 9);
  }
}

function drawArcade(c, state) {
  const title = state.boss ? 'CHARGES' : 'PARCELS';
  label(c, title + '   ' + state.remaining + ' / ' + state.total, 147, 51, 33, yellow);
  label(c, 'LIVES   ' + state.lives + ' / ' + state.maxLives, 516, 51, 33, paper);
  if (state.boss) drawBoss(c, state.boss);
  else drawPackages(c, state.bricks, state.remaining);
  paintLetter(c, placeArcadeJ(state.paddle), coral);
}

function drawMotion(c, ball, smash) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 270) return;
  const dx = ball.vx / speed, dy = ball.vy / speed;
  const radius = ball.width / 2;
  const length = Math.min(70, (speed - 260) * 0.12);
  c.save();
  c.strokeStyle = smash ? yellow : '#fff7e188';
  c.lineCap = 'round';
  for (const offset of [0, -0.5, 0.5]) {
    const x = ball.x + radius - dy * radius * offset;
    const y = ball.y + radius + dx * radius * offset;
    const start = radius + 4;
    const end = start + length * (1 - Math.abs(offset));
    c.lineWidth = offset === 0 ? 4 : 2;
    c.beginPath();
    c.moveTo(x - dx * start, y - dy * start);
    c.lineTo(x - dx * end, y - dy * end);
    c.stroke();
  }
  c.restore();
}

function drawBall(c, ball, fake, smash) {
  const radius = ball.width / 2;
  c.beginPath();
  c.arc(ball.x + radius, ball.y + radius, radius, 0, Math.PI * 2);
  if (fake) {
    c.strokeStyle = '#b0dbf1';
    c.lineWidth = 3;
    c.stroke();
    return;
  }
  c.fillStyle = smash ? yellow : paper;
  c.shadowColor = smash ? orange : '#fff7e166';
  c.shadowBlur = smash ? 24 : 9;
  c.fill();
  c.shadowBlur = 0;
}

function drawServe(c, state) {
  if (!state.serveRemaining || !state.serveVelocity) return;
  const { ball, serveVelocity, boss } = state;
  const centerX = ball.x + ball.width / 2;
  const centerY = ball.y + ball.height / 2;
  c.save();
  c.translate(centerX, centerY + (boss ? 50 : -50));
  c.rotate(Math.atan2(serveVelocity.vy, serveVelocity.vx));
  c.strokeStyle = yellow;
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-20, 0);
  c.lineTo(20, 0);
  c.moveTo(9, -11);
  c.lineTo(20, 0);
  c.lineTo(9, 11);
  c.stroke();
  c.restore();
  label(c, 'SERVE  ' + Math.ceil(state.serveRemaining), 325, state.kind ? 384 : 395, 24, yellow);
}

export function render(c, state, level, options = {}) {
  const { showBall = true, showScores = true, showObstacle = true, showOpponent = true } = options;
  c.save();
  paintCourt(c, level);
  if (state.kind) drawArcade(c, state);
  else drawRally(c, state, level, { showOpponent, showScores, showObstacle, players: options.players, side: options.side });
  if (showBall) {
    for (const fake of state.decoys || []) drawBall(c, fake, true);
    if (state.impact) paintImpact(c, state, options.motion);
    if (options.motion) drawMotion(c, state.ball, state.dingerSide);
    drawBall(c, state.ball, false, state.dingerSide);
    if (level.id === 'jon') {
      const { x, y, width } = state.ball;
      c.fillStyle = '#c0843f';
      c.fillRect(x + width / 4, y + width * 0.36, width / 2, width * 0.23);
    }
    drawServe(c, state);
  }
  c.restore();
}
