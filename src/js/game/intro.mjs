import { createMatch } from './match.mjs';
import { dialogue, level } from './story.mjs';

export function createIntro({ random = Math.random } = {}) {
  const state = { mode: 'story', stage: 'dialogue', conversation: 'opening', line: 0,
    practiceMoved: false, returnsBeforeMovement: 0 };
  function newMatch(practice = false) {
    const result = createMatch({ ...level, random, practice });
    if (practice) result.state.obstacle.active = false;
    result.action('start');
    return result;
  }
  let match = newMatch();
  function talk(conversation) {
    match.action('pause');
    Object.assign(state, { stage: 'dialogue', conversation, line: 0 });
  }
  function action(name) {
    if (name === 'replay' || (name === 'restart' && state.mode === 'story')) {
      match = newMatch();
      Object.assign(state, { mode: 'story', stage: 'dialogue', conversation: 'opening', line: 0,
        practiceMoved: false, returnsBeforeMovement: 0 });
    } else if (name === 'freeplay' || (name === 'restart' && state.mode === 'freeplay')) {
      match = newMatch(); state.mode = 'freeplay'; state.stage = 'freeplay-ready';
    } else if (name === 'skip') {
      match = newMatch(); state.mode = 'story'; state.stage = 'match-ready';
    } else if (name === 'advance' && state.stage === 'dialogue') {
      if (state.line + 1 < dialogue[state.conversation].length) state.line++;
      else if (state.conversation === 'opening') {
        match = newMatch(true); state.stage = 'practice-ready';
      } else if (state.conversation === 'afterPractice') {
        match = newMatch(); state.stage = 'match-ready';
      } else state.stage = 'demo-end';
    } else if (name === 'start' && ['practice-ready', 'match-ready', 'freeplay-ready'].includes(state.stage)) {
      match.action('start');
      state.stage = { 'practice-ready': 'practice', 'match-ready': 'match', 'freeplay-ready': 'freeplay' }[state.stage];
    } else if (name === 'pause' && ['practice', 'match', 'freeplay'].includes(state.stage)) {
      match.action(match.state.phase === 'paused' ? 'resume' : 'pause');
    } else if (name === 'hold') match.action('pause');
  }
  function step(seconds, controllers = {}) {
    if (!['practice', 'match', 'freeplay'].includes(state.stage)) return;
    const previousY = match.state.left.y, previousReturns = match.state.leftReturns;
    match.step(seconds, controllers);
    if (state.stage === 'practice') {
      if (!state.practiceMoved && match.state.left.y !== previousY) {
        state.practiceMoved = true; state.returnsBeforeMovement = previousReturns;
      }
      if (state.practiceMoved && match.state.leftReturns > state.returnsBeforeMovement) talk('afterPractice');
    } else if (match.state.phase === 'ended') {
      if (state.mode === 'story') talk(match.state.winner === 'left' ? 'win' : 'lose');
      else state.stage = 'freeplay-end';
    }
  }
  return { state, action, step, get match() { return match; },
    get line() { return state.stage === 'dialogue' ? dialogue[state.conversation][state.line] : null; },
    get showOpponent() { return !(state.stage === 'dialogue' && state.conversation === 'opening' && state.line === 0); },
  };
}
