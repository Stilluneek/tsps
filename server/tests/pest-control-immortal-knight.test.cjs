// Run after `yarn build`: node --test tests/pest-control-immortal-knight.test.cjs
// `PestControl:immortalKnight`: hits on the Void Knight do nothing while it is on; off, as in OSRS.
const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dist/Server").Server.installProductionPathResolver();
const PestControl = require("../plugins/minigames/PestControl.plugin");

const { protectKnight, IMMORTAL_KNIGHT_CONFIG, setApi } = PestControl._test;

function hit(npc) {
  let damage = 30;
  protectKnight({ npc, hit: { setTotalDamage: (value) => { damage = value; } } });
  return damage;
}

test("on: the Void Knight takes no damage, pests and portals still do", () => {
  setApi({ getPluginConfig: (key, fallback) => (key === IMMORTAL_KNIGHT_CONFIG ? true : fallback) });
  assert.equal(hit({ __pcKind: "knight" }), 0);
  assert.equal(hit({ __pcKind: "portal" }), 30);
  assert.equal(hit({}), 30);
});

test("off (as in OSRS): the Void Knight is hit as usual", () => {
  setApi({ getPluginConfig: (key, fallback) => fallback });
  assert.equal(hit({ __pcKind: "knight" }), 30);
});
