// Harbor Derby: the players. One job: teams, movement, AI, tackling and switching.
// The home team (Crimson Comets) is human-controlled; the away team (Navy Sharks)
// is AI, and the home team's off-ball players run support AI too.

import {
  PLAYER_R, BALL_R, TEAMS, FORMATION, clamp, dist, angleTo, lerp,
  pitchLeft, pitchRight, pitchTop, pitchBottom, pitchCenterX, pitchCenterY,
  formationAnchor, attackGoal, goalMouthTop, goalMouthBottom,
} from './config.js';

const BASE_SPEED = 178;
const SPRINT_SPEED = 252;
const ACCEL = 1400;
const STAMINA_DRAIN = 34; // per second while sprinting
const STAMINA_REGEN = 16; // per second while not sprinting
const TACKLE_RANGE = 30;
const TACKLE_COOLDOWN = 0.9;
const CONTROL_RADIUS = 24; // pick the loose ball up within this distance

let nextId = 1;

export function createPlayer(team, slot, index) {
  const anchor = formationAnchor(team, slot);
  return {
    id: nextId++,
    team: team.key,
    role: slot.role,
    name: team.key === 'home'
      ? ['Rex', 'Milo', 'Ash', 'Kai', 'Leo'][index]
      : ['Finn', 'Hugo', 'Max', 'Omar', 'Zed'][index],
    x: anchor.x,
    y: anchor.y,
    homeX: anchor.x,
    homeY: anchor.y,
    vx: 0,
    vy: 0,
    facingX: team.attacksRight ? 1 : -1,
    facingY: 0,
    stamina: 100,
    sprinting: false,
    tackleTimer: 0,
    tackleCooldown: 0,
    lungeX: 0,
    lungeY: 0,
    controlled: false,
    isGK: slot.role === 'GK',
  };
}

export function createTeams() {
  const home = FORMATION.map((slot, i) => createPlayer(TEAMS.home, slot, i));
  const away = FORMATION.map((slot, i) => createPlayer(TEAMS.away, slot, i));
  return { home, away };
}

export function allPlayers(teams) {
  return [...teams.home, ...teams.away];
}

export function resetPositions(teams) {
  for (const p of allPlayers(teams)) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = 100;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
    p.facingX = p.team === 'home' ? 1 : -1;
    p.facingY = 0;
  }
}

// The outfield player of a team nearest the ball (goalkeepers excluded).
export function nearestOutfield(players, bx, by) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.isGK) continue;
    const d = dist(p.x, p.y, bx, by);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 2) return;
  const ux = (tx - p.x) / d;
  const uy = (ty - p.y) / d;
  p.vx = lerp(p.vx, ux * speed, Math.min(1, ACCEL * dt / speed));
  p.vy = lerp(p.vy, uy * speed, Math.min(1, ACCEL * dt / speed));
  p.facingX = ux;
  p.facingY = uy;
}

function applyMotion(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, pitchLeft() - 40, pitchRight() + 40);
  p.y = clamp(p.y, pitchTop() - 10, pitchBottom() + 10);
  // Friction when no input is driving the player.
  p.vx *= Math.pow(0.12, dt);
  p.vy *= Math.pow(0.12, dt);
}

// --- AI ---------------------------------------------------------------------

function updateGoalkeeper(p, game, dt) {
  const ball = game.ball;
  const goalX = p.team === 'home' ? pitchLeft() + 6 : pitchRight() - 6;
  // Stay on the goal line, shading toward the ball.
  const guardY = pitchCenterY() + (ball.y - pitchCenterY()) * 0.42;
  const dive = ball.owner === null && ball.speed > 300 &&
    ((p.team === 'home' && ball.x < pitchLeft() + 260 && ball.vx < 0) ||
     (p.team === 'away' && ball.x > pitchRight() - 260 && ball.vx > 0));
  if (dive) {
    // Dive at the ball's line: fast lateral burst.
    moveToward(p, goalX + (p.team === 'home' ? 14 : -14), ball.y, SPRINT_SPEED * 1.15, dt);
  } else {
    moveToward(p, goalX, clamp(guardY, goalMouthTop() - 30, goalMouthBottom() + 30), BASE_SPEED * 0.85, dt);
  }
  applyMotion(p, dt);
}

