/**
 * Minion (https://oldschool.runescape.wiki/w/Minion_(Demonic_Pacts_League)), Demonic Pacts' tier 8
 * relic: the Minion whistle's Blow summons the minion beside its owner for 30 minutes, with the
 * melee spawn the recordings show; Banish sends it away. It follows its owner and fights the NPC
 * its owner fights (or, with none, the NPC fighting its owner), never a player or the Gemstone
 * Crab (Wiki; the Wiki spares Yama too, which this server's minion fights),
 * every 3 ticks (1.8 s) in the style the target is weakest to (the lowest of its melee, ranged and
 * magic defence rolls; a change of style shows the style's spotanim and turns it into that style's
 * imp), with an
 * attack roll of 45,000 against the target's defence roll for that style, hitting 3 up to 10 plus
 * 2 for each unique Zamorak item fed to the whistle (up to five, used on it unnoted; the Wiki's
 * list, by the items' own ids). Hits count as its owner's, as a thrall's do. The varbit
 * league_guardian_active runs the client's 30-minute buff timer against map_clock.
 *
 * Live dresses the cache's league_guardian in each style's body models and bas, server-only
 * columns; the cache's debug_thrall_imp_* NPCs carry exactly those looks, so the minion is the
 * melee imp, transformed to the style's (data/league-minion.json). Each style's attack,
 * projectile and change spotanim are as the Leagues VI recordings show other players' minions.
 * The pursuit is the Arceuus thralls' (core ArceuusThralls), with their reach: 1 tile in melee,
 * 6 at range (ours: the minion's reach is in no source).
 *
 * The whistle's Rules (its subops) set the cache's league_guardian_* varbits and the loot value
 * varp, saved and sent at login: Area of effect, Follow (off: the minion waits where it is between
 * fights, unless its owner goes too far), and Looting (items, noted, a minimum value). Check says
 * the time left. No recording of Rules or Check, so their lines are ours.
 *
 * Area of effect (ours, as no source gives its reach: the recordings show up to five targets 0 to
 * 7 tiles apart): with the rule on, in multi-combat, its ranged and magic attacks also hit up to
 * four other NPCs within 3 tiles of the target, and its melee cleaves those within a tile, each
 * its own roll, as the Guardian relic's do.
 * Looting (ours, as nothing records where the loot goes): while it is out, with Pick up items on,
 * its owner's kills' drops worth at least the minimum value go into the pack, noted with Pick up
 * noted on; what does not fit lands on the floor noted.
 * Demonic bosses (ours): +1 to its min and max hit for each demonic boss whose collection log
 * page its owner has completed (data/league-minion.json `demonicBosses`); Check says its hits.
 *
 * Not here: its other messages (no recording of the whistle in use on a Demonic Pacts world;
 * Grid Master's guardian lines name another relic).
 */
const Common = require("./Common.LeagueRelics");
const Teleports = require("./Teleports.LeagueRelics");
const DATA = require("../data/league-minion.json");
/** The player attribute the world reads for an owner's summon (World.ownedFollowers). */
const SUMMON_ATTRIBUTE = "summons:current";

const ITEMS_ATTRIBUTE = "league:minion-items";
/** The Rules' settings: each a varbit's 'disabled' flag (0 on), and the loot value. */
const AOE_DISABLED_ATTRIBUTE = "league:minion-aoe-disabled";
const FOLLOW_DISABLED_ATTRIBUTE = "league:minion-follow-disabled";
const ITEMS_DISABLED_ATTRIBUTE = "league:minion-pickup-items-disabled";
const NOTED_DISABLED_ATTRIBUTE = "league:minion-pickup-noted-disabled";
const PICKUP_VALUE_ATTRIBUTE = "league:minion-pickup-value";
const RULE_ATTRIBUTES = { aoe: AOE_DISABLED_ATTRIBUTE, follow: FOLLOW_DISABLED_ATTRIBUTE, items: ITEMS_DISABLED_ATTRIBUTE, noted: NOTED_DISABLED_ATTRIBUTE };
const TICKS_PER_MINUTE = 100;
const MELEE_REACH = 1;
const RANGED_REACH = 6;
const PURSUIT_ATTRIBUTE = "league:minion-pursuit";

