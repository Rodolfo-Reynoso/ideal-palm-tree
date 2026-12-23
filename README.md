# ideal-palm-tree
John Pong

Vanilla JavaScript and Canvas 2D. No React, TypeScript, or multiplayer server.

## Run and verify

Use a current Node.js LTS release (Node 24 was used for verification).

```sh
npm ci
npm test
npm run build
npm start
```

The development server uses port 8080. Stop your own server with Ctrl+C.

## First encounter

J starts alone, N interrupts, and an unscored practice asks you to move and return
the ball once. A first-to-two match follows; win or lose, a short conversation
points toward JoB and ends the demo. Dialogue is experimental and lives in
`src/js/game/story.mjs`; no JoB level or later identity reveal is implemented.

Click a bubble/Continue or press Enter/Space to advance. Reading never advances
the simulation, and held advance keys cannot start a serve. W/S or Up/Down move J;
P/Escape pause or resume active play. Losing focus pauses and clears held keys.
Replay intro starts over; Skip to match and Free play bypass the lesson. Practice
misses cost no points and always offer another serve. Free play retains first-to-two
matches and has a Story intro button to return. Movement currently requires a keyboard.

The ball is a filled circle with matching circular contact checks. Every distinct
paddle, wall, or yellow-block impact adds 10 px/s; serves reset to 250. Three hits
break the yellow block and enlarge the last paddle to hit the ball for 15 seconds
of active game time. No boost is awarded if no paddle has hit the ball yet.

## Code map

- `src/js/index.js`: browser entry, scene UI, animation lifecycle.
- `src/js/game/intro.mjs`: experimental dialogue/practice/match/demo flow.
- `src/js/game/speech.mjs`: scaled speech-bubble placement.
- `src/js/game/match.mjs`: DOM-free state, scoring, collisions, bot, timed effects.
- `src/js/game/input.mjs`: held keys and focus handling.
- `src/js/game/render.mjs`: Canvas drawing; never mutates match state.
- `src/js/components/config.js`: fixed logical court size; CSS scales display.
- `tests/match.test.mjs`: Node tests for rules, transitions, input and rendering.
- `tests/intro.test.mjs`: story branches, practice, dialogue input, circle and bubble checks.

Controllers return a vertical intent from -1 to 1. Keyboard and bot controllers
share this interface; a remote controller can be added later. The local browser
still owns simulation today. Human takeover will need stable participant IDs,
server-authoritative simulation, and an explicit join/leave protocol.
