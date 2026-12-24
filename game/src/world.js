// world.js — the archipelago itself: heightfield terrain, roads, landmarks,
// scattered props, collectibles, NPC homes and the road graph the Golden
// Route Ribbon follows. One job: static world data and terrain queries.

import { WORLD_W, WORLD_H, TILE, clamp, dist, hash2 } from './config.js';

// Seeded RNG so every visit grows the same islands, forests and villages.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Island masses: gaussian hills summed into a heightfield. amp/sigma shape
// each island; the snowpeak is deliberately tall, the cove deliberately low.
const ISLAND_MASSES = [
  { x: 1500, y: 1900, amp: 1.1, sigma: 620 },   // main island heart
  { x: 820, y: 2380, amp: 0.55, sigma: 300 },    // Port Sable headland
  { x: 700, y: 1080, amp: 0.8, sigma: 400 },    // Cape Lumen
  { x: 2350, y: 1250, amp: 0.9, sigma: 460 },   // Verdant Temple rise
  { x: 2100, y: 2550, amp: 0.8, sigma: 460 },   // Windmill Hamlet fields
  { x: 2700, y: 2000, amp: 0.55, sigma: 300 },    // bridge west bank
  { x: 3350, y: 1900, amp: 0.55, sigma: 300 },   // bridge east bank
  { x: 3600, y: 2680, amp: 0.8, sigma: 440 },   // Crystal Cove
  { x: 3980, y: 880, amp: 1.6, sigma: 440 },    // Snowpeak
  { x: 4480, y: 1750, amp: 0.95, sigma: 460 },   // Observatory hill
  { x: 3300, y: 1080, amp: 0.6, sigma: 300 },    // Sunken Market islet
  { x: 1150, y: 3050, amp: 0.72, sigma: 380 },   // south islet
  { x: 4650, y: 2900, amp: 0.78, sigma: 420 },   // far south-east islet
  { x: 480, y: 520, amp: 0.66, sigma: 340 },     // north-west islet
];