let api;
let core;
let effect;
/** Each player's minion: { npc, ticksLeft, style, attackIn }. */
const minions = new Map();
const zamorakIds = new Set(Object.values(DATA.zamorakItems));

function active(player) {
  return Common.effectActive(player, effect);
}

function given(player) {
  const saved = player.getAttribute(ITEMS_ATTRIBUTE);
  return Array.isArray(saved) ? saved : [];
}

/**
 * Ours, at its owner's request: the demonic bosses (DATA.demonicBosses, each its collection log
 * category) whose log page its owner has completed, every slot filled (the page's green name).
 */
function completedDemonicBosses(player) {
  return DATA.demonicBosses.filter((category) => {
    const query = { player, category, count: 0, total: 0 };
    api?.emitCustomEvent?.("collection-log:slots", query);
    return query.total > 0 && query.count >= query.total;
  });
}

/** 3, plus 1 for each completed demonic boss. */
function minHit(player) {
  return DATA.minHit + DATA.hitPerDemonicBoss * completedDemonicBosses(player).length;
}

/** 10, plus 2 for each Zamorak item and 1 for each completed demonic boss. */
function maxHit(player) {
  return DATA.maxHit + DATA.maxHitPerItem * Math.min(DATA.maxItems, given(player).length)
    + DATA.hitPerDemonicBoss * completedDemonicBosses(player).length;
}

function seq(name) {
  return core.CacheDefinitions.getSeqId(name);
}

function spotanim(name) {
  return core.CacheDefinitions.getSpotanimId(name);
}

function sendActive(player, on) {
  player.getPacketSender().sendVarbit(core.CacheDefinitions.getVarbitId(DATA.activeVarbit), on ? 1 : 0);
}

function styleNpc(style) {
  return core.CacheDefinitions.getNpcId(DATA.styles[style].npc);
}

/** Takes on a style's look: that style's imp, and with `shown` the change spotanim. */
function setStyle(minion, style, shown) {
  const look = DATA.styles[style];
  minion.style = style;
  minion.npc.setNpcTransformationId(styleNpc(style));
  if (shown) minion.npc.performGraphic(new core.Graphic(spotanim(look.change), 0, 0));
}

/** Whether a Rules setting is on (its 'disabled' flag clear). */
function ruleOn(player, rule) {
  return player.getAttribute(RULE_ATTRIBUTES[rule]) !== 1;
}

function pickupValue(player) {
  return Number(player.getAttribute(PICKUP_VALUE_ATTRIBUTE) ?? 0) | 0;
}

/** The Rules' varbits and the loot value, as saved. */
function sendRules(player) {
  const { CacheDefinitions } = core;
  const sender = player.getPacketSender();
  for (const rule of Object.keys(RULE_ATTRIBUTES)) sender.sendVarbit(CacheDefinitions.getVarbitId(DATA.rules[rule].varbit), ruleOn(player, rule) ? 0 : 1);
  sender.sendConfig(CacheDefinitions.getVarpId(DATA.rules.looting.valueVarp), pickupValue(player));
}

/** Flips a Rules setting, with its line. */
function toggleRule(player, rule) {
  const on = !ruleOn(player, rule);
  player.setAttribute(RULE_ATTRIBUTES[rule], on ? 0 : 1);
  sendRules(player);
  player.sendMessage(on ? DATA.rules[rule].on : DATA.rules[rule].off);
}

/** The style the target is weakest to: the lowest of its defence rolls (melee: its weakest of stab, slash and crush). */
function weakestStyle(target) {
  const { AccuracyFormulasDpsCalc: Formulas, BonusManager } = core;
  const rolls = {
    melee: Math.min(...[BonusManager.ATTACK_STAB, BonusManager.ATTACK_SLASH, BonusManager.ATTACK_CRUSH].map((type) => Formulas.defenseMeleeRoll(target, type))),
    ranged: Formulas.defenseRangedRoll(target, "standard"),
    magic: Formulas.defenseMagicRoll(target),
  };
  return Object.entries(rolls).sort(([, a], [, b]) => a - b)[0][0];
}

