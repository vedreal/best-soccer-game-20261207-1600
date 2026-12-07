// Harbor Derby: the match. One job: clock, score, halves, kick-offs and events.
// Owns the phase machine: menu -> play -> goal / half / full, plus set pieces.

import {
  HALF_SECONDS, GOAL_CELEBRATION_SECONDS, SET_PIECE_FREEZE_SECONDS,
  TEAMS, pitchLeft, pitchRight, pitchTop, pitchBottom,
  pitchCenterX, pitchCenterY, goalMouthTop, goalMouthBottom,
} from './config.js';
import { resetPositions, nearestOutfield } from './players.js';

export class Match {
  constructor() {
    this.scoreHome = 0;
    this.scoreAway = 0;
    this.half = 1; // 1 or 2
    this.timeInHalf = 0; // real seconds elapsed in this half
    this.phase = 'menu'; // menu | play | goal | half | full
    this.phaseTimer = 0; // seconds left in a timed phase (goal celebration, set piece)
    this.setPiece = null; // {kind, team, x, y} while a throw-in / corner / goal kick waits
    this.events = []; // commentary lines, newest first
    this.lastGoalScorer = null;
    this.goalFlash = 0; // crowd excitement 0..1, decays
    this.kickoffTeam = 'home';
  }

  // Match clock in minutes:seconds, 90 real seconds per half maps to 45 minutes.
  get clockMinutes() {
    return (this.half - 1) * 45 + (this.timeInHalf / HALF_SECONDS) * 45;
  }

