import { strict as assert } from "node:assert";
import { GameState } from "@runelite/api/GameState";
import { EQUIPMENT_SIDE, INVENTORY, WORNITEMS } from "@runelite/api/gameval/InterfaceID";
import {
    WEAPON_CHARGES_CHANNEL, WeaponChargesPlugin, chargesColor, formatCharges, parseCharges,
} from "../game/plugins/weaponcharges/WeaponChargesPlugin";

// --- Counts as the game writes a stack -------------------------------------------------------
assert.equal(formatCharges(231), "231");
assert.equal(formatCharges(20_000), "20000", "a full scythe fits the slot in full");
assert.equal(formatCharges(150_000), "150K");
assert.equal(chargesColor(16_383), 0xffff00, "yellow, like the ammo slot");

// --- Messages: a weapon and a positive count, else nothing --------------------------------------
assert.deepEqual(parseCharges({ itemId: 12926, charges: 8000 }), { itemId: 12926, charges: 8000 });
assert.equal(parseCharges({ itemId: -1, charges: null }), undefined, "no charged weapon worn");
assert.equal(parseCharges({ itemId: 22325, charges: 0 }), undefined, "an empty weapon shows no 0");

// --- Only the worn weapon, never the same item in the inventory ---------------------------------
const SCYTHE = 22325;
const worn = { uid: (WORNITEMS << 16) | 18, itemId: SCYTHE, _absX: 100, _absY: 200, _absWidth: 36, _absHeight: 32 };
const inInventory = { uid: (INVENTORY << 16) | 0, itemId: SCYTHE, _absX: 10, _absY: 20, _absWidth: 36, _absHeight: 32 };
const besideStats = { uid: (EQUIPMENT_SIDE << 16) | 0, itemId: SCYTHE, _absX: 10, _absY: 20, _absWidth: 36, _absHeight: 32 };
const groups = new Map<number, any[]>([[WORNITEMS, [worn]], [INVENTORY, [inInventory]], [EQUIPMENT_SIDE, [besideStats]]]);
const client: any = {
    gameState: GameState.LOGGED_IN,
    widgetManager: { getWidgetsForGroup: (group: number) => groups.get(group) ?? [], isEffectivelyHidden: () => false },
};

(async () => {
    const plugin = new WeaponChargesPlugin(client);
    await plugin.start();
    assert.deepEqual(plugin.slots(), [], "nothing until the server says");
    assert.equal(plugin.widgetOverlay.signature(), "");

    plugin.onPluginMessage({ channel: WEAPON_CHARGES_CHANNEL, data: { itemId: SCYTHE, charges: 19_870 } } as any);
    assert.deepEqual(plugin.slots(), [{ x: 100, y: 200, w: 36, h: 32 }], "the Equipment tab's weapon slot only");
    assert.notEqual(plugin.widgetOverlay.signature(), "");

    plugin.onPluginMessage({ channel: "other", data: { itemId: 1, charges: 5 } } as any);
    assert.equal(plugin.current()?.charges, 19_870, "other channels are ignored");

    plugin.onPluginMessage({ channel: WEAPON_CHARGES_CHANNEL, data: { itemId: -1, charges: null } } as any);
    assert.deepEqual(plugin.slots(), [], "unequipping clears it");

    console.log("weapon-charges: ok");
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
