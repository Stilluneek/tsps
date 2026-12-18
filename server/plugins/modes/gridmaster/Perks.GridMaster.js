/**
 * The perks with no league relic of the same name (the rest: modes/leaguerelics), each as its Wiki
 * page puts it; numbers in data `perks`:
 *  - Bottomless Brew: a drunk potion keeps its dose, but not a beverage (registerDrink) or one on the Wiki's exception list
 *  - Exposure: a special attack's hit has a chance to deal more damage
 *  - Minimum Potential: a melee, ranged or magic hit that lands deals at least 5
 *  - Rune Saviour: spells need no runes; powered staves and tomes keep their charges
 *  - Spiky Aura: a share of the damage taken is reflected, besides any other recoil
 *  - The Thorns set (the custom grid's Inferno and TzTok-Jad tiles), after Demonic Pacts' Thorns pacts
 *    (modes/leaguepacts Melee), its bonuses by the pieces owned, whichever tiles gave them: one -
 *    every hitsplat of an NPC's attack, a 0 too, hits the attacker back for 3; two - plus 1% of the
 *    wearer's total defence bonuses (stab, slash, crush, magic and ranged added up, rounded down);
 *    three - a second hit of half that (rounded down); four - the scaling is 2% (ours). A worn recoil ring and worn echo boots count
 *    one piece each (data `thorns.worn`), and so does a shield (or a wielded bulwark), a Fire cape or
 *    an Infernal cape: one piece between them however many are worn (user's choice).
 *    A recoil effect (recoil or suffering ring, echo boots) fires as usual but deals the first Thorns hit (`combat:recoil-damage`). As the pact's, it counts as the wearer's damage and gives
 *    melee XP, and a monster immune to recoil or fought off a Slayer task it needs takes none.
 *  - Poison Immunity (the custom grid's Zulrah tile): poison, venom and disease never take (`combat:status-apply`),
 *    nor do the poison, acid and venom floor hazards hurt (its "poison-floor" kind, combat/PoisonFloor).
 * Guardian (the guardian horn) is not built: the cache has no horn.
 *
 * `::autobank` flips Demonic Pacts' Endless Harvest banking (its relic toggle, modes/leaguerelics
 * Toggles) for a character whose custom grid gave that version; any other gets a line saying so.
 */
const Common = require("./Common.GridMaster");
const Grid = require("./Grid.GridMaster");

const { perks } = Common.DATA;

function has(player, key) {
  return Common.isPlaying(player) && Grid.claimedRewards(player).some((reward) => (reward.relics ?? []).some((relic) => relic.key === key));
}

/** `potions:dose`: asked before a dose is taken from the potion. */
function keepDose(dose) {
  if (dose.beverage || !has(dose.player, "bottomless-brew") || perks.bottomlessBrew.consumed.some((name) => dose.name.toLowerCase().startsWith(name))) return;
  dose.keep = true;
  dose.keptLine = Common.message("potionKept");
}

/** `combat:hit-rolled`: the damage roll, before defences. A miss is zeroed after this. */
function rolled(event) {
  const { attacker } = event;
  if (!attacker?.isPlayer?.() || !(event.maximum > 0)) return;
  const { exposure, minimumPotential } = perks;
  if (attacker.isSpecialActivated() && has(attacker, "exposure") && Math.random() < exposure.chance) {
    event.damage = Math.floor(event.damage * exposure.damageMultiplier);
  }
  if (event.damage < minimumPotential.damage && has(attacker, "minimum-potential")) event.damage = minimumPotential.damage;
}

/** Claimed rewards whose item a Gauntlet run starts with (ours, as Leagues let relic tools in). */
const GAUNTLET_REWARDS = ["Corrupted Shark"];

/** `gauntlet:starting-kit`: a claimed Corrupted Shark comes into the run, carried in or not. */
function gauntletKit({ player }) {
  if (!Common.isPlaying(player)) return;
  const inventory = player.getInventory();
  for (const reward of Grid.claimedRewards(player)) {
    if (!GAUNTLET_REWARDS.includes(reward.name)) continue;
    const id = reward.objects?.[0];
    if (!Number.isInteger(id) || inventory.contains(id)) continue;
    inventory.adds(id, 1);
  }
  inventory.refreshItems();
}

/** `hunter:rumour-choice`: Hunter Rumour Choice (ours) picks the rumour from the eligible ones. */
function rumourChoice(request) {
  if (has(request?.player, "hunter-rumour-choice")) request.choose = true;
}

/** `dt2:orb-free`: Orb Free Awakened Bosses (ours) awakens the Desert Treasure II bosses without the orb. */
function orbFree(request) {
  if (has(request?.player, "orb-free-awakened-bosses")) request.free = true;
}

function noRunes(event) {
  if (!has(event.player, "rune-saviour")) return;
  const name = Common.core.ItemDefinition.forId(event.runeId)?.getName?.() ?? "";
  if (/rune$/i.test(name)) event.bypass = true;
}

