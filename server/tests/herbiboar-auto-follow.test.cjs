// Run after `yarn build`: node --test tests/herbiboar-auto-follow.test.cjs
// Ours: the Herbiboar trail follows itself to the next track, and at its end to the tunnel.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const C = require("../plugins/skills/hunter/Context.Hunter");
const Herbiboar = require("../plugins/skills/hunter/Herbiboar.Hunter");

const OBJECTS = { 30546: ["Inspect"], 30532: ["Attack", "Search"], 1: ["Examine"] };
function setup(placed) {
  C.H.core = {
    Location: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } },
    MapObjects: { getObjectsAt: (location) => placed.filter((object) => object.x === location.x && object.y === location.y) },
    CacheDefinitions: { getObject: (id) => ({ actions: OBJECTS[id] ?? [] }) },
  };
}
const object = (id, x, y) => ({ id, x, y, getId: () => id });
function player() {
  const walks = [];
  return {
    walks,
    isRegistered: () => true, getHitpoints: () => 99, busy: () => false, getPrivateArea: () => null,
    getMovementQueue: () => ({ walkToObject: (target, action) => walks.push([target, action]) }),
  };
}

test("the next track: the object at its tile with Inspect", () => {
  const track = object(30546, 3672, 3890);
  setup([object(1, 3672, 3890), track]);
  const p = player();
  assert.equal(Herbiboar.trailObject(p, [3672, 3890], "Inspect"), track);
  assert.equal(Herbiboar.trailObject(p, [3700, 3800], "Inspect"), null, "nothing there");
});

test("autoFollow walks to nothing for a hunt that is not the player's", () => {
  setup([object(30546, 3672, 3890)]);
  const p = player();
  Herbiboar.autoFollow(p, { next: ["A", 3672, 3890] });
  assert.deepEqual(p.walks, []);
});
