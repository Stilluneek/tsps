/**
 * Shared by the Echo tool relics (Power Miner, Lumberjack, Animal Wrangler): the tool's Toggle
 * cycles its modes (the data's `modes`, the first the default), kept in one attribute a tool, and
 * whether the player holds the tool (the Wiki: the effects work with it carried or wielded).
 * With Endless Harvest's bank toggle (Demonic Pacts' version, which a Grid Master custom grid can
 * give beside the tool), Toggle asks first: the tool's mode, or auto-banking on or off.
 */
const Common = require("./Common.LeagueRelics");

function modeAttribute(effect) {
  return `league:${effect.key}-mode`;
}

function mode(player, effect) {
  const current = player.getAttribute(modeAttribute(effect));
  return effect.modes.includes(current) ? current : effect.modes[0];
}

function holdsTool(core, player, effect) {
  const id = core.ItemIdentifiers[effect.tool];
  return player.getInventory().contains(id) || player.getEquipment().contains(id);
}

/** The Toggle option: the next mode round, or the choice of that and the auto-bank toggle. */
function toggle(core, effect, { player }) {
  const { on, toggle: row } = Common.autobankQuery(player);
  if (!row || !core.OptionDialogue) {
    nextMode(effect, player);
    return;
  }
  const choice = new core.OptionDialogue(0, {
    executeOption: (option) => {
      player.getPacketSender().sendInterfaceRemoval();
      if (Number(option) === 1) nextMode(effect, player);
      else if (Number(option) === 2) Common.api.emitCustomEvent("league:flip-toggle", { player, row });
    },
  }, `Change the ${effect.toolName}'s mode`, `Turn Endless Harvest auto-banking ${on ? "off" : "on"}`);
  player.getDialogueManager().startDialogues(new core.DialogueChainBuilder().add(choice));
}

/** The tool's next mode round, told in the data's words. */
function nextMode(effect, player) {
  const modes = effect.modes;
  const next = modes[(modes.indexOf(mode(player, effect)) + 1) % modes.length];
  player.setAttribute(modeAttribute(effect), next);
  player.sendMessage(Common.message("echoToggle", { tool: effect.toolName, mode: effect.modeText[next] }));
}

function attach(api, effect) {
  api.persistAttribute(modeAttribute(effect), effect.modes[0]);
  api.onItemAction(effect.toolName, { Toggle: toggle.bind(null, api.core, effect) });
}

module.exports = { attach, mode, holdsTool };
