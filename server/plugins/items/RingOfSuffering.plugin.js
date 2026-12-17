const attachRecoil = require("./suffering/Recoil.RingOfSuffering");

module.exports = {
  name: "RingOfSuffering",
  description: "Handles the ring of suffering's recoil effect by reusing the shared recoil handling; optionally infuses it into the Eternal suffering.",
  members: true,
  config: {
    [attachRecoil.ETERNAL_RECOILS_CONFIG]: {
      type: "number", label: "Eternal suffering (rings of recoil)", default: 0, min: 0, integer: true,
      help: "0 as in OSRS. Above 0: every ring of recoil loaded into a ring of suffering is kept as infusion (it survives the ring running dry or being discharged), and at this many the ring becomes the Eternal suffering (or Eternal suffering (i)), which recoils with no charges. Dismantled, it gives an icon piece that also makes an Emperor ring into the Emperor's suffering.",
    },
  },
  _test: attachRecoil._test,
  register(api) {
    attachRecoil(api);
  },
};
