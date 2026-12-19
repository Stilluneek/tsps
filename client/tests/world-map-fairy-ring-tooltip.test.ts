/**
 * Every fairy ring's world map tooltip names its code (ours). The cache's tooltip script (7317)
 * shows "Fairy ring (CKR)" only when 7866, the ring's travel-log check, says it was visited; the VM
 * answers that check yes when the tooltip script asks, and leaves every other caller to the cache.
 */
import assert from "node:assert/strict";

import { resolveCacheDecodeProfile } from "../rs/cache/CacheDecodeProfile";
import { Cs2Vm } from "../rs/cs2/Cs2Vm";
import { Opcodes } from "../rs/cs2/Opcodes";
import { parseScriptFromBytes, type Script } from "../rs/cs2/Script";
import { FAIRY_RING_LOGGED_SCRIPT, FAIRY_RING_TOOLTIP_SCRIPT } from "../game/worldMap/fairyRingTooltip";

const profile = resolveCacheDecodeProfile({ game: "oldschool", revision: 237 });

type Instruction = { opcode: number; int?: number; string?: string };

/** Assembles a script the same way the cache stores one. */
function assemble(
    id: number,
    name: string,
    body: Instruction[],
    args: { int: number; obj: number },
): Script {
    const bytes: number[] = [];
    const u8 = (v: number) => bytes.push(v & 0xff);
    const u16 = (v: number) => (u8(v >> 8), u8(v));
    const u32 = (v: number) => (u16(v >> 16), u16(v));

    for (const char of name) u8(char.charCodeAt(0));
    u8(0);

    for (const { opcode, int = 0, string } of body) {
        u16(opcode);
        if (opcode === Opcodes.SCONST) {
            for (const char of string ?? "") u8(char.charCodeAt(0));
            u8(0);
        } else if (opcode === Opcodes.RETURN) {
            u8(int);
        } else if (opcode < 100) {
            u32(int);
        } else {
            u8(int);
        }
    }

    u32(body.length); // numOpcodes
    u16(0); // localIntCount
    u16(1); // localObjCount
    u16(0); // localLongCount
    u16(args.int); // intArgCount
    u16(args.obj); // objArgCount
    u16(0); // longArgCount
    u8(0); // switch block count
    u16(1); // switch block length, counting the count byte

    return parseScriptFromBytes(id, new Int8Array(bytes.map((b) => (b << 24) >> 24)), profile);
}

// Stands in for 7866: the ring is not in the travel log.
const logged = assemble(
    FAIRY_RING_LOGGED_SCRIPT,
    "fairyring_logged",
    [
        { opcode: Opcodes.ICONST, int: 0 },
        { opcode: Opcodes.RETURN, int: 0 },
    ],
    { int: 1, obj: 0 },
);
const scripts = new Map<number, Script>([[FAIRY_RING_LOGGED_SCRIPT, logged]]);
const vm = new Cs2Vm({
    loadScript: (id: number) => scripts.get(id),
    widgetManager: { beginBatch: () => {}, endBatch: () => {}, flushBatch: () => {} },
} as any);

function askLogged(callerId: number): number {
    const caller = assemble(
        callerId,
        "caller",
        [
            { opcode: Opcodes.ICONST, int: 21 },
            { opcode: Opcodes.INVOKE, int: FAIRY_RING_LOGGED_SCRIPT },
            { opcode: Opcodes.RETURN, int: 0 },
        ],
        { int: 0, obj: 0 },
    );
    vm.execute(caller);
    const answer = vm.intStack[vm.intStackSize - 1];
    assert.equal(vm.intStackSize, 1, "the ring's id was taken off the stack");
    return answer;
}

assert.equal(askLogged(FAIRY_RING_TOOLTIP_SCRIPT), 1, "the map tooltip always names the code");
assert.equal(askLogged(1), 0, "anything else still reads the travel log");

console.log("world-map-fairy-ring-tooltip.test.ts: all tests passed");
