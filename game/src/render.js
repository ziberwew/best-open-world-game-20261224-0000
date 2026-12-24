// render.js — draws the living archipelago: terrain, roads, the Golden
// Route Ribbon, landmark structures, people, vehicles, weather and light.
// One job: world rendering. HUD and maps live in hud.js.

import { WORLD_W, WORLD_H, TILE, PALETTE, clamp, dist, hash2 } from './config.js';
import { TILES, TILE_COLS, TILE_ROWS, ROADS, LANDMARKS } from './world.js';
import { QUEST_CHAIN } from './quests.js';

const TILE_COLORS = {
  deep: '#17617f', shallow: '#3ea6bd', sand: '#eed9a4', grass: '#7ab75a',
  meadow: '#8ac464', forest: '#639f52', hill: '#93a05e', rock: '#8d8578',
  snow: '#f2f6f6', bridge: '#9a6b45',
};
// 0 = midnight, 0.32 = morning, 0.5 = noon, 0.78 = dusk.
export function daylightFactor(dayTime) {
  return clamp(Math.sin((dayTime - 0.22) / 0.62 * Math.PI), 0, 1);
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function labelPlate(ctx, x, y, text, accent = PALETTE.gold) {
  ctx.font = '700 15px Georgia, serif';
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = 'rgba(33,48,58,0.82)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 14, w, 28, 14); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fdf6df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

function drawTerrain(ctx, cam, view, t) {
  const c0 = clamp(Math.floor(cam.x / TILE), 0, TILE_COLS - 1);
  const c1 = clamp(Math.ceil((cam.x + view.w) / TILE), 0, TILE_COLS - 1);
  const r0 = clamp(Math.floor(cam.y / TILE), 0, TILE_ROWS - 1);
  const r1 = clamp(Math.ceil((cam.y + view.h) / TILE), 0, TILE_ROWS - 1);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const type = TILES[r][c];
    const x = c * TILE - cam.x, y = r * TILE - cam.y;
    ctx.fillStyle = TILE_COLORS[type];
    ctx.fillRect(x, y, TILE + 1, TILE + 1);
    const h1 = hash2(c, r), h2 = hash2(r, c * 3);
    if (type === 'deep' || type === 'shallow') {
      // Animated wavelets drifting with the wind.
      ctx.strokeStyle = type === 'deep' ? 'rgba(190,230,240,0.35)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      const wx = x + 6 + ((h1 * 24 + t * 14) % 26), wy = y + 8 + h2 * 24;
      ctx.beginPath(); ctx.arc(wx, wy, 7, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
      if (type === 'shallow' && h1 > 0.55) ellipse(ctx, x + 12 + h2 * 18, y + 26, 9, 3, 'rgba(255,255,255,0.35)');
    } else if (type === 'sand') {
      ctx.fillStyle = 'rgba(190,155,90,0.5)';
      ctx.fillRect(x + h1 * 30, y + h2 * 30, 3, 3); ctx.fillRect(x + h2 * 30, y + h1 * 30, 2, 2);
    } else if (type === 'grass' || type === 'meadow' || type === 'forest') {
      ctx.strokeStyle = type === 'forest' ? 'rgba(40,90,45,0.55)' : 'rgba(70,130,55,0.5)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const gx = x + 6 + hash2(c * 7 + i, r) * 28, gy = y + 12 + hash2(c, r * 7 + i) * 22;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 6); ctx.stroke();
      }
      if (type === 'meadow' && h1 > 0.7) ellipse(ctx, x + 10 + h2 * 20, y + 12 + h1 * 16, 3, 3, h2 > 0.5 ? '#ffd166' : '#ef7aa0');
    } else if (type === 'snow') {
      ellipse(ctx, x + 12 + h1 * 16, y + 14 + h2 * 14, 8, 3, 'rgba(190,215,230,0.6)');
    } else if (type === 'rock' || type === 'hill') {
      ctx.fillStyle = 'rgba(70,64,54,0.28)';
      ctx.beginPath();
      ctx.moveTo(x + 8 + h1 * 8, y + 30); ctx.lineTo(x + 20, y + 10 + h2 * 8); ctx.lineTo(x + 33, y + 30);
      ctx.closePath(); ctx.fill();
    }
  }
  // Foam edge where shallow meets sand.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.4;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (TILES[r][c] !== 'shallow') continue;
    const x = c * TILE - cam.x, y = r * TILE - cam.y;
    ctx.beginPath();
    if (r > 0 && TILES[r - 1][c] === 'sand') { ctx.moveTo(x, y + 3); ctx.lineTo(x + TILE, y + 3); }
    if (r < TILE_ROWS - 1 && TILES[r + 1][c] === 'sand') { ctx.moveTo(x, y + TILE - 3); ctx.lineTo(x + TILE, y + TILE - 3); }
    if (c > 0 && TILES[r][c - 1] === 'sand') { ctx.moveTo(x + 3, y); ctx.lineTo(x + 3, y + TILE); }
    if (c < TILE_COLS - 1 && TILES[r][c + 1] === 'sand') { ctx.moveTo(x + TILE - 3, y); ctx.lineTo(x + TILE - 3, y + TILE); }
    ctx.stroke();
  }
}

