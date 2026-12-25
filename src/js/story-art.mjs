import { chapters } from './game/story.mjs';

// A stage set in type. The same alphabet prints the ledges, the night sky
// and the names in the book. All coordinates are in an 800 × 640 spread.
const displayFaces = {
  sans: '400 1px "Archivo Black", sans-serif',
  serif: '900 1px Fraunces, Georgia, serif',
  mono: '800 1px "JetBrains Mono", monospace',
};
const skies = [
  ['#ffdd95', '#ff6847'], ['#ffc884', '#da6053'], ['#ffe7a0', '#fc9346'],
  ['#d6ddff', '#9371d3'], ['#a3ecdd', '#467fb6'], ['#fff0c4', '#ff9a5e'],
];
const ink = '#101725';
const cream = '#fff1d6';
const orange = '#ff694b';
const mint = '#83e2cd';

export function createStoryArt(canvas) {
  const c = canvas.getContext('2d');
  const backdrop = document.createElement('canvas');
  backdrop.width = canvas.width;
  backdrop.height = canvas.height;
  const print = backdrop.getContext('2d');
  const scale = canvas.width / 800;
  print.scale(scale, scale);
  c.scale(scale, scale);
  let scene, previousBall;

  function setScene(chapter, typeface, flow) {
    const level = flow?.sceneLevel ?? chapters[chapter];
    scene = { chapter, typeface, level, line: flow?.line, alone: flow?.showOpponent === false };
    typeset();
    if (document.fonts.status === 'loading') document.fonts.ready.then(typeset);
  }

  function typeset() {
    const { chapter, typeface, level, line, alone } = scene;
    print.clearRect(0, 0, 800, 640);
    print.textAlign = 'center';
    printSky(print, chapter);
    if (line?.book) {
      printBook(print, typeface, line.book, level.id === 'j' ? 'TONIGHT' : 'TOMORROW');
    } else {
      const rival = level.opponentInitial;
      printSun(print, chapter, level);
      printHorizon(print, chapter, alone ? '' : rival);
      printCast(print, scene, rival);
      if (!alone) printFlight(print);
    }
    c.clearRect(0, 0, 800, 640);
    c.drawImage(backdrop, 0, 0, 800, 640);
    previousBall = null;
    if (!line?.book && !alone) printBall(0.4);
  }

  function animate(now) {
    if (!previousBall) return;
    // Repaint just the patch under the moving ball, including its glow.
    const x = Math.floor(previousBall.x - 74), y = Math.floor(previousBall.y - 74);
    c.clearRect(x, y, 148, 148);
    c.drawImage(backdrop, x * scale, y * scale, 148 * scale, 148 * scale, x, y, 148, 148);
    printBall(1 - Math.abs((now / 3900 + 0.38) % 2 - 1));
  }

  function printBall(t) {
    const { x, y } = flight(t);
    previousBall = { x, y };
    c.save();
    c.shadowColor = '#ffcc70';
    c.shadowBlur = 26;
    c.fillStyle = '#fff9de';
    c.beginPath();
    c.arc(x, y, 13, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  return { setScene, animate };
}

function printSky(c, chapter) {
  // A stable pattern keeps the stars still when the typeface or speaker changes.
  let seed = 2617 + chapter;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.save();
  c.fillStyle = cream;
  for (let i = 0; i < 280; i++) {
    const size = random() * 2.1 + 0.8;
    c.globalAlpha = random() * 0.5 + 0.12;
    c.fillRect(30 + random() * 740, 10 + random() * 410, size, size);
  }
  c.globalAlpha = 1;
  for (const [x, y, size] of [[155, 174, 31], [646, 122, 21], [312, 70, 17], [710, 231, 12], [88, 259, 13], [530, 53, 15]]) {
    c.font = size + 'px serif';
    c.fillText('✦', x, y);
  }
  c.restore();
}

function printSun(c, chapter, level) {
  const [light, deep] = skies[chapter];
  const glow = c.createRadialGradient(400, 313, 120, 400, 313, 312);
  glow.addColorStop(0, deep + '3d');
  glow.addColorStop(1, deep + '00');
  c.fillStyle = glow;
  c.fillRect(0, 0, 800, 640);
  c.save();
  c.beginPath();
  c.arc(400, 310, 181, 0, 2 * Math.PI);
  c.clip();
  const sunset = c.createLinearGradient(0, 126, 0, 445);
  sunset.addColorStop(0, light);
  sunset.addColorStop(0.85, deep);
  c.fillStyle = sunset;
  c.fillRect(205, 120, 390, 380);
  c.fillStyle = ink;
  for (let y = 284; y <= 490; y += 9) c.fillRect(200, y, 400, (y - 274) / 26);
  c.globalAlpha = 0.13;
  for (let y = 128; y <= 490; y += 5) {
    for (let x = 218 + (y % 2) * 2; x <= 585; x += 5) c.fillRect(x, y, 1.6, 1.6);
  }
  c.globalAlpha = 1;
  if (level.id === 'job') printPostmark(c);
  if (level.id === 'joy') printStitches(c);
  if (level.opponentInitial === 'OH⁻') {
    c.fillStyle = ink;
    c.font = '800 165px "JetBrains Mono", monospace';
    c.fillText('−', 400, 286);
  }
  c.restore();
  if (level.id === 'jon') {
    c.strokeStyle = mint;
    c.lineWidth = 3;
    for (const x of [301, 505]) {
      c.beginPath();
      c.arc(x, 112, 13, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

function printPostmark(c) {
  c.translate(399, 234);
  c.rotate(-0.14);
  c.fillStyle = '#813830';
  c.font = '800 21px "JetBrains Mono", monospace';
  c.fillText('~ ~ ~ ~ ~ ~ ~ ~', 0, -25);
  c.fillText('R E T U R N S', 0, 4);
  c.fillText('~ ~ ~ ~ ~ ~ ~ ~', 0, 33);
}

function printStitches(c) {
  c.fillStyle = '#c35432';
  c.font = '800 24px "JetBrains Mono", monospace';
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const d = i / 12;
      c.fillText(sign === 1 ? '›' : '‹', 400 + sign * (66 + 78 * (1 - d) ** 2), 153 + i * 15);
    }
  }
}

function printHorizon(c, chapter, rival) {
  const [light, deep] = skies[chapter];
  c.save();
  c.fillStyle = ink;
  c.fillRect(0, 403, 800, 237);
  // Light reflected in rows of em dashes and dots between the two banks.
  c.font = '800 13px "JetBrains Mono", monospace';
  for (let row = 0; row < 25; row++) {
    const width = 19 - Math.floor(0.42 * row) + Math.round(3 * Math.sin(row * 5));
    c.fillStyle = row % 3 === 1 ? light : deep;
    c.globalAlpha = 0.72 * (1 - row / 25) ** 2;
    c.fillText('—'.repeat(width), 400 + Math.sin(1.6 * row) * 12, 419 + row * 9);
  }
  c.restore();
  printBank(c, 0, 296, 'J', orange);
  printBank(c, 504, 800, rival, mint);
}

function printBank(c, left, right, initials, color) {
  c.save();
  c.textAlign = 'left';
  c.font = '500 14px "JetBrains Mono", monospace';
  const step = c.measureText('M').width;
  const marks = initials + '— / .   ' + initials + '  :   | /  ';
  c.fillStyle = color;
  c.fillRect(left, 402, right - left, 3);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < Math.floor((right - left) / step); col++) {
      const i = (col * 7 + row * 13 + col * row) % marks.length;
      c.globalAlpha = (1 - row / 16) ** 2 * (0.25 + (i % 4) / 9);
      c.fillText(marks[i], left + col * step, 422 + row * 14);
    }
  }
  c.restore();
}

function printCast(c, { typeface, line, alone }, rival) {
  const leftSpeaking = line?.speaker === 'J';
  const font = displayFaces[typeface];
  function actor(text, x, color, speaking) {
    c.save();
    c.font = font.replace('1px', '260px');
    const metrics = c.measureText(text);
    const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
    const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
    const scale = Math.min((text.length > 1 ? 234 : 179) / width, 189 / height);
    c.translate(x, 402);
    c.scale(scale, scale);
    c.globalAlpha = line && !speaking ? 0.6 : 1;
    c.fillStyle = color;
    c.fillText(text, (metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2, -metrics.actualBoundingBoxDescent);
    c.restore();
  }
  actor('J', 163, orange, leftSpeaking);
  if (!alone) actor(rival, 640, mint, !leftSpeaking);
}

function flight(t) {
  return { x: 245 + 310 * t, y: 257 - 4 * 169 * t * (1 - t) };
}

function printFlight(c) {
  c.save();
  for (let i = 0; i <= 32; i++) {
    const { x, y } = flight(i / 32);
    c.fillStyle = y > 159 ? '#482733af' : cream;
    c.beginPath();
    c.arc(x, y, 2.2, 0, 2 * Math.PI);
    c.fill();
  }
  c.restore();
}

function printBook(c, typeface, name, date) {
  c.save();
  c.translate(400, 251);
  c.rotate(-0.028);
  c.fillStyle = cream;
  c.fillRect(-311, -139, 622, 278);
  c.fillStyle = '#dfc99d';
  for (const x of [-291, 0, 290]) c.fillRect(x, -119, 2, 238);
  for (const y of [-118, -46, 82, 118]) c.fillRect(-291, y, 582, 2);
  c.fillStyle = ink;
  c.font = '800 24px "JetBrains Mono", monospace';
  c.fillText('COURT ONE', -145, -73);
  c.fillText(date, 145, -73);
  c.font = displayFaces[typeface].replace('1px', '76px');
  c.fillStyle = '#ba4129';
  c.fillText(name, -145, 47, 252);
  c.fillStyle = '#136353';
  c.fillText('N', 145, 47);
  c.restore();
}
