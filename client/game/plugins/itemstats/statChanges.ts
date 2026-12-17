/*
 * Consumable stat changes as RuneLite's Item Stats plugin works them out (ItemStatChanges,
 * SimpleStatBoost, BoostedStatBoost). BSD 2-Clause License, see ./README.md.
 */
import { SkillId } from "../../../rs/skill/skills";

/**
 * - boost: up to `base + amount`, never lowering a level already higher (potions, brews).
 * - heal: up to the base level only (food; restores of Hitpoints).
 * - restore: like heal, for a drained stat (Prayer and super restores).
 * - drain: down by `amount`, not below 0.
 * The amount is `flat + floor(base * percent)`, or of the current level with `ofCurrent`.
 */
export type StatChangeKind = "boost" | "heal" | "restore" | "drain";
export type StatChange = { skill: SkillId; kind: StatChangeKind; flat: number; percent: number; ofCurrent?: boolean };

const { Attack, Strength, Defence, Ranged, Magic, Prayer, Hitpoints } = SkillId;
const ALL_BUT_HP = (Object.values(SkillId).filter((value) => typeof value === "number") as SkillId[])
    .filter((skill) => skill !== Hitpoints);

const ch = (skill: SkillId, kind: StatChangeKind, flat: number, percent = 0, ofCurrent = false): StatChange =>
    ({ skill, kind, flat, percent, ...(ofCurrent ? { ofCurrent } : {}) });
const boost = (skills: SkillId[], flat: number, percent = 0) => skills.map((skill) => ch(skill, "boost", flat, percent));
const drain = (skills: SkillId[], flat: number, percent = 0) => skills.map((skill) => ch(skill, "drain", flat, percent));
const restore = (skills: SkillId[], flat: number, percent = 0) => skills.map((skill) => ch(skill, "restore", flat, percent));

const SUPER = [5, 0.15] as const;
const REGULAR = [3, 0.1] as const;
const RANGING = [4, 0.1] as const;
const DIVINE_COST = ch(Hitpoints, "drain", 10);

/** By potion name, its dose left off ("Super restore(4)" -> "super restore"). */
const POTIONS: Record<string, StatChange[]> = {
    "attack potion": boost([Attack], ...REGULAR),
    "strength potion": boost([Strength], ...REGULAR),
    "defence potion": boost([Defence], ...REGULAR),
    "combat potion": boost([Attack, Strength], ...REGULAR),
    "super attack": boost([Attack], ...SUPER),
    "super strength": boost([Strength], ...SUPER),
    "super defence": boost([Defence], ...SUPER),
    "super combat potion": boost([Attack, Strength, Defence], ...SUPER),
    "ranging potion": boost([Ranged], ...RANGING),
    "super ranging": boost([Ranged], ...SUPER),
    "magic potion": boost([Magic], 4),
    "super magic potion": boost([Magic], ...SUPER),
    "bastion potion": [...boost([Ranged], ...RANGING), ...boost([Defence], ...SUPER)],
    "battlemage potion": [...boost([Magic], 4), ...boost([Defence], ...SUPER)],
    "divine super attack potion": [...boost([Attack], ...SUPER), DIVINE_COST],
    "divine super strength potion": [...boost([Strength], ...SUPER), DIVINE_COST],
    "divine super defence potion": [...boost([Defence], ...SUPER), DIVINE_COST],
    "divine super combat potion": [...boost([Attack, Strength, Defence], ...SUPER), DIVINE_COST],
    "divine ranging potion": [...boost([Ranged], ...RANGING), DIVINE_COST],
    "divine magic potion": [...boost([Magic], 4), DIVINE_COST],
    "divine bastion potion": [...boost([Ranged], ...RANGING), ...boost([Defence], ...SUPER), DIVINE_COST],
    "divine battlemage potion": [...boost([Magic], 4), ...boost([Defence], ...SUPER), DIVINE_COST],
    "prayer potion": restore([Prayer], 7, 0.25),
    "super restore": restore(ALL_BUT_HP, 8, 0.25),
    "blighted super restore": restore(ALL_BUT_HP, 8, 0.25),
    "sanfew serum": restore(ALL_BUT_HP, 8, 0.25),
    "restore potion": restore([Attack, Strength, Defence, Ranged, Magic], 10, 0.3),
    "saradomin brew": [ch(Hitpoints, "boost", 2, 0.15), ...boost([Defence], 2, 0.2), ...drain([Attack, Strength, Ranged, Magic], 2, 0.1)],
    "zamorak brew": [...boost([Attack], 2, 0.2), ...boost([Strength], 2, 0.12), ...boost([Prayer], 0, 0.1), ...drain([Defence], 2, 0.1), ch(Hitpoints, "drain", 0, 0.12, true)],
    "ancient brew": [...boost([Prayer], 2, 0.1), ...boost([Magic], 2, 0.05), ...drain([Attack, Strength, Defence], 2, 0.1)],
    "forgotten brew": [...boost([Prayer], 2, 0.1), ...boost([Magic], 3, 0.08), ...drain([Attack, Strength, Defence], 2, 0.1)],
    "overload": [...boost([Attack, Strength, Defence, Ranged, Magic], ...SUPER), ch(Hitpoints, "drain", 50)],
    "overload (+)": [...boost([Attack, Strength, Defence, Ranged, Magic], 6, 0.16), ch(Hitpoints, "drain", 50)],
    "agility potion": boost([SkillId.Agility], 3),
    "fishing potion": boost([SkillId.Fishing], 3),
    "hunter potion": boost([SkillId.Hunter], 3),
};
POTIONS["super restore mix"] = POTIONS["super restore"];
POTIONS["prayer mix"] = POTIONS["prayer potion"];

/** The stat changes of a potion, by its cache name, or undefined for one not listed. */
export function potionStatChanges(name: string): StatChange[] | undefined {
    const key = name.trim().toLowerCase().replace(/\s*\(\d\)$/, "");
    return POTIONS[key];
}

/** Food: Hitpoints healed up to the base level. */
export function foodStatChanges(heal: number): StatChange[] {
    return [ch(Hitpoints, "heal", heal)];
}

/** The level after `change`, from the current (boosted) and base (real) levels. */
export function applyStatChange(change: StatChange, current: number, base: number): number {
    const amount = change.flat + Math.floor((change.ofCurrent ? current : base) * change.percent);
    switch (change.kind) {
        case "boost": return Math.max(current, Math.min(current + amount, base + amount));
        case "heal":
        case "restore": return current >= base ? current : Math.min(base, current + amount);
        case "drain": return Math.max(0, current - amount);
    }
}

export const SKILL_NAMES: Record<number, string> = Object.fromEntries(
    (Object.entries(SkillId).filter(([, value]) => typeof value === "number") as [string, number][]).map(([name, id]) => [id, name]),
);
