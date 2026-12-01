'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {handler}=require('./client-source-utils');

const box={console:{log(){},warn(){},error(){}},structuredClone};
box.window=box;
vm.runInNewContext(fs.readFileSync('prayer-math-engine.js','utf8'),box);
const M=box.PrayerMath;
const raw=JSON.parse(fs.readFileSync('../example json.txt','utf8'));
const extract=value=>typeof value==='string'?JSON.parse(value):value;
const data=extract(raw.data)||raw;
const before=JSON.stringify(raw);

const anvil=M.getWorldProduction('anvil',structuredClone(raw));
assert.equal(anvil.length,raw.charNames.length);
assert(anvil.every(row=>row.products.length===14&&Number.isFinite(row.capacity)&&Number.isFinite(row.exp)));
for(const row of anvil){
  const queue=extract(data[`AnvilPA_${row.id}`]);
  const hammers=extract(data[`AnvilPAselect_${row.id}`]);
  assert.equal(row.level,Number(extract(data[`Lv0_${row.id}`])[2]));
  assert.equal(row.products.reduce((n,p)=>n+p.hammers,0),hammers.filter(x=>x!==-1).length);
  row.products.forEach((p,id)=>assert.equal(p.amount,Number(queue[id][0])));
  assert(row.products.some(p=>p.hammers>0&&p.rate>0));
}
const worship=M.getWorldProduction('worship',structuredClone(raw));
assert.equal(worship.length,raw.charNames.length);
assert(worship.every(row=>row.charge===Number(extract(data[`PlayerStuff_${row.id}`])[0])));
assert(worship.some(row=>row.rate>0&&row.capacity>=50&&row.yields?.some(totem=>totem.reward>0)));
const partial=M.getWorldProduction('worship',{PlayerStuff_0:[17]})[0];
assert.deepEqual([partial.charge,partial.rate,partial.capacity,partial.yields],[17,null,null,null]);
function worshipFixture(rift,masteryLevel,ownsCards,equipsCards=false){
  const fixture=structuredClone(raw),save=extract(fixture.data)||fixture;
  const riftData=extract(save.Rift);
  riftData[0]=rift;
  save.Rift=JSON.stringify(riftData);
  for(const [index] of fixture.charNames.entries()){
    const levels=extract(save[`Lv0_${index}`]);
    levels[9]=Math.floor(masteryLevel/fixture.charNames.length)+(index<masteryLevel%fixture.charNames.length?1:0);
    save[`Lv0_${index}`]=JSON.stringify(levels);
  }
  save.Cards0=JSON.stringify({...extract(save.Cards0),SoulCard4:Number(ownsCards),SoulCard5:Number(ownsCards)});
  save.CardEquip_0=JSON.stringify(equipsCards?['SoulCard4','SoulCard5']:[]);
  if(typeof fixture.data==='string')fixture.data=JSON.stringify(save);
  const {rate,capacity}=M.getWorldProduction('worship',fixture)[0];
  assert(Number.isFinite(rate)&&Number.isFinite(capacity));
  return {rate,capacity};
}
const noRift=worshipFixture(14,300,false);
assert.deepEqual(worshipFixture(14,300,true),noRift);
const worn=worshipFixture(14,300,true,true);
assert(worn.rate>noRift.rate&&worn.capacity>noRift.capacity);
assert.deepEqual(worshipFixture(15,299,true),worshipFixture(15,299,false));
const passives=worshipFixture(15,300,true),noCards=worshipFixture(15,300,false);
assert(passives.rate>noCards.rate&&passives.capacity>noCards.capacity);
const a=M.getWorldProduction('anvil',{AnvilPA_0:[[5,0,20]],AnvilPAselect_0:[0,-1,0]})[0];
assert.deepEqual([a.products[0].amount,a.products[0].hammers,a.products[0].rate],[5,2,null]);

