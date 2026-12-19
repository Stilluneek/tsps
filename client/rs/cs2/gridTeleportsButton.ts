import { insertOps, type Op } from "./cs2Insert";
import { Opcodes } from "./Opcodes";
import type { Script } from "./Script";

/**
 * A Teleports button beside Grid Master's minimap orb. Cache script 8222 draws the orb (8185 makes
 * the button at the position 8219 picks for the layout, then the onop calls 8224, which sends
 * if_triggeroplocal on orbs component 160:1 with one int, 0). The patch adds, at the script's end
 * (only where the orb was drawn), a small graphic just to the orb's right with a "Teleports" op
 * whose onop is the same 8224 call with the op's number: 1 (Teleports) opens ::teleports, 2 (Last Destination)
 * goes to the last one (::teleports last); the server (Grid.GridMaster) answers both.
 *
 * The button takes a layer slot well past the orb's (the orb's own parts are its children). Not the
 * next one: the orb's onop first runs 9124, which triggers op 1 on the layer's child numbered by
 * the orb's param 2343 (1, the index 8185 gave one of the orb's own parts), so a button in slot 1
 * was clicked along with the orb and ::teleports opened under the grid.
 *
 * Found by its shape, so a cache whose script differs is left alone (with a warning).
 */
export const GRID_ORB_SCRIPT_ID = 8222;
/** Standard spellbook teleport icon (blue circle with a house), 24x24. */
export const TELEPORTS_BUTTON_SPRITE = 355;
/** The int the button's Open op sends (the orb's own sends 0). */
export const TELEPORTS_TRIGGER_ARG = 1;
/** The int its Last Destination op sends. */
export const LAST_DESTINATION_TRIGGER_ARG = 2;
/** How far past the orb's slot the button goes: clear of the orb's params 2343-2345 (1, 3 and 5). */
export const TELEPORTS_BUTTON_SLOT_OFFSET = 10;

const MAKE_BUTTON_SCRIPT = 8185;
const ORB_ONOP_SCRIPT = 8224;
const SIZE = 24;
/** Right of the orb (34 wide) with a small gap, and centred on its height. */
const OFFSET_X = 36;
const OFFSET_Y = 5;
const EVENT_COM = -2147483645;
const EVENT_COMSUBID = -2147483643;
/** event_opindex: the op clicked (1 Open, 2 Last Destination). */
const EVENT_OPINDEX = -2147483644;
const X_ALIGN_RIGHT = 2;

let warned = false;
function giveUp(reason: string): false {
    if (!warned) {
        warned = true;
        console.warn(`[cs2] Grid Master teleports button skipped: ${reason}`);
    }
    return false;
}

/** Patches the parsed orb script in place. Returns whether it was patched. */
export function patchGridTeleportsButton(script: Script): boolean {
    const ops = script.instructions;
    const ints = script.intOperands;
    const make = ops.findIndex((op, pc) => op === Opcodes.INVOKE && ints[pc] === MAKE_BUTTON_SCRIPT);
    if (make < 12) return giveUp("no orb button call");
    // 8185(layer, index, x, y, xmode, ymode, ...): the locals the orb is placed with.
    const args = [make - 12, make - 11, make - 10, make - 9, make - 8, make - 7];
    if (args.some((pc) => ops[pc] !== Opcodes.ILOAD)) return giveUp("the orb's place isn't in locals");
    const [layer, index, x, y, xMode, yMode] = args.map((pc) => ints[pc]);
    const onop = ops.findIndex((op, pc) => op === Opcodes.ICONST && ints[pc] === ORB_ONOP_SCRIPT);
    if (onop < 0 || ops[onop + 3] !== Opcodes.ILOAD || ops[onop + 6] !== Opcodes.CC_SETONOP) return giveUp("no orb onop");
    const component = ints[onop + 3];
    // The orb's slot in the layer: the index local's first value (8185 returns the orb's own child count after it).
    const first = ops.findIndex((op, pc) => op === Opcodes.ISTORE && ints[pc] === index && ops[pc - 1] === Opcodes.ICONST);
    if (first < 0 || first > make) return giveUp("the orb's slot isn't a constant");
    const slot = ints[first - 1] + TELEPORTS_BUTTON_SLOT_OFFSET;
    const end = ops.length - 1;
    // The orb's path ends: iload index, iconst 1, add, istore index, return.
    const tail = [Opcodes.ILOAD, Opcodes.ICONST, Opcodes.ADD, Opcodes.ISTORE, Opcodes.RETURN];
    if (tail.some((op, i) => ops[end - 4 + i] !== op) || ints[end - 4] !== index || ints[end - 1] !== index) {
        return giveUp("the orb's script doesn't end as expected");
    }
    const button: Op[] = [
        // cc_create(layer, graphic, the slot after the orb's, not nested).
        [Opcodes.ILOAD, layer],
        [Opcodes.ICONST, 5],
        [Opcodes.ICONST, slot],
        [Opcodes.ICONST, 0],
        [Opcodes.CC_CREATE, 0],
        [Opcodes.ICONST, SIZE],
        [Opcodes.ICONST, SIZE],
        [Opcodes.ICONST, 0],
        [Opcodes.ICONST, 0],
        [Opcodes.CC_SETSIZE, 0],
        // x: to the orb's right, which is a smaller x when the layout aligns it from the right.
        [Opcodes.ILOAD, x],
        [Opcodes.ILOAD, xMode],
        [Opcodes.ICONST, X_ALIGN_RIGHT],
        [Opcodes.IF_ICMPEQ, 3],
        [Opcodes.ICONST, OFFSET_X],
        [Opcodes.ADD, 0],
        [Opcodes.JUMP, 2],
        [Opcodes.ICONST, OFFSET_X],
        [Opcodes.SUB, 0],
        [Opcodes.ILOAD, y],
        [Opcodes.ICONST, OFFSET_Y],
        [Opcodes.ADD, 0],
        [Opcodes.ILOAD, xMode],
        [Opcodes.ILOAD, yMode],
        [Opcodes.CC_SETPOSITION, 0],
        [Opcodes.ICONST, TELEPORTS_BUTTON_SPRITE],
        [Opcodes.CC_SETGRAPHIC, 0],
        [Opcodes.ICONST, 1],
        [Opcodes.SCONST, 0, "Open"],
        [Opcodes.CC_SETOP, 0],
        [Opcodes.ICONST, LAST_DESTINATION_TRIGGER_ARG],
        [Opcodes.SCONST, 0, "Last Destination"],
        [Opcodes.CC_SETOP, 0],
        [Opcodes.SCONST, 0, "<col=ff9040>Teleports</col>"],
        [Opcodes.CC_SETOPBASE, 0],
        [Opcodes.ICONST, ORB_ONOP_SCRIPT],
        [Opcodes.ICONST, EVENT_COM],
        [Opcodes.ICONST, EVENT_COMSUBID],
        [Opcodes.ILOAD, component],
        [Opcodes.ICONST, EVENT_OPINDEX],
        [Opcodes.SCONST, 0, "iiii"],
        [Opcodes.CC_SETONOP, 0],
    ];
    // Before the final return, after the index's increment; a jump straight to the return (no orb
    // drawn: not a Grid Master world) skips the button too.
    insertOps(script, end, button, false);
    return true;
}
