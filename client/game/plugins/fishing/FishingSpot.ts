import * as ItemID from "@runelite/api/gameval/ItemID";

/** A kind of fishing spot, as RuneLite's FishingSpot: what it gives and the fish whose icon marks it. */
export type FishingSpot = { name: string; icon: number };

const SPOT = (name: string, icon: number): FishingSpot => ({ name, icon });

export const SHRIMP = SPOT("Shrimp, Anchovies", ItemID.RAW_SHRIMP);
export const SALMON = SPOT("Salmon, Trout, Pike", ItemID.RAW_SALMON);
export const LOBSTER = SPOT("Lobster, Swordfish, Tuna", ItemID.RAW_LOBSTER);
export const SHARK = SPOT("Shark, Bass", ItemID.RAW_SHARK);
export const MONKFISH = SPOT("Monkfish", ItemID.RAW_MONKFISH);
export const BARB_FISH = SPOT("Sturgeon, Salmon, Trout", ItemID.BRUT_STURGEON);
export const DARK_CRAB = SPOT("Dark Crab", ItemID.RAW_DARK_CRAB);
export const ANGLERFISH = SPOT("Anglerfish", ItemID.RAW_ANGLERFISH);
export const MINNOW = SPOT("Minnow", ItemID.MINNOW);
export const INFERNAL_EEL = SPOT("Infernal Eel", ItemID.INFERNAL_EEL);
export const KARAMBWAN = SPOT("Karambwan", ItemID.TBWT_RAW_KARAMBWAN);
export const KARAMBWANJI = SPOT("Karambwanji, Shrimp", ItemID.TBWT_RAW_KARAMBWANJI);
export const SACRED_EEL = SPOT("Sacred eel", ItemID.SNAKEBOSS_EEL);
export const CAVE_EEL = SPOT("Frog spawn, Cave eel", ItemID.RAW_CAVE_EEL);
export const SLIMY_EEL = SPOT("Slimy eel", ItemID.MORT_SLIMEY_EEL);
export const LAVA_EEL = SPOT("Lava eel", ItemID.RAW_LAVA_EEL);
export const CAMDOZAAL = SPOT("Guppy, Cavefish, Tetra, Catfish", ItemID.RAW_GUPPY);

/**
 * Spots told apart by their options, as the server's Fishing plugin fishes them (every id with
 * the same options is the same kind of spot).
 */
const BY_OPTIONS = new Map<string, FishingSpot>([
    ["Small Net/Bait", SHRIMP],
    ["Net/Bait", SHRIMP],
    ["Lure/Bait", SALMON],
    ["Cage/Harpoon", LOBSTER],
    ["Big Net/Harpoon", SHARK],
    ["Net/Harpoon", SHARK],
    ["Use-rod", BARB_FISH],
    ["Cage", DARK_CRAB],
]);

const ids = (spot: FishingSpot, ...list: number[]) => list.map((id) => [id, spot] as [number, FishingSpot]);

/** Spots whose options mean different fish in different places, by NPC id (the server's Fishing list). */
const BY_ID = new Map<number, FishingSpot>([
    ...ids(SHRIMP, 3317), // Tutorial Island's pond: a lone "Net"
    ...ids(MONKFISH, 4316), // Piscatoris
    ...ids(CAVE_EEL, 1497, 1498, 1499, 1500, 10653), // under Lumbridge and Dorgesh-Kaan
    ...ids(SLIMY_EEL, 2653, 2654, 2655), // Mort Myre
    ...ids(LAVA_EEL, 4928, 6784, 15384),
    ...ids(SACRED_EEL, 6488), // Zul-Andra
    ...ids(ANGLERFISH, 6825), // Port Piscarilius
    ...ids(INFERNAL_EEL, 7676), // Mor Ul Rek
    ...ids(MINNOW, 7730, 7731, 7732, 7733), // Kylie Minnow's platform
    ...ids(KARAMBWANJI, 4710),
    ...ids(KARAMBWAN, 4712, 4713, 4714),
    ...ids(CAMDOZAAL, 10686, 10687, 10688),
]);

const SPOT_NAMES = new Set(["fishing spot", "rod fishing spot"]);

/** What the client's options name: lower-case, tags and blanks dropped. */
const clean = (text: string | null | undefined) => String(text ?? "").replace(/<[^>]*>/g, "").trim();

/**
 * The kind of fishing spot an NPC is (RuneLite's FishingSpot.findSpot), or undefined for any
 * other NPC: by id for the spots that need it, else by name and options.
 */
export function findFishingSpot(id: number, name: string | null | undefined, actions: ReadonlyArray<string | null | undefined>): FishingSpot | undefined {
    const byId = BY_ID.get(id);
    if (byId) return byId;
    if (!SPOT_NAMES.has(clean(name).toLowerCase())) return undefined;
    const options = actions.map(clean).filter((option) => option.length > 0 && option !== "null" && option !== "Examine");
    return BY_OPTIONS.get(options.join("/"));
}
