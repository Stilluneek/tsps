// Run after `yarn build`: node --test tests/gauntlet-gear-requirements.test.cjs
// The Gauntlet's crystal armour, weapons and tools need no levels to wear (Wiki: Crystal helm (basic),
// Corrupted helm (basic) and the rest list none). item-gameplay.json had copied the Prifddinas crystal
// armour's 70 Defence and 50 Agility onto the regular Gauntlet's.
const assert = require("node:assert/strict");
const { test, before } = require("node:test");
const { Server } = require("../dist/Server");
Server.installProductionPathResolver();
const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");
const { MODES } = require("../plugins/minigames/gauntlet/Items.Gauntlet");

let core;
before(async () => {
  await CachePipeline.initialize();
  core = PluginManager.getCoreApi();
  require("../plugins/items/ItemDefinitionLoader.plugin").register({ log() {}, onPlayerLogin() {}, registerContentEndpoint() {} });
});

test("Gauntlet crystal gear and tools have no level requirements", () => {
  const player = new Player(null);
  const ids = Object.values(MODES).flatMap((mode) => [
    mode.axe, mode.pickaxe, mode.harpoon, ...mode.helm, ...mode.body, ...mode.legs, ...mode.halberd, ...mode.staff, ...mode.bow,
  ]);
  assert.equal(ids.length, 2 * (3 + 18));
  for (const id of ids) {
    const definition = core.ItemDefinition.forId(id);
    assert.match(definition.getName(), /^(Crystal|Corrupted) /, `${id} is loaded`);
    assert.equal(core.EquipmentRequirements.getUnmet(player, definition), null, `${definition.getName()} (${id}) at level 1`);
  }
  // The Prifddinas crystal helm keeps its own (70 Defence, 50 Agility).
  assert.ok(core.EquipmentRequirements.getUnmet(player, core.ItemDefinition.forId(core.ItemIdentifiers.CRYSTAL_HELM)));
});