/** `combat:consume-charge` from a powered staff (`magic`), and `magic:tome-charge`. */
function keepCharge(request) {
  if (request.magic && has(request.player, "rune-saviour")) request.skip = true;
}

function reflect({ attacker, target, hit }) {
  if (!target?.isPlayer?.() || !attacker || attacker === target || !has(target, "spiky-aura")) return;
  const { HitDamage, HitMask, CombatFactory } = Common.core;
  // ponytail: "at least 25%" rounded up; live's rounding is unrecorded.
  const damage = Math.ceil(Number(hit?.getTotalDamage?.() ?? 0) * perks.spikyAura.share);
  if (damage <= 0 || !CombatFactory.canReceiveRecoil(attacker)) return;
  attacker.getCombat().getHitQueue().addPendingDamage([new HitDamage(damage, HitMask.RED).markReflected().setSource(target)]);
}

/** Demonic Pacts' Endless Harvest bank toggle (the cache's toggle row). */
const AUTOBANK_TOGGLE = "league_relic_endless_harvest_toggle_bank";
/** The league whose Endless Harvest has the toggle. */
const DEMONIC_PACTS = 6;

/** ::autobank: the toggle, as the Demonic Pacts relic screen flips it. */
function autobank({ player }) {
  if (!Common.isPlaying(player)) return false;
  const query = { player, relic: "endless-harvest", league: null };
  Common.api.emitCustomEvent("gridmaster:relic-league", query);
  if (!has(player, "endless-harvest") || query.league !== DEMONIC_PACTS) {
    player.sendMessage("You need Endless Harvest from the grid to toggle its auto-banking.");
    return true;
  }
  Common.api.emitCustomEvent("league:flip-toggle", { player, row: AUTOBANK_TOGGLE });
  return true;
}

const POISON_KINDS = new Set(["poison", "venom", "disease", "poison-floor"]);

/** `combat:status-apply`: Poison Immunity refuses poison, venom, disease and the poison floor hazards. */
function poisonImmunity(status) {
  if (POISON_KINDS.has(status.kind) && status.target?.isPlayer?.() && has(status.target, "poison-immunity")) status.allow = false;
}

/**
 * `combat:status-apply`: Dragonfire Immunity refuses dragonfire, which DragonfireProtection then treats as a super
 * antifire's full protection.
 */
function dragonfireImmunity(status) {
  if (status.kind === "dragonfire" && status.target?.isPlayer?.() && has(status.target, "dragonfire-immunity")) status.allow = false;
}

/** Whether the wearer has Thorns' gear on: a shield (or a wielded bulwark), or one of its capes. */
function wearsThornsGear(player) {
  const { Equipment, ItemDefinition } = Common.core;
  if (!Equipment || !player?.getEquipment) return false;
  const nameIn = (slot) => {
    const item = player.getEquipment?.()?.get?.(slot);
    return item ? ItemDefinition.forId(item.getId())?.getName?.() ?? null : null;
  };
  const { capes, shieldName, bulwarkName } = perks.thorns;
  const cape = nameIn(Equipment.CAPE_SLOT);
  if (cape != null && capes.includes(cape)) return true;
  const shield = nameIn(Equipment.SHIELD_SLOT);
  if (shield != null && new RegExp(shieldName, "i").test(shield)) return true;
  const weapon = nameIn(Equipment.WEAPON_SLOT);
  return weapon != null && new RegExp(bulwarkName, "i").test(weapon);
}

/** Thorns' XP, as the pact's: 4 a point in the melee style's skills (Attack off a melee style), 4/3 in Hitpoints. */
function thornsExperience(player, attacker, damage) {
  const { Skill, CombatType } = Common.core;
  const rate = 4 * (attacker.getCombatXpMultiplier?.() ?? 1);
  const style = player.getCombat().getAutocastSpell?.() == null ? player.getFightType?.()?.getStyle?.()?.skill?.(CombatType.MELEE) : null;
  const indices = style?.length ? style : [Skill.ATTACK.getIndex()];
  const skills = player.getSkillManager();
  for (const index of indices) skills.addExperience(Skill.values()[index], (damage * rate) / indices.length, true);
  skills.addExperience(Skill.HITPOINTS, (damage * rate) / 3, true);
}

/** Thorns' pieces worn (data `thorns.worn`): a recoil ring, echo boots, one each. */
function wornThornsPieces(player) {
  const { Equipment, ItemDefinition } = Common.core;
  let pieces = 0;
  for (const [slot, pattern] of Object.entries(perks.thorns.worn ?? {})) {
    const item = player.getEquipment?.()?.get?.(Equipment[slot]);
    const name = item && item.getId() >= 0 ? ItemDefinition.forId(item.getId())?.getName?.() : null;
    if (name && new RegExp(pattern, "i").test(name)) pieces++;
  }
  return pieces;
}

