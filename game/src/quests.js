// quests.js — the Windward Post circuit: a six-stage delivery chain that
// walks, rides and sails the player across every corner of the archipelago.
// One job: quest definitions and progress. The Golden Route Ribbon and the
// compass read the current objective from here.

import { dist } from './config.js';
import { landmarkById } from './world.js';

// type: talk (reach an NPC), visit (reach a place), collect (touch points).
export const QUEST_CHAIN = [
  {
    id: 'parcel', title: 'The Blue-Wax Parcel',
    brief: 'Carry Mira\u2019s parcel from Port Sable to Elder Bram in Ember Village.',
    type: 'talk', npc: 'bram', reward: 'Elder Bram\u2019s trust',
  },
  {
    id: 'beacons', title: 'Light the Road Beacons',
    brief: 'Touch the three unlit road beacons so travellers can read the isles.',
    type: 'collect', points: [[1180, 2140], [1830, 2220], [2450, 2320]],
    pointName: 'road beacon', reward: 'Roads remembered',
  },
  {
    id: 'lighthouse', title: 'Oil for Cape Lumen',
    brief: 'Sail or walk to Cape Lumen Lighthouse and report to Keeper Odile.',
    type: 'talk', npc: 'keeper', reward: 'Keeper\u2019s chart',
  },
  {
    id: 'bells', title: 'Ring the Temple Bells',
    brief: 'Ring the east, west and garden bells of the Verdant Temple.',
    type: 'collect', points: [[2220, 1180], [2480, 1180], [2350, 1400]],
    pointName: 'temple bell', reward: 'The valley answers',
  },
  {
    id: 'flag', title: 'The Snowpeak Flag',
    brief: 'Climb to the Snowpeak Shrine and raise the courier flag.',
    type: 'visit', landmark: 'snowpeak', reward: 'A flag among flags',
  },
  {
    id: 'supper', title: 'The Lantern Supper',
    brief: 'Return to Miller Tobin at Windmill Hamlet to close the circuit.',
    type: 'talk', npc: 'miller', reward: 'Lantern Supper, guest of honour',
  },
];

export function createQuestState() {
  return { index: 0, collected: new Set(), completed: [], finished: false };
}
export const currentQuest = (state) => (state.finished ? null : QUEST_CHAIN[state.index]);

// The point the compass, marker beam and Golden Route all aim at.
export function objectivePoint(state, npcs) {
  const quest = currentQuest(state);
  if (!quest) return null;
  if (quest.type === 'talk') {
    const npc = npcs.find((n) => n.id === quest.npc);
    return npc ? { x: npc.x, y: npc.y, label: npc.name } : null;
  }
  if (quest.type === 'visit') {
    const place = landmarkById(quest.landmark);
    return { x: place.x, y: place.y, label: place.name };
  }
  const next = quest.points.findIndex((_, i) => !state.collected.has(i));
  if (next === -1) return null;
  const [x, y] = quest.points[next];
  return { x, y, label: `${quest.pointName} ${state.collected.size + 1}/${quest.points.length}`, pointIndex: next };
}

export function objectiveText(state, npcs) {
  const quest = currentQuest(state);
  if (!quest) return 'Circuit complete — the isles are yours. Hunt wind shards and atlas stamps.';
  const target = objectivePoint(state, npcs);
  return target ? `${quest.brief} → ${target.label}` : quest.brief;
}

// Advance progress for proximity objectives. Returns event names for main.js
// to turn into sound, toasts and fireworks: 'collect', 'questDone', 'allDone'.
export function checkQuestProgress(state, player, npcs) {
  const quest = currentQuest(state);
  if (!quest) return [];
  const target = objectivePoint(state, npcs);
  if (!target) return [];
  const reach = quest.type === 'collect' ? 62 : 96;
  if (dist(player.x, player.y, target.x, target.y) > reach) return [];
  const events = [];
  if (quest.type === 'collect') {
    state.collected.add(target.pointIndex);
    events.push(quest.id === 'bells' ? 'bell' : 'collect');
    if (state.collected.size < quest.points.length) return events;
  }
  state.completed.push(quest.id);
  state.index += 1;
  state.collected = new Set();
  if (state.index >= QUEST_CHAIN.length) { state.finished = true; events.push('allDone'); }
  else events.push('questDone');
  return events;
}
