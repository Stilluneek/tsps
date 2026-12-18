"use strict";

/**
 * Custom: the maze runs itself. From the doorway on, whenever the player stands still the auto-run
 * looks up the tile in Route.RoguesDen and sends the click the player would (a walk, an obstacle,
 * a pick-up, flash powder on a guard, the mosaic tile, the safe) through their own client
 * dispatch, so every obstacle, drain, trap and guard plays by the maze's normal rules. With 80
 * Thieving it takes the shortcut doors (Wiki: Rogues' Den). Flash powder is picked up before each
 * guard room and thrown at any guard that could see the player. `::rogueauto` turns it off and
 * on; a tile it has no step for, or a step that keeps failing, hands the run back.
 */
const Obstacles = require("../../skills/agility/ObstacleRunner.Agility");
const Common = require("./Common.RoguesDen");
const Run = require("./Run.RoguesDen");
const Route = require("./Route.RoguesDen");

const OFF_ATTRIBUTE = "rogues-den:auto-off";
const SHORTCUT_THIEVING = 80;
/** Ticks one phase may take before the auto-run hands the maze back. */
const PHASE_TIMEOUT = 60;
const MAX_ATTEMPTS = 3;
/** Ticks the player must stand still before the next click (an obstacle's exact move settles). */
const SETTLE_TICKS = 2;
/** Where the last pendulum leaves the player, a short walk from the wall safes. */
const GOAL_TILES = new Set(["3028,5047", "3030,5047"]);
const SAFE = [3018, 5047];
const INVENTORY = 149 << 16;
const HANDED_BACK = "The maze stopped running itself here: finish it yourself, or use the jewel.";

/**
 * Flash powder fetched before a tile's step, ahead of each guard room (Lobby.spawnItems).
 */
const PICKUPS = {
  "2994,5004": ["flashPowder", 2969, 4999],
  "2990,5057": ["flashPowder", 3009, 5063],
  "3000,5032": ["flashPowder", 3009, 5063],
};

const OPTIONS = {
  passagewayA: "Enter", grill: "Open", ledgeHandholds: "Climb", ledgeBalance: "Climb",
  contortionBars: "Enter", shortcutDoor: "Pick-lock", mosaicDoor: "Open", mazeSafe: "Crack",
};

const runs = new Map();
let send = (player, message) => Common.core().dispatchClientMessages(player, [message]);

const key = (player) => `${player.getLocation().getX()},${player.getLocation().getY()}`;
const itemId = (name) => Common.itemIds[name] ?? name;

function enabled(player) {
  return player.getAttribute(OFF_ATTRIBUTE) !== true;
}

function begin(player) {
  if (!enabled(player) || runs.has(player)) return;
  const shortcut = Common.maxLevel(player, "THIEVING") >= SHORTCUT_THIEVING;
  runs.set(player, {
    policy: shortcut ? Route.SHORTCUT : Route.LONG,
    phase: "decide", issued: false, ticks: 0, idle: 0, node: null, step: null, attempts: 0, mosaicSent: false,
  });
  player.sendMessage(`The maze runs itself${shortcut ? ", by the shortcut" : ""}: hands off until the safe. (::rogueauto turns this off)`);
}

function stop(player, reason) {
  if (!runs.delete(player)) return;
  if (reason) player.sendMessage(`<col=ef1020>${reason}</col>`);
}

function idle(player) {
  const movement = player.getMovementQueue();
  return movement.size() === 0 && !movement.isMovementBlocked() && !Obstacles.isBusy(player);
}

function inventorySlot(player, id) {
  return player.getInventory().getItems().findIndex((item) => item?.getId?.() === id);
}

/** A guard that could notice the player soon: in throwing range and sight, and not already blinded. */
function threat(player) {
  const { RegionManager, World } = Common.core();
  const here = player.getLocation();
  const range = Common.DATA.guards.throwRange;
  for (const npc of player.getLocalNpcs?.() ?? []) {
    if (!Common.npcIds.guards.includes(npc?.getId?.())) continue;
    if ((npc.__roguesDenStunnedUntil ?? 0) > World.getProcessCycle()) continue;
    const at = npc.getLocation();
    if (at.getZ() !== here.getZ()) continue;
    if (Math.max(Math.abs(at.getX() - here.getX()), Math.abs(at.getY() - here.getY())) > range) continue;
    if (!RegionManager.canProjectileAttack(player, here, at)) continue;
    return npc;
  }
  return null;
}

/** Throws flash powder at a guard that could catch the player; true when it takes this tick. */
function guardReflex(player, state) {
  if (Obstacles.isBusy(player) || player.getMovementQueue().isMovementBlocked()) return false;
  const powder = itemId("flashPowder");
  const slot = inventorySlot(player, powder);
  if (slot < 0) return false;
  const guard = threat(player);
  if (!guard) return false;
  send(player, { type: "item_on_npc", targetIndex: guard.getIndex(), itemId: powder, slot, widgetId: INVENTORY });
  // The throw stops the player: whatever was under way is sent again once they stand still.
  state.issued = false;
  state.idle = 0;
  return true;
}

