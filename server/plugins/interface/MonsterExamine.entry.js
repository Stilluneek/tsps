const Layout = require('./monsterexamine/Layout.MonsterExamine');
const { buildDrops, groupRows, splitRows, plain } = require('./monsterexamine/Drops.MonsterExamine');
const { combatFacts, summary } = require('./monsterexamine/Facts.MonsterExamine');
const { canOpen, BESTIARY_GROUP_ID } = require('./monsterexamine/Access.MonsterExamine');
const lastRequest = new WeakMap();
const viewed = new WeakMap();
// The window's last subject, to redraw it when the rates switch; and who chose normal rates.
const views = new WeakMap();
const normalRates = new WeakSet();
const REQUEST_INTERVAL_MS = 500;
// Cache toplevel_mainmodal_background: -3 makes the native mount fill its
// available area in Resizable, while Fixed retains the cache's 512x334 pane.
const MAINMODAL_BACKGROUND_SCRIPT = 917;
const EXPANDED_MODAL_SIZE = -3;
const CLOSE_ON_INTERFACE_CLOSE_ATTRIBUTE = 'interface:close-on-interface-close';

function hasBestiary(api) {
  // The installed and enabled companion registers its native catalogue on startup.
  return Boolean(api.core.CustomInterfaceRegistry.get(BESTIARY_GROUP_ID));
}

function examine(api, event) {
  const { player, npc } = event;
  if (event.handled || !npc) return;
  const definition = npc.getCurrentDefinition(player);
  if (!definition?.isAttackable()) return;
  // Text fallback preserves bank, dialogue, trade, movement holds and cutscenes.
  if (!canOpen(api.core, player, [Layout.GROUP_ID])) return;
  const now = Date.now();
  if (now - (lastRequest.get(player) ?? 0) < REQUEST_INTERVAL_MS) return;
  lastRequest.set(player, now);
  show(api, player, npc, definition);
  event.handled = true;
}
/**
 * Opens the window on a monster; with `refresh` (the rates switch) only the drop list, its note and
 * the switch's caption are sent again, so the window, its scroll and the search text stay as they are.
 */
