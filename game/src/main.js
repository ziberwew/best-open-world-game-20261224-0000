// main.js — assembles the game: state, loop, camera, interactions,
// discovery, weather and the ?shot= staging poses used for screenshots.
// One job: orchestration. Every system it calls lives in its own module.

import { WORLD_W, WORLD_H, VIEW_W, VIEW_H, TUNING, clamp, dist } from './config.js';
import { buildProps, NPC_DEFS, SHARD_SPOTS, LANDMARKS, routeBetween, tileAt, makeRng } from './world.js';
import { createPlayer, updatePlayerOnFoot } from './player.js';
import { createVehicles, updateVehicle, dismountSpot, nearestVehicle } from './vehicle.js';
import { createQuestState, objectivePoint, checkQuestProgress, currentQuest } from './quests.js';
import { createInput } from './input.js';
import { createAudioEngine } from './audio.js';
import { drawWorld } from './render.js';
import { drawHud, discoveryKey, DISCOVERY_CELL } from './hud.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const view = { w: VIEW_W, h: VIEW_H };
const statusLine = document.getElementById('status');
const audio = createAudioEngine();
const rng = makeRng(987654);

const state = {
  t: 0,
  dayTime: 0.34,
  weather: 'clear',
  wind: { angle: 0.5, speed: 0.9 },
  player: createPlayer(905, 2490),
  vehicles: createVehicles(),
  mounted: null,
  npcs: NPC_DEFS.map((d) => ({ ...d, homeX: d.x, homeY: d.y, facing: rng() * 6.28, walkPhase: 0, moving: false, targetX: d.x, targetY: d.y, wait: rng() * 4 })),
  props: buildProps(),
  shards: SHARD_SPOTS.map(([x, y]) => ({ x, y, taken: false })),
  shardsTaken: 0,
  quest: createQuestState(),
  objective: null,
  route: [],
  stamps: new Set(['port']),
  discovered: new Set(),
  particles: [],
  clouds: Array.from({ length: 9 }, () => ({ x: rng() * WORLD_W, y: rng() * WORLD_H, s: 0.7 + rng() * 0.9 })),
  dialog: null,
  toast: null,
  prompt: '',
  mapOpen: false,
  help: false,
  paused: false,
  demo: true,
  shotMode: false,
};
const camera = { x: state.player.x - VIEW_W / 2, y: state.player.y - VIEW_H / 2 };
let routeTimer = 0, statusTimer = 0;

const input = createInput(canvas, () => {
  if (!state.shotMode) state.demo = false;
  audio.ensureStarted();
});

function toast(text, seconds = 4.2) { state.toast = { text, until: state.t + seconds }; }
function burst(x, y, color, count = 26, speed = 190) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.9 + rng() * 0.7, maxLife: 1.6, kind: 'spark', color, size: 3 + rng() * 4,
    });
  }
}
function revealDiscovery(cx, cy, radius) {
  const c0 = Math.floor((cx - radius) / DISCOVERY_CELL), c1 = Math.floor((cx + radius) / DISCOVERY_CELL);
  const r0 = Math.floor((cy - radius) / DISCOVERY_CELL), r1 = Math.floor((cy + radius) / DISCOVERY_CELL);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const x = c * DISCOVERY_CELL + 40, y = r * DISCOVERY_CELL + 40;
    if (dist(cx, cy, x, y) <= radius) state.discovered.add(`${c},${r}`);
  }
}
function refreshObjectiveAndRoute() {
  state.objective = objectivePoint(state.quest, state.npcs);
  state.route = state.objective
    ? routeBetween(state.player.x, state.player.y, state.objective.x, state.objective.y)
    : [];
}

function handleQuestEvents(events) {
  for (const event of events) {
    if (event === 'collect') { audio.chime(); toast('✦ Beacon lit — the road remembers'); burst(state.player.x, state.player.y - 40, '#ffd166'); }
    if (event === 'bell') { audio.bell(); toast('♪ The temple bell answers across the valley'); burst(state.player.x, state.player.y - 60, '#a8e063'); }
    if (event === 'questDone') {
      audio.fanfare();
      const next = currentQuest(state.quest);
      toast(`✉ Task complete! Next: ${next ? next.title : ''}`, 5.2);
      burst(state.player.x, state.player.y - 50, '#f2b33d', 42, 260);
      refreshObjectiveAndRoute();
    }
    if (event === 'allDone') {
      audio.fanfare();
      toast('🎉 The Lantern Supper! Circuit complete — free roam the isles', 7);
      for (let i = 0; i < 5; i++) burst(state.player.x + (rng() - 0.5) * 420, state.player.y - 160 - rng() * 160,
        ['#f2b33d', '#e4572e', '#7ed6df', '#ef7aa0', '#a8e063'][i], 46, 300);
      refreshObjectiveAndRoute();
    }
  }
}