// Named places. kind drives the structure drawn by render.js; stamp is the
// Living Atlas seal earned by visiting.
export const LANDMARKS = [
  { id: 'port', name: 'Port Sable', kind: 'port', x: 850, y: 2360, stamp: '⚓', blurb: 'Salt, rope and outgoing mail.' },
  { id: 'village', name: 'Ember Village', kind: 'village', x: 1650, y: 1840, stamp: '✿', blurb: 'Roofs the colour of kiln fire.' },
  { id: 'lighthouse', name: 'Cape Lumen Lighthouse', kind: 'lighthouse', x: 660, y: 1040, stamp: '✦', blurb: 'Its beam writes on the water.' },
  { id: 'temple', name: 'Verdant Temple', kind: 'temple', x: 2350, y: 1230, stamp: '❀', blurb: 'Three bells, older than the road.' },
  { id: 'windmill', name: 'Windmill Hamlet', kind: 'windmill', x: 2080, y: 2520, stamp: '✣', blurb: 'The sails read the weather first.' },
  { id: 'bridge', name: 'Bridge of Bells', kind: 'bridge', x: 2980, y: 1970, stamp: '♪', blurb: 'Every crossing rings a little.' },
  { id: 'cove', name: 'Crystal Cove', kind: 'cove', x: 3600, y: 2660, stamp: '◆', blurb: 'The cliffs hum at low tide.' },
  { id: 'snowpeak', name: 'Snowpeak Shrine', kind: 'shrine', x: 3980, y: 880, stamp: '❄', blurb: 'A flag for every courier who climbs.' },
  { id: 'observatory', name: 'Starfall Observatory', kind: 'observatory', x: 4480, y: 1730, stamp: '☾', blurb: 'Charts of wind and falling light.' },
  { id: 'market', name: 'Sunken Market', kind: 'market', x: 3300, y: 1080, stamp: '◉', blurb: 'Stalls on stilts, prices by tide.' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Road graph: nodes are junctions and landmarks, edges are the roads drawn
// on the ground and the route the ribbon follows. bends make roads curve.
export const ROAD_NODES = {
  port: [850, 2360], village: [1650, 1840], lighthouse: [660, 1040],
  temple: [2350, 1230], windmill: [2080, 2520], bridgeW: [2740, 2040],
  bridgeE: [3230, 1900], cove: [3600, 2660], snowpeak: [3980, 880],
  observatory: [4480, 1730], market: [3300, 1080],
  coastJunction: [1250, 2620], northJunction: [1180, 1380],
  templeJunction: [2050, 1520], eastJunction: [3850, 2150],
};
export const ROAD_EDGES = [
  ['port', 'coastJunction', [[1050, 2560]]],
  ['coastJunction', 'windmill', [[1680, 2660]]],
  ['port', 'village', [[1180, 2140], [1420, 1980]]],
  ['village', 'northJunction', [[1400, 1580]]],
  ['northJunction', 'lighthouse', [[920, 1180]]],
  ['northJunction', 'templeJunction', [[1650, 1420]]],
  ['village', 'templeJunction', [[1880, 1680]]],
  ['templeJunction', 'temple', [[2220, 1360]]],
  ['village', 'windmill', [[1830, 2220]]],
  ['windmill', 'bridgeW', [[2450, 2320]]],
  ['temple', 'bridgeW', [[2620, 1620]]],
  ['bridgeW', 'bridgeE', [[2980, 1970]], 'bridge'],
  ['bridgeE', 'cove', [[3450, 2280]]],
  ['bridgeE', 'eastJunction', [[3560, 2000]]],
  ['eastJunction', 'cove', [[3780, 2400]]],
  ['eastJunction', 'observatory', [[4180, 1880]]],
  ['temple', 'market', [[2850, 1120]]],
  ['market', 'snowpeak', [[3650, 950]]],
  ['snowpeak', 'observatory', [[4320, 1280]]],
  ['cove', 'observatory', [[4200, 2280]]],
];

// Flattened road polylines with a flag for the bridge span over open water.
export const ROADS = ROAD_EDGES.map(([a, b, bends, kind]) => ({
  kind: kind || 'road',
  points: [ROAD_NODES[a], ...(bends || []), ROAD_NODES[b]].map(([x, y]) => ({ x, y })),
}));

function distanceToSegment(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / len2, 0, 1);
  return dist(px, py, a.x + dx * t, a.y + dy * t);
}
export function distanceToRoads(x, y, onlyKind = null) {
  let best = Infinity;
  for (const road of ROADS) {
    if (onlyKind && road.kind !== onlyKind) continue;
    for (let i = 0; i < road.points.length - 1; i++) {
      best = Math.min(best, distanceToSegment(x, y, road.points[i], road.points[i + 1]));
    }
  }
  return best;
}

// Heightfield: islands, flattened near roads and landmarks so settlements
// sit on walkable ground, pinched at the world edge so the sea rings all.
export function heightAt(x, y) {
  let sum = 0;
  for (const m of ISLAND_MASSES) {
    const d2 = (x - m.x) ** 2 + (y - m.y) ** 2;
    sum += m.amp * Math.exp(-d2 / (2 * m.sigma * m.sigma));
  }
  // Soft cap: overlapping island masses make broad lowlands, not a plateau
  // of snow. Only the Snowpeak term below punches through to real altitude.
  let h = -0.62 + 1.55 * (1 - Math.exp(-sum / 0.95));
  const peakD2 = (x - 3980) ** 2 + (y - 880) ** 2;
  h += 0.62 * Math.exp(-peakD2 / (2 * 320 * 320));
  // Carved water: the Bell Strait under the bridge, Port Sable bay and the
  // cove roadstead — sailing must matter, not just walking.
  const straitWindow = clamp(1 - Math.abs(y - 1950) / 750, 0, 1);
  h -= 0.95 * Math.exp(-(((x - 2980) / 215) ** 2)) * straitWindow;
  h -= 0.72 * Math.exp(-(((x - 600) ** 2 + (y - 2720) ** 2) / (2 * 330 * 330)));
  h -= 0.62 * Math.exp(-(((x - 3650) ** 2 + (y - 3280) ** 2) / (2 * 390 * 390)));
  h += 0.035 * Math.sin(x * 0.004 + y * 0.0027) + 0.03 * Math.cos(y * 0.005 - x * 0.0018);
  const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);
  h -= clamp((420 - edge) / 420, 0, 1) * 0.55;
  const roadDist = distanceToRoads(x, y, 'road');
  if (roadDist < 150) h = Math.max(h, 0.30 - roadDist * 0.0006);
  for (const l of LANDMARKS) {
    if (l.kind === 'bridge') continue;
    const d = dist(x, y, l.x, l.y);
    if (d < 240) h = Math.max(h, 0.38 + (1 - d / 240) * 0.08);
  }
  return h;
}

export function terrainAt(x, y) {
  if (distanceToRoads(x, y, 'bridge') < 46) return 'bridge';
  const h = heightAt(x, y);
  if (h < -0.15) return 'deep';
  if (h < 0.04) return 'shallow';
  if (h < 0.15) return 'sand';
  if (h < 0.54) return hash2(Math.floor(x / 160), Math.floor(y / 160)) > 0.62 ? 'meadow' : 'grass';
  if (h < 0.68) return 'forest';
  if (h < 0.82) return 'hill';
  if (h < 0.98) return 'rock';
  return 'snow';
}
export const isWater = (t) => t === 'deep' || t === 'shallow';
export const isWalkableTerrain = (t) => t !== 'deep'; // shallow can be waded
export const isSailableTerrain = (t) => isWater(t);

