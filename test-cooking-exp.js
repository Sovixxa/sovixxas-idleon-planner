'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const c={console,structuredClone};c.self=c;c.window=c;vm.createContext(c);
c.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync(f,'utf8'),c,{filename:f}));
let result;c.postMessage=r=>result=structuredClone(r);c.importScripts('cooking-exp-worker.js','cooking-exp.js');
const raw=JSON.parse(fs.readFileSync('../example json.txt','utf8')),before=JSON.stringify(raw);
c.onmessage({data:raw});assert(!result.error,result.error);assert(result.characters.length>0);
for(const name of Object.keys(c.CookingExp.guides)){
 assert.equal(c.CookingExpLimits.limits[name]?.length,3,name+' must have a maximum, breakpoint and soft-cap explanation');
}
assert.equal(result.progress["Chef's Essentials"].cap,60*375/575/100);
assert(result.characters.some(ch=>ch.breakdown.find(x=>x.name==="Chef's Essentials").value>0),'Read Chef’s Essentials by box name');
assert(result.progress['Cooking Knowledge'].maximum.includes('510'));
assert.equal(result.progress['Cooking Knowledge'].cap,596.095);
assert.equal(result.progress['Skillium Fancyson'].cap,5.5);
assert.equal(result.progress['Salt Lick'].cap,.2);
assert.equal(result.progress['Chizoar armor set'].cap,.4);
assert(result.progress['Friend bonus'].maximum.includes('30,000'));
const chow=c.CookingExp.summarize(result,'Apocalypse Chow');
assert.equal(chow.values.length,result.characters.length,'Account source must include the whole roster');
assert(chow.min<chow.max,'Preserve character activation differences instead of picking one');
assert.equal(chow.maxed,false,'An unknown cap cannot be called maxed');
const fake={characters:[{name:'A',breakdown:[{name:'x',value:0}]},{name:'B',breakdown:[{name:'x',value:1}]}],progress:{x:{cap:1}}};
assert.equal(c.CookingExp.summarize(fake,'x').maxed,false,'One maxed character must not hide an account source');
for(const ch of result.characters){
 assert(Number.isFinite(ch.value)&&ch.value>=.1,ch.name+' total');
 assert.equal(ch.breakdown.length,Object.keys(c.CookingExp.guides).length);
 let sum=0,product=1;
 for(const row of ch.breakdown){assert(c.CookingExp.guides[row.name],row.name);assert(Number.isFinite(row.value),row.name);if(row.kind==='multi')product*=row.value;else sum+=row.value;}
 assert(Math.abs(Math.max(.1,sum*product)/ch.value-1)<1e-12,'Displayed sources must reproduce total');
 assert(ch.breakdown.find(r=>r.name==='Cooking efficiency and prowess').value<=1);
 if(ch.level>0){
  assert(Number.isFinite(ch.afk)&&ch.afk>=.01);
  assert(Math.abs(ch.expPerHour/(100*ch.afk*ch.value)-1)<1e-12);
  const base=15*Math.floor(Math.max(1,(ch.cookingEff/1000)**(.25+ch.cookingProwess)));
  assert(Math.abs(ch.ladlesPerDay/(base*ch.afk)-1)<1e-12);
  assert(ch.doubleLadles>=0);
 }
}

const parsed=c.PrayerMath.parseData(structuredClone(raw.data),raw.charNames,raw.companion,raw.guildData,raw.serverVars||{},raw.accountCreateTime,raw.tournament);
const original=parsed.characters[0];
const ownCard=Object.values(parsed.account.cards).find(card=>card.rawName==='mini4a');
assert(ownCard?.amount>0,'The fixture must own Mutated Mush');
const evaluate=character=>c.PrayerMath.getSkillExpMulti('cooking',character,parsed.characters,parsed.account,c.PrayerMath.getMaxDamage(character,parsed.characters,parsed.account));
const row=(exp,name)=>exp.breakdown.find(value=>value.name===name).value;
assert.equal(row(evaluate({...original,cards:{equippedCards:[]}}),'Cooking EXP cards'),0,'An owned Mutated Mush does not buff an unequipped character');
assert(row(evaluate({...original,cards:{equippedCards:[ownCard]}}),'Cooking EXP cards')>0,'The equipped Mutated Mush supplies its EXP bonus');
const syntheticChow={name:'APOCALYPSE_CHOW',level:10,funcX:'add',x1:2,x2:0,funcY:'add',y1:1,y2:0};
const chowCharacter={...original,flatTalents:[...original.flatTalents.filter(t=>t.name!==syntheticChow.name),syntheticChow],chow:{finished:[80]}};
assert.equal(row(evaluate(chowCharacter),'Apocalypse Chow'),2,'Chow caps the map count at the talent’s second value');

assert.equal(JSON.stringify(raw),before,'Do not mutate imported save');
c.onmessage({data:{}});assert(result.missing);
console.log('Cooking EXP: account-wide coverage, 46 cap/breakpoint/soft-cap guides, saved caps, Chef box contribution, roster ranges, maxed filtering, reconciliation and immutability passed.');
