const say = (speaker, text) => ({ speaker, text });
const j = text => say('J', text);
const n = text => say('N', text);

export const chapters = [
  {
    id: 'j', title: 'J vs N', subtitle: 'Half a name', arena: 'The first serve',
    excerpt: 'Everyone calls me J. It always feels like they stopped halfway.',
    setting: 'At dusk, the court lights come on. The sign-up book lies open at a page marked J___  v  N.',
    opponentInitial: 'N', power: 'grow', targetScore: 2, playerInitial: 'J',
    objective: 'First to two. Scoop with J’s hook or chop down with the cap. N sends high hits low and low hits high. Break the gold block to grow.',
    opening: [
      j('Everyone calls me J. It always feels like they stopped halfway.'),
      n('Are you going to stand there, or return that?'),
    ],
    afterPractice: [
      n('Good. Now let’s count.'),
      { ...j('On the sign-up sheet. Why did you leave three spaces after my J?'), book: 'J___' },
    ],
    win: [
      n('You hold the pen there for ages. I figured you had more to write.'),
      j('Maybe I need a JoB. They put your name on a badge.'),
      n('Try the night shift. I’ll keep our place.'),
    ],
    lose: [
      j('Maybe I should get a JoB. Something I’m good at.'),
      n('You got me to come back three days running. Try that hook again.'),
    ],
  },
  {
    id: 'job', title: 'JoB', subtitle: 'The night shift', arena: 'Dispatch',
    excerpt: 'Eight parcels, eight names. Surely one of them must be mine.',
    setting: 'The returns desk smells of cardboard and oranges. One of the parcels keeps rolling off the scale.',
    kind: 'job', opponentInitial: 'B',
    objective: 'Clear eight parcels. Slide J sideways. Aim with the long stroke, bank left with the cap or curl the ball with the hook.',
    opening: [
      say('B', 'Name for the badge?'),
      j('I was hoping you’d tell me.'),
      say('B', 'You’re on returns. Eight parcels. Slide under them and clear the belt.'),
    ],
    win: [
      say('B', 'Hang on. That last one’s addressed to you.'),
      j('A ball. And a note in my handwriting.'),
      j('“For the days nobody comes to play.” I used to mail it to myself.'),
      say('B', 'Somebody’s written on the back. “Meet Y at the field.”'),
    ],
    lose: [say('B', 'That’s the bell. The parcels can wait.'), j('One more shift. I think I’ve got the angle.')],
  },
  {
    id: 'joy', title: 'JoY', subtitle: 'Swing for the fences', arena: 'Dingers only',
    excerpt: 'I used to mail myself a ball just to have something come back.',
    setting: 'Morning. The bleachers are empty. Somewhere underneath, a very small voice is keeping score.',
    opponentInitial: 'Y', power: 'dinger', targetScore: 2,
    objective: 'First to two. Y’s fork hits high and the stem hits low. Swing just before a hit on J’s stem to smash. A wall on a smash gives Y the point.',
    opening: [
      say('Y', 'N said you had a good hook. Ever tried a full swing?'),
      j('I’ve only got one ball.'),
      say('Y', 'That’s why I’m standing over here. Hit it straight. I’ll get it.'),
    ],
    win: [
      say('Y', 'You won. So why’d you cheer when I caught that one?'),
      j('Because it meant we got to hit it again.'),
      say('Y', 'There’s someone under the bleachers who used to say that. Take them the ball.'),
    ],
    lose: [say('Y', 'You’re grinning. I thought you wanted to win.'), j('I do. I also want another go.')],
  },
  {
    id: 'oh', title: 'OH⁻', subtitle: 'A little less negative', arena: 'The undercourt',
    excerpt: 'There’s a name under the bleachers with a line through it.',
    setting: 'Beneath the field, the old court still has its net. A minus sign rattles against the fence.',
    afterWin: { title: 'OH', opponentInitial: 'OH', setting: 'The fence has stopped rattling. Two letters step out from under the bleachers.' },
    kind: 'boss', opponentInitial: 'OH⁻',
    objective: 'Hit OH⁻ three times to erase the minus sign. O shoots wide. H drops straight down. Catch with the middle of J to aim.',
    opening: [
      say('OH⁻', 'Court’s full. I took my name off the sheet.'),
      j('There’s room. Look at all the space after my J.'),
      say('OH⁻', 'Easy for you to say. This minus is stuck. Think you can knock it off?'),
    ],
    win: [
      say('OH', 'Oh.'),
      j('Oh! Sorry. I think I just said your name.'),
      say('OH', 'First time in years. Here. Try writing it after yours.'),
      j('J, O, H. There’s still one space.'),
    ],
    lose: [say('OH⁻', 'I told you so.'), j('You did. Now hold still for a second.')],
  },
  {
    id: 'jon', title: 'JoN', subtitle: 'Seeing double', arena: 'Mirror court',
    excerpt: 'Three balls on the court. Only one will answer when I hit it.',
    setting: 'The mirror court makes copies of everything. Only one ball has a little scrap of tape on it.',
    opponentInitial: 'N', power: 'decoy', targetScore: 2,
    objective: 'First to two. Follow the solid ball. Hollow copies pass through J. Remember that N crosses high shots low and low shots high.',
    opening: [
      j('JoN. Say it out loud.'),
      n('JoN. Sounds good. Where’d the H go?'),
      j('I thought we sounded the same without it. Wait. Which ball is mine?'),
      n('Watch for the solid one. That’s the ball you sent yourself.'),
    ],
    win: [
      j('The H is quiet. You can’t hear it, but I miss it when it’s gone.'),
      n('Put it back, then.'),
      j('If I take your N too, who’s going to be on the other side?'),
    ],
    lose: [n('You keep chasing every version at once.'), j('Right. One ball. One name at a time.')],
  },
  {
    id: 'john', title: 'JohN', subtitle: 'The whole name', arena: 'Center court',
    excerpt: 'If I take your N too, who’s going to be on the other side?',
    setting: 'Tuesday evening. Back at Court One, the pen is still tied to the book with a piece of string.',
    opponentInitial: 'N', power: 'mix', targetScore: 3,
    objective: 'First to three. Swing at the solid ball and break the gold block to grow. Spin is optional.',
    opening: [
      n('You know that ball you used to put in the mail?'),
      j('You wrote on the back of my note.'),
      n('I used to wait by the mailbox. One day I thought, I could just walk over.'),
      j('I’m glad you did. First to three?'),
    ],
    win: [
      n('Here’s the book. I’ve put my name down for tomorrow.'),
      j('But I need that N.'),
      { ...n('J. It’s a pen. You can write me twice.'), prompt: 'Sign the book', book: 'J___' },
      { ...say('JohN', 'JohN. There. I’m keeping the quiet H.'), book: 'JohN' },
      { ...n('Same time tomorrow?'), book: 'JohN' },
      { ...say('JohN', 'Yes. And leave me the pen. I’ll book Thursday.'), book: 'JohN', prompt: 'Close the book' },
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