function defenceRoll(target, style) {
  const { AccuracyFormulasDpsCalc: Formulas, BonusManager } = core;
  if (style === "ranged") return Formulas.defenseRangedRoll(target, "standard");
  if (style === "magic") return Formulas.defenseMagicRoll(target);
  return Math.min(...[BonusManager.ATTACK_STAB, BonusManager.ATTACK_SLASH, BonusManager.ATTACK_CRUSH].map((type) => Formulas.defenseMeleeRoll(target, type)));
}

/** OSRS's hit chance for an attack roll against a defence roll. */
function hitChance(attack, defence) {
  return attack > defence ? 1 - (defence + 2) / (2 * (attack + 1)) : attack / (2 * (defence + 1));
}

/** One attack: the style's animation, then a projectile and hit at the target and, with Area of effect, its neighbours. */
function attack(player, minion, target, random = Math.random) {
  const look = DATA.styles[minion.style];
  const npc = minion.npc;
  npc.performAnimation(new core.Animation(seq(look.attack)));
  for (const victim of volley(player, minion, target)) strike(player, minion, victim, random);
}

/** The style's projectile at one victim and its hit, 3 to the max, landing as the projectile does. */
function strike(player, minion, target, random = Math.random) {
  const look = DATA.styles[minion.style];
  const npc = minion.npc;
  if (look.projectile) {
    const shot = look.projectile;
    core.Projectile.createProjectile(npc, target, spotanim(shot.id), shot.delay, shot.end, shot.startHeight, shot.endHeight)
      .withAngle(shot.angle).sendProjectile();
  }
  const accurate = random() < hitChance(DATA.attackRoll, defenceRoll(target, minion.style));
  const min = minHit(player);
  const max = maxHit(player);
  const damage = accurate ? min + Math.floor(random() * (max - min + 1)) : 0;
  const land = () => {
    if (!target.isRegistered?.() || target.getHitpoints() <= 0) return;
    const hit = new core.HitDamage(damage, damage > 0 ? core.HitMask.RED : core.HitMask.BLUE).setSource(player)
      .onApplied((dealt) => target.getCombat().addDamage(player, dealt));
    target.getCombat().getHitQueue().addPendingDamage([hit]);
    // A hit is an attack on it: refresh its combat stopwatch as an ordinary hit would.
    target.getCombat().getLastAttack().reset();
  };
  if (look.hitDelayTicks <= 1) land();
  else core.TaskManager.submit(new core.CountdownTask(npc, look.hitDelayTicks - 1, land));
}

/**
 * The target, and with Area of effect on, in multi-combat, in ranged or magic, the other NPCs
 * within `area.radius` tiles of it that its owner may hit there too (up to `area.targets` in
 * all), as the Guardian relic's volley picks them; never a spared NPC.
 */
function volley(player, minion, target) {
  if (!ruleOn(player, "aoe") || !api.getAreaManager?.()?.inMulti?.(target)) return [target];
  // Ours: ranged and magic reach `area.radius` tiles round the target; melee cleaves `area.meleeRadius`.
  const radius = minion.style === "melee" ? DATA.area.meleeRadius ?? 0 : DATA.area.radius;
  if (radius <= 0) return [target];
  const centre = target.getLocation();
  const near = (npc) => npc !== target && npc !== minion.npc && npc.isRegistered?.() !== false && npc.getHitpoints() > 0
    && !npc.isUntargetable?.() && !DATA.spared.includes(npc.getDefinition?.()?.getName?.())
    && npc.getLocation().getZ() === centre.getZ()
    && Math.abs(npc.getLocation().getX() - centre.getX()) <= radius
    && Math.abs(npc.getLocation().getY() - centre.getY()) <= radius
    && core.CombatFactory.canAttackSecondaryTarget(player, target, npc);
  return [target, ...[...player.getLocalNpcs()].filter(near)].slice(0, DATA.area.targets);
}

