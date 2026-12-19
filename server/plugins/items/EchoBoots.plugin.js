/**
 * Echo boots (https://oldschool.runescape.wiki/w/Echo_boots).
 *
 * An echo crystal on guardian boots makes echo boots; each echo crystal adds 6,000 charges, up to
 * 60,000. While worn with charges and active (Toggle-activity), any target that damages the wearer
 * from inside the 3x3 around them takes 1 recoil damage, for a charge. At 0 charges they stay worn
 * with no recoil. Check gives the charges (our wording: no capture).
 *
 * Ours, after the blood fury's infusion: with `EchoBoots:eternalCrystals` above 0, every echo crystal
 * added is kept as infusion (it survives the charges running out), and at that many the boots
 * become the Eternal echo (+8 defences, +1 Strength, +1 Prayer), which recoils with no charges.
 * Dismantle splits it into echo boots with no charges and an Eternal echo crystal; the crystal makes
 * echo boots eternal again, or Avernic treads (max) into the Avernic echo treads (+20 defences,
 * +4 Strength, +2 Prayer), which recoil the same.
 */
const CHARGES_META_KEY = "echo-boots:charges";
const INFUSION_META_KEY = "echo-boots:infusion";
const DISABLED_ATTRIBUTE = "echo-boots:recoil-disabled";
const ETERNAL_CRYSTALS_CONFIG = "EchoBoots:eternalCrystals";
const CHARGES_PER_CRYSTAL = 6000;
const MAX_CHARGES = 60000;
const RECOIL = 1;
const ETERNAL_ECHO = 50013;
const ETERNAL_ECHO_CRYSTAL = 50014;
const AVERNIC_ECHO_TREADS = 50015;
const ETERNAL_IDS = new Set([ETERNAL_ECHO, AVERNIC_ECHO_TREADS]);

let api = null;
let core = null;

const ids = () => core.ItemIdentifiers;

function eternal(item) {
  return ETERNAL_IDS.has(Number(item?.getId?.() ?? -1));
}

function charges(item) {
  if (eternal(item)) return Infinity;
  const value = Math.floor(Number(item?.getMetaValue?.(CHARGES_META_KEY) ?? 0));
  return Number.isFinite(value) ? Math.max(0, Math.min(MAX_CHARGES, value)) : 0;
}

function setCharges(item, value) {
  item.setMetaValue(CHARGES_META_KEY, value > 0 ? value : undefined);
}

