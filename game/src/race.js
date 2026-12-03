// The race itself: the grid, the laps, the positions, the times and the
// countdown. It owns the cars and steps them; the renderer only paints what
// it finds here, and the input only tells it what the player wants.

import { CARS, FIELD_SIZE, RACE_LAPS, STEP } from './config.js';
import { createDriver, drive } from './ai.js';
import { CAR_EVENT_DRIFT, CAR_EVENT_OFFTRACK, CAR_EVENT_SCRAPE, createCar, stepCar } from './physics.js';
import { createRandom } from './random.js';
import { TRACK_LENGTH, nearestOnTrack, pointAt } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_PAUSED = 'paused';
export const PHASE_DONE = 'done';

export const RACE_EVENT_LAP = 1;
export const RACE_EVENT_FINISH = 2;
export const RACE_EVENT_WRONG_WAY = 4;

const COUNTDOWN_SECONDS = 3;

/** A fresh race: the grid, the drivers, the clocks, all at zero. */
export function createRace(seed) {
  const random = createRandom(seed);
  const cars = [];
  const drivers = [];
  const grid = gridSlots();
  for (let index = 0; index < FIELD_SIZE; index += 1) {
    const car = createCar(CARS[index], grid[index].x, grid[index].y, grid[index].angle);
    car.progress = grid[index].progress;
    cars.push(car);
    drivers.push(createDriver(car, random, index));
  }
  const state = {
    cars,
    drivers,
    player: cars[0],
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countdownShown: 3,
    time: 0,
    lap: 1,
    /** The first line crossing starts lap 1; later ones complete a lap. */
    started: false,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    position: FIELD_SIZE,
    positions: cars.map((car, i) => ({ car, rank: i + 1, total: 0 })),
    finished: false,
    finishTime: null,
    wrongWay: false,
    wrongWayTime: 0,
    /** Deterministic spark scatter, so a staged screenshot is byte-stable. */
    sparkRandom: createRandom(seed + 7919),
    /** Particles the renderer draws: tyre marks, smoke, sparks. */
    marks: [],
    puffs: [],
    sparks: [],
  };
  return state;
}

/** Grid slots: two columns behind the line, the player last, facing the line. */
function gridSlots() {
  const slots = [];
  const start = pointAt(0);
  const back = 60;
  const rowGap = 78;
  const colGap = 52;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const along = -back - row * rowGap;
      const p = pointAt(along);
      const side = col === 0 ? -colGap : colGap;
      slots.push({
        x: p.x - Math.sin(p.angle) * side,
        y: p.y + Math.cos(p.angle) * side,
        angle: p.angle,
        progress: TRACK_LENGTH + along,
      });
    }
  }
  // Slots come out front row first; reverse so index 0 is the player's slot.
  return slots.reverse();
}

/** Back to the grid, clocks at zero, ready for another race. */
export function resetRace(state, seed) {
  const fresh = createRace(seed);
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
}

/**
 * A car's total distance since the green light. A car that has not crossed
 * the line yet sits behind it, so its total is negative: without that, a car
 * still on the grid (progress near the end of the lap) would outrank cars
 * already past the line.
 */
function totalProgressOf(car, lap, started) {
  return started ? (lap - 1) * TRACK_LENGTH + car.progress : car.progress - TRACK_LENGTH;
}

/** Re-rank the field by laps completed and distance along the lap. */
function rankField(state) {
  const scored = state.cars.map((car) => {
    const lap = car === state.player ? state.lap : car.lap ?? 1;
    const started = car === state.player ? state.started : car.started ?? false;
    return {
      car,
      total: totalProgressOf(car, lap, started),
      finished: car.finishedAt !== undefined,
      finishAt: car.finishedAt ?? Infinity,
    };
  });
  scored.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishAt - b.finishAt;
    return b.total - a.total;
  });
  scored.forEach((entry, i) => {
    entry.car.rank = i + 1;
  });
  state.position = state.player.rank;
  state.positions = scored.map((entry) => ({ car: entry.car, rank: entry.car.rank, total: entry.total }));
}

/** Two cars touching push each other apart and trade a little speed. */
function collideCars(state) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 44;
      if (dist === 0 || dist >= min) continue;
      const push = (min - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const avg = (a.speed + b.speed) / 2;
      a.speed = avg * 0.98;
      b.speed = avg * 0.98;
    }
  }
}

function addMark(state, car) {
  const rearX = car.x - Math.cos(car.angle) * car.length * 0.42;
  const rearY = car.y - Math.sin(car.angle) * car.length * 0.42;
  const sideX = -Math.sin(car.angle);
  const sideY = Math.cos(car.angle);
  for (const side of [-1, 1]) {
    state.marks.push({
      x: rearX + sideX * side * (car.width / 2 - 2),
      y: rearY + sideY * side * (car.width / 2 - 2),
      angle: car.angle,
      life: 1,
    });
  }
  if (state.marks.length > 420) state.marks.splice(0, state.marks.length - 420);
}

function addPuff(state, car) {
  state.puffs.push({ x: car.x, y: car.y, size: 10, life: 1 });
  if (state.puffs.length > 90) state.puffs.shift();
}

