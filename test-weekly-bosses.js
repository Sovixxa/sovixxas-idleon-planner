'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { handler } = require('./client-source-utils');
const { model, weekSeconds } = require('./weekly-bosses-model');

const engine = { console: { log() {}, warn() {}, error() {} }, structuredClone };
engine.window = engine;
vm.createContext(engine);
vm.runInContext(fs.readFileSync('prayer-math-engine.js', 'utf8'), engine);
const math = engine.PrayerMath;

const week = Array.from({ length: 20 }, (_, i) => 2950 + i).find(value =>
  math.getWeeklyBoss({ timeAway: { GlobalTime: value * weekSeconds } }, 1)[0].triplets[0].task.taskIndex <= 9);
assert(week);
const options = [];
Object.assign(options, { 185: 0, 186: 99, 187: 2, 188: 50, 189: 4, 190: 0, 191: week });
const raw = { charNames: ['First'], data: {
  OptLacc: JSON.stringify(options), TimeAway: { GlobalTime: (week + .1) * weekSeconds },
  Lv0_0: JSON.stringify(Array(21).fill(100)), WeeklyBoss: {}
} };
const result = model(raw, math);
const rotation = result.rotations[0];
assert.equal(result.week, week);
assert.equal(result.sameWeek, true);
assert.equal(result.unlocked, true);
assert.equal(result.best, 4);
assert.equal(result.attempt, 0);
assert.equal(result.damage, 99);
assert.equal(rotation.hp, rotation.baseHp * rotation.hpGrowth ** 2);
assert.equal(rotation.tacticRows[0].amount, 100);
assert.equal(rotation.tacticRows[0].actions.length, 3);
assert.equal(rotation.tacticRows[1].amount, null);
assert.equal(result.trophyBalance, 50);
assert(rotation.offers.every(row => row.short === Math.max(0, row.x1 - 50)));
const firstTheme = rotation.offers[0];
raw.data.WeeklyBoss[`UI_${firstTheme.rawName.slice(-1)}`] = 1;
assert.equal(model(raw, math).rotations[0].offers[0].owned, true);
raw.data.TimeAway.GlobalTime += weekSeconds;
const reset = model(raw, math);
assert.equal(reset.week, week + 1);
assert.equal(reset.trophyBalance, 50);
assert.equal(reset.best, null);
assert.equal(reset.turn, null);
const empty = model({}, math, week * weekSeconds * 1000);
assert.equal(empty.snapshot, false);
assert.equal(empty.trophyBalance, null);
assert.equal(empty.rotations[0].tacticRows.length, 15);
assert.equal(empty.rotations.length, 4);
assert.equal(empty.rotations[0].current, true);
const old = model(raw, math, (week + 30) * weekSeconds * 1000);
assert.equal(old.rotations.length, 5);
assert.equal(old.rotations[0].current, false);
assert.equal(old.rotations[1].current, true);

const archivePath = '../audit/N-installed-nov15.js';
if (fs.existsSync(archivePath)) {
  const archive = fs.readFileSync(archivePath, 'utf8');
  function between(startText, endText, after) {
    const start = archive.indexOf(startText, after);
    const end = archive.indexOf(endText, start + startText.length);
    assert(start >= 0 && end > start, startText);
    return archive.slice(start, end);
  }
  const nativeTables = Object.fromEntries(['WeeklyBOSS', 'WeeklyTASK', 'WeeklyACTION', 'WeeklySHOP'].map(name => [name, vm.runInNewContext(`(${handler(archive, name)})()`) ]));
  const rngCode = between('var bc=function(e){this.init(e)}', 'var ya=function(){}');
  const init = archive.indexOf('.h.testinglmao');
  const turnCode = between('for(i=0;15>i;)r=i++,u.makeRandom(', 'for(this._GenINFO.push(this._DL1),c.runLater(', init);
  const shopCode = between('this._DL1=[],u.makeRandom(Math.round(c.asNumber(this._GenINFO[37])+36))', 'if(this._GenINFO.push(this._DL1),', init);
  const actionCode = between('for(i=0;15>i;){for(r=i++,this._DL2=[]', 'for(this._GenINFO.push(this._DL1),this._GenINFO.push(0)', init);
  const native = vm.runInNewContext(`(function(week){
    const A={},ag={_mul:Math.imul},c={asNumber:Number},D={contains:(array,value)=>array.includes(value)};
    const a={engine:{getGameAttribute:key=>key==='CustomLists'?{h:tables}:{24:{behaviors:{getBehavior:()=>this}}}}};
    const n={__cast:value=>value},za={};
    const m={_customBlock_WeeklyBoss:(${handler(archive, '_customBlock_WeeklyBoss')})};
    ${rngCode}
    const u={makeRandom:(${handler(archive, 'makeRandom')}),getRandom:(${handler(archive, 'getRandom')})};
    u.makeRandom(week);this._GenINFO=[];this._GenINFO[37]=Math.floor(u.getRandom()*1000);this._GenINFO[45]=[];
    let i,r,s;
    this._DL1=[];${turnCode}const tasks=this._DL1;
    for(${shopCode}const shop=this._DL1;
    this._DL1=[];${actionCode}const actions=this._DL1;
    return {id:m._customBlock_WeeklyBoss('BossID',0),tasks,shop,actions};
  })`, { tables: nativeTables });

  const weeks = math.getWeeklyBoss({ timeAway: { GlobalTime: 2500 * weekSeconds } }, 500);
  weeks.forEach((actual, index) => {
    const expected = native.call({}, 2500 + index);
    assert.equal(actual.bossId, expected.id);
    assert.equal(actual.bossName, nativeTables.WeeklyBOSS[expected.id][0]);
    for (let offer = 0; offer < 4; offer++) assert.equal(actual.shopItems[offer].name, nativeTables.WeeklySHOP[offer < 2 ? 0 : 1][expected.shop[offer]][0]);
    for (let turn = 0; turn < 15; turn++) {
      assert.equal(actual.triplets[turn].task.taskIndex, expected.tasks[turn]);
      assert.equal(actual.triplets[turn].actions.map(entry => entry.actionId).join(','), expected.actions[turn].join(','));
    }
  });
  console.log('Weekly Boss rotation, all 15 turns, action IDs and shop offers match 500 native weeks.');
}
console.log('Weekly Boss saved counters, stale weeks, theme ownership and rotation preview pass.');