/** A drop's worth for the minimum value: the stack's Grand Exchange value (else its store value). */
function dropValue(itemId, amount) {
  const definition = core.ItemDefinition.forId(itemId);
  const each = Math.max(0, Math.floor(definition?.getGrandExchangeValue?.() || definition?.getValue?.() || 0));
  return each * amount;
}

/** Its note's id, when the item has a real note; else -1. */
function noteOf(itemId) {
  const noteId = core.ItemDefinition.forId(itemId)?.getNoteId?.() ?? -1;
  return noteId >= 0 && core.ItemDefinition.forId(noteId)?.isNoted?.() ? noteId : -1;
}

/**
 * "npc-drops:generated": while its owner has a minion out, the kill's loot (the minion's hits
 * count as its owner's, so its kills are its owner's) goes into the pack when Pick up items is
 * on and the stack is worth at least the minimum value: noted when Pick up noted is on (or the
 * table drops it noted) and it has a note. What does not fit stays in the drops, made noted
 * where it can be, and lands on the floor as usual.
 */
function collectDrops(event) {
  const { player, drops } = event ?? {};
  if (!player || !Array.isArray(drops) || event.handled || !minions.has(player) || !active(player)) return;
  if (!ruleOn(player, "items")) return;
  const minimum = pickupValue(player);
  const inventory = player.getInventory();
  for (const drop of drops) {
    if (!Number.isInteger(drop?.itemId) || !Number.isSafeInteger(drop.amount) || drop.amount <= 0) continue;
    if (dropValue(drop.itemId, drop.amount) < minimum) continue;
    const noteId = noteOf(drop.itemId);
    const asNote = noteId >= 0 && (drop.noted || ruleOn(player, "noted"));
    const itemId = asNote ? noteId : drop.itemId;
    const fits = Math.min(drop.amount, inventory.getAddableAmount(new core.Item(itemId, drop.amount)));
    if (fits > 0) {
      inventory.adds(itemId, fits);
      drop.amount -= fits;
    }
    // A full pack: the rest lands on the floor noted.
    if (drop.amount > 0 && noteId >= 0) drop.noted = true;
  }
  for (let i = drops.length - 1; i >= 0; i--) if (drops[i]?.amount <= 0) drops.splice(i, 1);
}

/**
 * The NPC its owner fights, else the one fighting its owner (the owner's attacker), when the
 * minion may fight it too: only one the owner may attack now
 * (core's attack permission, which spends nothing). Combat keeps a refused target to retry it
 * (a second NPC clicked while another holds the owner in single combat), so the target alone
 * is no leave to hit it.
 */
function targetOf(player) {
  const combat = player.getCombat();
  const target = combat.getTarget() ?? combat.getAttacker?.() ?? null;
  if (!target?.isNpc?.() || !target.isRegistered?.() || target.isUntargetable?.() || target.getHitpoints() <= 0) return null;
  if (DATA.spared.includes(target.getDefinition?.()?.getName?.())) return null;
  if (core.CombatFactory.canAttackPermission(player, target) !== core.CanAttackResponse.CAN_ATTACK) return null;
  return target;
}

/** After its owner; with Follow off, it waits where it is unless its owner goes too far. */
function follow(minion, player) {
  const npc = minion.npc;
  if (!ruleOn(player, "follow") && npc.getLocation?.()?.getZ?.() === player.getLocation().getZ()
    && npc.calculateDistance(player) <= DATA.followLeash) {
    // A pursuit left over from a fight that ended is dropped too, as approach() does once in reach.
    if (npc.getFollowing() != null || npc.getAttribute(PURSUIT_ATTRIBUTE) != null) {
      npc.setFollowing(null);
      npc.getMovementQueue().reset();
      npc.setAttribute(PURSUIT_ATTRIBUTE, null);
    }
    return;
  }
  if (npc.getFollowing() === player) return;
  npc.getMovementQueue().reset();
  npc.setAttribute(PURSUIT_ATTRIBUTE, null);
  npc.setFollowing(player);
}

