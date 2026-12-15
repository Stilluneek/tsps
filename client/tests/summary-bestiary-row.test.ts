import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { BESTIARY_ROW_HEIGHT, BESTIARY_ROW_TEXT, patchSummaryBestiaryRow, SUMMARY_ROWS_SCRIPT_ID } from "../rs/cs2/summaryBestiaryRow";
import { assembleRs2asm } from "../rs/cs2/rs2asm";
import { Opcodes } from "../rs/cs2/Opcodes";
import { createCacheVm } from "../scripts/cache/cs2-sweep";

// A script of another shape is left alone.
const silenced = console.warn;
console.warn = () => {};
const other = assembleRs2asm(`.id 1\n   iconst 0\n   return`);
assert.equal(patchSummaryBestiaryRow(other), false);
console.warn = silenced;
assert.deepEqual([...other.instructions], [Opcodes.ICONST, Opcodes.RETURN]);

if (!existsSync(resolve(__dirname, "../../server/caches/caches.json"))) {
    console.log("summary Bestiary row: ok (no server cache, cache script checks skipped)");
    process.exit(0);
}

const { scripts } = createCacheVm();
const script: any = scripts.load(SUMMARY_ROWS_SCRIPT_ID);
const calls = (s: any) => [...s.instructions].filter((op: number, pc: number) => op === Opcodes.INVOKE && s.intOperands[pc] === 3949).length;
const texts = (s: any) => s.stringOperands.filter((t: string | null) => t !== null);
// The loader has patched it already: a fourth full-width row, "Bestiary" with "Open", before the final return.
assert.ok(texts(script).includes(BESTIARY_ROW_TEXT), "the Bestiary row's text");
const at = script.stringOperands.indexOf(BESTIARY_ROW_TEXT);
assert.equal(script.stringOperands[at + 1], "Open");
assert.equal(calls(script), 6, "Total XP's two, Time Played's three, then the Bestiary's");
const n = script.instructions.length;
assert.deepEqual([script.instructions[n - 2], script.intOperands[n - 2], script.instructions[n - 1]], [Opcodes.ICONST, 0, Opcodes.RETURN]);
const label = script.stringOperands.indexOf("Time Played:");
assert.equal(script.intOperands[label - 2], BESTIARY_ROW_HEIGHT, "the last rows' height");
// Patched once only.
assert.equal(patchSummaryBestiaryRow(script), false);
assert.equal(calls(script), 6);
console.log("summary Bestiary row: ok");
