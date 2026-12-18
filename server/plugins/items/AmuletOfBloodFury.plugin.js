// Inventory creation/recharging: https://oldschool.runescape.wiki/w/Transcript:Blood_shard
// Check, the 500-hit countdown and the proc graphic: rsprox captures (docs/blood-fury.md).
// Ours, after Arclight's Emberlight infusion: with `AmuletOfBloodFury:eternalShards` above 0, every charge the amulet
// spends is also kept as infusion (it survives the amulet running dry and turning back into a fury), and once that
// infusion and the charges it holds reach that many shards' worth (10,000 hits a shard) it becomes the Amulet of Eternal Blood Fury (custom item 50007 over 24780),
// which procs the same and needs no charges. Dismantle splits it into the Amulet of fury and an Eternal blood shard
// (custom item 50008 over 24777), which makes any amulet of fury eternal again. Set into an Amulet of the monarchs it
// makes the Amulet of the Blood Monarch (custom item 50016 over 30376), whose heal works for every combat style.
let core;
let pluginApi;
let CombatType, Equipment, Flag, Misc;
let AMULET_OF_FURY_ID, AMULET_OF_BLOOD_FURY_ID, BLOOD_SHARD_ID;

function initialize(api) {
  pluginApi = api;
  core = api.core;
  ({ CombatType, Equipment, Flag, Misc, BonusManager } = core);
  AMULET_OF_FURY_ID = core.ItemIdentifiers.AMULET_OF_FURY;
  AMULET_OF_BLOOD_FURY_ID = core.ItemIdentifiers.AMULET_OF_BLOOD_FURY;
  BLOOD_SHARD_ID = core.ItemIdentifiers.BLOOD_SHARD;
}

const BLOOD_FURY_META_KEY = "blood-fury";
const ETERNAL_BLOOD_FURY_ID = 50007;
const ETERNAL_BLOOD_SHARD_ID = 50008;
const BLOOD_MONARCH_ID = 50016;
const AMULET_OF_THE_MONARCHS_ID = 30376;
const ETERNAL_SHARDS_CONFIG = "AmuletOfBloodFury:eternalShards";
const BLOOD_FURY_CHARGES_PER_SHARD = 10000;
const BLOOD_FURY_MAX_CHARGES = 30000;
/** Live counts the charges down in chat every 500 hits (rsprox rec 481 tick 690: 7,000). */
const BLOOD_FURY_COUNTDOWN_STEP = 500;
/** sanguinesti_staff_heal on the target, the tick of the attack (rsprox rec 481 ticks 273, 279, 327). */
const BLOOD_FURY_PROC_GRAPHIC = 1542;
const BLOOD_FURY_PROC_GRAPHIC_HEIGHT = 92;

/** Ours: with an eternal amulet in the world it holds enough charges to be infused at once. */
function maxCharges() {
  return Math.max(BLOOD_FURY_MAX_CHARGES, infusionGoal());
}

function clampCharges(charges) {
  const value = Number.isFinite(Number(charges))
    ? Math.floor(Number(charges))
    : BLOOD_FURY_CHARGES_PER_SHARD;
  return Math.max(0, Math.min(maxCharges(), value));
}

function bloodFuryCharges(item) {
  if (!item || item.getId() !== AMULET_OF_BLOOD_FURY_ID) {
    return 0;
  }
  return clampCharges(item.getMetaValue?.(BLOOD_FURY_META_KEY)?.charges);
}

/** The hits needed to make the amulet eternal, or 0 when the world has no eternal amulet. */
function infusionGoal() {
  const shards = Number(pluginApi?.getPluginConfig?.(ETERNAL_SHARDS_CONFIG, 0));
  return Number.isInteger(shards) && shards > 0 ? shards * BLOOD_FURY_CHARGES_PER_SHARD : 0;
}

