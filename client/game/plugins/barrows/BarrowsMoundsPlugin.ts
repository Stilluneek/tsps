import { GameState } from "@runelite/api/GameState";
import { overlayFont } from "@runelite/client/ui/overlay/OverlayFonts";
import { drawSceneText, sceneFont, sceneScale } from "@runelite/client/ui/overlay/SceneOverlayText";
import { Plugin, type PluginDescriptor } from "@runelite/client/plugins/Plugin";
import { CLIENT_TOKEN, inject } from "@runelite/client/plugins/PluginInjector";
import { toRuneLiteGameState } from "../../../runelite/impl/GameStateMapping";
import type { OsrsClient } from "../../OsrsClient";
import type { WidgetOverlay, WidgetOverlayDrawContext } from "../ClientPluginManager";

type Point = [number, number];
type Rect = { x: number; y: number; w: number; h: number };
type Rgba = [number, number, number, number];

/**
 * The six mounds: each brother's dig tile (the server's Barrows `surface`) and the varbit the server
 * sets once he is killed this run (barrows_killed_*, 457-462).
 */
export const MOUNDS = [
    { name: "Ahrim", x: 3565, y: 3288, varbit: 457 },
    { name: "Dharok", x: 3574, y: 3297, varbit: 458 },
    { name: "Guthan", x: 3577, y: 3282, varbit: 459 },
    { name: "Karil", x: 3566, y: 3275, varbit: 460 },
    { name: "Torag", x: 3554, y: 3282, varbit: 461 },
    { name: "Verac", x: 3557, y: 3297, varbit: 462 },
] as const;

/** Drawn only this close to the mounds' middle (the Barrows hill, on the surface). */
const CENTRE = { x: 3565, y: 3288 };
const RANGE = 40;
const CLEARED: Rgba = [0, 1, 0, 1];
const STANDING: Rgba = [1, 1, 1, 0.9];
const FILL: Rgba = [0, 0, 0, 50 / 255];
const TICK_WIDTH = 3;

export type MoundMark = { name: string; cleared: boolean; tile: Point[]; at: Point };

/** Whether a brother is down, from the server's killed varbits. */
export function moundStates(getVarbit: (id: number) => number): { name: string; cleared: boolean; x: number; y: number }[] {
    return MOUNDS.map((mound) => ({ name: mound.name, cleared: getVarbit(mound.varbit) === 1, x: mound.x, y: mound.y }));
}

/**
 * Barrows mounds: on the surface, each mound's dig tile is outlined with its brother's name above
 * it, green with a tick once he is killed this run (ours; RuneLite's Barrows plugin has no such marks).
 */
export class BarrowsMoundsPlugin extends Plugin {
    static descriptor: PluginDescriptor = {
        name: "Barrows Mounds",
        description: "Name each Barrows mound's brother and tick the ones killed this run",
        tags: ["barrows", "brothers", "minigame", "overlay"],
        enabledByDefault: true,
        configKey: "barrowsmoundsplugin",
    };

    private readonly client: OsrsClient;
    private marks: MoundMark[] = [];

    readonly widgetOverlay: WidgetOverlay = {
        drawBelowWidgets: true,
        signature: () => {
            this.marks = this.build();
            return this.marks.length === 0 ? "" : JSON.stringify(this.marks.map((m) => [m.name, m.cleared, m.tile.flat().map(Math.round)]));
        },
        draw: (context) => this.draw(context),
    } as WidgetOverlay;

    constructor(client?: OsrsClient) {
        super();
        this.client = client ?? inject<OsrsClient>(CLIENT_TOKEN);
    }

    private playerTile(): { x: number; y: number; plane: number } | undefined {
        const client: any = this.client;
        const players = client?.playerEcs;
        const index = players?.getIndexForServerId?.(client.controlledPlayerServerId);
        if (index === undefined) return undefined;
        return { x: players.getX(index) >> 7, y: players.getY(index) >> 7, plane: players.getLevel(index) | 0 };
    }

    build(): MoundMark[] {
        const client: any = this.client;
        if (!this.isStarted() || toRuneLiteGameState(client?.gameState) !== GameState.LOGGED_IN) return [];
        const player = this.playerTile();
        if (!player || player.plane !== 0 || Math.max(Math.abs(player.x - CENTRE.x), Math.abs(player.y - CENTRE.y)) > RANGE) return [];
        const scene = client.sceneGeometry;
        if (!scene) return [];
        const vars = client.varManager;
        const marks: MoundMark[] = [];
        for (const mound of moundStates((id) => Number(vars?.getVarbit?.(id) ?? 0))) {
            const tile: Point[] = [];
            for (const [cx, cy] of [[mound.x, mound.y], [mound.x + 1, mound.y], [mound.x + 1, mound.y + 1], [mound.x, mound.y + 1]]) {
                const p = scene.worldToScreen(cx, scene.tileHeight(cx, cy, 0, mound.x + 0.5, mound.y + 0.5), cy);
                if (!p) break;
                tile.push([p[0], p[1]]);
            }
            if (tile.length !== 4) continue;
            const cx = mound.x + 0.5, cy = mound.y + 0.5;
            const top = scene.worldToScreen(cx, scene.tileHeight(cx, cy, 0) - 1.2, cy);
            if (!top) continue;
            marks.push({ name: mound.name, cleared: mound.cleared, tile, at: [top[0], top[1]] });
        }
        return marks;
    }

    private draw(context: WidgetOverlayDrawContext): Rect[] {
        const marks = this.marks;
        if (marks.length === 0) return [];
        const glr = context.renderer as any;
        const scale = sceneScale(context);
        const font = sceneFont(overlayFont("dynamic"), scale);
        const rects: Rect[] = [];
        for (const mark of marks) {
            const colour = mark.cleared ? CLEARED : STANDING;
            glr.drawPolyline?.(mark.tile, 2, colour, true);
            glr.drawPolygon?.(mark.tile, FILL);
            const [x, y] = mark.at;
            const rgb = (Math.round(colour[0] * 255) << 16) | (Math.round(colour[1] * 255) << 8) | Math.round(colour[2] * 255);
            const r = drawSceneText(context, font, mark.name, x, y, rgb, { center: true });
            rects.push(r);
            if (mark.cleared) {
                // A tick after the name: a short stroke down, then a long one up.
                const s = scale.y, left = r.x + r.w + 4 * s, base = r.y + r.h * 0.6;
                const tick: Point[] = [[left, base], [left + 3 * s, base + 3 * s], [left + 9 * s, base - 5 * s]];
                glr.drawPolyline?.(tick, TICK_WIDTH, CLEARED, false);
                rects.push({ x: left - 2, y: base - 6 * s, w: 12 * s, h: 10 * s });
            }
            const xs = mark.tile.map((p) => p[0]), ys = mark.tile.map((p) => p[1]);
            rects.push({ x: Math.min(...xs) - 2, y: Math.min(...ys) - 2, w: Math.max(...xs) - Math.min(...xs) + 4, h: Math.max(...ys) - Math.min(...ys) + 4 });
        }
        return rects;
    }
}
