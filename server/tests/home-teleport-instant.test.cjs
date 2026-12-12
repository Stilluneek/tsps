// Run after `yarn build`: node --test tests/home-teleport-instant.test.cjs
// `HomeTeleports:instantCast`: the home teleport as the spellbook's ordinary teleport, with the
// landing's cooldown; off, the long cast as in OSRS.
const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dist/Server").Server.installProductionPathResolver();

const { CacheDefinitions } = require("../src/main/typescript/elvarg/game/cache/CacheDefinitions");
const HomeTeleports = require("../plugins/combat/HomeTeleports.plugin");
const Sequence = require("../plugins/combat/HomeTeleportSequence");

function world(instant) {
  const calls = { teleports: [], tasks: [] };
  const core = {
    Location: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } },
    WorldDefinition: { isMembersWorld: () => true },
    CombatFactory: { inCombat: () => false },
    TeleportHandler: {
      checkReqs: () => true,
      confirm: (player, destination, go) => go(),
      teleport: (player, to, type, warning, onArrival) => { calls.teleports.push({ to, type }); onArrival(); },
      onTeleporting() {},
    },
    TaskManager: { submit: (task) => calls.tasks.push(task) },
    Task: class { constructor() {} stop() {} isRunning() { return true; } },
    Animation: { DEFAULT_RESET_ANIMATION: 0 },
    Graphic: class {},
    PluginManager: { emitCustomEvent() {} },
  };
  const api = {
    core,
    getPluginConfig: (key, fallback) => (key === "HomeTeleports:instantCast" ? instant : fallback),
    persistAttribute() {}, onInterfaceActionClick() {}, onItemAction() {}, onPlayerLogin() {}, onCustomEvent() {},
  };
  HomeTeleports.register(api);
  return calls;
}

function player() {
  const attributes = new Map();
  const configs = [];
  const sender = { sendConfig: (id, value) => (configs.push([id, value]), sender), sendVarbit: () => sender };
  return {
    configs,
    getAttribute: (key) => attributes.get(key),
    setAttribute: (key, value) => attributes.set(key, value),
    getPacketSender: () => sender,
    getSpellbook: () => ({ getTeleportType: () => "NORMAL" }),
    sendMessage() {},
    getMovementQueue: () => ({ isMoving: () => false, hasSteps: () => false, getPath: () => [], size: () => 0 }),
    getLocation: () => ({ clone: () => ({}) }),
    performAnimation() {}, performGraphic() {},
  };
}

test("instant: the spellbook's ordinary teleport home, and the cooldown starts on landing", (t) => {
  t.mock.method(CacheDefinitions, "getSpellName", () => "Lumbridge Home Teleport");
  const calls = world(true);
  const who = player();
  HomeTeleports._test.castHomeTeleport({ player: who, buttonId: 1, opId: 1 });
  assert.equal(calls.teleports.length, 1, "one ordinary teleport");
  assert.deepEqual([calls.teleports[0].to.x, calls.teleports[0].to.y, calls.teleports[0].type], [3222, 3218, "NORMAL"]);
  assert.equal(calls.tasks.length, 0, "no long cast");
  assert.ok(who.getAttribute(HomeTeleports._test.LAST_HOME_TELEPORT_ATTRIBUTE) > 0, "the cooldown starts");
  const again = { player: who, buttonId: 1, opId: 1 };
  HomeTeleports._test.castHomeTeleport(again);
  assert.equal(calls.teleports.length, 1, "and holds the next one back");
});

test("off (as in OSRS): the long cast", (t) => {
  t.mock.method(CacheDefinitions, "getSpellName", () => "Lumbridge Home Teleport");
  const calls = world(false);
  assert.equal(HomeTeleports._test.instantCast(), false);
  HomeTeleports._test.castHomeTeleport({ player: player(), buttonId: 1, opId: 1 });
  assert.equal(calls.teleports.length, 0);
  assert.equal(calls.tasks.length, 1, "the sit-down cast's task");
  assert.equal(Sequence.LAND_TICK, 24);
});
