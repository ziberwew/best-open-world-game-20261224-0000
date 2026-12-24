// hud.js — quest card, compass, wind gauge, stamina, minimap, the Living
// Atlas full map, dialog, toasts, help and pause. One job: interface.
// The atlas only inks in terrain the courier has actually discovered, and
// stamps each landmark seal as it is earned.

import { WORLD_W, WORLD_H, TILE, PALETTE, clamp, dist, compassName, formatDistance } from './config.js';
import { TILES, TILE_COLS, TILE_ROWS, ROADS, LANDMARKS } from './world.js';
import { currentQuest, objectiveText, QUEST_CHAIN } from './quests.js';
import { daylightFactor } from './render.js';

const MAP_COLORS = {
  deep: '#1b6a8c', shallow: '#4db2c7', sand: '#eed9a4', grass: '#7ab75a',
  meadow: '#8ac464', forest: '#639f52', hill: '#93a05e', rock: '#8d8578',
  snow: '#f2f6f6', bridge: '#9a6b45',
};
export const DISCOVERY_CELL = 80;
export const discoveryKey = (x, y) => `${Math.floor(x / DISCOVERY_CELL)},${Math.floor(y / DISCOVERY_CELL)}`;

function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.fillStyle = `rgba(24,38,48,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(242,179,61,0.75)'; ctx.lineWidth = 2; ctx.stroke();
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight); lines++; line = word;
      if (lines >= maxLines) return lines;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineHeight); lines++; }
  return lines;
}

function drawQuestCard(ctx, state) {
  const quest = currentQuest(state.quest);
  panel(ctx, 18, 16, 408, 132);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.gold; ctx.font = '700 13px Georgia, serif';
  ctx.fillText(quest ? `✉ WINDWARD POST · TASK ${state.quest.index + 1}/${QUEST_CHAIN.length}` : '✉ WINDWARD POST · CIRCUIT COMPLETE', 36, 42);
  ctx.fillStyle = '#fdf6df'; ctx.font = '700 23px Georgia, serif';
  ctx.fillText(quest ? quest.title : 'The Isles Are Yours', 36, 70);
  ctx.fillStyle = '#d8e6ea'; ctx.font = '15.5px Georgia, serif';
  wrapText(ctx, objectiveText(state.quest, state.npcs), 36, 94, 372, 20, 2);
  if (state.objective) {
    const d = dist(state.player.x, state.player.y, state.objective.x, state.objective.y);
    const ang = Math.atan2(state.objective.y - state.player.y, state.objective.x - state.player.x);
    ctx.fillStyle = PALETTE.gold; ctx.font = '700 15px Georgia, serif';
    ctx.fillText(`◆ ${formatDistance(d)} · head ${compassName(ang)}`, 36, 138);
    ctx.save(); ctx.translate(392, 130); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -7); ctx.lineTo(-3, 0); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawStatusCluster(ctx, state, view) {
  // Clock, weather and the wind gauge a sailor actually steers by.
  panel(ctx, view.w / 2 - 168, 14, 336, 58, 0.78);
  const day = daylightFactor(state.dayTime);
  const hour = Math.floor(state.dayTime * 24), minute = Math.floor((state.dayTime * 24 - hour) * 60);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fdf6df'; ctx.font = '700 17px Georgia, serif';
  const sky = state.weather === 'rain' ? '🌧 rain squall' : day > 0.75 ? '☀ fair sky' : day > 0.3 ? '🌇 golden hour' : '☾ starlight';
  ctx.fillText(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} · ${sky}`, view.w / 2 - 74, 50);
  // Wind arrow + strength, and how well the boat is catching it.
  const wx = view.w / 2 + 104, wy = 43;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(wx, wy, 21, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(state.wind.angle);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-9, -6); ctx.lineTo(-4, 0); ctx.lineTo(-9, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d8e6ea'; ctx.font = '700 12.5px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(`wind ${compassName(state.wind.angle)}`, wx + 28, wy - 2);
  ctx.fillText(state.mounted?.kind === 'boat'
    ? `sail ${Math.round((state.mounted.windFactor ?? 0) * 100)}%${state.mounted.trimming ? ' TRIM!' : ''}`
    : `${Math.round(state.wind.speed * 14)} knots`, wx + 28, wy + 15);
}

