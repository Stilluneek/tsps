'use strict';
// Run after `yarn build`: node --test tests/bank-instant-unnote.test.cjs
// BankBooths:instantUnnote: a banknote used on a banker, bank booth or Grand Exchange booth is un-noted at once,
// with no "Un-note the banknotes?" question. Off (the default), the booths ask the same question as a banker.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test, before } = require('node:test');
const { Server } = require('../dist/Server');
Server.installProductionPathResolver();

before(async () => {
  await require('../dist/game/cache/CachePipeline').CachePipeline.initialize(path.resolve(__dirname, '..'));
});

const { PluginManager } = require('../dist/plugins/PluginManager');
const { NpcDefinition } = require('../dist/game/definition/NpcDefinition');
const { ItemDefinition } = require('../dist/game/definition/ItemDefinition');
const { Item } = require('../dist/game/model/Item');
const { Inventory } = require('../dist/game/model/container/impl/Inventory');

const BANKER = 2897;
const WOOL = 1737;
const NOTE = () => ItemDefinition.forId(WOOL).getNoteId();

function register(instant) {
  const hooks = {};
  const prompts = [];
  const api = new Proxy(PluginManager.createApi('BankBooths'), {
    get(target, property) {
      if (typeof property === 'string' && /^on[A-Z]/.test(property)) {
        // The manager's noted filter: a noted-only hook never sees an unnoted item, and the other way round.
        return (handler, filter) => { (hooks[property] ??= []).push((event) => {
          if (filter?.noted === undefined || filter.noted === ItemDefinition.forId(event.itemId).isNoted()) handler(event);
        }); };
      }
      if (property === 'getPluginConfig') {
        return (key, fallback) => (key === 'BankBooths:instantUnnote' ? instant : fallback);
      }
      if (property === 'sendMultiChatboxPrompt') return (player, title) => prompts.push(title);
      const value = target[property];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  require('../plugins/objects/BankBooths.plugin').register(api);
  return { hooks, prompts };
}

function makePlayer(amount, free = 27) {
  const sender = new Proxy({}, { get: () => () => sender });
  const messages = [];
  const player = {
    messages,
    sendMessage: (message) => messages.push(message),
    getDialogueManager: () => ({ getCurrent: () => null, startDialogues() { messages.push('dialogue'); } }),
    getPacketSender: () => sender,
  };
  const inventory = new Inventory(player);
  inventory.getItems()[0] = new Item(NOTE(), amount);
  for (let slot = 1 + free; slot < inventory.capacity(); slot++) inventory.getItems()[slot] = new Item(1, 1);
  player.getInventory = () => inventory;
  return player;
}

function useOnBanker({ hooks }, player) {
  const event = { player, definition: NpcDefinition.forId(BANKER), npcId: BANKER, target: {}, targetIndex: 1, interfaceId: 149,
    item: player.getInventory().forSlot(0), itemId: NOTE(), slot: 0, handled: false };
  for (const handler of hooks.onItemOnNpc) if (!event.handled) handler(event);
  return event;
}

function useOnObject({ hooks }, player, name) {
  const event = { player, object: { getDefinition: () => ({ getName: () => name }) }, objectId: 10060,
    item: player.getInventory().forSlot(0), itemId: NOTE(), itemSlot: 0, handled: false };
  for (const handler of hooks.onItemOnObject) if (!event.handled) handler(event);
  return event;
}

for (const [where, use] of [
  ['banker', useOnBanker],
  ['bank booth', (plugin, player) => useOnObject(plugin, player, 'Bank booth')],
  ['Grand Exchange booth', (plugin, player) => useOnObject(plugin, player, 'Grand Exchange booth')],
]) {
  test(`instant: notes used on a ${where} come back unnoted with no question`, () => {
    const plugin = register(true);
    const player = makePlayer(5);
    assert.equal(use(plugin, player).handled, true);
    assert.deepEqual(plugin.prompts, []);
    assert.equal(player.getInventory().getAmount(WOOL), 5);
    assert.equal(player.getInventory().getAmount(NOTE()), 0);
    assert.ok(player.messages.includes('The bank exchanges your banknotes for items.'), player.messages.join(' / '));
  });

  test(`off: a ${where} asks "Un-note the banknotes?" first`, () => {
    const plugin = register(false);
    const player = makePlayer(5);
    assert.equal(use(plugin, player).handled, true);
    assert.deepEqual(plugin.prompts, ['Un-note the banknotes?']);
    assert.equal(player.getInventory().getAmount(NOTE()), 5);
  });
}

test('instant: with the inventory nearly full, as many as fit come back', () => {
  const plugin = register(true);
  const player = makePlayer(10, 2);
  useOnObject(plugin, player, 'Bank booth');
  assert.equal(player.getInventory().getAmount(WOOL), 2);
  assert.equal(player.getInventory().getAmount(NOTE()), 8);
});

test('a booth with no room says so', () => {
  const plugin = register(true);
  const player = makePlayer(10, 0);
  useOnObject(plugin, player, 'Bank booth');
  assert.ok(player.messages.includes("You don't have any inventory space."));
  assert.equal(player.getInventory().getAmount(NOTE()), 10);
});
