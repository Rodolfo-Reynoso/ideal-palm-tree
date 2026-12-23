const up = new Set(['KeyW', 'ArrowUp']);
const down = new Set(['KeyS', 'ArrowDown']);

export function createInput(target, { onAction, onBlur, isDialogue = () => false, onAdvance } = {}) {
  const held = new Set();
  const keydown = (event) => {
    const advanceKey = event.code === 'Enter' || event.code === 'Space';
    if (advanceKey && (isDialogue() || event.repeat)) {
      event.preventDefault();
      if (!event.repeat && isDialogue()) onAdvance?.();
      return; // Suppress native button activation and held-key auto-advancing.
    }
    if (up.has(event.code) || down.has(event.code)) { event.preventDefault(); held.add(event.code); }
    if (!event.repeat && (event.code === 'Escape' || event.code === 'KeyP')) onAction?.('pause');
    if (!event.repeat && event.code === 'Enter' && event.target?.tagName !== 'BUTTON') {
      event.preventDefault(); onAction?.('start');
    }
  };
  const keyup = (event) => held.delete(event.code);
  const blur = () => { held.clear(); onBlur?.(); };
  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', blur);
  return {
    intent: () => Number([...held].some(code => down.has(code))) - Number([...held].some(code => up.has(code))),
    clear: () => held.clear(),
    destroy() {
      held.clear();
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
      target.removeEventListener('blur', blur);
    },
  };
}