/**
 * The Thorns set's pieces: one claimed reward's each, in any order, one for each piece worn, and one
 * for a shield or Thorns cape (both together still one).
 */
function thornsPieces(player) {
  if (!Common.isPlaying(player)) return 0;
  const claimed = Grid.claimedRewards(player).filter((reward) => (reward.relics ?? []).some((relic) => relic.key === "thorns-set")).length;
  return claimed + wornThornsPieces(player) + (wearsThornsGear(player) ? 1 : 0);
}

/**
 * The set's hits for a wearer: 3, + 1% of the total defence bonuses with two pieces, then half that with three;
 * four (ours, user's choice) make the scaling 2%.
 */
function thornsHits(player) {
  const { damage, defencePercent: base = 0, fourPieceDefencePercent, secondHitPercent = 0 } = perks.thorns;
  const pieces = thornsPieces(player);
  const defencePercent = pieces >= 4 && fourPieceDefencePercent !== undefined ? fourPieceDefencePercent : base;
  const defence = pieces >= 2
    ? (player.getBonusManager?.()?.getDefenceBonus?.() ?? []).reduce((sum, bonus) => sum + (Number(bonus) || 0), 0)
    : 0;
  const first = damage + Math.max(0, Math.floor((defence * defencePercent) / 100));
  const second = pieces >= 3 ? Math.floor((first * secondHitPercent) / 100) : 0;
  return second > 0 ? [first, second] : [first];
}

/**
 * `combat:recoil-damage`: ours (user's choice), with the Thorns set a recoil effect (a recoil or suffering ring,
 * echo boots) still fires on its own trigger, but deals the set's Thorns hit (3, + 1% of the defence bonuses
 * with two pieces) in place of its own amount.
 */
function recoilAsThorns(request) {
  const player = request?.player;
  if (!player?.isPlayer?.() || thornsPieces(player) < 1) return;
  request.damage = thornsHits(player)[0];
}

/** `combat:hit-resolved`: Thorns, once for each hitsplat of an NPC's attack on the wearer. */
function thorns({ attacker, target, hit }) {
  if (!target?.isPlayer?.() || !attacker?.isNpc?.() || thornsPieces(target) < 1) return;
  const { HitDamage, HitMask, CombatFactory } = Common.core;
  if (!CombatFactory.canReceiveRecoil(attacker)) return;
  const request = { player: target, npc: attacker, refused: false };
  Common.api.emitCustomEvent("slayer:task-only", request);
  if (request.refused) return;
  const hits = thornsHits(target);
  const splats = Math.max(1, hit?.getHits?.()?.length ?? 1);
  let remaining = attacker.getHitpoints() - (attacker.getCombat().getHitQueue().getQueuedDamage?.() ?? 0);
  for (let i = 0; i < splats && remaining > 0; i++) {
    for (const damage of hits) {
      if (remaining <= 0) break;
      const thorn = new HitDamage(damage, HitMask.RED).markReflected().setRolledMaximum(damage).markCreditsSource().setSource(target);
      attacker.getCombat().getHitQueue().addPendingDamage([thorn]);
      const counted = Math.min(damage, remaining);
      remaining -= counted;
      thornsExperience(target, attacker, counted);
    }
  }
}

module.exports = function attach(api) {
  api.registerCommand("autobank", autobank, api.core.PlayerRights.NONE, "Toggles Endless Harvest's auto-banking.");
  api.onCustomEvent("potions:dose", keepDose);
  api.onCustomEvent("combat:hit-rolled", rolled);
  api.onCustomEvent("dt2:orb-free", orbFree);
  api.onCustomEvent("hunter:rumour-choice", rumourChoice);
  api.onCustomEvent("gauntlet:starting-kit", gauntletKit);
  api.onSpellRuneBypass(noRunes);
  api.onCustomEvent("combat:consume-charge", keepCharge);
  api.onCustomEvent("magic:tome-charge", keepCharge);
  api.onCombatHitResolved(reflect);
  api.onCombatHitResolved(thorns);
  api.onCustomEvent("combat:recoil-damage", recoilAsThorns);
  // A boss's scripted blow (CombatFactory.scriptedHitTaken, Sol Heredit's attacks): Spiky Aura and Thorns answer it too.
  api.onCustomEvent("combat:scripted-hit", ({ attacker, target, damage }) => {
    const hit = { getTotalDamage: () => damage, getHits: () => [damage] };
    reflect({ attacker, target, hit });
    thorns({ attacker, target, hit });
  });
  api.onCustomEvent("combat:status-apply", poisonImmunity);
  api.onCustomEvent("combat:status-apply", dragonfireImmunity);
};

Object.assign(module.exports, { autobank, keepDose, rolled, orbFree, gauntletKit, rumourChoice, noRunes, keepCharge, reflect, thorns, thornsHits, recoilAsThorns, poisonImmunity, dragonfireImmunity, thornsPieces, wearsThornsGear });
