/**
 * Ours: every fairy ring's world map tooltip names its code, "Fairy ring (CKR)". The cache's tooltip
 * script for a ring's map element (7317, from 1847 via 4792) gives the fairy ring table's
 * mapelement_tooltip only once the ring is in the travel log (7866 reads the ring's log varbit),
 * and a bare "Fairy ring" before that. Here the log check answers yes for the tooltip, and only
 * for it: the travel log itself still shows what the player has visited.
 */
export const FAIRY_RING_TOOLTIP_SCRIPT = 7317;
export const FAIRY_RING_LOGGED_SCRIPT = 7866;

/** Whether an invoke of `scriptId` from `callerId` is the tooltip's travel-log check, answered 1. */
export function answersFairyRingLogged(callerId: number | undefined, scriptId: number): boolean {
    return scriptId === FAIRY_RING_LOGGED_SCRIPT && callerId === FAIRY_RING_TOOLTIP_SCRIPT;
}
