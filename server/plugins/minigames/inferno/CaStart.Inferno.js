// Custom: a Combat Achievement reward start for the Inferno. Left-click "Jump-in" starts at wave 1 as
// usual; the chasm's second option, "CA Reward, Wave X Start", starts later, by the highest Combat
// Achievement tier unlocked: Hard 33 (the rangers), Elite 50, Master 63 (the last magers), Grandmaster 68 (the triple Jads).
const entry = require("./Entry.Inferno");

let api;

// The open chasm's multiloc (the_inferno_multi), 6x6 from its south-west tile.
const PLACEMENT = [2493, 5124, 0];
const CA_START_OP = 2;
// Highest first.
const CA_START_WAVES = [
  { tier: "grandmaster", wave: 68 },
  { tier: "master", wave: 63 },
  { tier: "elite", wave: 50 },
  { tier: "hard", wave: 33 },
];

function tierUnlocked(player, tier) {
  const request = { player, tier };
  api.emitCustomEvent("combat-achievements:tier", request);
  return request.unlocked === true;
}

/** The wave the player's best Combat Achievement tier starts them at, or null below Hard. */
function caStartWave(player) {
  if (!player) return null;
  return CA_START_WAVES.find(({ tier }) => tierUnlocked(player, tier))?.wave ?? null;
}

const label = (wave) => `CA Reward, Wave ${wave} Start`;

/** "map-warps:extra-actions": the client's right-click option, for players with Hard tier or better. */
function menuActions({ player, rows }) {
  const wave = caStartWave(player);
  if (wave) rows.push({ id: entry.INFERNO_ENTRANCE, op: CA_START_OP, from: PLACEMENT, actionLabel: label(wave) });
}

/** "object:menu-options": the same label server-side, so the click is recognised. */
function labelOption({ player, object, options }) {
  if (object?.getId?.() !== entry.INFERNO_ENTRANCE) return;
  const wave = caStartWave(player);
  if (wave) options[CA_START_OP - 1] = label(wave);
}

function caJumpIn(event) {
  const wave = caStartWave(event.player);
  if (!wave) {
    event.player.sendMessage("You need the Hard Combat Achievement tier to start the Inferno at a later wave.");
    return true;
  }
  return entry.jumpIn(event, wave);
}

function init(pluginApi) {
  api = pluginApi;
  api.onCustomEvent("map-warps:extra-actions", menuActions);
  api.onCustomEvent("object:menu-options", labelOption);
  api.onObjectSecondClick(entry.INFERNO_ENTRANCE, caJumpIn);
}

module.exports = { init, caStartWave, menuActions, labelOption, caJumpIn, CA_START_WAVES, PLACEMENT, label };
