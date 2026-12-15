import { insertOps, type Op } from "./cs2Insert";
import { Opcodes } from "./Opcodes";
import type { Script } from "./Script";

/**
 * A Bestiary row at the foot of the Character Summary (interface 712). Cache script 3310 draws the
 * summary's rows; its last, Time Played, is a full-width row from script 3949 (one of three calls,
 * by the reveal state), each then joining at the script's closing `iconst 0, return`. The patch adds
 * a fourth 3949 call there with the Time Played row's own arguments but the text "Bestiary" and the
 * op "Open": the next child of the click layer (712:3), which the server (SideJournalDefaults)
 * answers by opening the bestiary. To make room, both rows are drawn at BESTIARY_ROW_HEIGHT and the
 * paired boxes above (Combat Level to Collections Logged) at PAIR_ROW_HEIGHT.
 *
 * Found by its shape, so a cache whose script differs is left alone (with a warning).
 */
export const SUMMARY_ROWS_SCRIPT_ID = 3310;
export const BESTIARY_ROW_TEXT = "Bestiary";
/** The click layer's child the row becomes: Time Played is 7. */
export const BESTIARY_ROW_INDEX = 8;
/** Time Played's 24, less, so the two fit where the one did. */
export const BESTIARY_ROW_HEIGHT = 15;
/** The paired boxes' 40, less: the rest of the room. */
export const PAIR_ROW_HEIGHT = 31;
const CACHE_PAIR_ROW_HEIGHT = 40;

const FULL_ROW_SCRIPT = 3949;
const TIME_PLAYED_HEIGHT = 24;

let warned = false;
function giveUp(reason: string): false {
    if (!warned) {
        warned = true;
        console.warn(`[cs2] Character Summary Bestiary row skipped: ${reason}`);
    }
    return false;
}

/** Patches the parsed summary script in place. Returns whether it was patched. */
export function patchSummaryBestiaryRow(script: Script): boolean {
    const ops = script.instructions;
    const ints = script.intOperands;
    const strs = script.stringOperands;
    if (strs.includes(BESTIARY_ROW_TEXT)) return false;
    const end = ops.length - 1;
    if (ops[end] !== Opcodes.RETURN || ops[end - 1] !== Opcodes.ICONST || ints[end - 1] !== 0) {
        return giveUp("the script doesn't end as expected");
    }
    // The last 3949 call: the Time Played row, its 12 arguments before it and 5 results after.
    let call = -1;
    for (let pc = end; pc >= 0; pc--) if (ops[pc] === Opcodes.INVOKE && ints[pc] === FULL_ROW_SCRIPT) { call = pc; break; }
    if (call < 12 || call + 6 !== end - 1) return giveUp("no Time Played row before the return");
    // 3949(layer, list, y, index, height, icon, text, op, a, b, font, font): five locals, the icon's
    // iconst -1, the text and op (built from strings), two more locals and the two fonts.
    let icon = -1;
    for (let pc = call - 1; pc >= 5; pc--) if (ops[pc] === Opcodes.ICONST && ints[pc] === -1 && ops[pc + 1] === Opcodes.OLOAD) { icon = pc; break; }
    if (icon < 5) return giveUp("no row icon argument");
    const leading = [5, 4, 3, 2, 1].map((back) => icon - back);
    const trailing = [call - 4, call - 3];
    const fonts = [call - 2, call - 1];
    if ([...leading, ...trailing].some((pc) => ops[pc] !== Opcodes.ILOAD) || fonts.some((pc) => ops[pc] !== Opcodes.ICONST)) {
        return giveUp("the row's arguments aren't as expected");
    }
    const stores = [1, 2, 3, 4, 5].map((i) => call + i);
    if (stores.some((pc) => ops[pc] !== Opcodes.ISTORE)) return giveUp("the row's results aren't stored");
    // The height local (the fifth argument) is set to 24 just before "Time Played:".
    const heightLocal = ints[leading[4]];
    const timeLabel = strs.findIndex((s) => s === "Time Played:");
    const heightSet = timeLabel - 2;
    if (heightSet < 0 || ops[heightSet] !== Opcodes.ICONST || ints[heightSet] !== TIME_PLAYED_HEIGHT
        || ops[heightSet + 1] !== Opcodes.ISTORE || ints[heightSet + 1] !== heightLocal) {
        return giveUp("no Time Played height");
    }
    // The paired boxes' height: the first `iconst 40, istore <height>`.
    const pairSet = ops.findIndex((op, pc) => op === Opcodes.ICONST && ints[pc] === CACHE_PAIR_ROW_HEIGHT
        && ops[pc + 1] === Opcodes.ISTORE && ints[pc + 1] === heightLocal);
    if (pairSet < 0 || pairSet > heightSet) return giveUp("no paired boxes' height");
    const row: Op[] = [
        ...leading.map((pc): Op => [Opcodes.ILOAD, ints[pc]]),
        [Opcodes.ICONST, -1],
        [Opcodes.SCONST, 0, BESTIARY_ROW_TEXT],
        [Opcodes.SCONST, 0, "Open"],
        ...trailing.map((pc): Op => [Opcodes.ILOAD, ints[pc]]),
        ...fonts.map((pc): Op => [Opcodes.ICONST, ints[pc]]),
        [Opcodes.INVOKE, FULL_ROW_SCRIPT],
        ...stores.map((pc): Op => [Opcodes.ISTORE, ints[pc]]),
    ];
    // Every Time Played branch joins at the closing iconst: the row comes after whichever ran.
    insertOps(script, end - 1, row, true);
    // insertOps replaced the operand array; the heights are before the insertion, at the same index.
    script.intOperands[heightSet] = BESTIARY_ROW_HEIGHT;
    script.intOperands[pairSet] = PAIR_ROW_HEIGHT;
    return true;
}