  clockString() {
    const total = Math.floor(this.clockMinutes);
    const m = Math.floor(total);
    const s = Math.floor((this.clockMinutes - total) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  halfLabel() {
    return this.half === 1 ? '1st HALF' : '2nd HALF';
  }

  scoreLine() {
    return `${this.scoreHome} - ${this.scoreAway}`;
  }

  pushEvent(text) {
    this.events.unshift({ text, at: this.clockString() });
    if (this.events.length > 5) this.events.pop();
  }

  startMatch(game) {
    this.scoreHome = 0;
    this.scoreAway = 0;
    this.half = 1;
    this.timeInHalf = 0;
    this.phase = 'play';
    this.phaseTimer = 0;
    this.setPiece = null;
    this.events = [];
    this.kickoffTeam = 'home';
    this.kickoff(game, 'home');
    this.pushEvent('Kick-off! Crimson Comets vs Navy Sharks.');
    game.sfx.whistle(1);
  }

  kickoff(game, team) {
    resetPositions(game.teams);
    game.ball.resetCenter();
    game.ball.lastTouch = team;
    // The kicking-off team's forward starts on the ball.
    const kickers = team === 'home' ? game.teams.home : game.teams.away;
    const fw = kickers.find((p) => p.role === 'FW');
    if (fw) {
      fw.x = pitchCenterX() + (team === 'home' ? -22 : 22);
      fw.y = pitchCenterY();
      game.ball.owner = fw;
    }
    game.setControlled(nearestOutfield(kickers, game.ball.x, game.ball.y) || fw);
  }

  onGoal(game, team) {
    if (team === 'home') this.scoreHome++;
    else this.scoreAway++;
    const scorer = TEAMS[team];
    this.lastGoalScorer = team;
    this.phase = 'goal';
    this.phaseTimer = GOAL_CELEBRATION_SECONDS;
    this.goalFlash = 1;
    game.ball.frozen = true;
    // Park the ball in the net it just entered.
    game.ball.x = team === 'home' ? pitchRight() + 14 : pitchLeft() - 14;
    game.ball.y = pitchCenterY();
    game.ball.z = 0;
    game.ball.vx = 0;
    game.ball.vy = 0;
    game.ball.vz = 0;
    this.pushEvent(`GOAL! ${scorer.name} score! ${this.scoreLine()}`);
    game.sfx.cheer(true);
    game.spawnConfetti();
  }

  // Ball out over a touchline: throw-in to the team that did NOT touch it last.
  onTouchline(game, side) {
    if (this.phase !== 'play') return;
    const takerTeam = game.ball.lastTouch === 'home' ? 'away' : 'home';
    const y = side === 'top' ? pitchTop() + 4 : pitchBottom() - 4;
    const x = Math.min(Math.max(game.ball.x, pitchLeft() + 40), pitchRight() - 40);
    this.startSetPiece(game, 'Throw-in', takerTeam, x, y);
    this.pushEvent(`Throw-in for ${TEAMS[takerTeam].name}.`);
  }

  // Ball behind the goal line outside the mouth: goal kick or corner.
  onBehind(game, side) {
    if (this.phase !== 'play') return;
    const goalLineX = side === 'left' ? pitchLeft() : pitchRight();
    const attackingRight = side === 'right';
    const attackingTeam = attackingRight ? 'home' : 'away';
    if (game.ball.lastTouch === attackingTeam) {
      // Last touch by the attackers: goal kick for the defenders.
      const defTeam = attackingTeam === 'home' ? 'away' : 'home';
      this.startSetPiece(game, 'Goal kick', defTeam, goalLineX + (side === 'left' ? 120 : -120), pitchCenterY());
      this.pushEvent(`Goal kick for ${TEAMS[defTeam].name}.`);
    } else {
      // Corner for the attackers.
      const y = game.ball.y < pitchCenterY() ? pitchTop() + 6 : pitchBottom() - 6;
      this.startSetPiece(game, 'Corner', attackingTeam, goalLineX + (side === 'left' ? 8 : -8), y);
      this.pushEvent(`Corner for ${TEAMS[attackingTeam].name}!`);
    }
  }

  startSetPiece(game, kind, team, x, y) {
    this.phase = 'setpiece';
    this.phaseTimer = SET_PIECE_FREEZE_SECONDS;
    this.setPiece = { kind, team, x, y };
    game.ball.placeAt(x, y);
    game.ball.frozen = true;
    const takers = team === 'home' ? game.teams.home : game.teams.away;
    const taker = nearestOutfield(takers, x, y);
    if (taker) {
      taker.x = x + (team === 'home' ? -26 : 26);
      taker.y = y;
      game.setControlled(taker);
      game.ball.owner = taker;
      game.ball.lastTouch = team;
    }
  }

  finishSetPiece(game) {
    this.setPiece = null;
    this.phase = 'play';
    game.ball.frozen = false;
    // The taker keeps the ball and play resumes.
  }

  endHalf(game) {
    if (this.half === 1) {
      this.phase = 'half';
      this.pushEvent(`Half time: ${TEAMS.home.short} ${this.scoreLine()} ${TEAMS.away.short}.`);
      game.sfx.whistle(2);
    } else {
      this.phase = 'full';
      const winner = this.scoreHome > this.scoreAway ? 'home' : this.scoreAway > this.scoreHome ? 'away' : null;
      this.pushEvent(winner
        ? `Full time! ${TEAMS[winner].name} win ${this.scoreLine()}.`
        : `Full time! A ${this.scoreLine()} draw.`);
      game.sfx.whistle(3);
      game.sfx.cheer(this.scoreHome + this.scoreAway > 0);
    }
  }

  startSecondHalf(game) {
    this.half = 2;
    this.timeInHalf = 0;
    this.phase = 'play';
    this.kickoffTeam = 'away';
    this.kickoff(game, 'away');
    this.pushEvent('Second half under way!');
    game.sfx.whistle(1);
  }

  // Advance the clock and timed phases. Called every frame from main.js.
  update(game, dt) {
    this.goalFlash = Math.max(0, this.goalFlash - dt * 0.35);
    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        // The conceding team kicks off.
        const conceding = this.lastGoalScorer === 'home' ? 'away' : 'home';
        this.phase = 'play';
        this.kickoff(game, conceding);
        this.pushEvent('Play resumes after the goal.');
      }
      return;
    }
    if (this.phase === 'setpiece') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.finishSetPiece(game);
      return;
    }
    if (this.phase !== 'play') return;
    this.timeInHalf += dt;
    if (this.timeInHalf >= HALF_SECONDS) {
      this.timeInHalf = HALF_SECONDS;
      this.endHalf(game);
    }
  }
}
