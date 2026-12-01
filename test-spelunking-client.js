'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),M=require('./spelunking-optimizer');
const source=fs.readFileSync(process.env.IDLEON_CLIENT_PATH||'../audit/N.js','utf8');
function extract(marker){const start=source.indexOf(marker)+marker.length;assert(start>=marker.length,'Missing '+marker);let depth=0,quote='',escape=false;for(let i=start;i<source.length;i++){const ch=source[i];if(quote){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch===quote)quote='';continue;}if(ch==='"'||ch==="'")quote=ch;else if(ch==='{')depth++;else if(ch==='}'&&--depth===0)return source.slice(start,i+1);}throw Error('Unclosed handler');}
const box={window:{}};vm.runInNewContext(fs.readFileSync('world7-data.js','utf8'),box);const catalog=box.window.WORLD7_CATALOG.SpelunkUpg,handler=extract('_customBlock_Spelunk=');
let checks=0;
for(const skill of [0,49,50,508])for(const level of [-1,0,1,30])for(const sushi of [0,30,50]){
 const s={catalog,levels:catalog.map(()=>level),amber:1e100};const attrs={Spelunk:[[],[],[],[],[s.amber],s.levels],DNSM:{h:{CalcTalentMAP:{h:{235:8}},MealBonusesS:{h:{SplkUpg:376.72}}}},CustomLists:{h:{SpelunkUpg:catalog}},GetPlayersUsernames:['test'],PlayerDATABASE:{h:{test:{h:{Lv0:Array.from({length:20},(_,i)=>i===19?skill:0)}}}}};
 const m={_customBlock_SushiStuff:(n,i)=>i===6?Math.min(30,sushi):sushi},env={Math,m,c:{asNumber:Number},h:{string:String},a:{engine:{getGameAttribute:k=>attrs[k]}},p:{_customBlock_getbonus2:()=>17},q:{_customBlock_JellyOperation:()=>10}};
 m._customBlock_Spelunk=vm.runInNewContext('('+handler+')',env);
 const discount=1/(1+17*8/100)/(1+376.72*(skill>=50?2:1)/100)*(1-(sushi+10)/100);
 for(let i=0;i<catalog.length;i++){const expected=m._customBlock_Spelunk('ShopUpgCost',i,0),actual=M.cost(s,i,discount);assert(Math.abs(actual-expected)<=1e-12*Math.max(1,expected));assert.equal(m._customBlock_Spelunk('ShopUpgVisible',i,0),i===0||level>=0?1:0);checks+=2;}
}
console.log('Spelunking real-client cost and visibility comparisons passed:',checks);

// Run the client's Amber and POW calculations with fixed account bonuses and live delve state.
const worlds=box.window.WORLD7_CATALOG;
const liveDepth=20,skill=50,jobsAllDone=35;
const clientScript=new vm.Script('('+handler+')');
function clientYield(levels,clearedDepths){
 const spelunk=[];
 spelunk[1]=[];
 spelunk[2]=[];
 spelunk[4]=Array(9).fill(0);
 spelunk[5]=levels;
 spelunk[6]=[];
 spelunk[8]=Array(28).fill(0);
 const genInfo=[];
 genInfo[70]=liveDepth-1;
 genInfo[90]=clearedDepths;
 genInfo[107]=Array(13).fill(0);
 const pixelHelpers=[];
 pixelHelpers[26]={behaviors:{getBehavior:()=>({_GenINFO:genInfo})}};
 const accountOptions=Array(501).fill(0);
 accountOptions[478]=8;
 const attrs={
  Spelunk:spelunk,
  DNSM:{h:{AlchVials:{h:{'7amber':0}},MealBonusesS:{h:{SplkAmb:0,SplkPOW:0}}}},
  CustomLists:{h:{SpelunkUpg:catalog,SpelunkChapters:worlds.SpelunkChapters,SpelunkRocks:[]}},
  GetPlayersUsernames:['test'],
  PlayerDATABASE:{h:{test:{h:{Lv0:Array.from({length:20},(_,i)=>i===19?skill:0)}}}},
  GemItemsPurchased:Array(44).fill(0),OptionsListAccount:accountOptions,
  PixelHelperActor:pixelHelpers,Tasks:[[],[],[[],[],[],[],[],[],[0]]]
 };
 const zero=()=>0;
 const m={
  _customBlock_Summoning:zero,_customBlock_SushiStuff:zero,_customBlock_Thingies:zero,
  _customBlock_Minehead:zero,_customBlock_Companions:zero,_customBlock_FarmingStuffs:zero,
  _customBlock_Sailing:zero,_customBlock_GamingStatType:zero,_customBlock_Holes:zero,
  _customBlock_RiftStuff:zero
 };
 const env={
  Math,m,c:{asNumber:Number},h:{string:String},n:{__cast:value=>value},ob:{},
  a:{engine:{getGameAttribute:key=>attrs[key]}},k:{_customBlock_StampBonusOfTypeX:zero},
  p:{_customBlock_Breeding:zero,_customBlock_ArcadeBonus:zero},
  q:{_customBlock_MenagerieStuff:zero,_customBlock_JellyOperation:zero},
  x:{_customBlock_ArbitraryCode5Inputs:zero,_customBlock_RunCodeOfTypeXforThingY:zero}
 };
 m._customBlock_Spelunk=clientScript.runInNewContext(env);
 return {amber:m._customBlock_Spelunk('AmberGain',0,0),pow:m._customBlock_Spelunk('POW',0,0)};
}
const shopLevels=catalog.map(()=>0);
shopLevels[0]=3;
shopLevels[21]=4;
const clientBaseline=clientYield(shopLevels,0);
const baseline={catalog,levels:shopLevels,skill,depth:0,discoveries:0,haul:0,grand:0,manic:0,stack:0,overstim:0,tutorialStep:8,delveDepth:liveDepth,clearedDepths:0};
assert(clientBaseline.amber>1&&clientBaseline.pow>1);
for(const level of [-1,0,1,25])for(const clearedDepths of [0,1,6]){
 const levels=[...shopLevels];
 levels[jobsAllDone]=level;
 const scenario={...baseline,levels,clearedDepths};
 const actual=clientYield(levels,clearedDepths);
 const amberRatio=actual.amber/clientBaseline.amber;
 assert(Math.abs(amberRatio-M.amberAmount(scenario)/M.amberAmount(baseline))<1e-12);
 assert(Math.abs(amberRatio-(1+Math.max(0,level)*clearedDepths/100))<1e-12);
 assert.equal(actual.pow/clientBaseline.pow,M.metric(scenario,'power')/M.metric(baseline,'power'));
 assert.equal(actual.pow,clientBaseline.pow);
}
console.log('Spelunking real-client Jobs All Done Amber and POW comparisons passed.');