/** Into reach of the target as a thrall goes (core ArceuusThralls); true once it may attack. */
function approach(minion, target, reach = minion.style === "melee" ? MELEE_REACH : RANGED_REACH) {
  const { CombatRange, PathFinder } = core;
  const npc = minion.npc;
  if (npc.getInteractingMobile() !== target) npc.setMobileInteraction(target);
  if (CombatRange.overlapsEntities(npc, target)) {
    npc.setFollowing(null);
    npc.setAttribute(PURSUIT_ATTRIBUTE, null);
    npc.getMovementQueue().setPursuitCheckpoint(PathFinder.naiveEntityDestination(npc, target));
    return false;
  }
  if (npc.calculateDistance(target) > reach) {
    npc.setFollowing(null);
    const destination = CombatRange.rangedDestination(npc, target, reach);
    if (!npc.getAttribute(PURSUIT_ATTRIBUTE)?.equals?.(destination)) {
      PathFinder.calculateGroundItemRoute(npc, destination);
      npc.setAttribute(PURSUIT_ATTRIBUTE, destination);
    }
    return false;
  }
  if (npc.getFollowing() != null || npc.getAttribute(PURSUIT_ATTRIBUTE) != null) {
    npc.setFollowing(null);
    npc.getMovementQueue().reset();
    npc.setAttribute(PURSUIT_ATTRIBUTE, null);
  }
  return true;
}

/**
 * Ours: an imp standing on its owner's tile is hidden under them, so between attacks it steps out to a free tile
 * beside them (a random one, the walkable tiles first).
 */
function stepOutFromUnder(minion, player, target = null) {
  const npc = minion.npc;
  const here = npc.getLocation?.();
  if (!here || !here.equals?.(player.getLocation()) || npc.getMovementQueue().size?.() > 0) return false;
  const area = player.getPrivateArea?.() ?? null;
  const reach = minion.style === "melee" ? MELEE_REACH : RANGED_REACH;
  // In a fight, only a tile from which the target stays in reach.
  const inReach = (tile) => !target || Math.max(Math.abs(tile.getX() - target.getLocation().getX()), Math.abs(tile.getY() - target.getLocation().getY())) <= reach;
  const free = (player.outterTiles?.() ?? []).filter((tile) => !core.RegionManager.blocked(tile, area) && inReach(tile));
  if (!free.length) return false;
  const tile = free[Math.floor(Math.random() * free.length)];
  npc.setFollowing(null);
  npc.setAttribute(PURSUIT_ATTRIBUTE, null);
  core.PathFinder.calculateGroundItemRoute(npc, tile);
  return true;
}

/** A tick of the minion's life: away when time is up, else follow or fight. */
function tick(player, minion) {
  if (minions.get(player) !== minion) return false;
  if (!player.isRegistered?.() || --minion.ticksLeft <= 0 || !minion.npc.isRegistered?.()) {
    dismiss(player);
    return false;
  }
  if (minion.attackIn > 0) minion.attackIn--;
  const target = targetOf(player);
  if (!target) {
    // With Follow off it stays where it is, under its owner or not.
    if (!ruleOn(player, "follow") || !stepOutFromUnder(minion, player)) follow(minion, player);
    return true;
  }
  const style = weakestStyle(target);
  if (style !== minion.style) setStyle(minion, style, true);
  if (!approach(minion, target)) return true;
  if (minion.attackIn > 0) {
    // Between attacks, out from under its owner when it stands on their tile and the target stays in reach.
    if (minion.attackIn > 1) stepOutFromUnder(minion, player, target);
    return true;
  }
  attack(player, minion, target);
  minion.attackIn = DATA.attackTicks;
  return true;
}

function dismiss(player) {
  const minion = minions.get(player);
  minions.delete(player);
  if (minion && player.getAttribute?.(SUMMON_ATTRIBUTE) === minion.npc) player.setAttribute(SUMMON_ATTRIBUTE, null);
  if (minion?.npc?.isRegistered?.()) api.removeNpc(minion.npc);
  if (player.isRegistered?.()) sendActive(player, false);
}

