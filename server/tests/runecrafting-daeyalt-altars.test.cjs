const assert = require('node:assert/strict');
const path = require('node:path');
const { before, test } = require('node:test');

require('../dist/Server').Server.installProductionPathResolver();
const { CachePipeline } = require('../dist/game/cache/CachePipeline');
const { PluginManager } = require('../dist/plugins/PluginManager');
const { Player } = require('../dist/game/entity/impl/player/Player');
const { Item } = require('../dist/game/model/Item');

let core;

before(async () => {
  await CachePipeline.initialize(path.resolve(__dirname, '..'));
  core = PluginManager.getCoreApi();
  core.ObjectDefinition.init();
  const api = PluginManager.createApi('RunecraftingDaeyaltAltarsTest');
  require('../plugins/skills/Runecrafting.plugin').register(api);
});

let index = 1200;
function crafter(level, items) {
  const player = new Player(null, new core.Location(2585, 4838, 0));
  player.setIndex(index++);
  player.setUsername('daeyalt-altar-test');
  player.setRegistered(true);
  player.setNeedsPlacement(false);
  player.getSession = () => ({ sendClientPacket: () => true, write() {} });
  player.messages = [];
  player.sendMessage = text => player.messages.push(text);
  const skills = player.getSkillManager();
  skills.setCurrentLevels(core.Skill.RUNECRAFTING, level);
  player.xp = [];
  const addExperiences = skills.addExperiences.bind(skills);
  skills.addExperiences = (skill, xp) => {
    if (skill === core.Skill.RUNECRAFTING) player.xp.push(xp);
    return addExperiences(skill, xp);
  };
  for (const [id, amount] of items) player.getInventory().add(new Item(id, amount), false);
  return player;
}

function craft(player, objectId) {
  const object = new core.GameObject(objectId, player.getLocation(), 10, 0, null);
  const definition = core.ObjectDefinition.forPlayer(objectId, player);
  const event = { player, object, objectId, definition, clickType: 1, handled: false };
  return PluginManager.emitObjectInteraction(event);
}

test('the Fire Altar binds daeyalt essence first at 1.5 times the XP, then pure essence on a second click (Wiki: Daeyalt essence)', () => {
  const { ItemIdentifiers } = core;
  const player = crafter(14, [[ItemIdentifiers.DAEYALT_ESSENCE, 2], [ItemIdentifiers.PURE_ESSENCE, 3]]);
  const inventory = player.getInventory();
  // The league's "Craft a Rune Using Daeyalt Essence" hears the daeyalt bind, not the pure one.
  const used = [];
  PluginManager.createApi('DaeyaltUsedTest').onCustomEvent('runecrafting:daeyalt-used', (event) => used.push(event.player));

  assert.equal(craft(player, core.ObjectIdentifiers.ALTAR_37), true);
  assert.deepEqual(used, [player], 'one event for the daeyalt click');
  assert.equal(inventory.getAmount(ItemIdentifiers.DAEYALT_ESSENCE), 0);
  assert.equal(inventory.getAmount(ItemIdentifiers.PURE_ESSENCE), 3, 'the pure essence waits for a second click');
  assert.equal(inventory.getAmount(ItemIdentifiers.FIRE_RUNE), 2);
  assert.deepEqual(player.xp, [21]);

  craft(player, core.ObjectIdentifiers.ALTAR_37);
  assert.equal(inventory.getAmount(ItemIdentifiers.PURE_ESSENCE), 0);
  assert.equal(inventory.getAmount(ItemIdentifiers.FIRE_RUNE), 5);
  assert.deepEqual(player.xp, [21, 21]);
  assert.deepEqual(used, [player], 'the pure essence click sends none');
});

test('a pure-essence-only altar binds daeyalt essence held alone (Wiki: Daeyalt essence)', () => {
  const { ItemIdentifiers } = core;
  const player = crafter(27, [[ItemIdentifiers.DAEYALT_ESSENCE, 4]]);
  craft(player, core.ObjectIdentifiers.ALTAR_39);
  assert.equal(player.getInventory().getAmount(ItemIdentifiers.DAEYALT_ESSENCE), 0);
  assert.equal(player.getInventory().getAmount(ItemIdentifiers.COSMIC_RUNE), 4);
  assert.deepEqual(player.xp, [4 * 8 * 1.5]);
});

test('ours: a stack of noted essence used on an altar binds all of it at once', () => {
  const { ItemIdentifiers, ItemDefinition } = core;
  const notedPure = ItemDefinition.forId(ItemIdentifiers.PURE_ESSENCE).getNoteId();
  const notedRune = ItemDefinition.forId(ItemIdentifiers.RUNE_ESSENCE).getNoteId();
  const use = (player, itemId, objectId) => PluginManager.emitItemOnObject({ player, objectId, itemId, handled: false,
    object: new core.GameObject(objectId, player.getLocation(), 10, 0, null) });

  // The altar's own multiplier, as Craft-rune on unnoted essence gives it.
  const noted = crafter(27, [[notedRune, 7]]);
  const unnoted = crafter(27, [[ItemIdentifiers.RUNE_ESSENCE, 7]]);
  use(noted, notedRune, core.ObjectIdentifiers.ALTAR_33);
  craft(unnoted, core.ObjectIdentifiers.ALTAR_33);
  assert.equal(noted.getInventory().getAmount(notedRune), 0);
  assert.equal(noted.getInventory().getAmount(ItemIdentifiers.AIR_RUNE), unnoted.getInventory().getAmount(ItemIdentifiers.AIR_RUNE));
  assert.deepEqual(noted.xp, unnoted.xp);

  const player = crafter(27, [[notedPure, 500], [notedRune, 7]]);
  const inventory = player.getInventory();
  assert.equal(use(player, notedPure, core.ObjectIdentifiers.ALTAR_39), true);
  assert.equal(inventory.getAmount(notedPure), 0);
  assert.equal(inventory.getAmount(ItemIdentifiers.COSMIC_RUNE), 500);
  assert.deepEqual(player.xp, [500 * 8]);
  // The Cosmic Altar takes pure essence only: noted rune essence is left alone.
  use(player, notedRune, core.ObjectIdentifiers.ALTAR_39);
  assert.equal(inventory.getAmount(notedRune), 7);
});
