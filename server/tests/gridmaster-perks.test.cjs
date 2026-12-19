// Run after `yarn build`: node --test tests/gridmaster-perks.test.cjs
// Grid Master's perks apply the league relic effects of the same names.
const assert = require("node:assert/strict");
const path = require("node:path");
const { test, before } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { CacheDefinitions } = require("../dist/game/cache/CacheDefinitions");
const Data = require("../plugins/modes/gridmaster/Data.GridMaster");
const GridCommon = require("../plugins/modes/gridmaster/Common.GridMaster");
const Grid = require("../plugins/modes/gridmaster/Grid.GridMaster");
const Relics = require("../plugins/modes/leaguerelics/Common.LeagueRelics");

const handlers = new Map();
const api = {
  core: { CacheDefinitions },
  getPluginConfig: (key, fallback) => (key === "GridMaster:enabled" ? true : fallback),
  setWorldProfile: () => {},
  onCustomEvent: (name, handler) => handlers.set(name, handler),
  emitCustomEvent: (name, payload) => handlers.get(name)?.(payload),
};

let grid;
before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  GridCommon.init(api);
  Relics.init(api);
  api.onCustomEvent("gridmaster:relics", Grid.relicsQuery);
  api.onCustomEvent("gridmaster:relic-league", Grid.relicLeagueQuery);
  grid = Data.load(CacheDefinitions);
});

/** A Grid Master character that has claimed the rewards of these names. */
function claimed(...names) {
  const slots = {};
  for (const name of names) {
    const slot = grid.slots.findIndex((rewards, index) => !(index in slots) && rewards.some((reward) => reward.name === name));
    assert.notEqual(slot, -1, name);
    slots[slot] = grid.slots[slot].findIndex((reward) => reward.name === name) + 1;
  }
  return { isPlayer: () => true, getProfile: () => "gridmaster", getAttribute: (key) => (key === Grid.STATE_ATTRIBUTE ? { claimed: slots, progress: {} } : undefined) };
}

/**
 * Rune Saviour is the 2025 grid's row 7 reward; this world's custom grid gives Treasure Seeker
 * there. Its tests put it on the empty line slot 14 for their run.
 */
function withRuneSaviour(t) {
  const before = grid.slots[14];
  grid.slots[14] = [{
    id: null, name: "Rune Saviour", description: "", xpAllStats: 0, quests: [], objects: [], lamp: [], diaries: [],
    combatAchievements: [], relic: "rune-saviour", relics: [{ key: "rune-saviour", league: null }], masteries: [], confirm: null,
  }];
  t.after(() => { grid.slots[14] = before; });
}

/** Perks with no league relic effect to take (docs/gridmaster.md would list them as not built). */
const NOT_BUILT = [];
/** The perks Perks.GridMaster builds itself (the Thorns set is the custom grid's). */
const OWN = ["bottomless-brew", "exposure", "minimum-potential", "rune-saviour", "spiky-aura", "thorns-set", "poison-immunity", "dragonfire-immunity", "orb-free-awakened-bosses", "hunter-rumour-choice"];

test("every perk reward is a league relic's effect, but those listed as not built", () => {
  const effects = Object.values(Relics.data.effects).flatMap((effect) => [effect?.key, ...(effect?.aliases ?? [])]);
  const perks = [...new Set(grid.slots.flat().filter((reward) => reward.relic).map((reward) => Grid.relicKey(reward.name)))];
  assert.equal(perks.length, 31, "the 2025 grid's 30, less Rune Saviour, plus this world's Clue Compass and Treasure Seeker");
  assert.deepEqual(perks.filter((key) => !effects.includes(key) && !OWN.includes(key)).sort(), NOT_BUILT);
});

test("a claimed perk's effect is on, whichever league lists it; others are off", () => {
  const player = claimed("Golden God", "Farmer's Fortune");
  const effect = (name) => Relics.data.effects[name];
  assert.equal(Relics.effectActive(player, effect("goldenGod")), true);
  assert.equal(Relics.effectActive(player, effect("farmersFortune")), true, "Trailblazer Reloaded's");
  assert.equal(Relics.effectActive(player, effect("dodgyDeals")), false);
  assert.equal(Relics.hasRelic(player, "golden-god"), true);
  assert.equal(Relics.effectLeague(player), 5);
});

