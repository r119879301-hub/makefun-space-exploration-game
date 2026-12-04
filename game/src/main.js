// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over (won, stranded or
// destroyed). The best score lives for this visit only.
//
// ?seed=N fixes the Reach. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COLLECT, EVENT_FUEL_LOW, EVENT_HIT, EVENT_LOSE, EVENT_SURVEY, EVENT_TICK, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotState = {
        screen: scene.screen,
        status: world.state.status,
        charted: world.state.charted,
        fuel: Math.round(world.state.fuel),
        hull: Math.round(world.state.hull),
        minerals: world.state.minerals,
        data: world.state.data,
        score: world.state.score,
        log: world.state.log.length,
        elapsed: Math.round(world.state.elapsed),
      };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = 0;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all 7 systems. Watch your fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.setThrust(false);
    if (world.state.score > best) best = world.state.score;
    if (world.state.status === 'won') {
      audio.win();
      announce(`Survey complete. Final score ${world.state.score}.`);
    } else if (world.state.status === 'stranded') {
      audio.lose();
      announce(`Stranded out of fuel. Score ${world.state.score}.`);
    } else {
      audio.lose();
      announce(`Ship destroyed. Score ${world.state.score}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & (ACTION_CONFIRM | ACTION_SCAN) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      if (world.scan()) audio.scan();
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (click === null || screen !== SCREEN_PLAY) return;
    audio.unlock();
    const point = renderer.screenToWorld(click.x, click.y);
    let nearest = null;
    let nearestDistance = 90;
    for (const site of world.state.sites) {
      const d = Math.sqrt((site.x - point.x) ** 2 + (site.y - point.y) ** 2);
      if (d < nearestDistance) {
        nearestDistance = d;
        nearest = site;
      }
    }
    if (nearest !== null && !nearest.charted) {
      world.setWaypoint(nearest.id);
      audio.click();
      announce(`Waypoint set: ${nearest.name}.`);
    } else {
      world.clearWaypoint();
    }
  }

  function react(events) {
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_COLLECT) audio.collect();
    if (events & EVENT_SURVEY) audio.discovery();
    if (events & EVENT_TICK) audio.surveyTick();
    if (events & EVENT_FUEL_LOW) audio.lowFuel();
    if (events & EVENT_WIN) endGame();
    else if (events & EVENT_LOSE) endGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false);
      return;
    }
    const events = world.step(STEP, input.thrust(), input.surveying());
    audio.setThrust(screen === SCREEN_PLAY && world.state.ship.thrusting);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting asteroids hit unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