const modified=structuredClone(raw);
const modifiedData=extract(modified.data)||modified;
const order=extract(modifiedData.ForgeItemOrder),counts=extract(modifiedData.ForgeItemQty),progress=extract(modifiedData.ForgeIntProg);
order.splice(0,3,'Copper','Blank','CopperBar');
counts.splice(0,3,2500,0,90);
progress[0]=1;
modifiedData.ForgeItemOrder=JSON.stringify(order);
modifiedData.ForgeItemQty=JSON.stringify(counts);
modifiedData.ForgeIntProg=JSON.stringify(progress);
if(typeof modified.data==='string')modified.data=JSON.stringify(modifiedData);
const forge=M.getWorldProduction('forge',modified);
assert(forge[0].batches>0&&forge[0].refill>forge[0].nextBar&&forge[0].nextBar>0);
const forecast=(ore,auto)=>M.forecastForge(ore,0,10,35,0,0,0,false,'',0,0,0,0,auto);
assert.equal(forecast(20,true).refill,35);
assert.equal(forecast(20,false).refill,70);
assert.equal(forecast(21,true).refill,70);
assert.equal(forecast(9,true).refill,null);
assert.equal(forecast(9,false).refill,0);
const lab=extract(modifiedData.Lab);
lab[16][0]=1;
modifiedData.Lab=JSON.stringify(lab);
modifiedData.ChestOrder=['Copper'];modifiedData.ChestQuantity=[1000];
for(const [ore,stalled] of [[forge[0].orePerBatch*2,false],[forge[0].orePerBatch-1,true]]){
  counts[0]=ore;
  modifiedData.ForgeItemQty=JSON.stringify(counts);
  if(typeof modified.data==='string')modified.data=JSON.stringify(modifiedData);
  const slot=M.getWorldProduction('forge',modified)[0];
  assert.equal(slot.autoRefill,true);
  assert.equal(slot.storage,1000);
  if(stalled)assert.equal(slot.refill,null);
  else assert(slot.nextBar>0&&slot.refill===slot.nextBar);
}
assert.equal(JSON.stringify(raw),before);