test("before claiming, and for a main character, no perk applies", () => {
  const fresh = claimed();
  assert.equal(Relics.effectActive(fresh, Relics.data.effects.goldenGod), false);
  const main = { isPlayer: () => true, getProfile: () => "main", getAttribute: () => undefined };
  assert.equal(Relics.gridPerks(main), null);
  assert.equal(Relics.effectLeague(main), null);
});

test("the perks that hand out items name them in their relic", () => {
  for (const [key, count] of [["power-miner", 1], ["lumberjack", 1], ["animal-wrangler", 1], ["bank-heist", 1], ["total-recall", 1], ["grimoire", 1], ["friendly-forager", 1], ["fairys-flight", 1], ["bankers-note", 1]]) {
    const relic = Relics.catalog(5).tiers.flatMap((tier) => tier.relics).find((entry) => entry.key === key);
    assert.equal(relic?.grants?.length, count, key);
  }
});

const Perks = require("../plugins/modes/gridmaster/Perks.GridMaster");
const { ItemDefinition } = require("../dist/game/definition/ItemDefinition");

function perkApi(reflectable = true) {
  GridCommon.init({ ...api, core: {
    CacheDefinitions, ItemDefinition,
    HitDamage: class { constructor(damage) { this.damage = damage; } markReflected() { return this; } setSource() { return this; } },
    HitMask: { RED: 1 },
    CombatFactory: { canReceiveRecoil: () => reflectable },
  } });
}

test("Bottomless Brew keeps a dose, but not of the Wiki's exceptions or without the perk", () => {
  perkApi();
  const ask = (player, name) => { const dose = { player, name, keep: false }; Perks.keepDose(dose); return dose.keep; };
  assert.equal(ask(claimed("Bottomless Brew"), "Saradomin brew"), true);
  assert.equal(ask(claimed("Bottomless Brew"), "Guthix rest"), false);
  // Beverages (registerDrink: ales, tea, rum) are not kept: the brew keeps only the potions (Wiki: Bottomless Brew).
  const drink = { player: claimed("Bottomless Brew"), name: "Asgarnian ale", sipped: false, beverage: true, keep: false };
  Perks.keepDose(drink);
  assert.equal(drink.keep, false, "a beverage keeps no dose");
  // A potion kept to one area is still a potion: it is not sipped for tracking, but the brew keeps its dose.
  const areaPotion = { player: claimed("Bottomless Brew"), name: "Super restore", sipped: false, beverage: false, keep: false };
  Perks.keepDose(areaPotion);
  assert.equal(areaPotion.keep, true, "a potion with an area keeps its dose");
  assert.equal(ask(claimed(), "Saradomin brew"), false);
  const dose = { player: claimed("Bottomless Brew"), name: "Super restore", keep: false };
  Perks.keepDose(dose);
  assert.equal(dose.keptLine, "Bottomless Brew prevents your potion from being consumed.", "as recorded");
});

test("Minimum Potential lifts a hit of 0-4 to 5 and leaves others; Exposure adds half to a special", () => {
  perkApi();
  const hit = (perk, damage, special = false, maximum = 40) => {
    const event = { attacker: { ...claimed(perk), isSpecialActivated: () => special }, damage, maximum };
    Perks.rolled(event);
    return event.damage;
  };
  assert.equal(hit("Minimum Potential", 0), 5);
  assert.equal(hit("Minimum Potential", 4), 5);
  assert.equal(hit("Minimum Potential", 12), 12);
  assert.equal(hit("Minimum Potential", 0, false, 0), 0, "nothing to roll");
  const random = Math.random;
  try {
    Math.random = () => 0.1;
    assert.equal(hit("Exposure", 21, true), 31);
    assert.equal(hit("Exposure", 21, false), 21);
    Math.random = () => 0.9;
    assert.equal(hit("Exposure", 21, true), 21);
  } finally {
    Math.random = random;
  }
});

