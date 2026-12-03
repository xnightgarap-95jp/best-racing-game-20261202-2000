// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, the
// player steered by the same autopilot the rivals use, so the frame is what a
// short game really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { autopilotPlayer, carProgress } from './ai.js';
import { PHASE_DONE, PHASE_RACE, PHASE_TITLE, stepRace } from './race.js';
import { SCREEN_DONE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { TRACK_LENGTH, maxCurveAhead, pointAt } from './track.js';

const RACE_SECONDS = 42;
const FINISH_LIMIT_SECONDS = 300;
const SAMPLE = STEP;

/** The player's autopilot input for one step, chasing the leader. */
function playerInput(state) {
  const player = state.player;
  let leader = -Infinity;
  let own = 0;
  for (const car of state.cars) {
    const lap = car === player ? state.lap : car.lap ?? 1;
    const started = car === player ? state.started : car.started ?? false;
    const total = started ? (lap - 1) * TRACK_LENGTH + car.progress : car.progress - TRACK_LENGTH;
    if (total > leader) leader = total;
    if (car === player) own = total;
  }
  return autopilotPlayer(player, player.progress, leader, own);
}

function simulate(state, seconds, drivePlayer) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const input = drivePlayer ? playerInput(state) : { throttle: 0, brake: 0, steer: 0 };
    stepRace(state, input, SAMPLE);
    if (state.phase === PHASE_DONE) break;
  }
}

/** The sharpest bend on the lap, and the distance along the lap where it sits. */
function sharpestBend() {
  let worst = 0;
  let at = 0;
  for (let i = 0; i < TRACK_LENGTH; i += 10) {
    const curve = maxCurveAhead(i, 10);
    if (curve > worst) {
      worst = curve;
      at = i;
    }
  }
  return at;
}

/**
 * Set `race` to the named scene (start, race, drift or finish; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'race') {
    race.phase = PHASE_RACE;
    race.started = false;
    simulate(race, RACE_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'drift') {
    race.phase = PHASE_RACE;
    race.started = true;
    race.lap = 2;
    // Drop the player at the hairpin's entry with speed on, then hold a hard
    // steer through it: the drift leaves its tyre marks and smoke behind.
    // Three rivals go in just ahead and behind, so the shot is a pack fight.
    const bendAt = sharpestBend();
    const entry = pointAt(bendAt - 260);
    const player = race.player;
    player.x = entry.x;
    player.y = entry.y;
    player.angle = entry.angle;
    player.speed = 540;
    player.progress = carProgress(player);
    for (let i = 1; i <= 3; i += 1) {
      const rival = race.cars[i];
      // One rival ahead to chase, two behind to hold off.
      const gap = i === 1 ? 200 : -(i - 1) * 160;
      const spot = pointAt(bendAt - 260 + gap);
      const side = i % 2 === 0 ? 42 : -42;
      rival.x = spot.x - Math.sin(spot.angle) * side;
      rival.y = spot.y + Math.cos(spot.angle) * side;
      rival.angle = spot.angle;
      rival.speed = 500;
      rival.lap = 2;
      rival.started = true;
      rival.progress = carProgress(rival);
      rival.prevProgress = rival.progress;
    }
    const driftInput = { throttle: 1, brake: 0, steer: -1 };
    for (let i = 0; i < 1.6 / SAMPLE; i += 1) {
      stepRace(race, driftInput, SAMPLE);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    race.phase = PHASE_RACE;
    race.started = false;
    simulate(race, FINISH_LIMIT_SECONDS, true);
    return { screen: race.phase === PHASE_DONE ? SCREEN_DONE : SCREEN_PLAY };
  }
  race.phase = PHASE_TITLE;
  return { screen: SCREEN_TITLE };
}
