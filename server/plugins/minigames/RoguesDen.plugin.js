/**
 * Rogues' Den (https://oldschool.runescape.wiki/w/Rogues%27_Den): the Burthorpe maze's doorway
 * and lobby, its floor/wall traps and agility obstacles, the eight wall safes, the lobby safes,
 * the equipment crate/kit rewards, and the run's stat/experience bookkeeping. The real cache
 * object placements are indexed by ./roguesden/Common.RoguesDen; each part is its own unit.
 */
const Common = require("./roguesden/Common.RoguesDen");

module.exports = {
  name: "RoguesDen",
  description: "Adds Rogues' Den in Burthorpe: its traps and agility obstacles, the wall and lobby safes and the equipment crate rewards.",
  config: {
    "RoguesDen:alwaysCrate": {
      type: "boolean", label: "Wall safes always give the equipment crate", default: false,
      help: "Off as in OSRS: a cracked maze safe gives a Rogue's equipment crate 5 times in 8 and a Rogue kit otherwise. On: always the crate.",
    },
  },
  members: true,
  register(api) {
    Common.init(api);
    require("../skills/agility/ObstacleRunner.Agility").init(api);
    api.registerArea(require("./roguesden/Area.RoguesDen").createArea());
    require("./roguesden/Run.RoguesDen").attach(api);
    require("./roguesden/Lobby.RoguesDen").attach(api);
    require("./roguesden/Interactions.RoguesDen").attach(api);
    require("./roguesden/Puzzles.RoguesDen").attach(api);
    require("./roguesden/Rewards.RoguesDen").attach(api);
    require("./roguesden/AutoRun.RoguesDen").attach(api);
  },
};
