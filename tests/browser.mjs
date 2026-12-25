import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { createGameServer } from '../server/game-server.mjs';

const server = createGameServer({ random: () => 0.27 });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;

try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  await checkSlowStart();
  await checkFailedStart();
  await checkReturnVisit();
  await checkMobileSelection();
  const first = await openGame({ hasTouch: true });
  await checkWarmupAndPause(first);
  await checkLetterPreview(first);
  await checkRightPractice(first);
  await checkSmallScreens(first);
  await checkFinale();
  await checkStoryBookmark();
  const second = await openGame();
  await checkHandoff(first, second);
  await checkPrivateMatch(first, second);
  await checkRankedMatch(first, second);
  assert.deepEqual(errors, []);
  console.log('Browser checks passed for startup, touch gestures, solo play, optional spin, small screens, drop-in play, private invites, powers and standings.');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}

async function openGame(options) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function checkSlowStart() {
  const page = await browser.newPage({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' });
  const script = Promise.withResolvers();
  const fonts = Promise.withResolvers();
  await page.route('**/*.js', async route => { await script.promise; await route.continue(); });
  await page.route(/\.woff2?$/, async route => { await fonts.promise; await route.continue(); });
  await page.goto(url, { waitUntil: 'commit' });
  await page.locator('#menu').waitFor({ state: 'attached' });
  await checkLoadingFrame(page);

  script.resolve();
  await page.waitForFunction(() => document.fonts.status === 'loading' && document.documentElement.dataset.typeface);
  await checkLoadingFrame(page);
  fonts.resolve();
  await page.locator('#story').waitFor();
  assert.equal(await page.isVisible('#loading'), false);
  assert.equal(await page.evaluate(() => document.fonts.check('400 32px "Archivo Black"')), true);
  await page.click('#story');
  await page.locator('#skip').waitFor();
  await page.close();
}

async function checkLoadingFrame(page) {
  assert.equal(await page.isVisible('#loading svg'), true);
  assert.equal(await page.isVisible('#home'), false);
  assert.equal(await page.isVisible('#story'), false);
  assert.equal(await page.isVisible('#retry'), false);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(16, 23, 37)');
}

async function checkFailedStart() {
  const page = await browser.newPage();
  await page.route('**/*.js', route => route.abort(), { times: 1 });
  await page.goto(url);
  await page.locator('#retry').waitFor({ timeout: 3000 });
  assert.equal(await page.isVisible('#story'), false);
  await page.click('#retry');
  await page.locator('#story').waitFor();
  await page.close();
}

async function checkReturnVisit() {
  const page = await openGame();
  const entry = await page.goto(url);
  assert.equal(entry.headers()['cache-control'], 'no-cache');
  await page.locator('#story').waitFor();
  const assets = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(item => /\.(js|woff2?)$/.test(item.name))
    .map(item => ({ name: item.name, bytes: item.transferSize })));
  assert.ok(assets.some(asset => asset.name.endsWith('.js')));
  assert.ok(assets.some(asset => asset.name.endsWith('.woff2')));
  for (const asset of assets) assert.equal(asset.bytes, 0, asset.name + ' should be cached');
  await page.close();
}

async function checkMobileSelection() {
  const page = await openGame({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await checkGameText(page, '#excerpt');
  await page.tap('#choose-online');
  await page.fill('#nickname', 'Jo');
  await page.tap('#join-code');
  await page.fill('#invite-code', 'ABCDEFGH');
  for (const field of ['#nickname', '#invite-code']) {
    const editable = await page.locator(field).evaluate(input =>
      input.dispatchEvent(new Event('contextmenu', { bubbles: true, cancelable: true })));
    assert.ok(editable, 'Native paste should work in ' + field);
  }
  await page.click('#close');
  await page.tap('#story');
  await checkGameText(page, '#scene-copy');
  await page.tap('#skip');
  await page.tap('#primary');
  await checkGameText(page, '#chapter-title');
  await checkGameText(page, '#objective');

  const start = await paddleCenter(page);
  const court = await page.locator('.canvas').boundingBox();
  const x = court.x + court.width / 2;
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: court.y + court.height / 2 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: court.y - 5 }] });
  await page.waitForFunction(locatePaddle, start - 20);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await page.evaluate(() => window.getSelection().toString()), '');
  await page.close();
}

async function checkGameText(page, selector) {
  const label = page.locator(selector);
  const selection = await label.evaluate(element => getComputedStyle(element).userSelect);
  assert.equal(selection, 'none', selector);
  const box = await label.boundingBox();
  await page.mouse.move(box.x + 5, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.getSelection().toString()), '', selector);
}

