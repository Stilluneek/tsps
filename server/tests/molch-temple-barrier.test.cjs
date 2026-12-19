const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");
const Temple = require("../plugins/areas/MolchTemple.plugin");

test.before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
});

test("the barriers are the cache's Mystical barriers, Pass", () => {
  const { CacheDefinitions } = PluginManager.getCoreApi();
  for (const name of ["molch_temple_barrier_green", "molch_temple_barrier_orange", "molch_temple_barrier_red"]) {
    const loc = CacheDefinitions.getObject(CacheDefinitions.getLocId(name));
    assert.equal(loc.name.startsWith("Mystical barrier"), true, name);
    assert.equal(loc.actions[0], "Pass", name);
  }
});

test("Pass goes straight through: the south barrier (along x) and the room barriers (along y), both ways", () => {
  const barrier = (x, y, face) => ({ x, y, z: 0, face });
  assert.deepEqual(Temple.across(barrier(1292, 10092, 0), 1293, 10091, 0), [1293, 10093], "into the west room from the south");
  assert.deepEqual(Temple.across(barrier(1292, 10092, 0), 1292, 10093, 0), [1292, 10091], "and out");
  assert.deepEqual(Temple.across(barrier(1308, 10096, 1), 1307, 10097, 0), [1309, 10097], "into the middle room from the west");
  assert.deepEqual(Temple.across(barrier(1297, 10096, 3), 1298, 10096, 0), [1296, 10096], "into the west room from the east");
  assert.equal(Temple.across(barrier(1308, 10096, 1), 1305, 10097, 0), null, "not beside it");
  assert.equal(Temple.across(barrier(1308, 10096, 1), 1307, 10099, 0), null, "past its end");
});
