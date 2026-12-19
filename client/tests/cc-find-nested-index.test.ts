import assert from "node:assert/strict";
import { Opcodes } from "../rs/cs2/Opcodes";
import { createHandlerMap } from "../rs/cs2/handlers";

// cc_find on a child made inside a layer reads a per-cycle index of the component's nested
// children (the Grid Master grid's glow looks one up 80 times a cycle). It finds what a full
// search finds, the first in depth-first order, and a change to any dynamic children refreshes it.
const handlers = createHandlerMap();
const node = (childIndex: number, extra: object = {}): any => ({ uid: 9000 + childIndex, childIndex, type: 4, params: new Map(), ...extra });
const component: any = { uid: (926 << 16) | 16, type: 0, children: [] as any[] };
const outer = node(32, { type: 0, children: [] as any[] });
const inner = node(43, { type: 0, children: [] as any[] });
const glow = node(44);
inner.children[44] = glow;
outer.children[43] = inner;
component.children[32] = outer;
const manager: any = { dynamicChildrenVersion: 0, getWidgetByUid: (uid: number) => (uid === component.uid ? component : undefined),
    getStaticChildrenByParentUid: () => [], getGroup: () => ({}), isServerOwnedWidget: () => false };

function find(childIndex: number): any {
    const ctx: any = { intStack: [component.uid, childIndex], intStackSize: 2, activeWidget: null, dotWidget: null, widgetManager: manager,
        pushInt(v: number) { this.found = v; }, setActiveWidget(w: any) { this.activeWidget = w; }, setDotWidget(w: any) { this.dotWidget = w; } };
    handlers.get(Opcodes.CC_FIND)!(ctx, 0, null as any);
    return ctx.found ? ctx.activeWidget ?? ctx.scriptActiveWidget ?? true : null;
}

const first = find(44);
assert.ok(first, "a nested child is found");
assert.equal(find(99), null, "a missing one is not");
// A child with the same index made earlier in depth-first order wins once the children change.
const earlier = node(44);
component.children[5] = node(5, { type: 0, children: Object.assign([], { 44: earlier }) });
manager.dynamicChildrenVersion++;
const second = find(44);
assert.notEqual(second, first, "the index is rebuilt after a change");
console.log("cc-find-nested-index: ok");