function nearestNpc() {
  return state.npcs.filter((n) => dist(state.player.x, state.player.y, n.x, n.y) < TUNING.interactRadius + 14)
    .sort((a, b) => dist(state.player.x, state.player.y, a.x, a.y) - dist(state.player.x, state.player.y, b.x, b.y))[0] || null;
}

function interact() {
  if (state.dialog) {
    state.dialog.index += 1;
    audio.talk();
    if (state.dialog.index >= state.dialog.lines.length) state.dialog = null;
    return;
  }
  if (state.mounted) {
    const spot = dismountSpot(state.mounted);
    if (!spot) { toast('⚓ Too far from shore — sail closer to step ashore'); return; }
    const wasBoat = state.mounted.kind === 'boat';
    state.mounted.speed = 0;
    state.player.x = spot.x; state.player.y = spot.y;
    state.mounted = null;
    toast(wasBoat ? '⚓ Ashore. The sloop waits at anchor.' : '🚲 Bicycle parked.');
    return;
  }
  const npc = nearestNpc();
  if (npc) {
    state.dialog = { name: npc.name, lines: npc.lines, index: 0 };
    npc.facing = Math.atan2(state.player.y - npc.y, state.player.x - npc.x);
    audio.talk();
    return;
  }
  const vehicle = nearestVehicle(state.vehicles, state.player.x, state.player.y, 104);
  if (vehicle) {
    state.mounted = vehicle;
    if (vehicle.kind === 'bike') audio.bikeBell(); else audio.splash();
    toast(vehicle.kind === 'boat'
      ? `⛵ Aboard ${vehicle.name}. Steer with WASD, Shift trims the sail.`
      : `🚲 ${vehicle.name}. Fast on roads — E to park.`);
  }
}

function updateNpcs(dt) {
  for (const npc of state.npcs) {
    if (state.dialog && state.dialog.name === npc.name) { npc.moving = false; continue; }
    npc.wait -= dt;
    const d = dist(npc.x, npc.y, npc.targetX, npc.targetY);
    if (d < 14 || npc.wait < -9) {
      npc.moving = false;
      if (npc.wait <= 0) {
        npc.wait = 2.5 + rng() * 4;
        const a = rng() * Math.PI * 2, r = 40 + rng() * 130;
        const tx = npc.homeX + Math.cos(a) * r, ty = npc.homeY + Math.sin(a) * r;
        if (tileAt(tx, ty) !== 'deep') { npc.targetX = tx; npc.targetY = ty; }
      }
      continue;
    }
    npc.moving = true;
    npc.facing = Math.atan2(npc.targetY - npc.y, npc.targetX - npc.x);
    npc.x += Math.cos(npc.facing) * 52 * dt;
    npc.y += Math.sin(npc.facing) * 52 * dt;
    npc.walkPhase += dt * 6.4;
  }
}

