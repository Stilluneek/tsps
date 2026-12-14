/**
 * The perks with no league relic of the same name (the rest: modes/leaguerelics), each as its Wiki
 * page puts it; numbers in data `perks`:
 *  - Bottomless Brew: a drunk potion keeps its dose, but not a beverage (registerDrink) or one on the Wiki's exception list
 *  - Exposure: a special attack's hit has a chance to deal more damage
 *  - Minimum Potential: a melee, ranged or magic hit that lands deals at least 5
 *  - Rune Saviour: spells need no runes; powered staves and tomes keep their charges
 *  - Spiky Aura: a share of the damage taken is reflected, besides any other recoil
 *  - Infernal Thorns (the custom grid's): while an Infernal cape is worn, every hitsplat of an NPC's
 *    attack, a 0 too, hits the attacker back for 3 + 1% of the wearer's total defence bonuses (stab,
 *    slash, crush, magic and ranged added up, rounded down), then a second hit of half that (rounded
 *    down), after Demonic Pacts' Thorns (modes/leaguepacts Melee) with the cape in place of the shield. As there, it counts as the wearer's damage and gives
 *    melee XP, and a monster immune to recoil or fought off a Slayer task it needs takes none.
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

/** Whether the cape slot holds one of the capes Infernal Thorns names. */
function wearsInfernalCape(player) {
  const { Equipment, ItemDefinition } = Common.core;
  const cape = player.getEquipment?.()?.get?.(Equipment.CAPE_SLOT);
  const name = cape ? ItemDefinition.forId(cape.getId())?.getName?.() : null;
  return name != null && perks.infernalThorns.capes.includes(name);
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

/** Infernal Thorns' two hits: 3 + 1% of the total defence bonuses, then half of that. */
function thornsHits(player) {
  const { damage, defencePercent = 0, secondHitPercent = 0 } = perks.infernalThorns;
  const defence = (player.getBonusManager?.()?.getDefenceBonus?.() ?? []).reduce((sum, bonus) => sum + (Number(bonus) || 0), 0);
  const first = damage + Math.max(0, Math.floor((defence * defencePercent) / 100));
  const second = Math.floor((first * secondHitPercent) / 100);
  return second > 0 ? [first, second] : [first];
}

/** `combat:hit-resolved`: Infernal Thorns, once for each hitsplat of an NPC's attack on the wearer. */
function infernalThorns({ attacker, target, hit }) {
  if (!target?.isPlayer?.() || !attacker?.isNpc?.() || !has(target, "infernal-thorns") || !wearsInfernalCape(target)) return;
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
  api.onCombatHitResolved(infernalThorns);
};

Object.assign(module.exports, { autobank, keepDose, rolled, orbFree, gauntletKit, rumourChoice, noRunes, keepCharge, reflect, infernalThorns, thornsHits, wearsInfernalCape });
