/**
 * Ring of suffering (https://oldschool.runescape.wiki/w/Ring_of_suffering).
 *
 * Charged with rings of recoil (40 charges each, 100,000 max), becoming the
 * ring of suffering (r); the imbued variants become (ri). While worn and not
 * toggled off, it recoils like a ring of recoil - 10% + 1 of each damaging hit,
 * rounded down, when the hit lands - and a charge is a point of recoil damage,
 * as a ring of recoil's 40 are; the last recoil deals only what is left.
 * Discharging the ring loses the stored rings. The core ring of recoil leaves
 * these rings to this plugin.
 *
 * Ours, after the blood fury's infusion: with `RingOfSuffering:eternalRecoils` above 0, every ring of
 * recoil loaded is also kept as infusion (it survives the ring running dry or being discharged), and
 * at that many rings it becomes the Eternal Suffering, or Eternal Suffering (i) from an imbued ring,
 * which recoils with no charges. Dismantle splits it into its uncharged ring and an Eternal Suffering
 * icon piece; the piece makes a ring of suffering eternal again, or an Emperor ring into the Emperor's
 * suffering (+5 defences and +2 prayer), which recoils the same.
 */
const MAX_CHARGES = 100000;
const CHARGES_PER_RECOIL = 40;
const CHARGES_META_KEY = "ring-of-suffering:charges";
const LEGACY_CHARGES_META_KEY = "ring-of-suffering";
const DISABLED_ATTRIBUTE = "ring-of-suffering:recoil-disabled";
const INFUSION_META_KEY = "ring-of-suffering:infusion";
const ETERNAL_RECOILS_CONFIG = "RingOfSuffering:eternalRecoils";
const ETERNAL_SUFFERING = 50009;
const ETERNAL_SUFFERING_I = 50010;
const ICON_PIECE = 50011;
const EMPERORS_SUFFERING = 50012;
/** Recoil with no charges. */
const ETERNAL_IDS = new Set([ETERNAL_SUFFERING, ETERNAL_SUFFERING_I, EMPERORS_SUFFERING]);

let core = null;
let pluginApi = null;
let recoilIds = new Set();
let baseByRecoil = new Map();
let recoilByBase = new Map();

function eternal(item) {
  return ETERNAL_IDS.has(Number(item?.getId?.() ?? -1));
}

function charges(item) {
  if (eternal(item)) return Infinity;
  const saved = Number(item.getMetaValue?.(CHARGES_META_KEY) ?? item.getMetaValue?.(LEGACY_CHARGES_META_KEY));
  return Number.isFinite(saved) ? Math.max(0, Math.min(MAX_CHARGES, Math.floor(saved))) : 0;
}

// Retain existing saved rings, migrating their key when their charges change.
function setCharges(item, value) {
  item.setMetaValue(CHARGES_META_KEY, value);
  item.setMetaValue(LEGACY_CHARGES_META_KEY, undefined);
}

function wornRing(player) {
  const item = player?.getEquipment?.()?.get?.(core.Equipment.RING_SLOT);
  const id = Number(item?.getId?.() ?? -1);
  return item && (recoilIds.has(id) || ETERNAL_IDS.has(id)) ? item : null;
}

/** The rings of recoil to load to make a ring eternal, or 0 when the world has no eternal ring. */
function infusionGoal() {
  const rings = Number(pluginApi?.getPluginConfig?.(ETERNAL_RECOILS_CONFIG, 0));
  return Number.isInteger(rings) && rings > 0 ? rings : 0;
}

