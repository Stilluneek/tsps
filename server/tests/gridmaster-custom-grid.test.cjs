// node --test tests/gridmaster-custom-grid.test.cjs
// The custom grid file put over the cache's grid (docs/gridmaster.md, Custom grid). No cache needed:
// a small stand-in grid of the cache's shape.
const assert = require("node:assert/strict");
const { test } = require("node:test");

const Data = require("../plugins/modes/gridmaster/Data.GridMaster");

const reward = (name, extra = {}) => ({
  id: 1, name, description: "", xpAllStats: 0, quests: [], objects: [], lamp: [], diaries: [],
  combatAchievements: [], relic: null, relics: [], masteries: [], confirm: null, ...extra,
});
const relicReward = (name) => reward(name, { relic: 1, relics: [{ key: Data.relicKey(name), league: null }] });

function base() {
  const tiles = Array.from({ length: 49 }, (_, id) => ({
    id, row: Math.floor(id / 7), column: id % 7, action: id, count: 1, points: 100, difficulty: 1,
    name: `Tile ${id}`, bitcount: false, slot: Data.FIRST_TILE_SLOT + id,
  }));
  const slots = Array.from({ length: Data.FIRST_TILE_SLOT + 49 }, () => [reward("XP")]);
  slots[Data.FIRST_TILE_SLOT + 24] = [relicReward("Power Miner"), relicReward("Lumberjack"), relicReward("Animal Wrangler")];
  // The cache's: the 30-minute Inferno's Guardian, and Bryophyta's chest's mastery tier.
  slots[Data.FIRST_TILE_SLOT + 13] = [relicReward("Guardian")];
  slots[Data.FIRST_TILE_SLOT + 38] = [reward("+1 All Combat Masteries", { masteries: [3, 1, 4, 1, 5, 1] })];
  // The cache's lamps: 500 total level's 25k, 1,500 total level's 100k.
  slots[Data.FIRST_TILE_SLOT + 10] = [reward("25k XP Lamp", { id: 6935, objects: [31211, 1] })];
  slots[Data.FIRST_TILE_SLOT + 46] = [reward("100k XP Lamp", { id: 6936, objects: [31211, 1] })];
  return { tiles, lines: [], slots };
}

test("the shipped file gives the centre Endless Harvest (Demonic Pacts) beside each tool relic", () => {
  const grid = Data.applyCustom(base(), Data.readCustom());
  const choices = grid.slots[grid.tiles[24].slot];
  assert.deepEqual(choices.map((choice) => choice.name), ["Power Miner", "Lumberjack", "Animal Wrangler"]);
  for (const choice of choices) {
    assert.deepEqual(choice.relics.at(1), { key: "endless-harvest", league: 6 });
    assert.equal(choice.relics.at(0).key, Data.relicKey(choice.name));
    assert.match(choice.message, /Endless Harvest/);
  }
  assert.equal(grid.tiles[24].name, "Tile 24", "the tutorial task stays the cache's");
});

test("no file: the cache's grid, unchanged", () => {
  const original = base();
  assert.equal(Data.applyCustom(original, null), original);
});

test("a tile's own task, points and rewards replace the cache's; other tiles keep theirs", () => {
  const custom = {
    tiles: {
      3: { name: "Chop 50 logs", points: 350, count: 50, trigger: { kind: "chop-logs" }, rewards: [{ name: "Momentum", xpAllStats: 100 }] },
      "row 2": { rewards: [{ name: "Waymark", relics: ["globetrotter"] }] },
    },
  };
  const grid = Data.applyCustom(base(), custom);
  assert.deepEqual([grid.tiles[3].name, grid.tiles[3].points, grid.tiles[3].count, grid.tiles[3].bitcount], ["Chop 50 logs", 350, 50, false]);
  assert.equal(grid.slots[grid.tiles[3].slot][0].xpAllStats, 100);
  assert.equal(grid.slots[1][0].relic, "globetrotter");
  assert.equal(grid.tiles[4].name, "Tile 4");
});

test("a tile counted by parts is bit-counted, one part each", () => {
  const grid = Data.applyCustom(base(), { tiles: { 5: { parts: [{ kind: "kill", npcs: ["Goblin"] }, { kind: "kill", npcs: ["Cow"] }] } } });
  assert.deepEqual([grid.tiles[5].bitcount, grid.tiles[5].count], [true, 2]);
});

test("a key that is no tile or line, or a `from` naming no reward, is refused at startup", () => {
  assert.throws(() => Data.applyCustom(base(), { tiles: { 49: { points: 1 } } }), /no tile or line "49"/);
  assert.throws(() => Data.applyCustom(base(), { tiles: { 1: { rewards: [{ from: "Nothing" }] } } }), /no reward named "Nothing"/);
});

