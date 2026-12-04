// VOIDLIGHT SURVEY — tuning, world layout and palette in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Star-system centre and the elliptical orbits the five planets ride on. */
export const STAR = { x: 640, y: 240, radius: 34 };

/** One planet: orbit shape, speed, colour, what it yields, and its survey flavour text. */
export const PLANETS = [
  { name: 'Thale',  rx: 120, ry: 74,  speed: 0.055, angle0: 0.6,  radius: 22, color: '#7fd4ff', dark: '#2b6f96', resource: 'ice',   flavor: 'cryovolcanoes venting frozen spray' },
  { name: 'Karg',   rx: 205, ry: 122, speed: 0.038, angle0: 2.4,  radius: 26, color: '#e07840', dark: '#8a3d16', resource: 'ferrite', flavor: 'rust-red ferrite dunes' },
  { name: 'Vey',    rx: 300, ry: 168, speed: 0.027, angle0: 4.2,  radius: 20, color: '#b78cff', dark: '#5e34a8', resource: 'xeno',  flavor: 'xenocrystal spires humming' },
  { name: 'Ostra',  rx: 395, ry: 196, speed: 0.020, angle0: 1.2,  radius: 24, color: '#e8d27a', dark: '#96792a', resource: 'relic', flavor: 'ancient relic ruins' },
  { name: 'Mire',   rx: 500, ry: 208, speed: 0.015, angle0: 5.3,  radius: 18, color: '#6fd68a', dark: '#2c7a44', resource: 'ice',   flavor: 'misty ice marshes' },
];

export const RESOURCES = {
  ferrite: { label: 'Ferrite', color: '#ff9a5c' },
  ice: { label: 'Ice', color: '#7fd4ff' },
  xeno: { label: 'Xenocrystal', color: '#c9a6ff' },
  relic: { label: 'Relic', color: '#ffe9a3' },
};

/** Resources needed, alongside surveying all five planets, to complete the survey. */
export const WIN_RESOURCES = 100;

export const SHIP = {
  radius: 11,
  accel: 260,
  drag: 0.35,
  maxSpeed: 320,
  fuelThrust: 4.5,
  fuelIdle: 0.15,
  scanRange: 78,
  landRange: 64,
};

export const ROVER = {
  accel: 420,
  maxSpeed: 170,
  collectRange: 26,
};

export const STATION = { x: 1090, y: 78, radius: 26 };
export const ANOMALY = { x: 150, y: 392, radius: 20 };
export const BELT = { rx: 452, ry: 186, count: 42, speed: 0.012 };
export const ASTEROID_HIT = 12;

export const FUEL_MAX = 100;
export const HULL_MAX = 100;

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e22',
  star: '#ffd9a0',
  panel: '#12182be6',
  panelEdge: '#2c3a66',
  text: '#eef1f5',
  muted: '#9aa7c7',
  gold: '#f2c94c',
  ship: '#dfe8ff',
  flame: '#ffb347',
  danger: '#e5534b',
  ok: '#6fd68a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidlight-survey.best';