/** The rings of recoil loaded so far, kept through the ring running dry and being discharged. */
function infusion(item) {
  const value = Math.floor(Number(item?.getMetaValue?.(INFUSION_META_KEY) ?? 0));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function imbued(itemId) {
  return /\(r?i\)$/.test(core.ItemDefinition.forId(itemId)?.getName?.() ?? "");
}

function makeEternal(item) {
  item.setId(imbued(item.getId()) ? ETERNAL_SUFFERING_I : ETERNAL_SUFFERING);
  setCharges(item, undefined);
  item.setMetaValue(INFUSION_META_KEY, undefined);
  return item;
}

function refresh(player) {
  player.getInventory().refreshItems();
  player.getEquipment().refreshItems();
}

function useCharges(player, item, spent) {
  if (eternal(item)) return;
  const left = charges(item) - spent;
  if (left > 0) {
    setCharges(item, left);
    return;
  }
  item.setId(baseByRecoil.get(item.getId()));
  setCharges(item, undefined);
  refresh(player);
  player.sendMessage("Your ring of suffering has run out of charges.");
}

/** A landed hit on the wearer: recoil 10% + 1 of it, up to the charges left. */
function onHitResolved({ attacker, target, hit }) {
  if (!target?.isPlayer?.() || !attacker) {
    return;
  }
  const damage = Number(hit?.getTotalDamage?.() ?? 0);
  if (!(damage > 0)) {
    return;
  }
  const player = target.getAsPlayer();
  const ring = wornRing(player);
  if (!ring || player.getAttribute?.(DISABLED_ATTRIBUTE) === true) {
    return;
  }
  if (!core.CombatFactory.canReceiveRecoil(attacker)) return;
  const recoil = Math.min(Math.floor(damage / 10) + 1, charges(ring));
  if (recoil <= 0) {
    return;
  }
  attacker.getCombat?.().getHitQueue().addPendingDamage([
    new core.HitDamage(core.CombatFactory.rebuked(player, core.CombatFactory.recoilDealt(player, attacker, recoil)), core.HitMask.RED).markReflected().setOrigin("recoil").setSource(player),
  ]);
  useCharges(player, ring, recoil);
}

// rsprox (15 recordings): "Your ring currently has N recoil charges remaining. The recoil effect is currently enabled."
function checkCharges({ player, item }) {
  const state = player.getAttribute?.(DISABLED_ATTRIBUTE) === true ? "disabled" : "enabled";
  if (eternal(item)) {
    player.sendMessage(`Your ring needs no charges. The recoil effect is currently ${state}.`);
    return;
  }
  player.sendMessage(`Your ring currently has ${charges(item).toLocaleString("en-US")} recoil charges remaining. The recoil effect is currently ${state}.`);
  const goal = infusionGoal();
  if (goal > 0) {
    const done = Math.min(goal, infusion(item));
    player.sendMessage(`Its infusion is ${done.toLocaleString("en-US")} / ${goal.toLocaleString("en-US")} rings of recoil (${Math.floor((done * 100) / goal)}%); when full, it becomes eternal.`);
  }
}

function chargeRing(event) {
  const { player, usedItem, usedWithItem, usedItemId, usedWithItemId } = event;
  const recoilId = core.ItemIdentifiers.RING_OF_RECOIL;
  const usedIsRecoil = core.ItemDefinition.forId(usedItemId).unNote() === recoilId;
  const otherIsRecoil = core.ItemDefinition.forId(usedWithItemId).unNote() === recoilId;
  if (!usedIsRecoil && !otherIsRecoil) return false;
  const ring = usedIsRecoil ? usedWithItem : usedItem;
  const consumedId = usedIsRecoil ? usedItemId : usedWithItemId;
  const ringId = Number(ring?.getId?.() ?? -1);
  if (ETERNAL_IDS.has(ringId)) {
    event.handled = true;
    player.sendMessage("Your ring needs no charges.");
    return;
  }
  if (!baseByRecoil.has(ringId) && !recoilByBase.has(ringId)) {
    return false;
  }
  event.handled = true;
  if (MAX_CHARGES - charges(ring) < CHARGES_PER_RECOIL) {
    player.sendMessage("Your ring of suffering cannot hold any more charges.");
    return;
  }
  // rsprox 237/01150.txt:596557-596596: with several rings held, "How many rings do you wish to use?", then
  // "You load your ring with 106 rings of recoil. It now has 4,240 recoil charges." One ring loads straight away.
  const held = Number(player.getInventory().getAmount?.(consumedId) ?? 1);
  if (held > 1) {
    player.setEnteredAmountAction?.({ execute: (count) => loadRings(player, ring, consumedId, Math.floor(Number(count) || 0)) });
    player.getPacketSender().sendEnterAmountPrompt("How many rings do you wish to use?");
    return;
  }
  loadRings(player, ring, consumedId, 1);
}

function loadRings(player, ring, consumedId, wanted) {
  const ringId = Number(ring?.getId?.() ?? -1);
  if (!baseByRecoil.has(ringId) && !recoilByBase.has(ringId)) return;
  const held = Number(player.getInventory().getAmount?.(consumedId) ?? 1);
  const goal = infusionGoal();
  const toEternal = goal > 0 ? Math.max(1, goal - infusion(ring)) : Infinity;
  const count = Math.min(wanted, held, Math.floor((MAX_CHARGES - charges(ring)) / CHARGES_PER_RECOIL), toEternal);
  if (count < 1) return;
  player.getInventory().deleteNumber(consumedId, count);
  player.setAttribute(core.CombatFactory.RECOIL_DAMAGE_ATTRIBUTE, 0);
  if (recoilByBase.has(ringId)) {
    ring.setId(recoilByBase.get(ringId));
  }
  setCharges(ring, charges(ring) + count * CHARGES_PER_RECOIL);
  if (goal > 0) ring.setMetaValue(INFUSION_META_KEY, infusion(ring) + count);
  if (goal > 0 && infusion(ring) >= goal) {
    makeEternal(ring);
    refresh(player);
    player.sendMessage(`<col=7f0000>Your ring of suffering has taken in all the recoil it can hold. It is now an ${core.ItemDefinition.forId(ring.getId()).getName()}, and needs no more charges.</col>`);
    return;
  }
  refresh(player);
  player.sendMessage(`You load your ring with ${count.toLocaleString("en-US")} ring${count === 1 ? "" : "s"} of recoil. It now has ${charges(ring).toLocaleString("en-US")} recoil charges.`);
}

function toggleRecoil({ player, item }) {
  const disabled = player.getAttribute?.(DISABLED_ATTRIBUTE) === true;
  player.setAttribute?.(DISABLED_ATTRIBUTE, !disabled);
  // rsprox: "You enable the recoil effect of your ring." / "You disable the recoil effect of your ring."
  player.sendMessage(`You ${disabled ? "enable" : "disable"} the recoil effect of your ring.`);
  void item;
}

/** rsprox 237/01150: inventory op 7 opens chatmenu before a choice changes recoil. */
function recoilSettings({ player, item }) {
  const ringId = item?.getId?.();
  // An eternal ring has no charges to discard: the option toggles the recoil.
  if (ETERNAL_IDS.has(ringId)) {
    toggleRecoil({ player, item });
    return true;
  }
  const owned = () => item?.getId?.() === ringId && recoilIds.has(ringId)
    && (player.getInventory().getItems().includes(item)
      || player.getEquipment().get(core.Equipment.RING_SLOT) === item);
  if (!owned()) return false;
  player.getDialogueManager().startDialogues(new core.DialogueChainBuilder().add(
    new core.OptionDialogue(0, {
      executeOption(option) {
        player.getPacketSender().sendInterfaceRemoval();
        if (!owned()) return;
        if (Number(option) === 1) toggleRecoil({ player, item });
        else if (Number(option) === 2) discharge({ player, item });
      },
    }, "Toggle recoil effect", "Discard recoil charges", "Cancel").setTitle("Select an option"),
  ));
}

function discharge({ player, item }) {
  item.setId(baseByRecoil.get(item.getId()) ?? item.getId());
  setCharges(item, undefined);
  refresh(player);
  player.sendMessage("You discharge the ring of suffering; the stored rings are lost.");
  return true;
}

/** Dismantle (inventory): the ring becomes its uncharged ring of suffering where it is, and an icon piece is added. */
function dismantle({ player, item }) {
  const id = item?.getId?.();
  if ((id !== ETERNAL_SUFFERING && id !== ETERNAL_SUFFERING_I) || !player.getInventory().getItems().includes(item)) return;
  if (player.getInventory().getFreeSlots() < 1) {
    player.sendMessage("You need a free inventory space to dismantle the ring.");
    return;
  }
  const I = core.ItemIdentifiers;
  item.setId(id === ETERNAL_SUFFERING_I ? I.RING_OF_SUFFERING_I_ : I.RING_OF_SUFFERING);
  player.getInventory().add(new core.Item(ICON_PIECE, 1));
  refresh(player);
  player.sendMessage("You draw the Eternal Suffering Icon Piece out of the ring, leaving a ring of suffering.");
}

/** An icon piece on a ring of suffering makes it eternal again; on an Emperor ring, the Emperor's Suffering. */
function setIcon({ player, usedItem, usedWithItem }) {
  const target = usedItem?.getId?.() === ICON_PIECE ? usedWithItem : usedItem;
  const inventory = player.getInventory();
  if (!target || !inventory.getItems().includes(target) || inventory.getAmount(ICON_PIECE) < 1) return;
  const targetId = target.getId();
  const emperor = targetId === core.ItemIdentifiers.EMPEROR_RING;
  if (!emperor && !baseByRecoil.has(targetId) && !recoilByBase.has(targetId)) return;
  inventory.deleteNumber(ICON_PIECE, 1);
  if (emperor) {
    target.setId(EMPERORS_SUFFERING);
  } else {
    makeEternal(target);
  }
  refresh(player);
  player.sendMessage(`You set the Eternal Suffering Icon Piece into the ring, making ${emperor ? "the Emperor's Suffering" : `an ${core.ItemDefinition.forId(target.getId()).getName()}`}.`);
}

function attach(api) {
  pluginApi = api;
  core = api.core;
  const I = core.ItemIdentifiers;
  baseByRecoil = new Map([
    [I.RING_OF_SUFFERING_R_, I.RING_OF_SUFFERING],
    [I.RING_OF_SUFFERING_RI_, I.RING_OF_SUFFERING_I_],
    [I.RING_OF_SUFFERING_RI__3, I.RING_OF_SUFFERING_I__3],
    [I.RING_OF_SUFFERING_RI__5, I.RING_OF_SUFFERING_I__5],
  ]);
  recoilByBase = new Map([...baseByRecoil].map(([recoil, base]) => [base, recoil]));
  recoilIds = new Set(baseByRecoil.keys());
  api.persistAttribute(DISABLED_ATTRIBUTE, false);
  api.onCombatHitResolved(onHitResolved);
  // A boss's scripted blow (CombatFactory.scriptedHitTaken) recoils as a combat hit does.
  api.onCustomEvent("combat:scripted-hit", ({ attacker, target, damage }) => onHitResolved({ attacker, target, hit: { getTotalDamage: () => damage, getHits: () => [damage] } }));
  api.onItemAction("Ring of suffering (r)", { Check: checkCharges, "Recoil settings": recoilSettings, "Recoil Settings": recoilSettings, Discharge: discharge });
  api.onItemAction("Ring of suffering (ri)", { Check: checkCharges, "Recoil settings": recoilSettings, "Recoil Settings": recoilSettings, Discharge: discharge });
  api.onItemOnItem("Ring of recoil", "Ring of suffering", chargeRing);
  api.onItemOnItem("Ring of recoil", "Ring of suffering (i)", chargeRing);
  api.onItemOnItem("Ring of recoil", "Ring of suffering (r)", chargeRing);
  api.onItemOnItem("Ring of recoil", "Ring of suffering (ri)", chargeRing);
  api.onItemOnItem("Ring of recoil", "Eternal Suffering", chargeRing);
  api.onItemOnItem("Ring of recoil", "Eternal Suffering (i)", chargeRing);
  const eternalActions = { Check: checkCharges, "Recoil settings": recoilSettings, Dismantle: dismantle };
  api.onItemAction("Eternal Suffering", eternalActions);
  api.onItemAction("Eternal Suffering (i)", eternalActions);
  api.onItemAction("Emperor's Suffering", { Check: checkCharges, "Recoil settings": recoilSettings });
  for (const ring of ["Ring of suffering", "Ring of suffering (i)", "Ring of suffering (r)", "Ring of suffering (ri)", "Emperor ring"]) {
    api.onItemOnItem("Eternal Suffering Icon Piece", ring, setIcon, { noted: false });
  }
}

module.exports = attach;
module.exports._test = { charges, wornRing, useCharges, onHitResolved, chargeRing, loadRings, discharge, dismantle, setIcon, infusion, MAX_CHARGES, ETERNAL_SUFFERING, ETERNAL_SUFFERING_I, ICON_PIECE, EMPERORS_SUFFERING };
module.exports.ETERNAL_RECOILS_CONFIG = ETERNAL_RECOILS_CONFIG;
