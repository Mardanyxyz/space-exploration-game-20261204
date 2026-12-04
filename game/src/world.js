// VOIDLIGHT SURVEY — the rules and state, with no drawing and no browser in it:
// the survey ship in orbit, the five planets, the asteroid belt, the derelict
// station and the anomaly, plus the rover on a planet's surface. step() advances
// one fixed step and returns what happened as bit flags. Nothing here allocates
// after createWorld returns, and every random choice comes from the seed.
import {
  ANOMALY, ASTEROID_HIT, BELT, FIELD, FUEL_MAX, HULL_MAX, PLANETS, RESOURCES,
  ROVER, SHIP, STAR, STATION, WIN_RESOURCES,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_COLLECT = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_LAND = 32;
export const EVENT_LAUNCH = 64;

export const ACT_USE = 1;

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(seed) {
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: 0 };
  const rover = { x: 0, vx: 0 };
  const planets = PLANETS.map((def) => ({ def, angle: def.angle0, x: 0, y: 0, scanned: false }));
  const asteroids = [];
  const stars = [];
  const resources = { ferrite: 0, ice: 0, xeno: 0, relic: 0 };
  const log = [];
  const surface = { planet: -1, nodes: [], phase1: 0, phase2: 0, phase3: 0 };
  const state = {
    ship, rover, planets, asteroids, stars, resources, log, surface,
    mode: 'orbit', fuel: FUEL_MAX, hull: HULL_MAX, elapsed: 0,
    invulnerable: 0, over: false, win: false, winTime: 0,
    anomalyScanned: false, stationLogged: false, nav: null,
  };

  function totalResources() {
    return resources.ferrite + resources.ice + resources.xeno + resources.relic;
  }

  function surveyedCount() {
    let count = 0;
    for (const planet of planets) if (planet.scanned) count += 1;
    return count;
  }

  function score() {
    return totalResources() * 10 + surveyedCount() * 100 + (state.anomalyScanned ? 50 : 0);
  }

  function clock() {
    const total = Math.floor(state.elapsed);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function pushLog(text) {
    log.push(`${clock()}  ${text}`);
    if (log.length > 40) log.shift();
  }

  function planetPos(planet) {
    planet.x = STAR.x + Math.cos(planet.angle) * planet.def.rx;
    planet.y = STAR.y + Math.sin(planet.angle) * planet.def.ry;
  }

  function asteroidPos(asteroid, out) {
    out.x = STAR.x + Math.cos(asteroid.angle) * BELT.rx;
    out.y = STAR.y + Math.sin(asteroid.angle) * BELT.ry;
    return out;
  }

  /** Terrain height at surface x, from the seeded sine phases of this planet. */
  function terrainHeight(x) {
    return 396
      - 26 * Math.sin(x * 0.004 + surface.phase1)
      - 14 * Math.sin(x * 0.011 + surface.phase2)
      - 8 * Math.sin(x * 0.023 + surface.phase3);
  }

  function reset() {
    const random = createRandom(seed);
    ship.x = STAR.x + 460;
    ship.y = STAR.y - 120;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    rover.x = FIELD.width / 2;
    rover.vx = 0;
    for (const planet of planets) {
      planet.angle = planet.def.angle0;
      planet.scanned = false;
      planetPos(planet);
    }
    asteroids.length = 0;
    for (let index = 0; index < BELT.count; index += 1) {
      asteroids.push({
        angle: random() * TAU,
        radius: 3 + random() * 6,
        speed: BELT.speed * (0.7 + random() * 0.6),
      });
    }
    stars.length = 0;
    for (let index = 0; index < 170; index += 1) {
      stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.5 + random() * 1.4, tw: random() * TAU });
    }
    resources.ferrite = 0;
    resources.ice = 0;
    resources.xeno = 0;
    resources.relic = 0;
    log.length = 0;
    surface.planet = -1;
    surface.nodes.length = 0;
    state.mode = 'orbit';
    state.fuel = FUEL_MAX;
    state.hull = HULL_MAX;
    state.elapsed = 0;
    state.invulnerable = 0;
    state.over = false;
    state.win = false;
    state.winTime = 0;
    state.anomalyScanned = false;
    state.stationLogged = false;
    state.nav = null;
    pushLog('VOIDLIGHT SURVEY launched — survey all 5 planets, collect 100 units.');
  }

  function nearestPlanet(maxRange) {
    let best = null;
    let bestDist = maxRange;
    for (let index = 0; index < planets.length; index += 1) {
      const planet = planets[index];
      const d = dist(ship.x, ship.y, planet.x, planet.y) - planet.def.radius;
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
    }
    return best;
  }

  function doScan() {
    const index = nearestPlanet(SHIP.scanRange);
    if (index !== null && !planets[index].scanned) {
      const planet = planets[index];
      planet.scanned = true;
      const gain = 6;
      resources[planet.def.resource] += gain;
      pushLog(`Surveyed ${planet.def.name} — ${planet.def.flavor}, +${gain} ${RESOURCES[planet.def.resource].label}`);
      return EVENT_SCAN;
    }
    if (!state.anomalyScanned && dist(ship.x, ship.y, ANOMALY.x, ANOMALY.y) < ANOMALY.radius + SHIP.scanRange) {
      state.anomalyScanned = true;
      resources.xeno += 8;
      pushLog('Anomaly scanned — a signal repeats prime numbers, +8 Xenocrystal');
      return EVENT_SCAN;
    }
    return 0;
  }

  function doLand() {
    const index = nearestPlanet(SHIP.landRange);
    if (index === null || !planets[index].scanned) return 0;
    const planet = planets[index];
    const random = createRandom(seed * 31 + index * 7 + 5);
    surface.planet = index;
    surface.phase1 = random() * TAU;
    surface.phase2 = random() * TAU;
    surface.phase3 = random() * TAU;
    surface.nodes.length = 0;
    for (let n = 0; n < 10; n += 1) {
      surface.nodes.push({
        x: 70 + random() * (FIELD.width - 140),
        amount: 4 + Math.floor(random() * 5),
        active: true,
      });
    }
    rover.x = 120 + random() * 200;
    rover.vx = 0;
    state.mode = 'surface';
    state.fuel = Math.min(FUEL_MAX, state.fuel + 30);
    pushLog(`Landed on ${planet.def.name} — rover deployed, tanks topped up +30 fuel`);
    return EVENT_LAND;
  }

  function doLaunch() {
    const planet = planets[surface.planet];
    ship.x = planet.x;
    ship.y = planet.y - planet.def.radius - 30;
    ship.vx = 0;
    ship.vy = -40;
    state.mode = 'orbit';
    surface.planet = -1;
    pushLog(`Launched from ${planet.def.name} — back in orbit`);
    return EVENT_LAUNCH;
  }

  function checkWin() {
    if (!state.win && surveyedCount() === PLANETS.length && totalResources() >= WIN_RESOURCES) {
      state.win = true;
      state.winTime = state.elapsed;
      pushLog(`SURVEY COMPLETE — ${totalResources()} units, all 5 planets surveyed`);
      return EVENT_WIN;
    }
    return 0;
  }

  function stepOrbit(dt, ctrl, harmless) {
    let events = 0;
    // Thrust: manual keys, or the autopilot toward a nav target.
    let ax = ctrl.ax;
    let ay = ctrl.ay;
    if ((ax === 0 && ay === 0) && state.nav !== null) {
      const dx = state.nav.x - ship.x;
      const dy = state.nav.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d < 26) {
        state.nav = null;
      } else {
        // Slow down as we arrive; never outrun the brakes.
        const want = Math.min(SHIP.maxSpeed, d * 0.9);
        const wvx = (dx / d) * want;
        const wvy = (dy / d) * want;
        ax = clamp((wvx - ship.vx) / SHIP.accel, -1, 1);
        ay = clamp((wvy - ship.vy) / SHIP.accel, -1, 1);
      }
    }
    const thrusting = (ax !== 0 || ay !== 0) && state.fuel > 0 && !harmless;
    if (thrusting) {
      const len = Math.hypot(ax, ay) || 1;
      ship.vx += (ax / len) * SHIP.accel * dt;
      ship.vy += (ay / len) * SHIP.accel * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuelThrust * dt);
      ship.angle = Math.atan2(ship.vy, ship.vx);
    } else if (!harmless) {
      state.fuel = Math.max(0, state.fuel - SHIP.fuelIdle * dt);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, 16, FIELD.width - 16);
    ship.y = clamp(ship.y + ship.vy * dt, 16, FIELD.height - 16);
    if (ship.x === 16 || ship.x === FIELD.width - 16) ship.vx = 0;
    if (ship.y === 16 || ship.y === FIELD.height - 16) ship.vy = 0;

    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);

    if (!harmless) {
      // Planets are solid: bounce off instead of passing through.
      for (const planet of planets) {
        const d = dist(ship.x, ship.y, planet.x, planet.y);
        const min = planet.def.radius + SHIP.radius;
        if (d < min && d > 0.01) {
          const nx = (ship.x - planet.x) / d;
          const ny = (ship.y - planet.y) / d;
          ship.x = planet.x + nx * min;
          ship.y = planet.y + ny * min;
          const dot = ship.vx * nx + ship.vy * ny;
          if (dot < 0) {
            ship.vx -= 1.6 * dot * nx;
            ship.vy -= 1.6 * dot * ny;
          }
        }
      }
      // The star burns: keep clear.
      const ds = dist(ship.x, ship.y, STAR.x, STAR.y);
      if (ds < STAR.radius + SHIP.radius && state.invulnerable === 0) {
        state.hull -= 8;
        state.invulnerable = 1.2;
        ship.vx += ((ship.x - STAR.x) / ds) * 160;
        ship.vy += ((ship.y - STAR.y) / ds) * 160;
        pushLog('WARNING — hull scorched by the star, -8 hull');
        events |= EVENT_HIT;
      }
      // Asteroids in the belt hurt.
      const probe = { x: 0, y: 0 };
      for (const asteroid of asteroids) {
        asteroidPos(asteroid, probe);
        const d = dist(ship.x, ship.y, probe.x, probe.y);
        if (d < asteroid.radius + SHIP.radius && state.invulnerable === 0) {
          state.hull -= ASTEROID_HIT;
          state.invulnerable = 1.2;
          const nx = (ship.x - probe.x) / (d || 1);
          const ny = (ship.y - probe.y) / (d || 1);
          ship.vx += nx * 140;
          ship.vy += ny * 140;
          pushLog(`Asteroid strike! Hull -${ASTEROID_HIT}`);
          events |= EVENT_HIT;
        }
      }
      // Docking at the derelict station refuels the ship.
      if (dist(ship.x, ship.y, STATION.x, STATION.y) < STATION.radius + 24) {
        if (state.fuel < 90) {
          state.fuel = FUEL_MAX;
          pushLog('Docked at the derelict station — tanks refilled to 100');
        }
      }
      if (ctrl.act & ACT_USE) {
        const scanned = doScan();
        events |= scanned;
        if (!scanned) events |= doLand();
      }
      if (state.fuel <= 0 && state.hull > 0) {
        // Stranded with an empty tank: the survey ends here.
        state.over = true;
        pushLog('Fuel exhausted — the survey ship drifts dark');
        events |= EVENT_OVER;
      }
      if (state.hull <= 0) {
        state.hull = 0;
        state.over = true;
        pushLog('Hull breached — VOIDLIGHT lost');
        events |= EVENT_OVER;
      }
      events |= checkWin();
    }
    return events;
  }

  function stepSurface(dt, ctrl, harmless) {
    let events = 0;
    const ax = ctrl.ax;
    rover.vx += ax * ROVER.accel * dt;
    rover.vx *= Math.max(0, 1 - 1.6 * dt);
    rover.vx = clamp(rover.vx, -ROVER.maxSpeed, ROVER.maxSpeed);
    rover.x = clamp(rover.x + rover.vx * dt, 24, FIELD.width - 24);
    if (!harmless) {
      const planet = planets[surface.planet];
      for (const node of surface.nodes) {
        if (!node.active) continue;
        if (Math.abs(rover.x - node.x) < ROVER.collectRange) {
          node.active = false;
          resources[planet.def.resource] += node.amount;
          pushLog(`Collected +${node.amount} ${RESOURCES[planet.def.resource].label} on ${planet.def.name}`);
          events |= EVENT_COLLECT;
        }
      }
      if (ctrl.act & ACT_USE) events |= doLaunch();
      events |= checkWin();
    }
    return events;
  }

  /**
   * One fixed step. ctrl: { ax, ay } thrust -1..1 and an `act` bit (ACT_USE).
   * With `harmless` set (the title screen's backdrop) nothing scores, breaks
   * or logs: the system just turns.
   */
  function step(dt, ctrl, harmless) {
    let events = 0;
    state.elapsed += dt;
    for (const planet of planets) {
      planet.angle += planet.def.speed * dt;
      planetPos(planet);
    }
    for (const asteroid of asteroids) asteroid.angle += asteroid.speed * dt;
    if (state.over || state.win) return events;
    if (state.mode === 'orbit') events |= stepOrbit(dt, ctrl, harmless);
    else events |= stepSurface(dt, ctrl, harmless);
    return events;
  }

  reset();
  return {
    state, reset, step, terrainHeight,
    totalResources, surveyedCount, score,
  };
}
