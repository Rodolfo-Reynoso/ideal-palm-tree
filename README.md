# John Pong

[Play John Pong](https://johnpong.boredpotatoe.com/)

A letter called J is missing the rest of a name. Play six chapters, try a rule in Free Play, or join a live two-player court. Story wins, difficulty and sound settings stay in the current browser when local storage is available.

## Play

| Chapter | Goal |
| --- | --- |
| J vs N | Move once and return a practice ball. Beat N to two points. Three hits break the gold block and give the last returning paddle 50% more height for 15 seconds. |
| JoB | Break all eight parcels before losing your last ball. |
| JoY | Beat Y to two. Swing just before a return for a smash. Hit the opponent or pass them to score. Hit the top or bottom first and they score. |
| OH⁻ | Hit the moving boss three times to take away its minus sign. |
| JoN | Beat N to two by following the solid ball. Hollow copies never score. |
| JohN | Win three points with growth, spin, giant ball, decoys and swings in the same match. |

Move with W/S or the up/down arrows. Double-tap a direction or hold it and press Shift to dash. The burst costs one second of half-speed recovery. Space swings on the courts that allow it. In JoB and OH⁻ use A/D or left/right. A central hit aims at a target and an edge hit steers. Dragging on the court or using the touch controls also works.

Press Enter to advance dialogue and P or Escape to pause a solo match. Losing lets you retry the chapter. Wins unlock the next chapter. Use Chapters to replay earlier ones. Free Play offers seven rules and does not change story progress. Add `?debug` to see measured ball velocity.

## Run locally

Use Node.js 24 and npm. From the project root run the following commands.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:8080. Start builds the production client and serves both static files and online courts. The server accepts HOST, PORT and MAX_PLAYERS. For development, leave this server running and start `npm run dev` in a second terminal. The development client on port 8081 proxies online requests to port 8080.

`npm run test:browser` needs Chrome installed or a supported Playwright browser channel set with BROWSER_CHANNEL. It builds the game and checks the actual canvas, story controls, small layouts and two browser sessions against a temporary loopback server.

## Design and deployment

- Chapter definitions and Free Play rules live in `src/js/game/story.mjs`. The campaign in `intro.mjs` chooses a court, pauses for dialogue and handles retries and clears.
- `match.mjs` controls the rally. `powers.mjs` manages timed abilities and `opponent.mjs` samples the ball at difficulty-dependent intervals. `arcade.mjs` drives the parcel and boss encounters.
- `render.mjs` draws the game. `interface.mjs` supplies the menu and scene content. `index.js` connects browser controls, sound, progress and network sessions.
- `server/courts.mjs` pairs players. The first player faces a bot. A second joins on the next serve at 0–0. A third starts a separate court. Leaving returns the vacant seat to a bot. The server runs the simulation and streams updates. Matches are first to two with automatic rematches. Idle players leave after two minutes without control changes.
- `npm run build` produces the static files in `dist/`. To host online play, keep `server/` and `src/js/game/` alongside that directory and run `npm run serve` or `node server/index.mjs`. Only the contents of `dist/` belong in the web root.
- The example systemd and Nginx files in `deploy/` use a release symlink at `/opt/johnpong/current`, a separate Node runtime, and an existing HTTPS certificate. Keep the original Host header and disable buffering on online requests. Restart the service when switching releases. Active matches are in memory and will end on restart.
