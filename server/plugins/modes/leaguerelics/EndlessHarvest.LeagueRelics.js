/**
 * Endless Harvest (https://oldschool.runescape.wiki/w/Endless_Harvest_(Trailblazer_Reloaded_League)),
 * Trailblazer Reloaded's tier 1 relic: what Mining, Woodcutting and Fishing gather is doubled, with
 * the experience of the second resource, and goes straight to the bank (the inventory when the
 * bank is full). It hears the skills' `storage:gather` (with the skill and the resource's XP) and
 * `storage:room`, so a full inventory does not stop the gathering. What an open container (a coal
 * bag) already took stays there; the rest and the extra go to the bank.
 *
 * Demonic Pacts' Endless Harvest (https://oldschool.runescape.wiki/w/Demonic_Pacts_League/Relics,
 * tier 1): the same doubling, the banking only while its toggle is on (the default), and rocks and
 * trees that do not deplete under the relic's owner (`mining:deplete-rock`, `woodcutting:deplete-tree`).
 *
 * A relic heard before this one may have processed the gather (Infernal Gathering, the Echo tools):
 * `request.itemId` is then the product, `request.product` { skill, xp, amount } its XP and how many
 * of it one resource makes (its `also` { skill, xp } a second skill's XP), and `request.consumed` a burnt log. The extra is the same product.
 */
const Common = require("./Common.LeagueRelics");
const Toggles = require("./Toggles.LeagueRelics");

let core;
let effect;
let skills;

function active(player) {
  return Common.effectActive(player, effect);
}

/** Whether the relic's version banks the harvest: always, or while its league's toggle is on (Demonic Pacts'). */
function banks(player) {
  const toggle = effect.bankToggle?.[Common.relicLeague(player, effect.key)];
  return !toggle || Toggles.on(player, toggle);
}

function harvested(skill) {
  if (!skills) skills = new Set(effect.skills.map((name) => core.Skill[name]).filter(Boolean));
  return skills.has(skill);
}

/**
 * Twice the resource: what is left after any open container, and the extra, to the bank when it has
 * room, else the inventory takes what fits. The extra pays its XP only when it was placed.
 */
function gather(request) {
  const { player, itemId, amount, skill, xp } = request;
  if (!harvested(skill) || !active(player)) return;
  // Infernal Gathering burnt the logs, both sets of them: no banking, but the extra log's XP.
  if (request.consumed) {
    if (xp > 0) player.getSkillManager().addExperiences(skill, xp * (effect.multiplier - 1));
    // An Echo axe's burnt logs (Lumberjack): the extra set is burnt too, for its Firemaking XP.
    if (request.product?.xp > 0) player.getSkillManager().addExperiences(request.product.skill, request.product.xp * amount * (effect.multiplier - 1));
    return;
  }
  // A product made several to a resource (Lumberjack's shafts) is banked as that many.
  const per = Math.max(1, request.product?.amount ?? 1);
  const left = Math.max(0, amount - request.stored);
  const extra = amount * (effect.multiplier - 1);
  let placed = 0;
  if (banks(player) && Common.bank(player, itemId, (left + extra) * per)) {
    request.stored = amount;
    placed = extra;
  } else {
    placed = Math.max(0, Math.min(extra, Math.floor((player.getInventory().getAddableAmount(new core.Item(itemId, (left + extra) * per)) - left * per) / per)));
    if (placed > 0) player.getInventory().adds(itemId, placed * per);
  }
  if (placed > 0 && xp > 0) player.getSkillManager().addExperiences(skill, (xp * placed) / amount);
  // What Infernal Gathering made of it (the bar, the cooked fish) pays its own XP for the extra too.
  if (placed > 0 && request.product?.xp > 0) player.getSkillManager().addExperiences(request.product.skill, request.product.xp * placed);
  // A second skill the same resource paid (an Echo axe burning and fletching: the Firemaking XP).
  const also = request.product?.also;
  if (placed > 0 && also?.xp > 0) player.getSkillManager().addExperiences(also.skill, also.xp * placed);
}

/**
 * `gathering:carried-catch` (Tempoross's harpoonfish, the Gauntlet's ore, bark, fish and linum; `harvest`
 * covers a skill the relic otherwise doesn't): the doubled catch, kept in the inventory where it
 * fits, never banked, with the extra's XP.
 */
function carriedCatch({ player, skill, itemId, amount, xp, harvest }) {
  if (!(harvest || harvested(skill)) || !active(player)) return;
  const extra = amount * (effect.multiplier - 1);
  const placed = Math.max(0, Math.min(extra, player.getInventory().getAddableAmount(new core.Item(itemId, extra))));
  if (placed <= 0) return;
  player.getInventory().adds(itemId, placed);
  if (xp > 0) player.getSkillManager().addExperiences(skill, (xp * placed) / amount);
}

/** `storage:room`: the bank's room counts for the relic's own skills, so a full inventory keeps gathering. */
function room(request) {
  if (!request.room && harvested(request.skill) && active(request.player) && banks(request.player) && Common.bankHasRoom(request.player, request.itemId)) request.room = true;
}

/**
 * A rock or tree stands while a character of an endless league (Demonic Pacts) gathers from it,
 * or a Grid Master character whose custom grid gave that league's version of the relic.
 */
function endless(request) {
  if (request.handled || !active(request.player)) return;
  if (effect.endlessLeagues.includes(Common.relicLeague(request.player, effect.key))) request.handled = true;
}

/**
 * `gathering:deplete-node` { player, skill, harvest }: a node of another gatherer (the Gauntlet's) stands,
 * for the relic's skills, or any skill when `harvest` says the relic covers it (the Gauntlet's linum).
 */
function endlessNode(request) {
  if (request.harvest || harvested(request.skill)) endless(request);
}

module.exports = function attach(api) {
  core = api.core;
  effect = Common.data.effects.endlessHarvest;
  api.onCustomEvent("storage:gather", gather);
  api.onCustomEvent("storage:room", room);
  api.onCustomEvent("gathering:carried-catch", carriedCatch);
  api.onCustomEvent("mining:deplete-rock", endless);
  api.onCustomEvent("woodcutting:deplete-tree", endless);
  api.onCustomEvent("fishing:continue", endless);
  api.onCustomEvent("gathering:deplete-node", endlessNode);
};
