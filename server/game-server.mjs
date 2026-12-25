import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { applyControls, createCourts, JoinError, snapshot } from './courts.mjs';
import { createRecords } from './records.mjs';

const maxBody = 256;
const maxInputsPerSecond = 50;
const maxSilence = 12_000;
const maxIdle = 120_000;

export function createGameServer({ maxPlayers = 32, random = Math.random, dbPath = ':memory:' } = {}) {
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 256) {
    throw new Error('MAX_PLAYERS must be a whole number from 2 to 256.');
  }
  const records = createRecords({ path: dbPath });
  const courts = createCourts({ random, records });
  const sessions = new Map();
  const server = createServer({ requestTimeout: 10_000 }, (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const path = request.url.split('?')[0];
    if (path === '/api/online/records') {
      if (request.method !== 'GET') return response.writeHead(405).end();
      if (!isSameOrigin(request.headers)) return response.writeHead(403).end();
      try {
        const playerId = records.identify(request, response);
        sendJson(response, 200, records.get(playerId));
      } catch (error) {
        console.error('Unable to read player records', error.code);
        sendJson(response, 503, { error: 'Records are unavailable. Please try again later.' });
      }
      return;
    }
    if (path === '/api/online/join' || path === '/api/online/input') {
      readControls(request, response, data => {
        if (path === '/api/online/join') join(request, response, data);
        else receiveInput(response, data);
      });
      return;
    }
    if (request.method === 'GET' || request.method === 'HEAD') serveAsset(path, response);
    else response.writeHead(405).end();
  });

  function join(request, response, profile) {
    if (sessions.size >= maxPlayers) return sendJson(response, 503, { error: 'Courts are full. Try again shortly.' });
    let player;
    try {
      const playerId = records.identify(request, response);
      player = courts.join(profile, playerId);
    } catch (error) {
      if (error instanceof JoinError) return sendJson(response, error.status, { error: error.message });
      console.error('Unable to join court', error.code);
      return sendJson(response, 503, { error: 'Courts are unavailable. Try again later.' });
    }
    const id = randomUUID();
    const now = performance.now();
    const session = {
      player, response, sequence: 0, sent: {},
      lastInput: now, lastAction: now, windowStart: now, count: 0
    };
    sessions.set(id, session);
    response.once('close', () => {
      sessions.delete(id);
      courts.leave(session.player);
    });
    response.writeHead(200, {
      'Content-Type': 'application/x-ndjson',
      'X-Accel-Buffering': 'no'
    });
    // The bearer token stays in the join response and input bodies, never a URL.
    sendFrame(response, { id });
    publishState(session);
  }

  function receiveInput(response, { id, sequence, intent, dash = 0, ability = false }) {
    const session = sessions.get(id);
    if (!session) return response.writeHead(410).end();
    const now = performance.now();
    if (now - session.windowStart >= 1000) {
      session.windowStart = now;
      session.count = 0;
    }
    if (++session.count > maxInputsPerSecond) return response.writeHead(429).end();
    const directions = [-1, 0, 1];
    if (!Number.isSafeInteger(sequence) || sequence < 1 ||
        !directions.includes(intent) || !directions.includes(dash) || typeof ability !== 'boolean') {
      return response.writeHead(400).end();
    }
    // Input requests may arrive out of order. A late keydown must not undo a release.
    if (sequence > session.sequence) {
      session.sequence = sequence;
      session.lastInput = now;
      if (intent !== session.player.intent || dash || ability) session.lastAction = now;
      applyControls(session.player, intent, dash, ability);
    }
    response.writeHead(204).end();
  }

  let lastTick = performance.now();
  let publish = false;
  function tick() {
    const now = performance.now();
    courts.advance((now - lastTick) / 1000);
    lastTick = now;
    publish = !publish;
    if (!publish) return;
    for (const session of sessions.values()) {
      const { player, response, lastInput, lastAction } = session;
      if (now - lastInput > maxSilence) {
        response.destroy();
        continue;
      }
      if (now - lastAction > maxIdle) {
        response.end();
        continue;
      }
      if (now - lastInput > 1000) player.intent = 0;
      // Drop obsolete frames instead of queuing a delayed replay for a slow client.
      if (!response.writableNeedDrain) publishState(session);
    }
  }

  const clock = setInterval(tick, 20);
  clock.unref();
  server.on('close', () => {
    clearInterval(clock);
    records.close();
  });
  server.maxConnections = maxPlayers * 5;
  return server;
}

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(body);
}

function sendFrame(response, frame) {
  response.write(JSON.stringify(frame) + '\n');
}

// The stream is ordered and reliable, so unchanged court geometry, scores, and
// power timers only need to be sent once. Rejoining starts a fresh baseline.
function publishState({ response, player, sent }) {
  sendFrame(response, changedFields(snapshot(player), sent));
}

function changedFields(current, sent) {
  const patch = {};
  for (const key of Object.keys(current)) {
    const value = current[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const changes = changedFields(value, sent[key] ??= {});
      if (Object.keys(changes).length) patch[key] = changes;
    } else if (sent[key] !== value || Array.isArray(value)) {
      sent[key] = value;
      patch[key] = value;
    }
  }
  return patch;
}

function readControls(request, response, handle) {
  if (request.method !== 'POST') return response.writeHead(405).end();
  if (!isSameOrigin(request.headers)) return response.writeHead(403).end();
  if (request.headers['content-type'] !== 'application/json') return response.writeHead(415).end();
  const length = Number(request.headers['content-length']);
  if (!Number.isInteger(length) || length > maxBody) return response.writeHead(413).end();

  let body = '';
  request.setEncoding('utf8');
  request.on('data', chunk => { body += chunk; });
  request.on('end', () => {
    if (response.destroyed) return;
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return response.writeHead(400).end();
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return response.writeHead(400).end();
    handle(data);
  });
}

function isSameOrigin(headers) {
  const site = headers['sec-fetch-site'];
  if (site && site !== 'same-origin') return false;
  const { host, origin } = headers;
  return !origin || origin === `https://${host}` || origin === `http://${host}`;
}

const assetTypes = new Map(Object.entries({
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css',
  svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp',
  woff2: 'font/woff2', woff: 'font/woff', mp3: 'audio/mpeg', ogg: 'audio/ogg'
}));

async function serveAsset(path, response) {
  const file = path === '/' ? 'index.html' : path.slice(1);
  const type = assetTypes.get(file.split('.').at(-1));
  if (!type || !/^[\w-][\w./-]*$/.test(file) || file.includes('..')) {
    return response.writeHead(404).end();
  }
  try {
    const data = await readFile(new URL('../dist/' + file, import.meta.url));
    const fingerprinted = /^[0-9a-f]{20}\.(js|woff2?|mp3)$/.test(file);
    const cache = fingerprinted ? 'public, max-age=31536000, immutable' : 'no-cache';
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache }).end(data);
  } catch {
    response.writeHead(404).end();
  }
}