function summon(player) {
  dismiss(player);
  const here = player.getLocation();
  const npc = api.spawnNpc({ id: styleNpc("melee"), x: here.getX(), y: here.getY(), z: here.getZ(), owner: player, wanderRadius: 0 });
  if (!npc) return;
  npc.setPet(true);
  // Ours: a summon keeps passing NPCs and players, unlike a follower pet.
  npc.setFlag?.("movement:walk-through-entities");
  npc.setUntargetable(true);
  // Ours: it runs (two tiles a tick), so it keeps up with its owner and reaches a target in melee.
  npc.setMovementSteps?.(DATA.movementSteps);
  npc.setFollowing(player);
  const minion = { npc, ticksLeft: DATA.durationTicks, style: "melee", attackIn: 0 };
  minions.set(player, minion);
  // The world keeps an owner's summon processed and in their view as it does their pet (World.ownedFollowers):
  // without it the imp was dropped from view among many NPCs, and left behind (unprocessed) after a teleport.
  player.setAttribute(SUMMON_ATTRIBUTE, npc);
  setStyle(minion, "melee", false);
  npc.performAnimation(new core.Animation(seq(DATA.spawn.animation)));
  npc.performGraphic(new core.Graphic(spotanim(DATA.spawn.graphic), 0, 0));
  sendActive(player, true);
  schedule(player, minion);
}

/** The minion's tick, again each tick while it lives. */
function schedule(player, minion) {
  core.TaskManager.submit(new core.CountdownTask(minion.npc, 1, () => {
    if (tick(player, minion)) schedule(player, minion);
  }));
}

/** Check: the time left, or that none is summoned. */
function check(player) {
  const minion = minions.get(player);
  if (!minion) {
    player.sendMessage(DATA.check.none);
    return;
  }
  const minutes = Math.floor(minion.ticksLeft / TICKS_PER_MINUTE);
  player.sendMessage(minutes < 1 ? DATA.check.lastMinute : DATA.check.left.replace("{minutes}", minutes));
  player.sendMessage(DATA.check.hits.replace("{min}", minHit(player)).replace("{max}", maxHit(player))
    .replace("{bosses}", completedDemonicBosses(player).length).replace("{of}", DATA.demonicBosses.length));
}

/** The Looting menu: items and noted on or off, and the minimum value. */
function looting(player) {
  const menu = DATA.rules.looting;
  const state = (rule) => (ruleOn(player, rule) ? menu.enabled : menu.disabled);
  api.sendMultiChatboxPrompt(player, menu.title,
    menu.items.replace("{state}", state("items")), () => toggleRule(player, "items"),
    menu.noted.replace("{state}", state("noted")), () => toggleRule(player, "noted"),
    menu.value.replace("{value}", pickupValue(player).toLocaleString("en-GB")), () => askValue(player));
}

function askValue(player) {
  player.setEnteredAmountAction({
    execute: (amount) => {
      const value = Math.floor(Number(amount));
      if (!Number.isSafeInteger(value) || value < 0) return;
      player.setAttribute(PICKUP_VALUE_ATTRIBUTE, value);
      sendRules(player);
      player.sendMessage(DATA.rules.looting.valueSet.replace("{value}", value.toLocaleString("en-GB")));
    },
  });
  player.getPacketSender().sendEnterAmountPrompt(DATA.rules.looting.valuePrompt);
}

/** Rules: its submenu entry (the item's subops), Area of effect, Follow or Looting; a click with no entry lists the three. */
function rules(event) {
  const { player } = event;
  const picked = Teleports.subOption(event);
  if (picked === DATA.rules.aoe.subop) toggleRule(player, "aoe");
  else if (picked === DATA.rules.follow.subop) toggleRule(player, "follow");
  else if (picked === DATA.rules.looting.subop) looting(player);
  else {
    api.sendMultiChatboxPrompt(player, DATA.rules.title,
      DATA.rules.aoe.subop, () => toggleRule(player, "aoe"),
      DATA.rules.follow.subop, () => toggleRule(player, "follow"),
      DATA.rules.looting.subop, () => looting(player));
  }
}

