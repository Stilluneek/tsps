// Run after `yarn build`: node --test tests/echo-boots.test.cjs
// Echo boots' charges and recoil, and this world's Eternal echo (EchoBoots:eternalCrystals, 10 in world.json).
const assert = require("node:assert/strict");
const path = require("node:path");
const { test, before } = require("node:test");

const { Server } = require("../dist/Server");
Server.installProductionPathResolver();

const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");

const EchoBoots = require("../plugins/items/EchoBoots.plugin");
const T = EchoBoots._test;
let core;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  require("../plugins/items/ItemDefinitionLoader.plugin").register({ log() {}, registerContentEndpoint() {}, onPlayerLogin() {} });
  const api = PluginManager.createApi("EchoBootsTest");
  core = api.core;
  EchoBoots.register(api);
});

function fixture(bootsId, crystals = 0) {
  const player = new Player(null);
  const sender = new Proxy({}, { get: () => () => sender });
  player.getPacketSender = () => sender;
  const messages = [];
  player.sendMessage = (message) => messages.push(message);
  player.messages = messages;
  const boots = new core.Item(bootsId);
  player.getInventory().setItem(0, boots);
  // Echo crystals don't stack: one a slot.
  for (let slot = 1; slot <= crystals; slot++) player.getInventory().setItem(slot, new core.Item(core.ItemIdentifiers.ECHO_CRYSTAL));
  return { player, boots };
}

function at(x, y, size = 1) {
  return { getLocation: () => new core.Location(x, y, 0), getSize: () => size };
}

test("an echo crystal on guardian boots makes echo boots with 6,000 charges", () => {
  const { player, boots } = fixture(core.ItemIdentifiers.GUARDIAN_BOOTS, 1);
  T.crystalOnGuardianBoots({ player, usedItem: player.getInventory().get(1), usedWithItem: boots });
  assert.equal(boots.getId(), core.ItemIdentifiers.ECHO_BOOTS);
  assert.equal(T.charges(boots), 6000);
  assert.equal(T.infusion(boots), 1);
});

test("10 echo crystals, at once or over time, make the Eternal echo", () => {
  const { player, boots } = fixture(core.ItemIdentifiers.ECHO_BOOTS, 12);
  T.addCrystals(player, boots, 4);
  assert.equal(T.charges(boots), 24000);
  assert.equal(T.infusion(boots), 4);
  T.addCrystals(player, boots, 12);
  assert.equal(boots.getId(), T.ETERNAL_ECHO);
  assert.equal(player.getInventory().getAmount(core.ItemIdentifiers.ECHO_CRYSTAL), 2, "only the 6 still needed are used");
  assert.equal(T.charges(boots), Infinity);
  assert.deepEqual(core.ItemDefinition.forId(T.ETERNAL_ECHO).getBonuses(), [0, 0, 0, -3, -1, 40, 40, 40, 5, 32, 4, 0, 0, 5]);
});

test("the boots recoil 1 at an attacker in the 3x3 for a charge; the eternal ones for none", () => {
  for (const [id, spent] of [[core.ItemIdentifiers.ECHO_BOOTS, 1], [T.ETERNAL_ECHO, 0], [T.AVERNIC_ECHO_TREADS, 0]]) {
    const { player } = fixture(-1);
    const boots = new core.Item(id);
    boots.setMetaValue("echo-boots:charges", 10);
    player.getEquipment().set(core.Equipment.FEET_SLOT, boots);
    player.getLocation = () => new core.Location(3200, 3200, 0);
    const pending = [];
    const attacker = { ...at(3201, 3201), isNpc: () => true, getAsNpc() { return this; }, getId: () => 1, getCombat: () => ({ getHitQueue: () => ({ addPendingDamage: (hits) => pending.push(...hits) }) }) };
    T.onHitResolved({ attacker, target: player, hit: { getTotalDamage: () => 20 } });
    assert.deepEqual(pending.map((hit) => hit.getDamage()), [1], `item ${id}`);
    const far = { ...attacker, ...at(3203, 3200) };
    T.onHitResolved({ attacker: far, target: player, hit: { getTotalDamage: () => 20 } });
    T.onHitResolved({ attacker, target: player, hit: { getTotalDamage: () => 0 } });
    assert.equal(pending.length, 1, "not from further away, nor for a 0");
    if (id === core.ItemIdentifiers.ECHO_BOOTS) assert.equal(T.charges(boots), 10 - spent);
  }
});

test("Dismantle gives echo boots and the crystal; the crystal makes Avernic treads (max) into the Avernic echo treads", () => {
  const { player, boots } = fixture(T.ETERNAL_ECHO);
  T.dismantle({ player, item: boots });
  assert.equal(boots.getId(), core.ItemIdentifiers.ECHO_BOOTS);
  assert.equal(T.charges(boots), 0);
  assert.equal(player.getInventory().getAmount(T.ETERNAL_ECHO_CRYSTAL), 1);
  const treads = new core.Item(core.ItemIdentifiers.AVERNIC_TREADS_MAX_);
  player.getInventory().setItem(0, treads);
  T.setCrystal({ player, usedItem: player.getInventory().get(1), usedWithItem: treads });
  assert.equal(treads.getId(), T.AVERNIC_ECHO_TREADS);
  assert.equal(player.getInventory().getAmount(T.ETERNAL_ECHO_CRYSTAL), 0);
  assert.deepEqual(core.ItemDefinition.forId(T.AVERNIC_ECHO_TREADS).getBonuses(), [5, 5, 5, 11, 15, 41, 45, 45, 30, 30, 10, 3, 2, 2]);
});
