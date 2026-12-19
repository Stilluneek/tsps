import { GameState } from "@runelite/api/GameState";
import { overlayFont } from "@runelite/client/ui/overlay/OverlayFonts";
import { drawSceneText, sceneFont, sceneScale } from "@runelite/client/ui/overlay/SceneOverlayText";
import { toRuneLiteGameState } from "../../../runelite/impl/GameStateMapping";
import type { WidgetOverlay, WidgetOverlayDrawContext } from "../ClientPluginManager";
import { argbToRgba } from "../npcindicators/NpcIndicatorsConfig";
import type { FishingPlugin } from "./FishingPlugin";

type Point = [number, number];
type Rect = { x: number; y: number; w: number; h: number };
type Mark = { icon: number; name: string; at?: Point; tile?: Point[] };

const TEXTURE_PREFIX = "fishing-spot-icon:";
const TILE_WIDTH = 2;
const TILE_FILL: [number, number, number, number] = [0, 0, 0, 50 / 255];

/**
 * RuneLite's FishingSpotOverlay: above each spot the fish's inventory icon, with its name above that
 * when names are on, and the spot's tile when tiles are on. Drawn in the scene, under the widgets.
 */
export class FishingOverlay implements WidgetOverlay {
    readonly drawBelowWidgets = true;
    private marks: Mark[] = [];
    private readonly textures = new Map<number, { key: string; w: number; h: number } | null>();
    private renderer?: any;

    constructor(private readonly plugin: FishingPlugin) {}

    signature(): string {
        this.marks = this.build();
        return this.marks.length === 0 ? "" : JSON.stringify(this.marks.map((m) => [m.icon, m.name, m.at?.map(Math.round), m.tile?.flat().map(Math.round)]));
    }

    draw(context: WidgetOverlayDrawContext): Rect[] {
        const marks = this.marks;
        if (marks.length === 0) return [];
        const config = this.plugin.config;
        const showIcons = config.showIcons() === true;
        const showNames = config.showNames() === true;
        const color = Number(config.overlayColor()) >>> 0;
        const glr = context.renderer as any;
        this.renderer = glr;
        const scale = sceneScale(context);
        const font = sceneFont(overlayFont("dynamic"), scale);
        const rects: Rect[] = [];
        for (const mark of marks) {
            if (mark.tile) {
                glr.drawPolyline?.(mark.tile, TILE_WIDTH, argbToRgba(color), true);
                glr.drawPolygon?.(mark.tile, TILE_FILL);
                rects.push(bounds(mark.tile, TILE_WIDTH));
            }
            if (!mark.at) continue;
            let [x, y] = mark.at;
            if (showIcons) {
                const icon = this.texture(context, mark.icon);
                if (icon) {
                    const w = icon.w * scale.x, h = icon.h * scale.y;
                    glr.drawTexture(icon.tex, x - w / 2, y - h / 2, w, h);
                    rects.push({ x: x - w / 2, y: y - h / 2, w, h });
                    y -= h / 2 + 2 * scale.y;
                }
            }
            if (showNames) {
                const r = drawSceneText(context, font, mark.name, x, y, color & 0xffffff, { center: true });
                rects.push(r);
            }
        }
        return rects;
    }

    /** Frees the icon textures (on shutdown). */
    release(): void {
        for (const entry of this.textures.values()) if (entry) this.renderer?.deleteTexture?.(entry.key);
        this.textures.clear();
    }

    private texture(context: WidgetOverlayDrawContext, itemId: number): { tex: any; w: number; h: number } | undefined {
        const known = this.textures.get(itemId);
        if (known === null) return undefined;
        const renderer: any = context.renderer;
        if (known) {
            const tex = renderer.getTexture(known.key);
            if (tex) return { tex, w: known.w, h: known.h };
        }
        const source = context.itemImage?.(itemId, 1, 1);
        if (!source) return undefined;
        const trimmed = trim(source);
        if (!trimmed) {
            this.textures.set(itemId, null);
            return undefined;
        }
        const key = `${TEXTURE_PREFIX}${itemId}`;
        this.textures.set(itemId, { key, w: trimmed.width, h: trimmed.height });
        return { tex: renderer.createTextureFromCanvas(key, trimmed), w: trimmed.width, h: trimmed.height };
    }

    private build(): Mark[] {
        const plugin = this.plugin;
        if (!plugin.isStarted() || plugin.spots.size === 0) return [];
        const client: any = plugin.getClient();
        if (toRuneLiteGameState(client?.gameState) !== GameState.LOGGED_IN) return [];
        const scene = client.sceneGeometry;
        const npcs = client.npcEcs;
        if (!scene || !npcs) return [];
        const config = plugin.config;
        const icons = config.showIcons() === true, names = config.showNames() === true, tiles = config.showTiles() === true;
        if (!icons && !names && !tiles) return [];
        const plane = plugin.playerPlane();
        const marks: Mark[] = [];
        for (const tracked of plugin.spots.values()) {
            const { ecsId } = tracked;
            if ((npcs.getLevel(ecsId) | 0) !== plane) continue;
            const size = Math.max(1, npcs.getSize(ecsId) | 0);
            const cx = npcs.getWorldX(ecsId) / 128;
            const cy = npcs.getWorldY(ecsId) / 128;
            const mark: Mark = { icon: tracked.spot.icon, name: tracked.spot.name };
            if (tiles) mark.tile = tile(scene, cx - size / 2, cy - size / 2, size, plane);
            if (icons || names) {
                const height = scene.tileHeight(cx, cy, plane) - (scene.npcHeight(tracked.id) + 40) / 128;
                const p = scene.worldToScreen(cx, height, cy);
                if (p) mark.at = [p[0], p[1]];
            }
            if (mark.at || mark.tile) marks.push(mark);
        }
        return marks;
    }
}

function tile(scene: any, x: number, y: number, size: number, plane: number): Point[] | undefined {
    const out: Point[] = [];
    for (const [cx, cy] of [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]) {
        const p = scene.worldToScreen(cx, scene.tileHeight(cx, cy, plane, x + size / 2, y + size / 2), cy);
        if (!p) return undefined;
        out.push([p[0], p[1]]);
    }
    return out;
}

function bounds(points: Point[], pad: number): Rect {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
    return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

/** The item image cut down to its drawn pixels (RuneLite draws the bare image). */
function trim(source: HTMLCanvasElement): HTMLCanvasElement | undefined {
    if (typeof document === "undefined") return undefined;
    const ctx = source.getContext("2d");
    if (!ctx) return undefined;
    const { width, height } = source;
    const data = ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] === 0) continue;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
        }
    }
    if (maxX < 0) return undefined;
    const out = document.createElement("canvas");
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext("2d")!.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
}