function setPhase(state, phase) {
  state.phase = phase;
  state.issued = false;
  state.ticks = 0;
  state.idle = 0;
}

function decide(player, state) {
  const here = key(player);
  if (GOAL_TILES.has(here) || Common.inSafeRoom(player.getLocation())) {
    setPhase(state, "safe");
    return;
  }
  const step = state.policy[here];
  state.attempts = state.node === here ? state.attempts + 1 : 0;
  if (!step || state.attempts >= MAX_ATTEMPTS) {
    stop(player, HANDED_BACK);
    return;
  }
  state.node = here;
  state.step = step;
  const pickup = PICKUPS[here];
  // Flash powder is topped up when fewer than two are left.
  if (pickup && player.getInventory().getAmount(itemId(pickup[0])) < 2) setPhase(state, "pickup");
  else setPhase(state, step.length > 3 ? "stage" : "act");
}

/** The phase's click, once. */
function issue(player, state) {
  const step = state.step;
  switch (state.phase) {
    case "pickup": {
      const [name, x, y] = PICKUPS[state.node];
      send(player, { type: "ground_item_action", itemId: itemId(name), x, y, option: "Take" });
      break;
    }
    case "return": {
      const [x, y] = state.node.split(",").map(Number);
      send(player, { type: "move", worldX: x, worldY: y, modifierFlags: 0, run: true });
      break;
    }
    case "stage":
      send(player, { type: "move", worldX: step[3], worldY: step[4], modifierFlags: 0, run: true });
      break;
    case "act":
      state.mosaicSent = false;
      if (step[0] === "walk") send(player, { type: "move", worldX: step[1], worldY: step[2], modifierFlags: 0, run: true });
      else send(player, { type: "object_option", id: Common.ids[step[0]], x: step[1], y: step[2], action: OPTIONS[step[0]] });
      break;
    case "safe":
      send(player, { type: "object_option", id: Common.ids.mazeSafe, x: SAFE[0], y: SAFE[1], action: OPTIONS.mazeSafe });
      break;
    default:
  }
}

/** The mosaic door's puzzle: the tile that fits is the first Select (Puzzles.placeTile). */
function answerMosaic(player, state) {
  if (state.mosaicSent || state.step?.[0] !== "mosaicDoor" || !(player.getInterfaceId?.() > 0)) return;
  const uid = require("./Puzzles.RoguesDen").mosaicButtons()[0];
  state.mosaicSent = true;
  send(player, { type: "widget_action", widgetId: uid, groupId: uid >>> 16, childId: uid & 0xffff, buttonNum: 1, simple: true });
}

function phaseDone(player, state) {
  if (state.phase === "pickup") return player.getInventory().getAmount(itemId(PICKUPS[state.node][0])) >= 2;
  return state.idle > SETTLE_TICKS;
}

/** A pick-up walks back to the tile the step was chosen on, then carries on with the step. */
function nextPhase(state) {
  if (state.phase === "pickup") return "return";
  if (state.phase === "return") return state.step.length > 3 ? "stage" : "act";
  if (state.phase === "stage") return "act";
  return "decide";
}

function tick(player) {
  const state = runs.get(player);
  if (!state) return;
  const run = Run.runOf(player);
  if (!run || run.ended || run.exit) {
    runs.delete(player);
    return;
  }
  state.ticks++;
  state.idle = idle(player) ? state.idle + 1 : 0;
  if (guardReflex(player, state)) return;
  if (state.phase === "decide") {
    if (state.idle >= SETTLE_TICKS) decide(player, state);
    return;
  }
  if (!state.issued) {
    if (state.idle < SETTLE_TICKS) return;
    issue(player, state);
    state.issued = true;
    state.idle = 0;
    state.ticks = 0;
    return;
  }
  if (state.phase === "act") answerMosaic(player, state);
  if (phaseDone(player, state)) {
    setPhase(state, nextPhase(state));
    return;
  }
  if (state.ticks > PHASE_TIMEOUT) stop(player, HANDED_BACK);
}

function toggle({ player }) {
  const off = enabled(player);
  player.setAttribute(OFF_ATTRIBUTE, off);
  if (off) stop(player);
  player.sendMessage(off ? "Rogues' Den auto-run is off." : "Rogues' Den auto-run is on: it starts as you enter the maze.");
  return true;
}

function attach(api) {
  api.persistAttribute(OFF_ATTRIBUTE, false);
  api.registerCommand("rogueauto", toggle, api.core.PlayerRights.NONE, "Turns the Rogues' Den auto-run off or on.");
}

module.exports = {
  attach, begin, stop, tick, toggle, runs, OFF_ATTRIBUTE, PICKUPS,
  _setSender(fn) { send = fn; },
};
