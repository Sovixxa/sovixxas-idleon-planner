'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { handler } = require('./client-source-utils');
const Button = require('./button-page');
const Coral = require('./dancing-coral-page');

const client = fs.readFileSync(process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js', 'utf8');
const native = (name, env = {}) => vm.runInNewContext(`(${handler(client, name)})`, env);
const catalogs = Object.fromEntries(['Research', 'ArmoryUpg', 'ZenithMarket', 'Spelunky', 'ButtonTasks'].map(name => [name, native(name)()]));
const attributes = { CustomLists: { h: catalogs }, DNSM: { h: {} }, RoyalG: [[], [], catalogs.ArmoryUpg.map(() => 0)], Spelunk: [], OptionsListAccount: [] };
const env = { a: { engine: { getGameAttribute: key => attributes[key] } }, c: { asNumber: Number }, m: {}, q: {}, h: { string: String } };
env.m._customBlock_Minehead = native('_customBlock_Minehead', env);
env.m._customBlock_Thingies = native('_customBlock_Thingies', env);
const royal = native('_customBlock_RoyalG', env);
const gallery = native('_customBlock_Gallery', env);

const box = { console: { log() {}, warn() {}, error() {} }, structuredClone };
box.window = box;
vm.createContext(box);
for (const file of ['prayer-math-engine.js', 'royal-armory-data.js', 'royal-armory.js', 'masterclass-model.js', 'endgame-models.js']) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
}
const math = box.PrayerMath;
const levels = attributes.RoyalG[2];
const slots = catalogs.Research[43].map(Number);
const near = (actual, expected) => assert(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * 1e-11, `${actual} versus ${expected}`);
for (const jelly of [[0, 0], [30, 50], [100, 250]]) {
  for (const sample of [0, 1, 2, 3, 21]) {
    levels.fill(sample);
    env.q._customBlock_JellyOperation = (_, id) => id === 11 ? jelly[0] : jelly[1];
    const prices = { normal: .25, legend: .05, legendRemaining: 2,
      jelly: slots.map((_, slot) => math.getArmorySlotCostMultiplier(slot, slots, ...jelly)) };
    const snapshot = box.MasterclassModel.snapshot('royalArmory', { RoyalG: attributes.RoyalG }, null, prices);
    for (const row of snapshot.upgrades) {
      for (const [step, modifier] of [[0, .05], [1, .05], [2, .25]]) {
        env.m._customBlock_Summoning = () => modifier;
        near(box.MasterclassModel.costAt(row, sample, step), royal('ArmoryUpgCost', row.slot, 0));
      }
    }
  }
}

attributes.Spelunk[45] = [];
for (const [i, row] of catalogs.ZenithMarket.entries()) {
  for (const level of [0, 1, 2, 20, 80, 200]) {
    attributes.Spelunk[45][i] = level;
    near(box.EndgameModels.zenithPrice(Number(row[1]), Number(row[2]), level), env.m._customBlock_Thingies('ZenithMarketCost', i, 0));
  }
}

attributes.Spelunk[4] = [0, 0, 0, 0, 0, 300, 1, 2];
for (const [id, base] of catalogs.Spelunky[22].entries()) {
  for (const level of [0, 1, 2, 5, 10, 100, 202]) {
    attributes.Spelunk[4][7] = level;
    assert.equal(Coral.price(Number(base), level), Math.ceil(env.m._customBlock_Thingies('DancingCoralCOST', id, 0)));
  }
}
attributes.Spelunk[4][7] = 2;
const coral = Coral.model({ data: { Spelunk: attributes.Spelunk, ChestOrder: ['Coral1'], ChestQuantity: [72],
  InventoryOrder_0: ['Coral1', 'Coral1'], ItemQTY_0: [10, 11], InventoryOrder_1: ['Coral2'], ItemQTY_1: [800] } }, catalogs);
assert.equal(coral.rows(coral.characters[0])[1].saved, 93);
assert.equal(coral.rows(coral.characters[0])[1].status, 'Affordable');
assert.equal(coral.rows(coral.characters[1])[1].status, 'Need more coral');
assert.equal(coral.rows(coral.characters[1])[2].status, 'Unlock earlier dances');
assert.equal(Coral.model({}, catalogs).rows()[0].cost, null);

const levels0 = Array(20).fill(20), levels1 = Array(20).fill(200);
attributes.OptionsListAccount[595] = 4;
for (let presses = 0; presses < 310; presses++) {
  attributes.OptionsListAccount[594] = presses;
  const button = Button.model({ OptLacc: attributes.OptionsListAccount, Lv0_0: levels0, Lv0_1: levels1 }, catalogs);
  const current = button.sequence[0];
  assert.equal(current.id, env.m._customBlock_Minehead('Button_Task', 0, 0));
  assert.equal(current.required, env.m._customBlock_Minehead('Button_REQ', 0, 0));
  assert.equal(button.skips, 4);
  if (current.id >= 30 && current.id <= 35) {
    attributes.Lv0 = levels0;
    assert.equal(button.progress(current, 0).progress, env.m._customBlock_Minehead('Button_uHave', current.id, 0));
    attributes.Lv0 = levels1;
    assert.equal(button.progress(current, 1).progress, env.m._customBlock_Minehead('Button_uHave', current.id, 0));
  }
}
assert.equal(Button.model({}, catalogs).skips, null);

env.m._customBlock_Gallery = gallery;
env.m._customBlock_Ninja = () => 0;
env.m._customBlock_Spelunk = () => 0;
env.m._customBlock_RandomEvent = () => 0;
env.m._customBlock_Companions = () => 0;
env.m._customBlock_CompLV2 = () => 0;
env.m._customBlock_Summoning = () => 0;
env.m._customBlock_Thingies = name => name === 'Have_ban_m' ? Number(attributes.BundlesReceived.h.ban_m) : 0;
env.q._customBlock_chipBonuses = () => 0;
const galleryStats = native('_customBlock_Gallery', { ...env, x: { _customBlock_RunCodeOfTypeXforThingY: () => 0 } });
env.m._customBlock_SushiStuff = () => 0;
attributes.DNSM.h.AlchBubbles = { h: { Y13: 0 } };
attributes.Spelunk[13] = [0, 0, 0, 0, 5];
attributes.GemItemsPurchased = Array(50).fill(0);
attributes.Sailing = [[], [], [], Array(41).fill(0)];
for (const artifact of [0, 1, 2, 5, 6, 7]) for (const bundle of [false, true]) for (const gem of [0, 3, 6]) {
  attributes.Sailing[3][33] = artifact;
  attributes.GemItemsPurchased[40] = gem;
  attributes.BundlesReceived = { h: { ban_m: bundle } };
  const account = { bundles: [{ name: 'ban_m', owned: bundle }], gemShopPurchases: attributes.GemItemsPurchased,
    sailing: { artifacts: [{ name: 'Deathskull', acquired: artifact, bonus: 99 }] } };
  assert.equal(math.getPodiumsOwned(attributes.Spelunk, account), gallery('PodiumsOwned', 0, 0));
  for (const tier of [2, 3, 4]) assert.equal(math[`getLv${tier}PodiumsOwned`](account), gallery(`PodiumsOwned_Lv${tier}`, 0, 0));
  near(math.getGalleryBonusMulti(attributes.Spelunk, account), galleryStats('GalleryBonusMulti', 0, 0));
}
console.log('Installed v1.25 parity passed for Royal Armory costs and expiring discounts, Zenith prices, Dancing Coral quotes, The Button requirements and active-character skills, and Gallery podium tiers and bonus multipliers.');
