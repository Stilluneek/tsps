# Grid Master

The October-November 2025 community event (https://oldschool.runescape.wiki/w/Grid_Master): a
fresh Ironman completes tasks on a 7x7 grid; every tile, row and column gives a reward.

A world runs it with `"pluginConfig": { "GridMaster:enabled": true }`: every login is then the
account's Grid Master character, saved apart from its other characters. `::grid` opens the grid;
`::gridtile <0-48>` (developer) completes a tile.

## Custom grid

`plugins/modes/gridmaster/data/custom-grid.json` puts the world's own board over the cache's, one
tile or line at a time; a tile it does not list keeps the 2025 tile, task and reward. With no file,
the 2025 grid is played as it is. `Data.GridMaster` reads it at startup (a key that is no tile or
line, or a `from` that names no reward, stops the server with the reason), and the task engine
takes a listed tile's own `trigger`, `any` or `parts` in place of `tile-triggers.json`'s.

- World settings: `endDate: false` hides the grid's End Date (the event row sent with event_end
  -1); `rates` go over `data/gridmaster.json`'s (`minigamePoints`, `farmingGrowth`, `slayerPoints`,
  `drops`; `extraMinigames` adds to the boosted minigames' list); `combatXp` multiplies Attack, Strength, Defence, Prayer, Ranged and Magic experience
  on top of every other rate. As shipped: no end date, minigame points x5 (with Tempoross's permits and Wintertodt's reward
  rolls added to the list), Pest Control and Soul Wars points buying XP again (`noXpRewards: []`), farming x8, combat XP
  1.5x. The Bonus Effects panel's rate lines are constants in cache script 8149, not data, so the
  client patches that script to match (`client/rs/cs2/gridBonusScript.ts`: Minigame Points x5,
  Farming Tickrate x8, and a Combat XP 1.5x line after Slayer Points). Change both together.
- `allQuests: true` completes every quest this server has (`QuestRuntime.getRegisteredQuests()`)
  at each login, as the mode's 30 start quests are: no experience, no items, no line each, and the
  start line counts them. The list goes round twice, for a quest that completes only after
  another (The Enchanted Key after Making History). As shipped, on; the seven tiles whose reward
  was a quest (9, 12, 19, 29, 34, 40) give a "Placeholder reward" that does nothing, to be
  replaced. A placeholder claimed stays claimed when the reward is changed later.
- **Grimoire** gives every prayer, as the Wiki's Grimoire (Grid Master) says (`gridPrayers` on the grimoire effect): Chivalry, Piety, Rigour, Augury and Preserve, the Royal Titans' Deadeye and Mystic Vigour, and (ours) the Fractured Archive's Zeal in Piety's place. The Prayer level still counts.
- `autoComplete: { diaries, combatTasks }` completes every achievement diary task and every combat
  achievement up to that tier (`easy`, `medium`, `hard`, `elite`; combat tasks also `master` and
  `grandmaster`) at each login, silently (`diary:complete-tiers`, `combat-achievements:complete-tiers`).
  The tier rewards are still claimed as usual (the diary NPCs, Ghommal). As shipped, both through `medium`.
- Swapped rewards, as shipped: tile 26 is "Kill Brutus" (Brutus or Demonic Brutus, the cache's
  own Brutus picture, sprite 6382) for the +1 All Combat Masteries that tile 38 (Bryophyta's chest)
  gave; tile 38 gives the Guardian that tile 13 (the 30-minute Inferno) gave; tile 13 and tile 34 (TzTok-Jad) each give a
  piece of the Thorns set (Perks), after Demonic Pacts' Thorns pacts; its bonuses go by the pieces
  owned, whichever tiles gave them. One: while a shield (or a wielded bulwark), Fire cape or
  Infernal cape is worn, each hitsplat of an NPC's attack, a 0 too, hits it back for 3, as the
  pacts' Thorns does (the wearer's damage, melee XP, none on a monster immune to recoil). Two:
  plus 1% of the total defence bonuses. Three (a tile not yet chosen): a second hit of half that.