test("Rune Saviour: runes are not needed, magic charges are kept, other items and charges are not", (t) => {
  withRuneSaviour(t);
  perkApi();
  const player = claimed("Rune Saviour");
  const bypass = (name) => { const event = { player, runeId: CacheDefinitions.getObjId(name), bypass: null }; Perks.noRunes(event); return event.bypass; };
  assert.equal(bypass("firerune"), true);
  assert.equal(bypass("bronze_arrow"), null);
  const charge = (magic) => { const request = { player, magic, skip: false }; Perks.keepCharge(request); return request.skip; };
  assert.equal(charge(true), true);
  assert.equal(charge(undefined), false);
});

test("Spiky Aura reflects a quarter of the damage taken, rounded up, unless the attacker is immune", () => {
  const taken = (damage, reflectable = true) => {
    perkApi(reflectable);
    const reflected = [];
    const attacker = { getCombat: () => ({ getHitQueue: () => ({ addPendingDamage: ([hit]) => reflected.push(hit.damage) }) }) };
    Perks.reflect({ attacker, target: claimed("Spiky Aura"), hit: { getTotalDamage: () => damage } });
    return reflected;
  };
  assert.deepEqual(taken(21), [6]);
  assert.deepEqual(taken(0), []);
  assert.deepEqual(taken(21, false), []);
});

test("a boss's scripted blow (combat:scripted-hit, Sol Heredit's attacks) is reflected by Spiky Aura as a combat hit is", () => {
  perkApi();
  const listeners = new Map();
  Perks({ registerCommand() {}, onSpellRuneBypass() {}, onCombatHitResolved() {}, core: { PlayerRights: { NONE: 0 } }, onCustomEvent: (name, handler) => listeners.set(name, handler) });
  const reflected = [];
  const attacker = { isNpc: () => true, getCombat: () => ({ getHitQueue: () => ({ addPendingDamage: ([hit]) => reflected.push(hit.damage) }) }) };
  listeners.get("combat:scripted-hit")({ attacker, target: claimed("Spiky Aura"), damage: 21 });
  assert.deepEqual(reflected, [6]);
});

