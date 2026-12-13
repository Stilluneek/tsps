import assert from "node:assert/strict";

import { FishingConfig } from "../game/plugins/fishing/FishingConfig";
import { FishingPlugin } from "../game/plugins/fishing/FishingPlugin";
import * as Spot from "../game/plugins/fishing/FishingSpot";

const { findFishingSpot } = Spot;

// By name and options, as the server's Fishing plugin tells spots apart.
const cases: [string, string[], Spot.FishingSpot][] = [
    ["Fishing spot", ["Small Net", "Bait", null as any, null as any, null as any], Spot.SHRIMP],
    ["Fishing spot", ["Net", "Bait"], Spot.SHRIMP],
    ["Rod Fishing spot", ["Lure", "Bait"], Spot.SALMON],
    ["Fishing spot", ["Cage", "Harpoon"], Spot.LOBSTER],
    ["Fishing spot", ["Big Net", "Harpoon"], Spot.SHARK],
    ["Fishing spot", ["Net", "Harpoon"], Spot.SHARK],
    ["Fishing spot", ["Use-rod"], Spot.BARB_FISH],
    ["Fishing spot", ["Cage"], Spot.DARK_CRAB],
];
for (const [name, actions, spot] of cases) {
    assert.equal(findFishingSpot(1, name, actions), spot, `${name} ${actions.join("/")}`);
}
// By id where the same options mean other fish.
assert.equal(findFishingSpot(4316, "Fishing spot", ["Net", "Harpoon"]), Spot.MONKFISH, "Piscatoris");
assert.equal(findFishingSpot(6825, "Rod Fishing spot", ["Bait"]), Spot.ANGLERFISH);
assert.equal(findFishingSpot(7676, "Rod Fishing spot", ["Bait"]), Spot.INFERNAL_EEL);
assert.equal(findFishingSpot(4928, "Fishing spot", ["Bait"]), Spot.LAVA_EEL);
assert.equal(findFishingSpot(1497, "Fishing spot", ["Net", "Bait"]), Spot.CAVE_EEL, "frog spawn and eels, not shrimp");
// Not spots.
assert.equal(findFishingSpot(1, "Man", ["Talk-to", "Pickpocket"]), undefined);
assert.equal(findFishingSpot(1, "Fishing spot", ["Examine"]), undefined, "unknown options draw nothing");
// Every spot has an icon item.
for (const value of Object.values(Spot)) {
    if (typeof value === "object" && value && "icon" in value) assert.ok(value.icon > 0, value.name);
}

assert.notEqual(FishingPlugin.descriptor.enabledByDefault, false, "on by default, as RuneLite");
assert.equal(FishingConfig.group, "fishing");
console.log("fishing-plugin: ok");