async function checkWarmupAndPause(page) {
  await page.click('#chapters');
  assert.equal(await page.locator('.option:disabled').count(), 5);
  await page.keyboard.press('Escape');
  await page.click('#story');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Start practice' }).click();
  await page.locator('#pause').waitFor();
  const start = await paddleCenter(page);
  const hookPixels = await page.evaluate(() => {
    const c = document.querySelector('.canvas').getContext('2d');
    const colorAt = (x, y) => Array.from(c.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { stem: colorAt(82, 325), hook: colorAt(28, 349), opening: colorAt(28, 325) };
  });
  assert.deepEqual(hookPixels.stem, [255, 101, 74]);
  assert.deepEqual(hookPixels.hook, hookPixels.stem);
  assert.notDeepEqual(hookPixels.opening, hookPixels.stem);
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(locatePaddle, start - 10);
  await page.keyboard.up('ArrowUp');
  await page.locator('#scene-copy').filter({ hasText: /let.s count/ }).waitFor();
  await page.click('#primary');
  await page.click('#primary');
  await page.getByRole('button', { name: 'Start match' }).click();
  await page.locator('#pause').waitFor();
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.locator('#pause').waitFor();
  await page.click('#leave');
}

// Read the painted orange paddle. A moving ball or internal simulation value
// cannot satisfy the control check if the player sees a frozen court.
function locatePaddle(threshold) {
  const context = document.querySelector('.canvas').getContext('2d');
  // Read J's upright in Story and the edge of the standard online paddle.
  const x = document.querySelector('#game').classList.contains('networked') ? 20 : 82;
  const strip = context.getImageData(x, 0, 1, 650).data;
  const rows = [];
  for (let y = 0; y < 650; y++) {
    const r = y * 4;
    if (strip[r] === 255 && strip[r + 1] === 101 && strip[r + 2] === 74) rows.push(y);
  }
  if (rows.length < 70) return false;
  const center = (rows[0] + rows.at(-1)) / 2;
  return threshold == null ? center : center < threshold;
}

async function paddleCenter(page) {
  await page.waitForFunction(locatePaddle);
  return page.evaluate(locatePaddle);
}

async function checkLetterPreview(page) {
  await page.click('#choose-free');
  await page.getByRole('button', { name: /Letter practice/ }).click();
  const preview = page.locator('#bounce-preview');
  await preview.waitFor();
  const imageOfJ = await preview.evaluate(canvas => canvas.toDataURL());
  await page.locator('#roster').getByRole('button', { name: 'Y', exact: true }).click();
  assert.match(await page.textContent('#bounce-hint'), /fork/);
  assert.notEqual(await preview.evaluate(canvas => canvas.toDataURL()), imageOfJ);
  await page.click('#play-now');
  assert.match(await page.textContent('#scene-copy'), /fork/);
  await page.click('#primary');
  await page.locator('#power-touch:enabled').waitFor();
  await page.tap('#power-touch');
  await page.locator('#power-touch:disabled').filter({ hasText: 'Armed' }).waitFor();
  await page.click('#leave');
}

async function checkRightPractice(page) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('#choose-free');
  await page.getByRole('button', { name: /Letter practice/ }).click();
  await page.locator('#roster').getByRole('button', { name: 'J', exact: true }).tap();
  const preview = page.locator('#bounce-preview');
  const leftImage = await preview.evaluate(canvas => canvas.toDataURL());
  assert.match(await page.textContent('#bounce-hint'), /scoops/);
  const right = page.locator('#practice-side [data-side=right]');
  await right.tap();
  assert.equal(await right.getAttribute('aria-pressed'), 'true');
  assert.match(await page.textContent('#bounce-hint'), /tip flicks/);
  assert.notEqual(await preview.evaluate(canvas => canvas.toDataURL()), leftImage);
  await page.tap('#play-now');
  assert.equal(await page.textContent('#kicker'), 'You play on the right');
  assert.equal(await page.textContent('#scene-title'), 'N vs J');
  await page.tap('#primary');
  await page.keyboard.down('ArrowUp');
  // Only the mint J's upright can paint this spot above its starting position.
  await page.waitForFunction(() => {
    const context = document.querySelector('.canvas').getContext('2d');
    const [r, g, b] = context.getImageData(622, 246, 1, 1).data;
    return r === 100 && g === 220 && b === 205;
  });
  await page.keyboard.up('ArrowUp');
  await page.tap('#power-touch:enabled');
  await page.locator('#power-touch:disabled').filter({ hasText: 'Armed' }).waitFor();
  await page.click('#leave');
}

