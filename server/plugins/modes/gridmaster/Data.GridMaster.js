/**
 * Grid Master's grid as this cache has it (docs/gridmaster.md): the event row's grid, its 49
 * tiles (row-major, as the client's script 8142 places them) and the reward slots. The layout of
 * the client's state comes from its own scripts:
 *
 * - tile n is task id n; it is complete when bit n % 32 of `bingo_challenge_complete_var_<n / 32>`
 *   is set (script 8281), and its partial count is `bingo_challenge_progress_<n>` (script 8280),
 *   read as a bit set for a tile whose task row says so (column `bitcount`, script 8278);
 * - reward slot s (0-6 the rows, 7-13 the columns, 14-15 unused diagonals, 16 + n tile n) takes
 *   two bits at (s % 16) * 2 of `bingo_rewards_perm_<s / 16>` (script 8275): 0 until claimed,
 *   then the choice taken, from 1 (script 8117 draws any value above 0 as claimed).
 */
const EVENT_ROW = 6926;
/** DB table columns, by the gameval names. */
const EVENT_GRID = 0;
const GRID_TILES = 2;
const GRID_REWARDS = 3;
const SELECTION_REWARDS = 0;
const ACTION = { name: 0, bitcount: 8 };
const REWARD = {
  name: 0, description: 1, xpAllStats: 5, quests: 7, objects: 8, lamp: 9, diaries: 10,
  combatAchievements: 11, relic: 12, masteries: 13, confirm: 16,
};

const fs = require("fs");
const path = require("path");

/**
 * The world's own changes to the grid (docs/gridmaster.md, Custom grid): tiles and reward slots
 * replaced one at a time over the cache's. Absent, the cache's grid is played as it is.
 */
const CUSTOM_FILE = path.join(__dirname, "data", "custom-grid.json");
const TRIGGERS_FILE = path.join(__dirname, "data", "tile-triggers.json");

const SIZE = 7;
const TILES = SIZE * SIZE;
/** Reward slots before the first tile's: seven rows, seven columns, two diagonals. */
const FIRST_TILE_SLOT = 2 * SIZE + 2;

let grid = null;

/** A column's values, or an empty list. */
function column(row, index) {
  return row.columns.get(index) ?? [];
}

function build(CacheDefinitions) {
  const rowOf = (id) => {
    const row = CacheDefinitions.getDbRow(id);
    if (!row) throw new Error(`Grid Master: the cache has no DB row ${id}`);
    return row;
  };
  const event = rowOf(EVENT_ROW);
  const table = rowOf(column(event, EVENT_GRID)[0]);
  const tuples = column(table, GRID_TILES);
  const selections = column(table, GRID_REWARDS);
  if (tuples.length !== TILES * 4 || selections.length !== FIRST_TILE_SLOT + TILES) {
    throw new Error(`Grid Master: the grid has ${tuples.length / 4} tiles and ${selections.length} reward slots`);
  }
  const reward = (id) => {
    const row = rowOf(id);
    const first = (key) => column(row, REWARD[key])[0] ?? null;
    return {
      id,
      name: String(first("name") ?? ""),
      description: String(first("description") ?? ""),
      xpAllStats: Number(first("xpAllStats") ?? 0),
      quests: [...column(row, REWARD.quests)],
      objects: [...column(row, REWARD.objects)],
      lamp: [...column(row, REWARD.lamp)],
      diaries: [...column(row, REWARD.diaries)],
      combatAchievements: [...column(row, REWARD.combatAchievements)],
      relic: first("relic"),
      relics: first("relic") ? [{ key: relicKey(first("name")), league: null }] : [],
      masteries: [...column(row, REWARD.masteries)],
      confirm: first("confirm"),
    };
  };
  const slots = selections.map((id) => column(rowOf(id), SELECTION_REWARDS).map(reward));
  const tiles = [];
  for (let n = 0; n < TILES; n++) {
    const [action, count, points, difficulty] = tuples.slice(n * 4, n * 4 + 4).map(Number);
    const row = rowOf(action);
    tiles.push({
      id: n, row: Math.floor(n / SIZE), column: n % SIZE, action, count, points, difficulty,
      name: String(column(row, ACTION.name)[0] ?? ""),
      bitcount: Number(column(row, ACTION.bitcount)[0] ?? 0) === 1,
      slot: FIRST_TILE_SLOT + n,
    });
  }
  const line = (slot, label, ids) => ({ slot, label, tiles: ids });
  const range = [...Array(SIZE).keys()];
  const lines = [
    ...range.map((r) => line(r, `row ${r + 1}`, range.map((c) => r * SIZE + c))),
    ...range.map((c) => line(SIZE + c, `column ${c + 1}`, range.map((r) => r * SIZE + c))),
  ];
  return { eventRow: event.id, gridRow: table.id, tiles, lines, slots };
}

