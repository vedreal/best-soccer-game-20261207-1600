# Harbor Derby - test log

Headless play-test (Playwright + cached Chromium, `tools/playtest.mjs`,
2026-12-07 ~23:20 WIB). All checks run against the game served from `game/`
on localhost.

## Play-test results

- Page loads with zero console errors and zero failed requests.
- Menu shows; Kick Off starts the match, clock runs (00:17 after ~1s).
- Movement: holding D/W moves the controlled forward upfield
  (ball 646,360 -> 908,238).
- Pass: pressing X passes to a teammate (Leo -> Kai); control auto-switches
  to the receiver. An earlier build failed this (pass re-trapped by the
  passer); fixed with pass protection + noTrap in `ball.js`.
- Shot: holding C charges, releasing fires; a charged shot from the edge of
  the box scored (0-0 -> 1-0, phase `goal`, GOAL! banner + confetti).
  An earlier build failed this (goal judged only 30px past the line, after
  the rising ball had cleared the bar); fixed to judge at the line in `ball.js`.
- Forced goal through the real ball path: ball placed in the mouth moving
  right -> goal detected (1-0 -> 2-0).
- Clock fast-forward to 90:00 -> phase `full`, full-time overlay visible,
  score kept.
- Restart from the full-time screen resets to 0-0, phase `play`.
- Pause (P) shows the pause overlay; P again resumes.
- Full match flow verified: menu -> play -> goal -> play -> full -> play again.

## Determinism

`MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts` then again to `/tmp/out2`:
`diff -r` reports no differences. dossier.json 578,347 bytes in both runs.

## Screenshots

`tools/shots.mjs` renders `shots.json` at 1280x720, JPEG quality 82.
All four verified by viewing: 1-play (cover), 2-start, 3-goal, 4-end.
Sizes: 104,823 / 85,802 / 117,147 / 71,943 bytes, all under the 256 KiB cap.
