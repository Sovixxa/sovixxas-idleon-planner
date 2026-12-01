'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { expressionEnd, handler } = require('./client-source-utils');
const { catalogs } = require('./inspect-bonus-freshness');

const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const read = name => fs.readFileSync(path.join(site, name.split('?')[0]), 'utf8');
let reply;
const context = vm.createContext({ console, structuredClone, postMessage: value => { reply = value; } });
context.self = context;
context.window = context;
context.importScripts = name => vm.runInContext(read(name), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'world7-data.js'), 'utf8'), context);
vm.runInContext(read('minehead-worker.js'), context);

const research = Array.from({ length: 19 }, () => []);
research[0] = Array(240).fill(0);
for (const index of [129, 146, 147, 148, 166, 167, 169]) research[0][index] = 3;
research[7] = [0, 0, 0, 0, 7, 1e6, 120, 0, 2];
research[8] = Array(30).fill(1);
research[12] = Array.from({ length: 22 }, (_, index) => index % 2 ? 0 : 500);
const spelunk = Array.from({ length: 52 }, () => []);
spelunk[18] = Array(41).fill(0);
spelunk[51] = [5, 8, 26, 28];
const serverVars = { A_MineCost: 1.31, A_MineHP: 1.01 };
const options = [];
const bundles = {};
const save = { data: { Research: research, Spelunk: spelunk, OptLacc: options, BundlesReceived: bundles }, charNames: [], serverVars };

const math = context.PrayerMath;
const { account } = math.parseData(save.data, [], null, null, serverVars);
const source = fs.readFileSync(process.env.IDLEON_CLIENT_PATH || path.join(__dirname, '..', 'audit', 'N-installed-nov15.js'), 'utf8');
const helperSource = fs.readFileSync(path.join(__dirname, 'vendor', 'idleon-toolbox', 'utility', 'helpers.js'), 'utf8');
const lettersStart = helperSource.indexOf('[', helperSource.indexOf('number2letter ='));
const number2letter = JSON.parse(helperSource.slice(lettersStart, expressionEnd(helperSource, lettersStart)));
const attributes = {
  Research: research,
  Spelunk: spelunk,
  OptionsListAccount: options,
  Number2Letter: number2letter,
  BundlesReceived: { h: bundles },
  Tasks: [[], [], [[], [], [], [], [], [], [0, 0, 0, 0, 0]]],
  DNSM: { h: { MealBonusesS: { h: { MineCurr: 0 } } } },
  CustomLists: { h: { ...context.WORLD7_CATALOG, UpgradeVault: catalogs(source).values.get('UpgradeVault') } }
};
const gridBonus = (_, index, mode) => math.getResearchGridBonus(account, index, mode);
const zero = () => 0;
const m = {
  _customBlock_SushiStuff: zero, _customBlock_GamingStatType: zero, _customBlock_Dreamstuff: zero,
  _customBlock_Ninja: zero, _customBlock_Summoning: zero, _customBlock_Companions: zero,
  _customBlock_CompLV2: zero, _customBlock_RoyalG: zero, _customBlock_Thingies: zero,
  _customBlock_AtomCollider: zero, _customBlock_ResearchStuff: gridBonus
};
const nativeEnv = vm.createContext({
  a: { engine: { getGameAttribute: name => attributes[name] } },
  c: { asNumber: value => Number(value) || 0 }, h: { string: String },
  D: { contains: (values, value) => values.includes(value) },
  u: { getServerVarLoad: name => serverVars[name] ?? 1 },
  k: { _customBlock_getLOG: value => Math.log(Math.max(1, value)) / 2.30259 },
  p: { _customBlock_ArcadeBonus: zero }, q: { _customBlock_JellyOperation: zero }, m
});
const native = vm.runInContext(`(${handler(source, '_customBlock_Minehead')})`, nativeEnv);
m._customBlock_Minehead = native;
m._customBlock_Summoning = vm.runInContext(`(${handler(source, '_customBlock_Summoning')})`, nativeEnv);
const near = (actual, expected, label) => assert(Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected)), `${label}: ${actual} != ${expected}`);

for (const memory of [0, 1, 2, 5, 6, 7]) {
  spelunk[18][40] = memory;
  context.onmessage({ data: save });
  assert(!reply.error, reply.error);
  for (const boss of reply.minehead.opponents) {
    near(boss.maxHP, native('MaxHP_Opp', boss.index, 0), 'Boss HP');
    assert.equal(boss.minesCount, native('Mines_Opp', boss.index, 0));
  }
}
assert.equal(reply.minehead.opponents.length, 32);
assert.equal(reply.minehead.upgrades.length, 30);
assert.equal(reply.minehead.glimbo.length, 22);
assert.equal(reply.tunedHP, true);
assert.equal(reply.tunedCost, true);

for (const upgrade of reply.minehead.upgrades) {
  near(upgrade.cost, native('UpgCost', upgrade.index, 0), 'Upgrade cost');
  assert.equal(upgrade.researchLvReq, native('UpgLvREQ', upgrade.index, 0));
  assert.equal(upgrade.upgradeQTY, native('UpgradeQTY', upgrade.index, 0));
}
const boardRules = {
  columns: 'Tiles_RowCol', rows: 'Tiles_RowCol', goldTiles: 'GoldTilesTotal', blockers: 'BlocksTotal',
  flags: 'FlagsTotal', instantReveals: 'InstaRevealsTotal', tileDamage: 'BonusDMGperTilePCT',
  bluecrownChance: 'BluecrownOdds', bluecrownMulti: 'BluecrownMulti', jackpotChance: 'JackpotOdds', jackpotTiles: 'JackpotTiles'
};
for (const [key, rule] of Object.entries(boardRules)) near(reply.minehead.board[key], native(rule, Number(key === 'rows'), 0), key);
near(reply.minehead.currencyGain, native('CurrencyGain', 0, 0), 'Currency rate');
const breakdown = reply.minehead.currencyGainBreakdown;
near(breakdown.categories[0].sources.reduce((rate, source) => rate * source.value, breakdown.base), reply.minehead.currencyGain, 'Reconciled rate');

for (const enhanced of [false, true]) {
  options[311] = enhanced ? [38, 40, 65].map(index => number2letter[index]).join('') : '';
  bundles.bon_u = Number(enhanced);
  context.onmessage({ data: save });
  assert(!reply.error, reply.error);
  for (const [index, trade] of reply.minehead.glimbo.entries()) {
    near(trade.cost, native('Glimbo_Cost', index, 0), 'Trade cost');
    const nativeCap = () => m._customBlock_Summoning('VaultUpgMaxLV', trade.vaultIdx, 0);
    assert.equal(trade.currentMaxLevel, nativeCap());
    research[12][index]++;
    assert.equal(trade.nextMaxLevel, nativeCap());
    research[12][index]--;
  }
}

context.onmessage({ data: { ...save, serverVars: undefined } });
assert.equal(reply.tunedHP, false);
assert.equal(reply.tunedCost, false);
console.log('Minehead and Glimbo match the installed client for boss tuning, board rules, upgrades, trade prices, Vault caps, and income.');
