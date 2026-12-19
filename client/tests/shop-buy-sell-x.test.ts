import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { BUY_X, patchShopBuyX, patchShopSellX, SELL_X, SHOP_MAIN_INIT_SCRIPT_ID, INVENTORY_DRAW_SCRIPT_ID, X_OP } from "../rs/cs2/shopBuySellX";
import { assembleRs2asm } from "../rs/cs2/rs2asm";
import { Opcodes } from "../rs/cs2/Opcodes";
import { createCacheVm } from "../scripts/cache/cs2-sweep";

// Scripts of another shape are left alone.
const silenced = console.warn;
console.warn = () => {};
const other = assembleRs2asm(`.id 1\n   iconst 0\n   return`);
assert.equal(patchShopBuyX(other), false);
assert.equal(patchShopSellX(other), false);
console.warn = silenced;
assert.deepEqual([...other.instructions], [Opcodes.ICONST, Opcodes.RETURN]);

if (!existsSync(resolve(__dirname, "../../server/caches/caches.json"))) {
    console.log("shop Buy X / Sell X: ok (no server cache, cache script checks skipped)");
    process.exit(0);
}

const { scripts } = createCacheVm();
const setOps = (script: any) => {
    const named: Array<[number, string]> = [];
    const ops = script.instructions;
    for (let pc = 2; pc < ops.length; pc++) {
        if (ops[pc] === Opcodes.CC_SETOP && ops[pc - 2] === Opcodes.ICONST && ops[pc - 1] === Opcodes.SCONST) {
            named.push([script.intOperands[pc - 2], script.stringOperands[pc - 1]]);
        }
    }
    return named;
};

// shop_main_init: Buy X as op 6, before Examine, and reached whether or not Buy 50 was added.
const main: any = scripts.load(SHOP_MAIN_INIT_SCRIPT_ID);
assert.equal(X_OP, 7);
assert.deepEqual(setOps(main).map(([op]) => op), [2, 3, 4, 5, X_OP, 10]);
assert.ok(setOps(main).some(([op, name]) => op === X_OP && name === BUY_X));
const buyX = main.stringOperands.indexOf(BUY_X) - 1;
const skip50 = main.instructions.findIndex((op: number) => op === Opcodes.JUMP);
// The jump that skips Buy 50 when the shop has none lands on Buy X, not past it.
const jumps = [...main.instructions].map((op: number, pc: number) => (op === Opcodes.JUMP || op === Opcodes.IF_ICMPEQ) ? pc + 1 + main.intOperands[pc] : -1);
assert.ok(jumps.includes(buyX), "the no-Buy-50 path runs Buy X");
assert.ok(skip50 >= 0);

// 149: op 7 is named Sell X only for the shop's side inventory (301:0), in the draw and the redraw.
const draw: any = scripts.load(INVENTORY_DRAW_SCRIPT_ID);
const local = draw.intOperands[3];
assert.deepEqual([...draw.instructions.slice(2, 9)], [Opcodes.SCONST, Opcodes.OSTORE, Opcodes.ILOAD, Opcodes.ICONST, Opcodes.IF_ICMPNE, Opcodes.SCONST, Opcodes.OSTORE]);
assert.equal(draw.intOperands[5], 301 << 16);
assert.equal(draw.stringOperands[7], SELL_X);
assert.ok(draw.localObjCount > local);
const nameRuns = [...draw.instructions].map((op: number, pc: number) => pc).filter((pc: number) =>
    [0, 1, 2, 3, 4, 5].every((l, i) => draw.instructions[pc + i] === Opcodes.OLOAD && draw.intOperands[pc + i] === l));
assert.equal(nameRuns.length, 2);
for (const pc of nameRuns) assert.deepEqual([...draw.intOperands.slice(pc + 5, pc + 9)], [5, local, 5, 5], "op 6 empty, op 7 the new name, 8-9 empty");

console.log("shop Buy X / Sell X: ok");
