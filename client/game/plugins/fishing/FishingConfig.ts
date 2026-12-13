import { ConfigGroup, ConfigItem } from "@runelite/client/config/ConfigItem";

/** RuneLite's FishingConfig, its spot overlay settings (group `fishing`, RuneLite's keys and defaults). */
export const FishingConfig = ConfigGroup("fishing", {
    showIcons: ConfigItem({
        keyName: "showIcons",
        name: "Display spot icons",
        description: "Display an icon on top of each fishing spot",
        position: 1,
        default: true,
    }),
    showNames: ConfigItem({
        keyName: "showNames",
        name: "Display spot names",
        description: "Display the name of the fish at each fishing spot",
        position: 2,
        default: false,
    }),
    showTiles: ConfigItem({
        keyName: "showTiles",
        name: "Display spot tiles",
        description: "Configures whether tiles for fishing spots are highlighted",
        position: 3,
        default: false,
    }),
    overlayColor: ConfigItem({
        keyName: "overlayColor",
        name: "Overlay color",
        description: "Color of the spot tiles and names",
        position: 4,
        color: true,
        alpha: true,
        default: 0xff00ffff,
    }),
});
