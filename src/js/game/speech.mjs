// All values are CSS pixels, derived from the scaled logical court.
export function placeSpeechBubble({ side, anchorX, anchorY, courtWidth, courtHeight, width, height, gap = 12, margin = 8 }) {
  const left = side === 'left' ? anchorX + gap : anchorX - gap - width;
  const top = anchorY - height / 2;
  const boundedLeft = Math.max(margin, Math.min(left, courtWidth - width - margin));
  const boundedTop = Math.max(margin, Math.min(top, courtHeight - height - margin));
  return { left: boundedLeft, top: boundedTop,
    tailY: Math.max(16, Math.min(anchorY - boundedTop, height - 16)) };
}