function update(dt) {
  state.t += dt;
  if (state.shotMode) {
    // Screenshot poses are real states, held still: only particles and
    // ambient animation (driven by state.t) advance.
    for (const p of state.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    state.particles = state.particles.filter((p) => p.life > 0);
    return;
  }
  state.dayTime = (state.dayTime + dt / TUNING.dayLengthSeconds) % 1;
  // The wind veers slowly; weather fronts pass on a long cycle.
  state.wind.angle = 0.5 + Math.sin(state.t * 0.021) * 1.15 + Math.sin(state.t * 0.0073) * 0.7;
  state.wind.speed = 0.75 + Math.sin(state.t * 0.045) * 0.35;
  state.weather = (state.t % 110) > 88 ? 'rain' : 'clear';
  for (const cloud of state.clouds) {
    cloud.x += Math.cos(state.wind.angle) * (14 + state.wind.speed * 22) * dt;
    cloud.y += Math.sin(state.wind.angle) * (14 + state.wind.speed * 22) * dt;
    if (cloud.x > WORLD_W + 320) cloud.x = -320;
    if (cloud.y > WORLD_H + 320) cloud.y = -320;
    if (cloud.x < -340) cloud.x = WORLD_W + 300;
    if (cloud.y < -340) cloud.y = WORLD_H + 300;
  }

  if (input.wasPressed('m')) state.mapOpen = !state.mapOpen;
  if (input.wasPressed('h')) state.help = !state.help;
  if (input.wasPressed('p') || input.wasPressed('escape')) {
    if (state.mapOpen) state.mapOpen = false;
    else if (state.help) state.help = false;
    else state.paused = !state.paused;
  }
  if (input.wasPressed('e') || input.wasPressed('space')) interact();
  if (state.paused || state.help || state.mapOpen) return;

  // Movement intent: the player, or the demo courier following the route.
  let axis = input.axis();
  if (state.demo && !state.shotMode) {
    const next = state.route.find((p) => dist(state.player.x, state.player.y, p.x, p.y) > 70);
    if (next) {
      const a = Math.atan2(next.y - state.player.y, next.x - state.player.x);
      axis = { x: Math.cos(a), y: Math.sin(a) };
    }
  }
  const events = [];
  let nearWater = false;
  if (state.mounted) {
    updateVehicle(state.mounted, state.player, axis, input.sprinting(), state.wind, dt, state.props, events);
    nearWater = state.mounted.kind === 'boat';
    if (events.includes('wake')) {
      state.particles.push({
        x: state.mounted.x - Math.cos(state.mounted.heading) * 52,
        y: state.mounted.y - Math.sin(state.mounted.heading) * 52,
        vx: 0, vy: 0, life: 1.5, maxLife: 1.5, kind: 'wake', size: 15,
      });
    }
    if (state.mounted.kind === 'bike' && state.mounted.speed > 330 && rng() < dt * 14) {
      state.particles.push({ x: state.player.x, y: state.player.y + 16, vx: -state.player.vx * 0.1, vy: 12, life: 0.6, maxLife: 0.6, kind: 'dust', size: 9 });
    }
  } else {
    const result = updatePlayerOnFoot(state.player, axis, input.sprinting() || (state.demo && !state.shotMode), dt, state.props, events);
    nearWater = result.nearWater;
    if (events.includes('step')) audio.step(state.player.onRoad);
    if (events.includes('splash')) audio.splash();
    if (result.speedNow > 300 && rng() < dt * 12) {
      state.particles.push({ x: state.player.x, y: state.player.y + 18, vx: 0, vy: 10, life: 0.55, maxLife: 0.55, kind: 'dust', size: 8 });
    }
  }
  audio.update(dt, nearWater);
  updateNpcs(dt);

  // Discovery, atlas stamps and wind shards.
  revealDiscovery(state.player.x, state.player.y, TUNING.discoverRadius);
  for (const lm of LANDMARKS) {
    if (!state.stamps.has(lm.id) && dist(state.player.x, state.player.y, lm.x, lm.y) < TUNING.stampRadius) {
      state.stamps.add(lm.id);
      audio.stamp();
      toast(`${lm.stamp} Atlas seal earned — ${lm.name}. ${lm.blurb}`, 5);
      burst(lm.x, lm.y - 90, '#f2b33d', 30, 220);
    }
  }
  for (const shard of state.shards) {
    if (!shard.taken && dist(state.player.x, state.player.y, shard.x, shard.y) < 48) {
      shard.taken = true; state.shardsTaken += 1;
      audio.chime();
      toast(`◆ Wind shard ${state.shardsTaken}/${state.shards.length} — it hums with the trade wind`);
      burst(shard.x, shard.y, '#7ed6df', 22, 170);
    }
  }
  handleQuestEvents(checkQuestProgress(state.quest, state.player, state.npcs));

  // Context prompt.
  if (state.dialog) state.prompt = '';
  else if (state.mounted) state.prompt = state.mounted.kind === 'boat' ? 'E — step ashore (near land)' : 'E — park the bicycle';
  else {
    const npc = nearestNpc();
    const vehicle = nearestVehicle(state.vehicles, state.player.x, state.player.y, 104);
    state.prompt = npc ? `E — talk to ${npc.name}`
      : vehicle ? `E — ${vehicle.kind === 'boat' ? 'board' : 'ride'} ${vehicle.name}` : '';
  }

  routeTimer -= dt;
  if (routeTimer <= 0) { routeTimer = 0.6; refreshObjectiveAndRoute(); }
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'spark') p.vy += 130 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  // Camera: smooth follow with a lookahead toward facing.
  const lookX = Math.cos(state.player.facing) * 64, lookY = Math.sin(state.player.facing) * 44;
  const targetX = clamp(state.player.x + lookX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const targetY = clamp(state.player.y + lookY - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  const ease = 1 - Math.exp(-dt * 3.4);
  camera.x += (targetX - camera.x) * ease;
  camera.y += (targetY - camera.y) * ease;

  statusTimer -= dt;
  if (statusTimer <= 0) {
    statusTimer = 2;
    const quest = currentQuest(state.quest);
    statusLine.textContent = quest
      ? `Auralis. Task: ${quest.title}. Stamps ${state.stamps.size} of ${LANDMARKS.length}.`
      : 'Auralis. Circuit complete, free roam.';
  }
}

// --- Screenshot staging: real game states, posed via ?shot= ----------------
function stageShot(name) {
  state.shotMode = true;
  state.demo = false;
  const revealAll = () => { for (let r = 0; r < WORLD_H / DISCOVERY_CELL; r++) for (let c = 0; c < WORLD_W / DISCOVERY_CELL; c++) state.discovered.add(`${c},${r}`); };
  if (name === 'cover') {
    state.demo = true; // title banner over the living world
    state.player.x = 1445; state.player.y = 1965; state.player.facing = -0.72;
    state.dayTime = 0.37;
    state.stamps = new Set(['port', 'village']);
    state.shardsTaken = 2; state.shards[0].taken = true; state.shards[4].taken = true;
    revealDiscovery(1100, 2200, 1500); revealDiscovery(1650, 1840, 900);
    toast('✉ The Blue-Wax Parcel — Ember Village awaits', 60);
  } else if (name === 'map') {
    state.player.x = 1650; state.player.y = 1890; state.player.facing = 0.9;
    state.quest.index = 1; state.quest.completed = ['parcel']; state.quest.collected = new Set([0]);
    state.stamps = new Set(['port', 'village', 'windmill']);
    state.shardsTaken = 5; state.shards.slice(0, 5).forEach((s) => { s.taken = true; });
    revealAll();
    state.mapOpen = true;
    state.dayTime = 0.42;
  } else if (name === 'vehicle') {
    const boat = state.vehicles.find((v) => v.id === 'boat-port');
    boat.x = 2975; boat.y = 1660; boat.heading = 1.38; boat.speed = 540; boat.windFactor = 0.96;
    state.mounted = boat;
    state.player.x = boat.x; state.player.y = boat.y; state.player.facing = 1.38;
    state.quest.index = 2; state.quest.completed = ['parcel', 'beacons'];
    state.stamps = new Set(['port', 'village', 'windmill']);
    state.wind.angle = 1.45; state.wind.speed = 1.05;
    state.dayTime = 0.63;
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: boat.x - Math.cos(boat.heading) * (52 + i * 17) + Math.sin(i * 0.8) * 9, y: boat.y - Math.sin(boat.heading) * (52 + i * 17),
        vx: 0, vy: 0, life: 900, maxLife: 900, kind: 'wake', size: 13 + i * 0.55,
      });
    }
    revealDiscovery(2600, 1600, 1700);
    state.shardsTaken = 4; state.shards.slice(0, 4).forEach((s) => { s.taken = true; });
    state.prompt = 'E — step ashore (near land)';
    toast('⛵ Windward Sailing — tailwind! Hold Shift to trim', 60);
  } else if (name === 'quest') {
    state.player.x = 2350; state.player.y = 1455; state.player.facing = -Math.PI / 2;
    state.quest.index = 3; state.quest.completed = ['parcel', 'beacons', 'lighthouse'];
    state.quest.collected = new Set([0]);
    state.stamps = new Set(['port', 'village', 'lighthouse', 'temple']);
    state.shardsTaken = 7; state.shards.slice(0, 7).forEach((s) => { s.taken = true; });
    const priest = state.npcs.find((n) => n.id === 'priest');
    priest.x = 2350; priest.y = 1360; priest.facing = Math.PI / 2;
    state.dialog = { name: priest.name, lines: priest.lines, index: 1 };
    state.dayTime = 0.46;
    revealDiscovery(2350, 1300, 1500); revealDiscovery(1400, 1700, 1500);
  }
  camera.x = clamp(state.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  camera.y = clamp(state.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  if (name === 'quest') camera.y = 962; // frame the whole temple roof
  refreshObjectiveAndRoute();
  revealDiscovery(state.player.x, state.player.y, TUNING.discoverRadius);
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else { refreshObjectiveAndRoute(); revealDiscovery(state.player.x, state.player.y, TUNING.discoverRadius); }
window.__auralis = state; // headless self-test handle

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  drawWorld(ctx, state, camera, view);
  drawHud(ctx, state, view);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
