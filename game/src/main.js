// Harbor Derby: boot and the main loop. One job: own the game object, wire the
// modules together, and run the frame loop. Playable with keyboard and mouse,
// offline, from static files only.

import { CANVAS_W, CANVAS_H, TEAMS, pitchCenterX, pitchCenterY } from './config.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { Ball } from './ball.js';
import { drawStands, drawPitch } from './pitch.js';
import { createTeams, updatePlayers, drawPlayer, nearestOutfield, resetPositions } from './players.js';
import { Match } from './match.js';
import { drawBall, drawScoreboard, drawPowerBar, drawGoalBanner, drawConfetti, syncOverlays, syncCommentary, syncHintBar } from './ui.js';
import { shotModeFromUrl, applyShotMode } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

class Game {
  constructor() {
    this.input = new Input(canvas);
    this.sfx = new SoundFX();
    this.ball = new Ball();
    this.teams = createTeams();
    this.match = new Match();
    this.controlled = null;
    this.charging = false;
    this.shotPower = 0;
    this.paused = false;
    this.confetti = [];
    this.time = 0;
    this.el = {
      menu: document.getElementById('menu'),
      half: document.getElementById('half'),
      full: document.getElementById('full'),
      pause: document.getElementById('pause'),
      halfScore: document.getElementById('half-score'),
      fullTitle: document.getElementById('full-title'),
      fullScore: document.getElementById('full-score'),
      commentary: document.getElementById('commentary'),
      eventList: document.getElementById('event-list'),
      staminaFill: document.getElementById('stamina-fill'),
      hint: document.getElementById('hint'),
    };
    this.wireButtons();
    this.kickoffLineup();
  }

