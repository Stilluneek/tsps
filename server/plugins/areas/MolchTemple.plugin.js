"use strict";

/**
 * The Mystical barriers of the Lizardman Temple under Molch (molch_temple_barrier1-5, each a
 * 2-tile multiloc shown green, orange or red: molch_temple_barrier_green/_orange/_red), into the
 * lizardman shamans' rooms. Wiki (Lizardman Temple): the barriers lead to the shamans; since the
 * Kourend favour removal they need no favour, so anyone may Pass.
 *
 * Ours, as in MythsGuildBarrier (no recording here): the player faces the barrier for a tick,
 * then "You pass through the barrier." and is on the tile beyond it, straight through.
 */

const ObstacleRunner = require("../skills/agility/ObstacleRunner.Agility");

const BARRIER_LOCS = [
  "molch_temple_barrier1", "molch_temple_barrier2", "molch_temple_barrier3", "molch_temple_barrier4", "molch_temple_barrier5",
  "molch_temple_barrier_green", "molch_temple_barrier_orange", "molch_temple_barrier_red",
];
const PASS_MESSAGE = "You pass through the barrier.";
const FACE_TICKS = 1;
/** A barrier is 2 tiles long: along x when facing 0 or 2, along y when facing 1 or 3. */
const LENGTH = 2;

let api = null;
let core = null;

function isBarrier(objectId) {
  return BARRIER_LOCS.some((name) => core.CacheDefinitions.getLocId(name) === objectId);
}

/**
 * The tile beyond a barrier for a player on one side of it: straight through, kept within the
 * barrier's span; null for a player not beside it.
 */
function across(barrier, x, y, z) {
  if (z !== barrier.z) return null;
  const alongX = barrier.face % 2 === 0;
  if (alongX) {
    if (x < barrier.x || x > barrier.x + LENGTH - 1 || Math.abs(y - barrier.y) !== 1) return null;
    return [x, barrier.y + (barrier.y - y)];
  }
  if (y < barrier.y || y > barrier.y + LENGTH - 1 || Math.abs(x - barrier.x) !== 1) return null;
  return [barrier.x + (barrier.x - x), y];
}

function pass(event) {
  if (!isBarrier(event.objectId)) return false;
  const { player, object } = event;
  if (ObstacleRunner.isBusy(player)) return true;
  const at = object.getLocation();
  const from = player.getLocation();
  const barrier = { x: at.getX(), y: at.getY(), z: at.getZ(), face: object.getFace() };
  const to = across(barrier, from.getX(), from.getY(), from.getZ());
  if (!to) return true;
  ObstacleRunner.run({ player, object }, [
    { face: [barrier.x, barrier.y] },
    { wait: FACE_TICKS },
    { msg: { spam: PASS_MESSAGE } },
    { tele: to },
  ]);
  return true;
}

function bind(registry) {
  api = registry;
  core = registry.core;
  ObstacleRunner.init(registry);
}

module.exports = {
  name: "MolchTemple",
  description: "The Lizardman Temple's Mystical barriers into the lizardman shamans' rooms.",
  members: true,
  register(registry) {
    bind(registry);
    // The Chambers of Xeric's Olm barrier shares the name; pass returns false for ids it doesn't own.
    registry.onObjectInteraction("Mystical barrier", { Pass: pass });
  },
  across, pass, PASS_MESSAGE,
};