test("the Thorns set: one piece hits an attacking NPC for 3 per hitsplat, 0s too; a shield, Fire cape or Infernal cape is one more piece; two add 1% of total defence; three a half hit", () => {
  const xp = [];
  // Pieces from any tiles, in any order: each claimed reward with the set's key is one.
  let pieces = 1;
  const claimedRewards = Grid.claimedRewards;
  Grid.claimedRewards = () => [{ relics: [{ key: "equilibrium" }] }, ...Array.from({ length: pieces }, () => ({ relics: [{ key: "thorns-set" }] }))];
  const fight = (cape, { shield = null, weapon = null, splats = 1, reflectable = true, refused = false, hitpoints = 50, npc = true, defence = [0, 0, 0, 0, 0] } = {}) => {
    GridCommon.init({ ...api, emitCustomEvent: (name, payload) => (name === "slayer:task-only" ? (payload.refused = refused) : api.emitCustomEvent(name, payload)), core: {
      CacheDefinitions, ItemDefinition,
      Equipment: { CAPE_SLOT: 1, SHIELD_SLOT: 5, WEAPON_SLOT: 3 },
      Skill: { ATTACK: { getIndex: () => 0 }, HITPOINTS: "HITPOINTS", values: () => ["ATTACK", "DEFENCE", "STRENGTH"] },
      CombatType: { MELEE: "MELEE" },
      HitDamage: class {
        constructor(damage) { this.damage = damage; }
        markReflected() { this.reflected = true; return this; }
        setRolledMaximum() { return this; }
        markCreditsSource() { this.credits = true; return this; }
        setSource() { return this; }
      },
      HitMask: { RED: 1 },
      CombatFactory: { canReceiveRecoil: () => reflectable },
    } });
    const hits = [];
    const target = {
      ...claimed("Thorns set"),
      getEquipment: () => ({ get: (slot) => {
        const id = { 1: cape, 5: shield, 3: weapon }[slot];
        return id ? { getId: () => id } : null;
      } }),
      getCombat: () => ({ getAutocastSpell: () => null }),
      getFightType: () => ({ getStyle: () => ({ skill: () => [2] }) }),
      getSkillManager: () => ({ addExperience: (skill, amount) => xp.push([skill, amount]) }),
      getBonusManager: () => ({ getDefenceBonus: () => defence }),
    };
    const attacker = {
      isNpc: () => npc,
      getHitpoints: () => hitpoints,
      getCombat: () => ({ getHitQueue: () => ({ addPendingDamage: ([hit]) => hits.push(hit), getQueuedDamage: () => 0 }) }),
    };
    Perks.thorns({ attacker, target, hit: { getHits: () => Array.from({ length: splats }, () => ({ getDamage: () => 0 })) } });
    return hits;
  };
  try {
    const tiles = grid.slots.flat().filter((reward) => (reward.relics ?? []).some((relic) => relic.key === "thorns-set"));
    assert.equal(tiles.length, 2, "the Inferno and TzTok-Jad tiles each give a piece");
    // 21295 Infernal cape, 21285 Infernal max cape, 6570 Fire cape.
    const one = fight(null, { defence: [150, 160, 170, 120, 180] });
    assert.deepEqual(one.map((hit) => hit.damage), [3], "one piece, nothing worn: 3, a 0 hit too, no scaling or second hit");
    assert.equal(one[0].reflected && one[0].credits, true);
    assert.deepEqual(xp, [["STRENGTH", 12], ["HITPOINTS", 4]]);
    assert.equal(fight(null, { splats: 3 }).length, 3, "once per hitsplat");
    // With one piece, the gear makes two: the defence scaling. 780 total defence: 3 + 7 = 10.
    const def = [150, 160, 170, 120, 180];
    const two = (cape, extra = {}) => fight(cape, { defence: def, ...extra }).map((hit) => hit.damage);
    assert.deepEqual(two(21295), [10], "an Infernal cape is a piece");
    assert.deepEqual(two(21285), [10]);
    assert.deepEqual(two(6570), [10], "a Fire cape counts");
    // 1201 Rune kiteshield, 12954 Dragon defender (no shield), 21015 Dinh's bulwark (wielded), 4151 Abyssal whip.
    assert.deepEqual(two(null, { shield: 1201 }), [10], "a shield counts");
    assert.deepEqual(two(6570, { shield: 1201 }), [10], "a cape and a shield together are still one piece");
    assert.deepEqual(two(null, { shield: 12954 }), [3], "a defender is no shield");
    assert.deepEqual(two(null, { weapon: 21015 }), [10], "a bulwark is a two-handed shield");
    assert.deepEqual(two(null, { weapon: 4151 }), [3]);
    assert.equal(fight(21295, { reflectable: false }).length, 0);
    assert.equal(fight(21295, { refused: true }).length, 0);
    assert.equal(fight(21295, { npc: false }).length, 0, "not against players");

    // Total defence 150 + 160 + 170 + 120 + 180 = 780: 3 + 7 = 10 with the scaling.
    pieces = 2;
    assert.deepEqual(fight(null, { defence: def }).map((hit) => hit.damage), [10]);
    assert.deepEqual(fight(null, { defence: [-30, -30, -30, -30, -30] }).map((hit) => hit.damage), [3], "negative bonuses never lower it");
    assert.deepEqual(fight(21295, { defence: def }).map((hit) => hit.damage), [10, 5], "two pieces and a cape: the whole set");
    pieces = 3;
    assert.deepEqual(fight(null, { defence: def }).map((hit) => hit.damage), [10, 5], "three pieces: the whole set");
    assert.equal(fight(null, { splats: 3 }).length, 6, "both hits once per hitsplat");
    assert.equal(fight(null, { splats: 3, hitpoints: 4 }).length, 2, "no more than it has left to take: 3, then 1");
    // Four pieces: 2% of 780 = 15, so 3 + 15 = 18, and the half hit 9.
    pieces = 4;
    assert.deepEqual(fight(null, { defence: def }).map((hit) => hit.damage), [18, 9], "four pieces: 2% scaling, with the half hit");
    pieces = 3;
    assert.deepEqual(fight(21295, { defence: def }).map((hit) => hit.damage), [18, 9], "three pieces and a cape make four");
    pieces = 0;
    assert.equal(fight(null).length, 0, "no piece, no Thorns");
    assert.deepEqual(fight(21295).map((hit) => hit.damage), [3], "a cape alone is one piece");
  } finally {
    Grid.claimedRewards = claimedRewards;
  }
});