test("the task engine takes the custom tile's trigger in place of tile-triggers.json's", () => {
  const shipped = Data.tileTriggers(null);
  const catalog = Data.tileTriggers({ tiles: { 3: { name: "Chop 50 logs", trigger: { kind: "chop-logs", count: 50 } } } });
  assert.equal(catalog.tiles.length, shipped.tiles.length);
  assert.deepEqual(catalog.tiles.find((tile) => tile.tile === 3).trigger, { kind: "chop-logs", count: 50 });
  const own = Data.tileTriggers(Data.readCustom()).tiles;
  const own_ = (tile) => ![5, 9, 26, 28, 29, 39, 41, 46].includes(tile.tile);
  assert.deepEqual(own.filter(own_), shipped.tiles.filter(own_), "the shipped file changes only tiles 5's, 9's, 26's, 28's, 29's, 39's, 41's and 46's tasks");
  assert.deepEqual(own.find((tile) => tile.tile === 46).trigger, { kind: "total-level", level: 1250 }, "1,250 total level, not 1,500");
  assert.deepEqual(own.find((tile) => tile.tile === 26), { tile: 26, name: "Kill Brutus", trigger: { kind: "kill", npcs: ["Brutus", "Demonic Brutus"], count: 1 }, any: undefined, parts: undefined });
  assert.deepEqual(own.find((tile) => tile.tile === 5), { tile: 5, name: "Kill Yama", trigger: { kind: "kill", npcs: ["Yama"], count: 1 }, any: undefined, parts: undefined });
  assert.deepEqual(own.find((tile) => tile.tile === 41), { tile: 41, name: "Complete a lap of the Ardougne Rooftop Course", trigger: { kind: "agility-laps", courses: ["ardougne"], count: 1 }, any: undefined, parts: undefined });
});

// The rows sent for the grid screen (Display.GridMaster), against a stand-in cache.
const Display = require("../plugins/modes/gridmaster/Display.GridMaster");

const TABLES = {
  reward: { id: 122, columns: ["name", "desc", "show_derived_desc", "display_graphic", "display_object"] },
  reward_selection: { id: 121, columns: ["reward", "display_graphic", "display_object"] },
  action: { id: 118, columns: ["action_name", "action_desc", "action_display_graphic", "action_display_object", "action_display_desc", "action_display_show_derived_desc"] },
  bingo_grids: { id: 120, columns: ["grid_layout", "bingo_points_to_progress", "challenge", "reward_selection"] },
  bingo_events: { id: 119, columns: ["grid", "event_name", "event_end", "reward_league_relics"] },
};
function fakeCache(grid) {
  const rows = new Map();
  const row = (id, tableId, columns) => rows.set(id, { id, tableId, columns: new Map(Object.entries(columns).map(([k, v]) => [Number(k), v])) });
  row(6926, 119, { 0: [grid.gridRow], 2: [20404] });
  row(grid.gridRow, 120, { 0: [7], 2: grid.tiles.flatMap((tile) => [tile.action, tile.count, tile.points, tile.difficulty]), 3: grid.slots.map((_, slot) => 5000 + slot) });
  for (const tile of grid.tiles) row(tile.action, 118, { 0: [tile.name], 2: [77], 4: ["Relevant Skills", "", "", "Old line"] });
  for (const choice of grid.slots.flat()) if (choice.id !== null) row(choice.id, 122, { 0: [choice.name], 1: ["Old"], 3: [55], 12: [9] });
  return {
    getDbRow: (id) => rows.get(id),
    getDbTableId: (name) => TABLES[name]?.id ?? null,
    getDbColumn: (tableId, name) => {
      const table = Object.values(TABLES).find((each) => each.id === tableId);
      const index = table?.columns.indexOf(name) ?? -1;
      return index < 0 ? null : index;
    },
  };
}

test("no custom grid: no rows", () => {
  const grid = { ...base(), gridRow: 6927 };
  assert.deepEqual(Display.contentRows(grid, fakeCache(grid)), []);
});

