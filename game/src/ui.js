// Harbor Derby: everything the player reads. One job: scoreboard, banners,
// commentary, power meter, confetti, ball rendering and the menu overlays.

import {
  CANVAS_W, CANVAS_H, BALL_R, TEAMS, clamp,
  pitchLeft, pitchRight, pitchTop, pitchBottom, pitchCenterY,
} from './config.js';

// --- Ball -------------------------------------------------------------------

export function drawBall(ctx, ball) {
  const shadowScale = clamp(1 - ball.z / 260, 0.35, 1);
  // Shadow stays on the ground; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_R * 0.9, BALL_R * shadowScale, BALL_R * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - ball.z;
  // Speed trail: a fading line behind a fast ball so it reads at speed.
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - (ball.vx / sp) * 26, by - (ball.vy / sp) * 26);
    ctx.stroke();
  }
  // White ball with dark patches, like a classic soccer ball.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_R - 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx - 2, by - 1, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 4, by + 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 1, by - 5, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

// --- Scoreboard (drawn on canvas, visible in every screenshot) --------------

export function drawScoreboard(ctx, match) {
  const w = 460;
  const h = 68;
  const x = (CANVAS_W - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(10,14,24,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px Verdana, sans-serif';
  // Home (crimson) on the left.
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.textAlign = 'right';
  ctx.fillText('CRIMSON', x + 132, y + 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.scoreHome} - ${match.scoreAway}`, x + w / 2, y + 23);
  // Away (navy) on the right.
  ctx.fillStyle = '#7fb3ff';
  ctx.font = 'bold 19px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NAVY', x + w - 132, y + 22);

  // Clock + half, on a second row inside the board.
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  const clock = match.phase === 'full' ? 'FULL TIME' : `${match.clockString()}  ${match.halfLabel()}`;
  ctx.fillText(clock, x + w / 2, y + 52);
}

// --- Shot power meter ---------------------------------------------------------

export function drawPowerBar(ctx, game) {
  if (!game.charging) return;
  const p = game.controlled;
  if (!p) return;
  const w = 64;
  const h = 9;
  const x = p.x - w / 2;
  const y = p.y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 4);
  ctx.fill();
  const power = game.shotPower;
  ctx.fillStyle = power < 0.45 ? '#06d6a0' : power < 0.75 ? '#ffd166' : '#ef476f';
  ctx.fillRect(x, y, w * power, h);
}

// --- Goal banner + confetti ---------------------------------------------------

export function drawGoalBanner(ctx, match, time) {
  if (match.phase !== 'goal') return;
  const scorer = TEAMS[match.lastGoalScorer];
  const pulse = 1 + Math.sin(time * 6) * 0.04;
  ctx.save();
  ctx.translate(CANVAS_W / 2, 190);
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px Verdana, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = scorer.shirt;
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 24px Verdana, sans-serif';
  ctx.lineWidth = 6;
  ctx.strokeText(`${scorer.name} make it ${match.scoreLine()}`, 0, 52);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${scorer.name} make it ${match.scoreLine()}`, 0, 52);
  ctx.restore();
}

export function drawConfetti(ctx, particles) {
  for (const pt of particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
    ctx.restore();
  }
}

// --- DOM overlays ---------------------------------------------------------------

function setVisible(el, visible) {
  if (el) el.style.display = visible ? 'flex' : 'none';
}

// Menu, half-time, full-time and pause overlays. The game state decides which shows.
export function syncOverlays(game) {
  const m = game.match;
  const paused = game.paused;
  setVisible(game.el.menu, m.phase === 'menu' && !paused);
  setVisible(game.el.half, m.phase === 'half' && !paused);
  setVisible(game.el.full, m.phase === 'full' && !paused);
  setVisible(game.el.pause, paused && (m.phase === 'play' || m.phase === 'goal' || m.phase === 'setpiece'));
  if (m.phase === 'half') {
    game.el.halfScore.textContent = `${TEAMS.home.name} ${m.scoreLine()} ${TEAMS.away.name}`;
  }
  if (m.phase === 'full') {
    const winner = m.scoreHome > m.scoreAway ? TEAMS.home.name : m.scoreAway > m.scoreHome ? TEAMS.away.name : 'Nobody';
    game.el.fullTitle.textContent = m.scoreHome === m.scoreAway ? 'FULL TIME - DRAW!' : `FULL TIME - ${winner.toUpperCase()} WIN!`;
    game.el.fullScore.textContent = `${TEAMS.home.name} ${m.scoreLine()} ${TEAMS.away.name}`;
  }
}

// Commentary ticker: latest event big, older ones small.
export function syncCommentary(game) {
  const latest = game.match.events[0];
  if (latest) {
    game.el.commentary.textContent = `${latest.at}  ${latest.text}`;
    game.el.commentary.classList.add('hot');
  }
  game.el.eventList.innerHTML = game.match.events
    .map((e) => `<div>${e.at} &nbsp;${escapeHtml(e.text)}</div>`)
    .join('');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Bottom hint bar: controls + stamina of the controlled player.
export function syncHintBar(game) {
  const p = game.controlled;
  if (!p) return;
  game.el.staminaFill.style.width = `${Math.round(p.stamina)}%`;
  game.el.staminaFill.style.background = p.stamina < 25 ? '#ef476f' : '#06d6a0';
  game.el.hint.textContent = p.isGK
    ? 'You are the keeper - arrows/WASD to move, X to clear, Tab to switch'
    : 'Arrows/WASD move - X pass / tackle - hold C shoot - Shift sprint - Tab switch - P pause';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
