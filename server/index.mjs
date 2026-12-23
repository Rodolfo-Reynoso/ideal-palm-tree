import { createGameServer } from './game-server.mjs';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8080);
const maxPlayers = Number(process.env.MAX_PLAYERS || 32);
const dbPath = process.env.JOHN_PONG_DB || 'data/players.sqlite';
const server = createGameServer({ maxPlayers, dbPath });
server.listen(port, host, () => {
  console.log(`John Pong listening on http://${host}:${server.address().port}`);
});
