import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { IndexType } from "../rs/cache/IndexType";
import { GRID_BONUS_SCRIPT_ID, patchGridBonusScript } from "../rs/cs2/gridBonusScript";
import { Opcodes } from "../rs/cs2/Opcodes";
import { assembleRs2asm } from "../rs/cs2/rs2asm";
import { parseScriptFromBytes, type Script } from "../rs/cs2/Script";
import { createCacheVm } from "../scripts/cache/cs2-sweep";

// A rate line as the cache's script 8149 draws it: skipped when the multiplier is 1.
function rateLine(label: string, rate: number, next: string): string {
    return `
   iconst                 ${rate}
   iconst                 1
   sub
   iconst                 0
   if_icmpne              DRAW_${next}
   jump                   ${next}
DRAW_${next}:
   iload                  1
   iload                  18
   iload                  11
   sconst                 "${label}"
   sconst                 "x"
   iconst                 ${rate}
   tostring
   join_string            2
   iload                  9
   sconst                 "${label} text"
   iconst                 -1
   sconst                 ""
   invoke                 8151
   istore                 11
   istore                 18
   istore                 1
${next}:`;
}

const BRANCHES = new Set<number>([Opcodes.JUMP, Opcodes.IF_ICMPNE, Opcodes.IF_ICMPEQ]);
function targets(script: Script): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    script.instructions.forEach((op, pc) => {
        if (BRANCHES.has(op)) out.push([pc, pc + 1 + script.intOperands[pc]]);
    });
    return out;
}
function drawnLabels(script: Script): string[] {
    const labels: string[] = [];
    script.instructions.forEach((op, pc) => {
        if (op === Opcodes.INVOKE && script.intOperands[pc] === 8151) {
            // label, value (joined or a constant), width, description, -1, "": the label is the first sconst after three iloads.
            let at = pc;
            while (at > 0 && !(script.instructions[at] === Opcodes.ILOAD && script.instructions[at + 1] === Opcodes.SCONST
                && script.instructions[at - 1] === Opcodes.ILOAD)) at--;
            labels.push(script.stringOperands[at + 1] as string);
        }
    });
    return labels;
}

// --- a small script shaped like 8149 ---------------------------------------------------------------
const tiny = assembleRs2asm(`.id                       ${GRID_BONUS_SCRIPT_ID}
.int_arg_count            0
.long_arg_count           0
.obj_arg_count            0
${rateLine("Minigame Points", 4, "FARMING")}
${rateLine("Farming Tickrate", 5, "SLAYER")}
${rateLine("Slayer Points", 5, "AFTER")}
   iload                  1
   iconst                 0
   if_icmpeq              START
   return
START:
   iconst                 0
   return`);
const before = targets(tiny);
const tinyOps = [...tiny.instructions];
assert.equal(patchGridBonusScript(tiny), true);
assert.deepEqual(drawnLabels(tiny), ["Minigame Points", "Farming Tickrate", "Slayer Points", "Combat XP"]);
const minigame = tiny.stringOperands.indexOf("Minigame Points");
assert.equal(tiny.intOperands[minigame + 2], 5, "Minigame Points x5");
assert.equal(tiny.intOperands[minigame - 9], 5, "and its skip-when-1 check uses the same rate");
const farming = tiny.stringOperands.indexOf("Farming Tickrate");
assert.equal(tiny.intOperands[farming + 2], 8, "Farming Tickrate x8");
assert.equal(tiny.intOperands[farming - 9], 8);
const combat = tiny.stringOperands.indexOf("Combat XP");
assert.equal(tiny.stringOperands[combat + 1], "1.5x");
assert.equal(tiny.instructions.length, tinyOps.length + 13);
// Every branch keeps its target: Slayer's skip now lands on the Combat XP line, the rest move with their code.
const inserted = tiny.stringOperands.indexOf("Combat XP") - 3;
const after = targets(tiny);
assert.equal(after.length, before.length);
for (let i = 0; i < before.length; i++) {
    const [, oldTarget] = before[i];
    const [, newTarget] = after[i];
    if (oldTarget === inserted) assert.equal(newTarget, inserted, "a skip to the line after Slayer runs Combat XP");
    else assert.equal(tiny.instructions[newTarget], tinyOps[oldTarget], `branch ${i} keeps its target`);
}
const lastBranch = after[after.length - 1];
assert.equal(tiny.instructions[lastBranch[1]], Opcodes.ICONST, "a branch past the insertion moves with its code");

// A script without the lines is left alone.
const other = assembleRs2asm(`.id 1\n   iconst 0\n   return`);
assert.equal(patchGridBonusScript(other), false);
assert.deepEqual([...other.instructions], [Opcodes.ICONST, Opcodes.RETURN]);

// --- the cache's script 8149 ------------------------------------------------------------------------
if (!existsSync(resolve(__dirname, "../../server/caches/caches.json"))) {
    console.log("Grid Master Bonus Effects: ok (no server cache, cache script checks skipped)");
    process.exit(0);
}
const { scripts, cache } = createCacheVm();
const index: any = cache.getIndex(IndexType.DAT2.clientScript);
const vanilla = parseScriptFromBytes(GRID_BONUS_SCRIPT_ID, index.getArchive(GRID_BONUS_SCRIPT_ID).getFile(0).data, cache.decodeProfile);
const loaded = scripts.load(GRID_BONUS_SCRIPT_ID) as Script;
const labels = drawnLabels(loaded);
for (const label of ["Drop Rate", "Minigame Points", "Farming Tickrate", "Slayer Points", "Combat XP"]) {
    assert.ok(labels.includes(label), `the loaded script draws ${label}`);
}
assert.equal(labels.indexOf("Combat XP"), labels.indexOf("Slayer Points") + 1, "Combat XP follows Slayer Points");
assert.equal(loaded.intOperands[loaded.stringOperands.indexOf("Minigame Points") + 2], 5);
assert.equal(loaded.intOperands[loaded.stringOperands.indexOf("Farming Tickrate") + 2], 8);
assert.equal(loaded.intOperands[loaded.stringOperands.indexOf("Drop Rate") + 2], 8, "Drop Rate unchanged");
assert.equal(loaded.intOperands[loaded.stringOperands.indexOf("Slayer Points") + 2], 5, "Slayer Points unchanged");
assert.equal(loaded.instructions.length, vanilla.instructions.length + 13);
// The cache's branches keep their targets.
const vBranches = targets(vanilla);
const lBranches = targets(loaded);
assert.equal(lBranches.length, vBranches.length);
const at = loaded.stringOperands.indexOf("Combat XP") - 3;
for (let i = 0; i < vBranches.length; i++) {
    const oldTarget = vBranches[i][1];
    const newTarget = lBranches[i][1];
    if (newTarget === at) continue;
    assert.equal(loaded.instructions[newTarget], vanilla.instructions[oldTarget], `branch ${i} keeps its target`);
    // (A rate line's check is a target too, and its constant is the one patched.)
    if (vanilla.instructions[oldTarget] !== Opcodes.ICONST) assert.equal(loaded.intOperands[newTarget], vanilla.intOperands[oldTarget]);
    assert.equal(loaded.stringOperands[newTarget] ?? null, vanilla.stringOperands[oldTarget] ?? null);
}
console.log("Grid Master Bonus Effects: ok");