function updateSupportAI(p, game, dt) {
  const ball = game.ball;
  const team = p.team === 'home' ? TEAMS.home : TEAMS.away;
  const myTeam = p.team === 'home' ? game.teams.home : game.teams.away;
  const hasBall = ball.owner && ball.owner.team === p.team;
  const anchor = formationAnchor(team, FORMATION[myTeam.indexOf(p)]);
  // Shift the whole shape toward the ball: attack when we have it, drop when we don't.
  const ballPull = hasBall ? 0.16 : -0.1;
  const shiftX = (ball.x - pitchCenterX()) * 0.28 + (team.attacksRight ? 1 : -1) * (hasBall ? 60 : -40) * ballPull * 6;
  let tx = clamp(anchor.x + shiftX * 0.25 + (ball.x - pitchCenterX()) * 0.22, pitchLeft() + 20, pitchRight() - 20);
  let ty = clamp(anchor.y + (ball.y - pitchCenterY()) * 0.3, pitchTop() + 20, pitchBottom() - 20);

  // The nearest outfield player chases the loose ball or presses the carrier.
  const nearest = nearestOutfield(myTeam, ball.x, ball.y);
  const ballLoose = !ball.owner;
  const pressing = nearest === p && (ballLoose || (ball.owner && ball.owner.team !== p.team));
  if (pressing) {
    // Lead the ball slightly, but hold a yard off the carrier: a presser glued
    // to the ball would swallow every pass the instant it is played.
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > 46 || ballLoose) {
      const lead = 0.18;
      tx = ball.x + ball.vx * lead;
      ty = ball.y + ball.vy * lead;
      moveToward(p, tx, ty, SPRINT_SPEED * 0.92, dt);
    } else {
      // Shadow: stay goal-side without lunging in.
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
    }
  } else if (hasBall && ball.owner !== p) {
    // Make a forward run into space ahead of the carrier.
    const goal = attackGoal(team);
    tx = clamp(ball.x + (team.attacksRight ? 150 : -150), pitchLeft() + 20, pitchRight() - 20);
    ty = clamp(ball.y + (p.role === 'FW' ? 0 : (p.id % 2 === 0 ? -90 : 90)), pitchTop() + 20, pitchBottom() - 20);
    moveToward(p, tx, ty, BASE_SPEED * 0.95, dt);
  } else {
    moveToward(p, tx, ty, BASE_SPEED * 0.8, dt);
  }
  applyMotion(p, dt);
}

// AI with the ball: dribble upfield, pass when pressed, shoot when close.
function updateAiCarrier(p, game, dt) {
  const ball = game.ball;
  const team = p.team === 'home' ? TEAMS.home : TEAMS.away;
  const goal = attackGoal(team);
  const goalDist = Math.abs(goal.x - p.x);
  const opponents = p.team === 'home' ? game.teams.away : game.teams.home;
  const nearestOpp = opponents.reduce((best, o) => (dist(o.x, o.y, p.x, p.y) < dist(best.x, best.y, p.x, p.y) ? o : best), opponents[0]);
  const pressure = dist(nearestOpp.x, nearestOpp.y, p.x, p.y);
  const myTeam = p.team === 'home' ? game.teams.home : game.teams.away;

  if (goalDist < 300 && Math.abs(p.y - pitchCenterY()) < 130) {
    // In range: shoot at the far corner.
    const aimY = pitchCenterY() + (p.y > pitchCenterY() ? -55 : 55);
    game.shootBall(p, goal.x, aimY, 0.55 + Math.random() * 0.3);
    return;
  }
  if (pressure < 55 && Math.random() < 0.02) {
    // Pressed: pass to the most open teammate.
    let bestMate = null;
    let bestScore = -Infinity;
    for (const mate of myTeam) {
      if (mate === p || mate.isGK) continue;
      const forward = team.attacksRight ? mate.x - p.x : p.x - mate.x;
      const oppDist = Math.min(...opponents.map((o) => dist(o.x, o.y, mate.x, mate.y)));
      const score = forward * 0.6 + oppDist;
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }
    if (bestMate) {
      game.passBall(p, bestMate.x + (team.attacksRight ? 40 : -40), bestMate.y);
      return;
    }
  }
  // Dribble upfield, steering away from the nearest opponent.
  let dirX = team.attacksRight ? 1 : -1;
  let dirY = (pitchCenterY() - p.y) * 0.0012;
  if (pressure < 90) {
    const away = angleTo(nearestOpp.x, nearestOpp.y, p.x, p.y);
    dirX += Math.cos(away) * 0.7;
    dirY += Math.sin(away) * 0.7;
  }
  const len = Math.hypot(dirX, dirY) || 1;
  moveToward(p, p.x + (dirX / len) * 60, p.y + (dirY / len) * 60, BASE_SPEED * 0.92, dt);
  applyMotion(p, dt);
  ball.dribbleWith(p, dirX / len, dirY / len);
}

// --- Tackling / possession ---------------------------------------------------

function tryTackle(p, game) {
  if (p.tackleCooldown > 0 || !game.ball.owner || game.ball.owner.team === p.team) return;
  const carrier = game.ball.owner;
  if (dist(p.x, p.y, carrier.x, carrier.y) > TACKLE_RANGE + 14) return;
  p.tackleCooldown = TACKLE_COOLDOWN;
  p.tackleTimer = 0.28;
  const a = angleTo(p.x, p.y, carrier.x, carrier.y);
  p.lungeX = Math.cos(a);
  p.lungeY = Math.sin(a);
  // A clean tackle wins the ball; a mistimed one just bumps the carrier.
  if (Math.random() < 0.68) {
    game.ball.owner = p;
    game.ball.lastTouch = p.team;
    game.onEvent({ type: 'tackle', team: p.team, player: p });
  } else {
    carrier.vx += Math.cos(a) * 120;
    carrier.vy += Math.sin(a) * 120;
  }
}

