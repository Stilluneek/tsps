/*
 * Seed labels from RuneLite's ItemIdentification enum. BSD 2-Clause License.
 */

export type SeedCategory = "HERB" | "BERRY" | "SPECIAL" | "TREE" | "FRUIT_TREE" | "ALLOTMENT" | "FLOWER" | "HOPS";

/** The config key that turns each category on. */
export const CATEGORY_KEYS: Record<SeedCategory, string> = {
    HERB: "showHerbSeeds",
    BERRY: "showBerrySeeds",
    SPECIAL: "showSpecialSeeds",
    TREE: "showTreeSeeds",
    FRUIT_TREE: "showFruitTreeSeeds",
    ALLOTMENT: "showAllotmentSeeds",
    FLOWER: "showFlowerSeeds",
    HOPS: "showHopsSeeds",
};

export type Identification = { category: SeedCategory; medium: string; short: string };

/** Item name, category, medium label, short label. */
const SEEDS: ReadonlyArray<[string, SeedCategory, string, string]> = [
    ["Guam seed", "HERB", "Guam", "G"],
    ["Marrentill seed", "HERB", "Marren", "M"],
    ["Tarromin seed", "HERB", "Tarro", "TAR"],
    ["Harralander seed", "HERB", "Harra", "HAR"],
    ["Ranarr seed", "HERB", "Ranarr", "R"],
    ["Toadflax seed", "HERB", "Toad", "TOA"],
    ["Irit seed", "HERB", "Irit", "I"],
    ["Avantoe seed", "HERB", "Avan", "A"],
    ["Kwuarm seed", "HERB", "Kwuarm", "K"],
    ["Snapdragon seed", "HERB", "Snap", "S"],
    ["Enriched snapdragon seed", "HERB", "Snap", "S"],
    ["Cadantine seed", "HERB", "Cadan", "C"],
    ["Lantadyme seed", "HERB", "Lanta", "L"],
    ["Dwarf weed seed", "HERB", "Dwarf", "D"],
    ["Torstol seed", "HERB", "Torstol", "TOR"],
    ["Huasca seed", "HERB", "Huasca", "HUA"],

    ["Redberry seed", "BERRY", "Redberry", "RED"],
    ["Cadavaberry seed", "BERRY", "Cadava", "CAD"],
    ["Dwellberry seed", "BERRY", "Dwell", "DWEL"],
    ["Jangerberry seed", "BERRY", "Janger", "JANG"],
    ["Whiteberry seed", "BERRY", "White", "WHIT"],
    ["Poison ivy seed", "BERRY", "Ivy", "POI"],

    ["Grape seed", "SPECIAL", "Grape", "GRA"],
    ["Mushroom spore", "SPECIAL", "Mushroom", "MUSH"],
    ["Belladonna seed", "SPECIAL", "Bella", "BELL"],
    ["Seaweed spore", "SPECIAL", "Seaweed", "SW"],
    ["Hespori seed", "SPECIAL", "Hespori", "HES"],
    ["Kronos seed", "SPECIAL", "Kronos", "KRO"],
    ["Iasor seed", "SPECIAL", "Iasor", "IA"],
    ["Attas seed", "SPECIAL", "Attas", "AT"],
    ["Cactus seed", "SPECIAL", "Cactus", "CAC"],
    ["Potato cactus seed", "SPECIAL", "P.Cact", "P.CAC"],

    ["Acorn", "TREE", "Oak", "OAK"],
    ["Willow seed", "TREE", "Willow", "WIL"],
    ["Maple seed", "TREE", "Maple", "MAP"],
    ["Yew seed", "TREE", "Yew", "YEW"],
    ["Magic seed", "TREE", "Magic", "MAG"],
    ["Redwood tree seed", "TREE", "Red", "RED"],
    ["Teak seed", "TREE", "Teak", "TEAK"],
    ["Mahogany seed", "TREE", "Mahog", "MAH"],
    ["Camphor seed", "TREE", "Camphor", "CAM"],
    ["Ironwood seed", "TREE", "Iron", "IRON"],
    ["Rosewood seed", "TREE", "Rose", "ROSE"],
    ["Crystal acorn", "TREE", "Crystal", "CRY"],
    ["Celastrus seed", "TREE", "Celas", "CEL"],
    ["Spirit seed", "TREE", "Spirit", "SPI"],
    ["Calquat tree seed", "TREE", "Calquat", "CAL"],

    ["Apple tree seed", "FRUIT_TREE", "Apple", "APP"],
    ["Banana tree seed", "FRUIT_TREE", "Banana", "BAN"],
    ["Orange tree seed", "FRUIT_TREE", "Orange", "ORA"],
    ["Curry tree seed", "FRUIT_TREE", "Curry", "CUR"],
    ["Pineapple seed", "FRUIT_TREE", "Pine.A", "PINE"],
    ["Papaya tree seed", "FRUIT_TREE", "Papaya", "PAPA"],
    ["Palm tree seed", "FRUIT_TREE", "Palm", "PALM"],
    ["Dragonfruit tree seed", "FRUIT_TREE", "Dragon", "DRA"],

    ["Potato seed", "ALLOTMENT", "Potato", "POT"],
    ["Onion seed", "ALLOTMENT", "Onion", "ONI"],
    ["Cabbage seed", "ALLOTMENT", "Cabbage", "CAB"],
    ["Tomato seed", "ALLOTMENT", "Tomato", "TOM"],
    ["Sweetcorn seed", "ALLOTMENT", "S.Corn", "CORN"],
    ["Strawberry seed", "ALLOTMENT", "S.Berry", "STRA"],
    ["Watermelon seed", "ALLOTMENT", "Melon", "MEL"],
    ["Snape grass seed", "ALLOTMENT", "Snape", "SNA"],

    ["Marigold seed", "FLOWER", "Marigo", "MARI"],
    ["Rosemary seed", "FLOWER", "Rosemar", "ROSE"],
    ["Nasturtium seed", "FLOWER", "Nastur", "NAS"],
    ["Woad seed", "FLOWER", "Woad", "WOAD"],
    ["Limpwurt seed", "FLOWER", "Limpwurt", "LIMP"],
    ["White lily seed", "FLOWER", "Lily", "LILY"],

    ["Barley seed", "HOPS", "Barley", "BAR"],
    ["Hammerstone seed", "HOPS", "Hammer", "HAMM"],
    ["Asgarnian seed", "HOPS", "Asgar", "ASG"],
    ["Jute seed", "HOPS", "Jute", "JUTE"],
    ["Yanillian seed", "HOPS", "Yani", "YAN"],
    ["Krandorian seed", "HOPS", "Krand", "KRA"],
    ["Wildblood seed", "HOPS", "Wild.B", "WILD"],
    ["Flax seed", "HOPS", "Flax", "FLAX"],
    ["Hemp seed", "HOPS", "Hemp", "HEMP"],
    ["Cotton seed", "HOPS", "Cotton", "COT"],
];

/** Labels by lower-case item name. */
export const SEED_LABELS: ReadonlyMap<string, Identification> = new Map(
    SEEDS.map(([name, category, medium, short]) => [name.toLowerCase(), { category, medium, short }]),
);

export function identify(name: string | null | undefined): Identification | undefined {
    return name ? SEED_LABELS.get(name.trim().toLowerCase()) : undefined;
}
