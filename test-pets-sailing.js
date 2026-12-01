'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const esbuild = require('esbuild');
const { handler } = require('./client-source-utils');
const { model } = require('./pet-activities-model');

const context = { structuredClone, console: { log() {}, warn() {}, error() {} } };
context.window = context.self = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync('prayer-math-engine.js', 'utf8'), context);
const math = context.PrayerMath;

const absent = model({}, math.getTournament);
assert.equal(absent.shop.crystals, null);
assert.equal(absent.tournament.division, null);
assert.equal(absent.raid.entered, null);
const raw = { companion: '{"s":42}', data: { OptLacc: '{"495":2,"511":10,"611":11}' }, tournament: { global: {
  T: 10, S: 12, RD: 10, RC: true, I: [0, 1], B: [10, 20], A: [5, 15], LI: [0], LB: [10], LA: [5], RR: ['170,20;172,0', '172,30;malformed']
} } };
const saved = model(raw, math.getTournament);
assert.equal(saved.tournament.entered, false);
assert.equal(saved.raid.entered, true);
assert.equal(saved.raid.closed, true);
assert.equal(saved.raid.rewards[0].rewards.length, 1);
assert.deepEqual(saved.raid.rewards[0].rewards[0], { id: 170, denominator: 20 });
assert.equal(saved.shop.crystals, 42);
assert.equal(saved.shop.offers[0].price, 5);
assert.equal(saved.shop.plusOffers[0].listPrice, 10);

const reference = '../audit/N-installed-nov15.js';
if (fs.existsSync(reference)) {
  const game = fs.readFileSync(reference, 'utf8');
  const sources = fs.readFileSync('vendor/idleon-toolbox/parsers/world-5/sailing.ts', 'utf8');
  const start = sources.indexOf('const getFinalBoatSpeed');
  const end = sources.indexOf('const getBoatLootValue', start);
  const implementation = vm.runInNewContext(esbuild.transformSync(sources.slice(start, end) + '\n({getBoatSpeedValue,getFinalBoatLoot})', { loader: 'ts' }).code);
  const attrs = { Boats: [], CustomLists: { h: { IslandInfo: [['Test', 220]] } }, DNSM: { h: { AlchBubbles: { h: { Y1: 25 } }, AlchVials: { h: { SailSpd: 4 } }, StarSigns: { h: { 63: 20 } } } } };
  const value = { minimum: 60, captainSpeed: 0, captainLoot: 0, bonus: 1 };
  const m = {
    _customBlock_Divinity: () => 0, _customBlock_Summoning: (selector, id) => selector === 'VaultUpgBonus' && id === 62 ? 5 : 0,
    _customBlock_RiftStuff: () => 0, _customBlock_GamingStatType: () => 0, _customBlock_CaptBonusCalc: id => id === 0 ? value.captainSpeed : value.captainLoot,
    _customBlock_Sailing: type => ({ DaveyJonesBonus: value.bonus, ArtifactBonus: 2, Minimumtraveltime: value.minimum, LootMulti: 1.75 })[type]
  };
  const native = vm.runInNewContext(`(${handler(game, '_customBlock_Sailing')})`, {
    a: { engine: { getGameAttribute: key => attrs[key] } }, m, c: { asNumber: Number },
    x: { _customBlock_RunCodeOfTypeXforThingY: () => 0, _customBlock_ArbitraryCode: () => 3 },
    k: { _customBlock_StampBonusOfTypeX: () => 7 }, q: { _customBlock_MealBonus: () => 9 }
  });
  const close = (actual, expected) => assert(Math.abs(actual - expected) <= Math.max(1, Math.abs(expected)) * 1e-12, `${actual} vs ${expected}`);
  for (const level of [0, 1, 6, 7, 8, 15, 16, 140, 400]) {
    for (const phase of [0, 1]) {
      for (const percent of [0, 17, 100]) {
        value.captainSpeed = value.captainLoot = percent;
        value.bonus = phase ? 1.5 : 3;
        attrs.Boats = [[0, 0, phase, level, 22, level]];
        const speedPool = (1 + 25 / 125) * (1 + (2 + 3 + 7 + 9 + 4 + 20 + 5) / 125) * value.bonus;
        const captain = { firstBonusDescription: 'Boat_Speed', firstBonus: percent };
        const metrics = implementation.getBoatSpeedValue(captain, phase === 0 ? { distance: 220 } : null, level, speedPool, value.minimum);
        close(metrics.value, native('BoatSpeed', 0, 0));
        close(metrics.raw, native('BoatSpeed', 0, 4));
        close(metrics.nextLevelValue, native('BoatSpeed', 0, 6));
        const loot = implementation.getFinalBoatLoot({ lootLevelMath: 2 + Math.floor(level / 8) ** 2, lootLevel: level, lootPileSigil: 75, artifactBonus: 0, firstCaptainBonus: percent, secondCaptainBonus: 0, arcadeBonus: 0, vaultBonus67: 0, talentBonus: 0, daveyJonesBonus: value.bonus, lampBonus: 0, sushiBonus57: 0, treasureBoost: 0 });
        close(loot, native('BoatValue', 0, 0));
      }
    }
  }
  console.log('Sailing speed, cap, next speed, and loot calculations match 216 native cases.');
}

if (fs.existsSync('../example json.txt')) {
  const save = JSON.parse(fs.readFileSync('../example json.txt', 'utf8'));
  const activity = model(save, math.getTournament);
  assert.equal(activity.tournament.matches.length, 11);
  assert.equal(activity.shop.offers.length, 5);
  assert.equal(activity.shop.plusOffers.length, 5);
  assert.equal(activity.raid.rewards.length, 3);
  const data = structuredClone(save.data);
  const parsed = math.parseData(data, save.charNames, save.companion, save.guildData, save.serverVars || {}, save.accountCreateTime, save.tournament);
  const sailing = math.getSailingVoyages(data, parsed.account, parsed.characters);
  assert.equal(sailing.boats.length, 20);
  for (const boat of sailing.boats) {
    assert(boat.speed > 0 && boat.rawSpeed >= boat.speed && boat.loot > 0);
    assert(Math.abs(boat.timeLeft - Math.max(0, boat.distance - boat.traveled) / Math.max(1, boat.speed) * 3600000) < 1);
  }
  assert.equal(math.getSailingVoyages({}, {}, []), null);
}
console.log('Pet activities and Sailing Voyages pass full-save and partial-save checks.');
