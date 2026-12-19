import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { GRID_ORB_SCRIPT_ID, LAST_DESTINATION_TRIGGER_ARG, patchGridTeleportsButton, TELEPORTS_BUTTON_SPRITE, TELEPORTS_TRIGGER_ARG } from "../rs/cs2/gridTeleportsButton";
import { assembleRs2asm } from "../rs/cs2/rs2asm";
import { Opcodes } from "../rs/cs2/Opcodes";
import { createCacheVm } from "../scripts/cache/cs2-sweep";

// A script of another shape is left alone.
const other = assembleRs2asm(`.id 1\n   iconst 0\n   return`);
assert.equal(patchGridTeleportsButton(other), false);
assert.deepEqual([...other.instructions], [Opcodes.ICONST, Opcodes.RETURN]);

if (!existsSync(resolve(__dirname, "../../server/caches/caches.json"))) {
    console.log("Grid Master teleports button: ok (no server cache, cache script checks skipped)");
    process.exit(0);
}

// The real orb script (8222), loaded through the client's loader (patched), run on the orbs
// interface (160) the way its onLoad (8220) runs it.
const { vm, scripts } = createCacheVm();
const wm: any = vm.context.widgetManager;
const vars: any = vm.context.varManager;
wm.rootInterface = 161;
wm.loadGroup(160);
const root = (160 << 16) | 0;
const orb = (160 << 16) | 1;
const script: any = scripts.load(GRID_ORB_SCRIPT_ID);
const silenced = console.warn;
const children = () => (wm.getWidgetByUid(root)?.children ?? []).filter(Boolean);
const run = () => {
    vm.intStackSize = vm.stringStackSize = vm.longStackSize = 0;
    vm.execute(script, [root, orb], []);
};

// Grid Master on (varp 4920 bit 3, script 8216(3)): the orb, then the button to its right.
vars.setVarp(4920, 1 << 3);
run();
const made = children();
const button = made.find((child: any) => child.spriteId === TELEPORTS_BUTTON_SPRITE);
assert.ok(button, `a teleports button among ${made.length} children`);
const orbButton = made.find((child: any) => child.opBase?.includes("Grid Master"));
assert.ok(orbButton, "the orb itself");
assert.equal(button.opBase, "<col=ff9040>Teleports</col>");
assert.deepEqual(button.actions?.slice(0, 2), ["Open", "Last Destination"]);
assert.deepEqual(button.onOp?.slice(0, 5), [8224, -2147483645, -2147483643, orb, -2147483644], "the orb's trigger, with the op clicked");
assert.deepEqual([TELEPORTS_TRIGGER_ARG, LAST_DESTINATION_TRIGGER_ARG], [1, 2], "Open sends 1, Last Destination 2");
assert.deepEqual(orbButton.onOp?.slice(0, 5), [8224, -2147483645, -2147483643, orb, 0], "the orb's own still sends 0");
assert.deepEqual([button.rawWidth, button.rawHeight], [24, 24]);
// The orb's onop runs 9124 first, which triggers op 1 on the layer's child at the orb's param 2343:
// the button mustn't be that child, or a click on the orb clicks it too.
const kids = wm.getWidgetByUid(root).children;
const orbParams: Map<number, number> = orbButton.params instanceof Map ? orbButton.params : new Map(Object.entries(orbButton.params ?? {}).map(([k, v]) => [Number(k), v as number]));
assert.notEqual(kids[orbParams.get(2343) ?? -1], button, "the orb's linked slot (param 2343) is not the button");
const orbX = orbButton.rawX;
assert.equal(Math.abs(button.rawX - orbX), 36, `beside the orb (orb ${orbX}, button ${button.rawX})`);
assert.equal(button.rawY, orbButton.rawY + 5);
assert.equal(button.xPositionMode, orbButton.xPositionMode);

// Not a Grid Master world: no orb, no button.
vars.setVarp(4920, 0);
run();
assert.equal(children().some((child: any) => child.spriteId === TELEPORTS_BUTTON_SPRITE), false);
console.warn = silenced;
console.log("Grid Master teleports button: ok");
