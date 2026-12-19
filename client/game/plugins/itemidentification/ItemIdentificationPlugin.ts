/*
 * Ported to TypeScript from RuneLite's Item Identification plugin. BSD 2-Clause License.
 */
import { GameState } from "@runelite/api/GameState";
import { BANKMAIN } from "@runelite/api/gameval/InterfaceID";
import { ConfigManager } from "@runelite/client/config/ConfigManager";
import { Plugin, type PluginDescriptor } from "@runelite/client/plugins/Plugin";
import { CLIENT_TOKEN, inject } from "@runelite/client/plugins/PluginInjector";
import { FONT_PLAIN_11 } from "../../../ui/fonts";
import { drawTextGL } from "../../../widgets/components/TextRenderer";
import type { OsrsClient } from "../../OsrsClient";
import type { WidgetOverlay, WidgetOverlayDrawContext } from "../ClientPluginManager";
import { TAGGED_INTERFACES, canonicalItemId } from "../inventorytags/inventoryTags";
import { ItemIdentificationConfig } from "./ItemIdentificationConfig";
import { CATEGORY_KEYS, identify, type Identification } from "./itemIdentification";

/** The inventory-like interfaces RuneLite labels, plus the bank's own grid. */
const GROUPS: readonly number[] = [...TAGGED_INTERFACES, BANKMAIN];
const ITEM_WIDTH = 36;
const ITEM_HEIGHT = 32;

export type LabelledSlot = { text: string; x: number; y: number; w: number; h: number };

/**
 * RuneLite's Item Identification, for seeds: a short name on each seed's icon (Cadantine seed
 * shows "Cadan"), in the inventory, bank, seed vault and other item containers.
 */
export class ItemIdentificationPlugin extends Plugin {
    static descriptor: PluginDescriptor = {
        name: "Item Identification",
        description: "Show identifying text over seeds",
        tags: ["overlay", "inventory", "bank", "seeds", "farming", "identify"],
        enabledByDefault: true,
        configKey: "itemidentificationplugin",
    };

    static config = ItemIdentificationConfig;

    private readonly configManager = inject(ConfigManager);
    private readonly config: any = this.configManager.getConfig(ItemIdentificationConfig);
    private readonly client: OsrsClient;
    /** Each item id's label, looked up once from its cache name. */
    private readonly cache = new Map<number, Identification | null>();

    readonly widgetOverlay: WidgetOverlay = {
        drawBeforeMenu: true,
        signature: () => {
            const slots = this.slots();
            return slots.length === 0 ? "" : JSON.stringify([this.color(), slots]);
        },
        draw: (context) => this.draw(context),
    };

    constructor(client?: OsrsClient) {
        super();
        this.client = client ?? inject<OsrsClient>(CLIENT_TOKEN);
    }

    /** The label for an item, noted items included, or undefined when it has none or is off. */
    labelFor(itemId: number): string | undefined {
        const id = this.identification(itemId);
        if (!id || this.config[CATEGORY_KEYS[id.category]]?.() === false) return undefined;
        return this.config.identificationType?.() === "SHORT" ? id.short : id.medium;
    }

    private identification(itemId: number): Identification | undefined {
        if (!(itemId >= 0)) return undefined;
        let id = this.cache.get(itemId);
        if (id === undefined) {
            const loader: any = (this.client as any)?.objTypeLoader;
            const load = loader ? (n: number) => loader.load(n) : undefined;
            const real = canonicalItemId(itemId, load);
            id = identify(load?.(real)?.name) ?? null;
            this.cache.set(itemId, id);
        }
        return id ?? undefined;
    }

    private color(): number {
        const value = Number(this.config.textColor?.());
        return Number.isFinite(value) ? value & 0xffffff : 0xffffff;
    }

    /** Every shown seed slot with its label, in device pixels. */
    slots(): LabelledSlot[] {
        const client: any = this.client;
        const manager = client?.widgetManager;
        if (!this.isStarted() || !manager || client.gameState !== GameState.LOGGED_IN) return [];
        const slots: LabelledSlot[] = [];
        const seen = new Set<any>();
        const visit = (widget: any): void => {
            if (!widget || seen.has(widget)) return;
            seen.add(widget);
            if (widget.hidden === true || widget.isHidden === true) return;
            if (typeof widget.uid === "number" && manager.isEffectivelyHidden?.(widget.uid)) return;
            if (typeof widget.itemId === "number" && widget.itemId >= 0) {
                const text = this.labelFor(widget.itemId);
                const { _absX: x, _absY: y, _absWidth: w, _absHeight: h } = widget;
                if (text && [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0) slots.push({ text, x, y, w, h });
            }
            for (const child of widget.children ?? []) visit(child);
        };
        for (const group of GROUPS) {
            for (const widget of manager.getWidgetsForGroup?.(group) ?? []) visit(widget);
        }
        return slots;
    }

    private draw(context: WidgetOverlayDrawContext): LabelledSlot[] {
        const slots = this.slots();
        if (slots.length === 0) return [];
        const { renderer, fontLoader } = context;
        const font: any = fontLoader(FONT_PLAIN_11);
        const ascent = Number(font?.maxAscent || font?.ascent || 9);
        const color = this.color();
        const drawn: LabelledSlot[] = [];
        for (const slot of slots) {
            // RuneLite draws the text with its baseline on the icon's bottom edge, one pixel in.
            const s = slot.w / ITEM_WIDTH;
            const baseline = slot.y + (ITEM_HEIGHT - 1) * (slot.h / ITEM_HEIGHT);
            const box = { text: slot.text, x: slot.x - s, y: baseline - ascent * s, w: slot.w + s, h: (ascent + 4) * s };
            drawTextGL(renderer, fontLoader, slot.text, box.x, box.y, box.w, box.h, FONT_PLAIN_11, color, 0, 0, true, 1, undefined, s, s);
            drawn.push(box);
        }
        return drawn;
    }
}
