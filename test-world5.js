const assert=require('node:assert/strict');global.window={};require('./world5-data.js');const W=require('./world5.js'),c=window.WORLD5_CATALOG;
const sailing=[Array(20).fill(0),Array(33).fill(0),[2,3],Array(60).fill(0)];sailing[1][0]=12345;sailing[3][0]=2;sailing[3][3]=5;
const sm=W.decodeSailing({Sailing:JSON.stringify(sailing),Boats:JSON.stringify([[4,2,0,15,0,21],[-1,-1,-1,0,0,0]]),Captains:JSON.stringify([[1,2,3,12,99,4,0]]),SailChests:'[[0,1,2]]'},c);
assert.equal(sm.goldBars,12345);assert.equal(sm.artifacts[0].tierName,'Ancient');assert.equal(sm.artifacts[3].tierName,'Omnipotent');assert.equal(sm.boats[0].lootLevel,15);assert.equal(sm.boats[0].speedLevel,21);assert.equal(sm.captains[0].level,12);assert.equal(sm.chests,1);
const sprouts=Array.from({length:34},()=>[0,0,-1,0,0,0]);sprouts[0]=[0,1,-1,3,100,100];sprouts[1]=[0,4,-1,2,200,100];sprouts[32][1]=17;const gaming=Array(20).fill(0);gaming[0]=1e9;gaming[1]=10;gaming[2]=20;gaming[3]=7;gaming[7]=5;gaming[12]='_ac';
const gm=W.decodeGaming({Gaming:gaming,GamingSprout:JSON.stringify(sprouts)},c);assert.equal(gm.bits,1e9);assert.equal(gm.plants.filter(p=>p.occupied).length,2);assert.equal(gm.plants[0].icon,'assets/GamingPlant3.png');assert.equal(gm.upgrades[2].effect,'10 base slots');assert.equal(gm.snailLevel,17);assert.equal(gm.superbits[0].owned,true);assert.equal(gm.superbits[2].owned,false);assert.equal(gm.superbits[3].owned,true);assert.equal(W.decodeGaming({},c).available,false);console.log('world5 tests passed');

const baseCodes = '_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
assert.equal(W.decodeGaming({ GamingSprout: [[0, 10, -1, 0]] }, c).plants[0].icon, 'assets/GamingItem8.png');
const logSave = { Gaming: [...gaming], Research: Array(12).fill(null), Ninja: Array.from({ length: 103 }, () => []) };
logSave.Gaming[6] = 'abc';
logSave.Gaming[11] = 'ba________';
logSave.Gaming[12] = '';
logSave.Research[11] = ['0_', '0a', '1_'];
logSave.Ninja[102][9] = 'abc';
const book = W.decodeGaming(logSave, c).logbook;
assert.deepEqual([book.discovered, book.capacity, book.crowns, book.families.length], [3, 36, 3, 9]);
assert.deepEqual(book.families[0].stages.map(stage => [stage.number, stage.discovered, stage.crown]),
  [[1, true, true], [2, true, true], [3, false, null], [4, false, null]]);
assert.equal(book.crownMultiplier, 1.13 ** 3 + 3);
assert.equal(W.decodeGaming({}, c).logbook.discovered, null);
assert.equal(W.decodeGaming({ Gaming: logSave.Gaming }, c).logbook.crowns, null);
assert.deepEqual(W.decodeGaming(Object.fromEntries(Object.entries(logSave).map(([key, value]) => [key, JSON.stringify(value)])), c).logbook, book);

const fs = require('node:fs');
const clientFile = process.env.IDLEON_CLIENT_PATH || '../audit/N-installed-nov15.js';
if (fs.existsSync(clientFile)) {
  const vm = require('node:vm');
  const { handler } = require('./client-source-utils');
  const source = fs.readFileSync(clientFile, 'utf8');
  const roundCodes = require('./inspect-bonus-freshness').catalogs(source).values.get('TournyStuff');
  const clientCodes = [...baseCodes, ...roundCodes.slice(0, 13).flat()];
  const m = {};
  const env = { a: { engine: { getGameAttribute: key => key === 'Number2Letter' ? clientCodes : logSave[key] } },
    c: { asNumber: Number }, h: { string: String }, m };
  m._customBlock_Ninja = vm.runInNewContext(`(${handler(source, '_customBlock_Ninja')})`, env);
  m._customBlock_GamingStatType = vm.runInNewContext(`(${handler(source, '_customBlock_GamingStatType')})`, env);
  const maxBitIds = [1, 5, 18, 48, 57];
  for (let mask = 0; mask < 64; mask++) {
    logSave.Gaming[12] = maxBitIds.filter((_, bit) => mask & (1 << bit)).map(id => clientCodes[id]).join('');
    logSave.Ninja[102][9] = mask & 32 ? 'f' : '';
    for (const ratUnlocked of [false, true]) {
      logSave.Gaming[6] = ratUnlocked ? 'abch' : 'abc';
      const expected = (ratUnlocked ? 10 : 9) * (1 + m._customBlock_GamingStatType('SproutMaxEvo', 0, 0));
      const decoded = W.decodeGaming(logSave, c);
      assert.equal(decoded.logbook.capacity, expected);
      for (const id of maxBitIds) assert.equal(decoded.superbits[id].owned, !!m._customBlock_GamingStatType('SuperBitType', id, 0));
    }
  }
  for (const count of [0, 1, 9, 10, 11, 50, 100]) {
    logSave.Research[11] = Array.from({ length: count }, (_, i) => `${Math.floor(i / 10)}${clientCodes[i % 10]}`);
    assert.equal(W.decodeGaming(logSave, c).logbook.crownMultiplier, m._customBlock_GamingStatType('RatBitMulti', 0, 0));
  }
  console.log('Gaming Logbook: 128 native stage caps and 7 crown multiplier boundaries match.');
}