test("the Thorns set: a worn recoil ring and worn echo boots each count one more piece", () => {
  const claimedRewards = Grid.claimedRewards;
  Grid.claimedRewards = () => [];
  GridCommon.init({ ...api, core: { CacheDefinitions, ItemDefinition, Equipment: { RING_SLOT: 12, FEET_SLOT: 10 } } });
  const wearing = (ring, feet) => ({ ...claimed(), getEquipment: () => ({ get: (slot) => {
    const id = { 12: ring, 10: feet }[slot];
    return id ? { getId: () => id } : null;
  } }) });
  try {
    // 2550 Ring of recoil, 20657 Ring of suffering (ri), 28945 Echo boots, 30378 Emperor ring, 11840 Dragon boots.
    assert.equal(Perks.thornsPieces(wearing(null, null)), 0);
    assert.equal(Perks.thornsPieces(wearing(2550, null)), 1);
    assert.equal(Perks.thornsPieces(wearing(20657, 28945)), 2);
    assert.equal(Perks.thornsPieces(wearing(30378, 11840)), 0, "an Emperor ring without the icon, other boots: none");
  } finally {
    Grid.claimedRewards = claimedRewards;
  }
});

test("Poison Immunity (the custom grid's Zulrah tile) refuses poison, venom, disease and the poison floor hazards", () => {
  perkApi();
  const PoisonFloor = require("../plugins/combat/PoisonFloor");
  const ask = (player, kind) => { const status = { target: player, kind, allow: true }; Perks.poisonImmunity(status); return status.allow; };
  const immune = claimed("Poison Immunity");
  for (const kind of ["poison", "venom", "disease", PoisonFloor.KIND]) {
    assert.equal(ask(immune, kind), false, kind);
    assert.equal(ask(claimed(), kind), true, `${kind}: not without the reward`);
  }
  assert.equal(ask(immune, "dragonfire"), true, "not dragonfire");
  assert.equal(ask(immune, "gas-cloud"), true, "not every floor hazard");
  // The hazards ask through the plugin manager.
  const core = { PluginManager: { emitCustomEvent: (name, status) => name === "combat:status-apply" && Perks.poisonImmunity(status) } };
  assert.equal(PoisonFloor.immune(core, immune), true);
  assert.equal(PoisonFloor.immune(core, claimed()), false);
});

test("Dragonfire Immunity (the custom grid's King Black Dragon tile) refuses dragonfire: a super antifire's protection", () => {
  perkApi();
  const ask = (player, kind) => { const status = { target: player, kind, allow: true }; Perks.dragonfireImmunity(status); return status.allow; };
  const immune = claimed("Dragonfire Immunity");
  assert.equal(ask(immune, "dragonfire"), false);
  assert.equal(ask(claimed(), "dragonfire"), true, "not without the reward");
  assert.equal(ask(immune, "poison"), true, "not poison");
  // Dragonfire's protection asks the same event: full protection, with no potion.
  const Dragonfire = require("../plugins/combat/DragonfireProtection");
  Dragonfire.initDragonfireProtectionCoreAccess({ core: {}, emitCustomEvent: (name, status) => name === "combat:status-apply" && Perks.dragonfireImmunity(status) });
  assert.equal(Dragonfire.getDragonfireProtectionTier(immune), Dragonfire.DragonfireProtectionTier.SUPER_ANTIFIRE);
  assert.equal(Dragonfire.getDragonfireProtectionTier(claimed()), Dragonfire.DragonfireProtectionTier.NONE);
  // Outright immunity, which the King Black Dragon's and Vorkath's breaths check beyond a super antifire's.
  assert.equal(Dragonfire.isDragonfireImmune(immune), true);
  assert.equal(Dragonfire.isDragonfireImmune(claimed()), false);
});

