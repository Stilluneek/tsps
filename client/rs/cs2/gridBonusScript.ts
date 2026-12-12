import { Opcodes } from "./Opcodes";
import { insertOps as insert, type Op } from "./cs2Insert";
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
