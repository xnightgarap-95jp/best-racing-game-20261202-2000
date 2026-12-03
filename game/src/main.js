// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// race, paused and done.
//
// ?seed=N fixes the grid and the rivals. ?shot=start|race|drift|finish (with
// &seed=N) stages that scene instead of running the loop, paints it until the
// camera settles and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { PHASE_COUNTDOWN, PHASE_PAUSED, PHASE_RACE, RACE_EVENT_FINISH, RACE_EVENT_LAP, createRace, formatTime, resetRace, startCountdown, stepRace } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_DONE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Frames a staged screenshot paints, so the camera settles on its subject. */
const SHOT_PAINTS = 150;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest());
    painted += 1;
    if (painted < SHOT_PAINTS) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    resetRace(race, seed);
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    startCountdown(race);
    audio.unlock();
    audio.countdownBeeps();
    announce('Cinder Loop. Three laps. Eight cars.');
  }

  function finishRace() {
    screen = SCREEN_DONE;
    if (race.bestLap !== null && (best === null || race.bestLap < best)) {
      best = race.bestLap;
      saveBest(best);
    }
    announce(`Finish. Position ${race.position} of 8. Total ${formatTime(race.finishTime)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PAUSED || screen === SCREEN_DONE)) {
      beginRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_DONE)) beginRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      race.phase = PHASE_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      race.phase = PHASE_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (race.phase === PHASE_COUNTDOWN) {
      stepRace(race, { throttle: 0, brake: 0, steer: 0 }, STEP);
      if (race.phase === PHASE_RACE) screen = SCREEN_PLAY;
      return;
    }
    if (race.phase !== PHASE_RACE) return;
    const events = stepRace(race, input.drive(), STEP);
    if (events & RACE_EVENT_LAP) {
      announce(`Lap ${Math.min(race.lap, 3)} of 3. Position ${race.position}.`);
    }
    if (events & RACE_EVENT_FINISH) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title's backdrop idles: the grid sits on the line, unmoving.
      accumulator = 0;
    } else if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_COUNTDOWN) screen = race.phase === PHASE_RACE ? SCREEN_PLAY : SCREEN_COUNTDOWN;
    audio.update(Math.min(1, Math.abs(race.player.speed) / 800), race.player.drifting, race.player.scraping);
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      race.phase = PHASE_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberline GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
