import { strict as assert } from "node:assert";
import { SkillId } from "../rs/skill/skills";
import { applyStatChange, potionStatChanges, foodStatChanges } from "../game/plugins/itemstats/statChanges";
import { formatItemStatsRow } from "../game/plugins/itemstats/itemStatsPresentation";
import { ItemStatsPlugin } from "../game/plugins/itemstats/ItemStatsPlugin";

const after = (name: string, skill: SkillId, current: number, base: number) =>
    potionStatChanges(name)!.filter((c) => c.skill === skill).reduce((v, c) => applyStatChange(c, v, base), current);

// --- RuneLite's numbers ------------------------------------------------------------------------
assert.equal(after("Super combat potion(4)", SkillId.Attack, 99, 99), 118, "5 + 15%");
assert.equal(after("Super combat potion(4)", SkillId.Attack, 118, 99), 118, "no stacking past the boost");
assert.equal(after("Super combat potion(4)", SkillId.Attack, 120, 99), 120, "never lowers a higher boost");
assert.equal(after("Ranging potion(1)", SkillId.Ranged, 99, 99), 112, "4 + 10%");
assert.equal(after("Saradomin brew(4)", SkillId.Hitpoints, 99, 99), 115, "2 + 15% over the base");
assert.equal(after("Saradomin brew(4)", SkillId.Defence, 99, 99), 120, "2 + 20%");
assert.equal(after("Saradomin brew(4)", SkillId.Attack, 99, 99), 88, "drains 2 + 10%");
assert.equal(after("Super restore(4)", SkillId.Attack, 88, 99), 99, "restored to base, not past it");
assert.equal(after("Super restore(4)", SkillId.Prayer, 10, 99), 42, "8 + 25%");
assert.equal(after("Prayer potion(4)", SkillId.Prayer, 10, 99), 41, "7 + 25%");
assert.equal(after("Zamorak brew(3)", SkillId.Hitpoints, 50, 99), 44, "12% of current hitpoints");
assert.equal(after("Divine super combat potion(4)", SkillId.Hitpoints, 99, 99), 89, "the divine cost");
assert.equal(after("Overload (+)(4)", SkillId.Strength, 99, 99), 120, "6 + 16%");
assert.equal(after("Overload (4)", SkillId.Magic, 99, 99), 118);
assert.equal(potionStatChanges("Unknown potion(4)"), undefined);
assert.equal(foodStatChanges(22).reduce((v, c) => applyStatChange(c, v, 99), 90), 99, "food heals to the base");

// --- Rows: level over base and the change, green up and red down ------------------------------
const levels: Record<number, [number, number]> = { [SkillId.Attack]: [99, 99], [SkillId.Strength]: [99, 99], [SkillId.Ranged]: [99, 99], [SkillId.Magic]: [99, 99], [SkillId.Defence]: [99, 99], [SkillId.Hitpoints]: [99, 99] };
const client: any = { cs2Vm: { context: { getStatBase: (s: number) => levels[s]?.[1] ?? 99, getStatBoosted: (s: number) => levels[s]?.[0] ?? 99 } } };
const plugin = Object.create(ItemStatsPlugin.prototype);
plugin.client = client;
const rows = plugin.statChangeRows(potionStatChanges("Saradomin brew(4)")!);
const text = (label: string) => rows.find((r: any) => r.label === label);
assert.equal(text("Hitpoints").value, "115/99 (+16)");
assert.equal(text("Attack").value, "88/99 (-11)");
const fit = (t: string) => t;
assert.ok(formatItemStatsRow(text("Defence"), fit).includes("<col=33ee33>+21</col>"), "a gain is green");
assert.ok(formatItemStatsRow(text("Attack"), fit).includes("<col=ee3333>-11</col>"), "a loss is red");

levels[SkillId.Attack] = [80, 99];
const restoreRows = plugin.statChangeRows(potionStatChanges("Super restore(4)")!);
assert.deepEqual(restoreRows.map((r: any) => r.label), ["Attack"], "a full restore lists only what it changes");
console.log("item-stats-stat-changes: ok");
