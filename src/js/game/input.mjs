const negative = new Set(['KeyW', 'KeyA', 'ArrowUp', 'ArrowLeft']);
const positive = new Set(['KeyS', 'KeyD', 'ArrowDown', 'ArrowRight']);

export function createInput(target, {
  onAction, onBlur, isDialogue = () => false, onAdvance, enabled = () => true,
  isHorizontal = () => false, isPlaying = () => false,
} = {}) {
  const held = new Map();
  let previousTap;
  let pointerIntent = 0;

  function pressDirection(key, direction, time) {
    if (held.has(key)) return;
    held.set(key, direction);
    if (previousTap?.key === key && time - previousTap.time < 250 && !isHorizontal()) {
      onAction?.(direction < 0 ? 'dash-up' : 'dash-down');
      previousTap = null;
    } else {
      previousTap = { key, time };
    }
  }

  function keydown(event) {
    if (!enabled() || event.ctrlKey || event.altKey || event.metaKey) return;
    const { code, repeat } = event;
    const confirm = code === 'Enter' || code === 'Space';
    if (confirm && repeat) return event.preventDefault();
    if (confirm && isDialogue() && (event.target?.tagName !== 'BUTTON' || event.target.id === 'primary')) {
      event.preventDefault();
      return onAdvance?.();
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (!repeat) onAction?.('pause');
      return;
    }
    if (code === 'KeyE' && isPlaying()) {
      event.preventDefault();
      if (!repeat) onAction?.('ability');
      return;
    }
    if (code === 'Space' && isPlaying() && event.target?.tagName !== 'BUTTON') {
      event.preventDefault();
      onAction?.('swing');
      return;
    }
    if (code === 'Enter' && event.target?.tagName !== 'BUTTON') {
      event.preventDefault();
      onAction?.('start');
      return;
    }
    if (negative.has(code) || positive.has(code)) {
      event.preventDefault();
      if (!repeat) pressDirection(code, negative.has(code) ? -1 : 1, event.timeStamp);
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!repeat && intent()) onAction?.(intent() < 0 ? 'dash-up' : 'dash-down');
    }
  }

  function intent() {
    if (pointerIntent) return pointerIntent;
    let up = false, down = false;
    for (const direction of held.values()) {
      if (direction > 0) down = true;
      else up = true;
    }
    return Number(down) - Number(up);
  }

  function clear() {
    held.clear();
    previousTap = null;
    pointerIntent = 0;
  }

  const keyup = event => held.delete(event.code);
  const blur = () => { clear(); onBlur?.(); };
  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', blur);
  return {
    intent, clear,
    steer: direction => { pointerIntent = direction; },
    destroy() {
      clear();
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
      target.removeEventListener('blur', blur);
    },
  };
}
