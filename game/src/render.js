// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x480 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Everything is drawn procedurally on the canvas:
// starfield, star, planets, belt, station, anomaly, ship, rover, terrain.
// Text that holds a number is rebuilt only when the number changes.
import { ANOMALY, BELT, FIELD, FONT, PALETTE, PLANETS, RESOURCES, STAR, STATION, WIN_RESOURCES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const surveyedLabel = cachedLabel('SURVEYED ');
  const scoreLabel = cachedLabel('SCORE ');
  const timeLabel = cachedLabel('TIME ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.ratio = ratio;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, bg) {
    context.fillStyle = bg;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
  }

  function drawStars(state) {
    for (const star of state.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 2 + star.tw);
      context.globalAlpha = twinkle;
      context.fillStyle = '#cdd8ff';
      context.fillRect(star.x, star.y, star.r, star.r);
    }
    context.globalAlpha = 1;
  }

  function drawStar() {
    const glow = context.createRadialGradient(STAR.x, STAR.y, 4, STAR.x, STAR.y, 90);
    glow.addColorStop(0, '#fff3c4');
    glow.addColorStop(0.35, '#ffd9a0aa');
    glow.addColorStop(1, '#ffd9a000');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(STAR.x, STAR.y, 90, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.star;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.radius, 0, TAU);
    context.fill();
    context.fillStyle = '#fff8e0';
    context.beginPath();
    context.arc(STAR.x - 8, STAR.y - 8, STAR.radius * 0.55, 0, TAU);
    context.fill();
  }

  function drawPlanet(planet) {
    const def = planet.def;
    // Orbit path.
    context.strokeStyle = '#22305a66';
    context.lineWidth = 1;
    context.beginPath();
    context.ellipse(STAR.x, STAR.y, def.rx, def.ry, 0, 0, TAU);
    context.stroke();
    // Body with a dark limb and a couple of surface marks.
    context.fillStyle = def.color;
    context.beginPath();
    context.arc(planet.x, planet.y, def.radius, 0, TAU);
    context.fill();
    context.fillStyle = def.dark;
    context.beginPath();
    context.arc(planet.x + def.radius * 0.28, planet.y + def.radius * 0.22, def.radius * 0.62, 0, TAU);
    context.fill();
    context.fillStyle = def.color;
    context.beginPath();
    context.arc(planet.x - def.radius * 0.18, planet.y - def.radius * 0.3, def.radius * 0.42, 0, TAU);
    context.fill();
    // Surveyed planets wear a gold ring.
    if (planet.scanned) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(planet.x, planet.y, def.radius + 5, 0, TAU);
      context.stroke();
    }
    text(def.name, planet.x, planet.y - def.radius - 8, 13, planet.scanned ? PALETTE.gold : PALETTE.muted, 'center');
  }

  function drawBelt(state) {
    context.fillStyle = '#8a93a8';
    const probe = { x: 0, y: 0 };
    for (const asteroid of state.asteroids) {
      probe.x = STAR.x + Math.cos(asteroid.angle) * BELT.rx;
      probe.y = STAR.y + Math.sin(asteroid.angle) * BELT.ry;
      context.beginPath();
      context.arc(probe.x, probe.y, asteroid.radius, 0, TAU);
      context.fill();
    }
  }

  function drawStation() {
    context.strokeStyle = '#9fb4d8';
    context.lineWidth = 2;
    context.strokeRect(STATION.x - 16, STATION.y - 8, 32, 16);
    context.beginPath();
    context.moveTo(STATION.x - 16, STATION.y);
    context.lineTo(STATION.x - 26, STATION.y);
    context.moveTo(STATION.x + 16, STATION.y);
    context.lineTo(STATION.x + 26, STATION.y);
    context.stroke();
    context.fillStyle = '#c9d6f2';
    context.fillRect(STATION.x - 4, STATION.y - 14, 8, 6);
    text('DERELICT STATION — dock to refuel', STATION.x, STATION.y - 22, 12, PALETTE.muted, 'center');
  }

  function drawAnomaly(state) {
    const pulse = (Math.sin(state.elapsed * 2.2) + 1) / 2;
    for (let ring = 0; ring < 3; ring += 1) {
      context.strokeStyle = `rgba(183, 140, 255, ${0.55 - ring * 0.16})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(ANOMALY.x, ANOMALY.y, ANOMALY.radius + ring * 7 + pulse * 5, 0, TAU);
      context.stroke();
    }
    context.fillStyle = '#d9c2ff';
    context.beginPath();
    context.arc(ANOMALY.x, ANOMALY.y, 5, 0, TAU);
    context.fill();
    text(state.anomalyScanned ? 'ANOMALY — scanned' : 'ANOMALY — unknown signal', ANOMALY.x, ANOMALY.y + ANOMALY.radius + 18, 12, '#b78cff', 'center');
  }

  function drawShip(state, thrusting) {
    const ship = state.ship;
    const blink = state.invulnerable === 0 || Math.floor(state.invulnerable * 10) % 2 === 1;
    if (!blink) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (thrusting) {
      context.fillStyle = '#ffb347';
      context.beginPath();
      context.moveTo(-10, 5);
      context.lineTo(-20 - Math.sin(state.elapsed * 30) * 3, 0);
      context.lineTo(-10, -5);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(15, 0);
    context.lineTo(-10, 9);
    context.lineTo(-5, 0);
    context.lineTo(-10, -9);
    context.closePath();
    context.fill();
    context.fillStyle = '#3a6ea8';
    context.beginPath();
    context.arc(3, 0, 3.5, 0, TAU);
    context.fill();
    context.restore();
    // Nav target marker.
    if (state.nav !== null) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(state.nav.x, state.nav.y, 10, 0, TAU);
      context.stroke();
      context.beginPath();
      context.moveTo(state.nav.x - 14, state.nav.y);
      context.lineTo(state.nav.x + 14, state.nav.y);
      context.moveTo(state.nav.x, state.nav.y - 14);
      context.lineTo(state.nav.x, state.nav.y + 14);
      context.stroke();
    }
  }

  function drawOrbit(state, thrusting) {
    const bg = context.createLinearGradient(0, 0, 0, FIELD.height);
    bg.addColorStop(0, '#070b1d');
    bg.addColorStop(1, PALETTE.space);
    context.fillStyle = bg;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawStars(state);
    drawStar();
    for (const planet of state.planets) drawPlanet(planet);
    drawBelt(state);
    drawStation();
    drawAnomaly(state);
    drawShip(state, thrusting);
  }

  function drawSurface(state, world, logOpen) {
    const planet = state.planets[state.surface.planet];
    const def = planet.def;
    const sky = context.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, '#0a0e22');
    sky.addColorStop(0.55, def.dark);
    sky.addColorStop(1, '#05070f');
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawStars(state);
    // The system's star, small and hard in the sky.
    context.fillStyle = PALETTE.star;
    context.beginPath();
    context.arc(1080, 66, 16, 0, TAU);
    context.fill();
    context.fillStyle = '#fff3c4';
    context.beginPath();
    context.arc(1080, 66, 9, 0, TAU);
    context.fill();
    if (!logOpen) text(`${def.name.toUpperCase()} SURFACE — drive over nodes to collect ${RESOURCES[def.resource].label}`, FIELD.width / 2, 58, 16, PALETTE.text, 'center');
    // Terrain.
    context.fillStyle = def.dark;
    context.beginPath();
    context.moveTo(0, FIELD.height);
    for (let x = 0; x <= FIELD.width; x += 8) context.lineTo(x, world.terrainHeight(x));
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fill();
    context.strokeStyle = def.color;
    context.lineWidth = 2;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 8) {
      const y = world.terrainHeight(x);
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    // Resource nodes.
    for (const node of state.surface.nodes) {
      if (!node.active) continue;
      const y = world.terrainHeight(node.x);
      const bob = Math.sin(state.elapsed * 3 + node.x) * 2;
      context.fillStyle = RESOURCES[def.resource].color;
      context.save();
      context.translate(node.x, y - 14 + bob);
      context.rotate(Math.PI / 4);
      context.fillRect(-7, -7, 14, 14);
      context.restore();
      context.fillStyle = '#ffffff';
      context.fillRect(node.x - 2, y - 16 + bob, 4, 4);
    }
    // Rover.
    const rover = state.rover;
    const ry = world.terrainHeight(rover.x);
    context.fillStyle = '#dfe8ff';
    context.fillRect(rover.x - 16, ry - 16, 32, 10);
    context.fillStyle = def.color;
    context.fillRect(rover.x - 10, ry - 24, 18, 9);
    context.strokeStyle = '#dfe8ff';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(rover.x + 8, ry - 24);
    context.lineTo(rover.x + 14, ry - 34);
    context.stroke();
    context.fillStyle = '#1a2233';
    context.beginPath();
    context.arc(rover.x - 9, ry - 4, 6, 0, TAU);
    context.arc(rover.x + 9, ry - 4, 6, 0, TAU);
    context.fill();
    context.strokeStyle = '#9fb4d8';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(rover.x - 9, ry - 4, 6, 0, TAU);
    context.arc(rover.x + 9, ry - 4, 6, 0, TAU);
    context.stroke();
    text('E — launch back to orbit', FIELD.width / 2, FIELD.height - 14, 14, PALETTE.muted, 'center');
  }

  function drawHud(state, world) {
    context.fillStyle = 'rgba(5, 7, 15, 0.72)';
    context.fillRect(0, 0, FIELD.width, 36);
    text(fuelLabel(Math.round(state.fuel)), 16, 24, 16, state.fuel < 25 ? PALETTE.danger : PALETTE.text, 'left');
    bar(84, 10, 90, 14, state.fuel / 100, state.fuel < 25 ? PALETTE.danger : '#4fc3f7', '#1a2233');
    text(hullLabel(Math.round(state.hull)), 196, 24, 16, state.hull < 30 ? PALETTE.danger : PALETTE.text, 'left');
    bar(264, 10, 90, 14, state.hull / 100, state.hull < 30 ? PALETTE.danger : PALETTE.ok, '#1a2233');
    let x = 396;
    for (const key of Object.keys(RESOURCES)) {
      const res = RESOURCES[key];
      text(`${res.label} ${state.resources[key]}`, x, 24, 16, res.color, 'left');
      x += 118;
    }
    text(surveyedLabel(`${world.surveyedCount()}/5`), x + 6, 24, 16, PALETTE.gold, 'left');
    text(scoreLabel(world.score()), FIELD.width - 16, 24, 16, PALETTE.text, 'right');
  }

  /** Shorten a line with an ellipsis until it fits `maxWidth` at 13px. */
  function fitLine(value, maxWidth) {
    context.font = `bold 13px ${FONT}`;
    if (context.measureText(value).width <= maxWidth) return value;
    let cut = value.length;
    while (cut > 0 && context.measureText(value.slice(0, cut) + '…').width > maxWidth) cut -= 1;
    return value.slice(0, cut) + '…';
  }

  function drawLog(state, expanded) {
    const entries = expanded ? state.log.slice(-12) : state.log.slice(-6);
    if (entries.length === 0) return;
    const width = expanded ? 560 : 300;
    const lineH = 19;
    const height = 30 + entries.length * lineH + 8;
    const x = expanded ? (FIELD.width - width) / 2 : FIELD.width - width - 12;
    const y = expanded ? 52 : 44;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(expanded ? 'MISSION LOG — discoveries' : 'MISSION LOG', x + 12, y + 21, 14, PALETTE.gold, 'left');
    for (let index = 0; index < entries.length; index += 1) {
      text(fitLine(entries[index], width - 24), x + 12, y + 30 + (index + 1) * lineH, 13, PALETTE.text, 'left');
    }
  }

  function drawHint(state) {
    if (state.mode === 'orbit') {
      const near = state.planets.some((p) => !p.scanned && Math.hypot(state.ship.x - p.x, state.ship.y - p.y) - p.def.radius < 78);
      const nearScanned = state.planets.some((p) => p.scanned && Math.hypot(state.ship.x - p.x, state.ship.y - p.y) - p.def.radius < 64);
      if (near) text('Press E to SCAN this planet', FIELD.width / 2, FIELD.height - 16, 16, PALETTE.gold, 'center');
      else if (nearScanned) text('Press E to LAND the rover', FIELD.width / 2, FIELD.height - 16, 16, PALETTE.gold, 'center');
      else text('WASD / arrows to thrust — click a planet to autopilot there — E to scan / land', FIELD.width / 2, FIELD.height - 16, 14, PALETTE.muted, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 120 + lines.length * 30 + 56;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    text(title, FIELD.width / 2, y + 64, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 116 + index * 30, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.gold, 'center');
  }

  /** Paint one frame: the scene, then the HUD or a panel for the screen the game is on. */
  function draw(state, world, screen, best, opts) {
    const thrusting = Boolean(opts && opts.thrusting);
    const logOpen = Boolean(opts && opts.logOpen);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (state.mode === 'surface' && screen !== SCREEN_TITLE) drawSurface(state, world, logOpen);
    else drawOrbit(state, thrusting);
    if (screen === SCREEN_TITLE) {
      drawPanel('VOIDLIGHT SURVEY', [
        'Pilot a survey ship across a living star system.',
        'Scan all 5 planets, land the rover, collect 100 resource units.',
        'WASD / arrows to thrust — click to set a nav target — E to scan and land.',
        best > 0 ? bestLabel(best) : '',
      ], 'Press Space or click to launch');
      return;
    }
    drawHud(state, world);
    drawLog(state, logOpen);
    if (screen === SCREEN_PLAY) drawHint(state);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The star system will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('SURVEY LOST', [
        `Score ${world.score()} — best ${best}`,
        `Surveyed ${world.surveyedCount()} of 5 planets, collected ${world.totalResources()} units`,
      ], 'Press R to try again');
    } else if (screen === SCREEN_WIN) {
      const total = Math.floor(state.winTime);
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      drawPanel('SURVEY COMPLETE', [
        `All 5 planets surveyed — ${world.totalResources()} resource units collected`,
        `Time ${mm}:${ss} — score ${world.score()}`,
      ], 'Press R to survey again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