// Precomputed tile grid: render and the atlas read this instead of
// re-evaluating the heightfield thousands of times per frame.
export const TILE_COLS = Math.ceil(WORLD_W / TILE);
export const TILE_ROWS = Math.ceil(WORLD_H / TILE);
export const TILES = (() => {
  const grid = [];
  for (let r = 0; r < TILE_ROWS; r++) {
    const row = [];
    for (let c = 0; c < TILE_COLS; c++) row.push(terrainAt(c * TILE + TILE / 2, r * TILE + TILE / 2));
    grid.push(row);
  }
  return grid;
})();
export const tileAt = (x, y) => {
  const c = clamp(Math.floor(x / TILE), 0, TILE_COLS - 1);
  const r = clamp(Math.floor(y / TILE), 0, TILE_ROWS - 1);
  return TILES[r][c];
};

// --- Props: trees, houses, rocks and village dressing, seeded once. -------
const HOUSE_SPOTS = [
  // Ember Village cluster
  [1560, 1750, 0], [1740, 1760, 1], [1580, 1930, 2], [1760, 1940, 0], [1650, 1660, 1],
  // Port Sable
  [760, 2260, 2], [950, 2280, 0], [720, 2460, 1],
  // Windmill Hamlet
  [1960, 2420, 1], [2200, 2440, 2], [2020, 2640, 0],
  // Crystal Cove + market stilts + observatory cottage
  [3500, 2570, 2], [3720, 2760, 1], [3220, 1000, 0], [3400, 1160, 2], [4380, 1840, 1],
];
export function buildProps() {
  const rng = makeRng(20261224);
  const props = [];
  for (const [x, y, variant] of HOUSE_SPOTS) props.push({ kind: 'house', x, y, variant, r: 52, solid: true });
  let placed = 0, guard = 0;
  while (placed < 1080 && guard++ < 30000) {
    const x = 80 + rng() * (WORLD_W - 160), y = 80 + rng() * (WORLD_H - 160);
    const t = tileAt(x, y);
    if (distanceToRoads(x, y) < 78) continue;
    if (LANDMARKS.some((l) => dist(x, y, l.x, l.y) < 150)) continue;
    const roll = rng();
    if ((t === 'forest' || t === 'grass' || t === 'meadow') && roll < 0.72) {
      props.push({ kind: t === 'forest' ? 'pine' : 'tree', x, y, r: 20, solid: true, s: 0.62 + rng() * 0.42, hue: rng() });
    } else if (t === 'sand' && roll < 0.4) {
      props.push({ kind: 'palm', x, y, r: 16, solid: true, s: 0.85 + rng() * 0.4, lean: rng() * 0.5 - 0.25 });
    } else if ((t === 'hill' || t === 'rock' || t === 'snow') && roll < 0.55) {
      props.push({ kind: t === 'snow' ? 'snowpine' : 'rock', x, y, r: 22, solid: true, s: 0.7 + rng() * 0.8 });
    } else if ((t === 'grass' || t === 'meadow') && roll < 0.9) {
      props.push({ kind: 'flowers', x, y, r: 0, solid: false, hue: rng() });
    } else if (t === 'shallow' && roll < 0.3) {
      props.push({ kind: 'reeds', x, y, r: 0, solid: false });
    } else continue;
    placed++;
  }
  // Lamps and signposts dress the roads; crystals dress the cove.
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i], b = road.points[i + 1];
      const steps = Math.floor(dist(a.x, a.y, b.x, b.y) / 340);
      for (let sIdx = 1; sIdx <= steps; sIdx++) {
        const t = sIdx / (steps + 1);
        props.push({ kind: 'lamp', x: a.x + (b.x - a.x) * t + 44, y: a.y + (b.y - a.y) * t + 30, r: 8, solid: true });
      }
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, d = 120 + rng() * 330;
    props.push({ kind: 'crystal', x: 3600 + Math.cos(a) * d, y: 2660 + Math.sin(a) * d * 0.8, r: 18, solid: true, s: 0.6 + rng() });
  }
  for (let i = 0; i < 40; i++) { // harbour crates and barrels
    props.push({ kind: rng() > 0.5 ? 'crate' : 'barrel', x: 700 + rng() * 380, y: 2280 + rng() * 260, r: 16, solid: true });
  }
  return props;
}

