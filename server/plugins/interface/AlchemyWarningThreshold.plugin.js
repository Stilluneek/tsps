/**
 * All Settings > Notifications: "Minimum item value needed for Alchemy spells warning" (setting 66,
 * alchemy_warning_valuethreshold, varbit 6091). Clicking it asks "Set value threshold for alchemy
 * warnings:" (script 108; rsprox 338, 3275) and the number answered is saved through "settings:set"
 * and resent at login; a new account starts at 20000 (settings.json, rsprox: 703 of 703 default-state
 * logins). ValueWarnings.plugin.js compares an item's worth against it before an Alchemy cast.
 *
 * The alchemy spells' own "Warnings" op (spellbook 218:24 Low and 218:47 High Level Alchemy, op 10)
 * offers both alchemy warnings in the chatbox: the value threshold (the same prompt) and the
 * untradeable warning (setting 65, varbit 6092), each saved through "settings:set". Live's own
 * screen for that op is unrecorded; this asks the same two settings.
 */
const Value = require("./ValueWarning");

const SETTING_ID = 66;
const MAX_VALUE = 2147483647; // the varbit is 31 bits wide
const PROMPT = "Set value threshold for alchemy warnings:";
const UNTRADEABLE_SETTING_ID = 65;
const VALUE_VARBIT = 6091;
const UNTRADEABLE_VARBIT = 6092;
/** Spellbook (218) Low and High Level Alchemy, and their "Warnings" op. */
const ALCHEMY_SPELLS = [(218 << 16) | 24, (218 << 16) | 47];
const WARNINGS_OP = 10;

/** The spell's "Warnings" op: both alchemy warnings, as chatbox options. */
function warningsOp(event) {
  if (Number(event.opId ?? event.action) !== WARNINGS_OP) return false;
  const { player } = event;
  const { DialogueChainBuilder, OptionDialogue } = pluginApi.core;
  const sender = player.getPacketSender();
  const threshold = Number(sender.getVarbit(VALUE_VARBIT)) || 0;
  const untradeables = (Number(sender.getVarbit(UNTRADEABLE_VARBIT)) || 0) === 1;
  const chain = new DialogueChainBuilder().add(new OptionDialogue(0, {
    executeOption: (option) => {
      sender.sendInterfaceRemoval();
      if (Number(option) === 1) Value.promptSetting(pluginApi, player, SETTING_ID, PROMPT, MAX_VALUE);
      else if (Number(option) === 2) {
        pluginApi.emitCustomEvent("settings:set", { player, settingId: UNTRADEABLE_SETTING_ID, value: untradeables ? 0 : 1 });
        player.sendMessage(`Untradeable item warnings for Alchemy are now ${untradeables ? "off" : "on"}.`);
      }
    },
  }, `Set value threshold (now ${threshold.toLocaleString("en-GB")} coins)`,
  `Turn untradeable item warnings ${untradeables ? "off" : "on"}`, "Cancel").setTitle("Alchemy warnings"));
  player.getDialogueManager().startDialogues(chain);
  return true;
}

function settingClicked(request) {
  if (request.settingId !== SETTING_ID) return;
  request.handled = true;
  Value.promptSetting(pluginApi, request.player, SETTING_ID, PROMPT, MAX_VALUE);
}

let pluginApi = null;

module.exports = {
  name: "AlchemyWarningThreshold",
  description: "Settings option for the item value above which casting Alchemy asks first, and the alchemy spells' Warnings op.",
  register(api) {
    pluginApi = api;
    api.onCustomEvent("settings:setting-clicked", settingClicked);
    api.onInterfaceActionButton(ALCHEMY_SPELLS, warningsOp);
  },
  _test: { settingClicked, warningsOp, setApi: (api) => { pluginApi = api; } },
};
