import assert from "node:assert/strict";

import { ExitGuardPlugin } from "../game/plugins/exitguard/ExitGuardPlugin";
import { MonsterExaminePlugin } from "../game/plugins/monsterexamine/MonsterExaminePlugin";
import { TouchControlsPlugin } from "../game/plugins/touchcontrols/TouchControlsPlugin";
import { VoiceChatPlugin } from "../game/plugins/voice/VoiceChatPlugin";
import { BarrowsMoundsPlugin } from "../game/plugins/barrows/BarrowsMoundsPlugin";
import { WeaponChargesPlugin } from "../game/plugins/weaponcharges/WeaponChargesPlugin";

// Plugins RuneLite does not have are a choice: listed under Plugins and off until turned on.
// This world turns Monster Examine on (its drops at normal or boosted rates), and Weapon Charges
// (the worn weapon's charges on its slot), and Barrows Mounds.
assert.equal(MonsterExaminePlugin.descriptor.enabledByDefault, true);
assert.equal(WeaponChargesPlugin.descriptor.enabledByDefault, true);
assert.equal(BarrowsMoundsPlugin.descriptor.enabledByDefault, true);
const stillOn = [ExitGuardPlugin, TouchControlsPlugin, VoiceChatPlugin]
    .filter((plugin) => plugin.descriptor.enabledByDefault !== false || plugin.descriptor.hidden === true)
    .map((plugin) => plugin.descriptor.name);
assert.deepEqual(stillOn, []);

console.log("custom-plugin-defaults: ok");
