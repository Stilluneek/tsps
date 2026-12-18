// Run after `yarn build`: node --test tests/reflected-damage-xp.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');

const { Server } = require('../dist/Server');
Server.installProductionPathResolver();
const { PluginManager } = require('../dist/plugins/PluginManager');
const { FightStyle } = require('../dist/game/content/combat/FightStyle');

const plugin = require('../plugins/combat/ReflectedDamageXp.plugin');
const core = PluginManager.getCoreApi();

function setup(on, type, style) {
  const gained = [];
  const player = {
    isPlayer: () => true, getAsPlayer() { return this; },
    getFightType: () => ({ getStyle: () => style }),
    getSkillManager: () => ({ addExperience: (skill, xp) => gained.push([skill.getName?.() ?? String(skill), xp]) }),
  };
  const npc = { isNpc: () => true, getAsNpc() { return this; }, getCombatXpMultiplier: () => 1 };
  const saved = core.CombatFactory.getMethod;
  core.CombatFactory.getMethod = () => ({ type: () => type });
  plugin.register({ core, getPluginConfig: (key, fallback) => (key === 'ReflectedDamageXp:enabled' ? on : fallback), onCustomEvent() {} });
  return { player, npc, gained, restore: () => { core.CombatFactory.getMethod = saved; } };
}

test('ours: reflected damage on a monster pays XP to the style set, as a hit of the same damage', () => {
  const { CombatType, Skill } = core;
  const s = setup(true, CombatType.MELEE, FightStyle.DEFENSIVE);
  try {
    plugin._test.reflected({ target: s.npc, source: s.player, taken: 3 });
    const by = Object.fromEntries(s.gained);
    assert.equal(by[Skill.DEFENCE.getName()], 12);
    assert.equal(by[Skill.HITPOINTS.getName()], 4);
    assert.equal(Object.keys(by).length, 2);
  } finally { s.restore(); }
});

test('ours: ranged accurate pays Ranged; off, or against a player, nothing', () => {
  const { CombatType, Skill } = core;
  const s = setup(true, CombatType.RANGED, FightStyle.ACCURATE);
  try {
    plugin._test.reflected({ target: s.npc, source: s.player, taken: 5 });
    assert.equal(Object.fromEntries(s.gained)[Skill.RANGED.getName()], 20);
    s.gained.length = 0;
    plugin._test.reflected({ target: { isNpc: () => false }, source: s.player, taken: 5 });
    assert.equal(s.gained.length, 0);
  } finally { s.restore(); }
  const off = setup(false, CombatType.MELEE, FightStyle.ACCURATE);
  try {
    plugin._test.reflected({ target: off.npc, source: off.player, taken: 5 });
    assert.equal(off.gained.length, 0);
  } finally { off.restore(); }
});
