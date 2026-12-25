# John Pong

[Play John Pong](https://johnpong.boredpotatoe.com/)

N has left three spaces after J’s name in the court book. **Begin story** to find out why. Six playable chapters lead from a first serve to a night shift, a ball in the mail and a return to Court One. Free Play and online courts are available from the cover.

## Story, type and music

Choose **Sans** (Archivo Black and Space Grotesk), **Serif** (Fraunces) or **Mono** (JetBrains Mono) on the cover. Each choice changes the lettering in the scenes and the playable strokes in Story and Letter practice. A serif can catch a ball. The game draws the characters, scenery and motion with type and canvas code.

The original score *Room for One More* was created with Sound. Its four movements start in Chapters 1, 2, 4 and 6. The music starts when you enter Story, dips during rallies and fades down on pause. The music note toggles the score. The speaker mutes all sound.

The browser keeps chapter wins, difficulty, typeface and audio settings when storage is available. **Continue story** returns to the last unread victory scene if you leave after a new win. **Chapters** lets you replay earlier scenes without losing your place.

## Play

| Chapter | Goal |
| --- | --- |
| J vs N | Move once and return a practice ball. Beat N to two points. Three hits break the gold block and give the last returning paddle 50% more height for 15 seconds. |
| JoB | Turn J sideways and clear all eight parcels before losing your last ball. |
| JoY | Beat Y to two. Swing just before a return for a smash. Hit the opponent or pass them to score. Hit the top or bottom first and they score. |
| OH⁻ | Hit O or H three times to erase the minus sign. O shoots wide and H drops the ball straight down. |
| JoN | Beat N to two by following the solid ball. Hollow copies never score. |
| JohN | Win three points with growth, a giant ball, decoys and swings. Spin is optional. |

In Story mode and Free Play → Letter practice, the ball has to touch a stroke of the letter. J’s hook scoops the ball upward, the upright drives it across and the cap chops it down. N crosses lanes. Y’s fork hits high and the stem hits low. Look for the name of the return at contact. A shot trapped between strokes can rebound through the opening it came in through.

In **Letter practice**, choose any of the 27 letters and switch between **Left** and **Right**. The letter stays upright and the three dotted paths show how that side returns high, middle and low hits. Try a low shot at L. On the left, the foot kicks it up. On the right, the upright sends it slightly down. Try O for comparison. Its round rim plays the same on either side. You can add a power on either side. The other Free Play rules and online courts keep their standard paddles.

Move with W/S or the up/down arrows. Double-tap a direction or hold it and press Shift to dash. The burst costs one second of half-speed recovery. Space swings on the courts that allow it. In JoB and OH⁻ use A/D or left/right. The middle of the sideways J aims at a target, the cap banks left and the right hook curls the ball back. Dragging on the court or using the touch controls also works.

In Chapter 6 and Free Play → All powers, J and N stay upright unless you press **E** or tap **Spin** after the serve. Both letters rotate for four seconds or until the point ends. You can use Spin once per rally. Free Play → Spin cycle still rotates both letters automatically for the first 12 seconds of each rally. T’s Tilt affects only the rival.

Press Enter to advance dialogue and P or Escape to pause a solo match. Losing lets you retry the chapter. Wins unlock the next chapter. Use Chapters to replay earlier ones. Free Play offers seven rules and Letter practice. It leaves story progress alone. Add `?debug` to see measured ball velocity.

## Play online

- **Quick Play** starts you against a bot if a public seat is empty. A new challenger takes the bot’s place between points. Both screens introduce the players for two seconds and the human match starts at 0–0. A third player finds a different court. A bot fills in when someone leaves.
- **Create room** gives you a private court. Copy the invite link or share the eight-character code. Anyone with it can fill an open seat. The room closes when the last person leaves. A bot plays while you wait.
- **Pick your player** with an optional nickname up to 16 characters. Choose a first or last initial or select any of A–Z and Ñ. The guest defaults are J on the left and N on the right. The court labels your side even when both players use the same letter.
- **Use a power** with E or the Power button once per rally after the serve. Some moves act immediately. An armed move fires on your next return. Try all 27 provisional moves in Free Play → Letter practice. The gold block works separately.
- **Leaderboard** shows your Quick Play record, the public top 10 and your separate private totals. Both players must move and finish a first-to-two match using separate browser profiles. Public rankings sort by wins, best streak and point difference. Use an alias because your last ranked nickname and letter are public. The server recognizes this browser with a signed one-year cookie. Clearing it or changing devices starts a separate record.

## Run locally

Use Node.js 24 and npm. From the project root run the following commands.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:8080. Start builds the production client and serves both static files and online courts. Configure the server with HOST, PORT, MAX_PLAYERS (default 32) and JOHN_PONG_DB (default `data/players.sqlite`). Use a writable persistent location outside the web root. Tests use isolated databases. For development, leave this server running and start `npm run dev` in a second terminal. The development client on port 8081 proxies online requests to port 8080.

`npm run test:browser` needs Chrome installed or a supported Playwright browser channel set with BROWSER_CHANNEL. It builds the game and checks slow starts, failed downloads, repeat visits, the canvas, story controls, small layouts and two browser sessions against a temporary loopback server.

## Design and deployment

- Chapter definitions and Free Play rules live in `src/js/game/story.mjs`. The campaign in `intro.mjs` chooses a court, pauses for dialogue and handles retries and clears.
- `match.mjs` controls the rally. `powers.mjs` manages timed abilities and `opponent.mjs` samples the ball at difficulty-dependent intervals. `arcade.mjs` drives the parcel and boss encounters.
- `alphabet-strokes.mjs` and `paddle-typefaces.mjs` define the three alphabets. `letter-shapes.mjs` positions the strokes and tests the ball against them. `letter-art.mjs` draws those strokes. Tune passive shots and hints in `letter-rebounds.mjs`. The picker previews them by running the match simulation.
- `story-art.mjs` draws the cover, chapter scenes and court book. `story-score.mjs` loads the recording on demand and crossfades between movements.
- `render.mjs` draws the game. `interface.mjs` supplies the menu and scene content. `index.js` connects browser controls, sound, progress and network sessions.
- `letters.mjs` defines the picker descriptions and implements the letter abilities. `roster.mjs` shares nickname and initial rules with the server. `lobby.mjs` handles entry and standings. `court-display.mjs` presents invites, powers and challengers.
- `server/courts.mjs` pairs players, runs the simulation and starts automatic rematches after three seconds. The server streams updates and releases seats after two minutes without control changes. `server/records.mjs` writes both sides of each completed human match together in SQLite.
- `npm run build` produces the static files in `dist/`. To host online play, keep `server/` and `src/js/game/` alongside that directory and run `npm run serve` or `node server/index.mjs`. Only the contents of `dist/` belong in the web root.
- The first frame lives in `src/template.html` so the browser can draw it before downloading the game. Request the game script before the cover fonts. Revalidate the HTML on each visit and cache files with content hashes for a year. Keep the previous release’s assets available during a switch so an in-flight page can finish loading.
- The example systemd and Nginx files in `deploy/` use a release symlink at `/opt/johnpong/current`, a separate Node runtime, and an existing HTTPS certificate. Forward the original Host and X-Forwarded-Proto headers and disable buffering on online requests. The service stores player records and the cookie signing key in `/var/lib/johnpong/players.sqlite` across releases. Restart the service when switching releases. Active matches are in memory and will end on restart.
