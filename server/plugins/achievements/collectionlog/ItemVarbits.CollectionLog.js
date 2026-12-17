"use strict";

/**
 * The collection log's per-page and per-item varbits:
 *   collection_<tab>_<page>_completed   one flag per category: the list draws a set one green
 *                                       (script 2731 asks script 4103, a switch from the
 *                                       category's struct to its varbit, read from the cache)
 *   collection_item_<symbol>            an obtained count the client reads by its own varbit
 *
 * Every category in script 4103 gets its flag. Without the script, the "Other" pages whose
 * names map unambiguously to a current category do (PAGE_ALIASES). Item names that don't resolve
 * stay unsent until a capture or a cache mapping says what they mean; docs/collection-log.md
 * records the gap. Item varbits are counts, not flags: 44 of the resolving ones are 8 or 16 bits wide, so
 * they send min(obtained, mask) and are resent after every obtain, repeat fills included. The
 * client's generic log reads the obtained set; these varbits are display parity.
 */

const Data = require("./Data.CollectionLog");
const Progress = require("./Progress.CollectionLog");

/** collection_other_<key>_completed -> the category's cache name, where the mapping is exact. */
const PAGE_ALIASES = {
  aerial_fishing: "Aerial Fishing",
  brimhaven_agility: "Brimhaven Agility Arena",
  camdozaal: "Camdozaal",
  champions: "Champion's Challenge",
  chompy: "Chompy Bird Hunting",
  colossal_wyrm_agility: "Colossal Wyrm Agility",
  creature_creation: "Creature Creation",
  cyclopes: "Cyclopes",
  forestry: "Forestry",
  fossil_notes: "Fossil Island Notes",
  hunter_guild: "Hunter Guild",
  lost_schematics: "Lost Schematics",
  misc: "Miscellaneous",
  monkey_backpack: "Monkey Backpacks",
  motherlode: "Motherlode Mine",
  ocean_encounters: "Ocean Encounters",
  pets: "All Pets",
  random: "Random Events",
  revenants: "Revenants",
  rooftop: "Rooftop Agility",
  sailing_misc: "Sailing Miscellaneous",
  sailing_paint: "Boat Paints",
  sea_treasures: "Sea Treasures",
  shayzien: "Shayzien Armour",
  skilling: "Skilling Pets",
  slayer: "Slayer",
  star: "Shooting Stars",
  tormented_demons: "Tormented Demons",
  tzhaar: "TzHaar",
  vale_totems: "Vale Totems",
  volcanic_mine: "Volcanic Mine",
};

/** collection_draw_list's "is this category complete" (2731 -> 4103): switch (category struct) -> get_varbit. */
const COMPLETED_SCRIPT = 4103;
const OP_SWITCH = 60;
const OP_GET_VARBIT = 25;

let api;
let initialized = false;
/** { varbit, category } for page flags. */
const pageFlags = [];
/** { varbit, itemId } for item flags. */
const itemFlags = [];

function categoryNamed(name) {
  return Data.tabs().flatMap((tab) => tab.categories).find((category) => category.name === name) ?? null;
}

/** Every category's completed varbit, from script 4103's switch; empty when the cache lacks it. */
function scriptFlags() {
  const script = api.core.CacheDefinitions.readClientScript?.(COMPLETED_SCRIPT);
  const at = script?.instructions.findIndex(({ opcode }) => opcode === OP_SWITCH) ?? -1;
  if (at < 0) return [];
  const table = script.header.switches[Number(script.instructions[at].operand)] ?? new Map();
  const flags = [];
  const { categoriesByStruct } = Data.load();
  for (const [struct, jump] of table) {
    const read = script.instructions[at + 1 + jump];
    const category = categoriesByStruct.get(struct);
    if (read?.opcode === OP_GET_VARBIT && category) flags.push({ varbit: Number(read.operand), category });
  }
  return flags;
}

/** Read the varbit names lazily: the plugin registers before the cache pipeline is initialized. */
function ensureInit() {
  if (initialized) return;
  initialized = true;
  const fromScript = scriptFlags();
  pageFlags.push(...fromScript);
  for (const [varbit, name] of api.core.CacheDefinitions.getVarbitNames()) {
    const page = /^collection_other_(.+)_completed$/.exec(name);
    if (page) {
      const category = categoryNamed(PAGE_ALIASES[page[1]]);
      if (category && fromScript.length === 0) pageFlags.push({ varbit, category });
      continue;
    }
    const item = /^collection_item_(.+)$/.exec(name);
    if (!item) continue;
    let itemId = null;
    try {
      itemId = api.core.CacheDefinitions.getObjId(item[1]);
    } catch {
      itemId = null;
    }
    if (itemId != null && Data.isLogged(itemId)) itemFlags.push({ varbit, itemId });
  }
}

function complete(player, category) {
  return category.items.every((itemId) => Progress.obtained(player, itemId) > 0);
}

/** A varbit's largest value: the client clamps out-of-range values to 0, not the cap. */
function varbitMask(varbit) {
  const { startBit, endBit } = api.core.CacheDefinitions.getVarbit(varbit);
  return 2 ** (endBit - startBit + 1) - 1;
}

function sendItem(sender, player, flag) {
  sender.sendVarbit(flag.varbit, Math.min(Progress.obtained(player, flag.itemId), varbitMask(flag.varbit)));
}

function sendFlags(player) {
  ensureInit();
  const sender = player.getPacketSender();
  for (const { varbit, category } of pageFlags) sender.sendVarbit(varbit, complete(player, category) ? 1 : 0);
  for (const flag of itemFlags) sendItem(sender, player, flag);
}

function onLogin({ player }) {
  if (player) sendFlags(player);
}

/** Every obtain resends its count: a second vial of blood is 2, not a slot that stays at 1. */
function onItemObtained({ player, itemId }) {
  if (!player) return;
  ensureInit();
  const sender = player.getPacketSender();
  for (const flag of itemFlags) if (flag.itemId === itemId) sendItem(sender, player, flag);
  for (const { varbit, category } of pageFlags) {
    if (category.items.includes(itemId) && complete(player, category)) sender.sendVarbit(varbit, 1);
  }
}

function attachItemVarbits(pluginApi) {
  api = pluginApi;
  pluginApi.onPlayerLogin(onLogin);
  pluginApi.onCustomEvent("collection-log:item-obtained", onItemObtained);
}

module.exports = attachItemVarbits;
Object.assign(module.exports, {
  init: (pluginApi) => { api = pluginApi; },
  sendFlags,
  sendItem,
  onItemObtained,
  varbitMask,
  PAGE_ALIASES,
});
Object.defineProperties(module.exports, {
  pageFlags: { get() { ensureInit(); return pageFlags; } },
  itemFlags: { get() { ensureInit(); return itemFlags; } },
});