function infusion(item) {
  const value = Math.floor(Number(item?.getMetaValue?.(INFUSION_META_KEY) ?? 0));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Echo crystals to add to make the boots eternal, or 0 when the world has no eternal boots. */
function infusionGoal() {
  const crystals = Number(api?.getPluginConfig?.(ETERNAL_CRYSTALS_CONFIG, 0));
  return Number.isInteger(crystals) && crystals > 0 ? crystals : 0;
}

function refresh(player) {
  player.getInventory().refreshItems();
  player.getEquipment().refreshItems();
  core.BonusManager?.update?.(player);
}

function wornBoots(player) {
  const item = player?.getEquipment?.()?.get?.(core.Equipment.FEET_SLOT);
  const id = Number(item?.getId?.() ?? -1);
  return item && (id === ids().ECHO_BOOTS || ETERNAL_IDS.has(id)) ? item : null;
}

/** Whether `attacker` stands within the 3x3 around `player`, with any of its tiles. */
function inReach(player, attacker) {
  const at = attacker.getLocation?.();
  const here = player.getLocation?.();
  if (!at || !here || at.getZ() !== here.getZ()) return false;
  const size = Math.max(1, attacker.getSize?.() ?? 1);
  const gap = (value, from) => Math.max(0, from - value, value - (from + size - 1));
  return gap(here.getX(), at.getX()) <= 1 && gap(here.getY(), at.getY()) <= 1;
}

/** A hit that damaged the wearer: 1 back to an attacker in the 3x3, for a charge. */
function onHitResolved({ attacker, target, hit }) {
  if (!target?.isPlayer?.() || !attacker) return;
  if (!(Number(hit?.getTotalDamage?.() ?? 0) > 0)) return;
  const player = target.getAsPlayer();
  const boots = wornBoots(player);
  if (!boots || player.getAttribute?.(DISABLED_ATTRIBUTE) === true || charges(boots) < RECOIL) return;
  if (!inReach(player, attacker) || !core.CombatFactory.canReceiveRecoil(attacker)) return;
  attacker.getCombat().getHitQueue().addPendingDamage([
    new core.HitDamage(core.CombatFactory.recoilDealt(player, attacker, RECOIL), core.HitMask.RED).markReflected().setSource(player),
  ]);
  if (eternal(boots)) return;
  setCharges(boots, charges(boots) - RECOIL);
  if (charges(boots) <= 0) player.sendMessage("Your echo boots have run out of charges.");
}

function check({ player, item }) {
  const state = player.getAttribute?.(DISABLED_ATTRIBUTE) === true ? "inactive" : "active";
  if (eternal(item)) {
    player.sendMessage(`Your boots need no charges. Their recoil is ${state}.`);
    return;
  }
  player.sendMessage(`Your echo boots have ${charges(item).toLocaleString("en-US")} charges remaining. Their recoil is ${state}.`);
  const goal = infusionGoal();
  if (goal > 0) {
    const done = Math.min(goal, infusion(item));
    player.sendMessage(`Their infusion is ${done} / ${goal} echo crystals; when full, they become eternal.`);
  }
}

function toggle({ player }) {
  const disabled = player.getAttribute?.(DISABLED_ATTRIBUTE) === true;
  player.setAttribute(DISABLED_ATTRIBUTE, !disabled);
  player.sendMessage(`You ${disabled ? "activate" : "deactivate"} the recoil of your boots.`);
}

function makeEternal(item) {
  item.setId(ETERNAL_ECHO);
  setCharges(item, 0);
  item.setMetaValue(INFUSION_META_KEY, undefined);
}

function addCrystals(player, boots, wanted) {
  const inventory = player.getInventory();
  if (!inventory.getItems().includes(boots) || boots.getId() !== ids().ECHO_BOOTS) return;
  const held = inventory.getAmount(ids().ECHO_CRYSTAL);
  const goal = infusionGoal();
  const toEternal = goal > 0 ? Math.max(1, goal - infusion(boots)) : Infinity;
  const room = Math.floor((MAX_CHARGES - charges(boots)) / CHARGES_PER_CRYSTAL);
  const count = Math.min(wanted, held, toEternal, goal > 0 ? Infinity : room);
  if (count < 1) {
    if (room < 1) player.sendMessage("Your echo boots cannot hold any more charges.");
    return;
  }
  inventory.deleteNumber(ids().ECHO_CRYSTAL, count);
  setCharges(boots, Math.min(MAX_CHARGES, charges(boots) + count * CHARGES_PER_CRYSTAL));
  if (goal > 0) boots.setMetaValue(INFUSION_META_KEY, infusion(boots) + count);
  if (goal > 0 && infusion(boots) >= goal) {
    makeEternal(boots);
    refresh(player);
    player.sendMessage("<col=7f0000>Your echo boots have taken in all the echoes they can hold. They are now the Eternal echo, and need no more charges.</col>");
    return;
  }
  refresh(player);
  player.sendMessage(`You add ${count} echo crystal${count === 1 ? "" : "s"} to your boots. They now have ${charges(boots).toLocaleString("en-US")} charges.`);
}

/** An echo crystal on echo boots: charges, and infusion towards the Eternal echo. */
function crystalOnBoots({ player, usedItem, usedWithItem }) {
  const boots = usedItem.getId() === ids().ECHO_CRYSTAL ? usedWithItem : usedItem;
  const held = player.getInventory().getAmount(ids().ECHO_CRYSTAL);
  if (held > 1) {
    player.setEnteredAmountAction?.({ execute: (count) => addCrystals(player, boots, Math.floor(Number(count) || 0)) });
    player.getPacketSender().sendEnterAmountPrompt("How many crystals do you wish to add?");
    return;
  }
  addCrystals(player, boots, 1);
}

/** An echo crystal on guardian boots makes echo boots, with that crystal's charges (Wiki). */
function crystalOnGuardianBoots({ player, usedItem, usedWithItem }) {
  const boots = usedItem.getId() === ids().ECHO_CRYSTAL ? usedWithItem : usedItem;
  const inventory = player.getInventory();
  if (!inventory.getItems().includes(boots) || boots.getId() !== ids().GUARDIAN_BOOTS || inventory.getAmount(ids().ECHO_CRYSTAL) < 1) return;
  inventory.deleteNumber(ids().ECHO_CRYSTAL, 1);
  boots.setId(ids().ECHO_BOOTS);
  setCharges(boots, CHARGES_PER_CRYSTAL);
  if (infusionGoal() > 0) boots.setMetaValue(INFUSION_META_KEY, 1);
  refresh(player);
  player.sendMessage("You set the echo crystal into the guardian boots, making a pair of echo boots.");
}

function dismantle({ player, item }) {
  if (item?.getId?.() !== ETERNAL_ECHO || !player.getInventory().getItems().includes(item)) return;
  if (player.getInventory().getFreeSlots() < 1) {
    player.sendMessage("You need a free inventory space to dismantle the boots.");
    return;
  }
  item.setId(ids().ECHO_BOOTS);
  setCharges(item, 0);
  player.getInventory().add(new core.Item(ETERNAL_ECHO_CRYSTAL, 1));
  refresh(player);
  player.sendMessage("You draw the eternal echo crystal out of the boots, leaving a pair of echo boots.");
}

/** The Eternal echo crystal on echo boots (eternal again) or Avernic treads (max) (the Avernic echo treads). */
function setCrystal({ player, usedItem, usedWithItem }) {
  const target = usedItem?.getId?.() === ETERNAL_ECHO_CRYSTAL ? usedWithItem : usedItem;
  const inventory = player.getInventory();
  if (!target || !inventory.getItems().includes(target) || inventory.getAmount(ETERNAL_ECHO_CRYSTAL) < 1) return;
  const treads = target.getId() === ids().AVERNIC_TREADS_MAX_;
  if (!treads && target.getId() !== ids().ECHO_BOOTS) return;
  inventory.deleteNumber(ETERNAL_ECHO_CRYSTAL, 1);
  if (treads) {
    target.setId(AVERNIC_ECHO_TREADS);
  } else {
    makeEternal(target);
  }
  refresh(player);
  player.sendMessage(`You set the eternal echo crystal into the ${treads ? "treads, making the Avernic echo treads" : "boots, making the Eternal echo"}.`);
}

module.exports = {
  name: "EchoBoots",
  description: "Echo boots: echo crystal charges (6,000 each, 60,000 most), 1 recoil to attackers in the 3x3, Check and Toggle-activity; optionally infuses into the Eternal echo, whose crystal also makes the Avernic echo treads.",
  members: true,
  config: {
    [ETERNAL_CRYSTALS_CONFIG]: {
      type: "number", label: "Eternal echo (echo crystals)", default: 0, min: 0, integer: true,
      help: "0 as in OSRS. Above 0: every echo crystal added to echo boots is kept as infusion (it survives the charges running out), and at this many the boots become the Eternal echo, which recoils with no charges. Dismantled, it gives a crystal that also makes Avernic treads (max) into the Avernic echo treads.",
    },
  },
  _test: { charges, infusion, onHitResolved, addCrystals, crystalOnBoots, crystalOnGuardianBoots, dismantle, setCrystal, inReach, ETERNAL_ECHO, ETERNAL_ECHO_CRYSTAL, AVERNIC_ECHO_TREADS },
  register(pluginApi) {
    api = pluginApi;
    core = pluginApi.core;
    api.persistAttribute(DISABLED_ATTRIBUTE, false);
    api.onCombatHitResolved(onHitResolved);
    // A boss's scripted blow (CombatFactory.scriptedHitTaken) recoils as a combat hit does.
    api.onCustomEvent("combat:scripted-hit", ({ attacker, target, damage }) => onHitResolved({ attacker, target, hit: { getTotalDamage: () => damage } }));
    api.onItemAction("Echo boots", { Check: check, "Toggle-activity": toggle });
    api.onItemAction("Eternal echo", { Check: check, "Toggle-activity": toggle, Dismantle: dismantle });
    api.onItemAction("Avernic echo treads", { "Toggle-activity": toggle });
    api.onItemOnItem("Echo crystal", "Echo boots", crystalOnBoots, { noted: false });
    api.onItemOnItem("Echo crystal", "Guardian boots", crystalOnGuardianBoots, { noted: false });
    api.onItemOnItem("Eternal echo crystal", "Echo boots", setCrystal, { noted: false });
    api.onItemOnItem("Eternal echo crystal", "Avernic treads (max)", setCrystal, { noted: false });
    api.onItemOnItem("Echo crystal", "Eternal echo", ({ player }) => player.sendMessage("Your boots need no charges."), { noted: false });
  },
};