async function checkSmallScreens(page) {
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(viewport);
    await page.click('#choose-free');
    await page.locator('.option').filter({ hasText: 'All powers' }).click();
    await page.click('#primary');
    for (const selector of ['.canvas', '#pause', '#leave', '#swing', '#power-touch']) {
      const item = page.locator(selector);
      await item.waitFor();
      const box = await item.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, selector + ' outside screen width');
      assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, selector + ' outside screen height');
    }
    if (viewport.width === 320) {
      const spin = page.locator('#power-touch:enabled');
      await spin.waitFor();
      assert.equal(await spin.textContent(), 'Spin');
      const court = page.locator('.court');
      const before = await court.boundingBox();
      await spin.tap();
      await page.locator('#active-effects').filter({ hasText: /Spin [1-4]s/ }).waitFor();
      assert.deepEqual(await court.boundingBox(), before);
    }
    await page.click('#leave');
  }
}

async function checkFinale() {
  const page = await openGame();
  await page.evaluate(() => {
    localStorage.setItem('john-pong:campaign:1', JSON.stringify({ cleared: 5, sound: false }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continue story' }).click();
  await page.click('#skip');
  assert.equal(await page.textContent('#scene-title'), 'JohN');
  await page.click('#primary');
  await page.locator('#activate:enabled').waitFor();
  assert.equal(await page.textContent('#ability-name'), 'Spin');
  assert.doesNotMatch(await page.textContent('#active-effects'), /Spin/);
  await page.keyboard.press('e');
  await page.locator('#active-effects').filter({ hasText: /Spin [1-4]s/ }).waitFor();
  assert.equal(await page.isDisabled('#activate'), true);
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Restart' }).click();
  await page.click('#skip');
  await page.click('#primary');
  await page.locator('#activate:enabled').waitFor();
  assert.doesNotMatch(await page.textContent('#active-effects'), /Spin/);
  await page.click('#activate');
  await page.locator('#active-effects').filter({ hasText: /Spin [1-4]s/ }).waitFor();
  await page.close();
}

async function checkStoryBookmark() {
  const page = await openGame({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  assert.equal(await page.textContent('#menu-footer .credit'), 'Inspired by Thomas Was Alone');
  await page.click('[data-face=serif]');
  await page.click('#music');
  await page.evaluate(() => {
    const key = 'john-pong:campaign:1';
    const preferences = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...preferences, cleared: 6, pendingWin: 5 }));
  });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.getAttribute('[data-face=serif]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#music', 'aria-pressed'), 'false');
  assert.equal(await page.getAttribute('#audio', 'aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Continue story' }).click();
  await page.click('#primary');
  await page.click('#primary');
  const readBook = () => page.locator('#stage').evaluate(canvas => canvas.toDataURL());
  const unsigned = await readBook();
  await page.getByRole('button', { name: 'Sign the book' }).click();
  assert.equal(await page.textContent('#scene-title'), 'JohN');
  assert.ok(await readBook() !== unsigned, 'The player’s name should appear in the book');
  await page.click('#primary');
  await page.click('#primary');
  await page.getByRole('button', { name: 'Close the book' }).click();
  await page.click('#primary');
  await page.reload();
  assert.equal(await page.textContent('#story span'), 'Replay story');
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('john-pong:campaign:1')));
  assert.equal(progress.cleared, 6);
  assert.equal(progress.pendingWin, undefined);
  await page.close();
}

async function checkHandoff(first, second) {
  for (const page of [first, second]) {
    await page.click('#choose-online');
    await page.getByRole('button', { name: /Join court/ }).click();
    await page.locator('#panel').waitFor({ state: 'hidden' });
  }
  await first.getByText('You are J', { exact: true }).waitFor();
  await second.getByText('You are N', { exact: true }).waitFor();
  await second.locator('#subtitle').filter({ hasText: /New challenger|Live match/ }).waitFor({ timeout: 20000 });
  await first.keyboard.down('w');
  await second.waitForFunction(locatePaddle, 300);
  await first.keyboard.up('w');
  await first.click('#leave');
  await second.locator('#subtitle').filter({ hasText: /waiting for a rival/ }).waitFor();
  await second.click('#leave');
}