function tryPickup(p, game) {
  const ball = game.ball;
  if (ball.owner || ball.frozen || ball.z > 26) return;
  // Pass protection: right after a pass, only the passing team may trap it,
  // and never the passer themself.
  if (ball.protectTimer > 0 && ball.protectTeam && p.team !== ball.protectTeam) return;
  if (ball.protectTimer > 0 && ball.noTrap === p) return;
  if (ball.speed > 520 && !p.isGK) return; // too hot to trap, unless it is the keeper
  if (dist(p.x, p.y, ball.x, ball.y) < CONTROL_RADIUS) {
    ball.owner = p;
    ball.lastTouch = p.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    if (p.team === 'home' && !p.controlled) {
      game.autoSwitchTo(p);
    }
  }
}

// --- Main per-frame update ----------------------------------------------------

export function updatePlayers(game, dt) {
  const ball = game.ball;
  const input = game.input;

  for (const p of allPlayers(game.teams)) {
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.tackleTimer > 0) {
      p.tackleTimer -= dt;
      p.x += p.lungeX * 420 * dt;
      p.y += p.lungeY * 420 * dt;
      continue;
    }
  }

  // Human-controlled player.
  const ctrl = game.controlled;
  if (ctrl && game.match.phase === 'play') {
    const mv = input.moveVector();
    const wantSprint = input.held('Shift');
    if (wantSprint && (mv.x !== 0 || mv.y !== 0)) {
      ctrl.stamina = Math.max(0, ctrl.stamina - STAMINA_DRAIN * dt);
    } else {
      ctrl.stamina = Math.min(100, ctrl.stamina + STAMINA_REGEN * dt);
    }
    ctrl.sprinting = wantSprint && ctrl.stamina > 0 && (mv.x !== 0 || mv.y !== 0);
    const spd = ctrl.sprinting ? SPRINT_SPEED : BASE_SPEED;
    if (mv.x !== 0 || mv.y !== 0) {
      ctrl.vx = lerp(ctrl.vx, mv.x * spd, Math.min(1, 14 * dt));
      ctrl.vy = lerp(ctrl.vy, mv.y * spd, Math.min(1, 14 * dt));
      ctrl.facingX = mv.x;
      ctrl.facingY = mv.y;
    }
    applyMotion(ctrl, dt);
    if (ball.owner === ctrl) ball.dribbleWith(ctrl, mv.x, mv.y);

    // Pass (X / J) or tackle when we do not have the ball.
    if (input.wasPressed('x', 'j')) {
      if (ball.owner === ctrl) game.requestPass(ctrl);
      else tryTackle(ctrl, game);
    }
    // Shoot (C / K): hold to charge, release to fire. A tap fires a quick shot.
    if (input.wasPressed('c', 'k')) game.shotChargeStart(ctrl);
    if (input.held('c', 'k') && game.charging) game.shotChargeTick(dt);
    if (game.charging && !input.held('c', 'k')) game.shotRelease(ctrl);
    // Mouse click on the pitch: pass toward that point.
    if (input.clickPoint && ball.owner === ctrl) {
      game.passBall(ctrl, input.clickPoint.x, input.clickPoint.y);
    }
    // Manual switch (Tab / Q).
    if (input.wasPressed('Tab', 'q')) game.switchPlayer();
  }

  // Everyone else runs AI. A lunging player finishes the lunge first.
  for (const p of allPlayers(game.teams)) {
    if (p === ctrl || p.tackleTimer > 0) continue;
    if (game.match.phase !== 'play') {
      applyMotion(p, dt);
      continue;
    }
    p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt * 0.6);
    if (p.isGK) updateGoalkeeper(p, game, dt);
    else if (ball.owner === p) updateAiCarrier(p, game, dt);
    else updateSupportAI(p, game, dt);
    tryPickup(p, game);
  }
  // The controlled player can pick the ball up too.
  if (ctrl) tryPickup(ctrl, game);
}

// --- Drawing ------------------------------------------------------------------

export function drawPlayer(ctx, p, game) {
  const team = p.team === 'home' ? TEAMS.home : TEAMS.away;
  const shirt = p.isGK ? team.gkShirt : team.shirt;
  const dark = p.isGK ? '#1d7a44' : team.shirtDark;
  const hasBall = game.ball.owner === p;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R * 0.85, PLAYER_R * 0.95, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sprint puff when sprinting.
  if (p.sprinting) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(p.x - p.facingX * 14, p.y - p.facingY * 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Controlled-player ring.
  if (p.controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 14);
    ctx.lineTo(p.x - 5, p.y - PLAYER_R - 22);
    ctx.lineTo(p.x + 5, p.y - PLAYER_R - 22);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle with darker trim, shorts, head.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R - 1, 0, Math.PI * 2);
  ctx.stroke();
  // Shirt number stripe.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x - 6, p.y - 2);
  ctx.lineTo(p.x + 6, p.y - 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.x + p.facingX * 2, p.y - 4, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Low stamina: show a small tired marker.
  if (p.stamina < 25 && !p.isGK) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', p.x, p.y - PLAYER_R - 24);
  }
  void hasBall;
}
