import assert from "node:assert/strict";
import { WidgetManager } from "../widgets/WidgetManager";

// A transparency change repaints the widget's own rect, not its whole root: the Grid Master grid's
// glow (script 8187) changes ten tiles' transparency every client tick, and a dirty root redrew the
// whole screen each frame.
const wm = new WidgetManager({ getIndex: () => undefined } as any);
const roots: unknown[] = [];
(wm as any).invalidateWidgetRender = (w: unknown) => roots.push(w);

const drawn = { uid: 1, _absX: 10, _absY: 20, _absWidth: 30, _absHeight: 40 } as any;
wm.invalidateWidgetPaint(drawn);
assert.deepEqual(wm.getPreciseDirtyWidgets(), [drawn], "a drawn widget redraws its own rect");
assert.equal(roots.length, 0, "and leaves its root clean");

const undrawn = { uid: 2 } as any;
wm.invalidateWidgetPaint(undrawn);
assert.deepEqual(roots, [undrawn], "a widget never drawn has no rect: its root redraws");
console.log("widget-transparency-repaint: ok");
