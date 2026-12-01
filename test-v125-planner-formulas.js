'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const raw=JSON.parse(fs.readFileSync('../example json.txt','utf8'));
const source=fs.readFileSync(process.env.IDLEON_CLIENT_PATH||'../audit/N-installed-nov15.js','utf8').replace(/\r?\n/g,'');
const context={console,structuredClone,importScripts(){},onmessage:null};
vm.createContext(context);
for(const file of ['prayer-math-engine.js','dashboard-math.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const math=context.PrayerMath;
const read=value=>typeof value==='string'?JSON.parse(value):value;
const decode=data=>math.parseData(data,raw.charNames,raw.companion,raw.guildData,raw.serverVars||{},raw.accountCreateTime,raw.tournament);
const near=(actual,expected)=>assert(Math.abs(actual-expected)<=1e-9*Math.max(1,Math.abs(expected)),`${actual} != ${expected}`);
const returnExpression=name=>source.match(new RegExp('"'+name+'"==\\w+\\)return([^;]+);'))[1];
const base=decode(structuredClone(raw.data));

const maps=structuredClone(read(raw.data.RoyalMaps));
const outpostMap=base.account.royalGuardian.outposts[0].mapIndex;
const barracksRate=returnExpression('OutpostResourceRate').split('*Math.min(5,').at(-1);
const outpost=level=>{
 maps[outpostMap][0]=level;
 const result=context.DashboardMath.getPurityRankContext({...raw.data,RoyalMaps:maps},base.account,base.characters);
 const target=result.outposts.find(row=>row.mapIndex===outpostMap);
 const reference=result.outposts.find(row=>row.mapIndex!==outpostMap&&row.resourceRate>0);
 return {slots:target.unitSlots.length,rate:target.resourceRate/reference.resourceRate};
};
const outpostBaseline=outpost(0);
for(const level of [0,1,5,6,7,10,46,47]){
 const result=outpost(level),native={Math,t:outpostMap,b:outpostMap,c:{asNumber:Number},a:{engine:{getGameAttribute:()=>maps}}};
 assert.equal(result.slots,vm.runInNewContext(returnExpression('OutpostUnitSlots'),native));
 near(result.rate/outpostBaseline.rate,vm.runInNewContext('Math.min(5,'+barracksRate,native));
}

const ch=base.characters[0],talentName="PIT_O'_PAGES";
assert(!ch.flatTalents.some(talent=>talent.name===talentName));
const withoutPit=base.characters.map(character=>({...character,flatTalents:character.flatTalents.filter(talent=>talent.name!==talentName)}));
const before=math.getSpelunkingRates(ch,withoutPit,base.account).nodes[0];
const after=math.getSpelunkingRates(ch,base.characters,base.account).nodes[0];
const efficiencyBonus=math.getHighestTalentAcrossCharacters(base.characters,talentName,ch);
const speedBonus=math.getHighestTalentAcrossCharacters(base.characters,talentName,ch,true);
const baseSpeedBonus=math.getHighestTalentAcrossCharacters(withoutPit,talentName,ch,true);
assert(efficiencyBonus>1&&speedBonus>0);
near(after.efficiency/before.efficiency,efficiencyBonus);
near(after.speed,Math.max(2,40/(40/before.speed+(speedBonus-baseSpeedBonus)/100)));
assert.match(returnExpression('SpelunkingEfficiency'),/_customBlock_getbonus2\(1,237,-1\)/);
assert.match(returnExpression('SpelunkingSpeed'),/_customBlock_getbonus2\(2,237,-1\)/);

const save=structuredClone(raw.data),menagerie=Array.from({length:7},()=>Array(40).fill(0));
const spelunk=read(save.Spelunk),options=read(save.OptLacc);
menagerie[3][19]=2;
save.Menagerie=menagerie;
spelunk[18][17]=2;
save.Spelunk=spelunk;
options[479]=0;
options[468]=0;
const beforeChanges=decode(structuredClone(save));
options[479]=20;
options[468]=200;
const afterChanges=decode(structuredClone(save));
const rank=afterChanges.account.farming.stats.landRankExp;
const sources=rank.categories[0].sources;
const rankSource=name=>sources.find(entry=>entry.name===name).value;
assert(rankSource('Menagerie')>1);
near(rank.totalValue,sources.reduce((product,source)=>product*source.value,1));
near(rank.totalValue/base.account.farming.stats.landRankExp.totalValue,rankSource('Menagerie'));
assert.match(returnExpression('LandRankEXPmulti'),/_customBlock_FarmingStuffs\("PlotRankGain",0,0\)/);

const printer=parsed=>parsed.account.printer[0].find(sample=>sample.active&&Number(sample.value)>0);
const printerTalent=afterChanges.account.legendTalents.talents.find(row=>row.originalIndex===17);
near(printer(afterChanges).boostedValue/printer(beforeChanges).boostedValue,1+options[479]*printerTalent.bonus/100);
assert.match(source,/"AdditionExtraPrinting"==\w+\?[^:]*?\[479\]\)\*m\._customBlock_Thingies\("LegendPTS_bonus",17,0\)\/100/);
const misc=fs.readFileSync('vendor/idleon-toolbox/parsers/misc.ts','utf8');
const dropsSource=misc.slice(misc.indexOf('export const getAllMasterclassDropz'),misc.indexOf('export const calcTotalQuestCompleted'));
const dropsCode=require('esbuild').transformSync('(()=>{'+dropsSource.replaceAll('export const ','const ')+'return getAllMasterclassDropz;})()',{loader:'ts'}).code;
const masterclassDrops=vm.runInNewContext(dropsCode,{
 getSpelunkingBonus:()=>0,getVialsBonusByStat:()=>0,getButtonBonus:()=>0,isCompanionBonusActive:()=>false,
 getStatsFromGear:()=>({value:0}),getCardLevel:()=>0
});
near(masterclassDrops(ch,beforeChanges.account).value,1);
near(masterclassDrops(ch,afterChanges.account).value,1.65);
near(masterclassDrops(ch,afterChanges.account).sources.find(entry=>entry.name==='Killroy').value,65);

let reply;
context.postMessage=result=>{reply=result;};
vm.runInContext(fs.readFileSync('printer-output-worker.js','utf8'),context);
context.onmessage({data:{...raw,data:save}});
assert(!reply.error,reply.error);
assert.equal(reply.outputs[0][0],Math.round(.1+printer(afterChanges).boostedValue));
context.onmessage({data:{data:{},charNames:[]}});
assert(reply.error);
console.log('v1.25 outpost slots and collection, cross-character Spelunking, Farming rank EXP, Masterclass drops, and Printer output checks passed.');
