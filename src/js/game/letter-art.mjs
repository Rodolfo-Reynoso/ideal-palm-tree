// The silhouette is exactly the union of the same round-ended strokes
// the ball touches. The inset highlight stays inside that silhouette.
function traceLetter(c, shape) {
  c.beginPath();
  for (const path of shape.strokes) {
    c.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) c.lineTo(path[i].x, path[i].y);
  }
}

export function paintLetter(c, shape, colors, glowing = false) {
  c.save();
  c.translate(shape.x, shape.y);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (glowing) {
    c.shadowColor = colors.face;
    c.shadowBlur = 17;
  }
  traceLetter(c, shape);
  c.lineWidth = shape.radius * 2;
  c.strokeStyle = colors.edge;
  c.stroke();
  c.shadowBlur = 0;
  c.translate(0, -shape.radius * 0.16);
  traceLetter(c, shape);
  c.lineWidth = shape.radius * 1.68;
  c.strokeStyle = colors.face;
  c.stroke();
  c.restore();
}

export const coral = { face: '#ff654a', edge: '#bf392c' };
export const mint = { face: '#64dccd', edge: '#269c98' };
export const gold = { face: '#ffce4d', edge: '#d97b2a' };

export function paintImpact(c, state, motion) {
  const { x, y, remaining, label } = state.impact;
  const time = remaining / (state.kind ? 0.24 : 0.42);
  const right = x > 325;
  const captionX = state.kind ? Math.max(78, Math.min(572, x)) : x + (right ? -96 : 96);
  const aboveOrBelow = y > 115 ? -64 : 64;
  const captionY = state.kind && y > 325 ? y - 94 : y + aboveOrBelow;
  c.save();
  c.globalAlpha = Math.min(1, time * 4);
  if (motion) paintSparks(c, x, y, time);
  c.font = '900 italic 26px "Barlow Condensed", sans-serif';
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.strokeStyle = '#142137';
  c.fillStyle = gold.face;
  c.strokeText(label, captionX, captionY);
  c.fillText(label, captionX, captionY);
  c.restore();
}

function paintSparks(c, x, y, time) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = gold.face;
  c.lineCap = 'round';
  c.lineWidth = 3 * time;
  const distance = 8 + 30 * (1 - time);
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4);
    c.beginPath();
    c.moveTo(distance, 0);
    c.lineTo(distance + (i % 2 ? 15 : 9) * time, 0);
    c.stroke();
  }
  c.restore();
}