test("Orb Free Awakened Bosses (the custom grid's Equip an Amulet of Fury) answers dt2:orb-free", () => {
  perkApi();
  const ask = (player) => { const request = { player, free: false }; Perks.orbFree(request); return request.free; };
  assert.equal(ask(claimed("Orb Free Awakened Bosses")), true);
  assert.equal(ask(claimed()), false);
});

test("a claimed Corrupted Shark starts a Gauntlet run with the shark (carried in or not), once", () => {
  perkApi();
  const held = [];
  const inventory = { contains: (id) => held.includes(id), adds: (id) => held.push(id), refreshItems() {} };
  const player = Object.assign(claimed("Corrupted Shark"), { getInventory: () => inventory });
  Perks.gauntletKit({ player, carried: [] });
  assert.deepEqual(held, [CacheDefinitions.getObjId("corrupted_shark") ?? 31174]);
  Perks.gauntletKit({ player, carried: [] });
  assert.equal(held.length, 1, "never two");
  const none = [];
  Perks.gauntletKit({ player: Object.assign(claimed(), { getInventory: () => ({ contains: () => false, adds: (id) => none.push(id), refreshItems() {} }) }), carried: [] });
  assert.deepEqual(none, [], "not without the reward");
});

test("Hunter Rumour Choice (the custom grid's Catch a Moth barehanded) answers hunter:rumour-choice", () => {
  perkApi();
  const ask = (player) => { const request = { player, choose: false }; Perks.rumourChoice(request); return request.choose; };
  assert.equal(ask(claimed("Hunter Rumour Choice")), true);
  assert.equal(ask(claimed()), false);
});

test("Equilibrium (the custom grid's Lizard Shaman tile) is on, with Raging Echoes' least-experienced fifth", () => {
  const player = claimed("Equilibrium");
  const effect = Relics.data.effects.equilibrium;
  assert.equal(Relics.effectActive(player, effect), true);
  assert.equal(effect.leastExperiencedLeagues.includes(Relics.effectLeague(player)), true);
  assert.equal(Relics.effectActive(claimed(), effect), false);
});

test("Flow State (the custom grid's 1,250 total level tile) paces skilling at 2 ticks", () => {
  const effect = Relics.data.effects.flowState;
  assert.equal(Relics.effectActive(claimed("Flow State"), effect), true);
  assert.equal(Relics.effectActive(claimed(), effect), false);
});

test("Grimoire gives every prayer, Deadeye, Mystic Vigour and Zeal among them (Wiki: Grimoire (Grid Master))", () => {
  const Grimoire = require("../plugins/modes/leaguerelics/Grimoire.LeagueRelics");
  const own = new Map();
  Grimoire({ ...api, core: { SpellbookLocks: { ARCEUUS_UNLOCK_QUERY_EVENT: "test:arceuus" } }, onPlayerLogin() {}, onPlayerLevelUp() {}, onCustomEvent: (name, handler) => own.set(name, handler) });
  const ask = (name, payload) => { own.get(name)(payload); return payload; };
  const holder = claimed("Grimoire");
  assert.equal(ask("prayer:unlocks-bypass", { player: holder, bypass: false }).bypass, true, "every prayer, the Titans' scrolls' too");
  assert.equal(ask("prayer:zeal-replaces-piety", { player: holder, replaces: false }).replaces, true, "Zeal");
  const without = claimed("Golden God");
  assert.equal(ask("prayer:unlocks-bypass", { player: without, bypass: false }).bypass, false);
  assert.equal(ask("prayer:zeal-replaces-piety", { player: without, replaces: false }).replaces, false);
});

