import { strict as assert } from "node:assert";
import { processConstructionKeyboardInput } from "../game/widgets/input/widgetKeyboardInput";

// The build menu (458): a row's number shortcut (script 1631 sets script 1632 with the row's keys,
// "2" and "@") goes to that row's key listener, which builds it, instead of the chat line. Other
// keys still type into the chat line.
let buffer = "";
const rowKeys: number[] = [];
const row: any = { uid: (458 << 16) | 30, eventHandlers: { onKey: { scriptId: 1632, intArgs: [], objectArgs: ["2", "@"] } } };
const vm: any = {
    inputDialogType: 0, inputDialogWidgetId: -1, inputDialogString: "",
    invokeEventHandler: (w: any, type: string, event: any) => {
        assert.equal(w, row);
        assert.equal(type, "onKey");
        rowKeys.push(event.keyPressed);
        return true;
    },
};
const deps: any = {
    getVarManager: () => ({ getVarcString: () => buffer, setVarcString: (_id: number, text: string) => { buffer = text; } }),
    getCs2Vm: () => vm,
    setPendingInputDialogAction: () => {},
    setPendingTradeQuantityAction: () => {},
    executeScriptListener: () => {},
};
const widgetManager: any = {
    rootInterface: 458,
    interfaceParents: new Map(),
    findWidget: (group: number, child: number) => (group === 458 && child === 30 ? row : undefined),
};
const typed = (char: string) => ({ keyTyped: -1, keyPressed: char.charCodeAt(0) });
const input: any = { keyEvents: [typed("2"), typed("3"), typed("@")] };
assert.equal(processConstructionKeyboardInput(deps, input, widgetManager), true);
assert.deepEqual(rowKeys, ["2".charCodeAt(0), "@".charCodeAt(0)], "the row's keys reach its listener");
assert.equal(buffer, "3", "another key still types into the chat line");

// A menu with no row listeners types every key, as before.
rowKeys.length = 0;
buffer = "";
widgetManager.findWidget = () => undefined;
processConstructionKeyboardInput(deps, { keyEvents: [typed("2")] } as any, widgetManager);
assert.deepEqual(rowKeys, []);
assert.equal(buffer, "2");
console.log("build-menu-shortcut.test.ts: ok");
