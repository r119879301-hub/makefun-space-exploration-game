// Every tuning number, colour and place name for Starlight Survey, in one place.
// The world is a 2400 x 1800 star map; the camera shows a 1280 x 720 window of it, so no
// rule below depends on the screen size. All art is drawn from these numbers at run time.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The ship: how hard it can push, how fast it can go, how long it takes to stop drifting. */
export const SHIP = {
  radius: 14,
  thrust: 320,
  maxSpeed: 340,
  drag: 0.45,
  turnRate: 9,
  hull: 100,
  fuel: 90,
  fuelBurn: 4.5,
  surveyBurn: 2,
};

/** Surveying: how close and how slow the ship must be, and how long a survey takes. */
export const SURVEY = {
  range: 84,
  maxSpeed: 70,
  seconds: 2.5,
  scanCost: 5,
  scanCooldown: 3,
  scanRadius: 820,
  scanReveal: 5,
};

/** Asteroids: how many drift in the Reach, how big they are, how hard they hit. */
export const ASTEROID = {
  count: 30,
  minRadius: 10,
  maxRadius: 26,
  minSpeed: 8,
  maxSpeed: 30,
  damage: 10,
  invulnerable: 1,
};

/** Fuel canisters drifting in the void: what one is worth, and how many there are. */
export const FUEL_CELL = { count: 10, radius: 10, fuel: 35 };

/** The home station: refuelling trades minerals for fuel while the ship sits close by. */
export const STATION = {
  x: 220,
  y: 900,
  radius: 52,
  refuelRadius: 120,
  refuelRate: 40,
  mineralsPerFuel: 8,
};

/** What a finished survey is worth, and what the final bonus adds. */
export const SCORE = { perData: 3, perMineral: 2, perSystem: 100 };

/**
 * The seven places worth reaching. Each one carries its own name, kind, colour, place on the
 * map, size, what a survey of it finds, and the line the discovery log writes about it.
 * `yield` is what the survey pays: data, minerals and fuel.
 */
export const SITES = [
  {
    id: 'virelia', name: 'Virelia Prime', kind: 'Ocean World', color: '#3fa7ff', dark: '#1d5f9e',
    x: 640, y: 380, radius: 46, yield: { data: 45, minerals: 10, fuel: 0 },
    note: 'Endless blue seas; biosigns in the shallows.',
  },
  {
    id: 'verdant', name: 'Verdant', kind: 'Jungle World', color: '#58c96b', dark: '#1f6b31',
    x: 1420, y: 300, radius: 44, yield: { data: 30, minerals: 20, fuel: 0 },
    note: 'A green world breathing under three moons.',
  },
  {
    id: 'theros', name: 'Theros', kind: 'Desert World', color: '#e0a458', dark: '#8a5a22',
    x: 2030, y: 420, radius: 40, yield: { data: 15, minerals: 30, fuel: 0 },
    note: 'Dune seas hide old riverbeds — and ore.',
  },
  {
    id: 'zephyria', name: 'Zephyria', kind: 'Gas Giant', color: '#d8a05a', dark: '#7a5222',
    x: 1240, y: 880, radius: 64, ring: true, yield: { data: 20, minerals: 0, fuel: 45 },
    note: 'Scooped hydrogen from the storm bands.',
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'Ice World', color: '#bfe6ff', dark: '#5d89a8',
    x: 520, y: 1480, radius: 42, yield: { data: 30, minerals: 15, fuel: 0 },
    note: 'Frozen oceans; something warm sleeps below.',
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'Volcanic World', color: '#ff6a3d', dark: '#8a2c12',
    x: 1980, y: 1450, radius: 38, yield: { data: 10, minerals: 35, fuel: 0 },
    note: 'Lava rivers, rich in heavy metals.',
  },
  {
    id: 'meridian', name: 'Meridian Derelict', kind: 'Abandoned Ark-Ship', color: '#9aa7b5', dark: '#4c5a68',
    x: 1150, y: 1560, radius: 30, yield: { data: 40, minerals: 25, fuel: 0 },
    note: 'A silent ark-ship; its logs are intact.',
  },
];

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  nebulaA: '#2a1b4d',
  nebulaB: '#0f3a3f',
  star: '#dfe8ff',
  panel: 'rgba(10, 16, 32, 0.88)',
  panelBorder: '#2c3d63',
  text: '#eef2fa',
  muted: '#93a1bd',
  accent: '#5fd3ff',
  gold: '#f2c94c',
  good: '#5fd68a',
  bad: '#ff6a5e',
  fuel: '#ffb347',
  hull: '#5fd68a',
  ship: '#dfe8ff',
  flame: '#ffb347',
  scan: '#5fd3ff',
  waypoint: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
