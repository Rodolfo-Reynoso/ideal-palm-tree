import { bounceHint } from './letter-rebounds.mjs';
import { createMatch } from './match.mjs';
import { createArcade } from './arcade.mjs';
import { chapters, makeExhibition } from './story.mjs';

const stationary = () => 0;

function makeLetterPractice(level, letter, side) {
  const human = { letter, bot: false };
  const bot = { letter: level.opponentInitial, bot: true };
  const players = {
    left: { name: 'Left', ...(side === 'left' ? human : bot) },
    right: { name: 'Right', ...(side === 'right' ? human : bot) },
  };
  return {
    ...level, title: players.left.letter + ' vs ' + players.right.letter,
    playerInitial: players.left.letter, opponentInitial: players.right.letter, practiceSide: side, players,
    arena: 'You play on the ' + side, subtitle: 'You · ' + side + ' · First to ' + level.targetScore,
    objective: bounceHint(letter, side),
    letters: { left: null, right: null, [side]: letter },
    paddleLetters: { left: players.left.letter, right: players.right.letter },
  };
}

export function createIntro({ random = Math.random, difficulty = 'normal', chapter = 0,
  exhibition, letter, practiceSide = 'left', typeface = 'sans', onClear = () => {}, resumeWin = false } = {}) {
  const state = { chapter, mode: 'story', stage: 'dialogue', conversation: 'opening',
    line: 0, practiceMoved: false, returnsBeforeMovement: 0 };
  let level = chapters[chapter];
  let match = prepare();
  if (exhibition) startExhibition(exhibition);
  else if (resumeWin) talk('win');

  function prepare(practice = false) {
    const options = { ...level, random, difficulty, practice, typeface };
    if (!level.kind && state.mode === 'story') {
      options.paddleLetters = { left: level.playerInitial || 'J', right: level.opponentInitial };
    }
    const game = level.kind ? createArcade(options) : createMatch(options);
    game.action('start');
    return game;
  }

  function startChapter(index) {
    state.mode = 'story';
    state.chapter = index;
    state.practiceMoved = false;
    state.returnsBeforeMovement = 0;
    level = chapters[index];
    match = prepare();
    talk('opening');
  }

  function startExhibition(power) {
    state.mode = 'freeplay';
    level = makeExhibition(power);
    if (letter && power === 'grow') {
      level = makeLetterPractice(level, letter, practiceSide === 'right' ? 'right' : 'left');
    }
    match = prepare();
    state.stage = 'freeplay-ready';
  }

  function talk(conversation) {
    match.action('pause');
    Object.assign(state, { stage: 'dialogue', conversation, line: 0 });
  }

  function advanceDialogue() {
    if (state.line + 1 < level[state.conversation].length) {
      state.line++;
      return;
    }
    if (state.conversation === 'opening' && state.chapter === 0) {
      match = prepare(true);
      state.stage = 'practice-ready';
    } else if (['opening', 'afterPractice'].includes(state.conversation)) {
      match = prepare();
      state.stage = 'match-ready';
    } else if (state.conversation === 'lose') {
      state.stage = 'retry';
    } else {
      state.stage = state.chapter === chapters.length - 1 ? 'complete' : 'cleared';
    }
  }

  function action(name) {
    if (name === 'replay') return startChapter(0);
    if (name === 'freeplay') return startExhibition('grow');
    if (name === 'restart') {
      if (state.mode === 'freeplay') return startExhibition(level.power);
      return startChapter(state.chapter);
    }
    if (name === 'next' && state.stage === 'cleared') return startChapter(state.chapter + 1);
    if (name === 'advance' && state.stage === 'dialogue') return advanceDialogue();
    if (name === 'skip' && state.mode === 'story' &&
      (['practice', 'practice-ready', 'retry'].includes(state.stage) ||
      (state.stage === 'dialogue' && ['opening', 'afterPractice'].includes(state.conversation)))) {
      match = prepare();
      state.stage = 'match-ready';
      return;
    }
    if (name === 'start' && state.stage.endsWith('-ready')) {
      match.action('start');
      state.stage = state.stage.replace('-ready', '');
      return;
    }
    if (!['practice', 'match', 'freeplay'].includes(state.stage)) return;
    if (name === 'hold') return match.action('pause');
    if (name === 'pause') return match.action(match.state.phase === 'paused' ? 'resume' : 'pause');
    if (match.state.phase === 'playing' && !level.kind) match.action(name, level.practiceSide);
  }

  function step(seconds, controllers = {}) {
    if (!['practice', 'match', 'freeplay'].includes(state.stage)) return;
    const game = match.state;
    const previousY = game.left?.y;
    const previousReturns = game.leftReturns;
    // The base match defaults to a stationary left player and a right bot.
    if (level.practiceSide === 'right') controllers = { left: null, right: stationary, ...controllers };
    match.step(seconds, controllers);
    if (state.stage === 'practice') {
      if (!state.practiceMoved && game.left.y !== previousY) {
        state.practiceMoved = true;
        state.returnsBeforeMovement = previousReturns;
      }
      if (state.practiceMoved && game.leftReturns > state.returnsBeforeMovement) talk('afterPractice');
      return;
    }
    if (game.phase !== 'ended') return;
    if (state.mode === 'freeplay') {
      state.stage = 'freeplay-end';
      return;
    }
    const won = game.winner === 'left';
    if (won) onClear(state.chapter);
    talk(won ? 'win' : 'lose');
  }

  return {
    state, action, step,
    get playerSide() { return level.practiceSide ?? 'left'; },
    get match() { return match; },
    get level() { return level; },
    get sceneLevel() {
      if (state.conversation === 'win' && level.afterWin) return { ...level, ...level.afterWin };
      return level;
    },
    get line() { return state.stage === 'dialogue' ? level[state.conversation][state.line] : null; },
    get showOpponent() {
      return !(state.chapter === 0 && state.stage === 'dialogue' && state.conversation === 'opening' && state.line === 0);
    },
  };
}
