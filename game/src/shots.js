// Harbor Derby: deterministic screenshot setups. One job: put the game into a
// photogenic, reproducible state from a URL query (?shot=start|play|goal|end&seed=N)
// so screenshots are real renders of the game's own code, taken the same way twice.

import { mulberry32, pitchLeft, pitchRight, pitchTop, pitchBottom, pitchCenterX, pitchCenterY } from './config.js';
import { nearestOutfield } from './players.js';

// Returns the shot name, or null when the page was opened normally.
export function shotModeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
  return { shot, seed };
}

// Arrange the game for a screenshot, then flag readiness for the shot tool.
export function applyShotMode(game, mode) {
  const rnd = mulberry32(mode.seed * 7919 + 13);
  const m = game.match;
  const ball = game.ball;

  if (mode.shot === 'start') {
    // Menu over a settled pitch: teams lined up, ball at the centre spot.
    m.phase = 'menu';
    game.kickoffLineup();
    ball.resetCenter();
    game.setControlled(game.teams.home[3]);
    return;
  }

  if (mode.shot === 'play') {
    // Mid-match action: 1-0, second half, home attack building on the right goal.
    m.phase = 'play';
    m.scoreHome = 1;
    m.scoreAway = 0;
    m.half = 2;
    m.timeInHalf = 46; // 23 match minutes into the second half
    m.pushEvent('Crimson Comets lead 1-0, pressing for a second.');
    game.kickoffLineup();
    // Spread the teams across the attacking third, ball at the feet of the home forward.
    const fw = game.teams.home[4];
    fw.x = pitchRight() - 210;
    fw.y = pitchCenterY() - 40;
    ball.owner = fw;
    ball.dribbleWith(fw, 1, 0);
    game.setControlled(fw);
    const mf = game.teams.home[3];
    mf.x = pitchRight() - 380;
    mf.y = pitchCenterY() + 110;
    const df = game.teams.home[1];
    df.x = pitchCenterX() + 120;
    df.y = pitchCenterY() - 130;
    const opp = game.teams.away[2];
    opp.x = pitchRight() - 150;
    opp.y = pitchCenterY() + 30;
    const opp2 = game.teams.away[1];
    opp2.x = pitchRight() - 260;
    opp2.y = pitchCenterY() - 120;
    const gk = game.teams.away[0];
    gk.x = pitchRight() - 18;
    gk.y = pitchCenterY() + 24;
    return;
  }

  if (mode.shot === 'goal') {
    // Goal celebration frozen mid-confetti: 2-1, ball in the net, crowd up.
    m.phase = 'goal';
    m.phaseTimer = 2.4;
    m.scoreHome = 2;
    m.scoreAway = 1;
    m.half = 2;
    m.timeInHalf = 68;
    m.lastGoalScorer = 'home';
    m.goalFlash = 1;
    m.pushEvent('GOAL! Crimson Comets score! 2 - 1');
    game.kickoffLineup();
    ball.frozen = true;
    ball.x = pitchRight() + 14;
    ball.y = pitchCenterY();
    ball.z = 0;
    const fw = game.teams.home[4];
    fw.x = pitchRight() - 90;
    fw.y = pitchCenterY() - 60;
    game.setControlled(fw);
    // Burst of confetti already in the air.
    for (let i = 0; i < 90; i++) {
      game.confetti.push({
        x: pitchCenterX() + (rnd() - 0.5) * 700,
        y: 60 + rnd() * 320,
        vx: (rnd() - 0.5) * 40,
        vy: 40 + rnd() * 80,
        rot: rnd() * Math.PI,
        vr: (rnd() - 0.5) * 6,
        size: 6 + rnd() * 7,
        color: ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff'][Math.floor(rnd() * 5)],
      });
    }
    return;
  }

  if (mode.shot === 'end') {
    // Full-time screen over the final whistle: 3-2 to the Comets.
    m.phase = 'full';
    m.scoreHome = 3;
    m.scoreAway = 2;
    m.half = 2;
    m.timeInHalf = 90;
    m.pushEvent('Full time! Crimson Comets win 3 - 2.');
    game.kickoffLineup();
    ball.resetCenter();
    return;
  }
}
