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
  const first = await openGame();
  await checkWarmupAndPause(first);
  await checkSmallScreens(first);
  const second = await openGame();
  await checkHandoff(first, second);
  assert.deepEqual(errors, []);
  console.log('Browser checks passed for solo play, small screens and drop-in multiplayer.');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}

async function openGame() {
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return page;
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
  const context = document.querySelector('canvas').getContext('2d');
  const strip = context.getImageData(26, 0, 1, 650).data;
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

async function checkSmallScreens(page) {
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(viewport);
    await page.click('#choose-free');
    await page.locator('.option').filter({ hasText: 'All powers' }).click();
    await page.click('#primary');
    for (const selector of ['canvas', '#pause', '#leave', '#swing']) {
      const item = page.locator(selector);
      await item.waitFor();
      const box = await item.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, selector + ' outside screen width');
      assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, selector + ' outside screen height');
    }
    await page.click('#leave');
  }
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
}