// --- People and pickups -----------------------------------------------------
export const NPC_DEFS = [
  { id: 'mira', name: 'Mira the Postmaster', home: 'port', x: 905, y: 2425, color: '#e4572e', lines: ['Windward Post, at your service!', 'The parcel for Ember Village is sealed with blue wax. Elder Bram is waiting.', 'Mind the wind gauge when you sail — a tailwind is free speed.'] },
  { id: 'bram', name: 'Elder Bram', home: 'village', x: 1695, y: 1885, color: '#6c4a7d', lines: ['Ah, the blue-wax parcel. You walk like the road owes you money.', 'Light the three road beacons, courier. The isles forget their paths otherwise.'] },
  { id: 'wren', name: 'Wren the Baker', home: 'village', x: 1590, y: 1800, color: '#f2b33d', lines: ['Ember rolls, still warm!', 'Sprint with Shift, but watch your stamina ribbon.'] },
  { id: 'keeper', name: 'Keeper Odile', home: 'lighthouse', x: 715, y: 1105, color: '#177e89', lines: ['Cape Lumen, lit every dusk since my grandmother.', 'Take the temple bells next. Ring all three and the valley answers.'] },
  { id: 'priest', name: 'Sister Anouk', home: 'temple', x: 2350, y: 1335, color: '#4e8a4a', lines: ['The Verdant Temple keeps the old road-song.', 'Ring the east, west and garden bells. Then the mountain may have you.'] },
  { id: 'miller', name: 'Miller Tobin', home: 'windmill', x: 2135, y: 2575, color: '#b5651d', lines: ['Sails say a fair wind by evening.', 'Finish the circuit and the hamlet throws the Lantern Supper.'] },
  { id: 'fisher', name: 'Fisher June', home: 'cove', x: 3545, y: 2710, color: '#2a6f97', lines: ['Crystal Cove hums when the tide turns.', 'Tack across the wind, never straight into it.'] },
  { id: 'astronomer', name: 'Dr. Selene Voss', home: 'observatory', x: 4435, y: 1790, color: '#3d348b', lines: ['Starfall Observatory. We chart wind like other folk chart stars.', 'Your atlas stamps would make a fine constellation.'] },
  { id: 'trader', name: 'Trader Pim', home: 'market', x: 3345, y: 1125, color: '#c44569', lines: ['Sunken Market! Prices rise with the tide, friend.', 'Wind shards fetch a smile anywhere. Collect them all.'] },
];

// Wind shards: optional collectibles sprinkled along roads, shores and islets.
export const SHARD_SPOTS = [
  [1180, 2140], [1400, 1580], [920, 1180], [2050, 1520], [1830, 2220], [2450, 2320],
  [2980, 1970], [3450, 2280], [4180, 1880], [2850, 1120], [3650, 950], [4320, 1280],
  [1050, 2560], [1680, 2660], [3780, 2400], [4200, 2280], [480, 520], [1150, 3050],
  [4650, 2900], [700, 1500], [2700, 900], [1500, 2900], [3950, 3200], [500, 1900],
];

// --- Golden Route: shortest path over the road graph -----------------------
export function routeBetween(fromX, fromY, toX, toY) {
  const ids = Object.keys(ROAD_NODES);
  const nearest = (x, y) => ids.reduce((best, id) =>
    dist(x, y, ...ROAD_NODES[id]) < dist(x, y, ...ROAD_NODES[best]) ? id : best, ids[0]);
  const start = nearest(fromX, fromY), goal = nearest(toX, toY);
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === goal) break;
    for (const [a, b] of ROAD_EDGES) {
      const next = a === cur ? b : b === cur ? a : null;
      if (next && !prev.has(next)) { prev.set(next, cur); queue.push(next); }
    }
  }
  if (!prev.has(goal)) return [{ x: fromX, y: fromY }, { x: toX, y: toY }];
  const chain = [];
  for (let cur = goal; cur; cur = prev.get(cur)) chain.unshift(cur);
  // Stitch edge bend points so the ribbon hugs the drawn road.
  const points = [{ x: fromX, y: fromY }];
  for (let i = 0; i < chain.length - 1; i++) {
    const edge = ROAD_EDGES.find(([a, b]) =>
      (a === chain[i] && b === chain[i + 1]) || (b === chain[i] && a === chain[i + 1]));
    const bends = (edge[2] || []).map(([x, y]) => ({ x, y }));
    if (edge[0] !== chain[i]) bends.reverse();
    points.push(...bends, { x: ROAD_NODES[chain[i + 1]][0], y: ROAD_NODES[chain[i + 1]][1] });
  }
  points.push({ x: toX, y: toY });
  return points;
}
