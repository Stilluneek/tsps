// node --test tests/inferno-ca-start.test.cjs
// The chasm's "CA Reward, Wave X Start" option: the wave by the best Combat Achievement tier unlocked.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const caStart = require('../plugins/minigames/inferno/CaStart.Inferno');
const entry = require('../plugins/minigames/inferno/Entry.Inferno');

function setup() {
  const handlers = {};
  const api = {
    emitCustomEvent(name, request) {
      if (name === 'combat-achievements:tier') request.unlocked = request.player.tiers.includes(request.tier);
    },
    onCustomEvent(name, fn) { handlers[name] = fn; },
    onObjectSecondClick(id, fn) { handlers[`op2:${id}`] = fn; },
  };
  caStart.init(api);
  return handlers;
}
const player = (tiers) => ({ tiers, messages: [], sendMessage(text) { this.messages.push(text); } });

test('the start wave follows the best tier unlocked', () => {
  setup();
  assert.equal(caStart.caStartWave(player(['easy', 'medium'])), null);
  assert.equal(caStart.caStartWave(player(['easy', 'medium', 'hard'])), 33);
  assert.equal(caStart.caStartWave(player(['hard', 'elite'])), 50);
  assert.equal(caStart.caStartWave(player(['hard', 'elite', 'master'])), 63);
  assert.equal(caStart.caStartWave(player(['hard', 'elite', 'master', 'grandmaster'])), 67);
});

test('the right-click option is sent and labelled only from Hard on', () => {
  const handlers = setup();
  const rows = [];
  handlers['map-warps:extra-actions']({ player: player(['medium']), rows });
  assert.deepEqual(rows, []);
  handlers['map-warps:extra-actions']({ player: player(['hard', 'elite']), rows });
  assert.deepEqual(rows, [{ id: entry.INFERNO_ENTRANCE, op: 2, from: caStart.PLACEMENT, actionLabel: 'CA Reward, Wave 50 Start' }]);
  const options = ['Jump-in', null, null, null, null];
  handlers['object:menu-options']({ player: player(['hard']), object: { getId: () => entry.INFERNO_ENTRANCE }, options });
  assert.equal(options[1], 'CA Reward, Wave 33 Start');
});

test('the option refuses below Hard', () => {
  const handlers = setup();
  const p = player(['easy']);
  assert.equal(handlers[`op2:${entry.INFERNO_ENTRANCE}`]({ player: p }), true);
  assert.match(p.messages[0], /Hard Combat Achievement tier/);
});
