import { ballContact } from './letter-shapes.mjs';

// Positive angles go down the screen on either side. Each rule uses a point
// on the actual ink, so hitting the same part of a larger letter still works.
const shot = (name, angle, bend = 0) => ({ name, angle, bend });
const lane = y => y < 0 ? -1 : 1;

const returns = {
  A: {
    hint: 'The peak lifts the ball. The foot drives it down.',
    strike: ({ y, edge }) => shot('Peak', y * 0.74 + edge * 0.42 - 0.18),
  },
  B: {
    hint: 'The two lobes aim away from the waist.',
    rightHint: 'The spine drives straight at the waist and fans out toward the ends.',
    strike: ({ u, y, edge }) => u < 20
      ? shot('Spine', y * 0.62)
      : shot('Double', lane(y) * 0.54 + edge * 0.25),
  },
  C: {
    hint: 'Catch the ball deep in the opening to level out its flight.',
    rightHint: 'The rounded back banks glancing hits away. The middle keeps the incoming slope.',
    strike: ({ u, edge, y, localNx, slope }) => {
      if (u >= 25) return shot('Claw', y * 0.68 + edge * 0.3);
      if (localNx < 0) return shot('Bank', slope * 0.7 + edge * 1.05 + y * 0.35);
      return shot('Catch', y * 0.16);
    },
  },
  D: {
    hint: 'The curved back exaggerates glancing hits.',
    rightHint: 'The flat side reflects the incoming angle. The rounded corners still kick out.',
    strike: ({ u, y, edge, slope }) => u < 20
      ? shot('Mirror', slope + edge * 0.45)
      : shot('Dome', y * 0.55 + edge * 0.73),
  },
  E: {
    hint: 'The three bars give high, straight and low returns.',
    rightHint: 'Slide along the spine to aim smoothly between the three lanes.',
    strike: ({ u, y }) => u < 20 ? shot('Glide', y * 0.91) : shot('Three lanes', Math.round(y) * 0.68),
  },
  F: {
    hint: 'The top bar chops down. The middle lifts. Deep hits come back through the gap.',
    rightHint: 'The flat spine sends high hits down and low hits up.',
    strike: ({ localNx, u, y }) => {
      if (u < 20 && localNx < 0) return shot('Flip', -y * 0.7);
      if (u < 20) return shot('Rebound', 0);
      return shot('Flip', y < -0.6 ? 0.7 : -0.28 - 0.35 * y);
    },
  },
  G: {
    hint: 'Catch the ball on the inner bar for a diving return.',
    rightHint: 'The outer bowl rolls the ball up or down with the curve.',
    strike: ({ y, u, edge }) => {
      if (u < 25) return shot('Roll', y * 0.5 + edge * 0.26, y * 0.41);
      return Math.abs(y) < 0.3 ? shot('Dive', 0.1, 0.62) : shot('Bowl', y * 0.82);
    },
  },
  H: {
    hint: 'The bridge levels the ball. Hits farther out angle away.',
    strike: ({ y }) => Math.abs(y) < 0.28 ? shot('Bridge', 0) : shot('Rail', y * 0.94),
  },
  I: {
    hint: 'The thin spine mirrors the incoming slope. The caps kick out.',
    strike: ({ stroke, slope, y }) => stroke === 1 ? shot('Mirror', slope) : shot('Cap', lane(y) * 0.86),
  },
  J: {
    hint: 'The hook scoops up, the stem drives straight and the cap cuts down.',
    rightHint: 'The hook tip flicks up sharply. A shot into the opening comes back flat.',
    strike: ({ u, v, y, localNx }) => {
      if (u < 24 && v >= 70) return shot('Flick', -0.88);
      if (v >= 70) return shot('Scoop', -0.08, -0.76);
      if (v <= 18) return shot('Chop', 0.84);
      if (localNx < 0) return shot('Pocket', 0);
      return shot('Drive', y * 0.52);
    },
  },
  K: {
    hint: 'The angled legs send the ball across to the opposite lane.',
    rightHint: 'The upright takes the hit first and sends a shallow return.',
    strike: ({ stroke, y }) => stroke === 0 ? shot('Spine', y * 0.32) : shot('Kick', stroke === 1 ? 0.67 : -0.67),
  },
  L: {
    hint: 'The long foot kicks the ball sharply upward.',
    rightHint: 'The foot points away. Aim along the upright for a shallow return.',
    strike: ({ y, u }) => u > 18 ? shot('Boot', -0.98) : shot('Line', y * 0.47),
  },
  M: {
    hint: 'The two shoulders push shots down toward the middle.',
    strike: ({ y }) => shot('Shoulder', 0.65 - Math.abs(y + 0.88) * 0.67),
  },
  N: {
    hint: 'The diagonal joins at the bottom. Low hits cross sharply upward.',
    rightHint: 'The diagonal joins at the top. A high hit goes low and a low hit goes high.',
    strike: ({ u, y, slope }) => {
      const direction = Math.abs(y) < 0.07 ? -lane(slope) : -lane(y);
      if (u > 54) return shot('Cross', direction * (0.48 + y * 0.32));
      return shot('Cross', direction * (0.48 + Math.abs(y) * 0.32));
    },
  },
  Ñ: {
    hint: 'The tilde bends a high shot back down. The legs cross lanes.',
    rightHint: 'The low end of the tilde curls a high shot upward. The legs cross lanes.',
    strike: ({ stroke, u, y }) => {
      if (stroke !== 1) return shot('Cross', 0.26 - y * 0.83);
      return u < 37 ? shot('Tilde', 0.38, -0.98) : shot('Tilde', -0.38, 0.98);
    },
  },
  O: {
    hint: 'The round rim rolls the shot farther along its curve.',
    strike: ({ y, edge }) => shot('Roll', edge * 0.65 + y * 0.4, y * 0.32),
  },
  P: {
    hint: 'The loop pops the ball up. The lower stem sends it down.',
    rightHint: 'A high hit on the post comes back flat. Aim lower for a sharper drop.',
    strike: ({ u, v, edge, localNx, y }) => {
      if (u < 20 && localNx < 0) return shot('Post', Math.max(0, y * 0.86));
      return v < 61 ? shot('Pop', -0.57 + edge * 0.28) : shot('Post', 0.45);
    },
  },
  Q: {
    hint: 'The tail flicks the ball down. The rim banks it up.',
    rightHint: 'The tail sits behind the rim. The exposed curve banks the ball up.',
    strike: ({ stroke, edge }) => stroke === 1 ? shot('Tail', 0.86) : shot('Rim', -0.37 + edge * 0.45),
  },
  R: {
    hint: 'The diagonal leg sends a low shot curling up.',
    rightHint: 'The spine blocks the leg. Low hits go down without curling back.',
    strike: ({ stroke, u, y }) => {
      if (u < 20) return shot('Post', y * 0.58 + 0.2);
      return stroke === 1 ? shot('Riser', 0.3, -0.98) : shot('Loop', y * 0.76);
    },
  },
  S: {
    hint: 'The lower curve catches middle hits and bends them upward.',
    rightHint: 'The upper curve catches middle hits and bends them downward.',
    strike: ({ y }) => shot('Switch', lane(y) * 0.4, -lane(y) * 1.05),
  },
  T: {
    hint: 'A hit on the crossbar drops steeply. The stem sends a shallow lift.',
    strike: ({ v }) => v < 16 ? shot('Drop', 0.98) : shot('Lift', -0.2),
  },
  U: {
    hint: 'The bowl lifts low returns. The arms preserve the incoming angle.',
    strike: ({ v, slope }) => v > 69 ? shot('Underhand', -0.66) : shot('Upright', slope * 0.83),
  },
  V: {
    hint: 'The lower the contact, the steeper the upward return.',
    strike: ({ y }) => shot('Wedge', -0.51 - 0.46 * y),
  },
  W: {
    hint: 'Both tips kick up. The middle sends the ball down.',
    strike: ({ y }) => shot('Valley', 0.53 - 1.25 * Math.abs(y)),
  },
  X: {
    hint: 'The crossing fires straight. Each arm follows its diagonal.',
    strike: ({ y }) => Math.abs(y) < 0.38 ? shot('Bullseye', 0) : shot('Slash', lane(y) * 0.79),
  },
  Y: {
    hint: 'The fork sends the ball high. The stem sends it low.',
    strike: ({ stroke, y }) => stroke === 0 ? shot('Fork', -0.52 + y * 0.28) : shot('Stem', 0.34 + y * 0.27),
  },
  Z: {
    hint: 'The diagonal cuts up. Both flat ends send the ball down.',
    rightHint: 'The diagonal cuts down. Both flat ends send the ball up.',
    strike: ({ v, localNx }) => {
      const direction = localNx < 0 ? -1 : 1;
      return v > 13 && v < 90 ? shot('Zip', -0.59 * direction) : shot('Bar', 0.76 * direction);
    },
  },
};