/** A name as a league relic's key ("Banker's Note" -> "bankers-note", league-relics.json's). */
function relicKey(name) {
  return String(name).toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** The relic keys a reward turns on. */
function relicKeys(reward) {
  return (reward?.relics ?? []).map((relic) => relic.key);
}

/** The custom grid file, or null when the world has none. */
function readCustom(file = process.env.GRIDMASTER_CUSTOM_GRID || CUSTOM_FILE) {
  // GRIDMASTER_CUSTOM_GRID=off plays the 2025 grid as it is (the tests of the cache's grid use it).
  if (file === "off") return null;
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/** A tile's or line's place in the file: "24", or "row 1".."row 7", "column 1".."column 7". */
function slotOf(base, key) {
  const line = /^(row|column) ([1-7])$/.exec(key);
  if (line) return (line[1] === "row" ? 0 : SIZE) + Number(line[2]) - 1;
  const tile = base.tiles[Number(key)];
  if (!/^\d+$/.test(key) || !tile) throw new Error(`Grid Master custom grid: no tile or line "${key}"`);
  return tile.slot;
}

/**
 * One reward choice of the file: the fields it gives, over the cache reward it names in `from`
 * (any slot's, by name), or over nothing. `relics` are keys, or { key, league } for a league's own
 * version of the relic (Demonic Pacts' Endless Harvest is league 6).
 */
function customReward(base, entry) {
  const from = entry.from === undefined ? null : base.slots.flat().find((reward) => reward.name === entry.from);
  if (entry.from !== undefined && !from) throw new Error(`Grid Master custom grid: no reward named "${entry.from}"`);
  const blank = {
    id: null, name: "", description: "", xpAllStats: 0, quests: [], objects: [], lamp: [], diaries: [],
    combatAchievements: [], relic: null, relics: [], masteries: [], confirm: null,
  };
  const reward = { ...blank, ...from };
  for (const key of ["name", "description", "xpAllStats", "quests", "objects", "masteries", "diaries", "combatAchievements", "message", "label", "icon"]) {
    if (entry[key] !== undefined) reward[key] = entry[key];
  }
  if (entry.relics !== undefined) {
    reward.relics = entry.relics.map((relic) => (typeof relic === "string" ? { key: relic, league: null } : { key: relic.key, league: relic.league ?? null }));
  }
  reward.relic = reward.relics.length ? reward.relics[0].key : null;
  // "{original}" in a description stands for the `from` reward's own.
  reward.description = String(reward.description).replace("{original}", from?.description ?? "");
  return reward;
}

/** The cache's grid with the file's tiles and reward slots put over it. */
function applyCustom(base, custom) {
  if (!custom) return base;
  const tiles = base.tiles.map((tile) => ({ ...tile }));
  const slots = base.slots.map((choices) => [...choices]);
  /** The slots whose choices the file gives, and the tiles whose screen text or numbers it changes. */
  const customSlots = [];
  const customTiles = [];
  for (const [key, entry] of Object.entries(custom.tiles ?? {})) {
    if (key.startsWith("_")) continue;
    const slot = slotOf(base, key);
    const tile = tiles.find((each) => each.slot === slot);
    if (tile) {
      for (const field of ["name", "count", "points", "difficulty", "reset"]) if (entry[field] !== undefined) tile[field] = entry[field];
      // A task of the file's own is counted as it says: by parts (one bit each), else by amount.
      if (Array.isArray(entry.parts)) Object.assign(tile, { bitcount: true, count: entry.parts.length });
      else if (entry.trigger || entry.any) tile.bitcount = false;
      const display = { title: entry.name, details: entry.details, icon: entry.icon, graphic: entry.graphic };
      if (Object.values(display).some((value) => value !== undefined)) tile.display = display;
      customTiles.push(tile.id);
    }
    if (entry.rewards !== undefined) {
      slots[slot] = entry.rewards.map((reward) => customReward(base, reward));
      customSlots.push(slot);
    }
  }
  return {
    ...base, tiles, slots, custom: true, customSlots, customTiles,
    // `endDate: false` hides the grid's End Date (the event row's event_end).
    hideEndDate: custom.endDate === false,
  };
}

/**
 * The mode's rates (data `rates`) with the custom grid file's `rates` over them; its `extraMinigames`
 * add to the boosted minigames rather than replace them.
 */
function rates(base, custom = readCustom()) {
  const { extraMinigames, ...over } = custom?.rates ?? {};
  const merged = { ...base, ...over };
  if (Array.isArray(extraMinigames)) merged.minigames = [...new Set([...(merged.minigames ?? []), ...extraMinigames])];
  return merged;
}

/**
 * The custom grid's combat experience rate (`combatXp`, 1 without one): a multiplier on top of
 * every other rate, for the skills in `combatXpSkills`.
 */
const COMBAT_SKILLS = ["ATTACK", "STRENGTH", "DEFENCE", "PRAYER", "RANGED", "MAGIC"];
function combatXp(custom = readCustom()) {
  return { multiplier: Number(custom?.combatXp ?? 1), skills: COMBAT_SKILLS };
}

/**
 * The custom grid's `allQuests`: every quest this server has is completed for a Grid Master
 * character at login (as the mode's own start quests are: no experience, no items), not only
 * data/gridmaster.json's `startQuests`. Returns the names to complete.
 */
function startQuests(custom = readCustom(), registered = () => require("../../quests/QuestRuntime").getRegisteredQuests()) {
  const own = require("./data/gridmaster.json").startQuests;
  if (custom?.allQuests !== true) return own;
  return [...new Set([...own, ...registered().map((quest) => quest.name)])];
}

const DIARY_TIERS = ["easy", "medium", "hard", "elite"];
const COMBAT_TIERS = ["easy", "medium", "hard", "elite", "master", "grandmaster"];

/** The tiers up to and including `through` (case ignored), or none for a name not in `order`. */
function tiersThrough(order, through) {
  const last = order.indexOf(String(through ?? "").toLowerCase());
  return last < 0 ? [] : order.slice(0, last + 1);
}

/**
 * The custom grid's `autoComplete`: { diaries, combatTasks }, each the highest tier ("easy",
 * "medium", ...) completed for a Grid Master character at every login. Returns the diary tier names
 * and the combat achievement tier numbers (1 Easy .. 6 Grandmaster); none without the setting.
 */
function autoComplete(custom = readCustom()) {
  const own = custom?.autoComplete ?? {};
  return {
    diaryTiers: tiersThrough(DIARY_TIERS, own.diaries),
    combatTiers: tiersThrough(COMBAT_TIERS, own.combatTasks).map((_, index) => index + 1),
  };
}

/** The grid, read from the cache once, with the world's custom grid over it. */
function load(CacheDefinitions, custom = readCustom()) {
  grid ??= applyCustom(build(CacheDefinitions), custom);
  return grid;
}

/**
 * Each tile's trigger for the task engine (modes/leaguetasks): tile-triggers.json's, with any the
 * custom grid gives (`trigger`, `any` or `parts`, as tile-triggers.json spells them) in its place.
 */
function tileTriggers(custom = readCustom()) {
  const catalog = JSON.parse(fs.readFileSync(TRIGGERS_FILE, "utf8"));
  const own = Object.entries(custom?.tiles ?? {})
    .filter(([key, entry]) => /^\d+$/.test(key) && (entry.trigger || entry.any || entry.parts));
  if (own.length === 0) return catalog;
  const replaced = new Set(own.map(([key]) => Number(key)));
  const tiles = catalog.tiles.filter((tile) => !replaced.has(tile.tile));
  for (const [key, entry] of own) {
    tiles.push({ tile: Number(key), name: entry.name ?? `Tile ${key}`, trigger: entry.trigger, any: entry.any, parts: entry.parts });
  }
  return { ...catalog, places: { ...catalog.places, ...custom.places }, tiles: tiles.sort((a, b) => a.tile - b.tile) };
}

/** The `quest` table's columns: its name and the rows it requires. */
const QUEST = { displayname: 2, requirementQuests: 25 };

/**
 * The quest and every quest it requires, from the cache's `quest` table, each listed before what it
 * requires: `league:complete-quests` completes a list in reverse.
 */
function questTree(CacheDefinitions, name, missing = {}) {
  const rows = CacheDefinitions.getDbTableRows(CacheDefinitions.getDbTableId("quest"));
  const named = (wanted) => rows.find((row) => column(row, QUEST.displayname)[0] === wanted);
  const root = named(name);
  // Not silently: a reward named differently from its quest would complete the quest alone.
  if (!root) throw new Error(`Grid Master: the cache's quest table has no quest named ${name}`);
  const order = [];
  const seen = new Set();
  const visit = (row) => {
    if (!row || seen.has(row.id)) return;
    seen.add(row.id);
    for (const id of column(row, QUEST.requirementQuests)) visit(CacheDefinitions.getDbRow(Number(id)));
    for (const extra of missing[column(row, QUEST.displayname)[0]] ?? []) visit(named(extra));
    order.push(String(column(row, QUEST.displayname)[0]));
  };
  visit(root);
  return order.reverse();
}

module.exports = { load, questTree, applyCustom, readCustom, tileTriggers, rates, combatXp, autoComplete, startQuests, relicKey, relicKeys, SIZE, TILES, FIRST_TILE_SLOT };
