import assert from "node:assert/strict";
import { test } from "node:test";

import { SpritePixels } from "../rs/sprite/SpritePixels";
import { applyItemIconGlow, hasItemIconGlow } from "../ui/item/itemIconGlow";

const RED = 0xa01010, GREY = 0x404050, GLOW = 0xff2a2a;

function sprite(rows: number[][]): SpritePixels {
    return SpritePixels.fromPixels(Int32Array.from(rows.flat()), rows[0].length, rows.length);
}

test("the eternal blood fury items ring their red jewel with neon red; the chain and other items are untouched", () => {
    assert.equal(hasItemIconGlow(50007), true);
    assert.equal(hasItemIconGlow(50008), true);
    assert.equal(hasItemIconGlow(24777), false, "the ordinary blood shard");
    const rows = [
        [0, 0, 0, 0, 0],
        [0, GREY, 0, 0, 0],
        [0, 0, 0, RED, 0],
        [0, 0, 0, 0, 0],
    ];
    const glowing = sprite(rows);
    applyItemIconGlow(glowing, 50007);
    const p = Array.from(glowing.pixels);
    const at = (x: number, y: number) => p[y * 5 + x];
    assert.deepEqual([at(3, 1), at(2, 2), at(4, 2), at(3, 3)], [GLOW, GLOW, GLOW, GLOW], "around the jewel");
    assert.equal(at(3, 2), RED, "the jewel itself stays");
    assert.equal(at(0, 1), 0, "not around the grey chain");
    assert.equal(at(1, 1), GREY);
    const plain = sprite(rows);
    applyItemIconGlow(plain, 24777);
    assert.deepEqual(Array.from(plain.pixels), rows.flat());
});
