'use strict';
// Run after `yarn build`: node --test tests/smelt-on-mine-goldsmith.test.cjs
// "smithing:bar-for-ore" (Power Miner, Infernal Gathering, Hotfoot, Molten Miner) pays what a furnace would:
// goldsmith gauntlets or the Smithing cape raise a gold bar from 22.5 to 56.2 XP, for the player who mined it.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test, before } = require('node:test');
require('../dist/Server').Server.installProductionPathResolver();
const { PluginManager: PM } = require('../dist/plugins/PluginManager');

let core, Smelting, capePerk = false;
before(async () => {
  await require('../dist/game/cache/CachePipeline').CachePipeline.initialize(path.resolve(__dirname, '..'));
  core = PM.getCoreApi();
  require('../plugins/skills/smithing/Core.Smithing').init({
    core,
    emitCustomEvent: (name, event) => { if (name === 'skillcape:has-perk') event.result = capePerk; },
  });
  Smelting = require('../plugins/skills/smithing/Smelting.Smithing');
});

function player(gloves) {
  return { getEquipment: () => ({ get: (slot) => (slot === core.Equipment.HANDS_SLOT && gloves ? { getId: () => gloves } : null) }) };
}
function bar(oreId, who) {
  const request = { player: who, oreId, barId: null, xp: null };
  Smelting.answerBarForOre(request);
  return request;
}

test('gold ore: 22.5 bare-handed, 56.2 in goldsmith gauntlets or with the Smithing cape perk', () => {
  const I = core.ItemIdentifiers;
  assert.equal(bar(I.GOLD_ORE, player(null)).barId, I.GOLD_BAR);
  assert.equal(bar(I.GOLD_ORE, player(null)).xp, 22.5);
  assert.ok(Math.abs(bar(I.GOLD_ORE, player(I.GOLDSMITH_GAUNTLETS)).xp - 56.2) < 1e-9);
  capePerk = true;
  try { assert.ok(Math.abs(bar(I.GOLD_ORE, player(null)).xp - 56.2) < 1e-9); } finally { capePerk = false; }
});

test('other bars and no player: unchanged', () => {
  const I = core.ItemIdentifiers;
  assert.equal(bar(I.IRON_ORE, player(I.GOLDSMITH_GAUNTLETS)).xp, 12.5);
  assert.equal(bar(I.GOLD_ORE, undefined).xp, 22.5);
});
