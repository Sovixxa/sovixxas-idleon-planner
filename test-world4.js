const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{decode,researchMastery}=require('./world4');const ctx={window:{}};vm.runInNewContext(fs.readFileSync('world4-data.js','utf8'),ctx);const c=ctx.window.WORLD4_CATALOG;
assert.equal(decode('cooking',{Meals:'[[5,0]]'},c)[0].value,5);assert.equal(decode('cooking',{},c)[0].value,null);
assert.equal(decode('rift',{Rift:[39]},c).filter(r=>r.value===1).length,7);assert.equal(decode('rift',{Rift:[40]},c).filter(r=>r.value===1).length,8);assert.equal(decode('rift',{},c)[0].value,null);
const pets=decode('breeding',{Pets:[['mushG',0,100],['Blank',0,0]],PetsStored:JSON.stringify([['frogG',2,200]])},c);assert.equal(pets.length,2);assert.equal(pets[0].name,'Green Mushroom');assert.equal(pets[1].ability,'Forager');assert.equal(pets[1].value,200);
for(let i=0;i<c.MealINFO.length;i++)assert(fs.existsSync('assets/CookingM'+i+'.png'));
console.log('World 4: meal levels and icons, Rift thresholds, pet records and missing saves OK');

assert.equal(decode('breeding',{Pets:[['none',0,10],['mushG',0,'invalid'],['mushG',0,null],['mushG',0,Infinity]]},c).length,0,'Empty and invalid pet records are excluded');

const masteryModel=require('./research-mastery-model');
const thresholds=[150,200,300,400,500,750,1000];
for(const [index,level] of thresholds.entries()){
  assert.equal(masteryModel.evaluate(15,level-1).tiers.filter(tier=>tier.unlocked).length,index);
  assert.equal(masteryModel.evaluate(15,level).tiers.filter(tier=>tier.unlocked).length,index+1);
}
const researchLevels=level=>Array.from({length:21},(_,index)=>index===20?level:0);
const save={Rift:'[15]',...Object.fromEntries(Array.from({length:11},(_,id)=>[`Lv0_${id}`,JSON.stringify(researchLevels(91))]))};
assert.equal(researchMastery(save).combinedLevel,1001);
assert.equal(researchMastery(save).tiers.filter(tier=>tier.unlocked).length,7);
assert.equal(researchMastery({...save,Rift:[14]}).tiers.filter(tier=>tier.unlocked).length,0);
assert.equal(researchMastery({...save,Lv0_10:'[]'}).tiers[0].unlocked,null);
assert.equal(researchMastery(save,{charNames:['First','Second']}).combinedLevel,182);
assert.equal(researchMastery({}).tiers[0].unlocked,null);

const engine={console,structuredClone};
vm.runInNewContext(fs.readFileSync('prayer-math-engine.js','utf8'),engine);
const research=Array.from({length:19},()=>[]);
research[2]=[1];
research[5]=[0,0,0,0];
for(const threshold of [149,150,200,300,400,500,750,1000]){
  const characters=[{skillsInfo:{research:{level:threshold}}}];
  const getPlan=rift=>engine.PrayerMath.getResearchPlanningState(research,{rift:{currentRift:rift},accountOptions:[]},characters);
  const locked=getPlan(14),active=getPlan(15);
  const additive=threshold>=400?.25:threshold>=150?.10:0;
  const multiplier=threshold>=750?1.10:1;
  const baselineAdditiveFactor=locked.researchEXPmultiBreakdown.categories[1].sources.find(source=>source.name==='(1 + total additive % / 100)').value;
  assert.equal(active.gridPTSearned-locked.gridPTSearned,Number(threshold>=300)+Number(threshold>=500));
  assert.equal(active.minRoll-locked.minRoll,Number(threshold>=200));
  assert.equal(active.maxRoll-locked.maxRoll,Number(threshold>=1000));
  const expectedEXP=locked.researchEXPmulti*(1+additive/baselineAdditiveFactor)*multiplier;
  assert(Math.abs(active.researchEXPmulti-expectedEXP)<1e-10);
  assert(Math.abs(active.researchEXPrateTOT-4*active.researchEXPmulti)<1e-10);
}
console.log('Research Skill Mastery: all seven thresholds, full and partial rosters, Rift gate, and shared planner effects pass.');
