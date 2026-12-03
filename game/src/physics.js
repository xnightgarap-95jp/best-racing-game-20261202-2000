// One car's motion: throttle, braking, steering, drift and the track's edges.
// Pure numbers in, numbers out — no drawing and no browser in here. The caller
// passes the driver's inputs and gets back what the car did, as event flags,
// so the race can add tyre marks, smoke and sparks from them.

import { CAR } from './config.js';
import { HALF_WIDTH, TRACK_SAMPLES, nearestOnTrack } from './track.js';

export const CAR_EVENT_DRIFT = 1;
export const CAR_EVENT_SCRAPE = 2;
export const CAR_EVENT_OFFTRACK = 4;

/** A car at rest on the grid: position, heading, speed and slip. */
export function createCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    accent: spec.accent,
    length: spec.length,
    width: CAR.width,
    shape: spec.shape,
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    x, y, angle,
    speed: 0,
    /** Sideways velocity the drift leaves behind; it decays every step. */
    slipX: 0,
    slipY: 0,
    steer: 0,
    drifting: false,
    offTrack: false,
    scraping: false,
    /** Distance along the lap, kept by the race, not by this module. */
    progress: 0,
  };
}

/**
 * Advance one car one fixed step. `input` is { throttle: 0..1, brake: 0..1,
 * steer: -1..1 }. Returns the event flags for this step.
 */
export function stepCar(car, input, dt) {
  let events = 0;
  const speedRatio = Math.min(1, Math.abs(car.speed) / car.topSpeed);
  const steerRate = CAR.steerLow + (CAR.steerHigh - CAR.steerLow) * speedRatio;
  car.steer = input.steer;

  // Steering bites harder at speed, and a hard steer above the drift speed
  // breaks the rear loose: the car turns sharper but scrubs speed.
  const hardSteer = Math.abs(input.steer) > 0.7 && Math.abs(car.speed) > CAR.driftSpeed;
  car.drifting = hardSteer;
  const turn = steerRate * input.steer * (hardSteer ? 1.35 : 1) * (car.speed >= 0 ? 1 : -1);
  car.angle += turn * dt * Math.min(1, Math.abs(car.speed) / 120 + 0.25);
  if (hardSteer) events |= CAR_EVENT_DRIFT;

  if (input.throttle > 0) car.speed += car.accel * input.throttle * dt;
  if (input.brake > 0) {
    if (car.speed > 0) car.speed -= CAR.brake * input.brake * dt;
    else car.speed -= CAR.reverseAccel * input.brake * dt;
  }
  car.speed -= car.speed * CAR.drag * dt;

  const near0 = nearestOnTrack(car.x, car.y, car.trackIndex ?? -1);
  car.trackIndex = near0.index;
  const onTrack = Math.abs(near0.lateral) <= HALF_WIDTH;
  car.offTrack = !onTrack;
  if (!onTrack) {
    events |= CAR_EVENT_OFFTRACK;
    if (car.speed > CAR.offTrackMax) car.speed -= (car.speed - CAR.offTrackMax) * 2.2 * dt;
    car.speed -= car.speed * CAR.offTrackGrip * dt;
  }
  if (hardSteer) car.speed -= car.speed * 0.22 * dt;
  car.speed = Math.max(-CAR.maxReverse, Math.min(car.topSpeed, car.speed));

  // The heading turns faster than the velocity while drifting, so the car
  // slides sideways; the slip decays once the wheel straightens.
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  let velX = forwardX * car.speed + car.slipX;
  let velY = forwardY * car.speed + car.slipY;
  if (hardSteer) {
    const sideX = -forwardY;
    const sideY = forwardX;
    const sideSpeed = car.speed * 0.42 * input.steer;
    car.slipX += (sideX * sideSpeed - car.slipX) * Math.min(1, 6 * dt);
    car.slipY += (sideY * sideSpeed - car.slipY) * Math.min(1, 6 * dt);
    velX = forwardX * car.speed + car.slipX;
    velY = forwardY * car.speed + car.slipY;
  } else {
    car.slipX *= Math.max(0, 1 - 8 * dt);
    car.slipY *= Math.max(0, 1 - 8 * dt);
  }

  car.x += velX * dt;
  car.y += velY * dt;

  // The track's edge is a wall of tyre stacks: hitting it scrubs speed and
  // pushes the car back onto the asphalt instead of letting it through.
  const near = nearestOnTrack(car.x, car.y, car.trackIndex ?? -1);
  car.trackIndex = near.index;
  const limit = HALF_WIDTH + car.length * 0.32;
  if (Math.abs(near.lateral) > limit) {
    const over = Math.abs(near.lateral) - limit;
    const sign = near.lateral > 0 ? 1 : -1;
    const pushAngle = nearAngle(near);
    car.x -= Math.cos(pushAngle + Math.PI / 2) * sign * over;
    car.y -= Math.sin(pushAngle + Math.PI / 2) * sign * over;
    if (Math.abs(car.speed) > 120) {
      car.speed *= Math.max(0, 1 - 3.2 * dt);
      events |= CAR_EVENT_SCRAPE;
      car.scraping = true;
    }
  } else {
    car.scraping = false;
  }
  return events;
}

/** Heading of the centreline at the nearest sample (kept tiny: one lookup). */
function nearAngle(near) {
  return TRACK_SAMPLES[near.index].angle;
}

/** Speed in kilometres per hour, for the readout. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.32);
}