function addSparks(state, car) {
  for (let i = 0; i < 3; i += 1) {
    state.sparks.push({ x: car.x, y: car.y, vx: (state.sparkRandom() - 0.5) * 260, vy: (state.sparkRandom() - 0.5) * 260, life: 1 });
  }
  if (state.sparks.length > 60) state.sparks.splice(0, state.sparks.length - 60);
}

/**
 * One fixed step of the race. `playerInput` is the player's { throttle, brake,
 * steer }. During the countdown the cars hold still; on the green light they
 * go. Returns the race event flags for this step.
 */
export function stepRace(state, playerInput, dt) {
  let events = 0;
  if (state.phase === PHASE_COUNTDOWN) {
    state.countdown -= dt;
    state.countdownShown = Math.ceil(state.countdown);
    if (state.countdown <= 0) {
      state.phase = PHASE_RACE;
      state.time = 0;
      state.lapStart = 0;
    }
    return events;
  }
  if (state.phase !== PHASE_RACE) return events;

  state.time += dt;
  const player = state.player;
  const prevProgress = player.progress;

  // The leader's progress drives every rival's rubber band.
  let leaderProgress = -Infinity;
  for (const car of state.cars) {
    const lap = car === player ? state.lap : car.lap ?? 1;
    const started = car === player ? state.started : car.started ?? false;
    const total = totalProgressOf(car, lap, started);
    if (total > leaderProgress) leaderProgress = total;
  }

  for (let i = 0; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const lap = i === 0 ? state.lap : car.lap ?? 1;
    const started = i === 0 ? state.started : car.started ?? false;
    const ownTotal = totalProgressOf(car, lap, started);
    const input = i === 0 ? playerInput : drive(state.drivers[i], car.progress, leaderProgress, ownTotal);
    const flags = stepCar(car, input, dt);
    const near = nearestOnTrack(car.x, car.y, car.trackIndex ?? -1);
    car.trackIndex = near.index;
    car.progress = near.distance;
    if (flags & CAR_EVENT_DRIFT) {
      addMark(state, car);
      if (i === 0) addPuff(state, car);
    }
    if (flags & CAR_EVENT_SCRAPE) addSparks(state, car);
    if (i !== 0 && (flags & CAR_EVENT_OFFTRACK)) addPuff(state, car);
  }
  collideCars(state);

  // Lap counting: the line is crossed when progress wraps from the end of
  // the lap back to its start.
  if (prevProgress > TRACK_LENGTH * 0.85 && player.progress < TRACK_LENGTH * 0.15) {
    if (!state.started) {
      state.started = true;
      state.lapStart = state.time;
    } else {
      const lapTime = state.time - state.lapStart;
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
      state.lapStart = state.time;
      state.lap += 1;
      events |= RACE_EVENT_LAP;
      if (state.lap > RACE_LAPS) {
        state.finished = true;
        state.finishTime = state.time;
        state.phase = PHASE_DONE;
        player.finishedAt = state.time;
        events |= RACE_EVENT_FINISH;
      }
    }
  }
  // Rivals count their own laps the same way, off the same line.
  for (let i = 1; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    const prev = car.prevProgress ?? car.progress;
    if (prev > TRACK_LENGTH * 0.85 && car.progress < TRACK_LENGTH * 0.15) {
      // The first crossing only starts the car's lap 1, like the player's.
      if (!car.started) car.started = true;
      else {
        car.lap = (car.lap ?? 1) + 1;
        if (car.lap > RACE_LAPS && car.finishedAt === undefined) car.finishedAt = state.time;
      }
    }
    car.prevProgress = car.progress;
  }

  // Wrong way: progress shrinking while the car moves forward. The wrap at
  // the line looks the same, so it is not counted as going backwards.
  const crossedLine = prevProgress > TRACK_LENGTH * 0.85 && player.progress < TRACK_LENGTH * 0.15;
  if (!crossedLine && player.speed > 60 && player.progress < prevProgress - 2) {
    state.wrongWayTime += dt;
    if (state.wrongWayTime > 0.8) {
      state.wrongWay = true;
      events |= RACE_EVENT_WRONG_WAY;
    }
  } else {
    state.wrongWay = false;
    state.wrongWayTime = 0;
  }

  // Particles age out.
  for (const mark of state.marks) mark.life -= dt * 0.08;
  state.marks = state.marks.filter((m) => m.life > 0);
  for (const puff of state.puffs) {
    puff.life -= dt * 1.6;
    puff.size += dt * 46;
  }
  state.puffs = state.puffs.filter((p) => p.life > 0);
  for (const spark of state.sparks) {
    spark.life -= dt * 2.4;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
  }
  state.sparks = state.sparks.filter((s) => s.life > 0);

  rankField(state);
  return events;
}

/** Start the lights: the grid holds, the countdown runs, then green. */
export function startCountdown(state) {
  state.phase = PHASE_COUNTDOWN;
  state.countdown = COUNTDOWN_SECONDS;
  state.countdownShown = 3;
}

/** Format seconds as M:SS.mmm for the timing screens. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`;
}
