// Harbor Derby: the ball. One job: physics, dribbling, kicks, goals and out-of-bounds.
// The ball lives in x/y on the pitch plus z height (shots rise, then fall back).

import {
  BALL_R, CROSSBAR_Z, GOAL_DEPTH, clamp, dist,
  pitchLeft, pitchRight, pitchTop, pitchBottom,
  goalMouthTop, goalMouthBottom,
} from './config.js';

const GRAVITY = 950; // px/s^2 pulling the ball back down
const ROLL_FRICTION = 0.55; // per-second velocity retention while rolling on the ground
const AIR_DRAG = 0.92;

export class Ball {
  constructor() {
    this.resetCenter();
    this.lastTouch = null; // 'home' | 'away' | null
    this.owner = null; // player currently dribbling, or null when loose
    this.frozen = false; // true during celebrations and set-piece freezes
    this.protectTeam = null; // team allowed to trap the ball right after a pass
    this.protectTimer = 0; // seconds of pass protection left
    this.noTrap = null; // the kicker may not re-trap their own kick at once
  }

  resetCenter() {
    this.x = (pitchLeft() + pitchRight()) / 2;
    this.y = (pitchTop() + pitchBottom()) / 2;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null;
    this.frozen = false;
  }

  placeAt(x, y) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // A kick: set velocity toward (tx, ty) with speed and optional lift (z velocity).
  kickToward(tx, ty, speed, lift, team, kicker = null) {
    const d = Math.max(1, dist(this.x, this.y, tx, ty));
    this.vx = ((tx - this.x) / d) * speed;
    this.vy = ((ty - this.y) / d) * speed;
    this.vz = lift;
    this.owner = null;
    if (team) this.lastTouch = team;
    // A fresh pass cannot be stolen in its first instants: the ball must be
    // allowed to leave the passer's feet, or every press becomes an interception.
    this.protectTeam = team || null;
    this.protectTimer = 0.35;
    // ...and the passer may not instantly re-trap their own pass.
    this.noTrap = kicker;
  }

  // Dribble: glue the ball just ahead of its owner, matching their movement.
  dribbleWith(player, dirX, dirY) {
    this.owner = player;
    const ax = dirX === 0 && dirY === 0 ? player.facingX : dirX;
    const ay = dirX === 0 && dirY === 0 ? player.facingY : dirY;
    const len = Math.max(0.001, Math.hypot(ax, ay));
    this.x = player.x + (ax / len) * (BALL_R + 12);
    this.y = player.y + (ay / len) * (BALL_R + 12);
    this.z = 0;
    this.vx = player.vx;
    this.vy = player.vy;
    this.vz = 0;
  }

  update(dt, onEvent) {
    if (this.frozen || this.owner) return;
    if (this.protectTimer > 0) this.protectTimer -= dt;
    // Integrate.
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    if (this.z > 0 || this.vz > 0) {
      this.vz -= GRAVITY * dt;
      this.vx *= Math.pow(AIR_DRAG, dt * 60 / 60);
      this.vy *= Math.pow(AIR_DRAG, dt * 60 / 60);
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 140) {
          this.vz = -this.vz * 0.42; // bounce
          onEvent({ type: 'bounce', strength: clamp(Math.abs(this.vz) / 500, 0.1, 1) });
        } else {
          this.vz = 0;
        }
      }
    } else {
      // Rolling friction on the ground.
      const f = Math.pow(ROLL_FRICTION, dt);
      this.vx *= f;
      this.vy *= f;
      if (this.speed < 6) {
        this.vx = 0;
        this.vy = 0;
      }
    }

    // Goal lines: decide AT the line. A ball inside the mouth and under the
    // crossbar as it crosses the line is a goal; a ball wide of the posts
    // bounces back; a ball over the bar flies on until it is past the net.
    const inMouth = this.y > goalMouthTop() && this.y < goalMouthBottom();
    if (this.x < pitchLeft()) {
      if (inMouth && this.z < CROSSBAR_Z) {
        onEvent({ type: 'goal', team: 'away' });
        return;
      }
      if (!inMouth) {
        this.x = pitchLeft();
        this.vx = Math.abs(this.vx) * 0.35;
      } else if (this.x < pitchLeft() - GOAL_DEPTH) {
        onEvent({ type: 'behind', side: 'left' });
        return;
      }
    }
    if (this.x > pitchRight()) {
      if (inMouth && this.z < CROSSBAR_Z) {
        onEvent({ type: 'goal', team: 'home' });
        return;
      }
      if (!inMouth) {
        this.x = pitchRight();
        this.vx = -Math.abs(this.vx) * 0.35;
      } else if (this.x > pitchRight() + GOAL_DEPTH) {
        onEvent({ type: 'behind', side: 'right' });
        return;
      }
    }
    // Touchlines (top / bottom).
    if (this.y < pitchTop()) {
      this.y = pitchTop();
      onEvent({ type: 'touchline', side: 'top' });
    } else if (this.y > pitchBottom()) {
      this.y = pitchBottom();
      onEvent({ type: 'touchline', side: 'bottom' });
    }
    // Keep the ball from escaping past the goal mouths sideways.
    if (this.x < pitchLeft() && !inMouth) {
      this.x = pitchLeft();
      this.vx = Math.abs(this.vx) * 0.35;
    }
    if (this.x > pitchRight() && !inMouth) {
      this.x = pitchRight();
      this.vx = -Math.abs(this.vx) * 0.35;
    }
  }
}