export function bounceHint(letter, side = 'left') {
  const rule = returns[letter];
  return side === 'right' && rule.rightHint ? rule.rightHint : rule.hint;
}

export function chooseLetterShot(letter, hit, ball) {
  const slope = Math.atan2(ball.vy, Math.abs(ball.vx));
  const strike = returns[letter].strike({ ...hit, y: (hit.v - 54) / 44, edge: hit.ny, slope });
  // Keep a horizontal component on glancing hits, including high-speed bank shots.
  strike.angle = Math.max(-1.22, Math.min(1.22, strike.angle));
  return strike;
}

const bendTime = 0.32;

export function startBend(turn) {
  return turn ? { turn, remaining: bendTime } : null;
}

export function bendShot(ball, bend, dt) {
  const elapsed = Math.min(dt, bend.remaining);
  bend.remaining -= elapsed;
  const heading = Math.atan2(ball.vy, Math.abs(ball.vx)) + bend.turn * elapsed / bendTime;
  const angle = Math.max(-1.22, Math.min(1.22, heading));
  const speed = Math.hypot(ball.vx, ball.vy);
  ball.vx = Math.sign(ball.vx) * Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
}

// A ball inside an opening can strike a second stroke on the way out.
// Check only the short path through the letter, including a hook's curve.
export function clearsStrokes(shape, ball, bend) {
  const front = ball.vx > 0
    ? shape.x + shape.right + shape.radius
    : shape.x + shape.left - shape.radius - ball.width;
  const direction = Math.sign(ball.vx);
  if ((front - ball.x) * direction <= 0) return true;

  const probe = { ...ball };
  const curve = bend && { ...bend };
  const dt = 2 / Math.hypot(ball.vx, ball.vy);
  // Edges can meet at a narrow corner. Separating from one may already
  // have pushed the ball inside the neighboring stroke.
  const top = shape.y + shape.top - shape.radius - probe.height;
  const bottom = shape.y + shape.bottom + shape.radius;
  while ((front - probe.x) * direction > 0 && probe.y > top && probe.y < bottom) {
    if (ballContact(shape, probe)?.depth > 0.05) return false;
    if (curve?.remaining) bendShot(probe, curve, dt);
    probe.x += probe.vx * dt;
    probe.y += probe.vy * dt;
  }
  return true;
}
