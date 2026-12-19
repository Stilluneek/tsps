const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");

const plugin = require("../plugins/world/TrainingDummy.plugin");
let core;
const hooks = {};
const spawned = [];
let enabled = true;

function fakeNpc() {
  const levels = new Map();
  return {
    flags: new Set(), locked: false, xp: null, bonuses: null,
    setFlag(flag, on) { if (on) this.flags.add(flag); },
    setHitpointsLocked(on) { this.locked = on; },
    setCombatXpMultiplier(value) { this.xp = value; },
    setDefenceBonusOverrides(bonuses) { this.bonuses = bonuses; },
    setCurrentLevels(skill, level) { levels.set(skill, level); },
    getCurrentLevel(skill) { return levels.get(skill) ?? 500; },
    isRegistered: () => true,
  };
}

test.before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  core = PluginManager.getCoreApi();
  plugin.register({
    core,
    getPluginConfig: (key, fallback) => (key === "TrainingDummy:enabled" ? enabled : fallback),
    onServerStartup: (handler) => (hooks.startup = handler),
    onNpcsInteraction: (names, actions) => (hooks.actions = { names, actions }),
    onCustomEvent: (name, handler) => (hooks[name] = handler),
    spawnNpc: (spec) => { const npc = Object.assign(fakeNpc(), { spec }); spawned.push(npc); return npc; },
  });
});

test("off by default: nothing spawns", () => {
  enabled = false;
  const tasks = [];
  const submit = core.TaskManager.submit;
  core.TaskManager.submit = (task) => tasks.push(task);
  try {
    hooks.startup();
  } finally {
    core.TaskManager.submit = submit;
    enabled = true;
  }
  assert.equal(spawned.length, 0);
  assert.equal(tasks.length, 0);
});

test("on: POH combat dummies on the outpost and the island with the Gemstone Crab's defences, normal XP, locked hitpoints, no retaliation", () => {
  const tasks = [];
  const submit = core.TaskManager.submit;
  core.TaskManager.submit = (task) => tasks.push(task);
  try {
    hooks.startup();
  } finally {
    core.TaskManager.submit = submit;
  }
  assert.equal(spawned.length, 1);
  const [npc] = spawned;
  assert.equal(core.CacheDefinitions.getNpc(npc.spec.id).name, "<col=00ffff>Combat dummy</col>");
  assert.deepEqual(spawned.map(({ spec }) => [spec.x, spec.y, spec.z, spec.wanderRadius]), [[2660, 2648, 0, 0]], "the outpost by the novice pier");
  assert.equal(npc.locked, true);
  assert.equal(npc.xp, 1);
  assert.ok(npc.flags.has("combat:no-retaliate"));
  assert.deepEqual(npc.bonuses, [0, 0, 0, 0, 0]);
  assert.deepEqual([npc.getCurrentLevel(core.Skill.DEFENCE), npc.getCurrentLevel(core.Skill.MAGIC)], [1, 1]);
  // A restored level is put back each tick.
  npc.setCurrentLevels(core.Skill.MAGIC, 500);
  assert.equal(tasks.length, 1, "one task tends both");
  tasks[0].execute();
  assert.equal(npc.getCurrentLevel(core.Skill.MAGIC), 1);
  // Detach / Upgrade / Remove do nothing on it, and leave other dummies to the POH.
  const messages = [];
  const player = { sendMessage: (text) => messages.push(text) };
  assert.equal(hooks.actions.actions.Detach({ player, npc }), true);
  assert.deepEqual(messages, ["The dummy is fixed in place."]);
  assert.equal(hooks.actions.actions.Detach({ player, npc: fakeNpc() }), false);
});

test("each Pest Control game gets its own island dummy (the island is the game's private area), gone with the game", () => {
  const match = { ended: false };
  const made = [];
  hooks["pest-control:match-started"]({ match, spawnNpc: (id, x, y, z) => { const npc = Object.assign(fakeNpc(), { spec: { id, x, y, z } }); made.push(npc); return npc; } });
  assert.equal(made.length, 1);
  const [npc] = made;
  assert.deepEqual([npc.spec.x, npc.spec.y, npc.spec.z], [2660, 2604, 0], "the beach south of the landing boat");
  assert.equal(core.CacheDefinitions.getNpc(npc.spec.id).name, "<col=00ffff>Combat dummy</col>");
  assert.equal(npc.locked, true);
  assert.ok(plugin._test.dummies.has(npc));
  match.ended = true;
  plugin._test.tend();
  assert.equal(plugin._test.dummies.has(npc), false);
});
