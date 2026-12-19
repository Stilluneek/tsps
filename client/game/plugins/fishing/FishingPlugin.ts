import { GameState } from "@runelite/api/GameState";
import type { ConfigChanged, GameStateChanged, NpcChanged, NpcDespawned, NpcSpawned } from "@runelite/api/events";
import { ConfigManager } from "@runelite/client/config/ConfigManager";
import { Plugin, type PluginDescriptor } from "@runelite/client/plugins/Plugin";
import { CLIENT_TOKEN, inject } from "@runelite/client/plugins/PluginInjector";
import { baseNpcTypeId } from "../../../custom/npcs/NpcModelOverrideRegistry";
import { getEffectiveNpcType } from "../../../render/webgpu/actors/actorPacking";
import type { NpcType } from "../../../rs/config/npctype/NpcType";
import { toRuneLiteGameState } from "../../../runelite/impl/GameStateMapping";
import type { OsrsClient } from "../../OsrsClient";
import type { WidgetOverlay } from "../ClientPluginManager";
import { FishingConfig } from "./FishingConfig";
import { FishingOverlay } from "./FishingOverlay";
import { type FishingSpot, findFishingSpot } from "./FishingSpot";

export type TrackedSpot = { ecsId: number; id: number; spot: FishingSpot };

/**
 * RuneLite's Fishing plugin, its spot overlay: an icon of the fish above each fishing spot, and
 * optionally the fish's names and the spot's tile.
 */
export class FishingPlugin extends Plugin {
    static descriptor: PluginDescriptor = {
        name: "Fishing",
        enabledByDefault: true,
        description: "Show fishing spot icons and names",
        tags: ["overlay", "skilling", "fish", "spots"],
        configKey: "fishing",
    };

    static config = FishingConfig;

    private readonly configManager = inject(ConfigManager);
    readonly config = this.configManager.getConfig(FishingConfig);
    private readonly osrsClient: OsrsClient;
    /** The fishing spots in the scene, by ECS id. */
    readonly spots = new Map<number, TrackedSpot>();
    readonly overlays: readonly WidgetOverlay[];

    constructor(osrsClient?: OsrsClient) {
        super();
        this.osrsClient = osrsClient ?? inject<OsrsClient>(CLIENT_TOKEN);
        this.overlays = [new FishingOverlay(this)];
    }

    widgetOverlays(): WidgetOverlay[] {
        return this.isStarted() ? [...this.overlays] : [];
    }

    protected async startUp(): Promise<void> {
        this.rebuild();
    }

    protected async shutDown(): Promise<void> {
        this.spots.clear();
        (this.overlays[0] as FishingOverlay).release();
    }

    getClient(): OsrsClient {
        return this.osrsClient;
    }

    playerPlane(): number {
        const client: any = this.osrsClient;
        const players = client?.playerEcs;
        const index = players?.getIndexForServerId?.(client.controlledPlayerServerId);
        return index === undefined ? 0 : players.getLevel(index) | 0;
    }

    npcId(ecsId: number): number {
        return baseNpcTypeId(this.osrsClient.npcEcs.getNpcTypeId(ecsId) | 0);
    }

    npcType(ecsId: number): NpcType | undefined {
        const id = this.npcId(ecsId);
        return id >= 0 ? getEffectiveNpcType(this.osrsClient, id) : undefined;
    }

    private refresh(ecsId: number): void {
        const id = this.npcId(ecsId);
        const type = this.npcType(ecsId);
        const spot = findFishingSpot(id, type?.name, type?.actions ?? []);
        if (spot) this.spots.set(ecsId, { ecsId, id, spot });
        else this.spots.delete(ecsId);
    }

    rebuild(): void {
        this.spots.clear();
        const state = toRuneLiteGameState((this.osrsClient as any)?.gameState);
        if (state !== GameState.LOGGED_IN && state !== GameState.LOADING) return;
        const npcs = this.osrsClient.npcEcs;
        if (!npcs) return;
        for (const ecsId of npcs.getAllActiveIds()) {
            if (npcs.isLinked(ecsId)) this.refresh(ecsId);
        }
    }

    onNpcSpawned(event: NpcSpawned): void {
        this.refresh(event.getNpc().ecsId);
    }

    onNpcChanged(event: NpcChanged): void {
        this.refresh(event.getNpc().ecsId);
    }

    onNpcDespawned(event: NpcDespawned): void {
        this.spots.delete(event.getNpc().ecsId);
    }

    onGameStateChanged(event: GameStateChanged): void {
        const state = event.getGameState();
        if (state === GameState.LOGIN_SCREEN || state === GameState.HOPPING) this.spots.clear();
    }

    onConfigChanged(event: ConfigChanged): void {
        if (event.getGroup() === FishingConfig.group) this.rebuild();
    }
}
