const assert=require('node:assert/strict'),{decode,layout,connections}=require('./lab');
const vm=require('node:vm'),fs=require('node:fs'),ctx={window:{}};vm.runInNewContext(fs.readFileSync('lab-data.js','utf8'),ctx);
const lab=[];lab[1]=[0,0,1,-1,-1,-1,-1];lab[14]=[1,0];lab[15]=[3,1];
const levels=Array(13).fill(0);levels[12]=75;
const result=decode({Lab:JSON.stringify(lab),Lv0_0:levels},{charNames:['Test']},ctx.window.LAB_CATALOG);
assert.equal(result.totalLevel,75);assert.equal(result.chips[0].used,2);assert.equal(result.chips[0].available,1);assert.equal(result.jewels[0].owned,true);assert.equal(result.jewels[1].owned,false);assert.equal(result.jewels[2].owned,null);assert.equal(result.jewels[0].name,'Amethyst Rhinestone');assert.equal(decode({}, {},ctx.window.LAB_CATALOG).totalLevel,null);

const ninja = [];
ninja[102] = [];
ninja[102][9] = 'abh';
lab[0] = [120, 230, 200, 235, 1050, 180];
const raw = decode({ Lab: lab, Ninja: ninja, Lv0_0: levels }, { charNames: ['A', 'B', 'C'] }, ctx.window.LAB_CATALOG);
assert(raw.hasPositions);
assert.equal(raw.mainframe.length, 18);
assert.deepEqual(Array.from(raw.mainframe.slice(14), item => item.unlocked), [true, false, false, false]);
assert.equal(raw.mainframe[14].name, 'Artifact Attraction');
assert.equal(raw.mainframe[17].name, 'Depot Studies PhD');
assert.equal(result.mainframe[14].unlocked, null);

const saved = layout(raw, {
  players: [{ id: 0, inTube: true }, { id: 1, inTube: true }, { id: 2, inTube: true }],
  connected: [{ id: 0, connectedVia: 'prism' }, { id: 1, connectedVia: 0 }],
  bonuses: [{ id: 14, active: true, connectedVia: 1 }, { id: 15, active: true, connectedVia: 1 }],
  jewels: [{ id: 0, active: true, connectedVia: 1 }, { id: 1, active: false }]
});
assert.equal(saved.connected, 2);
assert.deepEqual(saved.characters.map(character => character.state), ['Connected', 'Connected', 'Out of reach']);
assert.equal(saved.mainframe[14].state, 'Active');
assert.equal(saved.mainframe[15].state, 'Jade Emporium unlock');
assert.equal(saved.jewels[0].state, 'Active');
assert.equal(saved.jewels[1].state, 'Unowned');
assert.deepEqual(connections(saved).map(({ origin, target }) => [origin.x, target.x]), [
  [43, 120], [120, 200], [200, saved.mainframe[14].x], [200, saved.jewels[0].x]
]);
console.log('Lab: levels, chips, jewel ownership, Jade unlocks and saved Mainframe connections OK');
