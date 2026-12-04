// Drawing only: the world's state and the current screen in, pixels out. The camera follows
// the ship across the 2400 x 1800 Reach and shows a 1280 x 720 window of it; the HUD, the
// discovery log, the minimap and the panels are drawn on top. Every planet, rock and star is
// drawn from numbers at run time — there are no image files.

import { FONT, PALETTE, SITES, STATION, VIEW, WORLD } from './config.js';
import { createRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };
const LOG = { x: 996, y: 76, width: 268, height: 396 };
const MAP = { x: 16, y: 556, width: 200, height: 150 };

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function createRenderer(canvas, seed) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const viewCss = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const random = createRandom(seed ^ 0x9e3779b9);
  const stars = [];
  for (let index = 0; index < 240; index += 1) {
    stars.push({
      x: random() * VIEW.width * 2,
      y: random() * VIEW.height * 2,
      layer: index % 3 === 0 ? 0.25 : index % 3 === 1 ? 0.5 : 1,
      size: 0.6 + random() * 1.7,
      bright: 0.35 + random() * 0.65,
    });
  }
  const nebulae = [];
  for (let index = 0; index < 5; index += 1) {
    nebulae.push({
      x: range(random, 200, WORLD.width - 200),
      y: range(random, 200, WORLD.height - 200),
      radius: range(random, 260, 520),
      color: index % 2 === 0 ? PALETTE.nebulaA : PALETTE.nebulaB,
    });
  }
  const rockShapes = new Map();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    viewCss.scale = Math.min(cssWidth / VIEW.width, cssHeight / VIEW.height);
    viewCss.x = (cssWidth - VIEW.width * viewCss.scale) / 2;
    viewCss.y = (cssHeight - VIEW.height * viewCss.scale) / 2;
    view.scale = viewCss.scale * ratio;
    view.x = viewCss.x * ratio;
    view.y = viewCss.y * ratio;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Canvas pixels (from a click) back to world coordinates. */
  function screenToWorld(px, py) {
    return {
      x: (px - viewCss.x) / viewCss.scale + camera.x,
      y: (py - viewCss.y) / viewCss.scale + camera.y,
    };
  }

  function rockVerts(rock) {
    let verts = rockShapes.get(rock);
    if (verts) return verts;
    verts = [];
    const count = 9;
    const rockRandom = createRandom((rock.x | 0) * 31 + (rock.y | 0) * 17 + 7);
    for (let index = 0; index < count; index += 1) {
      verts.push(0.72 + rockRandom() * 0.4);
    }
    rockShapes.set(rock, verts);
    return verts;
  }

  function drawBackground(state) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    // Nebulae drift with the camera at full depth; stars parallax in three layers.
    for (const nebula of nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.5;
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    context.globalAlpha = 1;
    for (const star of stars) {
      const x = camera.x + ((((star.x - camera.x * star.layer) % VIEW.width) + VIEW.width) % VIEW.width);
      const y = camera.y + ((((star.y - camera.y * star.layer) % VIEW.height) + VIEW.height) % VIEW.height);
      context.globalAlpha = star.bright;
      context.fillStyle = PALETTE.star;
      context.fillRect(x, y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawStation(state) {
    const { x, y } = STATION;
    context.save();
    context.translate(x, y);
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, STATION.radius, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.arc(0, 0, STATION.radius - 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.accent;
    context.fillRect(-18, -4, 36, 8);
    context.fillRect(-4, -18, 8, 36);
    context.beginPath();
    context.arc(0, 0, 7, 0, Math.PI * 2);
    context.fillStyle = PALETTE.gold;
    context.fill();
    context.restore();
    text('HAVEN STATION', x, y - STATION.radius - 12, 15, PALETTE.muted, 'center');
    if (state.refuelling) text('REFUELLING…', x, y + STATION.radius + 26, 15, PALETTE.fuel, 'center');
  }

  function drawSite(site, elapsed) {
    const revealed = site.charted || site.revealUntil > elapsed;
    if (!revealed) return;
    context.save();
    context.translate(site.x, site.y);
    // Atmosphere glow.
    const glow = context.createRadialGradient(0, 0, site.radius * 0.7, 0, 0, site.radius * 1.5);
    glow.addColorStop(0, site.color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = 0.28;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, site.radius * 1.5, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    // Body.
    const body = context.createRadialGradient(-site.radius * 0.35, -site.radius * 0.35, site.radius * 0.1, 0, 0, site.radius);
    body.addColorStop(0, site.color);
    body.addColorStop(1, site.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(0, 0, site.radius, 0, Math.PI * 2);
    context.fill();
    if (site.ring) {
      context.strokeStyle = 'rgba(223, 232, 255, 0.55)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(0, 0, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    if (site.id === 'cinder') {
      context.strokeStyle = 'rgba(255, 190, 90, 0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-site.radius * 0.5, -site.radius * 0.2);
      context.quadraticCurveTo(0, site.radius * 0.3, site.radius * 0.55, site.radius * 0.1);
      context.moveTo(-site.radius * 0.2, site.radius * 0.5);
      context.quadraticCurveTo(site.radius * 0.2, site.radius * 0.1, site.radius * 0.3, -site.radius * 0.45);
      context.stroke();
    }
    if (site.id === 'glaciem' || site.id === 'virelia') {
      context.fillStyle = 'rgba(255,255,255,0.35)';
      context.beginPath();
      context.arc(-site.radius * 0.3, -site.radius * 0.35, site.radius * 0.22, 0, Math.PI * 2);
      context.arc(site.radius * 0.35, site.radius * 0.3, site.radius * 0.16, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    const label = site.charted ? `✓ ${site.name}` : site.name;
    text(label, site.x, site.y - site.radius - 12, 16, site.charted ? PALETTE.good : PALETTE.text, 'center');
    text(site.kind, site.x, site.y + site.radius + 22, 13, PALETTE.muted, 'center');
  }

  function drawAsteroid(rock) {
    const verts = rockVerts(rock);
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.angle);
    context.fillStyle = '#5a6274';
    context.strokeStyle = '#7d8698';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let index = 0; index < verts.length; index += 1) {
      const angle = (index / verts.length) * Math.PI * 2;
      const radius = rock.radius * verts[index];
      if (index === 0) context.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawFuelCell(cell, elapsed) {
    const pulse = 0.6 + 0.4 * Math.sin(elapsed * 4 + cell.x);
    context.save();
    context.translate(cell.x, cell.y);
    context.globalAlpha = 0.35 * pulse;
    context.fillStyle = PALETTE.fuel;
    context.beginPath();
    context.arc(0, 0, 18, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = '#3a2a12';
    context.strokeStyle = PALETTE.fuel;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = PALETTE.fuel;
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('F', 0, 1);
    context.restore();
  }

  function drawShip(state) {
    const ship = state.ship;
    const blink = ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting && !blink) {
      const flicker = 20 + 8 * Math.sin(state.elapsed * 42);
      const flame = context.createLinearGradient(-14, 0, -14 - flicker, 0);
      flame.addColorStop(0, '#ffe08a');
      flame.addColorStop(0.5, PALETTE.flame);
      flame.addColorStop(1, 'rgba(255, 90, 60, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-14 - flicker, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    if (!blink) {
      context.fillStyle = PALETTE.ship;
      context.strokeStyle = '#7d8698';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-10, -11);
      context.lineTo(-6, 0);
      context.lineTo(-10, 11);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.arc(6, 0, 4.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.gold;
      context.fillRect(-14, -3, 5, 6);
    }
    context.restore();
    // Survey channel ring.
    if (ship.surveyProgress > 0 && ship.surveyTarget) {
      const fraction = ship.surveyProgress / 2.5;
      context.strokeStyle = 'rgba(95, 211, 255, 0.35)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(ship.x, ship.y, 30, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = PALETTE.accent;
      context.beginPath();
      context.arc(ship.x, ship.y, 30, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
      context.stroke();
      text(`SURVEYING ${Math.round(fraction * 100)}%`, ship.x, ship.y - 42, 14, PALETTE.accent, 'center');
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawScan(state) {
    if (!state.scan.active) return;
    const fade = Math.max(0, 1 - state.scan.t / 1.4);
    context.strokeStyle = `rgba(95, 211, 255, ${0.7 * fade})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(state.scan.x, state.scan.y, state.scan.radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(95, 211, 255, ${0.25 * fade})`;
    context.lineWidth = 10;
    context.beginPath();
    context.arc(state.scan.x, state.scan.y, state.scan.radius * 0.92, 0, Math.PI * 2);
    context.stroke();
  }

  function drawEdgeHints(state) {
    for (const site of state.sites) {
      const revealed = site.charted || site.revealUntil > state.elapsed;
      if (!revealed) continue;
      const sx = site.x - camera.x;
      const sy = site.y - camera.y;
      if (sx > -20 && sx < VIEW.width + 20 && sy > -20 && sy < VIEW.height + 20) continue;
      const cx = clamp(sx, 30, VIEW.width - 30);
      const cy = clamp(sy, 30, VIEW.height - 30);
      const angle = Math.atan2(sy - cy, sx - cx);
      context.save();
      context.translate(cx, cy);
      context.rotate(angle);
      context.fillStyle = site.charted ? PALETTE.good : PALETTE.waypoint;
      context.beginPath();
      context.moveTo(10, 0);
      context.lineTo(-7, -7);
      context.lineTo(-7, 7);
      context.closePath();
      context.fill();
      context.restore();
    }
  }

  function drawWaypoint(state) {
    if (!state.waypoint) return;
    const site = state.sites.find((entry) => entry.id === state.waypoint);
    if (!site || site.charted) return;
    const ship = state.ship;
    context.save();
    context.strokeStyle = 'rgba(242, 201, 76, 0.6)';
    context.lineWidth = 2;
    context.setLineDash([8, 8]);
    context.beginPath();
    context.moveTo(ship.x, ship.y);
    context.lineTo(site.x, site.y);
    context.stroke();
    context.setLineDash([]);
    const dist = Math.round(Math.sqrt((site.x - ship.x) ** 2 + (site.y - ship.y) ** 2));
    text(`${site.name} · ${dist}m`, (ship.x + site.x) / 2, (ship.y + site.y) / 2 - 10, 14, PALETTE.waypoint, 'center');
    context.restore();
  }

  function drawBar(x, y, width, height, fraction, color, label, valueText) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text(label, x, y - 6, 12, PALETTE.muted, 'left', 'alphabetic');
    text(valueText, x + width + 8, y + height - 2, 14, PALETTE.text, 'left', 'alphabetic');
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(5, 7, 15, 0.72)';
    context.fillRect(0, 0, VIEW.width, 64);
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(0, 64, VIEW.width, 1);
    drawBar(20, 30, 170, 12, state.fuel / 100, state.fuel < 25 ? PALETTE.bad : PALETTE.fuel, 'FUEL', `${Math.round(state.fuel)}`);
    drawBar(230, 30, 170, 12, state.hull / 100, state.hull < 30 ? PALETTE.bad : PALETTE.hull, 'HULL', `${Math.round(state.hull)}`);
    text(`MINERALS  ${state.minerals}`, 440, 40, 17, PALETTE.gold, 'left', 'alphabetic');
    text(`DATA  ${state.data}`, 580, 40, 17, PALETTE.accent, 'left', 'alphabetic');
    text(`SYSTEMS  ${state.charted}/7`, 700, 40, 17, PALETTE.text, 'left', 'alphabetic');
    text(`SCORE  ${state.score}`, 850, 40, 19, PALETTE.text, 'left', 'alphabetic');
    const minutes = Math.floor(state.elapsed / 60);
    const seconds = Math.floor(state.elapsed % 60);
    text(`T+${minutes}:${String(seconds).padStart(2, '0')}`, 1180, 40, 17, PALETTE.muted, 'left', 'alphabetic');
    if (state.scanCooldown > 0) text(`SCAN ${state.scanCooldown.toFixed(1)}s`, 1000, 40, 14, PALETTE.muted, 'left', 'alphabetic');
  }

  function drawLog(state) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(LOG.x, LOG.y, LOG.width, LOG.height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(LOG.x, LOG.y, LOG.width, LOG.height);
    text('DISCOVERY LOG', LOG.x + 14, LOG.y + 24, 15, PALETTE.accent, 'left', 'alphabetic');
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG.x + 14, LOG.y + 34, LOG.width - 28, 1);
    let y = LOG.y + 58;
    const entries = state.log.slice(0, 6);
    if (entries.length === 0) {
      text('Nothing found yet.', LOG.x + 14, y, 14, PALETTE.muted, 'left', 'alphabetic');
      text('Scan (Space) to reveal', LOG.x + 14, y + 22, 14, PALETTE.muted, 'left', 'alphabetic');
      text('sites, then survey them.', LOG.x + 14, y + 44, 14, PALETTE.muted, 'left', 'alphabetic');
      return;
    }
    for (const entry of entries) {
      const minutes = Math.floor(entry.time / 60);
      const seconds = Math.floor(entry.time % 60);
      const stamp = `T+${minutes}:${String(seconds).padStart(2, '0')}`;
      const color = entry.kind === 'discovery' ? PALETTE.good : entry.kind === 'warning' ? PALETTE.bad : PALETTE.text;
      text(stamp, LOG.x + 14, y, 12, PALETTE.muted, 'left', 'alphabetic');
      const words = entry.text.split(' ');
      let line = '';
      let lineY = y + 16;
      context.font = `13px ${FONT}`;
      for (const word of words) {
        const next = line === '' ? word : `${line} ${word}`;
        if (context.measureText(next).width > LOG.width - 28 && line !== '') {
          text(line, LOG.x + 14, lineY, 13, color, 'left', 'alphabetic');
          line = word;
          lineY += 17;
        } else {
          line = next;
        }
      }
      if (line !== '') text(line, LOG.x + 14, lineY, 13, color, 'left', 'alphabetic');
      y = lineY + 24;
      if (y > LOG.y + LOG.height - 20) break;
    }
  }

  function drawMinimap(state) {
    const scaleX = MAP.width / WORLD.width;
    const scaleY = MAP.height / WORLD.height;
    context.fillStyle = PALETTE.panel;
    context.fillRect(MAP.x, MAP.y, MAP.width, MAP.height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(MAP.x, MAP.y, MAP.width, MAP.height);
    text('STAR MAP', MAP.x + 6, MAP.y + 14, 11, PALETTE.muted, 'left', 'alphabetic');
    context.fillStyle = PALETTE.text;
    context.fillRect(MAP.x + (STATION.x * scaleX) - 2, MAP.y + (STATION.y * scaleY) - 2, 4, 4);
    for (const site of state.sites) {
      const revealed = site.charted || site.revealUntil > state.elapsed;
      if (!revealed) continue;
      context.fillStyle = site.charted ? PALETTE.good : PALETTE.waypoint;
      context.beginPath();
      context.arc(MAP.x + site.x * scaleX, MAP.y + site.y * scaleY, site.charted ? 4 : 3, 0, Math.PI * 2);
      context.fill();
    }
    for (const cell of state.cells) {
      if (!cell.active) continue;
      context.fillStyle = PALETTE.fuel;
      context.fillRect(MAP.x + cell.x * scaleX - 1, MAP.y + cell.y * scaleY - 1, 2, 2);
    }
    context.strokeStyle = 'rgba(238, 242, 250, 0.5)';
    context.strokeRect(MAP.x + camera.x * scaleX, MAP.y + camera.y * scaleY, VIEW.width * scaleX, VIEW.height * scaleY);
    const ship = state.ship;
    context.fillStyle = '#ffffff';
    context.save();
    context.translate(MAP.x + ship.x * scaleX, MAP.y + ship.y * scaleY);
    context.rotate(ship.angle);
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-4, -4);
    context.lineTo(-4, 4);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawHint(state) {
    let hint = '';
    if (state.refuelling) hint = 'Refuelling at Haven Station — minerals for fuel';
    else if (state.ship.surveyTarget) hint = `Hold E to survey ${state.ship.surveyTarget.name}  ·  Space: scan pulse  ·  Click a planet: set waypoint`;
    else if (state.scanCooldown > 0) hint = 'WASD / arrows: thrust  ·  Space: scan pulse  ·  E: survey  ·  P: pause  ·  M: mute';
    else hint = 'WASD / arrows: thrust  ·  Space: scan pulse (reveals nearby sites)  ·  E: survey  ·  P: pause';
    text(hint, VIEW.width / 2, VIEW.height - 16, 15, PALETTE.muted, 'center', 'alphabetic');
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(5, 7, 15, 0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, VIEW.width / 2, y + 82, 46, accent || PALETTE.text, 'center', 'alphabetic');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, VIEW.width / 2, y + height - 38, 21, PALETTE.gold, 'center', 'alphabetic');
  }

  /** Paint one frame: the Reach, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    camera.x = clamp(state.ship.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    camera.y = clamp(state.ship.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    drawBackground(state);
    drawStation(state);
    for (const site of state.sites) drawSite(site, state.elapsed);
    for (const rock of state.asteroids) drawAsteroid(rock);
    for (const cell of state.cells) {
      if (cell.active) drawFuelCell(cell, state.elapsed);
    }
    drawScan(state);
    drawWaypoint(state);
    drawShip(state);
    drawParticles(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawEdgeHints(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Pilot the survey ship Kestrel across the Veridian Reach.',
        'Scan to find worlds, survey all 7 systems, and bring the chart home.',
        'Thrust: WASD or arrows  ·  Scan: Space  ·  Survey: hold E',
        'Click a planet to set a waypoint  ·  P: pause  ·  M: mute',
        '',
        `Best survey this visit: ${best}`,
      ];
      drawPanel('STARLIGHT SURVEY', lines, 'Press Space or click to launch', PALETTE.accent);
      return;
    }
    drawHud(state);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_PLAY) drawHint(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach waits for no one — except now.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      if (state.status === 'won') {
        const lines = [
          `All 7 systems charted  ·  Data ${state.data}  ·  Minerals ${state.minerals}`,
          `Fuel left ${Math.round(state.fuel)}  ·  Hull ${Math.round(state.hull)}  ·  Bonus +${state.bonus}`,
          '',
          `Final score ${state.score}`,
        ];
        drawPanel('SURVEY COMPLETE', lines, 'Press Space or click to fly again', PALETTE.good);
      } else if (state.status === 'stranded') {
        const lines = [
          `Systems charted ${state.charted}/7  ·  Data ${state.data}  ·  Minerals ${state.minerals}`,
          '',
          `Score ${state.score}`,
        ];
        drawPanel('STRANDED', lines, 'Press Space or click to fly again', PALETTE.bad);
      } else {
        const lines = [
          `Systems charted ${state.charted}/7  ·  Data ${state.data}  ·  Minerals ${state.minerals}`,
          '',
          `Score ${state.score}`,
        ];
        drawPanel('SHIP DESTROYED', lines, 'Press Space or click to fly again', PALETTE.bad);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld };
}
