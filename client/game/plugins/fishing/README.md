# Fishing

The fishing spot overlay of RuneLite's Fishing plugin. It is on by default, as in RuneLite.

Above each fishing spot it draws the inventory icon of the fish the spot gives: raw shrimps for
small net/bait spots, salmon for lure/bait, lobster for cage/harpoon, shark for big net/harpoon,
leaping sturgeon for barbarian spots, dark crab, and the special spots (monkfish, anglerfish,
karambwan, karambwanji, minnows, the eels, Camdozaal's guppy).

## Settings

Config group `fishing`, with RuneLite's keys:

- **Display spot icons** (on): the fish icon above each spot.
- **Display spot names** (off): the spot's fish ("Lobster, Swordfish, Tuna") above the icon.
- **Display spot tiles** (off): the spot's tile.
- **Overlay color**: the colour of the names and tiles.

## Differences from RuneLite

- Spots are told apart as the server's Fishing plugin fishes them: by their options ("Cage/Harpoon"),
  and by NPC id only for the spots whose options mean other fish in different places. RuneLite keeps
  a list of NPC ids per spot type.
- Not ported: the trip and session stats, the minnow and aerial fishing timers, and the "fishing
  spot moved" notifications.
