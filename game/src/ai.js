// The rival drivers and the screenshot autopilot: both steer a car toward a
// point on the racing line ahead and brake for the corner after it. Each rival
// keeps its own line offset and its own nerve, so the cars play differently;
// a small rubber band keeps the field close for the whole race.

import { TRACK } from './config.js';
import { TRACK_LENGTH, maxCurveAhead, nearestOnTrack, pointAt } from './track.js';

/**
 * A driver for one car: its line offset from the centreline, how early it
 * brakes, and how much of its top speed it dares use through a corner.
 */
export function createDriver(car, random, index) {
  return {
    car,
    offset: (random() - 0.5) * 90,
    nerve: 0.82 + random() * 0.16,
    /** Seconds of look-ahead when aiming at the line. */
    aim: 0.55 + random() * 0.25,
    aggression: 0.92 + index * 0.012,
  };
}

/** Corner speed for a curvature: tight bends are slow, sweepers are fast. */
export function cornerSpeed(curve) {
  if (curve <= 0.0004) return 800;
  if (curve <= 0.0012) return 640;
  if (curve <= 0.0022) return 500;
  if (curve <= 0.0038) return 390;
  return 300;
}

function angleDifference(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

/**
 * One step of driving. `progress` is this car's distance along the lap (for
 * aiming at the line); `leaderTotal` and `ownTotal` are the leader's and this
 * car's total distance since the green light, for the rubber band. Returns
 * the input { throttle, brake, steer } the physics step takes.
 */
export function drive(driver, progress, leaderTotal, ownTotal) {
  const car = driver.car;
  const ahead = Math.max(90, Math.abs(car.speed) * driver.aim);
  const target = pointAt(progress + ahead);
  const aimX = target.x - Math.sin(target.angle) * driver.offset;
  const aimY = target.y + Math.cos(target.angle) * driver.offset;
  const wanted = Math.atan2(aimY - car.y, aimX - car.x);
  const diff = angleDifference(wanted, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake early for the corner after the aim point; the nerve decides how
  // much of the corner speed the driver trusts.
  const curve = maxCurveAhead(progress + ahead, TRACK.lookAhead);
  let targetSpeed = cornerSpeed(curve) * driver.nerve;
  targetSpeed = Math.min(targetSpeed, car.topSpeed);
  // Rubber band: a car well behind the leader gains a little, one that far
  // ahead gives a little back, so the field stays close to the flag.
  const gap = leaderTotal - ownTotal;
  if (gap > TRACK_LENGTH * 0.2 && gap < TRACK_LENGTH * 0.6) targetSpeed *= 1.04;
  else if (gap < -TRACK_LENGTH * 0.1) targetSpeed *= 0.97;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer };
}

/**
 * The player's autopilot for the screenshot scenes: the same driving, with
 * the player's car and no rubber band, chasing the car ahead of it.
 */
export function autopilotPlayer(car, progress, leaderTotal, ownTotal) {
  const driver = { car, offset: 0, nerve: 0.95, aim: 0.6, aggression: 1 };
  return drive(driver, progress, leaderTotal, ownTotal);
}

/** Where a car sits on the lap, from its position on the track. */
export function carProgress(car) {
  return nearestOnTrack(car.x, car.y).distance;
}
