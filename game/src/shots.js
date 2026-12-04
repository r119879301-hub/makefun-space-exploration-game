// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by an autopilot that flies
// the way a careful player would — pick the nearest uncharted world, burn toward it, brake,
// hold the survey key — so the frame is what a short game really looks like, and the same
// seed always gives the same frame. The end scene plays until the survey is complete.

import { SHIP, STATION, SURVEY, STEP } from './config.js';
import { EVENT_LOSE, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 35;
const SCAN_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** How far ahead the pilot plans its speed: it slows as it closes on a target. */
const APPROACH = 0.55;
const CRUISE = 300;
const DEAD_ZONE = 12;

function distance(ax, ay, bx, by) {
  return Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
}

/** The nearest uncharted site, or null when the survey is done. */
function nearestSite(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of state.sites) {
    if (site.charted) continue;
    const d = distance(state.ship.x, state.ship.y, site.x, site.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/** The nearest fuel canister still drifting, or null when none is left. */
function nearestCell(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const cell of state.cells) {
    if (!cell.active) continue;
    const d = distance(state.ship.x, state.ship.y, cell.x, cell.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = cell;
    }
  }
  return best;
}

/** Whether any uncharted site is currently revealed by a scan. */
function anyRevealed(state) {
  return state.sites.some((site) => !site.charted && site.revealUntil > state.elapsed);
}

/**
 * Fly the ship: a proportional controller that aims for a target point, slows as it closes,
 * brakes when it is moving too fast for a survey, and holds the survey key when it is close
 * and slow. It watches the fuel gauge: below 45 it switches into refuel mode and stays
 * there until the tank is back above 85 (hysteresis, so it never flaps between the two).
 * In refuel mode it heads for the nearest fuel cell, and when the canisters are gone it
 * docks at Haven Station and trades minerals for fuel. Rocks get a repulsion field so the
 * ship slips around them instead of ploughing through them.
 * Returns a function taking the state and giving {thrust: {x, y}, surveying: boolean, scan: boolean}.
 */
export function createAutopilot() {
  let refuelling = false;

  return function autopilot(state) {
    const ship = state.ship;
    const site = nearestSite(state);
    if (state.fuel < 45) refuelling = true;
    if (refuelling && state.fuel >= 85) refuelling = false;

    let target = null;
    if (refuelling) {
      const cell = nearestCell(state);
      if (cell) target = { x: cell.x, y: cell.y };
      else if (state.minerals > 0) target = { x: STATION.x, y: STATION.y };
      else if (site !== null) target = { x: site.x, y: site.y };
    }
    if (target === null && site !== null) target = { x: site.x, y: site.y };
    if (target === null) return { thrust: { x: 0, y: 0 }, surveying: false, scan: false };

    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    const targetIsSite = site !== null && target.x === site.x && target.y === site.y;

    // Close to an uncharted world and slow enough: hold still and survey.
    let wantSurvey = false;
    if (targetIsSite && dist - site.radius < SURVEY.range && speed < SURVEY.maxSpeed) {
      wantSurvey = true;
    }

    // Scan when nothing is revealed and the pulse is ready — the pilot finds worlds this way.
    const scan = site !== null && !anyRevealed(state) && state.scanCooldown === 0 && state.fuel > 45;

    if (wantSurvey) {
      // Counter-thrust just enough to stay slow while the channel fills.
      const thrust = { x: 0, y: 0 };
      if (speed > 40) {
        thrust.x = ship.vx > 0 ? -1 : 1;
        thrust.y = ship.vy > 0 ? -1 : 1;
      }
      return { thrust, surveying: true, scan: false };
    }

    // A floor on the approach speed: without one, the proportional slowdown
    // shrinks the steering error below the dead zone while the ship is still
    // outside a fuel cell's 30px pickup radius, and the ship parks there
    // forever. The floor keeps it closing until it is inside the pickup.
    const wantedSpeed = dist <= 15 ? dist * APPROACH : Math.max(70, Math.min(CRUISE, dist * APPROACH));
    let wantedVx = dist > 0.01 ? (dx / dist) * wantedSpeed : 0;
    let wantedVy = dist > 0.01 ? (dy / dist) * wantedSpeed : 0;
    // In the survey zone but still too fast: brake in place instead of flying
    // at the planet — flying into it just bounces the ship back out again.
    const inZone = targetIsSite && dist - site.radius < SURVEY.range;
    if (inZone && speed >= SURVEY.maxSpeed) {
      wantedVx = 0;
      wantedVy = 0;
    }
    // Rock avoidance: a repulsion field around every nearby asteroid.
    for (const rock of state.asteroids) {
      const rockDistance = distance(ship.x, ship.y, rock.x, rock.y);
      if (rockDistance < 140 && rockDistance > 0.01) {
        const push = (1 - rockDistance / 140) * 220;
        wantedVx += ((ship.x - rock.x) / rockDistance) * push;
        wantedVy += ((ship.y - rock.y) / rockDistance) * push;
      }
    }
    const steerX = wantedVx - ship.vx;
    const steerY = wantedVy - ship.vy;
    const thrust = {
      x: steerX > DEAD_ZONE ? 1 : steerX < -DEAD_ZONE ? -1 : 0,
      y: steerY > DEAD_ZONE ? 1 : steerY < -DEAD_ZONE ? -1 : 0,
    };
    return { thrust, surveying: false, scan };
  };
}

function runSteps(world, seconds, drive) {
  for (let index = 0; index < seconds / SAMPLE; index += 1) {
    const control = drive(world.state);
    if (control.scan) world.scan();
    const events = world.step(SAMPLE, control.thrust, control.surveying);
    if (events & (EVENT_WIN | EVENT_LOSE)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    runSteps(world, START_SECONDS, () => ({ thrust: { x: 0, y: 0 }, surveying: false, scan: false }));
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'scan') {
    runSteps(world, SCAN_SECONDS, createAutopilot());
    if (!world.scan()) {
      world.state.scanCooldown = 0;
      world.scan();
    }
    runSteps(world, 0.45, () => ({ thrust: { x: 0, y: 0 }, surveying: false, scan: false }));
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    const events = runSteps(world, END_LIMIT_SECONDS, createAutopilot());
    const won = world.state.status === 'won';
    return { screen: won ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score, events };
  }
  runSteps(world, PLAY_SECONDS, createAutopilot());
  return { screen: SCREEN_PLAY, best: world.state.score };
}
