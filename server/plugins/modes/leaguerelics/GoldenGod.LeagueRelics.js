/**
 * Golden God (https://oldschool.runescape.wiki/w/Golden_God_(Raging_Echoes_League)), Raging Echoes'
 * tier 4 relic:
 * - High and Low Level Alchemy need no runes and no Magic level, give 15% more coins, keep the item
 *   65% of the time, and cast again on what is left in the slot until the stack is gone or moved
 *   (walking and attacking do not stop it). A cast another plugin has turned into something else
 *   (Mage Training Arena's coins, a quest item) gets only the free runes and the level.
 * - 20,000 coins are offered on an altar as one dragon bone, with the altar's own experience (any
 *   altar one prays at gives the bone's burying experience), repeating while the coins last.
 * - What the coin shops sell (Fire Sale's shops) comes noted when it can be, unless turned off with
 *   the shop's own "Noted items" Toggle: the cache's shop script (1074, 2288 -> 2461) draws it in
 *   300:17 for anyone with Golden God (relic 1131, which Grid Master's relic varps answer too) and
 *   reads varbit league_shop_noted_items_disabled (0: noted). The server lets the Toggle through
 *   (if_setevents op 1 on its slots), flips the varbit and keeps it (`golden-god:buy-noted`).
 * - Ours: the jewellery enchant spells' automatic repeats carry on through walking and attacking too,
 *   as the alchemy does ("magic:enchant-repeat").
 * Not here: the casting pauses during production skilling (the Wiki's), which needs a skilling
 * state this server does not keep.
 */
const Common = require("./Common.LeagueRelics");

const BUY_NOTED_ATTRIBUTE = "golden-god:buy-noted";
/**
 * The shop's "Noted items" Toggle: a dynamic child of 300:17 (script 2461's cc_create), whose slot comes
 * after the border children scripts 134/198 add (9 in the cache), so the op is let through on all of them.
 */
const TOGGLE_UID = (300 << 16) | 17;
const TOGGLE_SLOTS = [0, 31];
const OP1_FLAG = 1 << 1;
/** shop_noted_toggle_draw: (component, 0), as 1074 calls it. */
const TOGGLE_DRAW_SCRIPT = 2461;

let core;
let effect;

function active(player) {
  return Common.effectActive(player, effect);
}

function alchemy(policy) {
  if (!active(policy.player)) return;
  policy.requiredLevel = 0;
  policy.freeRunes = true;
  if (!policy.allowed || !(policy.coins > 0)) return;
  // In hundredths, so 100 coins give 115 (1.15 itself is not exact in floating point).
  policy.coins = Math.floor((policy.coins * Math.round(effect.coinMultiplier * 100)) / 100);
  policy.keepItem = Math.random() < effect.keepChance;
  policy.recast = true;
}

/** Ours: enchanting repeats on as the relic's alchemy does, walking and attacking leaving it going. */
function enchantRepeat(request) {
  if (active(request.player)) request.persistent = true;
}

function coinOffering(request) {
  if (request.itemId !== core.ItemIdentifiers.COINS || !active(request.player)) return;
  request.boneItemId = core.ItemIdentifiers[effect.offeringBone];
  request.cost = effect.offeringCost;
  request.anyAltar = true;
}

function buysNoted(player) {
  return player.getAttribute(BUY_NOTED_ATTRIBUTE) !== false;
}

function sendNotedState(player) {
  player.getPacketSender().sendVarbit(core.CacheDefinitions.getVarbitId("league_shop_noted_items_disabled"), buysNoted(player) ? 0 : 1);
}

function deliverNoted(request) {
  if (request.currency === effect.currency && active(request.player) && buysNoted(request.player)) request.deliverId = Common.noted(request.deliverId);
}

/** `shop:drawn` (each draw: a rebuild after a trade clears the flags): the Toggle's state, and its op let through. */
function shopDrawn({ player }) {
  if (!active(player)) return;
  sendNotedState(player);
  player.getPacketSender().sendInterfaceFlagsRange(TOGGLE_UID, TOGGLE_SLOTS[0], TOGGLE_SLOTS[1], OP1_FLAG);
}

function toggleNoted({ player }) {
  if (!active(player)) return false;
  player.setAttribute(BUY_NOTED_ATTRIBUTE, !buysNoted(player));
  sendNotedState(player);
  // The cache's own onop (2462) only plays the click sound: redraw the Toggle in its new state.
  player.getPacketSender().sendClientScript(TOGGLE_DRAW_SCRIPT, TOGGLE_UID, 0);
  return true;
}

module.exports = function attach(api) {
  core = api.core;
  effect = Common.data.effects.goldenGod;
  api.onCustomEvent("magic:alchemy-policy", alchemy);
  api.onCustomEvent("magic:enchant-repeat", enchantRepeat);
  api.onCustomEvent("bone-altars:offering", coinOffering);
  api.onCustomEvent("shop:delivery", deliverNoted);
  api.persistAttribute(BUY_NOTED_ATTRIBUTE, true);
  api.onCustomEvent("shop:drawn", shopDrawn);
  api.onInterfaceActionButton(TOGGLE_UID, toggleNoted);
};

Object.assign(module.exports, { deliverNoted, shopDrawn, toggleNoted, buysNoted, BUY_NOTED_ATTRIBUTE, TOGGLE_UID });