function strokePath(ctx, points, cam) {
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = p.x - cam.x, y = p.y - cam.y;
    if (i === 0) ctx.moveTo(x, y);
    else {
      const prev = points[i - 1];
      const mx = (prev.x + p.x) / 2 - cam.x, my = (prev.y + p.y) / 2 - cam.y;
      ctx.quadraticCurveTo(prev.x - cam.x, prev.y - cam.y, mx, my);
      if (i === points.length - 1) ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
}
function drawRoads(ctx, cam, t) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    if (road.kind === 'bridge') continue;
    ctx.strokeStyle = PALETTE.roadEdge; ctx.lineWidth = 50; strokePath(ctx, road.points, cam);
    ctx.strokeStyle = PALETTE.road; ctx.lineWidth = 39; strokePath(ctx, road.points, cam);
    ctx.strokeStyle = 'rgba(160,125,75,0.55)'; ctx.lineWidth = 3;
    ctx.setLineDash([16, 22]); ctx.lineDashOffset = -t * 8; strokePath(ctx, road.points, cam); ctx.setLineDash([]);
  }
  // Bridge of Bells: plank deck, rails, and bell arches that sway.
  const bridge = ROADS.find((r) => r.kind === 'bridge');
  ctx.strokeStyle = '#7c5334'; ctx.lineWidth = 64; strokePath(ctx, bridge.points, cam);
  ctx.strokeStyle = PALETTE.bridgeWood; ctx.lineWidth = 52; strokePath(ctx, bridge.points, cam);
  const [a, , b] = [bridge.points[0], bridge.points[1], bridge.points[bridge.points.length - 1]];
  ctx.strokeStyle = 'rgba(90,58,34,0.7)'; ctx.lineWidth = 3;
  for (let i = 1; i < 16; i++) {
    const f = i / 16, x = a.x + (b.x - a.x) * f - cam.x, y = a.y + (b.y - a.y) * f - cam.y;
    ctx.beginPath(); ctx.moveTo(x - 6, y - 24); ctx.lineTo(x + 6, y + 24); ctx.stroke();
  }
  for (const f of [0.06, 0.5, 0.94]) {
    const x = a.x + (b.x - a.x) * f - cam.x, y = a.y + (b.y - a.y) * f - cam.y;
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x - 30, y + 26); ctx.lineTo(x - 30, y - 46); ctx.lineTo(x + 30, y - 46); ctx.lineTo(x + 30, y + 26); ctx.stroke();
    const sway = Math.sin(t * 1.7 + f * 9) * 5;
    ellipse(ctx, x + sway, y - 28, 11, 13, PALETTE.gold);
    ellipse(ctx, x + sway, y - 14, 4, 4, '#8a5a12');
  }
}