function show(api, player, npc, definition, dropNpc = npc, refresh = false) {
  const npcId = definition.getId();
  const query = { player, npc: dropNpc, npcId, source: null };
  api.emitCustomEvent('npc-drops:describe', query);
  const boosted = !normalRates.has(player);
  const boosts = { player, npc: dropNpc, npcId, multiplier: null };
  if (boosted) api.emitCustomEvent('npc-drops:boosts', boosts);
  const display = buildDrops(query.source, id => api.core.ItemDefinition.forId(id).getName(), boosts.multiplier);
  const rows = groupRows(display.rows);
  const parts = splitRows(rows);
  const sender = player.getPacketSender();
  if (refresh) {
    sendDrops(api, player, sender, rows, parts, display, boosted);
    return;
  }
  const lines = combatFacts(api.core, player, npc, definition);
  player.setInterfaceId(Layout.GROUP_ID);
  player.setAttribute(CLOSE_ON_INTERFACE_CLOSE_ATTRIBUTE, true);
  sender.sendInterfaceScript(MAINMODAL_BACKGROUND_SCRIPT, [-1, EXPANDED_MODAL_SIZE]);
  sender.sendSubInterface(Layout.MAIN_MODAL_UID, Layout.GROUP_ID, 0, {
    postScripts: [{ scriptId: MAINMODAL_BACKGROUND_SCRIPT, args: [-1, EXPANDED_MODAL_SIZE] },
      { scriptId: 227, args: [Layout.uid(Layout.C.FRAME), plain(definition.getName())] }],
  });
  const bestiaryAvailable = hasBestiary(api);
  for (const component of Layout.BESTIARY_COMPONENTS) {
    sender.sendInterfaceDisplayState(Layout.uid(component), !bestiaryAvailable);
  }
  sender.sendNpcHeadOnInterface(definition.getId(), Layout.uid(Layout.C.MODEL));
  sender.sendInterfaceAnimation(Layout.uid(Layout.C.MODEL), api.core.CacheDefinitions.getNpc(definition.getId()).idleSeqId ?? -1);
  sender.sendString(summary(npc, definition), Layout.uid(Layout.C.SUMMARY));
  sender.sendString(lines.join('<br>'), Layout.uid(Layout.C.FACTS));
  sender.sendString(String(12 + lines.reduce((height, line) => height + 14 * Math.max(1, Math.ceil(plain(line, 1000).length / 31)), 0)), Layout.uid(Layout.C.HEIGHT));
  player.getFrameUpdater().clear(Layout.uid(Layout.C.INPUT));
  sender.sendString('', Layout.uid(Layout.C.INPUT));
  sendDrops(api, player, sender, rows, parts, display, boosted);
  viewed.set(player, npcId);
  views.set(player, { npc, definition, dropNpc });
  if (bestiaryAvailable) api.emitCustomEvent('bestiary:view', { player, npcId });
}
function openDefinition(api, event) {
  const { player, npcId, fromGroupId, location } = event;
  if (event.handled || !Number.isInteger(npcId) || npcId < 0 || npcId >= api.core.CacheDefinitions.getCounts().npcs
    || !canOpen(api.core, player, [Layout.GROUP_ID, fromGroupId])) return;
  const definition = api.core.NpcDefinition.forId(npcId);
  if (!definition.isAttackable()) return;
  // The base NPC constructor only initializes a detached calculation subject.
  // Never NPC.create: registered implementations may start encounter machinery.
  const npc = new api.core.NPC(npcId, location ?? player.getLocation().clone());
  npc.getCurrentDefinition = () => definition;
  const dropNpc = location ? npc : { getCurrentDefinition: () => definition, getLocation: () => null };
  show(api, player, npc, definition, dropNpc);
  event.handled = true;
}
function navigation(api, event) {
  const { player, buttonId } = event;
  if (event.handled || player.getInterfaceId() !== Layout.GROUP_ID || !canOpen(api.core, player, [Layout.GROUP_ID])) return;
  const npcId = viewed.get(player);
  if (npcId === undefined || !hasBestiary(api)) return;
  const c = buttonId & 0xffff;
  const name = [Layout.C.BACK, Layout.C.BACK_TEXT].includes(c) ? 'bestiary:open'
    : [Layout.C.FIND, Layout.C.FIND_TEXT].includes(c) ? 'bestiary:find' : 'bestiary:clear';
  const request = { player, npcId, handled: false };
  api.emitCustomEvent(name, request);
  if (!request.handled && name === 'bestiary:find') {
    player.getPacketSender().sendMessage('The Bestiary has no known spawn locations for this creature.');
  }
  event.handled = true;
}
/** The drop list's rows, its note and the rates switch's caption. */
function sendDrops(api, player, sender, rows, parts, display, boosted) {
  const sentRows = parts.reduce((count, part) => count + part.length, 0);
  sender.sendString(`${sentRows < rows.length ? 'List capped. ' : ''}${display.note}`, Layout.uid(Layout.C.NOTE));
  Layout.DATA_COMPONENTS.forEach((component, index) => sender.sendString(JSON.stringify(parts[index] ?? []), Layout.uid(component)));
  sender.sendString(ratesLabel(api, player, boosted), Layout.uid(Layout.C.RATES_TEXT));
}
/** The switch's caption: the rates shown, and with boosts the player's drop boost (Grid Master's x8). */
function ratesLabel(api, player, boosted) {
  if (!boosted) return 'Normal rates';
  const profile = { player, rows: null, multiplier: 1 };
  api.emitCustomEvent('drops:boost-profile', profile);
  return profile.rows && profile.multiplier > 1 ? `<col=9fe870>Boosted rates</col> x${profile.multiplier}` : '<col=9fe870>Boosted rates</col>';
}
/** Switch rates: the same window redrawn with normal or boosted chances. */
function switchRates(api, event) {
  const { player } = event;
  if (event.handled || player.getInterfaceId() !== Layout.GROUP_ID) return;
  const view = views.get(player);
  if (!view) return;
  if (normalRates.has(player)) normalRates.delete(player); else normalRates.add(player);
  show(api, player, view.npc, view.definition, view.dropNpc, true);
  event.handled = true;
}
function forget({ player }) { lastRequest.delete(player); viewed.delete(player); views.delete(player); }
module.exports = {
  name: 'MonsterExamine',
  category: '@ Ghost Plugins @',
  description: 'Right-click a monster and choose Examine to see its combat stats, your estimated hit chance and searchable drop tables.',
  register(api) {
    api.registerCustomInterface(Layout.DEFINITION);
    api.onCustomEvent('world:npc-examine', examine.bind(null, api));
    api.onCustomEvent('monster-examine:open-definition', openDefinition.bind(null, api));
    api.onInterfaceActionButton(Layout.BESTIARY_COMPONENTS.map(Layout.uid), navigation.bind(null, api));
    api.onInterfaceActionButton(Layout.RATE_COMPONENTS.map(Layout.uid), switchRates.bind(null, api));
    api.onPlayerLogout(forget);
    api.onPlayerDisconnect(forget);
  },
  _test: { examine, combatFacts, openDefinition, navigation, switchRates, ratesLabel, Layout, MAINMODAL_BACKGROUND_SCRIPT, EXPANDED_MODAL_SIZE },
};
