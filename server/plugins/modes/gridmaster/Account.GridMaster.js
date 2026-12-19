/**
 * A Grid Master character (Wiki): a new one starts in Lumbridge with Tutorial Island's items and a
 * Dramen staff; it is an Ironman for good, has the mode's quests completed (no experience, no
 * items; every quest with the custom grid's `allQuests`) at every login, with the custom grid's
 * `autoComplete` diary and combat achievement tiers, and gains experience at 5x plus whatever its claimed rewards add.
 */
const Common = require("./Common.GridMaster");
const Grid = require("./Grid.GridMaster");
const Data = require("./Data.GridMaster");

const { DATA } = Common;
/** The task engine's catalog of the tiles (leaguetasks/Common GRID_TYPE). */
const TASKS_TYPE = 1001;

function start(player) {
  const { Location } = Common.core;
  player.moveTo(new Location(DATA.start.x, DATA.start.y, DATA.start.z));
  startingLevels(player);
  const all = Data.readCustom()?.allQuests === true;
  player.sendMessage(all ? Common.message("allQuestsCompleted", { count: Data.startQuests().length }) : DATA.questsCompletedLine);
}

/** A new character's levels above 1: Herblore 3, as live's first login (rsprox 3275). */
function startingLevels(player) {
  const { Skill } = Common.core;
  const SkillManager = Common.api.getSkillManager();
  const skills = player.getSkillManager();
  for (const [name, level] of Object.entries(DATA.startingLevels)) {
    skills.setExperiences(Skill[name], SkillManager.getExperienceForLevel(level), false);
    skills.setMaxLevels(Skill[name], level, false);
    skills.setCurrentLevels(Skill[name], level, true);
  }
}

function ironman(player) {
  const query = { player };
  Common.api.emitCustomEvent("ironman:mode", query);
  // Unanswered without the Ironman plugin.
  if (query.mode === undefined || query.mode === DATA.ironmanMode) return;
  Common.api.emitCustomEvent("ironman:set-mode", { player, mode: DATA.ironmanMode, handled: false });
}

function login({ player, isNewAccount }) {
  if (!Common.isPlaying(player)) return;
  if (isNewAccount) {
    start(player);
  }
  Grid.beginTutorial(player, isNewAccount);
  Grid.resetChangedTiles(player);
  ironman(player);
  // The mode's start quests, or with the custom grid's `allQuests` every quest the server has. A
  // quest that only completes after another (The Enchanted Key after Making History, Elemental
  // Workshop II after I) may come first in the server's list, so the whole list goes round twice;
  // the second round skips every quest already done.
  const quests = Data.startQuests();
  const rounds = quests.length > DATA.startQuests.length ? 2 : 1;
  for (let round = 0; round < rounds; round++) {
    Common.api.emitCustomEvent("league:complete-quests", { player, quests, items: false, announce: false });
  }
  // The custom grid's `autoComplete`: diary and combat achievement tiers done at every login (silently;
  // their rewards are claimed as usual). Before the grid's sync, so tiles they meet count.
  const auto = Data.autoComplete();
  if (auto.diaryTiers.length) Common.api.emitCustomEvent("diary:complete-tiers", { player, tiers: auto.diaryTiers });
  if (auto.combatTiers.length) Common.api.emitCustomEvent("combat-achievements:complete-tiers", { player, tiers: auto.combatTiers });
  Grid.sync(player);
  // The task engine's login checks: tiles the character already meets (levels, quests, worn items).
  Common.api.emitCustomEvent("tasks:login", { player, league: TASKS_TYPE });
}

function refuseModeChange(change) {
  if (!Common.isPlaying(change?.player)) return;
  change.allowed = false;
  change.reason = Common.message("ironmanLocked");
}

/** The custom grid's combat experience rate (Data.combatXp), read once. */
const combat = Data.combatXp();

/** The mode's rate on every experience gain, on top of the world's own; combat skills take the custom grid's rate on top. */
function experienceRate(event) {
  if (!Common.isPlaying(event.player)) return;
  event.multiplier *= Grid.xpMultiplier(event.player);
  if (combat.multiplier !== 1 && combat.skills.some((name) => Common.core.Skill[name] === event.skill)) event.multiplier *= combat.multiplier;
}

/** Run energy is never drained (the Wiki; the leagues' first relic tier does the same). */
function runEnergyDrain(entity, amount) {
  return entity?.isPlayer?.() && Common.isPlaying(entity) ? 0 : amount;
}

module.exports = function attach(api) {
  api.registerRunEnergyDrainModifier(runEnergyDrain);
  api.onPlayerLogin(login);
  api.onCustomEvent("ironman:change-mode", refuseModeChange);
  api.onCanGainExperience(experienceRate);
};