async function hostPrivateCourt(host) {
  await host.click('#choose-online');
  assert.equal(await host.isVisible('#practice-side'), false);
  assert.equal(await host.locator('#roster button').count(), 27);
  await host.fill('#nickname', 'Mia Cruz');
  assert.equal(await host.textContent('#picked'), 'M');
  await host.click('#from-name');
  assert.equal(await host.textContent('#picked'), 'C');
  await host.locator('#roster').getByRole('button', { name: 'Ñ', exact: true }).click();
  assert.equal(await host.textContent('#power-title'), 'Tilde');
  await host.click('#host-room');
  await host.locator('#invitation').waitFor();
  const code = await host.textContent('#room-code');
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);

  // Exercise the selectable link shown when clipboard permission is denied.
  await host.context().grantPermissions([], { origin: url });
  await host.click('#copy-link');
  await host.locator('#link-text').waitFor();
  const link = await host.inputValue('#link-text');
  assert.equal(link, url + '/#room=' + code);
  return { code, link };
}

async function checkPrivateMatch(host, guest) {
  const { code, link } = await hostPrivateCourt(host);
  await guest.goto(link);
  await guest.locator('#invite-code').waitFor();
  assert.equal(await guest.inputValue('#invite-code'), code);
  await guest.fill('#nickname', 'Fay Vega');
  assert.equal(await guest.textContent('#power-title'), 'Fleet');
  await guest.getByRole('button', { name: 'Join private room' }).click();

  await Promise.all([host, guest].map(async page => {
    await page.locator('#entrance').waitFor({ timeout: 20000 });
    assert.equal(await page.textContent('#room-code'), code);
    assert.deepEqual(await page.locator('.entrant > *').allTextContents(),
      ['Ñ', 'Mia Cruz', 'Tilde', 'F', 'Fay Vega', 'Fleet']);
    await page.locator('#activate:disabled').waitFor({ state: 'attached' });
    await page.locator('#entrance').waitFor({ state: 'hidden' });
  }));

  await moveBothPlayers(host, guest);
  await host.locator('#power-touch:enabled').waitFor();
  await guest.locator('#activate:enabled').waitFor();
  await Promise.all([host.tap('#power-touch'), guest.keyboard.press('e')]);
  await host.locator('#power-touch:disabled').filter({ hasText: 'Armed' }).waitFor();
  await guest.locator('#power-key').filter({ hasText: /^\d+s$/ }).waitFor();
  await finishMatch(host, guest, 'Private result saved');

  await host.click('#rankings');
  await host.locator('#modal summary').filter({ hasText: /Private match stats · 1/ }).waitFor();
  await host.getByText(/No completed public matches yet/).waitFor();
  await host.click('#close');
}

async function checkRankedMatch(first, second) {
  for (const [page, name, letter] of [[first, 'Mia Cruz', 'Ñ'], [second, 'Fay Vega', 'F']]) {
    await page.click('#choose-online');
    assert.equal(await page.inputValue('#nickname'), name);
    assert.equal(await page.textContent('#picked'), letter);
    await page.click('#play-now');
    await page.locator('#panel').waitFor({ state: 'hidden' });
  }
  await first.locator('#chapter-number').filter({ hasText: 'Ranked' }).waitFor({ timeout: 20000 });
  await first.locator('#entrance').waitFor({ state: 'hidden' });
  await moveBothPlayers(first, second);
  await finishMatch(first, second, 'Ranked result saved');

  await second.click('#rankings');
  await second.locator('.leaders').waitFor();
  assert.deepEqual(await second.locator('.leaders tbody span').allTextContents(), ['Fay Vega', 'Mia Cruz']);
  assert.deepEqual(await second.locator('.leaders tbody b').allTextContents(), ['F', 'Ñ']);
  assert.deepEqual(await second.locator('.leaders tbody td:nth-child(3)').allTextContents(), ['1', '0']);
  assert.deepEqual(await second.locator('.leaders tbody td:nth-child(4)').allTextContents(), ['0', '1']);
  await second.click('#close');
}

// The seeded serve heads left. Both players move to the edges and let it pass.
async function moveBothPlayers(left, right) {
  await Promise.all([left.keyboard.down('ArrowUp'), right.keyboard.down('ArrowDown')]);
  await right.waitForFunction(locatePaddle, 300);
}

async function finishMatch(left, right, result) {
  await Promise.all([left, right].map(async page => {
    await page.locator('#active-effects').filter({ hasText: result }).waitFor({ timeout: 20000 });
    await page.keyboard.up(page === left ? 'ArrowUp' : 'ArrowDown');
    await page.click('#leave');
  }));
}
