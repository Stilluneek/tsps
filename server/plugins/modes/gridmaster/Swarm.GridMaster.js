/**
 * The first lesser demon killed on the Wizards' Tower's top floor after a server start (Wiki,
 * Grid Master and Lesser demon, Trivia): it says "Swarm the tower, my brethren" (no full stop) as
 * it dies, and several lesser demons appear across all the tower's floors; each, once killed, is
 * at once replaced where it died. No recording of it exists, so the number and places of the
 * demons are ours: DEMONS_PER_FLOOR free tiles in each floor's rectangle (the basement included,
 * where the Wiki says combat is single-way, as everywhere below ground). `GridMaster:towerSwarm` false
 * leaves only the caged demon.
 */
const Common = require("./Common.GridMaster");

const LINE = "Swarm the tower, my brethren";
const TOP_FLOOR = 2;
/**
 * The tower's footprint on each plane, then the basement below it (x1, y1, x2, y2), with a tile inside
 * the walls: the swarm stands only where it can walk to from there, so never outside or in a wall.
 */
const FLOORS = [
  { z: 0, rect: [3103, 3153, 3116, 3163], inside: [3109, 3158] },
  { z: 1, rect: [3103, 3153, 3116, 3163], inside: [3105, 3163] },
  { z: 2, rect: [3103, 3153, 3116, 3163], inside: [3110, 3161] },
  { z: 0, rect: [3096, 9560, 3122, 9582], inside: [3103, 9571] },
];
const DEMONS_PER_FLOOR = 2;

/** A lesser demon of the swarm: it is replaced where it dies. */
const swarm = new WeakSet();
let swarmed = false;

function isLesserDemon(npc) {
  return npc?.getDefinition?.()?.getName?.() === "Lesser demon";
}

function inTower(location) {
  const { rect } = FLOORS[0];
  return location.getZ() === TOP_FLOOR && location.getX() >= rect[0] && location.getX() <= rect[2] && location.getY() >= rect[1] && location.getY() <= rect[3];
}

function spawnAt(npc, x, y, z) {
  const demon = Common.api.spawnNpc({ id: npc.getId(), x, y, z, wanderRadius: 0 });
  if (!demon) return;
  demon.__skipDefaultRespawn = true;
  swarm.add(demon);
}

/** The floor's tiles walkable from its inside tile, within its rectangle ("x,y"). */
function reachable({ z, rect, inside }) {
  const { Location, RegionManager } = Common.core;
  const steps = [[0, 1, "blockedNorth"], [1, 0, "blockedEast"], [0, -1, "blockedSouth"], [-1, 0, "blockedWest"]];
  const seen = new Set([`${inside[0]},${inside[1]}`]);
  const queue = [inside];
  while (queue.length) {
    const [x, y] = queue.shift();
    const at = new Location(x, y, z);
    for (const [dx, dy, check] of steps) {
      const nx = x + dx, ny = y + dy, key = `${nx},${ny}`;
      if (nx < rect[0] || nx > rect[2] || ny < rect[1] || ny > rect[3] || seen.has(key) || RegionManager[check](at, null)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/**
 * DEMONS_PER_FLOOR random tiles of a floor where the whole demon (`size` square, from its south-west tile)
 * stands on open floor inside the tower: every tile it covers reachable and free of walls and scenery.
 */
function freeTiles(floor, size = 2) {
  const { z, rect } = floor;
  const { RegionManager, Misc } = Common.core;
  const inside = reachable(floor);
  const open = (x, y) => inside.has(`${x},${y}`) && RegionManager.getClipping(x, y, z, null) === 0;
  const free = [];
  for (let x = rect[0]; x <= rect[2]; x++) {
    for (let y = rect[1]; y <= rect[3]; y++) {
      let fits = true;
      for (let dx = 0; dx < size && fits; dx++) for (let dy = 0; dy < size && fits; dy++) fits = open(x + dx, y + dy);
      if (fits) free.push([x, y]);
    }
  }
  const picked = [];
  while (free.length && picked.length < DEMONS_PER_FLOOR) picked.push(free.splice(Misc.getRandom(free.length - 1), 1)[0]);
  return picked.map(([x, y]) => ({ x, y, z }));
}

/** The demons that said the line; their death spawns the swarm. */
const swarmers = new WeakSet();

/**
 * The first top-floor demon's death starts (before its death animation, while it is still in the world: a line said
 * from `onNpcDeath` is never encoded, its removal being queued on the same tick).
 */
function dying({ npc }) {
  if (Common.api.getPluginConfig?.("GridMaster:towerSwarm", true) === false) return;
  if (!isLesserDemon(npc) || swarm.has(npc) || swarmed || !inTower(npc.getLocation())) return;
  // Not cleared: the death task reads the damage record after this, and without it the death has no killer.
  if (!Common.isPlaying(npc.getCombat?.().getKiller?.(false))) return;
  swarmed = true;
  swarmers.add(npc);
  npc.forceChat(LINE);
}

function died({ npc }) {
  if (!isLesserDemon(npc)) return;
  const at = npc.getLocation();
  if (swarm.has(npc)) {
    spawnAt(npc, at.getX(), at.getY(), at.getZ());
    return;
  }
  if (!swarmers.has(npc)) return;
  swarmers.delete(npc);
  const size = npc.getDefinition?.()?.getSize?.() ?? 2;
  for (const floor of FLOORS) for (const tile of freeTiles(floor, size)) spawnAt(npc, tile.x, tile.y, tile.z);
}

module.exports = function attach(api) {
  api.onNpcBeforeDeath(dying);
  api.onNpcDeath(died);
};

module.exports._test = { dying, died, freeTiles, FLOORS, reset: () => { swarmed = false; } };