// The Golden Route Ribbon: animated chevrons along the real road graph.
function drawRouteRibbon(ctx, cam, route, t) {
  if (!route || route.length < 2) return;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(242,179,61,0.30)'; ctx.lineWidth = 15; strokePath(ctx, route, cam);
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 5;
  ctx.setLineDash([4, 20]); ctx.lineDashOffset = -t * 55; strokePath(ctx, route, cam); ctx.setLineDash([]);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    const steps = Math.floor(dist(a.x, a.y, b.x, b.y) / 150);
    for (let s = 1; s <= steps; s++) {
      const f = s / (steps + 1);
      const x = a.x + (b.x - a.x) * f - cam.x, y = a.y + (b.y - a.y) * f - cam.y;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,214,120,0.95)';
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function drawObjectiveBeam(ctx, cam, objective, t) {
  if (!objective) return;
  const x = objective.x - cam.x, y = objective.y - cam.y;
  const grad = ctx.createLinearGradient(x, y - 300, x, y);
  grad.addColorStop(0, 'rgba(242,179,61,0)');
  grad.addColorStop(1, 'rgba(242,179,61,0.42)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x - 7, y - 300); ctx.lineTo(x + 7, y - 300); ctx.lineTo(x + 26, y); ctx.closePath(); ctx.fill();
  const bob = Math.sin(t * 3) * 7;
  ctx.save(); ctx.translate(x, y - 92 + bob); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = PALETTE.gold; ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 2.5;
  ctx.fillRect(-13, -13, 26, 26); ctx.strokeRect(-13, -13, 26, 26);
  ctx.restore();
  ellipse(ctx, x, y, 30 + Math.sin(t * 3) * 5, 11, 'rgba(242,179,61,0.35)');
}

function drawProp(ctx, p, cam, t, darkness) {
  const x = p.x - cam.x, y = p.y - cam.y;
  if (x < -140 || y < -180 || x > 1420 || y > 900) return;
  const s = p.s || 1;
  if (p.kind === 'tree' || p.kind === 'pine' || p.kind === 'snowpine' || p.kind === 'palm') {
    ellipse(ctx, x + 12 * s, y + 8, 30 * s, 11 * s, 'rgba(30,60,35,0.30)');
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 4 * s, y - 22 * s, 8 * s, 26 * s);
    if (p.kind === 'tree') {
      const greens = ['#3f7d3a', '#4f9448', '#65ad54'];
      ellipse(ctx, x, y - 52 * s, 34 * s, 30 * s, greens[0]);
      ellipse(ctx, x - 20 * s, y - 38 * s, 24 * s, 21 * s, greens[1]);
      ellipse(ctx, x + 20 * s, y - 40 * s, 25 * s, 22 * s, greens[1]);
      ellipse(ctx, x - 6 * s, y - 62 * s, 22 * s, 18 * s, greens[2]);
      if (p.hue > 0.72) for (let i = 0; i < 5; i++) ellipse(ctx, x + (hash2(p.x, i) - 0.5) * 46 * s, y - (36 + hash2(p.y, i) * 34) * s, 3.4, 3.4, '#e4572e');
    } else if (p.kind === 'palm') {
      ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + p.lean * 40, y - 40 * s, x + p.lean * 70, y - 66 * s); ctx.stroke();
      const tx = x + p.lean * 70, ty = y - 66 * s;
      ctx.strokeStyle = '#3f9c57'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI * 0.92 + i * 0.42;
        ctx.beginPath(); ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(a) * 34 * s, ty + Math.sin(a) * 26 * s - 8, tx + Math.cos(a) * 52 * s, ty + Math.sin(a) * 34 * s + 14 * s);
        ctx.stroke();
      }
    } else {
      const base = p.kind === 'snowpine' ? '#2f6b5e' : '#2e6b3e';
      for (let i = 0; i < 3; i++) {
        const w = (40 - i * 10) * s, yy = y - i * 26 * s;
        ctx.fillStyle = base;
        ctx.beginPath(); ctx.moveTo(x - w / 2, yy); ctx.lineTo(x, yy - 44 * s); ctx.lineTo(x + w / 2, yy); ctx.closePath(); ctx.fill();
        if (p.kind === 'snowpine') { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(x - w / 4, yy - 22 * s); ctx.lineTo(x, yy - 44 * s); ctx.lineTo(x + w / 4, yy - 22 * s); ctx.closePath(); ctx.fill(); }
      }
    }
  } else if (p.kind === 'house') {
    const roofs = ['#c1502e', '#8a5a8e', '#2a7f8f'];
    ellipse(ctx, x + 8, y + 26, 56, 16, 'rgba(40,50,35,0.28)');
    ctx.fillStyle = '#f0e2c4'; ctx.fillRect(x - 44, y - 34, 88, 62);
    ctx.fillStyle = '#d9c49c'; ctx.fillRect(x - 44, y + 14, 88, 14);
    ctx.fillStyle = roofs[p.variant % 3];
    ctx.beginPath(); ctx.moveTo(x - 56, y - 32); ctx.lineTo(x, y - 78); ctx.lineTo(x + 56, y - 32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(x, y - 78); ctx.lineTo(x + 56, y - 32); ctx.lineTo(x + 30, y - 32); ctx.lineTo(x, y - 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e4525'; ctx.fillRect(x - 11, y - 6, 22, 34);
    const glow = darkness > 0.35 ? '#ffd166' : '#bfe3ee';
    ctx.fillStyle = glow; ctx.fillRect(x - 34, y - 18, 16, 16); ctx.fillRect(x + 19, y - 18, 16, 16);
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 2; ctx.strokeRect(x - 34, y - 18, 16, 16); ctx.strokeRect(x + 19, y - 18, 16, 16);
    ctx.fillStyle = '#9a8a76'; ctx.fillRect(x + 26, y - 74, 13, 26);
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.35 + hash2(p.x, p.y) + i / 3) % 1;
      ellipse(ctx, x + 33 + ph * 16, y - 80 - ph * 42, 6 + ph * 9, 5 + ph * 7, `rgba(255,255,255,${0.5 - ph * 0.4})`);
    }
  } else if (p.kind === 'rock') {
    ellipse(ctx, x + 8, y + 10, 30 * s, 10 * s, 'rgba(40,45,40,0.3)');
    ctx.fillStyle = '#8d8578';
    ctx.beginPath(); ctx.moveTo(x - 30 * s, y + 12 * s); ctx.lineTo(x - 12 * s, y - 26 * s); ctx.lineTo(x + 14 * s, y - 34 * s); ctx.lineTo(x + 32 * s, y + 10 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a89d8c';
    ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 26 * s); ctx.lineTo(x + 14 * s, y - 34 * s); ctx.lineTo(x + 8 * s, y + 8 * s); ctx.closePath(); ctx.fill();
  } else if (p.kind === 'crystal') {
    ellipse(ctx, x, y + 8, 24 * s, 8 * s, 'rgba(60,40,90,0.3)');
    const cols = ['#9b7ede', '#c4aef2', '#7ed6df'];
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 13 * s, hh = (44 - Math.abs(i - 1) * 14) * s;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(x + ox - 8 * s, y + 8); ctx.lineTo(x + ox, y - hh); ctx.lineTo(x + ox + 8 * s, y + 8); ctx.closePath(); ctx.fill();
    }
    ellipse(ctx, x, y - 30 * s, 26 * s, 26 * s, `rgba(170,140,255,${0.10 + 0.06 * Math.sin(t * 2 + p.x)})`);
  } else if (p.kind === 'lamp') {
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 44); ctx.stroke();
    ellipse(ctx, x, y - 50, 8, 9, darkness > 0.2 ? '#ffd166' : '#e8ddba');
    if (darkness > 0.2) ellipse(ctx, x, y - 50, 30, 30, `rgba(255,209,102,${0.22 * darkness})`);
  } else if (p.kind === 'flowers') {
    const cols = ['#ef7aa0', '#ffd166', '#ffffff', '#c4aef2'];
    for (let i = 0; i < 6; i++) ellipse(ctx, x + (hash2(p.x, i) - 0.5) * 44, y + (hash2(p.y, i) - 0.5) * 30, 3.2, 3.2, cols[Math.floor(hash2(i, p.x) * 4)]);
  } else if (p.kind === 'reeds') {
    ctx.strokeStyle = '#3f8a5a'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const ox = (i - 2) * 6;
      ctx.beginPath(); ctx.moveTo(x + ox, y + 6); ctx.quadraticCurveTo(x + ox + Math.sin(t * 1.4 + p.x + i) * 4, y - 16, x + ox + Math.sin(t * 1.4 + p.x + i) * 7, y - 30); ctx.stroke();
    }
  } else if (p.kind === 'crate') {
    ctx.fillStyle = '#b0824f'; ctx.fillRect(x - 15, y - 15, 30, 30);
    ctx.strokeStyle = '#7c5334'; ctx.lineWidth = 3; ctx.strokeRect(x - 15, y - 15, 30, 30);
    ctx.beginPath(); ctx.moveTo(x - 15, y - 15); ctx.lineTo(x + 15, y + 15); ctx.moveTo(x + 15, y - 15); ctx.lineTo(x - 15, y + 15); ctx.stroke();
  } else if (p.kind === 'barrel') {
    ellipse(ctx, x, y + 12, 15, 6, 'rgba(40,45,40,0.3)');
    ctx.fillStyle = '#96683e'; ctx.beginPath(); ctx.roundRect(x - 13, y - 20, 26, 34, 8); ctx.fill();
    ctx.strokeStyle = '#5e3d20'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 13, y - 8); ctx.lineTo(x + 13, y - 8); ctx.moveTo(x - 13, y + 6); ctx.lineTo(x + 13, y + 6); ctx.stroke();
  }
}

