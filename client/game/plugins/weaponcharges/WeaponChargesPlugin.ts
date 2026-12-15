import { GameState } from "@runelite/api/GameState";
import type { GameStateChanged, PluginMessage } from "@runelite/api/events";
import { EQUIPMENT, WORNITEMS } from "@runelite/api/gameval/InterfaceID";
import { Plugin, type PluginDescriptor } from "@runelite/client/plugins/Plugin";
import { CLIENT_TOKEN, inject } from "@runelite/client/plugins/PluginInjector";
import { FONT_PLAIN_11 } from "../../../ui/fonts";
import { drawTextGL } from "../../../widgets/components/TextRenderer";
import type { OsrsClient } from "../../OsrsClient";
import type { WidgetOverlay, WidgetOverlayDrawContext } from "../ClientPluginManager";

/** The server's WeaponCharges plugin sends the worn weapon's charges on this channel. */
export const WEAPON_CHARGES_CHANNEL = "weapon-charges";

/** Only worn equipment: the Equipment tab and the Equipment Stats screen. Never the inventory. */
const GROUPS = [WORNITEMS, EQUIPMENT];
const ITEM_WIDTH = 36;
/** Where the game draws an item's stack count: x 0, baseline 9, in the 36x32 item image. */
const COUNT_X = 0;
const COUNT_BASELINE = 9;
const YELLOW = 0xffff00;
const WHITE = 0xffffff;
const GREEN = 0x00ff00;

export type WornCharges = { itemId: number; charges: number };
type Box = { x: number; y: number; w: number; h: number };

/** The count as the game writes a stack: in full below 100,000, then K, then M. */
export function formatCharges(charges: number): string {
    if (charges >= 10_000_000) return `${Math.floor(charges / 1_000_000)}M`;
    if (charges >= 100_000) return `${Math.floor(charges / 1_000)}K`;
    return String(charges);
}

export function chargesColor(charges: number): number {
    if (charges >= 10_000_000) return GREEN;
    if (charges >= 100_000) return WHITE;
    return YELLOW;
}

/** Reads a "weapon-charges" message: a weapon id and a positive count, else nothing to show. */
export function parseCharges(data: any): WornCharges | undefined {
    const itemId = Number(data?.itemId);
    const charges = Number(data?.charges);
    if (!Number.isInteger(itemId) || itemId < 0 || !Number.isFinite(charges) || charges <= 0) return undefined;
    return { itemId, charges: Math.floor(charges) };
}

/** The worn weapon's charges, as a small count on its slot like the ammo slot's stack. */
export class WeaponChargesPlugin extends Plugin {
    static descriptor: PluginDescriptor = {
        name: "Weapon Charges",
        description: "Show the charges left in your worn weapon on its equipment slot",
        tags: ["combat", "charges", "equipment", "overlay"],
        enabledByDefault: true,
        configKey: "weaponchargesplugin",
    };

    private readonly client: OsrsClient;
    private worn?: WornCharges;

    readonly widgetOverlay: WidgetOverlay = {
        drawBeforeMenu: true,
        signature: () => {
            if (!this.worn) return "";
            const slots = this.slots();
            return slots.length === 0 ? "" : JSON.stringify([this.worn, slots]);
        },
        draw: (context) => this.draw(context),
    };

    constructor(client?: OsrsClient) {
        super();
        this.client = client ?? inject<OsrsClient>(CLIENT_TOKEN);
    }

    protected async shutDown(): Promise<void> {
        this.worn = undefined;
    }

    onPluginMessage(event: PluginMessage): void {
        if (event.channel === WEAPON_CHARGES_CHANNEL) this.worn = parseCharges(event.data);
    }

    onGameStateChanged(event: GameStateChanged): void {
        const state = event.getGameState();
        if (state === GameState.LOGIN_SCREEN || state === GameState.HOPPING) this.worn = undefined;
    }

    current(): WornCharges | undefined {
        return this.worn;
    }

    /** The worn weapon's slot on each equipment interface shown, in device pixels. */
    slots(): Box[] {
        const client: any = this.client;
        const manager = client?.widgetManager;
        const worn = this.worn;
        if (!worn || !this.isStarted() || !manager || client.gameState !== GameState.LOGGED_IN) return [];
        const slots: Box[] = [];
        const seen = new Set<any>();
        const visit = (widget: any): void => {
            if (!widget || seen.has(widget)) return;
            seen.add(widget);
            if (widget.hidden === true || widget.isHidden === true) return;
            if (typeof widget.uid === "number" && manager.isEffectivelyHidden?.(widget.uid)) return;
            if (widget.itemId === worn.itemId) {
                const { _absX: x, _absY: y, _absWidth: w, _absHeight: h } = widget;
                if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) slots.push({ x, y, w, h });
            }
            for (const child of widget.children ?? []) visit(child);
        };
        for (const group of GROUPS) {
            for (const widget of manager.getWidgetsForGroup?.(group) ?? []) visit(widget);
        }
        return slots;
    }

    private draw(context: WidgetOverlayDrawContext): Box[] {
        const worn = this.worn;
        const slots = this.slots();
        if (!worn || slots.length === 0) return [];
        const { renderer, fontLoader } = context;
        const font: any = fontLoader(FONT_PLAIN_11);
        const ascent = Number(font?.maxAscent || font?.ascent || 9);
        const text = formatCharges(worn.charges);
        const color = chargesColor(worn.charges);
        const rects: Box[] = [];
        for (const slot of slots) {
            const s = slot.w / ITEM_WIDTH;
            const box = { x: slot.x + COUNT_X * s, y: slot.y + (COUNT_BASELINE - ascent) * s, w: slot.w, h: (ascent + 4) * s };
            drawTextGL(renderer, fontLoader, text, box.x, box.y, box.w, box.h, FONT_PLAIN_11, color, 0, 0, true, 1, undefined, s, s);
            rects.push(box);
        }
        return rects;
    }
}
