// Run after `yarn build`: node --test tests/gridmaster-rates.test.cjs
// Grid Master's rates: Slayer points, minigame points and boosted drops, for its characters only.
const assert = require("node:assert/strict");
const { test, before } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const Common = require("../plugins/modes/gridmaster/Common.GridMaster");
const attach = require("../plugins/modes/gridmaster/Rates.GridMaster");
const BoostedDrops = require("../plugins/modes/league/BoostedDrops.LeagueMode");
const LeagueCommon = require("../plugins/modes/league/Common.LeagueMode");
const Data = require("../plugins/modes/gridmaster/Data.GridMaster");

// This server's rates: the cache data's, with custom-grid.json's `rates` on top (minigames 5x, farming 8x).
const RATES = Data.rates(Common.DATA.rates);
const MINIGAME = RATES.minigamePoints;

const handlers = new Map();
const api = {
  core: {},
  getPluginConfig: (key, fallback) => (key === "GridMaster:enabled" ? true : fallback),
  setWorldProfile: () => {},
  onCustomEvent: (name, handler) => handlers.set(name, handler),
  emitCustomEvent: (name, payload) => handlers.get(name)?.(payload),
};
const grid = { getProfile: () => "gridmaster", getAttribute: () => undefined };
const main = { getProfile: () => "main", getAttribute: () => undefined };
const ask = (name, request) => (handlers.get(name)(request), request);

before(() => {
  LeagueCommon.init(api);
  Common.init(api);
  attach(api);
});

test("Farming's growth rate is the custom grid's 8x, asked by event", () => {
  assert.equal(RATES.farmingGrowth, 8);
  assert.equal(ask("farming:growth-rate", { rate: 1 }).rate, 8);
});

test("5x Slayer task points", () => {
  assert.equal(ask("slayer:task-reward", { player: grid, multiplier: 1 }).multiplier, 5);
  assert.equal(ask("slayer:task-reward", { player: main, multiplier: 1 }).multiplier, 1);
});

test("5x points in the listed minigames only", () => {
  assert.equal(MINIGAME, 5);
  assert.equal(ask("minigame:points", { player: grid, minigame: "pest-control", points: 5 }).points, 25);
  // custom-grid.json's extraMinigames add Tempoross and Wintertodt to the cache data's list.
  assert.equal(ask("minigame:points", { player: grid, minigame: "wintertodt", points: 5 }).points, 25);
  assert.equal(ask("minigame:points", { player: grid, minigame: "tempoross", points: 4 }).points, 20);
  assert.equal(ask("minigame:points", { player: grid, minigame: "barbarian-fishing", points: 5 }).points, 5, "an unlisted one");
  assert.equal(ask("minigame:points", { player: main, minigame: "pest-control", points: 5 }).points, 5);
  assert.equal(ask("minigame:points", { player: main, minigame: "tempoross", points: 4 }).points, 4);
  const base = { minigames: ["pest-control"], minigamePoints: 5 };
  assert.deepEqual(Data.rates(base, { rates: { extraMinigames: ["tempoross", "pest-control"] } }).minigames, ["pest-control", "tempoross"], "added, not replaced");
  assert.deepEqual(Data.rates(base, { rates: {} }).minigames, ["pest-control"]);
});

test("Tai Bwo Wannai's boost is the favour earned, not the trading sticks it is cashed for (Wiki: \"favour\")", () => {
  assert.equal(ask("minigame:points", { player: grid, minigame: "tai-bwo-wannai-cleanup-favour", points: 10 }).points, 10 * MINIGAME);
  assert.equal(ask("minigame:points", { player: grid, minigame: "tai-bwo-wannai-cleanup", points: 10 }).points, 10);
});

test("Minigame-rate of the Rift's pearls and the Penance Queen kill count", () => {
  for (const minigame of ["guardians-of-the-rift-pearls", "barbarian-assault-queen-kills"]) {
    assert.equal(ask("minigame:points", { player: grid, minigame, points: 1 }).points, MINIGAME, minigame);
  }
});

test("The minigame rate on listed minigame finds and chompy kills; the gout tuber keeps only its 8x", () => {
  const chance = (player, minigame, kind) => ask("minigame:chance", { player, minigame, kind, multiplier: 1 }).multiplier;
  for (const [minigame, kind] of [["motherlode-mine", "golden-nugget"], ["fossil-island", "fossil"], ["mining-guild", "unidentified-minerals"], ["rogues-den", "lobby-safe"]]) {
    assert.equal(chance(grid, minigame, kind), MINIGAME, minigame);
    assert.equal(chance(main, minigame, kind), 1, minigame);
  }
  assert.equal(chance(grid, "tai-bwo-wannai-cleanup", "gout-tuber"), 1);
  // The sack pays what was mined: the boost is the nugget's chance.
  assert.equal(ask("minigame:points", { player: grid, minigame: "motherlode-mine", points: 2 }).points, 2);
  assert.equal(ask("minigame:points", { player: grid, minigame: "trouble-brewing", points: 50 }).points, 50 * MINIGAME);
  assert.equal(ask("big-chompy-bird-hunting:kill-credit", { player: grid, kills: 1 }).kills, 4);
  assert.equal(ask("big-chompy-bird-hunting:kill-credit", { player: main, kills: 1 }).kills, 1);
});

test("8x on a boosted item: older rows, and the newer bosses only Grid Master's page lists", () => {
  for (const [source, item] of [["Abyssal demon", "Abyssal whip"], ["Yama", "Oathplate helm"], ["Doom of Mokhaiotl", "Avernic treads"], ["Eldric the Ice King", "Deadeye prayer scroll"]]) {
    const rule = BoostedDrops.rule(grid, source);
    assert.equal(rule?.multiplier, 8, source);
    assert.ok(rule.pattern.test(item), item);
    assert.equal(BoostedDrops.rule(main, source), null);
  }
  assert.equal(BoostedDrops.rule(grid, "Abyssal demon").pattern.test("Coins"), false);
});

test("the newer rows are Grid Master's alone", () => {
  for (const type of [3, 4, 5, 6]) assert.equal(BoostedDrops.patternsFor(type, "Yama").some((pattern) => pattern.test("Dossier")), false, `league ${type}`);
});

test("shops keep their stock; Pest Control and Soul Wars sell experience here (custom-grid.json's noXpRewards []), not in the cache data's mode", () => {

  const player = { getProfile: () => "gridmaster" };
  const main = { getProfile: () => "main" };
  assert.deepEqual((({ keep, unlimited }) => [keep, unlimited])(ask("shop:keep-stock", { player, keep: false, unlimited: false })), [true, true]);
  assert.equal(ask("shop:keep-stock", { player: main, keep: false }).keep, false);
  for (const minigame of ["soul-wars", "pest-control"]) {
    assert.equal(ask("minigame:xp-reward", { player, minigame, allow: true }).allow, true, minigame);
    assert.equal(ask("minigame:xp-reward", { player: main, minigame, allow: true }).allow, true);
  }
  assert.deepEqual(Common.DATA.rates.noXpRewards, ["pest-control", "soul-wars"], "the mode's own rule");
  assert.deepEqual(RATES.noXpRewards, [], "lifted by this world's custom grid");
});
