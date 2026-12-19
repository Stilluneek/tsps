"use strict";

/**
 * Tells the web client how many charges the worn weapon holds, so the Equipment tab can show the
 * count on the weapon slot (like the ammo slot's stack). Only the worn weapon: inventory items
 * show no number. Each charged weapon's plugin answers "item:charges" (ItemCharges.js); this
 * sends the answer whenever the weapon or its count changes, and an empty update when no worn
 * weapon has charges.
 */
const { ITEM_CHARGES_EVENT } = require("./ItemCharges");

const CHANNEL = "weapon-charges";
const NONE = { itemId: -1, charges: null };

let api = null;
/** Player -> the last { itemId, charges } sent, so an unchanged count sends nothing. */
const sent = new WeakMap();

function chargesOf(player) {
  const weapon = player.getEquipment?.()?.get?.(api.core.Equipment.WEAPON_SLOT);
  const itemId = Number(weapon?.getId?.() ?? -1);
  if (!weapon || itemId < 0) return NONE;
  const request = { player, item: weapon, charges: null };
  api.emitCustomEvent(ITEM_CHARGES_EVENT, request);
  const charges = request.charges == null ? NaN : Number(request.charges);
  return Number.isFinite(charges) ? { itemId, charges: Math.max(0, Math.floor(charges)) } : NONE;
}

function update({ player }) {
  const session = player?.getSession?.();
  if (!session?.sendClientPacket || typeof api.core.encodePluginMessage !== "function") return;
  const next = chargesOf(player);
  const last = sent.get(player);
  if (last && last.itemId === next.itemId && last.charges === next.charges) return;
  sent.set(player, next);
  session.sendClientPacket(api.core.encodePluginMessage(CHANNEL, next));
}

module.exports = {
  name: "WeaponCharges",
  description: "Shows the worn weapon's charges (blowpipe scales, powered staves, scythe, crystal weapons, Obligator and more) as a small number on the Equipment tab's weapon slot in the web client. Inventory items show no number.",
  members: true,
  CHANNEL,
  _test: { chargesOf, update },
  register(pluginApi) {
    api = pluginApi;
    pluginApi.onPlayerProcess(update);
  },
};
