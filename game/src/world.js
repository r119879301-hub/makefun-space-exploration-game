// The game's rules and state, with no drawing and no browser in it: the ship, its fuel and
// hull, the seven sites worth reaching, the drifting asteroids and fuel cells, the survey
// channel, the scan pulse, the station refuel trade, the discovery log, and the win and loss
// conditions. step() advances one fixed step and returns what happened as bit flags, so the
// caller can react without the world knowing about screens or sound.

import { ASTEROID, FUEL_CELL, SCORE, SHIP, SITES, STATION, SURVEY, WORLD } from './config.js';
import { range } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_COLLECT = 2;
export const EVENT_SURVEY = 4;
export const EVENT_SCAN = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_FUEL_LOW = 64;
export const EVENT_TICK = 128;

const FUEL_MAX = 100;
const PARTICLE_POOL = 240;

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const ship = {
    x: STATION.x, y: STATION.y, vx: 0, vy: 0, angle: -Math.PI / 2,
    thrusting: false, invulnerable: 0, surveyProgress: 0, surveyTarget: null,
  };
  const sites = SITES.map((site) => ({ ...site, yield: { ...site.yield }, charted: false, revealUntil: 0 }));
  const asteroids = [];
  for (let index = 0; index < ASTEROID.count; index += 1) {
    asteroids.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 0, spin: 0, angle: 0 });
  }
  const cells = [];
  for (let index = 0; index < FUEL_CELL.count; index += 1) {
    cells.push({ active: false, x: 0, y: 0 });
  }
  const particles = [];
  for (let index = 0; index < PARTICLE_POOL; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  }
  const log = [];
  const state = {
    ship, sites, asteroids, cells, particles, log,
    fuel: SHIP.fuel, hull: SHIP.hull, minerals: 0, data: 0, charted: 0,
    score: 0, bonus: 0, elapsed: 0, status: 'playing',
    scan: { active: false, x: 0, y: 0, radius: 0, t: 0 },
    scanCooldown: 0, waypoint: null, refuelling: false, fuelLowWarned: false,
    tickMark: 0,
  };

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) {
      if (!particles[index].active) return particles[index];
    }
    return null;
  }

  function burst(x, y, count, color, speed, life, size) {
    for (let index = 0; index < count; index += 1) {
      const particle = freeParticle();
      if (particle === null) return;
      const angle = random() * Math.PI * 2;
      const power = speed * (0.4 + random() * 0.6);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * power;
      particle.vy = Math.sin(angle) * power;
      particle.life = life * (0.6 + random() * 0.4);
      particle.maxLife = particle.life;
      particle.size = size * (0.7 + random() * 0.6);
      particle.color = color;
    }
  }

  function writeLog(text, kind) {
    log.unshift({ time: state.elapsed, text, kind: kind || 'info' });
    if (log.length > 24) log.length = 24;
  }

  function placeClear(x, y, clearance) {
    if (distance(x, y, STATION.x, STATION.y) < clearance + 160) return false;
    for (const site of sites) {
      if (distance(x, y, site.x, site.y) < clearance + site.radius + 60) return false;
    }
    return true;
  }

  function scatter() {
    for (const rock of asteroids) {
      let x = 0;
      let y = 0;
      do {
        x = range(random, 60, WORLD.width - 60);
        y = range(random, 60, WORLD.height - 60);
      } while (!placeClear(x, y, 0));
      const angle = random() * Math.PI * 2;
      const speed = range(random, ASTEROID.minSpeed, ASTEROID.maxSpeed);
      rock.x = x;
      rock.y = y;
      rock.vx = Math.cos(angle) * speed;
      rock.vy = Math.sin(angle) * speed;
      rock.radius = range(random, ASTEROID.minRadius, ASTEROID.maxRadius);
      rock.spin = range(random, -1.2, 1.2);
      rock.angle = random() * Math.PI * 2;
    }
    for (const cell of cells) {
      let x = 0;
      let y = 0;
      do {
        x = range(random, 80, WORLD.width - 80);
        y = range(random, 80, WORLD.height - 80);
      } while (!placeClear(x, y, 40));
      cell.active = true;
      cell.x = x;
      cell.y = y;
    }
  }

  function recomputeScore() {
    state.score = state.data * SCORE.perData + state.minerals * SCORE.perMineral + state.charted * SCORE.perSystem;
  }

  function reset() {
    ship.x = STATION.x;
    ship.y = STATION.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.invulnerable = 0;
    ship.surveyProgress = 0;
    ship.surveyTarget = null;
    for (const site of sites) {
      site.charted = false;
      site.revealUntil = 0;
    }
    for (const particle of particles) particle.active = false;
    log.length = 0;
    state.fuel = SHIP.fuel;
    state.hull = SHIP.hull;
    state.minerals = 0;
    state.data = 0;
    state.charted = 0;
    state.score = 0;
    state.bonus = 0;
    state.elapsed = 0;
    state.status = 'playing';
    state.scan.active = false;
    state.scanCooldown = 0;
    state.waypoint = null;
    state.refuelling = false;
    state.fuelLowWarned = false;
    state.tickMark = 0;
    scatter();
    writeLog('Launched from Haven Station. Chart all 7 systems in the Reach.', 'info');
  }

  /** Fire the scan pulse: reveals uncharted sites nearby for a few seconds. */
  function scan() {
    if (state.status !== 'playing' || state.scanCooldown > 0 || state.fuel < SURVEY.scanCost) return false;
    state.fuel -= SURVEY.scanCost;
    state.scanCooldown = SURVEY.scanCooldown;
    state.scan.active = true;
    state.scan.x = ship.x;
    state.scan.y = ship.y;
    state.scan.radius = 0;
    state.scan.t = 0;
    for (const site of sites) {
      if (!site.charted && distance(ship.x, ship.y, site.x, site.y) <= SURVEY.scanRadius) {
        site.revealUntil = state.elapsed + SURVEY.scanReveal;
      }
    }
    return true;
  }

  function setWaypoint(siteId) {
    state.waypoint = siteId;
  }

  function clearWaypoint() {
    state.waypoint = null;
  }

  /**
   * One fixed step. `thrust` is the held thrust direction ({x, y}, each -1, 0 or 1) and
   * `surveying` is whether the survey key is held. Returns what happened as EVENT_* flags.
   */
  function step(dt, thrust, surveying) {
    let events = 0;
    if (state.status !== 'playing') return events;
    state.elapsed += dt;
    if (state.scanCooldown > 0) state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // Thrust: push the ship, burn fuel, leave exhaust behind.
    const thrusting = (thrust.x !== 0 || thrust.y !== 0) && state.fuel > 0;
    ship.thrusting = thrusting;
    if (thrusting) {
      const length = Math.sqrt(thrust.x * thrust.x + thrust.y * thrust.y);
      ship.vx += (thrust.x / length) * SHIP.thrust * dt;
      ship.vy += (thrust.y / length) * SHIP.thrust * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuelBurn * dt);
      const back = Math.atan2(thrust.y, thrust.x) + Math.PI;
      const particle = freeParticle();
      if (particle !== null) {
        particle.active = true;
        particle.x = ship.x + Math.cos(back) * SHIP.radius;
        particle.y = ship.y + Math.sin(back) * SHIP.radius;
        particle.vx = Math.cos(back) * 90 + range(random, -18, 18);
        particle.vy = Math.sin(back) * 90 + range(random, -18, 18);
        particle.life = 0.35;
        particle.maxLife = 0.35;
        particle.size = 3;
        particle.color = Math.random() < 0.5 ? '#ffb347' : '#5fd3ff';
      }
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The Reach has an edge: the ship bounces off it instead of leaving the map.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD.width - SHIP.radius) { ship.x = WORLD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD.height - SHIP.radius) { ship.y = WORLD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }
    // The ship turns to face where it is going, at a limited turn rate.
    if (speed > 20) {
      const wanted = Math.atan2(ship.vy, ship.vx);
      let diff = wanted - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
      ship.angle += turn;
    }

    // Planets are solid: the ship slides off them instead of flying through.
    for (const site of sites) {
      const d = distance(ship.x, ship.y, site.x, site.y);
      const min = site.radius + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (ship.x - site.x) / d;
        const ny = (ship.y - site.y) / d;
        ship.x = site.x + nx * min;
        ship.y = site.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= into * nx * 1.4;
          ship.vy -= into * ny * 1.4;
        }
      }
    }

    // The scan ring expands and fades.
    if (state.scan.active) {
      state.scan.t += dt;
      state.scan.radius = SURVEY.scanRadius * Math.min(1, state.scan.t / 0.9);
      if (state.scan.t > 1.4) state.scan.active = false;
    }

    // Station refuel: sit close, trade minerals for fuel.
    state.refuelling = false;
    if (distance(ship.x, ship.y, STATION.x, STATION.y) < STATION.refuelRadius && state.fuel < FUEL_MAX && state.minerals > 0) {
      const gain = Math.min(STATION.refuelRate * dt, FUEL_MAX - state.fuel);
      const cost = gain / STATION.mineralsPerFuel;
      const paid = Math.min(cost, state.minerals);
      const actual = paid * STATION.mineralsPerFuel;
      if (actual > 0) {
        state.fuel += actual;
        state.minerals -= paid;
        state.refuelling = true;
      }
    }

    // Surveying: hold the key, slow and close, and the channel fills.
    let target = null;
    let best = Infinity;
    for (const site of sites) {
      if (site.charted) continue;
      const d = distance(ship.x, ship.y, site.x, site.y) - site.radius;
      if (d < SURVEY.range && d < best) {
        best = d;
        target = site;
      }
    }
    ship.surveyTarget = target;
    if (target !== null && surveying && speed < SURVEY.maxSpeed && state.fuel > 0) {
      ship.surveyProgress += dt;
      state.fuel = Math.max(0, state.fuel - SHIP.surveyBurn * dt);
      const mark = Math.floor(ship.surveyProgress / 0.5);
      if (mark > state.tickMark) {
        state.tickMark = mark;
        events |= EVENT_TICK;
      }
      if (Math.random() < dt * 14) {
        const particle = freeParticle();
        if (particle !== null) {
          const angle = random() * Math.PI * 2;
          particle.active = true;
          particle.x = target.x + Math.cos(angle) * target.radius * 0.8;
          particle.y = target.y + Math.sin(angle) * target.radius * 0.8;
          particle.vx = 0;
          particle.vy = -24;
          particle.life = 0.6;
          particle.maxLife = 0.6;
          particle.size = 2.5;
          particle.color = '#5fd3ff';
        }
      }
      if (ship.surveyProgress >= SURVEY.seconds) {
        target.charted = true;
        state.charted += 1;
        state.data += target.yield.data;
        state.minerals += target.yield.minerals;
        state.fuel = Math.min(FUEL_MAX, state.fuel + target.yield.fuel);
        ship.surveyProgress = 0;
        state.tickMark = 0;
        recomputeScore();
        const parts = [];
        if (target.yield.data > 0) parts.push(`+${target.yield.data} data`);
        if (target.yield.minerals > 0) parts.push(`+${target.yield.minerals} minerals`);
        if (target.yield.fuel > 0) parts.push(`+${target.yield.fuel} fuel`);
        writeLog(`Charted ${target.name} — ${target.kind}. ${parts.join(', ')}.`, 'discovery');
        writeLog(target.note, 'info');
        burst(target.x, target.y, 26, '#5fd3ff', 130, 0.9, 3);
        events |= EVENT_SURVEY;
      }
    } else {
      ship.surveyProgress = 0;
      state.tickMark = 0;
    }

    // Asteroids drift, wrap at the edge, and hurt when they hit the ship.
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < -40) rock.x = WORLD.width + 40;
      if (rock.x > WORLD.width + 40) rock.x = -40;
      if (rock.y < -40) rock.y = WORLD.height + 40;
      if (rock.y > WORLD.height + 40) rock.y = -40;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius && ship.invulnerable === 0) {
        state.hull -= ASTEROID.damage;
        ship.invulnerable = ASTEROID.invulnerable;
        const nx = d > 0.01 ? (ship.x - rock.x) / d : 1;
        const ny = d > 0.01 ? (ship.y - rock.y) / d : 0;
        ship.vx = nx * 220;
        ship.vy = ny * 220;
        burst(ship.x, ship.y, 18, '#ff6a5e', 170, 0.7, 3);
        writeLog(`Hull hit by an asteroid — ${Math.max(0, Math.round(state.hull))} hull left.`, 'warning');
        events |= EVENT_HIT;
      }
    }

    // Fuel cells: fly through one to take its fuel.
    for (const cell of cells) {
      if (!cell.active) continue;
      if (distance(ship.x, ship.y, cell.x, cell.y) < SHIP.radius + FUEL_CELL.radius + 6) {
        cell.active = false;
        state.fuel = Math.min(FUEL_MAX, state.fuel + FUEL_CELL.fuel);
        writeLog(`Fuel cache secured (+${FUEL_CELL.fuel} fuel).`, 'info');
        burst(cell.x, cell.y, 14, '#ffb347', 110, 0.7, 3);
        events |= EVENT_COLLECT;
      }
    }

    // Particles age and die.
    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }

    // Low fuel warning, once per crossing.
    if (state.fuel < 20 && !state.fuelLowWarned) {
      state.fuelLowWarned = true;
      writeLog('Fuel low — find a cache, survey Zephyria, or return to Haven Station.', 'warning');
      events |= EVENT_FUEL_LOW;
    } else if (state.fuel >= 25) {
      state.fuelLowWarned = false;
    }

    // Win and loss.
    if (state.charted === sites.length) {
      state.bonus = Math.round(state.fuel) + Math.round(state.hull);
      state.score += state.bonus;
      state.status = 'won';
      writeLog(`Survey complete — the Reach is charted. Final score ${state.score}.`, 'discovery');
      events |= EVENT_WIN;
    } else if (state.fuel <= 0) {
      state.status = 'stranded';
      writeLog('Out of fuel — the Kestrel drifts, dark and silent.', 'warning');
      events |= EVENT_LOSE;
    } else if (state.hull <= 0) {
      state.status = 'destroyed';
      writeLog('Hull failure — the Kestrel is lost.', 'warning');
      events |= EVENT_LOSE;
    }
    return events;
  }

  reset();
  return { state, reset, step, scan, setWaypoint, clearWaypoint };
}