  wireButtons() {
    const click = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => { this.sfx.ensure(); this.sfx.click(); fn(); });
    };
    click('btn-start', () => this.match.startMatch(this));
    click('btn-how', () => {
      document.getElementById('howto').style.display =
        document.getElementById('howto').style.display === 'none' ? 'block' : 'none';
    });
    click('btn-half', () => this.match.startSecondHalf(this));
    click('btn-again', () => this.match.startMatch(this));
    click('btn-resume', () => { this.paused = false; });
    click('btn-restart', () => { this.paused = false; this.match.startMatch(this); });
    click('btn-menu', () => { this.paused = false; this.toMenu(); });
    click('btn-mute', () => {
      const muted = this.sfx.toggleMute();
      document.getElementById('btn-mute').textContent = muted ? 'Sound: Off' : 'Sound: On';
    });
  }

  toMenu() {
    this.match.phase = 'menu';
    this.match.scoreHome = 0;
    this.match.scoreAway = 0;
    this.match.half = 1;
    this.match.timeInHalf = 0;
    this.match.events = [];
    this.kickoffLineup();
    this.ball.resetCenter();
  }

  kickoffLineup() {
    resetPositions(this.teams);
    this.setControlled(this.teams.home[3]);
  }

  setControlled(p) {
    for (const t of [...this.teams.home, ...this.teams.away]) t.controlled = false;
    this.controlled = p;
    if (p) p.controlled = true;
  }

  // Auto-switch: when our team wins the ball, control the nearest outfield player.
  autoSwitchTo(p) {
    if (this.match.phase !== 'play') return;
    this.setControlled(p);
  }

  switchPlayer() {
    const mates = this.teams.home.filter((p) => !p.isGK);
    if (!mates.length) return;
    mates.sort((a, b) => Math.hypot(a.x - this.ball.x, a.y - this.ball.y) - Math.hypot(b.x - this.ball.x, b.y - this.ball.y));
    const current = mates.indexOf(this.controlled);
    this.setControlled(mates[(current + 1) % mates.length]);
  }

  // Translate a gameplay moment into a commentary line.
  onEvent(e) {
    if (e.type === 'tackle') {
      this.match.pushEvent(`${e.player.name} wins it back with a crunching tackle!`);
    }
  }

  // --- Passing and shooting ---------------------------------------------------

  // Pass to the teammate best aligned with the move direction (or toward a point).
  requestPass(from) {
    const mates = this.teams.home.filter((p) => p !== from && !p.isGK);
    const mv = this.input.moveVector();
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      let score = -d * 0.4;
      if (mv.x !== 0 || mv.y !== 0) score += ((dx * mv.x + dy * mv.y) / d) * 220;
      // Prefer a forward pass.
      score += (mate.x - from.x) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best) this.passBall(from, best.x + (best.vx * 0.25), best.y + (best.vy * 0.25));
  }

  passBall(from, tx, ty) {
    const d = Math.max(60, Math.hypot(tx - from.x, ty - from.y));
    const speed = Math.min(560, 300 + d * 0.55);
    this.ball.kickToward(tx, ty, speed, 0, from.team, from);
    this.sfx.pass();
    this.match.pushEvent(`${from.name} passes.`);
  }

  shotChargeStart(player) {
    if (this.ball.owner !== player) return;
    this.charging = true;
    this.shotPower = 0.12;
  }

  shotChargeTick(dt) {
    this.shotPower = Math.min(1, this.shotPower + dt * 1.25);
  }

  shotRelease(player) {
    if (!this.charging) return;
    this.charging = false;
    if (this.ball.owner !== player) return;
    const team = player.team === 'home' ? TEAMS.home : TEAMS.away;
    const goalX = team.attacksRight ? 1210 : 70;
    const mv = this.input.moveVector();
    const aimY = pitchCenterY() + mv.y * 60 + (player.y > pitchCenterY() ? -30 : 30);
    this.shootBall(player, goalX, aimY, this.shotPower);
  }

  shootBall(player, tx, ty, power) {
    const speed = 400 + power * 480;
    const lift = 40 + power * 300;
    this.ball.kickToward(tx, ty, speed, lift, player.team, player);
    this.sfx.kick(power);
    this.match.pushEvent(`${player.name} shoots!`);
  }

  spawnConfetti() {
    const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff', '#f78c6b'];
    for (let i = 0; i < 160; i++) {
      this.confetti.push({
        x: pitchCenterX() + (Math.random() - 0.5) * 800,
        y: 40 + Math.random() * 200,
        vx: (Math.random() - 0.5) * 60,
        vy: 50 + Math.random() * 110,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 8,
        size: 6 + Math.random() * 8,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  // --- Ball events from ball.js -------------------------------------------------

  handleBallEvent(ev) {
    if (ev.type === 'bounce') {
      this.sfx.bounce(ev.strength);
      return;
    }
    if (ev.type === 'goal') {
      this.match.onGoal(this, ev.team);
      return;
    }
    if (ev.type === 'touchline') {
      // Only when the ball is loose and moving out; the ball is clamped at the line.
      if (!this.ball.owner) this.match.onTouchline(this, ev.side);
      return;
    }
    if (ev.type === 'behind') {
      if (!this.ball.owner) this.match.onBehind(this, ev.side);
    }
  }

  // --- Frame --------------------------------------------------------------------

  update(dt) {
    this.time += dt;
    // Confetti always falls, even during celebrations.
    for (const pt of this.confetti) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vr * dt;
    }
    this.confetti = this.confetti.filter((pt) => pt.y < CANVAS_H + 20);

    // Pause toggles any time during a match.
    if (this.input.wasPressed('p', 'Escape') &&
        (this.match.phase === 'play' || this.match.phase === 'goal' || this.match.phase === 'setpiece' || this.paused)) {
      this.paused = !this.paused;
    }
    if (this.input.wasPressed('m')) {
      const muted = this.sfx.toggleMute();
      document.getElementById('btn-mute').textContent = muted ? 'Sound: Off' : 'Sound: On';
    }

    if (this.paused) return;
    this.match.update(this, dt);
    if (this.match.phase === 'play') {
      updatePlayers(this, dt);
      this.ball.update(dt, (ev) => this.handleBallEvent(ev));
      // Auto-switch when the other team takes the ball and we have no carrier.
      if (this.ball.owner && this.ball.owner.team === 'home' && this.controlled !== this.ball.owner) {
        // Keep control with the carrier when we win it back.
        this.setControlled(this.ball.owner);
      }
    } else if (this.match.phase === 'goal') {
      // Players jog toward the scorer during the celebration.
      for (const p of this.teams.home) {
        if (this.match.lastGoalScorer === 'home' && p.role === 'FW') {
          p.x += Math.sin(this.time * 3) * 12 * dt;
          p.y += Math.cos(this.time * 3) * 8 * dt;
        }
      }
    }
  }

  render() {
    const excitement = this.match.goalFlash;
    drawStands(ctx, excitement, this.time);
    drawPitch(ctx);
    // Players sorted by y so nearer ones draw on top.
    const players = [...this.teams.home, ...this.teams.away].sort((a, b) => a.y - b.y);
    for (const p of players) drawPlayer(ctx, p, this);
    drawBall(ctx, this.ball);
    drawConfetti(ctx, this.confetti);
    drawPowerBar(ctx, this);
    drawGoalBanner(ctx, this.match, this.time);
    drawScoreboard(ctx, this.match);
    syncOverlays(this);
    syncCommentary(this);
    syncHintBar(this);
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastNow) / 1000 || 0.016);
    this.lastNow = now;
    this.update(dt);
    this.render();
    this.input.endFrame();
  }
}

const game = new Game();
window.__game = game; // play-test hook: the test driver reads state and drives input through it.

// Screenshot setups run before the first frame so the first paint is already staged.
const shot = shotModeFromUrl();
if (shot) {
  applyShotMode(game, shot);
  // One staged frame, then signal readiness.
  game.frame(performance.now());
  window.__shotReady = true;
}

let last = performance.now();
game.lastNow = last;
function loop(now) {
  game.frame(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