test("Grimoire's Zeal waits for its 84 Prayer: below it Piety keeps its slot, and the level-up swaps it", () => {
  const Grimoire = require("../plugins/modes/leaguerelics/Grimoire.LeagueRelics");
  const own = new Map();
  Grimoire({ ...api, core: { SpellbookLocks: { ARCEUUS_UNLOCK_QUERY_EVENT: "test:arceuus" } }, onPlayerLogin() {}, onPlayerLevelUp() {}, onCustomEvent: (name, handler) => own.set(name, handler) });
  const PRAYER = "PRAYER";
  const varbits = [];
  const core = api.core;
  api.core = { ...core, Skill: { PRAYER }, PrayerHandler: { zealReplacesPiety: (who) => { const request = { player: who, replaces: false }; own.get("prayer:zeal-replaces-piety")(request); return request.replaces; } } };
  try {
    let level = 83;
    const holder = Object.assign(claimed("Grimoire"), {
      getSkillManager: () => ({ getMaxLevel: (skill) => (skill === PRAYER ? level : 99) }),
      getPacketSender: () => ({ sendVarbit: (id, value) => varbits.push([id, value]) }),
    });
    const ask = () => { const request = { player: holder, replaces: false }; own.get("prayer:zeal-replaces-piety")(request); return request.replaces; };
    assert.equal(ask(), false, "83 Prayer: still Piety");
    level = 84;
    assert.equal(ask(), true, "84 Prayer: Zeal");
    Grimoire._test.zealAtLevel({ player: holder, skill: PRAYER, oldLevel: 83, newLevel: 84 });
    assert.deepEqual(varbits, [[16578, 1]], "the book shows Zeal on the level-up");
    Grimoire._test.zealAtLevel({ player: holder, skill: PRAYER, oldLevel: 84, newLevel: 85 });
    assert.equal(varbits.length, 1, "only on reaching it");
  } finally {
    api.core = core;
  }
});

test("this world's Araxxor tile gives the Clue Compass and its row 7 Reloaded's Treasure Seeker, not the 2020 one", () => {
  const player = claimed("Clue Compass", "Treasure Seeker");
  const effect = (name) => Relics.data.effects[name];
  assert.equal(Relics.effectActive(player, effect("clueCompass")), true);
  assert.equal(Relics.effectActive(player, effect("treasureSeeker")), true, "Trailblazer Reloaded's");
  assert.equal(Relics.effectActive(player, effect("treasureSeeker2020")), false, "one version only");
  const compass = grid.slots.flat().find((reward) => reward.name === "Clue Compass");
  assert.deepEqual(compass.objects, [30363, 1], "the compass itself");
});

test("ours: with the Thorns set a recoil effect deals the set's Thorns hit in place of its own amount", () => {
  const claimedRewards = Grid.claimedRewards;
  let pieces = 0;
  Grid.claimedRewards = () => Array.from({ length: pieces }, () => ({ relics: [{ key: "thorns-set" }] }));
  GridCommon.init({ ...api, core: { CacheDefinitions, ItemDefinition, Equipment: { CAPE_SLOT: 1, SHIELD_SLOT: 5, WEAPON_SLOT: 3, RING_SLOT: 12, FEET_SLOT: 10 } } });
  const player = { ...claimed(), isPlayer: () => true, getEquipment: () => ({ get: () => null }),
    getBonusManager: () => ({ getDefenceBonus: () => [150, 160, 170, 120, 180] }) };
  const ask = (damage) => { const request = { player, attacker: {}, damage }; Perks.recoilAsThorns(request); return request.damage; };
  try {
    assert.equal(ask(6), 6, "no piece: the item's own recoil");
    pieces = 1;
    assert.equal(ask(6), 3, "one piece: the base Thorns hit");
    assert.equal(ask(1), 3, "echo boots' 1 too");
    pieces = 2;
    assert.equal(ask(6), 10, "two pieces: 3 + 1% of 780");
  } finally {
    Grid.claimedRewards = claimedRewards;
  }
});
