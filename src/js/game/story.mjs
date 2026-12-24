const say = (speaker, text) => ({ speaker, text });
const j = text => say('J', text);
const n = text => say('N', text);

export const chapters = [
  {
    id: 'j', title: 'J vs N', subtitle: 'Half a name', arena: 'The first serve',
    opponentInitial: 'N', power: 'grow', targetScore: 2, playerInitial: 'J',
    objective: 'First to two. Scoop with J’s hook or chop down with the cap. N sends high hits low and low hits high. Break the gold block to grow.',
    opening: [
      j('Everyone calls me J. It always feels like they stopped halfway.'),
      n('Are you going to stand there, or return that?'),
    ],
    afterPractice: [
      n('Good. Now let’s count.'),
      j('Numbers. Familiar territory.'),
    ],
    win: [
      n('Two points. Try not to put it on a business card.'),
      j('A business card? Maybe I need a JoB.'),
      n('Then start by showing up.'),
    ],
    lose: [
      n('You missed a few. You’re still here.'),
      j('Maybe I need a JoB. Something to work on.'),
      n('One shift at a time, J.'),
    ],
  },
  {
    id: 'job', title: 'JoB', subtitle: 'The night shift', arena: 'Dispatch',
    kind: 'job', opponentInitial: 'B',
    objective: 'Clear eight parcels. Slide J sideways. Aim with the long stroke, bank left with the cap or curl the ball with the hook.',
    opening: [
      say('B', 'Welcome to dispatch. Name for the badge?'),
      j('J. Can you leave some room on the right?'),
      say('B', 'Sure. Eight parcels, one shift. Try to keep the ball off the floor.'),
    ],
    win: [
      say('B', 'All shipped. You’ve earned a permanent position.'),
      j('I liked the bouncing part. Is there a job where I just do that?'),
      say('B', 'Ask Y. They’re still out on the field.'),
    ],
    lose: [say('B', 'That’s the bell. The parcels can wait.'), j('One more shift. I think I’ve got the angle.')],
  },
  {
    id: 'joy', title: 'JoY', subtitle: 'Swing for the fences', arena: 'Dingers only',
    opponentInitial: 'Y', power: 'dinger', targetScore: 2,
    objective: 'First to two. Y’s fork hits high and the stem hits low. Swing just before a hit on J’s stem to smash. A wall on a smash gives Y the point.',
    opening: [
      say('Y', 'You clocked out and came here to hit more things?'),
      j('This time nobody’s paying me.'),
      say('Y', 'That’s the spirit. Try a swing. Mind the foul lines!'),
    ],
    win: [j('Did you see that? I forgot to keep score.'), say('Y', 'Good. Now go tell the grump under the bleachers how you did it.')],
    lose: [say('Y', 'You’re grinning. I thought you wanted to win.'), j('I do. I also want another go.')],
  },
  {
    id: 'oh', title: 'OH⁻', subtitle: 'A little less negative', arena: 'The undercourt',
    kind: 'boss', opponentInitial: 'OH⁻',
    objective: 'Hit OH⁻ three times to erase the minus sign. O shoots wide. H drops straight down. Catch with the middle of J to aim.',
    opening: [
      say('OH⁻', 'You’ll never finish that name. Too many letters missing.'),
      j('That’s a lot of negativity for one little line.'),
      say('OH⁻', 'Think you can knock it off?'),
    ],
    win: [say('OH', 'Oh.'), j('Exactly! Can I borrow that?'), say('OH', 'Take both letters. See which ones fit.')],
    lose: [say('OH⁻', 'I told you so.'), j('You did. Now hold still for a second.')],
  },
  {
    id: 'jon', title: 'JoN', subtitle: 'Seeing double', arena: 'Mirror court',
    opponentInitial: 'N', power: 'decoy', targetScore: 2,
    objective: 'First to two. Follow the solid ball. Hollow copies pass through J. Remember that N crosses high shots low and low shots high.',
    opening: [
      j('J, O, N. JoN. Sounds right. Looks a little cramped.'),
      n('You’re trying on my letter now?'),
      j('Only until I can tell which one of these is real.'),
    ],
    win: [n('You saw through it.'), j('I know what I left behind. The H.'), n('I’ve been saving a spot for it.')],
    lose: [n('You keep chasing every version at once.'), j('Right. One ball. One name at a time.')],
  },
  {
    id: 'john', title: 'JohN', subtitle: 'The whole name', arena: 'Center court',
    opponentInitial: 'N', power: 'mix', targetScore: 3,
    objective: 'First to three. Swing at the solid ball, dodge the fakes and aim for the gold block. The giant ball and spinning letters change your returns.',
    opening: [
      j('Why did you keep showing up, N?'),
      n('Do you know how boring it is being the last letter? I wanted someone to play with.'),
      j('Then don’t go easy on me.'),
    ],
    win: [
      n('Game, set … what should I put on the board?'),
      j('J. The O and H from that little moment under the bleachers. And you, if you want.'),
      n('JohN. Now that sounds like somebody.'),
      say('JohN', 'Nobody stopped halfway this time. Rematch?'),
    ],
    lose: [n('You’ve got all the letters. Take a breath.'), j('Then let’s put them together. Serve again.')],
  },
];

export const level = chapters[0];
export const dialogue = {
  opening: level.opening, afterPractice: level.afterPractice, win: level.win, lose: level.lose,
};

export const freePlayRules = {
  grow: ['Power block', 'First to two. Three hits break the gold block and grow the last paddle to return the ball.'],
  none: ['Classic', 'First to two. Just the paddles and the ball.'],
  giant: ['Giant ball', 'Play with a double-size ball for 30 seconds each rally. First to two.'],
  spin: ['Spin cycle', 'For 12 seconds each rally, the rotating letters change your return angle. First to two.'],
  dinger: ['Dingers only', 'First to two. Swing just before contact to smash through Y. Hitting a wall on a smash gives Y the point.'],
  decoy: ['Fake balls', 'First to two. Track the solid ball. Hollow copies pass straight through your paddle.'],
  mix: ['All powers', chapters[5].objective],
};

export function makeExhibition(power) {
  const [title, objective] = freePlayRules[power];
  return { ...level, id: 'free', title, arena: 'Free play', subtitle: 'Free play', power, objective,
    opponentInitial: power === 'dinger' ? 'Y' : 'N', targetScore: power === 'mix' ? 3 : 2 };
}
