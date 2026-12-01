'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { model } = require('./alchemy-liquids-model');
const { handler } = require('./client-source-utils');

const bonuses = {
  viaduct: 5, saltLick: 18, capacityStamp: 31, rateStamp: 26, drip: 45,
  capacityVials: [4, 8, 12], rateVial: 16, meals: [19, 23], mastery: 1,
  arcade: 20.2, sigil: 65, vault: 25, vote: 40
};
const requirements = [0, 20, 35, 80];

function fixture(level, job, bleach = 0, dragonic = 0) {
  const alchemy = [];
  alchemy[6] = requirements.map(required => level >= required ? 1 : -1);
  alchemy[8] = Array.from({ length: 8 }, () => Array.from({ length: 4 }, (_, id) => [3, id * 10 + 10]));
  const shop = [Array(24).fill(0), [13, 15, 18, 19, 25, 22, 29, 31]];
  const options = [];
  const gemShop = [];
  options[123] = dragonic;
  gemShop[106] = bleach;
  return {
    charNames: ['First', 'Second'], data: { CauldronInfo: alchemy, CauldronP2W: shop, OptLacc: options,
      GemItemsPurchased: gemShop, CauldronJobs1: [job, -1], Lv0_0: [0, 0, 0, 0, 0, level], Lv0_1: [0, 0, 0, 0, 0, 1] }
  };
}

const blank = model();
assert.equal(blank.length, 4);
assert(blank.every(row => row.balance === null && row.unlocked === null && row.rate === null));
const partial = fixture(80, 7);
delete partial.data.Lv0_1;
assert.equal(model(partial, bonuses)[3].unlocked, true);
assert.equal(model(partial, bonuses)[3].cap, null);
assert.equal(model(partial, bonuses)[3].rate, null);
const legacy = fixture(90, 4);
const baseline = model(legacy, bonuses);
const modern = structuredClone(legacy);
modern.data.CauldUpgLVs = JSON.stringify(Array.from({ length: 32 }, (_, id) => id >= 18 ? id % 4 === 2 ? 30 : 40 : 0));
modern.data.CauldUpgXPs = Array(32).fill(3);
modern.data.CauldronInfo[8] = [];
assert.deepEqual(model(modern, bonuses), baseline);
assert.equal(baseline[0].workers[0].name, 'First');
assert.equal(baseline[0].workers[0].rateBonus, (2 * 92) ** .65);
assert.equal(baseline[0].hours, (baseline[0].cap.value - 1) / baseline[0].rate.value);
legacy.data.CauldronInfo[6][0] = baseline[0].cap.value * (1 - Number.EPSILON);
assert.equal(model(legacy, bonuses)[0].hours, 0);
assert.equal(baseline[3].rate.first[0][1], 0);
assert.equal(model(fixture(120, 7), bonuses)[3].rate.first[0][1], 80);

