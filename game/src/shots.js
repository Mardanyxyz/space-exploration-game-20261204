// The screenshot scenes behind ?shot=orbit|surface|mining|log. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (fly to a planet, scan it, land, drive the rover onto
// nodes, launch again), so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { ACT_USE } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Hard cap on simulated steps in any scene, so a stuck autopilot still ends. */
const MAX_STEPS = 24000;

function planetDist(state, index) {
  const planet = state.planets[index];
  return Math.hypot(state.ship.x - planet.x, state.ship.y - planet.y) - planet.def.radius;
}

/** Fly (via the world's nav autopilot) until the ship is within `range` of a planet. */
function flyTo(world, index, range) {
  const state = world.state;
  let steps = 0;
  while (steps < MAX_STEPS) {
    const planet = state.planets[index];
    state.nav = { x: planet.x, y: planet.y };
    world.step(STEP, { ax: 0, ay: 0, act: 0 }, false);
    steps += 1;
    if (planetDist(state, index) < range) {
      state.nav = null;
      return true;
    }
    if (state.over) return false;
  }
  return false;
}

/** Press E until the planet is scanned, then press E again until landed. */
function scanAndLand(world, index) {
  const state = world.state;
  let steps = 0;
  while (!state.planets[index].scanned && steps < 600) {
    world.step(STEP, { ax: 0, ay: 0, act: ACT_USE }, false);
    steps += 1;
  }
  steps = 0;
  while (state.mode !== 'surface' && steps < 600) {
    world.step(STEP, { ax: 0, ay: 0, act: ACT_USE }, false);
    steps += 1;
  }
  return state.mode === 'surface';
}

/** Drive the rover onto active nodes until `count` are collected. */
function collectNodes(world, count) {
  const state = world.state;
  let collected = 0;
  let before = world.totalResources();
  let steps = 0;
  while (collected < count && steps < MAX_STEPS) {
    let target = null;
    for (const node of state.surface.nodes) {
      if (!node.active) continue;
      if (target === null || Math.abs(node.x - state.rover.x) < Math.abs(target.x - state.rover.x)) target = node;
    }
    if (target === null) break;
    const dx = target.x - state.rover.x;
    const ax = dx > 8 ? 1 : dx < -8 ? -1 : 0;
    world.step(STEP, { ax, ay: 0, act: 0 }, false);
    steps += 1;
    const now = world.totalResources();
    if (now > before) {
      collected += 1;
      before = now;
    }
    if (state.win) break;
  }
  return collected;
}

/** Launch back to orbit, then fly for `seconds` toward the next planet. */
function launchAndFly(world, nextIndex, seconds) {
  const state = world.state;
  let steps = 0;
  while (state.mode !== 'orbit' && steps < 600) {
    world.step(STEP, { ax: 0, ay: 0, act: ACT_USE }, false);
    steps += 1;
  }
  const planet = state.planets[nextIndex];
  state.nav = { x: planet.x, y: planet.y };
  const total = Math.floor(seconds / STEP);
  for (let index = 0; index < total; index += 1) {
    world.step(STEP, { ax: 0, ay: 0, act: 0 }, false);
    if (state.over) break;
  }
  state.nav = null;
}

/** Survey one planet end to end: fly, scan, land, collect `nodes` nodes. */
function surveyPlanet(world, index, nodes) {
  if (!flyTo(world, index, 70)) return false;
  if (!scanAndLand(world, index)) return false;
  collectNodes(world, nodes);
  return true;
}

/**
 * Set `world` to the named scene (orbit, surface, mining or log; any other name
 * is orbit) and return the screen to draw over it, the best score to show, and
 * whether the mission log should be drawn expanded.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'surface') {
    surveyPlanet(world, 0, 2);
    return { screen: SCREEN_PLAY, best: 0, logOpen: false };
  }
  if (name === 'mining') {
    surveyPlanet(world, 0, 5);
    launchAndFly(world, 1, 4);
    return { screen: SCREEN_PLAY, best: 0, logOpen: false };
  }
  if (name === 'log') {
    surveyPlanet(world, 0, 2);
    launchAndFly(world, 1, 1);
    surveyPlanet(world, 1, 2);
    launchAndFly(world, 2, 1);
    surveyPlanet(world, 2, 2);
    return { screen: SCREEN_PLAY, best: 0, logOpen: true };
  }
  // orbit: the title screen over a live star map.
  for (let index = 0; index < 5 / STEP; index += 1) world.step(STEP, { ax: 0, ay: 0, act: 0 }, true);
  return { screen: SCREEN_TITLE, best: 0, logOpen: false };
}
