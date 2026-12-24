// vehicle.js — bicycles for the roads and sailboats for the straits.
// Signature system: Windward Sailing. Boat speed depends on the angle to a
// slowly veering wind, so tacking across it beats pointing straight into
// it; holding Shift trims the sail for a boost on a good point of sail.
// One job: vehicles and their physics.

import { WORLD_W, WORLD_H, TUNING, clamp, dist } from './config.js';
import { tileAt, isSailableTerrain, isWater } from './world.js';
import { resolvePropCollisions } from './player.js';

export function createVehicles() {
  return [
    { id: 'boat-port', kind: 'boat', name: 'Skimmer, Port Sable sloop', x: 655, y: 2605, heading: 0.4, speed: 0, r: 34 },
    { id: 'boat-cove', kind: 'boat', name: 'Hum, Crystal Cove sloop', x: 3620, y: 3100, heading: -1.2, speed: 0, r: 34 },
    { id: 'bike-village', kind: 'bike', name: 'Ember Village bicycle', x: 1725, y: 1905, heading: 0.8, speed: 0, r: 20 },
    { id: 'bike-windmill', kind: 'bike', name: 'Hamlet bicycle', x: 2150, y: 2465, heading: -0.5, speed: 0, r: 20 },
    { id: 'bike-observatory', kind: 'bike', name: 'Observatory bicycle', x: 4420, y: 1805, heading: 2.4, speed: 0, r: 20 },
  ];
}

// How well a heading catches the wind: 1 = running before it, 0.15 = in irons.
export function windFactor(heading, windAngle) {
  const rel = Math.abs(Math.atan2(Math.sin(heading - windAngle), Math.cos(heading - windAngle)));
  if (rel > Math.PI * 0.82) return 0.15;            // head to wind: barely moves
  return 0.35 + 0.65 * Math.cos(rel * 0.72);        // beam reach is sweet
}

export function updateVehicle(vehicle, player, axis, trimHeld, wind, dt, props, events) {
  const wantsMove = axis.x !== 0 || axis.y !== 0;
  if (vehicle.kind === 'boat') {
    if (wantsMove) {
      const desired = Math.atan2(axis.y, axis.x);
      let turn = Math.atan2(Math.sin(desired - vehicle.heading), Math.cos(desired - vehicle.heading));
      vehicle.heading += clamp(turn, -1.5 * dt, 1.5 * dt);
    }
    const factor = windFactor(vehicle.heading, wind.angle);
    const trimBoost = trimHeld && factor > 0.55 ? 1.35 : 1;
    const target = wantsMove ? TUNING.boatBaseSpeed * factor * trimBoost + 90 * factor : 0;
    vehicle.speed += (Math.min(target, TUNING.boatMaxSpeed) - vehicle.speed) * (1 - Math.exp(-dt * 0.9));
    vehicle.windFactor = factor;
    vehicle.trimming = trimHeld && factor > 0.55;
    const nx = clamp(vehicle.x + Math.cos(vehicle.heading) * vehicle.speed * dt, 50, WORLD_W - 50);
    const ny = clamp(vehicle.y + Math.sin(vehicle.heading) * vehicle.speed * dt, 50, WORLD_H - 50);
    // Hulls stop at the shore; slide along it so beaching never soft-locks.
    if (isSailableTerrain(tileAt(nx, vehicle.y))) vehicle.x = nx; else vehicle.speed *= 0.55;
    if (isSailableTerrain(tileAt(vehicle.x, ny))) vehicle.y = ny; else vehicle.speed *= 0.55;
    if (vehicle.speed > 60 && Math.random() < dt * 22) events.push('wake');
  } else {
    const target = wantsMove ? TUNING.bikeSpeed : 0;
    vehicle.speed += (target - vehicle.speed) * (1 - Math.exp(-dt * 3.2));
    if (wantsMove) vehicle.heading = Math.atan2(axis.y, axis.x);
    const nx = clamp(vehicle.x + Math.cos(vehicle.heading) * vehicle.speed * dt, 40, WORLD_W - 40);
    const ny = clamp(vehicle.y + Math.sin(vehicle.heading) * vehicle.speed * dt, 40, WORLD_H - 40);
    if (tileAt(nx, vehicle.y) !== 'deep') vehicle.x = nx; else vehicle.speed *= 0.4;
    if (tileAt(vehicle.x, ny) !== 'deep') vehicle.y = ny; else vehicle.speed *= 0.4;
    resolvePropCollisions(vehicle, props, 16);
  }
  player.x = vehicle.x; player.y = vehicle.y;
  player.facing = vehicle.heading;
  player.moving = vehicle.speed > 30;
  player.walkPhase += dt * vehicle.speed * 0.02;
}

// Where the courier steps off: beside a bike, or onto the nearest shore.
export function dismountSpot(vehicle) {
  if (vehicle.kind === 'bike') return { x: vehicle.x + 34, y: vehicle.y + 18 };
  for (let radius = 70; radius <= 240; radius += 26) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = vehicle.x + Math.cos(a) * radius, y = vehicle.y + Math.sin(a) * radius;
      const t = tileAt(x, y);
      if (!isWater(t) && t !== 'bridge') return { x, y };
    }
  }
  return null; // mid-strait: stay aboard
}
export const nearestVehicle = (vehicles, x, y, maxDist) =>
  vehicles.filter((v) => dist(x, y, v.x, v.y) < maxDist)
    .sort((a, b) => dist(x, y, a.x, a.y) - dist(x, y, b.x, b.y))[0] || null;
