/**
 * Floor hazards that are poison, acid or venom (Vorkath's acid, Zulrah's toxic clouds, the Tombs'
 * venom and acid, hydra and Sire pools, Duke Sucellus's bile): before one hurts a player, content
 * may make them immune, through the same `combat:status-apply` question poison and venom ask, with
 * kind "poison-floor" (a Grid Master perk answers it).
 */
const KIND = "poison-floor";

/** Whether `player` takes no harm from a poison, acid or venom floor hazard. `core` is the plugin API's. */
function immune(core, player) {
  if (!player?.isPlayer?.()) return false;
  const status = { target: player, kind: KIND, allow: true };
  core.PluginManager.emitCustomEvent("combat:status-apply", status);
  return status.allow === false;
}

module.exports = { immune, KIND };
