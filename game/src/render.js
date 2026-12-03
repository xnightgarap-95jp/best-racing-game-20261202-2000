// Everything the eye sees: the track, the cars, the particles, the HUD and
// the screens. One canvas, one logical size (1280x720); the camera follows
// the player and pulls back a little with speed, so speed reads in the frame.

import { FIELD, FONT, PALETTE, RACE_LAPS, TRACK } from './config.js';
import { createRandom } from './random.js';
import { HALF_WIDTH, TRACK_SAMPLES } from './track.js';
import { formatTime } from './race.js';
import { speedKmh } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DONE = 'done';

const VIEW_W = FIELD.width;
const VIEW_H = FIELD.height;
const BASE_ZOOM = 0.82;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, weight, align) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** Scenery placed once, from the track itself and a fixed seed: trees clear of
 * the asphalt, tyre stacks on the outside of the sharpest corners, and a
 * grandstand along the start straight. */
function buildScenery() {
  const random = createRandom(20261202);
  const trees = [];
  for (let i = 0; i < 260; i += 1) {
    const x = 80 + random() * 3040;
    const y = 80 + random() * 1940;
    let clear = true;
    for (let s = 0; s < TRACK_SAMPLES.length; s += 24) {
      const dx = x - TRACK_SAMPLES[s].x;
      const dy = y - TRACK_SAMPLES[s].y;
      if (dx * dx + dy * dy < (HALF_WIDTH + 110) * (HALF_WIDTH + 110)) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: 14 + random() * 12 });
  }
  const stacks = [];
  for (let i = 0; i < TRACK_SAMPLES.length; i += 1) {
    if (TRACK_SAMPLES[i].curve > 0.003 && i % 14 === 0) {
      const s = TRACK_SAMPLES[i];
      for (const side of [-1, 1]) {
        stacks.push({
          x: s.x - Math.sin(s.angle) * side * (HALF_WIDTH + 30),
          y: s.y + Math.cos(s.angle) * side * (HALF_WIDTH + 30),
        });
      }
    }
  }
  return { trees, stacks };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scenery = buildScenery();
  const cam = { x: 1600, y: 1050, zoom: BASE_ZOOM };

  function drawTrack() {
    // Grass, mown in wide stripes so the ground is not a flat sheet.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(cam.x - VIEW_W / cam.zoom / 2 - 40, cam.y - VIEW_H / cam.zoom / 2 - 40, VIEW_W / cam.zoom + 80, VIEW_H / cam.zoom + 80);
    ctx.fillStyle = PALETTE.grassDark;
    const stripe = 260;
    const left = Math.floor((cam.x - VIEW_W / cam.zoom / 2) / stripe) * stripe;
    const top = Math.floor((cam.y - VIEW_H / cam.zoom / 2) / stripe) * stripe;
    for (let x = left; x < cam.x + VIEW_W / cam.zoom / 2 + stripe; x += stripe * 2) {
      for (let y = top; y < cam.y + VIEW_H / cam.zoom / 2 + stripe; y += stripe * 2) {
        ctx.fillRect(x, y, stripe, stripe);
      }
    }
    for (const tree of scenery.trees) {
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLight;
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Asphalt with white edges, then the centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(TRACK_SAMPLES[0].x, TRACK_SAMPLES[0].y);
    for (let i = 1; i < TRACK_SAMPLES.length; i += 1) ctx.lineTo(TRACK_SAMPLES[i].x, TRACK_SAMPLES[i].y);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK.width + 8;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width;
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.restore();

    // Red-and-white curbs on the sharp corners, on both edges.
    for (let i = 0; i < TRACK_SAMPLES.length; i += 2) {
      const s = TRACK_SAMPLES[i];
      if (s.curve < 0.0022) continue;
      const seg = Math.floor(s.distance / 44) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      for (const side of [-1, 1]) {
        const nx = -Math.sin(s.angle) * side;
        const ny = Math.cos(s.angle) * side;
        const x1 = s.x + nx * (HALF_WIDTH - 2);
        const y1 = s.y + ny * (HALF_WIDTH - 2);
        const x2 = s.x + nx * (HALF_WIDTH + 10);
        const y2 = s.y + ny * (HALF_WIDTH + 10);
        const px = Math.cos(s.angle);
        const py = Math.sin(s.angle);
        ctx.fillStyle = seg;
        ctx.beginPath();
        ctx.moveTo(x1 - px * 22, y1 - py * 22);
        ctx.lineTo(x1 + px * 22, y1 + py * 22);
        ctx.lineTo(x2 + px * 22, y2 + py * 22);
        ctx.lineTo(x2 - px * 22, y2 - py * 22);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Tyre stacks guarding the sharp corners.
    for (const stack of scenery.stacks) {
      ctx.fillStyle = '#22252c';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grandstand along the start straight.
    const s0 = TRACK_SAMPLES[0];
    const gx = s0.x - Math.sin(s0.angle) * (HALF_WIDTH + 120);
    const gy = s0.y + Math.cos(s0.angle) * (HALF_WIDTH + 120);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(s0.angle);
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(-190, -34, 380, 68);
    ctx.fillStyle = PALETTE.standRoof;
    ctx.fillRect(-190, -34, 380, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = -170; i < 180; i += 28) ctx.fillRect(i, -16, 16, 44);
    ctx.restore();

    drawFinishLine();
  }

  /** The chequered line across the asphalt at the start of the lap. */
  function drawFinishLine() {
    const s = TRACK_SAMPLES[0];
    const cell = 11;
    const cols = 16;
    const rows = 2;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f2f2f2';
        ctx.fillRect(-HALF_WIDTH + c * ((TRACK.width) / cols), -rows * cell + r * cell, TRACK.width / cols + 1, cell + 1);
      }
    }
    ctx.restore();
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const l = car.length;
    const w = car.width;
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    roundRect(ctx, -l / 2 + 3, -w / 2 + 4, l, w, 7);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#14161a';
    const wheelW = 12;
    const wheelH = 6;
    ctx.fillRect(-l / 2 + 4, -w / 2 - 2, wheelW, wheelH);
    ctx.fillRect(-l / 2 + 4, w / 2 - 4, wheelW, wheelH);
    ctx.fillRect(l / 2 - 16, -w / 2 - 2, wheelW, wheelH);
    ctx.fillRect(l / 2 - 16, w / 2 - 4, wheelW, wheelH);
    // Body, shaped by the car's silhouette.
    ctx.fillStyle = car.color;
    roundRect(ctx, -l / 2, -w / 2, l, w, 7);
    ctx.fill();
    if (car.shape === 'longtail') {
      ctx.fillRect(-l / 2 - 8, -w / 2 + 4, 12, w - 8);
    }
    // Nose stripe and cabin.
    ctx.fillStyle = car.accent;
    ctx.fillRect(l / 2 - 8, -w / 2 + 3, 4, w - 6);
    ctx.fillStyle = '#1c2430';
    if (car.shape === 'hatch') {
      roundRect(ctx, -l * 0.18, -w / 2 + 3, l * 0.42, w - 6, 4);
      ctx.fill();
    } else {
      roundRect(ctx, -l * 0.12, -w / 2 + 3, l * 0.34, w - 6, 4);
      ctx.fill();
    }
    // Rear wing on the coupe and the longtail.
    if (car.shape !== 'hatch') {
      ctx.fillStyle = car.accent;
      ctx.fillRect(-l / 2 - 2, -w / 2 - 1, 5, w + 2);
    }
    // Headlights and taillights.
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(l / 2 - 2, -w / 2 + 3, 3, 4);
    ctx.fillRect(l / 2 - 2, w / 2 - 7, 3, 4);
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-l / 2, -w / 2 + 3, 3, 4);
    ctx.fillRect(-l / 2, w / 2 - 7, 3, 4);
    // The player's car wears a gold outline so it is found at a glance.
    if (isPlayer) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.5;
      roundRect(ctx, -l / 2 - 2, -w / 2 - 2, l + 4, w + 4, 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMarks(marks) {
    ctx.strokeStyle = 'rgba(20, 20, 22, 0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const mark of marks) {
      ctx.globalAlpha = Math.max(0, mark.life) * 0.7;
      ctx.beginPath();
      ctx.moveTo(mark.x - Math.cos(mark.angle) * 12, mark.y - Math.sin(mark.angle) * 12);
      ctx.lineTo(mark.x + Math.cos(mark.angle) * 12, mark.y + Math.sin(mark.angle) * 12);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(state) {
    for (const puff of state.puffs) {
      ctx.globalAlpha = Math.max(0, puff.life) * 0.5;
      ctx.fillStyle = PALETTE.smoke;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const spark of state.sparks) {
      ctx.globalAlpha = Math.max(0, spark.life);
      ctx.strokeStyle = PALETTE.spark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(spark.x, spark.y);
      ctx.lineTo(spark.x - spark.vx * 0.03, spark.y - spark.vy * 0.03);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const mw = 216;
    const mh = 132;
    const x = VIEW_W - mw - 16;
    const y = VIEW_H - mh - 16;
    panel(ctx, x, y, mw, mh);
    text(ctx, 'CINDER LOOP', x + 12, y + 18, 11, PALETTE.muted, 700);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of TRACK_SAMPLES) {
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    const scale = Math.min((mw - 28) / (maxX - minX), (mh - 34) / (maxY - minY));
    const ox = x + 14 + ((mw - 28) - (maxX - minX) * scale) / 2;
    const oy = y + 28 + ((mh - 34) - (maxY - minY) * scale) / 2;
    const map = (wx, wy) => [ox + (wx - minX) * scale, oy + (wy - minY) * scale];
    ctx.beginPath();
    const first = map(TRACK_SAMPLES[0].x, TRACK_SAMPLES[0].y);
    ctx.moveTo(first[0], first[1]);
    for (let i = 1; i < TRACK_SAMPLES.length; i += 1) {
      const p = map(TRACK_SAMPLES[i].x, TRACK_SAMPLES[i].y);
      ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of state.cars) {
      const p = map(car.x, car.y);
      ctx.fillStyle = car === state.player ? PALETTE.gold : car.color;
      ctx.beginPath();
      ctx.arc(p[0], p[1], car === state.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === state.player) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawHud(state, best) {
    // Top left: lap and position.
    panel(ctx, 16, 14, 208, 84);
    text(ctx, `LAP ${Math.min(state.lap, RACE_LAPS)}/${RACE_LAPS}`, 32, 48, 26, PALETTE.text, 800);
    text(ctx, `POS  P${state.position}/8`, 32, 80, 22, state.position <= 3 ? PALETTE.gold : PALETTE.text, 800);
    // Top centre: race time and best lap.
    panel(ctx, VIEW_W / 2 - 150, 14, 300, 84);
    text(ctx, 'TIME', VIEW_W / 2 - 132, 38, 12, PALETTE.muted, 700);
    text(ctx, formatTime(state.time), VIEW_W / 2 - 132, 66, 24, PALETTE.text, 800);
    text(ctx, `BEST ${formatTime(state.bestLap ?? best)}`, VIEW_W / 2 + 18, 38, 12, PALETTE.muted, 700);
    const last = state.lapTimes.length > 0 ? state.lapTimes[state.lapTimes.length - 1] : null;
    text(ctx, `LAST ${formatTime(last)}`, VIEW_W / 2 + 18, 66, 16, PALETTE.text, 700);
    // Top right: speed.
    panel(ctx, VIEW_W - 224, 14, 208, 84);
    text(ctx, 'SPEED', VIEW_W - 208, 38, 12, PALETTE.muted, 700);
    text(ctx, `${speedKmh(state.player)}`, VIEW_W - 208, 78, 40, PALETTE.text, 800);
    text(ctx, 'km/h', VIEW_W - 96, 78, 18, PALETTE.muted, 700);
    // Bottom left: controls, kept off the road.
    text(ctx, 'W/S throttle · A/D steer · SPACE brake · P pause · M sound', 18, VIEW_H - 18, 13, 'rgba(242,244,247,0.75)', 600);
    drawMinimap(state);
    // Countdown lights.
    if (state.phase === 'countdown') {
      const shown = state.countdownShown;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      for (let i = 0; i < 3; i += 1) {
        const cx = VIEW_W / 2 - 90 + i * 90;
        const lit = i < shown;
        ctx.fillStyle = lit ? '#ff2e2e' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(cx, 300, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      text(ctx, shown > 0 ? 'GET READY' : 'GO!', VIEW_W / 2, 420, 44, shown > 0 ? PALETTE.text : PALETTE.green, 800, 'center');
    }
    // Banners: final lap, wrong way, and the finish.
    if (state.phase === 'race' && state.lap === RACE_LAPS && state.started) {
      panel(ctx, VIEW_W / 2 - 110, 112, 220, 40);
      text(ctx, 'FINAL LAP', VIEW_W / 2, 140, 22, PALETTE.gold, 800, 'center');
    }
    if (state.wrongWay) {
      panel(ctx, VIEW_W / 2 - 120, 112, 240, 40);
      text(ctx, 'WRONG WAY', VIEW_W / 2, 140, 22, PALETTE.red, 800, 'center');
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, VIEW_W / 2 - 330, 150, 660, 380);
    text(ctx, 'EMBERLINE GP', VIEW_W / 2, 232, 64, PALETTE.gold, 800, 'center');
    text(ctx, 'CINDER LOOP CIRCUIT  ·  3 LAPS  ·  8 CARS', VIEW_W / 2, 272, 18, PALETTE.text, 700, 'center');
    text(ctx, 'Out-brake the field through the hairpin, hold the S flat,', VIEW_W / 2, 322, 17, PALETTE.muted, 600, 'center');
    text(ctx, 'and bring Ember home first.', VIEW_W / 2, 346, 17, PALETTE.muted, 600, 'center');
    text(ctx, 'W/S throttle   ·   A/D steer   ·   SPACE brake', VIEW_W / 2, 398, 16, PALETTE.text, 700, 'center');
    text(ctx, 'CLICK OR PRESS ENTER TO RACE', VIEW_W / 2, 452, 22, PALETTE.green, 800, 'center');
    if (best !== null) text(ctx, `BEST LAP  ${formatTime(best)}`, VIEW_W / 2, 492, 16, PALETTE.gold, 700, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, VIEW_W / 2 - 240, 250, 480, 180);
    text(ctx, 'PAUSED', VIEW_W / 2, 322, 44, PALETTE.text, 800, 'center');
    text(ctx, 'P resume  ·  R restart  ·  M sound', VIEW_W / 2, 372, 16, PALETTE.muted, 700, 'center');
  }

  function drawDone(state) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, VIEW_W / 2 - 300, 130, 600, 440);
    text(ctx, `FINISH — P${state.position}/8`, VIEW_W / 2, 208, 46, state.position === 1 ? PALETTE.gold : PALETTE.text, 800, 'center');
    text(ctx, `TOTAL TIME  ${formatTime(state.finishTime)}`, VIEW_W / 2, 258, 20, PALETTE.text, 700, 'center');
    text(ctx, `BEST LAP  ${formatTime(state.bestLap)}`, VIEW_W / 2, 290, 20, PALETTE.gold, 700, 'center');
    const rows = state.lapTimes.slice(0, 3);
    rows.forEach((lapTime, i) => {
      text(ctx, `LAP ${i + 1}`, VIEW_W / 2 - 110, 336 + i * 30, 16, PALETTE.muted, 700);
      text(ctx, formatTime(lapTime), VIEW_W / 2 + 110, 336 + i * 30, 16, PALETTE.text, 700, 'right');
    });
    text(ctx, 'PRESS ENTER TO RACE AGAIN', VIEW_W / 2, 516, 20, PALETTE.green, 800, 'center');
  }

  /** Paint one frame: the world through the camera, then the HUD and screens. */
  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const player = state.player;
    const speedRatio = Math.min(1, Math.abs(player.speed) / 800);
    const zoom = BASE_ZOOM - speedRatio * 0.08;
    const lookX = player.x + Math.cos(player.angle) * player.speed * 0.22;
    const lookY = player.y + Math.sin(player.angle) * player.speed * 0.22;
    cam.x += (lookX - cam.x) * 0.12;
    cam.y += (lookY - cam.y) * 0.12;
    cam.zoom += (zoom - cam.zoom) * 0.08;
    // Keep the view inside the world.
    const halfW = VIEW_W / cam.zoom / 2;
    const halfH = VIEW_H / cam.zoom / 2;
    cam.x = Math.max(halfW - 120, Math.min(3200 - halfW + 120, cam.x));
    cam.y = Math.max(halfH - 120, Math.min(2100 - halfH + 120, cam.y));

    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, VIEW_W / 2 - cam.x * cam.zoom, VIEW_H / 2 - cam.y * cam.zoom);
    drawTrack();
    drawMarks(state.marks);
    for (const car of state.cars) drawCar(car, car === player);
    drawParticles(state);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Speed streaks at the frame's edges when the car is flat out.
    if (speedRatio > 0.72 && screen === SCREEN_PLAY) {
      ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.72) * 1.1})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const y = 60 + i * 80 + ((player.speed * 0.02) % 80);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(46, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW_W, y + 40);
        ctx.lineTo(VIEW_W - 46, y + 40);
        ctx.stroke();
      }
    }
    if (screen === SCREEN_TITLE) {
      drawHud(state, best);
      drawTitle(state, best);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, best);
      drawPaused();
    } else if (screen === SCREEN_DONE) {
      drawHud(state, best);
      drawDone(state);
    } else {
      drawHud(state, best);
    }
  }

  return { draw, canvas };
}
