import { paddleStrokes } from './paddle-typefaces.mjs';

export const letterWidth = 74;
export const letterHeight = 108;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Drawing and physics share the same round-ended strokes. Keep the contact's
// original coordinates so a spinning J still scoops with its hook.
function placeStrokes(design, scaleX, scaleY, angle, x, y, penScale, court) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  let radius = 0;
  const strokes = design.map(pen => {
    const penRadius = pen.radius * penScale;
    radius = Math.max(radius, penRadius);
    return pen.points.map(([u, v]) => {
      const dx = (u - 37) * scaleX;
      const dy = (v - 54) * scaleY;
      const px = dx * cos - dy * sin;
      const py = dx * sin + dy * cos;
      left = Math.min(left, px - penRadius);
      right = Math.max(right, px + penRadius);
      top = Math.min(top, py - penRadius);
      bottom = Math.max(bottom, py + penRadius);
      // A projecting serif belongs to its stem, even beyond the baseline.
      return { x: px, y: py, u: pen.stem ?? u, v: clamp(v, 10, 98), radius: penRadius, stroke: pen.stroke };
    });
  });
  if (court) {
    x = clamp(x, -left, court.width - right);
    y = clamp(y, -top, court.height - bottom);
  }
  return { strokes, x, y, radius, cos, sin,
    left: left + radius, right: right - radius, top: top + radius, bottom: bottom - radius };
}

export function placeLetter(paddle, court) {
  const scaleY = (paddle.height - 20) / (letterHeight - 20);
  return placeStrokes(paddleStrokes(paddle.glyph, paddle.typeface), 1, scaleY, paddle.spinAngle || 0,
    paddle.x + paddle.width / 2, paddle.y + paddle.height / 2, 1, court);
}

export function placeArcadeJ(paddle) {
  const scale = paddle.width / letterHeight;
  const heightScale = (paddle.height - 20 * scale) / (letterWidth - 20);
  return placeStrokes(paddleStrokes('J', paddle.typeface), heightScale, scale, -Math.PI / 2,
    paddle.x + paddle.width / 2, paddle.y + paddle.height / 2, scale);
}

export function placeBossLetters(boss) {
  const scale = boss.height / letterHeight;
  const spacing = letterWidth * scale + 6;
  const middle = boss.x + boss.width / 2;
  return ['O', 'H'].map((letter, index) => {
    const x = middle + (index - 0.5) * spacing;
    const y = boss.y + boss.height / 2;
    return { letter, shape: placeStrokes(paddleStrokes(letter, boss.typeface), scale, scale, 0, x, y, scale) };
  });
}

export function ballContact(shape, ball) {
  const x = ball.x + ball.width / 2 - shape.x;
  const y = ball.y + ball.height / 2 - shape.y;
  const reach = shape.radius + ball.width / 2;
  if (x < shape.left - reach || x > shape.right + reach ||
      y < shape.top - reach || y > shape.bottom + reach) return null;

  let hit = null;
  for (const path of shape.strokes) {
    const { radius, stroke } = path[0];
    const contactDistance = radius + ball.width / 2;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
      const sx = a.x + t * dx, sy = a.y + t * dy;
      const distanceSquared = (x - sx) ** 2 + (y - sy) ** 2;
      if (distanceSquared > contactDistance * contactDistance) continue;
      const distance = Math.sqrt(distanceSquared);
      // A fine crossbar may be nearer its centerline than an overlapping
      // thick stem. Resolve against the surface that protrudes farther.
      const depth = contactDistance - distance;
      if (hit && depth < hit.depth) continue;
      const nx = distance ? (x - sx) / distance : 0;
      const ny = distance ? (y - sy) / distance : -1;
      hit = {
        x: shape.x + sx + nx * radius, y: shape.y + sy + ny * radius,
        nx, ny, depth, stroke, segment: i - 1,
        // Resolve the contact normal in the letter's frame. The inside and
        // outside of a C share a centerline, even when the letter rotates.
        localNx: nx * shape.cos + ny * shape.sin,
        u: a.u + t * (b.u - a.u), v: a.v + t * (b.v - a.v),
      };
    }
  }
  return hit;
}
