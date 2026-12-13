import { sendChat } from "../../network/ServerConnection";

/**
 * Ctrl+; ::teleports, Ctrl+/ ::commands, Ctrl+H ::hometele (the spellbook's home teleport) and
 * Ctrl+B ::bank. They avoid the browser's shortcuts that a page cannot take (new tab, close, copy);
 * Ctrl+H (history) and Ctrl+B (bookmarks) are taken from the browser while the game has focus.
 */
const SHORTCUTS: Record<string, string> = { ";": "teleports", "/": "commands", h: "hometele", b: "bank" };

export function handleCommandShortcut(event: KeyboardEvent, loggedIn: boolean): boolean {
    if (!loggedIn || !event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.isComposing) return false;
    const command = SHORTCUTS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!command) return false;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) sendChat(`::${command}`);
    return true;
}
