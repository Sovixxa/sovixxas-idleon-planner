'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { handler } = require('./client-source-utils');
const { model, render } = require('./forge-production');

const levels = [3, 6, 8, 2, 4, 1];
const gems = [];
gems[104] = 1;
const order = ['Copper', 'oil', 'CopperBar', 'Blank', 'Blank', 'PrehistriumBar', 'Iron', 'Blank', 'Blank'];
const quantities = [301, 19, 82, 0, 0, 9, 34, 0, 0];
const data = {
  ForgeItemOrder: JSON.stringify(order),
  ForgeItemQty: Object.assign({ length: 9 }, quantities),
  ForgeLV: JSON.stringify(levels),
  GemItemsPurchased: gems
};
const result = model({ data });
assert.equal(result.unlocked, 3);
assert.deepEqual(result.slots.map(row => row.brimstone), [true, false, false]);
assert.deepEqual(result.slots.flatMap(row => row.items.map(item => item.item)), order);
assert.deepEqual(result.slots.flatMap(row => row.items.map(item => item.quantity)), quantities);
const current = model({ ForgeItemOrder: order, ForgeItemQuantity: quantities, FurnaceLevels: levels, GemItemsPurchased: gems });
assert.deepEqual(current, result);
assert.equal(model({ ForgeItemOrder: ['Copper'] }).slots[0].items[0].quantity, null);
assert.equal(model({ ForgeItemOrder: ['Copper'] }).slots[0].brimstone, null);
assert.deepEqual(model({}).slots, []);
assert(model({}).upgrades.every(upgrade => upgrade.cost === null && upgrade.level === null));
const maximums = [16, 50, 90, 85, 75, 60];
assert(model({ ForgeLV: maximums }).upgrades.every(upgrade => upgrade.cost === null));

const host = {};
let navigated = false;
render(host, data, () => { navigated = true; });
assert(navigated);
assert.match(host.innerHTML, /3 \/ 16 slots unlocked/);
assert.match(host.innerHTML, /assets\/PrehistriumBar\.png/);
assert.match(host.innerHTML, /<small>Brimstone<\/small>/);
assert.doesNotMatch(host.innerHTML, /undefined/);

const gamePath = process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js';
if (fs.existsSync(gamePath)) {
  const game = fs.readFileSync(gamePath, 'utf8');
  const attrs = { DummyNumbersStatManager: { h: {} }, FurnaceLevels: [] };
  const context = {
    a: { engine: { getGameAttribute: name => attrs[name] } },
    c: { asNumber: Number }
  };
  const nativeCost = vm.runInNewContext(`(${handler(game, '_customBlock_ForgeUpdateCosts')})`, context);
  const nativeStats = vm.runInNewContext(`(${handler(game, '_customBlock_ForgeStats')})`, context);
  const interval = handler(game, '_customBlock_ForgeInterval');
  const speed = handler(game, '_customBlock_ForgeSpeeed');
  assert.match(interval, /ForgeItemOrder"\)\[3\*e\|0\]/);
  assert.match(speed, /ForgeItemOrder"\)\[3\*e\+1\|0\]/);
  assert.match(game, /ForgeItemQuantity"\)\[3\*[^\]]{1,100}\+2\|0\]/);
  assert.match(game, /addSaveEntryList\("ForgeItemQty",a\.engine\.getGameAttribute\("ForgeItemQuantity"\)\)/);
  assert.match(game, /addSaveEntryList\("ForgeLV",a\.engine\.getGameAttribute\("FurnaceLevels"\)\)/);
  let comparisons = 0;
  for (const [id, maximum] of maximums.entries()) {
    for (let level = 0; level < maximum; level++) {
      const fixture = [0, 0, 0, 0, 0, 0];
      fixture[id] = level;
      attrs.FurnaceLevels = fixture;
      const result = model({ ForgeLV: fixture });
      assert.equal(result.upgrades[id].cost, nativeCost(id), `Forge upgrade ${id} at level ${level}`);
      if (id === 0) assert.equal(result.unlocked, nativeStats(0));
      comparisons++;
    }
  }
  console.log(`Forge slot fields and ${comparisons} next upgrade prices match the installed client.`);
} else {
  console.log('Forge queue mapping, upgrade prices, and partial-save handling passed.');
}
