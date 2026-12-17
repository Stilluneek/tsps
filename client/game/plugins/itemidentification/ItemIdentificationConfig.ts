/*
 * Ported to TypeScript from RuneLite's Item Identification plugin. BSD 2-Clause License.
 */
import { ConfigGroup, ConfigItem } from "@runelite/client/config/ConfigItem";

/** RuneLite's ItemIdentificationMode: the short or medium label. */
export const IdentificationType = { SHORT: "SHORT", MEDIUM: "MEDIUM" } as const;
export type IdentificationType = keyof typeof IdentificationType;

/** RuneLite's ItemIdentificationConfig, seeds only. Keys match RuneLite's. */
export const ItemIdentificationConfig = ConfigGroup(
    "itemidentification",
    {
        identificationType: ConfigItem<string>({
            name: "Identification type",
            description: "How much to show: a short code or a longer name",
            position: -4,
            enum: IdentificationType,
            default: "MEDIUM",
        }),
        textColor: ConfigItem({
            name: "Color",
            description: "The colour of the label",
            position: -3,
            color: true,
            default: 0xffffff,
        }),
        showHerbSeeds: ConfigItem({ name: "Herb seeds", description: "Label herb seeds", section: "categories", default: true }),
        showAllotmentSeeds: ConfigItem({ name: "Allotment seeds", description: "Label allotment seeds", section: "categories", default: true }),
        showFlowerSeeds: ConfigItem({ name: "Flower seeds", description: "Label flower seeds", section: "categories", default: true }),
        showHopsSeeds: ConfigItem({ name: "Hops seeds", description: "Label hops seeds", section: "categories", default: true }),
        showBerrySeeds: ConfigItem({ name: "Berry seeds", description: "Label bush seeds", section: "categories", default: true }),
        showTreeSeeds: ConfigItem({ name: "Tree seeds", description: "Label tree seeds", section: "categories", default: true }),
        showFruitTreeSeeds: ConfigItem({ name: "Fruit tree seeds", description: "Label fruit tree seeds", section: "categories", default: true }),
        showSpecialSeeds: ConfigItem({ name: "Special seeds", description: "Label special seeds", section: "categories", default: true }),
    },
    {
        sections: {
            categories: { name: "Categories", position: 0 },
        },
    },
);