function drawMinimap(ctx, state, view) {
  const cx = view.w - 112, cy = 112, radius = 92, range = 1520;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = MAP_COLORS.deep; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  const step = 2;
  const c0 = Math.max(0, Math.floor((state.player.x - range) / TILE)), c1 = Math.min(TILE_COLS - 1, Math.ceil((state.player.x + range) / TILE));
  const r0 = Math.max(0, Math.floor((state.player.y - range) / TILE)), r1 = Math.min(TILE_ROWS - 1, Math.ceil((state.player.y + range) / TILE));
  for (let r = r0; r <= r1; r += step) for (let c = c0; c <= c1; c += step) {
    const wx = c * TILE, wy = r * TILE;
    if (Math.abs(wx - state.player.x) > range || Math.abs(wy - state.player.y) > range) continue;
    ctx.fillStyle = MAP_COLORS[TILES[r][c]];
    ctx.fillRect(cx + (wx - state.player.x) / range * radius, cy + (wy - state.player.y) / range * radius,
      TILE * step / range * radius + 1, TILE * step / range * radius + 1);
  }
  // Golden route on the minimap too.
  if (state.route?.length > 1) {
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
    ctx.beginPath();
    state.route.forEach((p, i) => {
      const px = cx + (p.x - state.player.x) / range * radius;
      const py = cy + (p.y - state.player.y) / range * radius;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    const px = cx + (lm.x - state.player.x) / range * radius;
    const py = cy + (lm.y - state.player.y) / range * radius;
    if (Math.hypot(px - cx, py - cy) > radius - 8) continue;
    ctx.fillStyle = state.stamps.has(lm.id) ? PALETTE.gold : '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#21303a'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  if (state.objective) {
    const dx = state.objective.x - state.player.x, dy = state.objective.y - state.player.y;
    const d = Math.hypot(dx, dy) || 1;
    const rr = Math.min(radius - 14, d / range * radius);
    const px = cx + dx / d * rr, py = cy + dy / d * rr;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.gold; ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeStyle = '#8a5a12'; ctx.lineWidth = 2; ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  }
  // Player arrow, north tick.
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.player.facing);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#21303a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fdf6df'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - radius - 7);
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('M — Living Atlas', cx, cy + radius + 22);
}

function drawVitals(ctx, state, view) {
  panel(ctx, 18, view.h - 96, 300, 80, 0.82);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fdf6df'; ctx.font = '700 15px Georgia, serif';
  const vehicle = state.mounted ? ` · ${state.mounted.kind === 'boat' ? '⛵ sailing' : '🚲 riding'}` : '';
  ctx.fillText(`Wren the Courier${vehicle}`, 36, view.h - 68);
  // Stamina ribbon.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(36, view.h - 58, 190, 13, 7); ctx.fill();
  const frac = clamp(state.player.stamina / 100, 0, 1);
  ctx.fillStyle = state.player.exhausted ? '#e4572e' : '#7ed957';
  ctx.beginPath(); ctx.roundRect(36, view.h - 58, Math.max(13, 190 * frac), 13, 7); ctx.fill();
  ctx.fillStyle = '#d8e6ea'; ctx.font = '13px Georgia, serif';
  ctx.fillText(state.mounted?.kind === 'boat' ? 'hold Shift to trim sail' : 'Shift — sprint', 36, view.h - 28);
  ctx.fillStyle = '#7ed6df'; ctx.font = '700 16px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText(`◆ ${state.shardsTaken}/${state.shards.length}`, 302, view.h - 68);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`✦ seals ${state.stamps.size}/${LANDMARKS.length}`, 302, view.h - 42);
}

export function drawHud(ctx, state, view) {
  drawQuestCard(ctx, state);
  drawStatusCluster(ctx, state, view);
  drawMinimap(ctx, state, view);
  drawVitals(ctx, state, view);
  // Controls hint, bottom right.
  panel(ctx, view.w - 352, view.h - 62, 334, 46, 0.72);
  ctx.fillStyle = '#d8e6ea'; ctx.font = '14.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('WASD move · E talk / ride · M atlas · H help · P pause', view.w - 185, view.h - 34);
  if (state.prompt) {
    ctx.font = '700 18px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 44;
    panel(ctx, view.w / 2 - w / 2, view.h - 118, w, 44, 0.9);
    ctx.fillStyle = '#fdf6df'; ctx.textAlign = 'center';
    ctx.fillText(state.prompt, view.w / 2, view.h - 90);
  }
  if (state.toast && state.t < state.toast.until) {
    ctx.font = '700 21px Georgia, serif';
    const w = ctx.measureText(state.toast.text).width + 56;
    panel(ctx, view.w / 2 - w / 2, 92, w, 50, 0.92);
    ctx.fillStyle = PALETTE.gold; ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, view.w / 2, 125);
  }
  if (state.demo) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,30,42,0.55)';
    ctx.beginPath(); ctx.roundRect(view.w / 2 - 340, view.h - 252, 680, 118, 22); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#fdf6df'; ctx.font = '700 54px Georgia, serif';
    ctx.fillText('A U R A L I S', view.w / 2, view.h - 196);
    ctx.fillStyle = PALETTE.gold; ctx.font = 'italic 700 19px Georgia, serif';
    ctx.fillText('Isles of the Windward Post — press WASD to take the road', view.w / 2, view.h - 162);
  }
  if (state.dialog) drawDialog(ctx, state, view);
  if (state.mapOpen) drawFullMap(ctx, state, view);
  if (state.help) drawHelp(ctx, view);
  if (state.paused && !state.help) {
    ctx.fillStyle = 'rgba(10,22,34,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
    ctx.fillStyle = '#fdf6df'; ctx.font = '700 46px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Paused — the wind waits', view.w / 2, view.h / 2);
    ctx.font = '18px Georgia, serif'; ctx.fillText('Press P to continue', view.w / 2, view.h / 2 + 40);
  }
}

