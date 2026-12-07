// Harbor Derby: drawing the stadium and the pitch. One job: everything static.
// Striped mowing, marked areas, goals, nets, stands and a crowd that reacts.

import {
  CANVAS_W, CANVAS_H, PITCH, GOAL_DEPTH, GOAL_MOUTH,
  pitchLeft, pitchRight, pitchTop, pitchBottom,
  pitchCenterX, pitchCenterY, goalMouthTop, goalMouthBottom,
} from './config.js';

const STAND_COLOR = '#232a3d';
const CROWD_COLORS = ['#e8e8e8', '#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff', '#90be6d'];

// Crowd dots are precomputed once so they do not shimmer between frames.
let crowdDots = null;
function buildCrowd() {
  if (crowdDots) return crowdDots;
  crowdDots = [];
  let seed = 20261207;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  // Bands above and below the pitch, plus thin side strips.
  for (let x = 16; x < CANVAS_W - 16; x += 13) {
    for (let y = 14; y < PITCH.y - 14; y += 12) {
      crowdDots.push({ x: x + rnd() * 6 - 3, y: y + rnd() * 5 - 2, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2 });
    }
    for (let y = PITCH.y + PITCH.h + 14; y < CANVAS_H - 12; y += 12) {
      crowdDots.push({ x: x + rnd() * 6 - 3, y: y + rnd() * 5 - 2, c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)], ph: rnd() * Math.PI * 2 });
    }
  }
  return crowdDots;
}

export function drawStands(ctx, excitement, time) {
  ctx.fillStyle = STAND_COLOR;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Floodlight glow at the corners.
  const glow = ctx.createRadialGradient(60, 30, 10, 60, 30, 260);
  glow.addColorStop(0, 'rgba(255,244,200,0.16)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 320, 200);
  const glow2 = ctx.createRadialGradient(CANVAS_W - 60, 30, 10, CANVAS_W - 60, 30, 260);
  glow2.addColorStop(0, 'rgba(255,244,200,0.16)');
  glow2.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(CANVAS_W - 320, 0, 320, 200);

  // Crowd: dots that jump when excitement is high (goals, big saves).
  const dots = buildCrowd();
  for (const d of dots) {
    const jump = excitement > 0 ? Math.abs(Math.sin(time * 9 + d.ph)) * excitement * 7 : 0;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - jump, 5, 5);
  }
  // Advertising boards between stands and pitch.
  ctx.fillStyle = '#101522';
  ctx.fillRect(PITCH.x - 14, PITCH.y - 12, PITCH.w + 28, 8);
  ctx.fillRect(PITCH.x - 14, PITCH.y + PITCH.h + 4, PITCH.w + 28, 8);
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ads = ['HARBOR DERBY', 'CRIMSON COMETS', 'NAVY SHARKS', 'MAKE.FUN CUP'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f5c518' : '#e8e8e8';
    ctx.fillText(ads[i], PITCH.x + PITCH.w * (0.125 + i * 0.25), PITCH.y - 8);
  }
}

function drawGoal(ctx, x, facingRight) {
  // Goal frame + net behind the line.
  const top = goalMouthTop();
  const bottom = goalMouthBottom();
  const depth = facingRight ? GOAL_DEPTH : -GOAL_DEPTH;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 0; gx <= GOAL_DEPTH; gx += 6) {
    ctx.moveTo(x + (facingRight ? gx : -gx), top);
    ctx.lineTo(x + (facingRight ? gx : -gx), bottom);
  }
  for (let gy = top; gy <= bottom; gy += 8) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + depth, gy);
  }
  ctx.stroke();
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + depth, top);
  ctx.lineTo(x + depth, bottom);
  ctx.lineTo(x, bottom);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

export function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2e9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Goals sit outside the pitch lines.
  drawGoal(ctx, pitchLeft(), false);
  drawGoal(ctx, pitchRight(), true);

  // White markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(pitchCenterX(), pitchTop());
  ctx.lineTo(pitchCenterX(), pitchBottom());
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pitchCenterX(), pitchCenterY(), 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pitchCenterX(), pitchCenterY(), 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  const boxW = 150;
  const boxH = 300;
  const sixW = 62;
  const sixH = 170;
  for (const side of [0, 1]) {
    const left = side === 0;
    const bx = left ? PITCH.x : pitchRight() - boxW;
    const by = pitchCenterY() - boxH / 2;
    ctx.strokeRect(bx, by, boxW, boxH);
    const sx = left ? PITCH.x : pitchRight() - sixW;
    const sy = pitchCenterY() - sixH / 2;
    ctx.strokeRect(sx, sy, sixW, sixH);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(left ? PITCH.x + 108 : pitchRight() - 108, pitchCenterY(), 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(left ? PITCH.x + 108 : pitchRight() - 108, pitchCenterY(), 62, left ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, left ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    // Corner arcs: quarter-circles inside the pitch at each corner.
    for (const cy of [pitchTop(), pitchBottom()]) {
      const cx = left ? PITCH.x : pitchRight();
      const top = cy === pitchTop();
      const start = left ? (top ? 0 : -Math.PI / 2) : (top ? Math.PI / 2 : Math.PI);
      const end = start + Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, start, end);
      ctx.stroke();
    }
  }
}
