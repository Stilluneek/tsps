/**
 * Item icons drawn closer than the cache's zoom2d, as a multiplier on it (under 1 draws the item
 * larger). Ours, for icons that read too small in the inventory: 28769 Minion whistle (zoom2d 1514,
 * a tiny model) at about one and a half times its size.
 */
const ICON_ZOOM = new Map<number, number>([
    [28769, 0.65],
]);

/** The zoom multiplier for an item's icon: 1 for every item not listed. */
export function itemIconZoom(itemId: number): number {
    return ICON_ZOOM.get(itemId) ?? 1;
}
