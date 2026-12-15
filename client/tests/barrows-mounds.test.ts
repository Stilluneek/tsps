import { strict as assert } from "node:assert";
import { GameState } from "@runelite/api/GameState";
import { BarrowsMoundsPlugin, MOUNDS, moundStates } from "../game/plugins/barrows/BarrowsMoundsPlugin";

// The mounds' dig tiles and killed varbits are the server's (Barrows.plugin.js BROTHERS).
assert.deepEqual(MOUNDS.map((m) => m.name), ["Ahrim", "Dharok", "Guthan", "Karil", "Torag", "Verac"]);
const varbits = new Map([[458, 1], [462, 1]]);
assert.deepEqual(moundStates((id) => varbits.get(id) ?? 0).filter((m) => m.cleared).map((m) => m.name), ["Dharok", "Verac"]);

let player = { x: 3565, y: 3288, plane: 0 };
const client: any = {
    gameState: GameState.LOGGED_IN,
    controlledPlayerServerId: 1,
    playerEcs: { getIndexForServerId: () => 0, getX: () => player.x << 7, getY: () => player.y << 7, getLevel: () => player.plane },
    varManager: { getVarbit: (id: number) => varbits.get(id) ?? 0 },
    sceneGeometry: { worldToScreen: (x: number, h: number, y: number) => [x * 10, y * 10 - h], tileHeight: () => 0 },
};

(async () => {
    const plugin = new BarrowsMoundsPlugin(client);
    await plugin.start();
    const marks = plugin.build();
    assert.equal(marks.length, 6, "every mound on the hill");
    assert.deepEqual(marks.filter((m) => m.cleared).map((m) => m.name), ["Dharok", "Verac"]);
    assert.notEqual(plugin.widgetOverlay.signature(), "");
    player = { x: 3551, y: 9694, plane: 0 };
    assert.deepEqual(plugin.build(), [], "nothing in the tunnels");
    player = { x: 3222, y: 3218, plane: 0 };
    assert.deepEqual(plugin.build(), [], "nothing away from Barrows");
    console.log("barrows-mounds: ok");
})().catch((error) => { console.error(error); process.exit(1); });
