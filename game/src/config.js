// Emberline GP — every tuning number, colour and car in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and the cars on the grid (the player plus seven rivals). */
export const RACE_LAPS = 3;
export const FIELD_SIZE = 8;

/** World size of the Cinder Loop circuit, in world units. */
export const WORLD = { width: 3200, height: 2100 };

/** Centreline control points of the Cinder Loop, in world units. The loop runs
 * clockwise: a long start straight along the bottom, a fast right sweeper, a
 * tight hairpin at the top right, an S through the top left, and a kinked run
 * back down to the line. */
export const TRACK_POINTS = [
  [500, 1650],
  [1400, 1700],
  [2200, 1600],
  [2750, 1300],
  [2900, 800],
  [2600, 450],
  [2100, 350],
  [1650, 550],
  [1300, 400],
  [900, 600],
  [600, 950],
  [450, 1300],
];

export const TRACK = {
  width: 180,
  samples: 720,
  /** How far ahead, in world units, a driver looks when choosing a corner speed. */
  lookAhead: 420,
};

/** Player car physics, in world units and seconds. */
export const CAR = {
  length: 46,
  width: 22,
  accel: 430,
  brake: 760,
  reverseAccel: 260,
  maxSpeed: 800,
  maxReverse: 160,
  /** Steering at standstill and at top speed, radians per second. */
  steerLow: 3.4,
  steerHigh: 1.5,
  /** Above this speed, hard steering breaks the rear loose into a drift. */
  driftSpeed: 430,
  drag: 0.12,
  offTrackGrip: 0.45,
  offTrackMax: 330,
};

/** The eight cars: name, livery colour, top speed and acceleration. Each one
 * drives differently — Juno is quickest in a straight line, Rook brakes latest,
 * Nyx is the slowest but the steadiest through the S. */
export const CARS = [
  { name: 'Ember', color: '#ff5a3c', accent: '#ffd23c', topSpeed: 800, accel: 430, length: 46, shape: 'coupe' },
  { name: 'Vex', color: '#3ca9ff', accent: '#ffffff', topSpeed: 792, accel: 442, length: 44, shape: 'hatch' },
  { name: 'Juno', color: '#ffd23c', accent: '#20242e', topSpeed: 812, accel: 418, length: 48, shape: 'longtail' },
  { name: 'Kite', color: '#7dff5a', accent: '#20242e', topSpeed: 786, accel: 438, length: 44, shape: 'coupe' },
  { name: 'Rook', color: '#c65aff', accent: '#ffffff', topSpeed: 790, accel: 430, length: 46, shape: 'hatch' },
  { name: 'Mira', color: '#ff7ab8', accent: '#20242e', topSpeed: 782, accel: 446, length: 43, shape: 'coupe' },
  { name: 'Sol', color: '#ff9a3c', accent: '#20242e', topSpeed: 796, accel: 426, length: 47, shape: 'longtail' },
  { name: 'Nyx', color: '#9fb4c8', accent: '#20242e', topSpeed: 776, accel: 452, length: 44, shape: 'hatch' },
];

export const PALETTE = {
  grass: '#3d7a34',
  grassDark: '#356b2d',
  grassLight: '#478a3c',
  asphalt: '#3a3f47',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d43a2f',
  curbWhite: '#f2f2f2',
  centreLine: '#c8cdd4',
  runoff: '#b89a6a',
  tree: '#2c5c26',
  treeLight: '#3a7031',
  stand: '#5a6270',
  standRoof: '#e2574b',
  panel: 'rgba(16, 20, 28, 0.82)',
  panelBorder: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f4f7',
  muted: '#aab2bd',
  gold: '#ffd23c',
  red: '#ff5a3c',
  green: '#7dff5a',
  smoke: 'rgba(220, 220, 220, 0.55)',
  spark: '#ffd23c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best-lap-ms';