function drawDialog(ctx, state, view) {
  const d = state.dialog;
  panel(ctx, view.w / 2 - 430, view.h - 196, 860, 132, 0.94);
  ctx.fillStyle = PALETTE.gold; ctx.font = '700 19px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(d.name, view.w / 2 - 396, view.h - 158);
  ctx.fillStyle = '#fdf6df'; ctx.font = '20px Georgia, serif';
  wrapText(ctx, d.lines[d.index], view.w / 2 - 396, view.h - 124, 792, 27, 2);
  ctx.fillStyle = '#9fc3cf'; ctx.font = '14.5px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText(d.index < d.lines.length - 1 ? 'E — next ▸' : 'E — farewell', view.w / 2 + 396, view.h - 82);
}

// The Living Atlas: parchment map that inks in as you explore, with the
// Golden Route, landmark seals and a legend. Terrain matches the world
// tile-for-tile because it renders the same TILES grid.
export function drawFullMap(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,24,36,0.72)'; ctx.fillRect(0, 0, view.w, view.h);
  const mw = 1108, mh = 636, mx = (view.w - mw) / 2, my = (view.h - mh) / 2;
  ctx.fillStyle = PALETTE.parchment;
  ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 20); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(138,109,59,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(mx + 12, my + 12, mw - 24, mh - 24, 14); ctx.stroke();
  ctx.fillStyle = '#4a3820'; ctx.font = '700 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✦ The Living Atlas of Auralis ✦', view.w / 2, my + 48);
  ctx.font = 'italic 15.5px Georgia, serif'; ctx.fillStyle = '#7a5c2e';
  ctx.fillText('Ink appears where your feet and keel have been · golden dashes are your route · M to close', view.w / 2, my + 72);

  const mapX = mx + 36, mapY = my + 88, mapW = mw - 252, mapH = mh - 168;
  const sx = mapW / WORLD_W, sy = mapH / WORLD_H;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 12); ctx.clip();
  ctx.fillStyle = '#cdbb92'; ctx.fillRect(mapX, mapY, mapW, mapH);
  for (let r = 0; r < TILE_ROWS; r++) for (let c = 0; c < TILE_COLS; c++) {
    const wx = c * TILE, wy = r * TILE;
    const known = state.discovered.has(discoveryKey(wx + 20, wy + 20));
    ctx.fillStyle = known ? MAP_COLORS[TILES[r][c]] : (TILES[r][c] === 'deep' || TILES[r][c] === 'shallow' ? '#b7a67e' : '#c2af83');
    ctx.fillRect(mapX + wx * sx, mapY + wy * sy, TILE * sx + 1, TILE * sy + 1);
  }
  ctx.strokeStyle = 'rgba(122,92,46,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.points.forEach((p, i) => i === 0 ? ctx.moveTo(mapX + p.x * sx, mapY + p.y * sy) : ctx.lineTo(mapX + p.x * sx, mapY + p.y * sy));
    ctx.stroke();
  }
  if (state.route?.length > 1) {
    ctx.strokeStyle = '#e09a12'; ctx.lineWidth = 4.4; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -state.t * 34;
    ctx.beginPath();
    state.route.forEach((p, i) => i === 0 ? ctx.moveTo(mapX + p.x * sx, mapY + p.y * sy) : ctx.lineTo(mapX + p.x * sx, mapY + p.y * sy));
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const shard of state.shards) {
    if (shard.taken || !state.discovered.has(discoveryKey(shard.x, shard.y))) continue;
    ctx.fillStyle = '#1b9db5';
    ctx.save(); ctx.translate(mapX + shard.x * sx, mapY + shard.y * sy); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect(mapX, mapY, mapW, mapH, 12); ctx.stroke();

  // Landmark seals and names, revealed by discovery.
  ctx.textAlign = 'left';
  for (const lm of LANDMARKS) {
    const px = mapX + lm.x * sx, py = mapY + lm.y * sy;
    const known = state.discovered.has(discoveryKey(lm.x, lm.y)) || state.stamps.has(lm.id);
    ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2);
    ctx.fillStyle = state.stamps.has(lm.id) ? PALETTE.gold : known ? '#fdf6df' : 'rgba(190,170,130,0.8)';
    ctx.fill(); ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#4a3820'; ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(known ? lm.stamp : '?', px, py + 4.5);
    if (known) {
      ctx.font = '700 14.5px Georgia, serif';
      const w = ctx.measureText(lm.name).width;
      ctx.fillStyle = 'rgba(243,229,195,0.88)';
      ctx.fillRect(px - w / 2 - 5, py + 15, w + 10, 20);
      ctx.fillStyle = '#4a3820'; ctx.fillText(lm.name, px, py + 30);
    }
  }
  if (state.objective) {
    const px = mapX + state.objective.x * sx, py = mapY + state.objective.y * sy;
    ctx.save(); ctx.translate(px, py - 22 + Math.sin(state.t * 3) * 3); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = PALETTE.coral; ctx.fillRect(-8, -8, 16, 16);
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 2; ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
  }
  const px = mapX + state.player.x * sx, py = mapY + state.player.y * sy;
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.facing);
  ctx.fillStyle = '#177e89'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Legend column: seals earned, tasks done, how to read the chart.
  const lx = mapX + mapW + 26;
  ctx.textAlign = 'left'; ctx.fillStyle = '#4a3820';
  ctx.font = '700 19px Georgia, serif'; ctx.fillText('Atlas seals', lx, mapY + 22);
  LANDMARKS.forEach((lm, i) => {
    const y = mapY + 52 + i * 27;
    ctx.beginPath(); ctx.arc(lx + 11, y - 5, 11, 0, Math.PI * 2);
    ctx.fillStyle = state.stamps.has(lm.id) ? PALETTE.gold : 'rgba(190,170,130,0.55)';
    ctx.fill(); ctx.strokeStyle = '#7a5c2e'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#4a3820'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(state.stamps.has(lm.id) ? lm.stamp : '·', lx + 11, y - 1);
    ctx.textAlign = 'left'; ctx.font = '14.5px Georgia, serif';
    ctx.fillStyle = state.stamps.has(lm.id) ? '#4a3820' : '#9a855e';
    ctx.fillText(lm.name.replace(' Lighthouse', ''), lx + 30, y);
  });
  const quest = currentQuest(state.quest);
  ctx.fillStyle = '#4a3820'; ctx.font = '700 19px Georgia, serif';
  ctx.fillText('Current task', lx, mapY + 52 + LANDMARKS.length * 27 + 26);
  ctx.font = '15px Georgia, serif';
  wrapText(ctx, quest ? `${quest.title} — ${objectiveText(state.quest, state.npcs)}` : 'Circuit complete. Free roam!', lx, mapY + 52 + LANDMARKS.length * 27 + 52, 176, 20, 5);
  ctx.fillStyle = '#7a5c2e'; ctx.font = '14px Georgia, serif';
  ctx.fillText(`◆ wind shards ${state.shardsTaken}/${state.shards.length}`, mx + 40, my + mh - 34);
  ctx.fillText(`Tasks done ${state.quest.completed.length}/${QUEST_CHAIN.length} · explored ${Math.round(state.discovered.size / ((WORLD_W / DISCOVERY_CELL) * (WORLD_H / DISCOVERY_CELL)) * 100)}%`, mx + 300, my + mh - 34);
  ctx.textAlign = 'right';
  ctx.fillText('N ↑ · the strait is crossed by the Bridge of Bells or by sail', mx + mw - 40, my + mh - 34);
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(10,22,34,0.62)'; ctx.fillRect(0, 0, view.w, view.h);
  panel(ctx, view.w / 2 - 400, view.h / 2 - 268, 800, 536, 0.96);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fdf6df';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText('Auralis — Courier\u2019s Handbook', view.w / 2, view.h / 2 - 208);
  ctx.font = 'italic 16.5px Georgia, serif'; ctx.fillStyle = PALETTE.gold;
  ctx.fillText('Six deliveries, ten seals, twenty-four wind shards, one veering wind.', view.w / 2, view.h / 2 - 178);
  const rows = [
    ['WASD / arrows', 'Walk, ride and steer. The camera follows; roads are faster.'],
    ['Shift', 'Sprint on foot (stamina) · trim the sail on a boat for a boost.'],
    ['E', 'Talk to islanders, mount a bicycle or sloop, step ashore.'],
    ['M', 'The Living Atlas: discovered terrain, seals and your Golden Route.'],
    ['Golden Route', 'The dashed ribbon follows real roads and the bridge to your task.'],
    ['Windward Sailing', 'Boats fly downwind, crawl head-to-wind. Tack across it; watch the gauge.'],
    ['Day & weather', 'Dusk lights lamps and the Cape Lumen beam. Rain squalls roll through.'],
    ['H / P', 'This handbook · pause. Click also wakes the courier and the music.'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([key, text], i) => {
    const y = view.h / 2 - 132 + i * 46;
    ctx.fillStyle = PALETTE.gold; ctx.font = '700 17px Georgia, serif';
    ctx.fillText(key, view.w / 2 - 356, y);
    ctx.fillStyle = '#e6f0f2'; ctx.font = '16.5px Georgia, serif';
    ctx.fillText(text, view.w / 2 - 140, y);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#9fc3cf'; ctx.font = '15px Georgia, serif';
  ctx.fillText('Press H to return to the road', view.w / 2, view.h / 2 + 238);
}
