'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { handler } = require('./client-source-utils');
const World4 = require('./world4');
const World6 = require('./world6');

const archive = fs.readFileSync('../audit/N-installed-nov15.js', 'utf8');
const raw = JSON.parse(fs.readFileSync('../example json.txt', 'utf8'));
const data = structuredClone(raw.data);
const read = value => typeof value === 'string' ? JSON.parse(value) : value;
const box = { console: { log() {}, warn() {}, error() {} }, structuredClone };
box.window = box;
vm.createContext(box);
vm.runInContext(fs.readFileSync('prayer-math-engine.js', 'utf8'), box);
vm.runInContext(fs.readFileSync('world6-data.js', 'utf8'), box);
vm.runInContext(fs.readFileSync('lab-data.js', 'utf8'), box);
const engine = box.PrayerMath;
const catalog = box.WORLD6_CATALOG;
const parsed = engine.parseData(data, raw.charNames, raw.companion, raw.guildData, raw.serverVars, raw.accountCreateTime, raw.tournament);
const account = parsed.account;

const table = name => vm.runInNewContext(`(${handler(archive, name)})()`);
const nativeLists = { MarketInfo: table('MarketInfo'), MarketExoticInfo: table('MarketExoticInfo'), NinjaInfo: catalog.NinjaInfo };
const attrs = { DNSM: { h: {} }, CustomLists: { h: nativeLists }, FarmUpg: read(data.FarmUpg), Spelunk: read(data.Spelunk),
  Breeding: read(data.Breeding), GemItemsPurchased: read(data.GemItemsPurchased), Tasks: [[], [], read(data.TaskZZ2)],
  Rift: read(data.Rift), GetPlayersUsernames: raw.charNames,
  PlayerDATABASE: { h: Object.fromEntries(raw.charNames.map((name, id) => [name, { h: { Lv0: read(data[`Lv0_${id}`]) } }])) } };
attrs.Spelunk[50] ??= [];
const native = { a: { engine: { getGameAttribute: name => attrs[name] } }, c: { asNumber: Number }, D: { contains: (rows, value) => rows.includes(value) },
  h: { string: String }, m: {}, p: {}, q: {} };
vm.createContext(native);
function source(name) { return vm.runInContext(`(${handler(archive, name)})`, native); }
function close(actual, expected) {
  assert(Math.abs(actual - expected) <= Math.max(1e-10, Math.abs(expected) * 1e-11), `${actual} vs ${expected}`);
}

const prices = engine.getFarming(data, account, parsed.characters).market.map(row => row.cost);
native.m._customBlock_FarmingStuffs = source('_customBlock_FarmingStuffs');
native.m._customBlock_Thingies = () => account.emperor.bonuses.find(bonus => bonus.rawIndex === 2).totalBonus;
for (let index = 0; index < prices.length; index++) {
  close(prices[index], native.m._customBlock_FarmingStuffs('MarketCostQTY', Math.floor(index / 8), index % 8));
}
attrs.FarmUpg = Array(100).fill(0);
attrs.Spelunk = Array(51).fill(null);
attrs.Spelunk[50] = [34, 36, 39];
for (const index of attrs.Spelunk[50]) attrs.FarmUpg[20 + index] = 10000;
attrs.DNSM.h = {};
const exotic = World6.farm(attrs, catalog).exotic;
for (const index of attrs.Spelunk[50]) close(exotic.find(row => row.id === index).value, native.m._customBlock_FarmingStuffs('ExoticBonusQTY', index, 0));
assert.equal(exotic.find(row => row.id === 39).value, 50);

const capacity = engine.getEggCapacity(attrs.Breeding, attrs.GemItemsPurchased, attrs.Tasks[2]);
assert.equal(capacity, 15);
native.p._customBlock_Breeding = (key) => {
  assert.equal(key, 'PetUpgBONUS');
  return attrs.Breeding[2][2];
};
assert.equal(source('_customBlock_Breeding')('TotalEggCapacity', '0', 0, 0), capacity);
assert.equal(account.breeding.eggCapacity, capacity);
assert(Number.isFinite(engine.getEggIncubationSeconds(account)));