const path=process.env.IDLEON_CLIENT_PATH||'../audit/N-installed-nov15.js';
if(fs.existsSync(path)){
  const archive=fs.readFileSync(path,'utf8');
  const execute=(name,scope)=>vm.runInNewContext('('+handler(archive,name)+')',scope);
  const near=(actual,expected)=>assert(Math.abs(actual-expected)<=1e-10*Math.max(1,Math.abs(expected)),`${actual} vs ${expected}`);
  let cases=0;

  const attributes={DummyNumbersStatManager:{h:{}},ForgeItemOrder:['TestOre','TestOil','Blank'],FurnaceLevels:[0,0,0],GemItemsPurchased:[],
    ItemDefinitionsGET:{h:{TestOre:{h:{Cooldown:35}},TestOil:{h:{Effect:'SpeedForge',Amount:130}}}}};
  const x={},q={},card={value:0},boost={value:0};
  const forgeScope={a:{engine:{getGameAttribute:key=>attributes[key]}},c:{asNumber:Number},h:{string:String},x,q,p:{},m:{},k:{}};
  x._customBlock_RunCodeOfTypeXforThingY=()=>card.value;
  q._customBlock_MenagerieStuff=()=>boost.value;
  q._customBlock_GetBribeBonus=()=>0;
  x._customBlock_FoodBonuses=execute('_customBlock_FoodBonuses',forgeScope);
  x._customBlock_ForgeStats=execute('_customBlock_ForgeStats',forgeScope);
  const nativeSpeed=execute('_customBlock_ForgeSpeeed',forgeScope);
  const nativeInterval=execute('_customBlock_ForgeInterval',forgeScope);
  for(const cap of [0,1])for(const level of [0,23,90])for(const stars of [0,2,6])for(const menagerie of [0,12.5,902])for(const speedOil of [false,true]){
    attributes.GemItemsPurchased[104]=cap;
    attributes.FurnaceLevels[2]=level;
    attributes.ItemDefinitionsGET.h.TestOil.h.Effect=speedOil?'SpeedForge':'DoubleBarsForge';
    card.value=stars;boost.value=menagerie;
    const row=M.forecastForge(100,3,10,35,level,stars,menagerie,cap>0,speedOil?'SpeedForge':'DoubleBarsForge',130,8,100,0);
    const speed=4*nativeSpeed(0),interval=nativeInterval(0);
    near(row.nextBar,(interval-3)/speed);
    near(row.refill,(10*interval-3)/speed);
    cases++;
  }
  const dry=M.forecastForge(100,3,10,35,0,0,0,false,'SpeedForge',100,100,2,0);
  near(dry.refill,(2*35-3)/2+8*35);

  const anvilCatalog=execute('AnvilProductionInfo',{})();
  const anvilAttr={AnvilPAselect:[],AnvilPA:[],DNSM:{h:{}},CustomLists:{h:{AnvilProductionInfo:anvilCatalog}},MenuType2:0};
  const plan={cap:0,production:0};
  const nativeAfk=execute('_customBlock_AFKcode',{a:{engine:{getGameAttribute:key=>anvilAttr[key]}},c:{asNumber:Number},q:{_customBlock_AnvilProduceStats:key=>key==='Cap'?plan.cap:key==='ProductionSpeed'?plan.production:1}});
  for(const hammers of [1,2,3])for(const cap of [25,120])for(const ready of [0,7,24])for(const progress of [0,83])for(const pps of [0.2,1,13]){
    const req=Number(anvilCatalog[0][1]);
    const calc=M.anvilProjection(ready,progress,hammers,req,3600*pps,cap);
    anvilAttr.AnvilPAselect=Array(hammers).fill(0);plan.cap=cap;plan.production=pps;
    anvilAttr.AnvilPA=[[ready,0,progress,0]];
    nativeAfk('AnvilPA',Math.ceil(calc.timeToCapacity+1e-8));
    assert.equal(anvilAttr.AnvilPA[0][0],cap);
    cases++;
  }

  const totemCatalog=execute('WorshipBASEinfos',{})();
  const soulAttr={TotemInfo:[Array(8).fill(0)],CustomLists:{h:{WorshipBASEinfos:totemCatalog}},CurrentMap:26};
  const inputs={index:0,efficiency:0,food:11,set:12,bubba:7,arcade:18,vault:5,roster:13};
  const p={_customBlock_ArcadeBonus:()=>inputs.arcade};
  const w=execute('_customBlock_WorshipStuff',{a:{engine:{getGameAttribute:key=>soulAttr[key]}},c:{asNumber:Number},p,
    x:{_customBlock_skillstats2:()=>inputs.efficiency},q:{_customBlock_TotalFoodBonuses:()=>inputs.food},
    m:{_customBlock_GetSetBonus:()=>inputs.set,_customBlock_Bubbastuff:()=>inputs.bubba,_customBlock_Summoning:()=>inputs.vault},k:{_customBlock_TalentCalc:()=>inputs.roster}});
  p._customBlock_WorshipStuff=(name,...args)=>name==='TrialType'?inputs.index:w(name,...args);
  for(let index=0;index<8;index++)for(const wave of [0,1,195,300])for(const factor of [0.2,1,10,43]){
    const minimum=Number(totemCatalog[index][7]);
    inputs.index=index;inputs.efficiency=minimum*factor;
    soulAttr.TotemInfo[0][index]=wave;
    assert.equal(M.worshipReward(wave,minimum,inputs.efficiency,inputs.food,inputs.set,inputs.bubba,inputs.roster,inputs.arcade,inputs.vault),w('SoulRewards',0));
    cases++;
  }
  console.log(`World production matches ${cases} native Forge, Anvil and Worship cases.`);
}
console.log('Full-save and partial-save Forge, Anvil and Worship production passed.');
