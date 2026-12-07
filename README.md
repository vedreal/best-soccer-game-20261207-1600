# Harbor Derby

[![Make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/vedreal/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/vedreal/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)

A complete 5-a-side soccer game for the make.fun best-soccer-game bounty.
Crimson Comets (you, red) vs Navy Sharks (AI, navy) under the lights: two
45-minute halves, passing, tackling, sprinting with stamina, charged shots
that rise, diving goalkeepers, throw-ins, corners, goal kicks, goal
celebrations with confetti and a roaring crowd, and a full-time result screen.

## Play

Serve `game/` with any static server and open `game/index.html` in a desktop
browser. No network requests, no build step, all sounds synthesized with
WebAudio.

- Move: Arrow keys or WASD
- Pass: X or J, or click the pitch to pass there
- Shoot: hold C or K to charge, release to fire (shots rise with power)
- Tackle: X when you do not have the ball
- Sprint: hold Shift (drains stamina, shown in the bottom bar)
- Switch player: Tab or Q (auto-switches to the nearest player on turnovers)
- Pause: P, Mute: M

## Layout

- `game/index.html` - page, menus and HUD shell
- `game/src/main.js` - boot, game object and the frame loop
- `game/src/config.js` - constants, pitch geometry, teams, seeded RNG
- `game/src/pitch.js` - stadium, stands, crowd and pitch markings
- `game/src/players.js` - teams, movement, AI, tackling, switching, stamina
- `game/src/ball.js` - ball physics, dribbling, goals, out of bounds
- `game/src/match.js` - clock, score, halves, kick-offs, set pieces, events
- `game/src/input.js` - keyboard and mouse
- `game/src/audio.js` - WebAudio synth: kicks, whistle, crowd, goal jingle
- `game/src/ui.js` - scoreboard, banners, commentary, overlays
- `game/src/shots.js` - deterministic screenshot setups (`?shot=play|start|goal|end&seed=1`)
- `main.ts` - entrypoint: copies `game/` and `screenshots/` to `/output`
  (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`
- `vendor/makefun-game.ts` - the kit's dossier library, unchanged

## Screenshots

Real renders of the game's own code (see `shots.json` for the queries):

1. `1-play.jpg` - mid-match action, Comets attacking the Sharks' goal
2. `2-start.jpg` - menu over the lined-up teams
3. `3-goal.jpg` - goal celebration with confetti
4. `4-end.jpg` - full-time result screen

## License

MIT. See `LICENSE`.
