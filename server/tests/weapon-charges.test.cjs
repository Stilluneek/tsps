// Run after `yarn build`: node --test tests/weapon-charges.test.cjs
// The worn weapon's charges reach the web client (Equipment tab count): every charged weapon's
// plugin answers "item:charges", and WeaponCharges sends the worn weapon's count when it changes.
// Real engine: every plugin loaded, a real Player.
process.env.DISABLE_PLAYER_BOTS = "1";
require("./helpers/isolated-plugin-runtime.cjs")("weapon-charges");
const assert = require("node:assert/strict");
const path = require("node:path");
const { before, after, test } = require("node:test");
require("../dist/Server").Server.installProductionPathResolver();
const { CachePipeline } = require("../dist/game/cache/CachePipeline");
const { PluginManager: PM } = require("../dist/plugins/PluginManager");
const { Player } = require("../dist/game/entity/impl/player/Player");
const { PlayerSession } = require("../dist/net/PlayerSession");
const WeaponCharges = require("../plugins/items/WeaponCharges.plugin");

let core;
let I;
let next = 9910;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, ".."));
  PM.loadFromDirectory(path.resolve(__dirname, "../plugins"));
  core = PM.getCoreApi();
  I = core.ItemIdentifiers;
  PM.emitServerStartup({});
});
after(() => PM.emitServerShutdown({}));

function wielder(t) {
  const channel = { kind: "test", remoteAddress: "127.0.0.1", isOpen: () => true, send: () => true, close() {}, onData() {}, onError() {}, onClose() {} };
  const p = new Player(new PlayerSession(channel));
  p.setIndex(next++);
  p.setUsername("charges" + p.getIndex());
  p.setRegistered(true);
  p.setAttribute("bot-skip-persistence", true);
  p.setLocation(new core.Location(3200, 3200, 0));
  t.after(() => { p.setRegistered(false); core.TaskManager.cancelTasks(p); });
  return p;
}

function wield(p, id, meta = {}) {
  const item = new core.Item(id);
  for (const [key, value] of Object.entries(meta)) item.setMetaValue(key, value);
  p.getEquipment().setItem(core.Equipment.WEAPON_SLOT, item);
  return item;
}

const chargesOf = (p) => WeaponCharges._test.chargesOf(p);

test("each charged weapon reports the charges it holds", (t) => {
  const p = wielder(t);
  const cases = [
    ["Toxic blowpipe (scales)", I.TOXIC_BLOWPIPE, { "toxic-blowpipe": { scales: 8000, dartId: I.DRAGON_DART, dartAmount: 300 } }, 8000],
    ["Scythe of vitur", I.SCYTHE_OF_VITUR, { "scythe-of-vitur-charges": 19870 }, 19870],
    ["Trident of the seas", I.TRIDENT_OF_THE_SEAS, { "trident-charges": 2500 }, 2500],
    ["Sanguinesti staff", I.SANGUINESTI_STAFF, { "sanguinesti-staff-charges": 4321 }, 4321],
    ["Obligator", I.OBLIGATOR, { "obligator-charges": 777 }, 777],
    ["Venator bow", I.VENATOR_BOW, { "venator-bow:charges": 1234 }, 1234],
    ["Bow of faerdhinen (new)", I.BOW_OF_FAERDHINEN, {}, 10000],
    ["Blade of saeldor (new)", I.BLADE_OF_SAELDOR, {}, 10000],
    ["Abyssal tentacle (new)", I.ABYSSAL_TENTACLE, {}, 10000],
    ["Arclight (new)", I.ARCLIGHT, {}, 1000],
  ];
  for (const [name, id, meta, expected] of cases) {
    wield(p, id, meta);
    assert.deepEqual(chargesOf(p), { itemId: id, charges: expected }, name);
  }
});

test("a weapon without charges reports nothing", (t) => {
  const p = wielder(t);
  wield(p, I.ABYSSAL_WHIP);
  assert.deepEqual(chargesOf(p), { itemId: -1, charges: null });
  p.getEquipment().setItem(core.Equipment.WEAPON_SLOT, new core.Item(-1));
  assert.deepEqual(chargesOf(p), { itemId: -1, charges: null });
});

test("the client hears only when the worn weapon or its count changes", (t) => {
  const p = wielder(t);
  const sent = [];
  const message = (data) => core.encodePluginMessage("weapon-charges", data);
  p.getSession().sendClientPacket = (packet) => sent.push(packet);
  const scythe = wield(p, I.SCYTHE_OF_VITUR, { "scythe-of-vitur-charges": 500 });
  WeaponCharges._test.update({ player: p });
  WeaponCharges._test.update({ player: p });
  assert.deepEqual(sent, [message({ itemId: I.SCYTHE_OF_VITUR, charges: 500 })]);
  scythe.setMetaValue("scythe-of-vitur-charges", 499);
  WeaponCharges._test.update({ player: p });
  assert.deepEqual(sent.at(-1), message({ itemId: I.SCYTHE_OF_VITUR, charges: 499 }));
  wield(p, I.ABYSSAL_WHIP);
  WeaponCharges._test.update({ player: p });
  assert.deepEqual(sent.at(-1), message({ itemId: -1, charges: null }), "unequipping clears the number");
  assert.equal(sent.length, 3);
});
