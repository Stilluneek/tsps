import { insertOps } from "./cs2Insert";
import { Opcodes } from "./Opcodes";
import type { Script } from "./Script";

/**
 * "Buy X" and "Sell X" in shops (ours: live shops stop at 50). The server asks how many for op 7
 * (ShopManager.X_OP), on the shop's stock (300:16) and on the side inventory (301:0).
 *
 * - shop_main_init (1074) gives each stock item Buy 1/5/10 (ops 2-4), Buy 50 (op 5) when its
 *   boolean asks, then Examine (op 10): the patch adds op 7 just before Examine, on both paths.
 *   Op 7 because the update script (1076) owns 6 (Value, when a quantity button makes Buy the
 *   left-click) and 9 (the extra "Buy N").
 * - 149 draws an inventory with five op names and passes "" (its local 5) for ops 6-9, to 153 and to
 *   the inventory's redraw: the patch passes a new local for op 7, "Sell X" when the inventory drawn
 *   is the shop's side panel, else "".
 *
 * Found by shape, so a cache whose scripts differ is left alone (with a warning).
 */
export const SHOP_MAIN_INIT_SCRIPT_ID = 1074;
export const INVENTORY_DRAW_SCRIPT_ID = 149;
export const BUY_X = "Buy X";
export const SELL_X = "Sell X";
export const X_OP = 7;
const SHOP_SIDE_COMPONENT = 301 << 16;
/** In 149's calls, the op names follow ops 1-5 (locals 0-4): op 6 is the first OLOAD 5, op 7 the second. */
const OP_NAME_LOCALS = [0, 1, 2, 3, 4, 5, 5, 5, 5];

let warned = false;
function giveUp(what: string): false {
    if (!warned) {
        warned = true;
        console.warn(`[cs2] shop ${what} skipped: the script's shape differs`);
    }
    return false;
}

/** Adds the Buy X op to shop_main_init's stock items. Returns whether it was patched. */
export function patchShopBuyX(script: Script): boolean {
    const ops = script.instructions;
    const ints = script.intOperands;
    const at = ops.findIndex((op, pc) => op === Opcodes.ICONST && ints[pc] === 10 &&
        ops[pc + 1] === Opcodes.SCONST && script.stringOperands[pc + 1] === "Examine" && ops[pc + 2] === Opcodes.CC_SETOP);
    if (at < 0) return giveUp(BUY_X);
    insertOps(script, at, [[Opcodes.ICONST, X_OP], [Opcodes.SCONST, 0, BUY_X], [Opcodes.CC_SETOP, ints[at + 2]]]);
    return true;
}

/** 149's op 7 name: "Sell X" for the shop's side inventory. Returns whether it was patched. */
export function patchShopSellX(script: Script): boolean {
    const ops = script.instructions;
    const ints = script.intOperands;
    // 0: sconst "", 1: ostore 5 - the empty name for ops 6-9.
    if (ops[0] !== Opcodes.SCONST || script.stringOperands[0] !== "" || ops[1] !== Opcodes.OSTORE || ints[1] !== 5) {
        return giveUp(SELL_X);
    }
    // Each run of nine op names (the call to 153, and the redraw's arguments): its op 7 load.
    const op7: number[] = [];
    for (let pc = 0; pc + OP_NAME_LOCALS.length <= ops.length; pc++) {
        if (OP_NAME_LOCALS.every((local, i) => ops[pc + i] === Opcodes.OLOAD && ints[pc + i] === local)) op7.push(pc + 6);
    }
    if (op7.length !== 2) return giveUp(SELL_X);
    const local = Math.max(script.localObjCount, 6);
    for (const pc of op7) ints[pc] = local;
    script.localObjCount = local + 1;
    insertOps(script, 2, [
        [Opcodes.SCONST, 0, ""],
        [Opcodes.OSTORE, local],
        [Opcodes.ILOAD, 0],
        [Opcodes.ICONST, SHOP_SIDE_COMPONENT],
        [Opcodes.IF_ICMPNE, 2],
        [Opcodes.SCONST, 0, SELL_X],
        [Opcodes.OSTORE, local],
    ]);
    return true;
}
