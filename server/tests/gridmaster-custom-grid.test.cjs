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
  assert.deepEqual(Data.tileTriggers(Data.readCustom()).tiles, shipped.tiles, "the shipped file changes no task");
});
