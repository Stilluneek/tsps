import { Opcodes } from "./Opcodes";
import type { Script } from "./Script";

/** One instruction to insert: opcode, int operand, and a string operand for sconst. */
export type Op = [opcode: number, int: number, str?: string];

const BRANCHES = new Set<number>([
    Opcodes.JUMP, Opcodes.IF_ICMPNE, Opcodes.IF_ICMPEQ, Opcodes.IF_ICMPLT, Opcodes.IF_ICMPGT,
    Opcodes.IF_ICMPLE, Opcodes.IF_ICMPGE, Opcodes.IF_LCMPNE, Opcodes.IF_LCMPEQ, Opcodes.IF_LCMPLT,
    Opcodes.IF_LCMPGT, Opcodes.IF_LCMPLE, Opcodes.IF_LCMPGE,
]);

/**
 * Inserts `ops` before instruction `at` of a parsed script, keeping every jump and switch on its
 * target. A branch from before `at` to `at` itself runs the inserted ops when `enterInserted` (the
 * default: they belong to the code that follows), or skips them (they belong to the code that
 * falls through to `at`). The inserted ops' own branches are relative to themselves.
 */
export function insertOps(script: Script, at: number, ops: Op[], enterInserted = true): void {
    const n = ops.length;
    const oldOps = script.instructions;
    const oldInts = script.intOperands;
    const moved = (pc: number) => (pc < at ? pc : pc + n);
    const retarget = (from: number, offset: number) => {
        const target = from + 1 + offset;
        const runsInserted = target === at && from < at && enterInserted;
        const newTarget = target < at || runsInserted ? target : target + n;
        return newTarget - moved(from) - 1;
    };
    const instructions = new Int32Array(oldOps.length + n);
    const intOperands = new Int32Array(oldInts.length + n);
    const strings: (string | null)[] = new Array(oldOps.length + n).fill(null);
    for (let pc = 0; pc < oldOps.length; pc++) {
        const to = moved(pc);
        instructions[to] = oldOps[pc];
        intOperands[to] = BRANCHES.has(oldOps[pc]) ? retarget(pc, oldInts[pc]) : oldInts[pc];
        strings[to] = script.stringOperands[pc] ?? null;
    }
    ops.forEach(([opcode, int, str], i) => {
        instructions[at + i] = opcode;
        intOperands[at + i] = int;
        strings[at + i] = str ?? null;
    });
    if (script.switches) {
        for (let pc = 0; pc < oldOps.length; pc++) {
            if (oldOps[pc] !== Opcodes.SWITCH) continue;
            const table = script.switches[oldInts[pc]];
            if (!table) continue;
            for (const [key, offset] of table) table.set(key, retarget(pc, offset));
        }
    }
    if (script.longOperands.length === oldOps.length) {
        const longs = new BigInt64Array(oldOps.length + n);
        for (let pc = 0; pc < oldOps.length; pc++) longs[moved(pc)] = script.longOperands[pc];
        script.longOperands = longs;
    }
    script.instructions = instructions;
    script.intOperands = intOperands;
    script.stringOperands = strings;
}