const gamePath = process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js';
if (fs.existsSync(gamePath)) {
  const source = fs.readFileSync(gamePath, 'utf8');
  const stats = handler(source, '_customBlock_CauldronStats');
  const p2wSource = handler(source, '_customBlock_cauldronp2wbonuses');
  const coins = [[[0, 0, 'add'], [0, 0, 'add'], [0, 0, 'add']], [[400, 100, 'decay'], [1, 0, 'add']]];
  const near = (actual, expected) => assert(Math.abs(actual - expected) <= 1e-11 * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
  let comparisons = 0;
  for (const level of [0, 19, 20, 34, 35, 79, 80, 119, 120, 219]) {
    for (const [bleach, dragonic] of [[0, 0], [4, 0], [0, 4], [4, 4], [1, 2]]) {
      for (let id = 0; id < 4; id++) {
        const input = fixture(level, id + 4, bleach, dragonic);
        const { data } = input;
        const genInfo = [];
        genInfo[56] = requirements.filter(required => level >= required).length;
        genInfo[86] = level;
        genInfo[87] = level + 1;
        const groups = Array.from({ length: 8 }, () => [-1, -1, -1, -1]);
        groups[id + 4][0] = 0;
        const attrs = {
          ...data, OptionsListAccount: data.OptLacc,
          DNSM: { h: { AlchBubbles: { h: { LqdCap: bonuses.drip } }, AlchVials: { h: {
            LiquidRegen: bonuses.rateVial, Liquid1Cap: bonuses.capacityVials[0],
            Liquid2Cap: bonuses.capacityVials[1], Liquid3Cap: bonuses.capacityVials[2]
          } } } },
          PixelHelperActor: [null, null, null, null, null, { behaviors: { getBehavior: () => ({ _GenINFO: genInfo }) } }],
          CauldronJobs: [groups, data.CauldronJobs1], GetPlayersUsernames: input.charNames,
          PlayerDATABASE: { h: { First: { h: { Lv0: data.Lv0_0 } }, Second: { h: { Lv0: data.Lv0_1 } } } },
          DummyText3: '', CustomLists: { h: { CauldronP2Wbonuses: coins } }
        };
        const q = { _customBlock_MealBonus: stat => bonuses.meals[stat === 'Liquid12' ? 0 : 1] };
        const env = {
          a: { engine: { getGameAttribute: name => attrs[name] } }, h: { string: String }, c: { asNumber: value => Number(value) || 0 },
          n: { __cast: actor => actor }, Ea: {}, q,
          m: { _customBlock_RiftStuff: () => bonuses.mastery, _customBlock_Summoning: name => name === 'VaultUpgBonus' ? bonuses.vault : bonuses.vote },
          p: { _customBlock_SaltLick: () => bonuses.saltLick, _customBlock_MainframeBonus: () => bonuses.viaduct, _customBlock_ArcadeBonus: () => bonuses.arcade, _customBlock_Labb: () => bonuses.sigil },
          k: { _customBlock_StampBonusOfTypeX: name => name === 'LiquidCap' ? bonuses.capacityStamp : bonuses.rateStamp },
          x: { _customBlock_ArbitraryCode5Inputs: (type, base, scale, level) => type === 'add' ? base * level : base * level / (scale + level) }
        };
        const nativeStats = vm.runInNewContext(`(${stats})`, env);
        const nativeP2w = vm.runInNewContext(`(${p2wSource})`, env);
        q._customBlock_CauldronStats = nativeStats;
        q._customBlock_cauldronp2wbonuses = nativeP2w;
        const row = model(input, bonuses)[id];
        assert.equal(nativeP2w('LiquidCauldronLvReq', id, 0, '0'), requirements[id]);
        near(row.coins.regen.cost, nativeP2w('CauldronCosts', 1, id, '0'));
        near(row.coins.capacity.cost, nativeP2w('CauldronCosts', 1, id, '1'));
        near(row.decant.capacity.required, nativeStats('CauldronLvsBrewREQ', id + 4, 2, 0));
        near(row.decant.regen.required, nativeStats('CauldronLvsBrewREQ', id + 4, 3, 0));
        if (row.unlocked) {
          near(row.cap.value, nativeStats('LiquidCap', id, 0, 0));
          near(row.rate.value, nativeStats('LiquidHRrate', id, 0, 0));
        } else assert.equal(nativeStats('LiquidCap', id, 0, 0), 0);
        comparisons++;
      }
    }
  }
  console.log(`Alchemy liquids match the native handlers for ${comparisons} unlock, capacity, rate and upgrade scenarios.`);
}

if (fs.existsSync('../example json.txt')) {
  const raw = JSON.parse(fs.readFileSync('../example json.txt', 'utf8'));
  const context = { console: { log() {}, error() {}, warn() {} }, structuredClone };
  context.self = context;
  vm.createContext(context);
  context.importScripts = (...files) => files.forEach(file => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file }));
  let output;
  context.postMessage = data => { output = structuredClone(data); };
  context.importScripts('alchemy-liquids-worker.js');
  const before = JSON.stringify(raw);
  context.onmessage({ data: raw });
  assert.equal(output.error, undefined);
  assert(output.liquids.every(row => row.rate?.value > 0 && row.cap?.value > 0));
  assert.equal(output.liquids.flatMap(row => row.workers).length, 11);
  assert(output.liquids.slice(0, 3).every(row => row.hours === 0));
  assert.equal(JSON.stringify(raw), before);
  console.log('Alchemy liquids worker handles the complete local save with all assignments and finite production estimates.');
}