- Tile 12 (Defeat Zulrah with a blowpipe) gives Poison Immunity (Perks, ours): `combat:status-apply`
  refuses poison, venom and disease, and its "poison-floor" kind, which the poison, acid and venom
  floor hazards ask before they hurt (server/plugins/combat/PoisonFloor.js): Vorkath's acid pools,
  Zulrah's toxic clouds, Zebak's acid, Apmeken's venom pools, Crondis's acid trails, hydra,
  Alchemical Hydra and Abyssal Sire pools, Duke Sucellus's bile, the Sulphur mine's poison gas
  clouds and Shilo Village's green mist. Other floor hazards still hurt.
- Tile 9 is "Kill the King Black Dragon" (it was a Hueycoatl kill with a placeholder reward) and gives
  Dragonfire Immunity (Perks, ours): `combat:status-apply` refuses "dragonfire", which
  DragonfireProtection reads as a super antifire's full protection, with no potion.
- `reset` on a tile (a tag) clears its saved progress and claim once per tag, at login, for a
  tile whose task changed: tile 26's Vampyre Slayer, done at login by `allQuests`, doesn't count
  for Kill Brutus.
- A Teleports button beside the orb: the client patches the orb's script (8222,
  `client/rs/cs2/gridTeleportsButton.ts`) to draw the spellbook's teleport icon (sprite 355) just
  right of the orb (in a layer slot clear of the orb's param 2343, which its onop triggers through 9124), with the orb's own trigger and the int 1; `Grid.GridMaster` opens ::teleports
  (`teleports:open`) for it. Only where the orb is drawn (a Grid Master world).
- `GRIDMASTER_CUSTOM_GRID` names another file, or `off` for the 2025 grid as it is (the tests of
  the cache's grid set it).
- Keys: tile numbers `0`-`48`, row by row from the top left (`24` is the centre), or `row 1`..`row 7`
  and `column 1`..`column 7` for a line's reward.
- A tile: `name`, `points`, `difficulty`, `count`, a task as `tile-triggers.json` spells it, and
  `rewards`, the choices its Claim offers.
- A choice: `name`, `description`, `message` (the box after the claim), `objects` (`[id, amount,
  ...]`), `xpAllStats`, `quests`, `masteries`, `diaries`, `combatAchievements` and `relics`. `from`
  starts it from the 2025 reward of that name. A relic is its key in `league-relics.json`, or
  `{ "key", "league" }` for one league's version: Endless Harvest with league 6 is Demonic Pacts',
  whose rocks and trees do not deplete (`gridmaster:relic-league`). A choice may turn on several
  relics; each is granted, and none may be claimed twice.
- On screen (Display): a tile's `name` is its title, `details` its lines (`{ "heading": ["line",
  ...] }`, drawn as the task's action_display_desc pairs, in place of the items and NPCs the cache
  derives) and `icon` an item id for its picture, or `graphic` a sprite id (as the cache's boss
  tiles use); a choice's `label` is the name the screen shows
  (else its `name`, which the server's messages and checks keep using), with its `description`
  (`{original}` stands for the `from` reward's own) and `icon`. These go to the client as
  dbRowOverrides at login and whenever the grid opens: the grid row with each tile's numbers and
  new reward_selection rows, a changed tile's task row in place, and a new reward row (from 400000)
  for each choice of a changed slot. The pop-up's "Points" word is the client script's own text
  (bingo_redraw_tile_details_content); only `points` changes its number.

As shipped, the file changes the centre only: Complete the Grid Master Tutorial gives Demonic Pacts'
Endless Harvest beside the choice of Power Miner, Lumberjack or Animal Wrangler and its Echo tool,
shown on screen as "Endless Harvest + Power Miner" and so on. Its banking is Demonic Pacts' relic toggle
(on by default): `::autobank` flips it, with the toggle row's own message.

## What the rev 242 cache holds

- Interfaces `bingo_welcome` (925) and `bingo_overlay` (926); its onLoad is script 8093.
- DB table 119 `bingo_events`, row 6926 (`jagex_bingo_event1`): the grid (6927), the end date
  and the main-game reward shop (item, count, price triples).
- DB table 120 `bingo_grids`, row 6927 (`event1_grid1`): column 2 is the 49 tiles, row by row
  as the Wiki lays them out, each (task row of DB table 118, count, points, difficulty 1-3).
  Column 3 is 65 reward-selection rows: 7 rows, 7 columns, two empty rows (6928), then the 49
  tiles in order.
- DB table 121: a reward selection (one or more rows of table 122, a choice when more).
- DB table 122: a reward: name, description, XP boost, quest unlocks, items, event lamp, diary
  and combat achievement unlocks, league relic, combat mastery tiers, confirmation text, unlock
  graphic.
- DB table 118 (the table league tasks also use) gives most tiles their condition as data: boss,
  NPC kills, items to equip, total level, rare drops and so on.
- Varps `bingo_challenge_parent_0..13` (4883-4896), `bingo_challenge_complete_var_0/1`
  (4897, 4898), `bingo_rewards_perm_0..5` (4876-4881), `bingo_points` (4915); varbits
  `bingo_tutorial` (18034), `bingo_challenge_progress_0..51` (from 18037). Script 8281 reads a
  task's completion as bit `id % 32` of complete var `id / 32`; script 8280 maps ids 0-51 to the
  progress varbits.
  A tile's id is its place in the grid, 0-48, row by row (script 8142).

## What is built

Units are in `plugins/modes/gridmaster/`; numbers and names in its `data/`.

- **Character** (Account): starts in Lumbridge with Herblore 3 and the Wiki's completed
  quests, an Ironman for good, 5x experience plus each claimed XP reward. It never visits
  Tutorial Island, so Learning the Ropes is completed too (our addition to the Wiki's list of 30).
  New characters see welcome → appearance designer → welcome, then open the minimap orb for
  the complete 19-item starter kit and the grid tutorial. The grid's final local tutorial page
  completes the centre tile. Progress and kit delivery survive relogs; returning characters from
  before this flow keep their original kit entitlement consumed. A kit that cannot fit is refused
  as a whole until the player makes room.
- **Grid** (Data, Grid): the 49 tiles and 65 reward slots from the cache, the client's variables,
  the grid interface (`::grid` or the minimap orb), its Claim and Complete Tutorial buttons, row and
  column rewards, the tile banner, and the claim flow (bank for items, a warning for quests, which complete with their prerequisites from the cache's quest table).
- **Tiles**: 48 complete from game events through the league task engine
  (`data/tile-triggers.json`); the 49th is the tutorial.
- **Rates and rules** (Rates): 5x Slayer points and farming growth, 8x listed drops, 4x listed
  minigame points and finds, unlimited shop stock, no experience bought with Pest Control or Soul
  Wars points.
- **Rewards**: items, quests, all diaries, all combat achievements, Event lamps, a tier of all
  combat masteries each.
- **The swarm** (Swarm): the first lesser demon killed on the Wizards' Tower's top floor after a server start says "Swarm the tower, my brethren" and calls more across all floors, each replaced where it dies (Wiki trivia; no recording, so the number and places are ours).
- **The Sage** (Sage): in the Lumbridge courtyard; hands back the Dramen staff, claimed relics'
  items, the corrupted shark and unread skill scrolls, and item rewards can be claimed beside them.
- **Perks**: 17 are league relics of the same name (modes/leaguerelics); Perks has Bottomless Brew,
  Exposure, Minimum Potential, Rune Saviour and Spiky Aura, and the custom grid's Thorns set.
- **The client's own perk check** (Grid sync): the claimed perks are sent the way scripts
  8284/8285/8291 read them: `event_league_relics` names the event's relic enum (bingo_events
  `reward_league_relics`, relic struct -> bit), `event_rewards_temp_9`/`_10` hold a bit for each claimed
  relic, and bit 0 of `feature_flags_cached` turns the lookup on. With them the spellbook shows Golden
  God's Low and High Level Alchemy as castable (script 2614 asks for relic 1131), and a coin shop
  draws Golden God's "Noted items" Toggle (script 2288).
- **Reward items**: the three skill scrolls (Scrolls); the Battlehat, Thousand-Dragon Ward and
  Sunlit bracers (Items); the corrupted shark (items/data/food.json); the Gloves of the Damned
  (core Barrows); the Thunder khopesh, the dogsword and the Sunlight spear's stacks and Sol Slam (Weapons); the Devil's element
  (items/DevilsElement). The drygore blowpipe and Avernic treads are the server's own items; the
  Amulet of the Monarchs and Emperor Ring are only their cache stats.

## Added after a second pass

- **Guardian** (the Inferno speed tile's perk, Bryophyta's chest's on the custom grid, modes/leaguerelics/Guardian.LeagueRelics.js, also
  Raging Echoes'): the Guardian horn, custom item 50001, a copy of the cache's
  `league_guardian_summon` under its live name. Lines, Toggle-modes menu, summon and leaving looks,
  each stance's attack, projectile and sounds, and the area attack's 3x3 reach are recorded
  (rsprox 801, 806, 821, 3286, 3299, 3365); numbers are the Wiki's. The thrall is the cache's
  `events_guardian_*` NPC for its stance: live dresses `league_guardian` in body models picked
  afresh at each summon, which the server cannot send, so Change-outfit calls a fresh guardian that
  looks the same. Echo Cuthbert is not in the cache. Ours: the ranged and magic reach, an automatic
  summon needing the horn carried, "(Disabled)", and the refusal where thralls are refused.
  On a free-to-play world the horn's options only refuse, with live's members-item line (chat
  type 4, rsprox 3205); the automatic summon still works (Wiki, Guardian horn).
- **Boosts**: 4x Guardians of the Rift abyssal pearls and Penance Queen kill count; the Queen's
  wave 10 honour bonus is boosted like the other waves'.
- **Thousand-Dragon Ward**: also stops swamp decay (areas/SwampDecay, rsprox 1635 and 1638) and
  the Trollheim chill (areas/Chill, the Wiki's numbers), which the server did not have.
- **Corrupted shark**: may be eaten under Tombs of Amascut's On a Diet.
- **Nevet's Events Reward Shop** (plugins/world/EventsRewardShop.plugin.js): at the Grand
  Exchange, selling the cosmetics from the cache's event row for the Grid Points of the account's
  Grid Master save, less what the main character spent. Trade and "Yes please." go through the Bank PIN (`events-shop`).
  Her first meeting is rsprox 1001397's: no menu, the met varbit with the explanation box, and "Yes please." before the shop opens.
- **Free-to-play worlds**: with the FreeToPlay plugin and `GridMaster:enabled`, the mode, leagues,
  diaries and item storage still load (`freeWorldPlugins`); members land, items and skills stay
  shut, which leaves the tiles the Wiki lists as free.

- **Gloves of the Damned** (Wiki): `Barrows.damnedMultiplier` is 2 with the gloves and 1 otherwise (the amulet alone never
  doubles). It doubles each chance in `BarrowsEquipment` (Verac's guaranteed hit, the base Guthan/Ahrim/Karil/Torag effects,
  and the amulet's Dharok recoil, Karil double hit and Ahrim 30%), Verac's +7 Prayer (14), Torag's Defence per missing
  Hitpoint and Dharok's damage bonus (194% at 1 Hitpoint). *Not doubled:* Guthan's 10 Hitpoints above the level (the Wiki's
  table still says 10).
- **Sunlit bracers and bloodbark**: the bracers double a Blood spell's base heal; bloodbark's scale is a modifier, so its
  extra is added undoubled (`stats:heal-doubled` carries what the bracers added, `stats:heal-modifier` marks the top-up).
- **The khopesh bolt** is centred on a large target's centre tile (rsprox 3267 tick 297) and shows its strike on every victim
  of the 3x3 (rsprox 91). **Sol Slam** leaves an NPC another player is fighting alone in single-way land (no recording of a
  slam outside ToB); its prayer bonus is `floor(max x (100 + 3 x prayer) / 100)`.
- **The dogsword** is a god item for all five factions: Bandos, Armadyl, Saradomin, Zamorak and Zaros (`godwars.json`;
  Wiki: all God Wars Dungeon factions).
- **The dogsword's Woof!**: 1 in 100 specials (ours) shout it, with the town dogs' bark (652).

## Not built

The first-login tutorial now follows recording 3275: welcome 925:13, designer confirmation,
second welcome, then orb 160:1 and the kit/grid at tick 41; 926:21 completes the centre at tick 47.
The three pages within script 8159 are local client pages, not additional server stages. This
repairs only issue #7361's tutorial report; its other four reports remain separate.
- Free-to-play: the Echo axe's Fletching (a members skill on a free world).
- The Thousand-Dragon Ward stops an icy breath's freeze, not its damage (the Wiki says neither way).

## Checked against recordings

rsprox has about 200 decoded recordings of Grid Master worlds (revision 234, October 2025;
https://rsprox.net/database). They carry account details: record facts only (agents/sources.md).

Matching what was built from the cache:

- The reward-slot and tile layout: 51 recorded claims each set the slot whose reward the message box
  then named, and all but one of 47 tile lines named the tile whose completion bit had just been set
  (the other shared a tick with it).
- `event_points_completed` equalled the completed tiles' points at all 25 changes in 3275 and 3285.
- The corrupted shark's message.
- Checked in the web client against them: the orb, the tile banner, the grid's point total, the bank
  refusal, a quest reward's warning and question, and a scroll's box, menus and result.

Taken from them (3270-3285): the tile lines, banner and jingle; no row or column line; the orb
(160:1) and its flash (`bingo_icon_flash`); the claim's bank rule, quest warning, sounds, five-tick
animation, graphic, delay and message boxes; the Event lamp's message; the scrolls' box, three list menus and result
(3275); the Sage's choices and lines (3276; the rest of their transcript is on the Wiki); the Thunder
khopesh's lightning graphics, sounds, special animation and 3-tick delay (3267). For the perks the
leagues share: Last Stand's two announcements, the Arcane grimoire's spellbook line and the Crystal of
echoes' recall line (modes/leaguerelics, so Raging Echoes characters get them too); Bottomless Brew's line; the dogsword special's animation, graphic and sound (829, all 32 specials the same); its 50% energy cost and the five godswords' effects are the Wiki's (Specialist's flat 20% is what 829 shows). The 20% their special
attacks cost under Specialist matches modes/leaguerelics.

Still not understood: `event_rewards_temp_9`'s bits.

The Sunlight spear (rsprox 3299, 3285, 3314): varp 4600 is its stacks (+1 an attack, -7 a slam, -1 every 50 idle ticks, 0 on a teleport); Sol Slam is animation 11933, graphic 3079, and sound 10043 a tick later, when the hits land. Base damage is the player's max hit, +3% per prayer bonus, typeless (the user's word; the recorded hits are rolled, 5 to 205, none missed): no accuracy roll, no defence or protection prayer; it hits every attackable NPC in reach, in single-way land too. The stacks do not survive a logout.

Still to read: perk and reward-item effects, shops, and the interface events the grid is opened with.

## Ours, with no source

A second read of a used scroll's choice, and a click on a picked or blank menu row; the refusals for a reward not earned or already
claimed; rewards handed over at the click, where live waits for the message box; the bank reach (4
tiles); Spiky Aura rounding its quarter up; the starter kit (a
Leagues VI character's); that the Rogues' Den safe boost is the lobby safe's; what the Sage does with a full inventory, and
plain boxes for their pictured ones.

## Looser than the tile

- The 30-minute Inferno tile accepts up to 30:59: a recorded 30:05 completed it (rsprox 3299), so
  live reads whole minutes, or something as lenient; one recording.
- A rare drop tile completes when the item is obtained; only Vorkath's also asks where from.
- The Barrows tile accepts any Barrows piece worn.
- Stricter than the Wiki's guide: the blowpipe tile wants the blowpipe on Zulrah's final blow, where the
  guide only wants it equipped before the loot appears.
- The four Awakened bosses count through their combat achievements.
- The chaos altar and Wizards' Tower areas are this server's bounds around the Wiki's points.
