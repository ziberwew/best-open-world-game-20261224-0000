// player.js — the courier on foot: weighted acceleration, sprint stamina,
// wading, road speed bonus and collision against terrain and solid props.
// One job: on-foot movement. Vehicles live in vehicle.js.

import { WORLD_W, WORLD_H, TUNING, clamp, dist } from './config.js';
import { tileAt, distanceToRoads, isWater } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 0.6, walkPhase: 0, moving: false,
    stamina: TUNING.staminaMax, exhausted: false, wading: false,
    onRoad: false, stepTimer: 0, name: 'Wren the Courier',
  };
}

// Push the courier out of solid props (trees, houses, rocks, crates).
export function resolvePropCollisions(body, props, radius) {
  for (const p of props) {
    if (!p.solid) continue;
    const d = dist(body.x, body.y, p.x, p.y);
    const min = radius + p.r * 0.72;
    if (d > 0.01 && d < min) {
      body.x = p.x + ((body.x - p.x) / d) * min;
      body.y = p.y + ((body.y - p.y) / d) * min;
    }
  }
}

export function updatePlayerOnFoot(player, axis, sprintHeld, dt, props, events) {
  const terrain = tileAt(player.x, player.y);
  player.wading = terrain === 'shallow';
  player.onRoad = distanceToRoads(player.x, player.y) < 52;
  const wantsSprint = sprintHeld && !player.exhausted && (axis.x || axis.y);
  if (wantsSprint) {
    player.stamina = Math.max(0, player.stamina - TUNING.staminaDrain * dt);
    if (player.stamina <= 0) player.exhausted = true;
  } else {
    player.stamina = Math.min(TUNING.staminaMax, player.stamina + TUNING.staminaRegen * dt);
    if (player.exhausted && player.stamina > 30) player.exhausted = false;
  }
  let speed = wantsSprint ? TUNING.sprintSpeed : TUNING.walkSpeed;
  if (player.wading) speed = TUNING.wadeSpeed;
  else if (player.onRoad) speed *= TUNING.roadBonus;
  if (terrain === 'snow' || terrain === 'hill') speed *= 0.82;

  // Weighted movement: velocity eases toward intent, so turns have heft.
  const ease = 1 - Math.exp(-dt * 7);
  player.vx += (axis.x * speed - player.vx) * ease;
  player.vy += (axis.y * speed - player.vy) * ease;
  const nextX = clamp(player.x + player.vx * dt, 40, WORLD_W - 40);
  const nextY = clamp(player.y + player.vy * dt, 40, WORLD_H - 40);
  // Deep water blocks feet; slide along the shore instead of sticking.
  if (tileAt(nextX, player.y) !== 'deep') player.x = nextX; else player.vx *= 0.4;
  if (tileAt(player.x, nextY) !== 'deep') player.y = nextY; else player.vy *= 0.4;
  resolvePropCollisions(player, props, 17);

  const speedNow = Math.hypot(player.vx, player.vy);
  player.moving = speedNow > 24;
  if (player.moving) {
    player.facing = Math.atan2(player.vy, player.vx);
    player.walkPhase += dt * speedNow * 0.045;
    player.stepTimer -= dt * speedNow;
    if (player.stepTimer <= 0) {
      player.stepTimer = 95;
      events.push(player.wading ? 'splash' : 'step');
    }
  }
  return { speedNow, terrain, nearWater: isWater(terrain) || player.wading };
}
