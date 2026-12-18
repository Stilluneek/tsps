// node --test tests/rogues-den-auto-run.test.cjs
// The auto-run's route table: from the doorway, following each tile's step reaches the last pendulum.
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const Route = require('../plugins/minigames/roguesden/Route.RoguesDen');
const Common = require('../plugins/minigames/roguesden/Common.RoguesDen');

const START = '3056,4992';
const GOALS = new Set(['3028,5047', '3030,5047']);
const CLICKABLE = new Set(['walk', 'passagewayA', 'grill', 'ledgeHandholds', 'ledgeBalance', 'contortionBars', 'shortcutDoor', 'mosaicDoor']);

for (const name of ['SHORTCUT', 'LONG']) {
  const policy = Route[name];
  test(`${name}: every step names an obstacle the maze has`, () => {
    for (const [tile, step] of Object.entries(policy)) {
      assert.ok(CLICKABLE.has(step[0]), `${tile}: ${step[0]}`);
      if (step[0] !== 'walk') assert.ok(Number.isInteger(Common.ids[step[0]]), step[0]);
      assert.ok(step.length === 3 || step.length === 5, `${tile}: [obstacle, x, y] or with a stage tile`);
    }
  });

  test(`${name}: the doorway's chain of steps reaches the safes without a loop`, () => {
    const landings = Route.LANDINGS[name];
    const seen = new Set();
    let tile = START;
    while (!GOALS.has(tile)) {
      assert.ok(policy[tile], `${tile} has a step`);
      assert.ok(!seen.has(tile), `${tile} is not visited twice`);
      seen.add(tile);
      tile = landings[tile];
    }
  });
}

test('the shortcut needs the doors and the long route never uses them', () => {
  assert.ok(Object.values(Route.SHORTCUT).some(([obstacle]) => obstacle === 'shortcutDoor'));
  assert.ok(!Object.values(Route.LONG).some(([obstacle]) => obstacle === 'shortcutDoor'));
});
