"use strict";
// Run after `yarn build`: node --test tests/gridmaster-all-quests.test.cjs
// The shipped custom grid's `allQuests`: a new Grid Master character's first login completes every
// quest this server has, quietly (no per-quest, music or reward lines), with the start line's count.
const assert = require("node:assert/strict");
const path = require("node:path");
const { after, before, test } = require("node:test");
require("../dist/Server").Server.installProductionPathResolver();

const ROOT = path.resolve(__dirname, "..");
let PluginManager, core, Player, QuestRuntime;

before(async () => {
  await require("../dist/game/cache/CachePipeline").CachePipeline.initialize(ROOT);
  ({ PluginManager } = require("../dist/plugins/PluginManager"));
  PluginManager.loadPluginSwitches = () => ({ switches: new Map() });
  const quiet = [console.log, console.info, console.debug, console.warn];
  console.log = console.info = console.debug = console.warn = () => {};
  try {
    PluginManager.pluginConfigCache = { "GridMaster:enabled": true };
    PluginManager.loadFromDirectory(path.join(ROOT, "plugins"));
    core = PluginManager.getCoreApi();
    core.RegionManager.init();
    try { PluginManager.emitServerStartup({ timestamp: Date.now() }); } catch {}
  } finally {
    [console.log, console.info, console.debug, console.warn] = quiet;
  }
  ({ Player } = require("../dist/game/entity/impl/player/Player"));
  QuestRuntime = require("../plugins/quests/QuestRuntime");
});

after(() => setImmediate(() => process.exit()));

test("every quest the server has completes at the first login, without a line each", () => {
  const player = new Player(null);
  player.setUsername("gmallquests");
  player.setProfile("gridmaster");
  player.setLocation(new core.Location(3221, 3219, 0));
  const lines = [];
  const sender = new Proxy({}, { get: (_, key) => (...args) => {
    if (key === "getVarbit" || key === "getVarp") return 0;
    if (key === "sendMessage") lines.push(args[0]);
    if (key === "sendTypedMessage") lines.push(args[1]);
    return sender;
  } });
  player.getPacketSender = () => sender;
  player.sendMessage = (text) => lines.push(text);
  const quiet = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    PluginManager.emitPlayerLogin({ player, username: "gmallquests", isNewAccount: true, profile: "gridmaster" });
    for (let i = 0; i < 5; i++) core.TaskManager.process();
  } finally {
    console.warn = quiet;
  }
  const quests = QuestRuntime.getRegisteredQuests();
  assert.ok(quests.length > 100, `${quests.length} quests`);
  const open = quests.filter((quest) => !quest.isComplete(player)).map((quest) => quest.name);
  assert.deepEqual(open, [], "every registered quest is complete");
  assert.deepEqual(warnings.filter((text) => /failed to complete/.test(text)), [], "none failed");
  const loud = lines.filter((text) => /completed a quest|unlocked a new music track|new Arceuus spells|Commander Fullore/.test(String(text)));
  assert.deepEqual(loud, [], "no per-quest, music or reward lines");
  const count = require("../plugins/modes/gridmaster/Data.GridMaster").startQuests().length;
  assert.ok(lines.includes(`We've Auto-completed ${count} quests for you! Check your quest log for details`), lines.join(" | "));

  // The shipped `autoComplete`: every diary's and every combat achievement's easy and medium tiers,
  // without a line each; hard stays to do.
  const Diaries = require("../plugins/achievements/diaries/Progress.AchievementDiaries");
  const { DIARIES } = require("../plugins/achievements/diaries/Data.AchievementDiaries");
  for (const diary of DIARIES) {
    for (const tier of ["easy", "medium"]) if (diary.tiers[tier]) assert.ok(Diaries.isTierComplete(player, diary, tier), `${diary.name} ${tier}`);
    if (diary.tiers.hard) assert.equal(Diaries.isTierComplete(player, diary, "hard"), false, `${diary.name} hard`);
  }
  const Combat = require("../plugins/achievements/combatachievements/Progress.CombatAchievements");
  const tasks = [...require("../plugins/achievements/combatachievements/Data.CombatAchievements").tasks().values()];
  assert.ok(tasks.some((task) => task.tier <= 2));
  for (const task of tasks) assert.equal(Combat.isComplete(player, task.id), task.tier <= 2, `${task.name} (tier ${task.tier})`);
  const taskLines = lines.filter((text) => /Achievement Diary has been updated|combat task/i.test(String(text)));
  assert.deepEqual(taskLines, [], "no line per diary or combat task");
});
