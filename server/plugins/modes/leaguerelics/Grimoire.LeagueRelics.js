/**
 * Grimoire (https://oldschool.runescape.wiki/w/Grimoire_(Raging_Echoes_League)), Raging Echoes'
 * tier 7 relic: every spell's area, quest or diary requirement is lifted (`magic:spell-unlocked`:
 * here, the Mage Arena's god spells outside the arena without their 100 casts). The Prayer level
 * itself still counts (Wiki), and this server gates no prayer by quest. The Arcane
 * grimoire's spellbook swap is the item's own plugin. Its choice prompt, previous-book
 * check, and main-character refusal are our wording.
 *
 * Demonic Pacts' Grimoire (tier 6) is the same, and also unlocks every prayer whatever its quest
 * or unlock (`prayer:unlocks-bypass`, for the effect's `prayersLeagues`); its Arcane grimoire comes
 * from the cache's relic struct. It also opens the Arceuus spellbook without speaking to Tyss
 * (core SpellbookLocks; the cache proc `arceuus_spellbook_unlocked` names this relic's struct 1132).
 *
 * Grid Master's Grimoire (https://oldschool.runescape.wiki/w/Grimoire_(Grid_Master)) gives "access
 * to all Prayers and spells", with the Prayer level still needed (`gridPrayers`). Ours: that takes
 * in the Royal Titans' Deadeye and Mystic Vigour (the bypass shows them, PrayerUnlocks) and the
 * Fractured Archive's Zeal in Piety's place (`prayer:zeal-replaces-piety`, varbit prayer_zeal_unlocked), only once the
 * player has Zeal's 84 Prayer: below it Piety stays usable.
 */
const Common = require("./Common.LeagueRelics");

let effect;

function unlocked(request) {
  if (Common.effectActive(request.player, effect)) request.unlocked = true;
}

const ZEAL_UNLOCKED_VARBIT = 16578; // prayer_zeal_unlocked

/** Whether this character's Grimoire hands out the prayers: Demonic Pacts', or Grid Master's. */
function givesPrayers(player) {
  const version = effect.prayersLeagues?.includes(Common.effectLeague(player))
    || (effect.gridPrayers === true && Common.leagueOf(player) === null && Common.gridPerks(player) !== null);
  return version && Common.effectActive(player, effect);
}

function prayersUnlocked(request) {
  if (givesPrayers(request.player)) request.bypass = true;
}

/** Zeal's own Prayer level (PrayerData.ZEAL). */
const ZEAL_LEVEL = 84;

/** Whether the player could pray Zeal: below its level the slot stays Piety, so unlocking it never takes Piety away. */
function canPrayZeal(player) {
  const { Skill } = Common.api?.core ?? {};
  const skills = player.getSkillManager?.();
  if (!Skill || !skills) return true;
  return skills.getMaxLevel(Skill.PRAYER) >= ZEAL_LEVEL;
}

/** Grid Master's Grimoire: Zeal in Piety's place (ours), once the player has Zeal's Prayer level. */
function zealUnlocked(request) {
  if (effect.gridPrayers === true && Common.leagueOf(request.player) === null && givesPrayers(request.player)
    && canPrayZeal(request.player)) request.replaces = true;
}

/** Reaching Zeal's level swaps the slot over from Piety. */
function zealAtLevel({ player, skill, oldLevel, newLevel }) {
  const { Skill } = Common.api?.core ?? {};
  if (!Skill || skill !== Skill.PRAYER || oldLevel >= ZEAL_LEVEL || newLevel < ZEAL_LEVEL) return;
  if (effect.gridPrayers === true && Common.leagueOf(player) === null && givesPrayers(player)) sendZeal(player);
}

function sendZeal(player) {
  const PrayerHandler = Common.api?.core?.PrayerHandler;
  if (!PrayerHandler?.zealReplacesPiety) return;
  player.getPacketSender().sendVarbit(ZEAL_UNLOCKED_VARBIT, PrayerHandler.zealReplacesPiety(player) ? 1 : 0);
}

/**
 * Choosing the relic (or a relic reset) changes what the prayer book may show: live sends the
 * Knight Waves state and the three scroll flags with the relic's message (capture 237/01107).
 */
function arceuusUnlocked(request) {
  if (effect.arceuusLeagues?.includes(Common.effectLeague(request.player)) && Common.effectActive(request.player, effect)) request.unlocked = true;
}

function syncPrayerBook({ player, relic }) {
  if (relic !== undefined && ![effect.key, ...(effect.aliases ?? [])].includes(relic)) return;
  const grid = effect.gridPrayers === true && Common.leagueOf(player) === null && Common.gridPerks(player) !== null;
  if (!grid && !effect.prayersLeagues?.includes(Common.effectLeague(player))) return;
  Common.api.emitCustomEvent("prayer:sync-unlocks", { player });
  if (grid) sendZeal(player);
}

/** A Grid Master character's book at login, after its claimed perks are known. */
function syncAtLogin({ player }) {
  if (effect.gridPrayers === true && Common.leagueOf(player) === null && givesPrayers(player)) syncPrayerBook({ player });
}

module.exports = function attach(api) {
  effect = Common.data.effects.grimoire;
  api.onCustomEvent("magic:spell-unlocked", unlocked);
  api.onCustomEvent("prayer:unlocks-bypass", prayersUnlocked);
  api.onCustomEvent("prayer:zeal-replaces-piety", zealUnlocked);
  api.onPlayerLevelUp(zealAtLevel);
  api.onPlayerLogin(syncAtLogin);
  api.onCustomEvent(api.core.SpellbookLocks.ARCEUUS_UNLOCK_QUERY_EVENT, arceuusUnlocked);
  api.onCustomEvent("league:relic-unlocked", syncPrayerBook);
  api.onCustomEvent("league:relics-reset", syncPrayerBook);
};
module.exports._test = { givesPrayers, zealUnlocked, zealAtLevel, ZEAL_LEVEL };
