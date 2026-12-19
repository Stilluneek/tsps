/**
 * Ours, at the owner's request: combat dummies to hit while AFK, on the Void Knights' Outpost and
 * the Pest Control island's beach (data/training-dummy.json), behind the world setting TrainingDummy:enabled (off by default).
 * It is the cache's POH combat dummy NPC with the Gemstone Crab's defences (Defence and Magic 1,
 * every defence bonus 0) and combat XP at the normal rate. Its hitpoints are locked, so hits
 * show and give XP but it never falls, and it never retaliates.
 */
const fs = require("fs");
const path = require("path");

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "training-dummy.json"), "utf8"));
const ENABLED_CONFIG = "TrainingDummy:enabled";
const NO_RETALIATE = "combat:no-retaliate";
const DEFENCE_BONUSES = 5;

let api = null;
/** The spawned dummies. */
const dummies = new Set();
/** A Pest Control game's dummy -> its game: dropped once the game has ended. */
const games = new WeakMap();

/** Its levels and bonuses as the crab's; Magic defence is the NPC's Magic level, so that drops too. */
function dress(npc) {
  const { Skill } = api.core;
  npc.setFlag?.(NO_RETALIATE, true);
  npc.setHitpointsLocked(true);
  npc.setCombatXpMultiplier(DATA.combatXpMultiplier);
  npc.setDefenceBonusOverrides?.(new Array(DEFENCE_BONUSES).fill(0));
  for (const [skill, level] of Object.entries(DATA.levels)) npc.setCurrentLevels(Skill[skill], level);
}

/** A drained level restores over time; the dummy's are kept at the crab's. */
function tend() {
  const { Skill } = api.core;
  for (const npc of [...dummies]) {
    // A game's dummy leaves with its game.
    if (games.get(npc)?.ended) {
      dummies.delete(npc);
      continue;
    }
    if (!npc.isRegistered?.()) continue;
    for (const [skill, level] of Object.entries(DATA.levels)) {
      if (npc.getCurrentLevel(Skill[skill]) !== level) npc.setCurrentLevels(Skill[skill], level);
    }
  }
}

function spawn() {
  if (api.getPluginConfig(ENABLED_CONFIG, false) !== true) return;
  const id = api.core.CacheDefinitions.getNpcId(DATA.npc);
  for (const [x, y, z] of DATA.spawns) {
    const npc = api.spawnNpc({ id, x, y, z, wanderRadius: 0 });
    if (!npc) continue;
    dress(npc);
    dummies.add(npc);
  }
  ensureTending();
}

/** "pest-control:match-started": the island's dummy, in each game's own island. */
function matchStarted({ match, spawnNpc }) {
  if (api.getPluginConfig(ENABLED_CONFIG, false) !== true || typeof spawnNpc !== "function") return;
  const id = api.core.CacheDefinitions.getNpcId(DATA.npc);
  for (const [x, y, z] of DATA.pestControlSpawns) {
    const npc = spawnNpc(id, x, y, z);
    if (!npc) continue;
    dress(npc);
    dummies.add(npc);
    games.set(npc, match);
  }
  ensureTending();
}

let tending = false;
function ensureTending() {
  if (tending || !dummies.size) return;
  tending = true;
  const { Task, TaskManager } = api.core;
  TaskManager.submit(new (class extends Task {
    constructor() { super(1, false); }
    execute() { tend(); }
  })());
}

/** Its Detach, Upgrade and Remove (the POH dummy's own options) do nothing here. */
function locked(event) {
  if (!dummies.has(event.npc)) return false;
  event.player.sendMessage(DATA.locked);
  return true;
}

module.exports = {
  name: "TrainingDummy",
  description: "Ours: combat dummies on the Void Knights' Outpost and the Pest Control island with the Gemstone Crab's defences and normal combat XP, which never falls or fights back.",
  config: {
    [ENABLED_CONFIG]: {
      type: "boolean", label: "Outpost training dummy", default: false,
      help: "Not in OSRS. On: combat dummies on the Void Knights' Outpost (by the novice pier) and the Pest Control island's beach, with the Gemstone Crab's defences and normal combat XP, that never falls or fights back.",
    },
  },
  register(pluginApi) {
    api = pluginApi;
    api.onServerStartup(spawn);
    api.onCustomEvent("pest-control:match-started", matchStarted);
    api.onNpcsInteraction(["<col=00ffff>Combat dummy</col>", "Combat dummy"], { Detach: locked, Upgrade: locked, Remove: locked });
  },
};

module.exports._test = { dress, tend, spawn, matchStarted, dummies, DATA };
