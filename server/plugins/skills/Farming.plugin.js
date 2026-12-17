/**
 * Farming: patches, growth, tools and storage, Tithe Farm, the Farming Guild and Hespori.
 * The parts live in ./farming/ (see Farming.md); Patches.Farming attaches every hook.
 */
module.exports = {
  name: "Farming",
  description: "Farming: patches, crop growth, tools and storage, Tithe Farm, the Farming Guild and Hespori.",
  config: {
    "Farming:growthMultiplier": {
      type: "number", label: "Crop growth speed", default: 1, min: 0, max: 60_000, exclusiveMin: true,
      help: "Makes crops and seedlings grow this many times faster. 1 is the normal speed. A Grid Master world defaults to 5 here. Weeds, compost bins and Tithe Farm keep theirs. Crops already planted keep the growth they have done and continue at the new speed.",
    },
    "Farming:plantTreeSeeds": {
      type: "boolean", label: "Plant tree seeds directly", default: false,
      help: "Off as in OSRS: a tree, fruit tree, hardwood, calquat or other tree seed must be grown into a sapling in a plant pot first. On: the seed goes straight into its patch with a seed dibber, and the sapling still works too.",
    },
  },
  members: true,
  register(api) {
    require("./farming/Core.Farming").init(api);
    require("./farming/Patches.Farming").attach(api);
  },
};
