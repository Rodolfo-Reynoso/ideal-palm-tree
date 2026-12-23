import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { alphabet, isNickname } from '../src/js/game/roster.mjs';
import { createIdentity } from './stats-identity.mjs';

const columns = 'name, letter, wins, losses, wins + losses AS played, pointsFor, pointsAgainst, streak, bestStreak';
const leaderboardOrder = 'wins DESC, bestStreak DESC, pointsFor - pointsAgainst DESC, playerId DESC';

export function createRecords({ path = ':memory:' } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  const identify = createIdentity(db);
  prepareBoards(db);
  const get = readBoards(db);
  const finish = recordMatches(db);
  return { identify, get, finish, close: () => db.close() };
}

function prepareBoards(db) {
  // Keep each profile in its own pool so a private nickname cannot become public.
  db.exec(`
    CREATE TABLE IF NOT EXISTS results (
      pool TEXT NOT NULL CHECK (pool IN ('quick', 'private')),
      playerId TEXT NOT NULL,
      name TEXT NOT NULL,
      letter TEXT NOT NULL,
      wins INTEGER NOT NULL,
      losses INTEGER NOT NULL,
      pointsFor INTEGER NOT NULL,
      pointsAgainst INTEGER NOT NULL,
      streak INTEGER NOT NULL,
      bestStreak INTEGER NOT NULL,
      PRIMARY KEY (pool, playerId)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS standings ON results (pool, ${leaderboardOrder});
  `);
}

function readBoards(db) {
  const leaders = db.prepare(`
    SELECT ${columns} FROM results WHERE pool = 'quick'
    ORDER BY ${leaderboardOrder} LIMIT 10
  `);
  const profile = db.prepare(`
    SELECT ${columns} FROM results WHERE pool = ? AND playerId = ?
  `);
  const rank = db.prepare(`
    SELECT COUNT(*) + 1 AS place FROM results WHERE pool = 'quick'
    AND (wins, bestStreak, pointsFor - pointsAgainst, playerId) > (?, ?, ?, ?)
  `);

  return function get(playerId) {
    const me = profile.get('quick', playerId);
    const place = me ? rank.get(me.wins, me.bestStreak, me.pointsFor - me.pointsAgainst, playerId).place : null;
    const privateStats = profile.get('private', playerId);
    return {
      me: me ? { ...me, rank: place } : emptyRecord(),
      privateStats: privateStats ? { ...privateStats, rank: null } : emptyRecord(),
      leaders: leaders.all().map((row, index) => ({ ...row, rank: index + 1 })),
    };
  };
}

function emptyRecord() {
  return { name: '', letter: '', played: 0, wins: 0, losses: 0, pointsFor: 0,
    pointsAgainst: 0, streak: 0, bestStreak: 0, rank: null };
}

function isHuman(player) {
  if (!player || player.bot || player.waiting) return false;
  const { playerId, name, letter } = player;
  return typeof playerId === 'string' && /^[\w-]{43}$/.test(playerId) &&
    isNickname(name) && alphabet.includes(letter);
}

function isFinalScore(scores) {
  return (scores?.left === 2 && [0, 1].includes(scores.right)) ||
    (scores?.right === 2 && [0, 1].includes(scores.left));
}

function recordMatches(db) {
  // One SQLite statement commits both sides together, even if the server stops mid-write.
  const record = db.prepare(`
    INSERT INTO results (pool, playerId, name, letter, wins, losses, pointsFor, pointsAgainst, streak, bestStreak)
    VALUES (?, ?, ?, ?, 1, 0, 2, ?, 1, 1),
           (?, ?, ?, ?, 0, 1, ?, 2, 0, 0)
    ON CONFLICT (pool, playerId) DO UPDATE SET
      name = excluded.name,
      letter = excluded.letter,
      wins = wins + excluded.wins,
      losses = losses + excluded.losses,
      pointsFor = pointsFor + excluded.pointsFor,
      pointsAgainst = pointsAgainst + excluded.pointsAgainst,
      streak = CASE WHEN excluded.wins = 1 THEN streak + 1 ELSE 0 END,
      bestStreak = max(bestStreak, streak + excluded.wins)
  `);

  return function finish({ left, right, scores, privateRoom = false }) {
    if (!isHuman(left) || !isHuman(right) || left.playerId === right.playerId) return false;
    if (!isFinalScore(scores)) return false;

    const pool = privateRoom ? 'private' : 'quick';
    const [winner, loser] = scores.left === 2 ? [left, right] : [right, left];
    const loserScore = Math.min(scores.left, scores.right);
    try {
      record.run(pool, winner.playerId, winner.name, winner.letter, loserScore,
        pool, loser.playerId, loser.name, loser.letter, loserScore);
      return true;
    } catch (error) {
      // A storage failure must not terminate the simulation or interrupt other courts.
      console.error('John Pong could not save a completed match', error.code);
      return false;
    }
  };
}