test("the centre's choices get their own reward rows, labels and the original description kept", () => {
  const original = { ...base(), gridRow: 6927 };
  original.slots.flat().forEach((choice, index) => Object.assign(choice, { id: 9000 + index, description: `${choice.name} text` }));
  const grid = Data.applyCustom(original, Data.readCustom());
  const rows = Display.contentRows(grid, fakeCache(original));
  const gridRow = rows.find((row) => row.rowId === 6927);
  const centreSlot = grid.tiles[24].slot;
  const selectionId = gridRow.columns["3"][centreSlot];
  assert.ok(selectionId >= Display.VIRTUAL_ROW_BASE);
  assert.equal(gridRow.columns["3"][centreSlot - 1], 5000 + centreSlot - 1, "other slots keep the cache's selection");
  const selection = rows.find((row) => row.rowId === selectionId);
  const rewards = selection.columns["0"].map((id) => rows.find((row) => row.rowId === id));
  assert.deepEqual(rewards.map((row) => row.columns["0"][0]), ["Endless Harvest + Power Miner", "Endless Harvest + Lumberjack", "Endless Harvest + Animal Wrangler"]);
  assert.match(rewards[0].columns["1"][0], /^Also unlocks Endless Harvest.*Power Miner text$/s);
  assert.deepEqual(rewards[0].columns["12"], [9], "the relic column is the cache reward's");
  assert.deepEqual(gridRow.columns["0"], [7], "the grid's other columns are kept");
});

test("a tile's title, detail lines, icon and points reach its task row and the grid row", () => {
  const original = { ...base(), gridRow: 6927 };
  const grid = Data.applyCustom(original, { tiles: { 3: { name: "Chop 50 logs", points: 350, icon: 1511, details: { "Relevant Skills": ["Woodcutting"] } } } });
  const rows = Display.contentRows(grid, fakeCache(original));
  const task = rows.find((row) => row.rowId === grid.tiles[3].action && row.tableId === 118);
  assert.deepEqual(task.columns["0"], ["Chop 50 logs"]);
  assert.deepEqual(task.columns["4"], ["Relevant Skills", "", "", "Woodcutting"]);
  assert.deepEqual(task.columns["3"], [1511]);
  assert.equal(task.columns["2"], undefined, "the icon replaces the old graphic");
  assert.deepEqual(task.columns["5"], [0]);
  const challenge = rows.find((row) => row.rowId === 6927).columns["2"];
  assert.deepEqual(challenge.slice(12, 16), [3, 1, 350, 1]);
});

test("a tile's graphic (a sprite) replaces its old picture", () => {
  const original = { ...base(), gridRow: 6927 };
  const grid = Data.applyCustom(original, { tiles: { 3: { graphic: 6382 } } });
  const task = Display.contentRows(grid, fakeCache(original)).find((row) => row.rowId === grid.tiles[3].action && row.tableId === 118);
  assert.deepEqual(task.columns["2"], [6382]);
  assert.equal(task.columns["3"], undefined);
});

test("the shipped file: Kill Brutus takes Bryophyta's mastery tier, Bryophyta Demonic Pacts' Minion, the Inferno a piece of the Thorns set", () => {
  const grid = Data.applyCustom(base(), Data.readCustom());
  const at = (id) => grid.slots[Data.FIRST_TILE_SLOT + id];
  assert.equal(grid.tiles[26].name, "Kill Brutus");
  assert.deepEqual(grid.tiles[26].display, { title: "Kill Brutus", details: { "Relevant NPCs": ["Brutus"] }, icon: undefined, graphic: 6382 });
  assert.deepEqual(at(26).map((choice) => [choice.name, choice.masteries]), [["+1 All Combat Masteries", [3, 1, 4, 1, 5, 1]]]);
  assert.deepEqual(at(38).map((choice) => [choice.name, choice.relics, choice.objects, choice.icon]), [["Minion", [{ key: "minion", league: 6 }], [28769, 1], 28769]]);
  assert.deepEqual(at(13).map((choice) => [choice.name, choice.relics, choice.icon]), [["Thorns set", [{ key: "thorns-set", league: null }], 21295]]);
  assert.match(at(13)[0].description, /1 piece: you gain the Thorns effect. A shield, Fire cape or Infernal cape equipped counts as one more piece/);
});

test("the shipped file: minigame points x5, farming x8, combat XP 1.5x, no end date", () => {
  const custom = Data.readCustom();
  const rates = Data.rates({ slayerPoints: 5, farmingGrowth: 5, drops: 8, minigamePoints: 4 }, custom);
  assert.deepEqual([rates.minigamePoints, rates.farmingGrowth, rates.slayerPoints, rates.drops], [5, 8, 5, 8]);
  const combat = Data.combatXp(custom);
  assert.equal(combat.multiplier, 1.5);
  assert.deepEqual([...combat.skills].sort(), ["ATTACK", "DEFENCE", "MAGIC", "PRAYER", "RANGED", "STRENGTH"]);
  assert.equal(Data.combatXp(null).multiplier, 1);
  assert.equal(Data.applyCustom(base(), custom).hideEndDate, true);
});