/** The charges spent so far, kept on a blood fury and on the fury it turns back into. */
function bloodFuryInfusion(item) {
  const value = Math.floor(Number(item?.getMetaValue?.(BLOOD_FURY_META_KEY)?.infusion ?? 0));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function writeMeta(item, charges, infusion) {
  const meta = {};
  if (charges > 0) meta.charges = charges;
  if (infusion > 0) meta.infusion = infusion;
  item.setMetaValue(BLOOD_FURY_META_KEY, Object.keys(meta).length ? meta : undefined);
}

function setBloodFuryCharges(item, charges, infusion = bloodFuryInfusion(item)) {
  if (!item) {
    return item;
  }
  const next = clampCharges(charges);
  item.setId(next > 0 ? AMULET_OF_BLOOD_FURY_ID : AMULET_OF_FURY_ID);
  writeMeta(item, next, infusion);
  return item;
}

function makeEternal(item) {
  item.setId(ETERNAL_BLOOD_FURY_ID);
  item.setMetaValue(BLOOD_FURY_META_KEY, undefined);
  return item;
}

/**
 * Ours: the amulet is made eternal once the charges it has spent and the charges it holds reach the
 * goal together; the hits need not all be spent first. True when it was.
 */
function eternalIfInfused(player, item) {
  const goal = infusionGoal();
  if (goal <= 0 || item?.getId?.() !== AMULET_OF_BLOOD_FURY_ID) return false;
  if (bloodFuryInfusion(item) + bloodFuryCharges(item) < goal) return false;
  makeEternal(item);
  refresh(player);
  player.sendMessage("<col=7f0000>Your Amulet of blood fury has drunk its fill. It is now an Amulet of Eternal Blood Fury, and needs no more charges.</col>");
  return true;
}

function getBloodFury(player) {
  const item = player?.getEquipment?.()?.get?.(Equipment.AMULET_SLOT);
  const id = item?.getId?.();
  return id === AMULET_OF_BLOOD_FURY_ID || id === ETERNAL_BLOOD_FURY_ID || id === BLOOD_MONARCH_ID ? item : null;
}

function refresh(player) {
  player.getInventory().refreshItems();
  player.getEquipment().refreshItems();
  player.getUpdateFlag()?.flag?.(Flag.APPEARANCE);
  BonusManager.update(player);
}

function sendChargesMessage(player, item) {
  player.sendMessage(
    `Your Amulet of blood fury will work for ${bloodFuryCharges(item).toLocaleString("en-US")} more hits.`,
  );
  const goal = infusionGoal();
  if (goal > 0) {
    const infusion = Math.min(goal, bloodFuryInfusion(item) + bloodFuryCharges(item));
    player.sendMessage(`Its infusion, with the hits it holds, is ${infusion.toLocaleString("en-US")} / ${goal.toLocaleString("en-US")} hits (${Math.floor((infusion * 100) / goal)}%); when full, it becomes eternal.`);
  }
}

function validIngredients(player, item, id, charges) {
  return player.getInventory().getItems().includes(item) && item.getId() === id &&
    player.getInventory().getAmount(BLOOD_SHARD_ID) > 0 &&
    (id === AMULET_OF_FURY_ID || bloodFuryCharges(item) === charges);
}

function showSuccess(player, text) {
  player.getDialogueManager().startDialogues(new core.DialogueChainBuilder().add(
    new core.ItemStatementDialogue(0, AMULET_OF_BLOOD_FURY_ID, text),
  ));
}

function confirmation(player, title, yes, no, accept, warnings = [], itemId = AMULET_OF_FURY_ID) {
  const chain = new core.DialogueChainBuilder();
  for (const text of warnings) {
    chain.add(new core.DoubleItemStatementDialogue(
      chain.getDialogues().size, itemId, BLOOD_SHARD_ID, text,
    ));
  }
  chain.add(new core.OptionDialogue(chain.getDialogues().size, {
    executeOption(option) {
      player.getDialogueManager().reset();
      if (Number(option) === 1) accept();
    },
  }, yes, no).setTitle(title));
  player.getDialogueManager().startDialogues(chain);
}

function createBloodFury(player, furyItem) {
  if (!validIngredients(player, furyItem, AMULET_OF_FURY_ID)) return;
  confirmation(player, "Are you sure you wish to do this?",
    "Yes, combine the Blood shard with the Amulet of fury.", "No, I'll keep my Blood shard.", () => {
      if (!validIngredients(player, furyItem, AMULET_OF_FURY_ID)) return;
      player.getInventory().deleteNumber(BLOOD_SHARD_ID, 1);
      setBloodFuryCharges(furyItem, BLOOD_FURY_CHARGES_PER_SHARD);
      refresh(player);
      showSuccess(player, "You have successfully created an Amulet of blood fury.");
      eternalIfInfused(player, furyItem);
      // `blood-fury:created` { player, itemId }: a new amulet made (the league task "Create an Amulet
      // of Blood Fury"); a recharge is not one. Not "skills:produced": no skill makes it.
      pluginApi.emitCustomEvent("blood-fury:created", { player, itemId: AMULET_OF_BLOOD_FURY_ID });
    }, [
      "<col=7f0000>Warning!</col> The Amulet of fury will consume your Blood shard to make the Amulet of blood fury and you won't be able to get it back.",
      "The Amulet of blood fury is untradeable.",
    ]);
}

function chargeBloodFury(player, amuletItem) {
  const charges = bloodFuryCharges(amuletItem);
  if (!validIngredients(player, amuletItem, AMULET_OF_BLOOD_FURY_ID, charges)) return;
  const max = maxCharges();
  if (charges >= max) {
    player.sendMessage("Your Amulet of blood fury is already at maximum capacity.");
    return;
  }
  const room = max - charges;
  // Ours: every shard held that still adds charges can go in at once.
  const usable = Math.min(player.getInventory().getAmount(BLOOD_SHARD_ID), Math.ceil(room / BLOOD_FURY_CHARGES_PER_SHARD));

  function recharge(shards) {
    if (!validIngredients(player, amuletItem, AMULET_OF_BLOOD_FURY_ID, charges)) return;
    const used = Math.min(shards, player.getInventory().getAmount(BLOOD_SHARD_ID));
    const added = Math.min(used * BLOOD_FURY_CHARGES_PER_SHARD, room);
    player.getInventory().deleteNumber(BLOOD_SHARD_ID, used);
    setBloodFuryCharges(amuletItem, charges + added);
    refresh(player);
    showSuccess(player, `You have successfully added ${added.toLocaleString("en-US")} hits to your Amulet of blood fury. It will now work for ${(charges + added).toLocaleString("en-US")} more hits.`);
    eternalIfInfused(player, amuletItem);
  }

  function confirmWaste(shards) {
    if (!validIngredients(player, amuletItem, AMULET_OF_BLOOD_FURY_ID, charges)) return;
    if (shards * BLOOD_FURY_CHARGES_PER_SHARD > room) {
      confirmation(player, "Recharge anyway?", "Yes, recharge my Amulet of blood fury.", "No, keep my Blood shard.", () => recharge(shards),
        [`<col=7f0000>Warning!</col> Your Amulet of blood fury is nearly at maximum capacity and will be capped at ${max.toLocaleString("en-US")} hits.`],
        AMULET_OF_BLOOD_FURY_ID);
    } else recharge(shards);
  }

  if (usable > 1) {
    chooseShards(player, usable, () => confirmWaste(usable), () => confirmWaste(1));
    return;
  }
  confirmation(player, "Use the Blood shard to add charges to the amulet?",
    "Yes, recharge my Amulet of blood fury.", "No, keep my Blood shard.", () => confirmWaste(1));
}

/** Ours: with several shards held, all of them (as many as still add charges), one, or none. */
function chooseShards(player, usable, all, one) {
  const chain = new core.DialogueChainBuilder();
  chain.add(new core.OptionDialogue(0, {
    executeOption(option) {
      player.getDialogueManager().reset();
      if (Number(option) === 1) all();
      else if (Number(option) === 2) one();
    },
  }, `Use all ${usable} Blood shards.`, "Use one Blood shard.", "No, keep my Blood shards.").setTitle("Add charges to the amulet?"));
  player.getDialogueManager().startDialogues(chain);
}

function revertBloodFury(player, item) {
  // Reverting gives up the remaining charges, not the infusion already earned.
  setBloodFuryCharges(item, 0);
  refresh(player);
  player.sendMessage("You remove the blood magic from the amulet.");
}

function healFromLandedHit(player, damageTaken) {
  const heal = Math.floor(damageTaken * 0.3);
  if (heal > 0) {
    player.heal(heal);
  }
}

/** Hits that spent a charge on the attack tick, so an impact hook that zeroes one can refund it. */
const chargedHits = new WeakMap();

/** Live shows the proc with the swing, even at full HP (docs/blood-fury.md). */
function showProc(target) {
  target?.performGraphic?.(
    new core.Graphic(BLOOD_FURY_PROC_GRAPHIC, 0, BLOOD_FURY_PROC_GRAPHIC_HEIGHT),
  );
}

/**
 * Runs on the attack's tick ("combat:hit-queued", after protection prayers and damage caps):
 * the charge, the 500-hit countdown, the 20% roll and its graphic all go with the swing, a tick
 * before an NPC's hitsplat (rsprox rec 481 ticks 273/274, 690/691).
 */
function applyBloodFuryEffect(player, target, hit) {
  const amuletItem = getBloodFury(player);
  if (!amuletItem) {
    return;
  }

  const eternal = amuletItem.getId() === ETERNAL_BLOOD_FURY_ID || amuletItem.getId() === BLOOD_MONARCH_ID;
  const startingCharges = eternal ? Infinity : bloodFuryCharges(amuletItem);
  let charges = startingCharges;
  let shown = false;
  for (const resolvedHit of Array.isArray(hit.getHits?.()) ? hit.getHits() : []) {
    const damage = Number(resolvedHit?.getDamage?.() ?? 0);
    if (damage <= 0 || charges <= 0) {
      continue;
    }

    if (eternal) {
      if (Misc.getRandom(4) !== 0) continue;
      if (!shown) showProc(target);
      shown = true;
      resolvedHit.onApplied((damageTaken) => healFromLandedHit(player, damageTaken));
      continue;
    }
    charges -= 1;
    chargedHits.set(resolvedHit, amuletItem);
    if (charges > 0 && charges % BLOOD_FURY_COUNTDOWN_STEP === 0) {
      player.sendMessage(`Your Amulet of blood fury can perform ${charges.toLocaleString("en-US")} more hits.`);
    }
    if (Misc.getRandom(4) !== 0) continue;
    // One graphic per attack: a second proc in a multi-hit swing would only replace it.
    if (!shown) showProc(target);
    shown = true;
    // Heal from the health actually lost when the hitsplat lands, so earlier same-cycle damage
    // and overkill do not count.
    resolvedHit.onApplied((damageTaken) => healFromLandedHit(player, damageTaken));
  }

  if (eternal || charges === startingCharges) {
    return;
  }

  const goal = infusionGoal();
  const infusion = bloodFuryInfusion(amuletItem) + (goal > 0 ? startingCharges - charges : 0);
  setBloodFuryCharges(amuletItem, charges, infusion);
  refresh(player);
  if (eternalIfInfused(player, amuletItem)) return;
  if (charges <= 0) {
    player.sendMessage(goal > 0
      ? "Your amulet of blood fury has run out of charges. Its infusion is preserved."
      : "Your amulet of blood fury has run out of charges.");
  }
}

let BonusManager;

/**
 * "combat:hit-resolved" comes after the impact hooks (wrong-style immunities and the like). A hit
 * they zeroed gives its charge back, as main did by counting only resolved damage. Ours: the
 * proc graphic, already shown with the swing, stays.
 */
function onHitResolved({ hit }) {
  for (const resolvedHit of Array.isArray(hit?.getHits?.()) ? hit.getHits() : []) {
    const amuletItem = chargedHits.get(resolvedHit);
    if (!amuletItem) continue;
    chargedHits.delete(resolvedHit);
    if (Number(resolvedHit.getDamage?.() ?? 0) > 0) continue;
    const player = hit.getAttacker?.()?.getAsPlayer?.();
    // The same worn item, even if this hit's charge was its last and it reverted to a fury.
    if (!player || player.getEquipment?.()?.get?.(Equipment.AMULET_SLOT) !== amuletItem) continue;
    // Made eternal by its last charges: nothing to give back.
    if (amuletItem.getId() === ETERNAL_BLOOD_FURY_ID) continue;
    const infusion = bloodFuryInfusion(amuletItem);
    setBloodFuryCharges(amuletItem, bloodFuryCharges(amuletItem) + 1, infusionGoal() > 0 ? Math.max(0, infusion - 1) : infusion);
    refresh(player);
  }
}

/** The blood fury works for melee only; the Amulet of the Blood Monarch for every style. */
function onHitQueued({ player, target, hit }) {
  const monarch = player?.getEquipment?.()?.get?.(Equipment.AMULET_SLOT)?.getId?.() === BLOOD_MONARCH_ID;
  if (monarch || hit?.getCombatType?.() === CombatType.MELEE) applyBloodFuryEffect(player, target ?? hit.getTarget?.(), hit);
}

function createFromShard({ player, usedItem, usedWithItem }) {
  createBloodFury(player, usedItem.getId() === AMULET_OF_FURY_ID ? usedItem : usedWithItem);
}

function chargeFromShard({ player, usedItem, usedWithItem }) {
  chargeBloodFury(player, usedItem.getId() === AMULET_OF_BLOOD_FURY_ID ? usedItem : usedWithItem);
}

/** Dismantle (inventory): the amulet becomes an Amulet of fury where it is, and an Eternal blood shard is added. */
function dismantle({ player, item }) {
  if (item?.getId?.() !== ETERNAL_BLOOD_FURY_ID || !player.getInventory().getItems().includes(item)) return;
  if (player.getInventory().getFreeSlots() < 1) {
    player.sendMessage("You need a free inventory space to dismantle the amulet.");
    return;
  }
  item.setId(AMULET_OF_FURY_ID);
  item.setMetaValue(BLOOD_FURY_META_KEY, undefined);
  player.getInventory().add(new core.Item(ETERNAL_BLOOD_SHARD_ID, 1));
  refresh(player);
  player.sendMessage("You draw the eternal blood shard out of the amulet, leaving an amulet of fury.");
}

/** An Eternal blood shard on an Amulet of fury: the eternal amulet again, no charges needed. */
function eternalFromShard({ player, usedItem, usedWithItem }) {
  const fury = usedItem.getId() === ETERNAL_BLOOD_SHARD_ID ? usedWithItem : usedItem;
  const shard = fury === usedItem ? usedWithItem : usedItem;
  const inventory = player.getInventory();
  if (fury?.getId?.() !== AMULET_OF_FURY_ID || shard?.getId?.() !== ETERNAL_BLOOD_SHARD_ID ||
    !inventory.getItems().includes(fury) || !inventory.getItems().includes(shard)) return;
  inventory.deleteNumber(ETERNAL_BLOOD_SHARD_ID, 1);
  makeEternal(fury);
  refresh(player);
  player.getDialogueManager().startDialogues(new core.DialogueChainBuilder().add(
    new core.ItemStatementDialogue(0, ETERNAL_BLOOD_FURY_ID, "You set the eternal blood shard into the amulet of fury, making an Amulet of Eternal Blood Fury."),
  ));
}

/** An Eternal blood shard on an Amulet of the monarchs: the Amulet of the Blood Monarch. */
function monarchFromShard({ player, usedItem, usedWithItem }) {
  const amulet = usedItem.getId() === ETERNAL_BLOOD_SHARD_ID ? usedWithItem : usedItem;
  const shard = amulet === usedItem ? usedWithItem : usedItem;
  const inventory = player.getInventory();
  if (amulet?.getId?.() !== AMULET_OF_THE_MONARCHS_ID || shard?.getId?.() !== ETERNAL_BLOOD_SHARD_ID ||
    !inventory.getItems().includes(amulet) || !inventory.getItems().includes(shard)) return;
  inventory.deleteNumber(ETERNAL_BLOOD_SHARD_ID, 1);
  amulet.setId(BLOOD_MONARCH_ID);
  refresh(player);
  player.getDialogueManager().startDialogues(new core.DialogueChainBuilder().add(
    new core.ItemStatementDialogue(0, BLOOD_MONARCH_ID, "You set the eternal blood shard into the amulet of the monarchs, making an Amulet of the Blood Monarch."),
  ));
}

/** Dismantle: the Amulet of the monarchs where it is, and the Eternal blood shard back. */
function dismantleMonarch({ player, item }) {
  if (item?.getId?.() !== BLOOD_MONARCH_ID || !player.getInventory().getItems().includes(item)) return;
  if (player.getInventory().getFreeSlots() < 1) {
    player.sendMessage("You need a free inventory space to dismantle the amulet.");
    return;
  }
  item.setId(AMULET_OF_THE_MONARCHS_ID);
  player.getInventory().add(new core.Item(ETERNAL_BLOOD_SHARD_ID, 1));
  refresh(player);
  player.sendMessage("You draw the eternal blood shard out of the amulet, leaving an amulet of the monarchs.");
}

function eternalShardOnBloodFury({ player }) {
  player.sendMessage("Revert your Amulet of blood fury to an amulet of fury first.");
}

function check({ player, item }) {
  if (item.getId() === AMULET_OF_BLOOD_FURY_ID && eternalIfInfused(player, item)) return;
  if (item.getId() === AMULET_OF_BLOOD_FURY_ID) sendChargesMessage(player, item);
  if (item.getId() === ETERNAL_BLOOD_FURY_ID) player.sendMessage("Your Amulet of Eternal Blood Fury needs no charges.");
}

function revert({ player, item }) {
  if (item.getId() === AMULET_OF_BLOOD_FURY_ID) revertBloodFury(player, item);
}

/**
 * "item:fill-charges" { player, item, handled }: content that hands out the amulet ready to use
 * (the PvP Arena's load-outs) asks for a full one.
 */
function fillCharges(event) {
  const { item } = event;
  if (item?.getId?.() !== AMULET_OF_BLOOD_FURY_ID) return;
  setBloodFuryCharges(item, BLOOD_FURY_MAX_CHARGES);
  event.handled = true;
}

module.exports = {
  name: "AmuletOfBloodFury",
  description: "Amulet of blood fury: made from a Blood shard and amulet of fury, 30,000 charges (or the eternal infusion's goal), heals from damage dealt with its proc graphic, counts down every 500 hits, with Check and Revert; optionally infuses into the Amulet of Eternal Blood Fury, whose shard also makes the Amulet of the Blood Monarch (heals from every style).",
  members: true,
  config: {
    [ETERNAL_SHARDS_CONFIG]: {
      type: "number", label: "Eternal blood fury (shards)", default: 0, min: 0, integer: true,
      help: "0 as in OSRS. Above 0: every charge an Amulet of blood fury spends is kept as infusion (it survives the amulet running dry), and at this many Blood shards' worth (10,000 hits each) the amulet becomes the Amulet of Eternal Blood Fury, which needs no charges.",
    },
  },
  register(api) {
    api.onServerStartup(initialize.bind(null, api));
    api.onItemOnItem("Blood shard", "Amulet of fury", createFromShard, { noted: false });
    api.onItemOnItem("Blood shard", "Amulet of blood fury", chargeFromShard, { noted: false });
    api.onItemAction("Amulet of blood fury", { Check: check, Revert: revert });
    api.onItemAction("Amulet of Eternal Blood Fury", { Check: check, Dismantle: dismantle });
    api.onItemOnItem("Eternal blood shard", "Amulet of fury", eternalFromShard, { noted: false });
    api.onItemOnItem("Eternal blood shard", "Amulet of blood fury", eternalShardOnBloodFury, { noted: false });
    api.onItemOnItem("Eternal blood shard", "Amulet of the monarchs", monarchFromShard, { noted: false });
    api.onItemAction("Amulet of the Blood Monarch", { Dismantle: dismantleMonarch });
    api.onCustomEvent("item:fill-charges", fillCharges);
    api.onCustomEvent("combat:hit-queued", onHitQueued);
    api.onCombatHitResolved(onHitResolved);
  },
};