native.m._customBlock_RiftStuff = source('_customBlock_RiftStuff');
native.m._customBlock_RiftStuff('skillLvRanks', 0);
const mastery = World4.skillMastery(data, raw);
assert.equal(mastery.length, 20);
mastery.forEach((skill, id) => {
  assert.equal(skill.combinedLevel, attrs.DNSM.h.skillLvTotals[id]);
  assert.equal(skill.tiers.filter(tier => tier.unlocked).length, attrs.DNSM.h.skillLvRanks[id]);
});

const rooms = engine.getSneakingSnapshot(parsed.characters, account);
assert.equal(rooms.twins.length, raw.charNames.length);
attrs.Ninja = read(data.Ninja);
native.m._customBlock_Ninja = (key, id) => {
  assert.equal(key, 'Stealth');
  return rooms.twins.find(row => row.id === id).stealth;
};
const ninja = source('_customBlock_Ninja');
for (const twin of rooms.twins) {
  assert(twin.stealth >= 10 && Number.isFinite(twin.stealth));
  close(twin.detection, ninja('DetectionDEC', twin.id, 0));
}

const rngStart = archive.indexOf('var bc=function(e){this.init(e)}');
const rngEnd = archive.indexOf('var ya=function(){}', rngStart);
const repoStart = archive.indexOf('for(this._DN1=Math.floor(c.asNumber(a.engine.getGameAttribute("TimeAway").h.GlobalTime)/604800),u.makeRandom(Math.round(this._DN1)),this._DN2=Math.floor(1e3*u.getRandom()),this._GenINFO[102].push');
const repoEnd = archive.indexOf('}for(this._GenINFO.push(-1),this._GenINFO.push(-1),this._GenINFO.push([])', repoStart);
assert(rngStart >= 0 && rngEnd > rngStart && repoStart >= 0 && repoEnd > repoStart);
const chipCount = box.LAB_CATALOG.ChipDesc.length, jewelCount = box.LAB_CATALOG.JewelDesc.length;
const repository = vm.runInNewContext(`(function(week, overrides, jade){
  const A={},ag={_mul:Math.imul},c={asNumber:Number},m={_customBlock_Ninja:()=>Number(jade)};
  const a={engine:{getGameAttribute:name=>name==='TimeAway'?{h:{GlobalTime:week*604800}}:{h:{ChipDesc:{length:chipCount},JewelDesc:{length:jewelCount}}}}};
  ${archive.slice(rngStart, rngEnd)}
  const u={makeRandom:(${handler(archive, 'makeRandom')}),getRandom:(${handler(archive, 'getRandom')}),getServerVarLoadList:()=>overrides};
  this._GenINFO=[];this._GenINFO[102]=[];let t,i,n,_;
  ${archive.slice(repoStart, repoEnd)}
  return this._GenINFO[102];
})`, { chipCount, jewelCount });
const lab = { chips: Array.from({ length: chipCount }, (_, index) => ({ index })),
  jewels: Array.from({ length: jewelCount }, (_, index) => ({ index })) };
for (const jade of [false, true]) for (let week = 2900; week < 3010; week++) {
  const overrides = week % 2 ? [17,-1,20] : [-1,-1,-1];
  const save = { lab, timeAway: { GlobalTime: week*604800 }, serverVars: { ChipRepo: overrides },
    sneaking: { jadeEmporium: [{ name: 'Laboratory_Bling', unlocked: jade }] } };
  const result = engine.getChipsAndJewels(save, 2);
  assert.equal(result[0].items.map(row => row.index).join(), repository.call({}, week, overrides, jade).join());
  assert.equal(result[1].items.map(row => row.index).join(), repository.call({}, week+1, [-1,-1,-1], jade).join());
}
console.log('Native parity passed for 16 market prices, Organic bonuses, egg capacity, the mastery roster, detection at saved stealth values, and 440 chip repository comparisons.');