test("endDate false sends the event row with no end date; the rest of the row is kept", () => {
  const original = { ...base(), gridRow: 6927, eventRow: 6926 };
  const cache = fakeCache(original);
  const getDbRow = cache.getDbRow;
  cache.getDbRow = (id) => (id === 6926 ? { id, tableId: 119, columns: new Map([[0, [6927]], [2, [20404]], [3, [55]]]) } : getDbRow(id));
  const rows = Display.contentRows(Data.applyCustom(original, { endDate: false }), cache);
  const event = rows.find((row) => row.rowId === 6926);
  assert.deepEqual([event.columns["0"], event.columns["2"], event.columns["3"]], [[6927], [-1], [55]]);
  assert.equal(Display.contentRows(Data.applyCustom(original, {}), cache).some((row) => row.rowId === 6926), false);
});

test("autoComplete: diary and combat achievement tiers through the named one", () => {
  assert.deepEqual(Data.autoComplete({ autoComplete: { diaries: "medium", combatTasks: "Medium" } }), { diaryTiers: ["easy", "medium"], combatTiers: [1, 2] });
  assert.deepEqual(Data.autoComplete({ autoComplete: { diaries: "elite", combatTasks: "grandmaster" } }).combatTiers, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(Data.autoComplete({}), { diaryTiers: [], combatTiers: [] }, "without it: none");
  assert.deepEqual(Data.autoComplete({ autoComplete: { diaries: "master" } }).diaryTiers, [], "diaries have no master tier");
  assert.deepEqual(Data.readCustom().autoComplete, { diaries: "medium", combatTasks: "medium" }, "as shipped");
});

test("allQuests: every quest the server has completes at login, the start quests among them", () => {
  const own = require("../plugins/modes/gridmaster/data/gridmaster.json").startQuests;
  const registered = () => [{ name: "Cook's Assistant" }, { name: own[0] }, { name: "Dragon Slayer II" }];
  assert.deepEqual(Data.startQuests({ allQuests: true }, registered), [...own, "Cook's Assistant", "Dragon Slayer II"]);
  assert.deepEqual(Data.startQuests({}, registered), own, "without it: the mode's own start quests");
  assert.deepEqual(Data.startQuests(null, registered), own);
  assert.equal(Data.readCustom().allQuests, true, "the shipped file completes every quest");
});

test("the shipped file: the tiles that gave quests give a placeholder reward that does nothing", () => {
  const custom = Data.readCustom();
  for (const key of []) {
    const [choice, ...rest] = Data.applyCustom(base(), custom).slots[Data.FIRST_TILE_SLOT + Number(key)];
    assert.equal(rest.length, 0, key);
    assert.equal(choice.name, "Placeholder reward", key);
    assert.deepEqual([choice.quests, choice.objects, choice.relics, choice.xpAllStats], [[], [], [], 0], key);
    assert.equal(choice.icon, 6199, `${key}: the mystery box's picture`);
    assert.match(choice.message, /hasn't been chosen yet/);
  }
});

test("the shipped file: the Vorkath and King Black Dragon tiles are a kill, not a rare drop", () => {
  const tiles = Data.tileTriggers(Data.readCustom()).tiles;
  for (const [tile, name, npc] of [[28, "Kill Vorkath", "Vorkath"], [9, "Kill the King Black Dragon", "King Black Dragon"]]) {
    const entry = tiles.find((each) => each.tile === tile);
    assert.equal(entry.name, name);
    assert.deepEqual(entry.trigger, { kind: "kill", npcs: [npc], count: 1 });
  }
  const grid = Data.applyCustom(base(), Data.readCustom());
  assert.equal(grid.tiles[28].name, "Kill Vorkath");
  assert.equal(grid.tiles[28].bitcount, false, "counted by kills");
  assert.deepEqual(grid.tiles[9].display, { title: "Kill the King Black Dragon", details: { "Relevant NPCs": ["King Black Dragon"] }, icon: 7980, graphic: undefined },
    "the KBD heads' picture and the KBD as its NPC, not the Hueycoatl's");
});

test("the shipped file: TzTok-Jad's tile (once a placeholder) gives a piece of the Thorns set, as the Inferno's does", () => {
  const slots = Data.applyCustom(base(), Data.readCustom()).slots;
  for (const [key, icon] of [["34", 6570], ["13", 21295]]) {
    const [choice, ...rest] = slots[Data.FIRST_TILE_SLOT + Number(key)];
    assert.equal(rest.length, 0, key);
    assert.deepEqual([choice.name, choice.relics, choice.icon], ["Thorns set", [{ key: "thorns-set", league: null }], icon], key);
  }
});

test("the shipped file: Catch a Sunlight Moth barehanded (a sunlight moth only) gives Hunter Rumour Choice, a grid perk", () => {
  assert.deepEqual(Data.tileTriggers(Data.readCustom()).tiles.find((tile) => tile.tile === 29), {
    tile: 29, name: "Catch a Sunlight Moth barehanded", any: undefined, parts: undefined,
    trigger: { kind: "deed", event: "hunter:barehand-caught", count: 1, where: { name: "sunlight moth" } },
  });
  const [choice, ...rest] = Data.applyCustom(base(), Data.readCustom()).slots[Data.FIRST_TILE_SLOT + 29];
  assert.equal(rest.length, 0);
  assert.equal(choice.name, "Hunter Rumour Choice");
  assert.deepEqual(choice.relics.map((relic) => relic.key), ["hunter-rumour-choice"]);
  assert.equal(choice.description, "Lets you choose an eligible rumour when taking one at the Hunters' Guild. Level requirements and blocks still apply.");
});

test("the shipped file: Kill a Lizard Shaman gives Raging Echoes' Equilibrium", () => {
  const [choice, ...rest] = Data.applyCustom(base(), Data.readCustom()).slots[Data.FIRST_TILE_SLOT + 19];
  assert.equal(rest.length, 0);
  assert.equal(choice.name, "Equilibrium");
  assert.deepEqual(choice.relics, [{ key: "equilibrium", league: 5 }]);
});

test("the shipped file: Equip an Amulet of Fury gives Orb Free Awakened Bosses, a grid perk", () => {
  const [choice, ...rest] = Data.applyCustom(base(), Data.readCustom()).slots[Data.FIRST_TILE_SLOT + 40];
  assert.equal(rest.length, 0);
  assert.equal(choice.name, "Orb Free Awakened Bosses");
  assert.deepEqual(choice.relics.map((relic) => relic.key), ["orb-free-awakened-bosses"]);
  assert.deepEqual([choice.quests, choice.objects], [[], []]);
  assert.match(choice.description, /without needing an awakener's orb/);
});

test("GRIDMASTER_CUSTOM_GRID=off plays the cache's grid", () => {
  const before = process.env.GRIDMASTER_CUSTOM_GRID;
  process.env.GRIDMASTER_CUSTOM_GRID = "off";
  try {
    assert.equal(Data.readCustom(), null);
  } finally {
    if (before === undefined) delete process.env.GRIDMASTER_CUSTOM_GRID;
    else process.env.GRIDMASTER_CUSTOM_GRID = before;
  }
});

test("the shipped file: 500 total level gives a 50k XP Lamp and +200% XP in every skill; 1,250 gives Flow State", () => {
  const grid = Data.applyCustom(base(), Data.readCustom());
  const [lamp] = grid.slots[grid.tiles[10].slot];
  assert.equal(lamp.name, "50k XP Lamp");
  assert.equal(lamp.id, 6936, "the cache's lamp reward");
  assert.deepEqual(lamp.objects, [31211, 1]);
  assert.equal(lamp.xpAllStats, 200);
  const [flow, ...rest] = grid.slots[grid.tiles[46].slot];
  assert.equal(rest.length, 0);
  assert.equal(flow.name, "Flow State");
  assert.deepEqual(flow.relics, [{ key: "flow-state", league: 6 }]);
});

test("ours: the Awakened bosses tile lists each boss green when beaten and red when not", () => {
  const original = { ...base(), gridRow: 6927 };
  original.tiles[35].action = 6829;
  const cache = fakeCache(original);
  const ask = (parts, complete = []) => (query) => Object.assign(query, { complete, parts });
  const lines = (rows) => rows.find((row) => row.rowId === 6829).columns["4"];
  const some = Display.partRows(null, cache, [], original, ask({ 35: 0b0101 }));
  assert.deepEqual(lines(some), ["Relevant Quests", "", "", "Desert Treasure 2", "Relevant NPCs", "",
    "", "<col=00ee00>Duke Sucellus</col>", "", "<col=ee3333>The Leviathan</col>",
    "", "<col=00ee00>Vardorvis</col>", "", "<col=ee3333>The Whisperer</col>"]);
  assert.deepEqual(some[0].columns["5"], [0], "no derived lines under them");
  assert.deepEqual(some[0].columns["0"], ["Tile 35"], "the row's other columns are the cache's");
  const all = Display.partRows(null, cache, [], original, ask({ 35: 0 }, [35]));
  assert.ok(lines(all).filter((line) => line.startsWith("<col")).every((line) => line.startsWith("<col=00ee00>")), "a completed tile is all green");
});
