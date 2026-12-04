// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, game over and survey complete.
//
// ?seed=N fixes the star system (default 1, so two runs agree). ?shot=orbit|
// surface|mining|log (with &seed=N) stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, ACT_USE, EVENT_COLLECT, EVENT_HIT, EVENT_LAND, EVENT_LAUNCH, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_USE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world, scene.screen, scene.best, { logOpen: scene.logOpen });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all 5 planets and collect 100 resource units.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.score() > best) {
      best = world.score();
      saveBest(best);
    }
    announce(won
      ? `Survey complete. Score ${world.score()}. Best ${best}.`
      : `Survey lost. Score ${world.score()}. Best ${best}.`);
  }

  /** Turn a click in canvas CSS pixels into a nav target in field coordinates. */
  function clickToField(click) {
    const view = renderer.view;
    return {
      x: (click.x * view.ratio - view.x) / view.scale,
      y: (click.y * view.ratio - view.y) / view.scale,
    };
  }

  function handleActions(actions) {
    const click = input.takeClick();
    if (click !== null) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PLAY && world.state.mode === 'orbit') {
        world.state.nav = clickToField(click);
      }
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WIN || screen === SCREEN_PAUSED)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { ax: 0, ay: 0, act: 0 }, true);
      return;
    }
    const thrust = input.thrust();
    const ctrl = { ax: thrust.ax, ay: thrust.ay, act: (actions & ACTION_USE) ? ACT_USE : 0 };
    const events = world.step(STEP, ctrl, false);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_HIT) announce(`Hull hit. Hull ${Math.round(world.state.hull)}.`);
    else if (events & EVENT_SCAN) announce(world.state.log[world.state.log.length - 1]);
    else if (events & EVENT_COLLECT) announce(`Collected resources. Total ${world.totalResources()}.`);
    else if (events & EVENT_LAND) announce('Landed. Drive the rover over resource nodes.');
    else if (events & EVENT_LAUNCH) announce('Launched back to orbit.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    let actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
        actions = 0;
      }
    } else {
      accumulator = 0;
    }
    const thrust = screen === SCREEN_PLAY ? input.thrust() : { ax: 0, ay: 0 };
    const thrusting = (thrust.ax !== 0 || thrust.ay !== 0) && world.state.fuel > 0;
    renderer.draw(world.state, world, screen, best, { thrusting });
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('VOIDLIGHT SURVEY. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
