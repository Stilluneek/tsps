import { strict as assert } from "node:assert";
import { GameState } from "@runelite/api/GameState";
import { BANKMAIN, INVENTORY, WORNITEMS } from "@runelite/api/gameval/InterfaceID";
import { ConfigManager } from "@runelite/client/config/ConfigManager";
import { inject } from "@runelite/client/plugins/PluginInjector";
import { ItemIdentificationPlugin } from "../game/plugins/itemidentification/ItemIdentificationPlugin";
import { SEED_LABELS, identify } from "../game/plugins/itemidentification/itemIdentification";
import { CacheSystem } from "../rs/cache/CacheSystem";
import { getCacheLoaderFactory } from "../rs/cache/loader/CacheLoaderFactory";
import { loadCache, loadCacheInfos, loadCacheList } from "../scripts/cache/load-util";

// --- Every labelled name is a real item in the cache -------------------------------------------
const info = loadCacheList(loadCacheInfos()).latest;
const loader: any = getCacheLoaderFactory(info, CacheSystem.fromFiles(info, loadCache(info).files)).getObjTypeLoader();
const byName = new Map<string, number>();
for (let id = 0; id < loader.getCount(); id++) {
    const t = loader.load(id);
    if (t?.name && t.noteTemplate === -1 && !byName.has(t.name.toLowerCase())) byName.set(t.name.toLowerCase(), id);
}
const missing = [...SEED_LABELS.keys()].filter((name) => !byName.has(name));
assert.deepEqual(missing, [], "every seed in the table is in the cache");
assert.equal(identify("Cadantine seed")?.medium, "Cadan");
assert.equal(identify("Cadantine seed")?.short, "C");
assert.equal(identify("Cadantine"), undefined, "the herb itself is not a seed");

// --- The overlay labels seeds, noted ones too, and honours the settings ------------------------
const CADANTINE_SEED = byName.get("cadantine seed")!;
const NOTED_ACORN = loader.load(byName.get("acorn")!).note ?? -1;
const widgets = new Map<number, any[]>([
    [INVENTORY, [
        { uid: INVENTORY << 16, children: [
            { itemId: CADANTINE_SEED, _absX: 10, _absY: 20, _absWidth: 36, _absHeight: 32 },
            { itemId: byName.get("coins")!, _absX: 50, _absY: 20, _absWidth: 36, _absHeight: 32 },
        ] },
    ]],
    [BANKMAIN, [{ uid: BANKMAIN << 16, itemId: byName.get("acorn")!, _absX: 100, _absY: 100, _absWidth: 36, _absHeight: 32 }]],
    [WORNITEMS, [{ uid: WORNITEMS << 16, itemId: -1 }]],
]);
if (NOTED_ACORN >= 0) widgets.get(INVENTORY)![0].children.push({ itemId: NOTED_ACORN, _absX: 90, _absY: 20, _absWidth: 36, _absHeight: 32 });
const client: any = {
    gameState: GameState.LOGGED_IN,
    objTypeLoader: loader,
    widgetManager: { getWidgetsForGroup: (g: number) => widgets.get(g) ?? [], isEffectivelyHidden: () => false },
};

(async () => {
    const plugin = new ItemIdentificationPlugin(client);
    await plugin.start();
    const texts = () => plugin.slots().map((s) => s.text);
    assert.deepEqual(texts(), NOTED_ACORN >= 0 ? ["Cadan", "Oak", "Oak"] : ["Cadan", "Oak"], "seeds in the inventory and bank, not coins");
    assert.notEqual(plugin.widgetOverlay.signature(), "");

    const config = inject(ConfigManager);
    config.setConfiguration("itemidentification", "identificationType", "SHORT");
    assert.equal(plugin.labelFor(CADANTINE_SEED), "C");
    config.setConfiguration("itemidentification", "showTreeSeeds", false);
    assert.deepEqual(texts(), ["C"], "tree seeds switched off");
    config.unsetConfiguration("itemidentification", "identificationType");
    config.unsetConfiguration("itemidentification", "showTreeSeeds");

    client.gameState = GameState.LOGIN_SCREEN;
    assert.deepEqual(plugin.slots(), [], "nothing on the login screen");
    console.log("item-identification: ok");
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