function only(fn) {
  return (event) => {
    if (!active(event.player)) return false;
    event.handled = true;
    fn(event.player);
    return true;
  };
}

/** As `only`, for a handler that needs the whole click (its submenu entry). */
function onlyEvent(fn) {
  return (event) => {
    if (!active(event.player)) return false;
    event.handled = true;
    fn(event);
    return true;
  };
}

/** A unique Zamorak item used on the whistle, unnoted, while there is room under the five: taken. */
function feed(event) {
  const whistleId = core.ItemIdentifiers.MINION_WHISTLE;
  const other = event.usedItemId === whistleId ? event.usedWithItemId : event.usedWithItemId === whistleId ? event.usedItemId : -1;
  const slot = event.usedItemId === whistleId ? event.usedWithItemSlot : event.usedItemSlot;
  if (other < 0 || !zamorakIds.has(other) || !active(event.player)) return;
  event.handled = true;
  const player = event.player;
  const items = given(player);
  if (items.includes(other)) {
    player.sendMessage(DATA.feed.already);
    return;
  }
  if (items.length >= DATA.maxItems) {
    player.sendMessage(DATA.feed.full.replaceAll("{max}", DATA.maxItems));
    return;
  }
  if (player.getInventory().getItems()[slot]?.getId() !== other) return;
  player.getInventory().deleteAtSlot(slot, 1);
  player.setAttribute(ITEMS_ATTRIBUTE, [...items, other]);
  const name = core.ItemDefinition.forId(other)?.getName?.() ?? "item";
  player.sendMessage(DATA.feed.fed.replace("{item}", name).replace("{count}", items.length + 1).replace("{max}", DATA.maxItems));
}

/**
 * `gauntlet:starting-kit` (ours, at the owner's request, as Leagues let relic tools into the Gauntlet):
 * a character with the relic starts a run with a Minion whistle, carried in or not.
 */
function gauntletKit({ player }) {
  if (!player || !active(player)) return;
  const whistle = core.ItemIdentifiers.MINION_WHISTLE;
  if (player.getInventory().contains(whistle)) return;
  player.getInventory().adds(whistle, 1);
  player.getInventory().refreshItems();
}

function login({ player }) {
  if (Common.leagueOf(player) === null) return;
  sendActive(player, false);
  sendRules(player);
}

function logout({ player }) {
  dismiss(player);
}

module.exports = function attach(pluginApi) {
  api = pluginApi;
  core = pluginApi.core;
  effect = Common.data.effects.minion;
  api.persistAttribute(ITEMS_ATTRIBUTE, null);
  api.persistAttribute(AOE_DISABLED_ATTRIBUTE, 0);
  api.persistAttribute(FOLLOW_DISABLED_ATTRIBUTE, 0);
  api.persistAttribute(ITEMS_DISABLED_ATTRIBUTE, 0);
  api.persistAttribute(NOTED_DISABLED_ATTRIBUTE, 0);
  api.persistAttribute(PICKUP_VALUE_ATTRIBUTE, 0);
  api.onItemAction(DATA.whistle, { Blow: only(summon), Banish: only(dismiss), Rules: onlyEvent(rules), Check: only(check) });
  api.onItemOnItem(feed);
  api.onCustomEvent("league:login", login);
  api.onCustomEvent("npc-drops:generated", collectDrops);
  api.onCustomEvent("gauntlet:starting-kit", gauntletKit);
  api.onPlayerLogout(logout);
};

Object.assign(module.exports, {
  ITEMS_ATTRIBUTE, AOE_DISABLED_ATTRIBUTE, FOLLOW_DISABLED_ATTRIBUTE, ITEMS_DISABLED_ATTRIBUTE, NOTED_DISABLED_ATTRIBUTE, PICKUP_VALUE_ATTRIBUTE,
  minions, tick, attack, volley, stepOutFromUnder, collectDrops, gauntletKit, maxHit, minHit, completedDemonicBosses, weakestStyle, hitChance, summon, dismiss, ruleOn, defenceRoll, targetOf, follow, approach,
});