function drawLandmark(ctx, lm, cam, state) {
  const x = lm.x - cam.x, y = lm.y - cam.y, t = state.t;
  if (x < -320 || y < -360 || x > 1600 || y > 1080) return;
  const darkness = 1 - daylightFactor(state.dayTime);
  ctx.save();
  if (lm.kind === 'lighthouse') {
    // Rotating beam at dusk and night; a pale hint by day.
    const beamA = t * 0.45;
    const beamAlpha = 0.05 + darkness * 0.30;
    for (const dir of [beamA, beamA + Math.PI]) {
      const grad = ctx.createLinearGradient(x, y - 150, x + Math.cos(dir) * 560, y - 150 + Math.sin(dir) * 560);
      grad.addColorStop(0, `rgba(255,230,150,${beamAlpha})`); grad.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(x, y - 150);
      ctx.lineTo(x + Math.cos(dir - 0.09) * 560, y - 150 + Math.sin(dir - 0.09) * 560);
      ctx.lineTo(x + Math.cos(dir + 0.09) * 560, y - 150 + Math.sin(dir + 0.09) * 560);
      ctx.closePath(); ctx.fill();
    }
    ellipse(ctx, x + 14, y + 16, 58, 17, 'rgba(40,50,45,0.32)');
    for (let i = 0; i < 5; i++) {
      const wBot = 46 - i * 4.4, wTop = 46 - (i + 1) * 4.4, yy = y - i * 30;
      ctx.fillStyle = i % 2 ? '#fdf6df' : '#d94f30';
      ctx.beginPath(); ctx.moveTo(x - wBot / 2, yy); ctx.lineTo(x - wTop / 2, yy - 30); ctx.lineTo(x + wTop / 2, yy - 30); ctx.lineTo(x + wBot / 2, yy); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#33414e'; ctx.fillRect(x - 24, y - 162, 48, 12);
    ellipse(ctx, x, y - 172, 15, 15, darkness > 0.25 ? '#ffe89a' : '#cfe8f2');
    ctx.fillStyle = '#22303a'; ctx.beginPath(); ctx.moveTo(x - 22, y - 182); ctx.lineTo(x, y - 208); ctx.lineTo(x + 22, y - 182); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5e3d20'; ctx.fillRect(x - 9, y - 30, 18, 30);
  } else if (lm.kind === 'temple') {
    ellipse(ctx, x, y + 66, 170, 34, 'rgba(45,70,45,0.30)');
    ctx.fillStyle = '#cfc4a5'; ctx.beginPath(); ctx.roundRect(x - 150, y - 6, 300, 74, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(150,135,100,0.6)'; ctx.lineWidth = 2;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x - 150 + i * 50, y - 4); ctx.lineTo(x - 150 + i * 50, y + 66); ctx.stroke(); }
    ctx.fillStyle = '#b23a2e'; ctx.fillRect(x - 26, y - 4, 52, 70);
    ctx.fillStyle = '#d9a441'; ctx.fillRect(x - 26, y - 4, 5, 70); ctx.fillRect(x + 21, y - 4, 5, 70);
    for (const ox of [-168, 168]) {
      ctx.fillStyle = '#6e5a3a'; ctx.beginPath(); ctx.roundRect(x + ox - 15, y + 26, 30, 26, 6); ctx.fill();
      ellipse(ctx, x + ox, y + 18 + Math.sin(t * 7 + ox) * 2, 11, 14, '#f28c28');
      ellipse(ctx, x + ox, y + 22, 6, 8, '#ffd166');
    }
    ctx.fillStyle = '#b8ab88'; for (let i = 0; i < 4; i++) ctx.fillRect(x - 60 + i * 4, y + 56 + i * 9, 120 - i * 8, 8);
    for (let i = 0; i < 6; i++) {
      const px = x - 125 + i * 50;
      ctx.fillStyle = '#e8ddc0'; ctx.fillRect(px - 9, y - 92, 18, 90);
      ctx.fillStyle = '#c9bb96'; ctx.fillRect(px - 12, y - 100, 24, 10); ctx.fillRect(px - 12, y - 12, 24, 10);
      ctx.strokeStyle = '#5d9c50'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px - 9, y - 20); ctx.quadraticCurveTo(px + 12, y - 52, px - 6, y - 88); ctx.stroke();
    }
    ctx.fillStyle = '#3e7d5a';
    ctx.beginPath(); ctx.moveTo(x - 172, y - 96); ctx.quadraticCurveTo(x, y - 158, x + 172, y - 96); ctx.lineTo(x + 140, y - 84); ctx.quadraticCurveTo(x, y - 132, x - 140, y - 84); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f6347';
    ctx.beginPath(); ctx.moveTo(x - 104, y - 140); ctx.quadraticCurveTo(x, y - 188, x + 104, y - 140); ctx.lineTo(x + 78, y - 130); ctx.quadraticCurveTo(x, y - 166, x - 78, y - 130); ctx.closePath(); ctx.fill();
    ellipse(ctx, x, y - 186, 9, 9, PALETTE.gold);
    // The three quest bells, gilded once rung.
    const bellsQuest = QUEST_CHAIN.find((q) => q.id === 'bells');
    bellsQuest.points.forEach(([bx, by], i) => {
      const px = bx - cam.x, py = by - cam.y;
      const rung = state.quest.completed.includes('bells') || (state.quest.index === 3 && state.quest.collected.has(i));
      ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(px - 26, py + 34); ctx.lineTo(px - 26, py - 40); ctx.lineTo(px + 26, py - 40); ctx.lineTo(px + 26, py + 34); ctx.stroke();
      const sway = Math.sin(t * 1.6 + i * 2) * (rung ? 7 : 2.5);
      ellipse(ctx, px + sway, py - 16, 17, 20, rung ? PALETTE.gold : '#a8a29a');
      ellipse(ctx, px + sway, py + 5, 5, 5, '#5e4a20');
    });
  } else if (lm.kind === 'windmill') {
    ellipse(ctx, x + 16, y + 30, 66, 18, 'rgba(45,60,40,0.3)');
    ctx.fillStyle = '#e5d3ac';
    ctx.beginPath(); ctx.moveTo(x - 40, y + 34); ctx.lineTo(x - 24, y - 104); ctx.lineTo(x + 24, y - 104); ctx.lineTo(x + 40, y + 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5651d'; ctx.beginPath(); ctx.moveTo(x - 34, y - 100); ctx.lineTo(x, y - 142); ctx.lineTo(x + 34, y - 100); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5e3d20'; ctx.fillRect(x - 11, y - 2, 22, 36);
    ctx.fillStyle = darkness > 0.35 ? '#ffd166' : '#bfe3ee'; ctx.fillRect(x - 8, y - 66, 16, 18);
    const spin = t * (0.5 + state.wind.speed * 0.55);
    ctx.save(); ctx.translate(x, y - 116); ctx.rotate(spin);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
      ctx.fillStyle = 'rgba(253,246,223,0.94)';
      ctx.beginPath(); ctx.moveTo(2, -100); ctx.lineTo(38, -88); ctx.lineTo(34, -34); ctx.lineTo(2, -40); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#c9bb96'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    ellipse(ctx, x, y - 116, 10, 10, '#6e4525');
  } else if (lm.kind === 'port') {
    // Timber pier reaching into the bay, crane, and bunting over the quay.
    ctx.fillStyle = '#8a6238'; ctx.fillRect(x - 300, y + 108, 330, 34);
    ctx.strokeStyle = 'rgba(90,58,34,0.75)'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(x - 292 + i * 27, y + 108); ctx.lineTo(x - 292 + i * 27, y + 142); ctx.stroke(); }
    ctx.strokeStyle = '#5e3d20'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(x + 92, y + 66); ctx.lineTo(x + 92, y - 74); ctx.lineTo(x - 8, y - 104); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 8, y - 104); ctx.lineTo(x - 8, y - 44 + Math.sin(t) * 4); ctx.stroke();
    ctx.fillStyle = '#b0824f'; ctx.fillRect(x - 26, y - 44 + Math.sin(t) * 4, 36, 30);
    drawBunting(ctx, x - 190, y - 92, x + 190, y - 92, t);
    labelPlate(ctx, x, y - 128, '⚓ WINDWARD POST', PALETTE.coral);
  } else if (lm.kind === 'village') {
    ellipse(ctx, x, y + 8, 44, 20, 'rgba(45,60,40,0.28)');
    ctx.fillStyle = '#a89d8c'; ctx.beginPath(); ctx.roundRect(x - 34, y - 18, 68, 42, 8); ctx.fill();
    ellipse(ctx, x, y - 18, 30, 12, '#3ea6bd');
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - 34, y - 14); ctx.lineTo(x - 34, y - 76); ctx.lineTo(x + 34, y - 76); ctx.lineTo(x + 34, y - 14); ctx.stroke();
    ctx.fillStyle = '#c1502e'; ctx.beginPath(); ctx.moveTo(x - 48, y - 72); ctx.lineTo(x, y - 104); ctx.lineTo(x + 48, y - 72); ctx.closePath(); ctx.fill();
    drawBunting(ctx, x - 240, y - 120, x, y - 96, t);
    drawBunting(ctx, x, y - 96, x + 240, y - 120, t);
  } else if (lm.kind === 'shrine') {
    ellipse(ctx, x, y + 30, 96, 22, 'rgba(90,110,130,0.35)');
    ctx.fillStyle = '#c33d2e';
    ctx.fillRect(x - 74, y - 108, 148, 15); ctx.fillRect(x - 58, y - 74, 116, 11);
    ctx.fillRect(x - 52, y - 108, 14, 138); ctx.fillRect(x + 38, y - 108, 14, 138); ctx.fillRect(x - 6, y - 108, 12, 44);
    for (const ox of [-104, 104]) {
      ctx.fillStyle = '#9a958c'; ctx.fillRect(x + ox - 12, y - 34, 24, 48);
      ellipse(ctx, x + ox, y - 44, 13, 11, darkness > 0.2 ? '#ffd166' : '#e8ddba');
      ctx.fillStyle = '#7c766c'; ctx.beginPath(); ctx.moveTo(x + ox - 18, y - 50); ctx.lineTo(x + ox, y - 68); ctx.lineTo(x + ox + 18, y - 50); ctx.closePath(); ctx.fill();
    }
    // Courier flag: plain until the quest raises the golden one.
    ctx.strokeStyle = '#5e3d20'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 128, y + 26); ctx.lineTo(x + 128, y - 118); ctx.stroke();
    const raised = state.quest.completed.includes('flag') || state.quest.finished;
    ctx.fillStyle = raised ? PALETTE.gold : '#fdf6df';
    const wave = Math.sin(t * 4) * 5;
    ctx.beginPath(); ctx.moveTo(x + 128, y - 118);
    ctx.quadraticCurveTo(x + 162, y - 110 + wave, x + 192, y - 98 + wave);
    ctx.quadraticCurveTo(x + 160, y - 88 + wave, x + 128, y - 84);
    ctx.closePath(); ctx.fill();
  } else if (lm.kind === 'observatory') {
    ellipse(ctx, x + 12, y + 34, 84, 20, 'rgba(45,55,60,0.3)');
    ctx.fillStyle = '#d8cfb8'; ctx.fillRect(x - 66, y - 44, 132, 80);
    ctx.fillStyle = '#3d5a80';
    ctx.beginPath(); ctx.arc(x, y - 44, 68, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c4462'; ctx.fillRect(x - 11, y - 112, 22, 70);
    ctx.save(); ctx.translate(x + 26, y - 88); ctx.rotate(-0.7);
    ctx.fillStyle = '#c9a227'; ctx.fillRect(0, -8, 92, 16);
    ctx.fillStyle = '#8a6d14'; ctx.fillRect(78, -11, 16, 22);
    ctx.restore();
    ctx.fillStyle = '#5e3d20'; ctx.fillRect(x - 12, y - 4, 24, 40);
    for (let i = 0; i < 7; i++) ellipse(ctx, x - 52 + hash2(i, 3) * 104, y - 96 + hash2(3, i) * 44, 2.4, 2.4, '#ffe89a');
  } else if (lm.kind === 'market') {
    for (let i = 0; i < 4; i++) {
      const sx = x - 132 + i * 88, sy = y + (i % 2) * 46 - 20;
      ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sx - 30, sy + 44); ctx.lineTo(sx - 30, sy - 8); ctx.moveTo(sx + 30, sy + 44); ctx.lineTo(sx + 30, sy - 8); ctx.stroke();
      ctx.fillStyle = '#b0824f'; ctx.fillRect(sx - 36, sy + 6, 72, 16);
      const cols = ['#e4572e', '#177e89', '#f2b33d', '#c44569'];
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.moveTo(sx - 44, sy - 6); ctx.lineTo(sx, sy - 46); ctx.lineTo(sx + 44, sy - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.moveTo(sx - 15, sy - 24); ctx.lineTo(sx, sy - 46); ctx.lineTo(sx + 15, sy - 24); ctx.closePath(); ctx.fill();
      for (let j = 0; j < 4; j++) ellipse(ctx, sx - 24 + j * 16, sy + 2, 6, 6, cols[(i + j + 1) % 4]);
    }
  } else if (lm.kind === 'cove') {
    ctx.strokeStyle = '#7c6aa8'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y + 34, 118, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.strokeStyle = '#a58fd4'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x, y + 34, 118, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  } else if (lm.kind === 'bridge') {
    // Deck drawn with roads; here just the name plate anchor.
  }
  ctx.restore();
  if (lm.kind !== 'port') labelPlate(ctx, x, y - (lm.kind === 'lighthouse' ? 238 : lm.kind === 'temple' ? 218 : 158), `${lm.stamp} ${lm.name}`);
  else labelPlate(ctx, x, y - 168, `${lm.stamp} ${lm.name}`);
}
function drawBunting(ctx, x1, y1, x2, y2, t) {
  const cols = ['#e4572e', '#f2b33d', '#177e89', '#ef7aa0', '#65ad54'];
  ctx.strokeStyle = 'rgba(90,70,50,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 42, x2, y2); ctx.stroke();
  for (let i = 1; i < 12; i++) {
    const f = i / 12;
    const bx = x1 + (x2 - x1) * f;
    const by = y1 + (y2 - y1) * f + Math.sin(f * Math.PI) * 34 + Math.sin(t * 2.4 + i) * 2;
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.moveTo(bx - 8, by); ctx.lineTo(bx + 8, by); ctx.lineTo(bx, by + 17); ctx.closePath(); ctx.fill();
  }
}

