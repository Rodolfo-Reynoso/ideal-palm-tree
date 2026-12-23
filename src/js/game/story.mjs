// Experimental dialogue for review. No later identity reveal in this demo.
export const level = {
  playerInitial: 'J', opponentInitial: 'N', targetScore: 2,
  objective: 'First to two. Move with W / S or the Up / Down arrow keys. P / Esc pauses.',
};
export const dialogue = {
  opening: [
    { speaker: 'J', text: 'Everyone calls me J. It always feels like they stopped halfway.' },
    { speaker: 'N', text: 'Are you going to stand there, or return that?' },
  ],
  afterPractice: [
    { speaker: 'N', text: "Good. Now let's count." },
    { speaker: 'J', text: 'Numbers. Familiar territory.' },
  ],
  win: [
    { speaker: 'N', text: 'Two points. Try not to put it on a business card.' },
    { speaker: 'J', text: 'A business card? Maybe I need a JoB.' },
    { speaker: 'N', text: 'Then start by showing up.' },
  ],
  lose: [
    { speaker: 'N', text: "You missed a few. You're still here." },
    { speaker: 'J', text: 'Maybe I need a JoB. Something to work on.' },
    { speaker: 'N', text: 'One shift at a time, J.' },
  ],
};
