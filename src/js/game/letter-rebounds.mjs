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
    strike: ({ y, edge }) => shot('Double', lane(y) * 0.54 + edge * 0.25),
  },
  C: {
    hint: 'Catch the ball deep in the opening to level out its flight.',
    strike: ({ u, edge, y }) => u < 25 ? shot('Catch', y * 0.16) : shot('Claw', y * 0.68 + edge * 0.3),
  },
  D: {
    hint: 'The curved back exaggerates glancing hits.',
    strike: ({ y, edge }) => shot('Dome', y * 0.55 + edge * 0.73),
  },
  E: {
    hint: 'The three bars give high, straight and low returns.',
    strike: ({ y }) => shot('Three lanes', Math.round(y) * 0.68),
  },
  F: {
    hint: 'The top bar cuts down. The lower stem lifts.',
    strike: ({ y }) => shot('Flip', y < -0.6 ? 0.7 : -0.28 - 0.35 * y),
  },
  G: {
    hint: 'Catch the ball on the inner bar for a diving return.',
    strike: ({ y, u }) => u > 34 && Math.abs(y) < 0.3 ? shot('Dive', 0.1, 0.62) : shot('Bowl', y * 0.82),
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
    strike: ({ v, y }) => {
      if (v >= 70) return shot('Scoop', -0.08, -0.76);
      if (v <= 18) return shot('Chop', 0.84);
      return shot('Drive', y * 0.52);
    },
  },
  K: {
    hint: 'The angled legs send the ball across to the opposite lane.',
    strike: ({ stroke, y }) => stroke === 0 ? shot('Spine', y * 0.32) : shot('Kick', stroke === 1 ? 0.67 : -0.67),
  },
  L: {
    hint: 'The long foot kicks the ball sharply upward.',
    strike: ({ y, u }) => u > 18 ? shot('Boot', -0.98) : shot('Line', y * 0.47),
  },
  M: {
    hint: 'The two shoulders push shots down toward the middle.',
    strike: ({ y }) => shot('Shoulder', 0.65 - Math.abs(y + 0.88) * 0.67),
  },
  N: {
    hint: 'N crosses lanes. A high hit goes low and a low hit goes high.',
    strike: ({ y, slope }) => {
      const direction = Math.abs(y) < 0.07 ? -lane(slope) : -lane(y);
      return shot('Cross', direction * (0.48 + Math.abs(y) * 0.32));
    },
  },
  Ñ: {
    hint: 'The tilde bends a high shot back down. The legs cross lanes.',
    strike: ({ stroke, y }) => stroke === 1 ? shot('Tilde', -0.38, 0.98) : shot('Cross', 0.26 - y * 0.83),
  },
  O: {
    hint: 'The round rim rolls the shot farther along its curve.',
    strike: ({ y, edge }) => shot('Roll', edge * 0.65 + y * 0.4, y * 0.32),
  },
  P: {
    hint: 'The loop pops the ball up. The lower stem sends it down.',
    strike: ({ v, edge }) => v < 61 ? shot('Pop', -0.57 + edge * 0.28) : shot('Post', 0.45),
  },
  Q: {
    hint: 'The tail flicks the ball down. The rim banks it up.',
    strike: ({ stroke, edge }) => stroke === 1 ? shot('Tail', 0.86) : shot('Rim', -0.37 + edge * 0.45),
  },
  R: {
    hint: 'The diagonal leg sends a low shot curling up.',
    strike: ({ stroke, y }) => stroke === 1 ? shot('Riser', 0.3, -0.98) : shot('Loop', y * 0.76),
  },
  S: {
    hint: 'The two curves bend the ball back across its starting line.',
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
    strike: ({ stroke, y }) => Math.abs(y) < 0.38 ? shot('Bullseye', 0) : shot('Slash', stroke ? -0.79 : 0.79),
  },
  Y: {
    hint: 'The fork sends the ball high. The stem sends it low.',
    strike: ({ stroke, y }) => stroke === 0 ? shot('Fork', -0.52 + y * 0.28) : shot('Stem', 0.34 + y * 0.27),
  },
  Z: {
    hint: 'The diagonal cuts up. Both flat ends send the ball down.',
    strike: ({ v }) => v > 13 && v < 90 ? shot('Zip', -0.59) : shot('Bar', 0.76),
  },
};

export function bounceHint(letter) {
  return returns[letter].hint;
}

export function chooseLetterShot(letter, hit, ball) {
  const slope = Math.atan2(ball.vy, Math.abs(ball.vx));
  return returns[letter].strike({ ...hit, y: (hit.v - 54) / 44, edge: hit.ny, slope });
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