function drawPerson(ctx, x, y, opts) {
  const { tunic, skin = '#e8b08a', facing = 0, walkPhase = 0, moving = false, hat = null, cape = null, satchel = false } = opts;
  ellipse(ctx, x + 4, y + 24, 20, 7, 'rgba(35,50,40,0.35)');
  const swing = moving ? Math.sin(walkPhase) * 11 : 0;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 3.4 : Math.sin(performance.now() / 600 + x) * 1.1;
  ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 5, y + 8 - bob); ctx.lineTo(x - 5 + swing * 0.7, y + 24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 6, y + 8 - bob); ctx.lineTo(x + 6 - swing * 0.7, y + 24); ctx.stroke();
  if (cape) {
    const flutter = Math.sin(walkPhase * 0.7) * 5;
    ctx.fillStyle = cape;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(facing) * 6, y - 22 - bob);
    ctx.quadraticCurveTo(x - Math.cos(facing) * 30 - 8, y - 2 + flutter, x - Math.cos(facing) * 24, y + 20 - bob);
    ctx.quadraticCurveTo(x - 4, y + 12 - bob, x + 8, y + 16 - bob);
    ctx.lineTo(x + 9, y - 20 - bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = tunic;
  ctx.beginPath(); ctx.roundRect(x - 13, y - 24 - bob, 26, 36, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(x - 13, y - 24 - bob, 8, 36);
  ctx.strokeStyle = tunic; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x - 13, y - 16 - bob); ctx.lineTo(x - 19, y + 2 - bob - swing * 0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 13, y - 16 - bob); ctx.lineTo(x + 19, y + 2 - bob + swing * 0.55); ctx.stroke();
  if (satchel) {
    ctx.fillStyle = '#a5682a'; ctx.beginPath(); ctx.roundRect(x + 8, y - 8 - bob, 19, 17, 4); ctx.fill();
    ctx.fillStyle = '#fdf6df'; ctx.fillRect(x + 12, y - 13 - bob, 12, 8);
    ctx.strokeStyle = '#2a5f9e'; ctx.lineWidth = 2; ctx.strokeRect(x + 12, y - 13 - bob, 12, 8);
  }
  ellipse(ctx, x, y - 36 - bob, 12.5, 13.5, skin);
  ctx.fillStyle = '#4a3226';
  ctx.beginPath(); ctx.arc(x, y - 40 - bob, 12.5, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  if (hat === 'hood') {
    ctx.strokeStyle = tunic; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(x, y - 37 - bob, 14.5, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  } else if (hat === 'brim') {
    ellipse(ctx, x, y - 45 - bob, 20, 6, '#e8c96a');
    ctx.fillStyle = '#d9b84f'; ctx.beginPath(); ctx.roundRect(x - 11, y - 58 - bob, 22, 14, 6); ctx.fill();
  } else if (hat === 'cap') {
    ctx.fillStyle = '#33414e'; ctx.beginPath(); ctx.arc(x, y - 41 - bob, 13, Math.PI, 0); ctx.fill();
    ctx.fillRect(x + 4, y - 43 - bob, 17, 4.5);
  }
  const lookX = Math.cos(facing) * 3.4, lookY = Math.sin(facing) * 2;
  ellipse(ctx, x - 4.4 + lookX, y - 35 - bob + lookY, 1.9, 2.4, '#26313a');
  ellipse(ctx, x + 4.4 + lookX, y - 35 - bob + lookY, 1.9, 2.4, '#26313a');
  ctx.strokeStyle = '#a8643c'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(x + lookX, y - 30 - bob + lookY, 4.4, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
}

function drawVehicle(ctx, v, cam, state, isMounted) {
  const x = v.x - cam.x, y = v.y - cam.y, t = state.t;
  if (x < -180 || y < -220 || x > 1460 || y > 940) return;
  if (v.kind === 'boat') {
    ellipse(ctx, x, y + 20, 58, 16, 'rgba(10,50,70,0.35)');
    ctx.save(); ctx.translate(x, y); ctx.rotate(v.heading);
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath(); ctx.moveTo(62, 0); ctx.quadraticCurveTo(28, 27, -42, 22); ctx.lineTo(-56, 0); ctx.lineTo(-42, -22); ctx.quadraticCurveTo(28, -27, 62, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c99a63';
    ctx.beginPath(); ctx.moveTo(50, 0); ctx.quadraticCurveTo(22, 19, -36, 16); ctx.lineTo(-46, 0); ctx.lineTo(-36, -16); ctx.quadraticCurveTo(22, -19, 50, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(4, -6); ctx.stroke();
    ctx.restore();
    // Mast and sail stay upright in screen space, billowing with wind factor.
    const billow = 14 + (v.windFactor ?? 0.6) * 30 + Math.sin(t * 2.2) * 4;
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 4, y - 2); ctx.lineTo(x + 4, y - 118); ctx.stroke();
    ctx.fillStyle = '#fdf6df';
    ctx.beginPath(); ctx.moveTo(x + 4, y - 116);
    ctx.quadraticCurveTo(x + 4 + billow, y - 66, x + 4, y - 16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9c49c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(x + 4, y - 80);
    ctx.quadraticCurveTo(x + 4 + billow * 0.8, y - 62, x + 4, y - 44);
    ctx.closePath(); ctx.fill();
    // Wind pennant at the masthead streams downwind.
    const wa = state.wind.angle;
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 4, y - 118);
    ctx.lineTo(x + 4 + Math.cos(wa) * 34, y - 118 + Math.sin(wa) * 13 + Math.sin(t * 6) * 2.5);
    ctx.stroke();
    if (isMounted) drawPerson(ctx, x - 22, y - 16, { tunic: '#177e89', cape: '#e4572e', hat: 'hood', satchel: true, facing: v.heading, moving: false });
    else labelPlate(ctx, x, y - 148, '⛵ ' + v.name.split(',')[0]);
  } else {
    ellipse(ctx, x, y + 16, 40, 10, 'rgba(40,50,40,0.3)');
    const dir = Math.cos(v.heading) >= 0 ? 1 : -1;
    ctx.strokeStyle = '#33414e'; ctx.lineWidth = 4;
    for (const ox of [-26, 26]) { ctx.beginPath(); ctx.arc(x + ox * dir, y + 8, 15, 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = '#c1502e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 26 * dir, y + 8); ctx.lineTo(x - 2 * dir, y - 20); ctx.lineTo(x + 24 * dir, y - 22);
    ctx.lineTo(x + 26 * dir, y + 8); ctx.moveTo(x - 2 * dir, y - 20); ctx.lineTo(x + 6 * dir, y + 8); ctx.lineTo(x + 26 * dir, y + 8);
    ctx.stroke();
    ctx.strokeStyle = '#33414e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 24 * dir, y - 22); ctx.lineTo(x + 30 * dir, y - 34); ctx.stroke();
    ellipse(ctx, x + 2 * dir, y - 27, 11, 4.5, '#5e3d20');
    if (isMounted) drawPerson(ctx, x, y - 34, { tunic: '#177e89', cape: '#e4572e', hat: 'hood', satchel: true, facing: v.heading, walkPhase: state.player.walkPhase, moving: v.speed > 40 });
    else labelPlate(ctx, x, y - 66, '🚲 bicycle', PALETTE.teal);
  }
}

export function drawWorld(ctx, state, cam, view) {
  const t = state.t;
  drawTerrain(ctx, cam, view, t);
  drawRoads(ctx, cam, t);
  drawRouteRibbon(ctx, cam, state.route, t);
  // Road beacons for quest two, lit once touched.
  const beaconQuest = QUEST_CHAIN.find((q) => q.id === 'beacons');
  beaconQuest.points.forEach(([bx, by], i) => {
    const x = bx - cam.x, y = by - cam.y;
    if (x < -80 || y < -160 || x > view.w + 80 || y > view.h + 80) return;
    const lit = state.quest.completed.includes('beacons') || state.quest.index > 1 ||
      (state.quest.index === 1 && state.quest.collected.has(i));
    ctx.fillStyle = '#8d8578'; ctx.beginPath(); ctx.roundRect(x - 13, y - 44, 26, 52, 6); ctx.fill();
    ellipse(ctx, x, y - 56, 13, 15, lit ? '#ffd166' : '#b8b2a4');
    if (lit) ellipse(ctx, x, y - 56, 38 + Math.sin(t * 2.6 + i) * 5, 38, 'rgba(255,209,102,0.20)');
    ctx.fillStyle = '#6e4525'; ctx.beginPath(); ctx.moveTo(x - 19, y - 66); ctx.lineTo(x, y - 88); ctx.lineTo(x + 19, y - 66); ctx.closePath(); ctx.fill();
  });
  // Wind shards: spinning teal crystals with a soft halo.
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const x = shard.x - cam.x, y = shard.y - cam.y + Math.sin(t * 2.4 + shard.x) * 4;
    if (x < -50 || y < -50 || x > view.w + 50 || y > view.h + 50) continue;
    ellipse(ctx, x, y, 24, 24, 'rgba(126,214,223,0.22)');
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.8 + shard.y) * 0.35);
    ctx.fillStyle = '#37c8d9';
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 17); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8f4f8';
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawObjectiveBeam(ctx, cam, state.objective, t);

  // Y-sorted drawables so people pass behind roofs and canopies correctly.
  const darkness = 1 - daylightFactor(state.dayTime);
  const drawables = [];
  for (const p of state.props) { if (p.x < cam.x - 170 || p.x > cam.x + view.w + 170 || p.y < cam.y - 200 || p.y > cam.y + view.h + 170) continue; drawables.push({ y: p.y, draw: () => drawProp(ctx, p, cam, t, darkness) }); }
  for (const lm of LANDMARKS) drawables.push({ y: lm.y + 30, draw: () => drawLandmark(ctx, lm, cam, state) });
  for (const v of state.vehicles) drawables.push({ y: v.y + 10, draw: () => drawVehicle(ctx, v, cam, state, state.mounted === v) });
  for (const npc of state.npcs) {
    drawables.push({
      y: npc.y, draw: () => {
        const x = npc.x - cam.x, y = npc.y - cam.y;
        if (x < -90 || y < -120 || x > view.w + 90 || y > view.h + 90) return;
        drawPerson(ctx, x, y, {
          tunic: npc.color, facing: npc.facing, walkPhase: npc.walkPhase,
          moving: npc.moving, hat: npc.id === 'fisher' || npc.id === 'miller' ? 'brim' : npc.id === 'keeper' ? 'cap' : null,
        });
        const near = dist(state.player.x, state.player.y, npc.x, npc.y) < 330;
        const isTarget = state.objective && Math.abs(state.objective.x - npc.x) < 2 && Math.abs(state.objective.y - npc.y) < 2;
        if (near || isTarget) labelPlate(ctx, x, y - 82, (isTarget ? '! ' : '') + npc.name, isTarget ? PALETTE.gold : 'rgba(255,255,255,0.5)');
      },
    });
  }
  if (!state.mounted) {
    drawables.push({
      y: state.player.y, draw: () => drawPerson(ctx, state.player.x - cam.x, state.player.y - cam.y, {
        tunic: '#177e89', cape: '#e4572e', hat: 'hood', satchel: true,
        facing: state.player.facing, walkPhase: state.player.walkPhase, moving: state.player.moving,
      }),
    });
  }
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.draw());

  // Particles: wakes, dust, sparkles, fireworks.
  for (const p of state.particles) {
    const x = p.x - cam.x, y = p.y - cam.y;
    const life = p.life / p.maxLife;
    if (p.kind === 'wake') ellipse(ctx, x, y, p.size * (2 - life), p.size * 0.5 * (2 - life), `rgba(255,255,255,${0.4 * life})`);
    else if (p.kind === 'dust') ellipse(ctx, x, y, p.size * (1.6 - life), p.size * 0.6, `rgba(220,200,160,${0.35 * life})`);
    else ellipse(ctx, x, y, p.size * life + 1, p.size * life + 1, p.color);
  }
  // Drifting cloud shadows, then the clouds themselves high above.
  for (const cloud of state.clouds) {
    const x = cloud.x - cam.x, y = cloud.y - cam.y;
    ellipse(ctx, x + 90, y + 130, 190 * cloud.s, 52 * cloud.s, 'rgba(25,45,60,0.13)');
    ellipse(ctx, x, y, 150 * cloud.s, 44 * cloud.s, 'rgba(255,255,255,0.20)');
    ellipse(ctx, x - 80 * cloud.s, y + 12, 95 * cloud.s, 34 * cloud.s, 'rgba(255,255,255,0.16)');
    ellipse(ctx, x + 85 * cloud.s, y + 10, 105 * cloud.s, 36 * cloud.s, 'rgba(255,255,255,0.16)');
  }
  // Birds crossing the straits.
  ctx.strokeStyle = 'rgba(38,49,58,0.75)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = ((t * 42 + i * 613) % (WORLD_W + 400)) - 200 - cam.x;
    const by = 620 + Math.sin(t * 0.7 + i * 1.7) * 90 + i * 46 - cam.y;
    if (bx < -60 || bx > view.w + 60 || by < -40 || by > view.h + 40) continue;
    const flap = Math.sin(t * 7 + i * 2) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
  // Light: dawn/dusk warmth, night blue, rain streaks, vignette.
  const day = daylightFactor(state.dayTime);
  if (day < 0.98) {
    const duskWarmth = clamp(1 - Math.abs(day - 0.35) * 3, 0, 1);
    ctx.fillStyle = `rgba(255,140,66,${0.13 * duskWarmth})`;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.fillStyle = `rgba(12,20,54,${0.40 * (1 - day)})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(190,220,240,0.5)'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = (hash2(i, 9) * view.w + t * 260) % view.w;
      const ry = (hash2(9, i) * view.h + t * 720) % view.h;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,60,90,0.16)'; ctx.fillRect(0, 0, view.w, view.h);
  }
  const vignette = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.52, view.w / 2, view.h / 2, view.h * 1.05);
  vignette.addColorStop(0, 'rgba(10,25,35,0)');
  vignette.addColorStop(1, 'rgba(10,25,35,0.30)');
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, view.w, view.h);
}
export { WORLD_W, WORLD_H };
