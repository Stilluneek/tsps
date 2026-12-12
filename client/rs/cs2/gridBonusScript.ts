import { Opcodes } from "./Opcodes";
import type { Script } from "./Script";

/**
 * Grid Master's Bonus Effects panel (cache script 8149, bingo_redraw_info_content) writes its
 * rate lines from constants in the script, not from data: "Minigame Points x4", "Farming
 * Tickrate x5". This server's grid uses other rates (server/plugins/modes/gridmaster/data/
 * custom-grid.json `rates` and `combatXp`), so the panel is patched to match them and to list
 * the extra combat XP multiplier. Keep these in step with that file.
 *
 * The patch finds each line by its label, so a cache whose script moved things around is left
 * alone (with a warning) rather than broken.
 */
export const GRID_BONUS_SCRIPT_ID = 8149;

/** Rate lines whose multiplier constant is replaced: label -> the multiplier shown. */
export const GRID_BONUS_RATES: Readonly<Record<string, number>> = {
    "Minigame Points": 5,
    "Farming Tickrate": 8,
};

/** A line added after the last rate line. */
export const GRID_BONUS_EXTRA_LINES: ReadonlyArray<{ label: string; value: string; description: string }> = [
    {
        label: "Combat XP",
        value: "1.5x",
        description: "Attack, Strength, Defence, Prayer, Ranged and Magic experience is multiplied by a further 1.5.",
    },
];

/** The label of the line the extra lines follow. */
const LAST_RATE_LABEL = "Slayer Points";
/** The script that draws one line: (…, label, value, width, description, graphic, sprite name). */
const DRAW_LINE_SCRIPT = 8151;

const BRANCHES = new Set<number>([
    Opcodes.JUMP, Opcodes.IF_ICMPNE, Opcodes.IF_ICMPEQ, Opcodes.IF_ICMPLT, Opcodes.IF_ICMPGT,
    Opcodes.IF_ICMPLE, Opcodes.IF_ICMPGE, Opcodes.IF_LCMPNE, Opcodes.IF_LCMPEQ, Opcodes.IF_LCMPLT,
    Opcodes.IF_LCMPGT, Opcodes.IF_LCMPLE, Opcodes.IF_LCMPGE,
]);

type Op = [opcode: number, int: number, str?: string];

let warned = false;
function giveUp(reason: string): false {
    if (!warned) {
        warned = true;
        console.warn(`[cs2] Grid Master Bonus Effects patch skipped: ${reason}`);
    }
    return false;
}

/**
 * A rate line is: iconst N, iconst 1, sub, iconst 0, if_icmpne, jump, iload, iload, iload,
 * sconst <label>, sconst "x", iconst N, tostring, join_string. Returns the label's index.
 */
function rateLine(script: Script, label: string): number {
    const at = script.stringOperands.indexOf(label);
    if (at < 9) return -1;
    const ops = script.instructions;
    const ints = script.intOperands;
    const shown = at + 2;
    const gate = at - 9;
    if (ops[at] !== Opcodes.SCONST || script.stringOperands[at + 1] !== "x") return -1;
    if (ops[shown] !== Opcodes.ICONST || ops[gate] !== Opcodes.ICONST || ints[gate] !== ints[shown]) return -1;
    return at;
}

/** The index just after the 8151 call (and its three istores) that draws the line at `label`. */
function lineEnd(script: Script, label: number): number {
    for (let pc = label; pc < script.instructions.length; pc++) {
        if (script.instructions[pc] === Opcodes.INVOKE && script.intOperands[pc] === DRAW_LINE_SCRIPT) {
            const end = pc + 4;
            for (let i = pc + 1; i < end; i++) if (script.instructions[i] !== Opcodes.ISTORE) return -1;
            return end;
        }
    }
    return -1;
}

/** Inserts `ops` before instruction `at`, keeping every jump and switch on its target. */
function insert(script: Script, at: number, ops: Op[]): void {
    const n = ops.length;
    const oldOps = script.instructions;
    const oldInts = script.intOperands;
    const moved = (pc: number) => (pc < at ? pc : pc + n);
    // A branch to `at` from before it now runs the inserted lines; any other target moves with its code.
    const retarget = (from: number, offset: number) => {
        const target = from + 1 + offset;
        const newTarget = target < at || (target === at && from < at) ? target : target + n;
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

/** The ops that draw one extra line, copied from how the last rate line calls 8151. */
function extraLineOps(script: Script, lastLabel: number, line: (typeof GRID_BONUS_EXTRA_LINES)[number]): Op[] | null {
    const ops = script.instructions;
    const ints = script.intOperands;
    // iload a, iload b, iload c just before the label; iload width after the joined value.
    const loads = [lastLabel - 3, lastLabel - 2, lastLabel - 1, lastLabel + 5];
    if (loads.some((pc) => ops[pc] !== Opcodes.ILOAD) || ops[lastLabel + 4] !== Opcodes.JOIN_STRING) return null;
    const end = lineEnd(script, lastLabel);
    if (end < 0) return null;
    const stores: Op[] = [end - 3, end - 2, end - 1].map((pc) => [Opcodes.ISTORE, ints[pc]]);
    return [
        [Opcodes.ILOAD, ints[loads[0]]],
        [Opcodes.ILOAD, ints[loads[1]]],
        [Opcodes.ILOAD, ints[loads[2]]],
        [Opcodes.SCONST, 0, line.label],
        [Opcodes.SCONST, 0, line.value],
        [Opcodes.ILOAD, ints[loads[3]]],
        [Opcodes.SCONST, 0, line.description],
        [Opcodes.ICONST, -1],
        [Opcodes.SCONST, 0, ""],
        [Opcodes.INVOKE, DRAW_LINE_SCRIPT],
        ...stores,
    ];
}

/** Patches the parsed Bonus Effects script in place. Returns whether it was patched. */
export function patchGridBonusScript(script: Script): boolean {
    const lines = Object.keys(GRID_BONUS_RATES).map((label) => [label, rateLine(script, label)] as const);
    const missing = lines.find(([, at]) => at < 0);
    if (missing) return giveUp(`no "${missing[0]}" line`);
    const last = rateLine(script, LAST_RATE_LABEL);
    if (last < 0) return giveUp(`no "${LAST_RATE_LABEL}" line`);
    const extra: Op[] = [];
    for (const line of GRID_BONUS_EXTRA_LINES) {
        const ops = extraLineOps(script, last, line);
        if (!ops) return giveUp(`"${LAST_RATE_LABEL}" isn't drawn the expected way`);
        extra.push(...ops);
    }
    for (const [label, at] of lines) {
        script.intOperands[at - 9] = GRID_BONUS_RATES[label];
        script.intOperands[at + 2] = GRID_BONUS_RATES[label];
    }
    insert(script, lineEnd(script, last), extra);
    return true;
}
