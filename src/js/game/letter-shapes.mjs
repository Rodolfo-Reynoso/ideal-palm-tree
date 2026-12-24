import { alphabetStrokes } from './alphabet-strokes.mjs';

export const letterWidth = 74;
export const letterHeight = 108;
const radius = 9.5;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Drawing and physics share the same round-ended strokes. Keep the contact's
// original coordinates so a spinning J still scoops with its hook.
function placeStrokes(letter, scaleX, scaleY, angle, x, y, thickness, court) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const strokes = alphabetStrokes[letter].map(path => path.map(([u, v]) => {
    const dx = (u - 37) * scaleX;
    const dy = (v - 54) * scaleY;
    const px = dx * cos - dy * sin;
    const py = dx * sin + dy * cos;
    left = Math.min(left, px);
    right = Math.max(right, px);
    top = Math.min(top, py);
    bottom = Math.max(bottom, py);
    return { x: px, y: py, u, v };
  }));
  if (court) {
    x = clamp(x, thickness - left, court.width - right - thickness);
    y = clamp(y, thickness - top, court.height - bottom - thickness);
  }
  return { strokes, x, y, radius: thickness, left, right, top, bottom, cos, sin };
}

export function placeLetter(paddle, court) {
  const scaleY = (paddle.height - 20) / (letterHeight - 20);
  return placeStrokes(paddle.glyph, 1, scaleY, paddle.spinAngle || 0,
    paddle.x + paddle.width / 2, paddle.y + paddle.height / 2, radius, court);
}

export function placeArcadeJ(paddle) {
  const scale = paddle.width / letterHeight;
  const heightScale = (paddle.height - 20 * scale) / (letterWidth - 20);
  return placeStrokes('J', heightScale, scale, -Math.PI / 2,
    paddle.x + paddle.width / 2, paddle.y + paddle.height / 2, radius * scale);
}

export function placeBossLetters(boss) {
  const scale = boss.height / letterHeight;
  const spacing = letterWidth * scale + 6;
  const middle = boss.x + boss.width / 2;
  return ['O', 'H'].map((letter, index) => {
    const x = middle + (index - 0.5) * spacing;
    const y = boss.y + boss.height / 2;
    return { letter, shape: placeStrokes(letter, scale, scale, 0, x, y, radius * scale) };
  });
}

export function ballContact(shape, ball) {
  const x = ball.x + ball.width / 2 - shape.x;
  const y = ball.y + ball.height / 2 - shape.y;
  const reach = shape.radius + ball.width / 2;
  if (x < shape.left - reach || x > shape.right + reach ||
      y < shape.top - reach || y > shape.bottom + reach) return null;

  let closest = reach * reach;
  let hit = null;
  for (const [stroke, path] of shape.strokes.entries()) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
      const sx = a.x + t * dx, sy = a.y + t * dy;
      const distanceSquared = (x - sx) ** 2 + (y - sy) ** 2;
      if (distanceSquared > closest) continue;
      closest = distanceSquared;
      const distance = Math.sqrt(distanceSquared);
      const nx = distance ? (x - sx) / distance : 0;
      const ny = distance ? (y - sy) / distance : -1;
      hit = {
        x: shape.x + sx + nx * shape.radius, y: shape.y + sy + ny * shape.radius,
        nx, ny, depth: reach - distance, stroke, segment: i - 1,
        // Resolve the contact normal in the letter's frame. The inside and
        // outside of a C share a centerline, even when the letter rotates.
        localNx: nx * shape.cos + ny * shape.sin,
        u: a.u + t * (b.u - a.u), v: a.v + t * (b.v - a.v),
      };
    }
  }
  return hit;
}
