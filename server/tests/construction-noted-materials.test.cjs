// Ours: noted planks (and any noted material) build furniture, after the inventory's unnoted ones.
const assert = require("node:assert/strict");
const path = require("node:path");
const { before, test } = require("node:test");
require("../dist/Server").Server.installProductionPathResolver();
const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");

let core, I, Data, House;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  core = PluginManager.getCoreApi();
  I = core.ItemIdentifiers;
  require("../plugins/skills/construction/Core.Construction").init(PluginManager.createApi("NotedMaterialsTest"));
  Data = require("../plugins/skills/construction/Data.Construction");
  House = require("../plugins/skills/construction/House.Construction");
});

function player() {
  const p = new Player(null);
  p.sendMessage = () => {};
  p.getInventory().refreshItems = () => {};
  for (const id of [I.HAMMER, I.SAW]) p.getInventory().add(new core.Item(id, 1), false);
  p.getInventory().add(new core.Item(I.STEEL_NAILS, 10), false);
  return p;
}

test("noted planks count for a build and are used after the unnoted ones", () => {
  const chair = Data.BUILDABLE_BY_KEY.get("CRUDE_WOODEN_CHAIR");
  const planks = chair.materials.find((m) => m.itemId === I.PLANK).amount;
  const noted = core.ItemDefinition.forId(I.PLANK).getNoteId();
  assert.ok(noted > 0);
  const p = player();
  assert.equal(typeof House.getBuildMaterials(p, null, undefined, chair), "object");
  assert.ok(!(House.getBuildMaterials(p, null, undefined, chair) instanceof Map), "no planks: refused");
  p.getInventory().add(new core.Item(I.PLANK, 1), false);
  p.getInventory().add(new core.Item(noted, 5), false);
  const materials = House.getBuildMaterials(p, null, undefined, chair);
  assert.ok(materials instanceof Map, "one plank and noted ones are enough");
  House.useMaterials(p, chair, materials);
  assert.equal(p.getInventory().getAmount(I.PLANK), 0, "the unnoted plank goes first");
  assert.equal(p.getInventory().getAmount(noted), 5 - (planks - 1));
});
