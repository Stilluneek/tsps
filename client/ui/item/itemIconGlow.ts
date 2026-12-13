import type { SpritePixels } from "../../rs/sprite/SpritePixels";

/**
 * Item icons that glow: a one-pixel neon ring drawn around the item's red jewel, before the
 * usual black outline (so the black wraps the glow). Ours, for the server's custom items
 * (server/data/definitions/custom-items.json): 50007 Amulet of eternal blood fury, 50008 Eternal
 * blood shard.
 */
const GLOWING_ITEMS = new Map<number, number>([
    [50007, 0xff2a2a],
    [50008, 0xff2a2a],
]);

/** A red pixel of the jewel: clearly more red than green or blue. */
function isJewel(rgb: number): boolean {
    if (rgb === 0) return false;
    const r = (rgb >> 16) & 0xff;
    const g = (rgb >> 8) & 0xff;
    const b = rgb & 0xff;
    return r >= 30 && r > g * 1.8 && r > b * 1.8;
}

/** Rings the item's red pixels with its glow colour, on transparent pixels only. */
export function applyItemIconGlow(sprite: SpritePixels, itemId: number): void {
    const colour = GLOWING_ITEMS.get(itemId | 0);
    if (colour === undefined) return;
    const { pixels, subWidth: w, subHeight: h } = sprite;
    const out = new Int32Array(pixels);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (pixels[i] !== 0) continue;
            if (
                (x > 0 && isJewel(pixels[i - 1])) ||
                (x < w - 1 && isJewel(pixels[i + 1])) ||
                (y > 0 && isJewel(pixels[i - w])) ||
                (y < h - 1 && isJewel(pixels[i + w]))
            ) {
                out[i] = colour;
            }
        }
    }
    pixels.set(out);
}

export function hasItemIconGlow(itemId: number): boolean {
    return GLOWING_ITEMS.has(itemId | 0);
}
