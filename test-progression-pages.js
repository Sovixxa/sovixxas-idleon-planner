'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const file of ['progression-models.js','progression-pages.js','arcade-pages.js','world4.js','world5.js','world6.js','cooking.js','beanstalk.js'])new vm.Script(fs.readFileSync(file,'utf8'),{filename:file});
const b={console:{log(){},warn(){},error(){}},structuredClone};b.self=b;vm.createContext(b);b.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync(f,'utf8'),b));let result;b.postMessage=x=>{result=structuredClone(x);};vm.runInContext(fs.readFileSync('bonus-worker.js','utf8'),b);const save=JSON.parse(fs.readFileSync('../example json.txt','utf8'));b.onmessage({data:save});assert(!result.error,result.error);const g=result.groups;
assert.equal(g.petArena.length,16);assert(g.petArena.every(x=>x.status==='maxed'));
const teams=g.breedingTeams[0];assert(teams.arenaWave>=200);assert.equal(teams.species.length,68);assert.equal(teams.territories.length,26);assert(teams.territories.every(t=>t.unlocked===true));assert.equal(new Set(teams.inventory.map(p=>p.key)).size,teams.inventory.length);assert(teams.inventory.every(p=>p.power>0&&p.gene&&p.location));assert.equal(teams.territories[14].index,14);assert(teams.territories[14].name.includes('Blue Jeans'));
for(const key of ['petArena','shinyPets','upgradeVault','emperorBonuses'])for(const r of g[key]){assert(r.name&&r.effect);assert(!/undefined|NaN|[{}$]/.test(r.effect),key+': '+r.effect);assert(fs.existsSync(r.icon),r.icon);}
assert(g.emperorBonuses.some(x=>x.next&&x.projection.includes('Next kill')));assert(g.emperorBonuses.some(x=>!x.next));
assert.equal(g.tome.length,124);assert(g.tome.some(x=>x.status==='maxed'));assert(g.tome.filter(x=>x.status==='maxed').every(x=>x.bounded));assert(g.tome.every(x=>x.progress>=0&&x.progress<=1));
const slabCatalog=require('./vendor/idleon-toolbox/data/website-data/slab.json');
assert.deepEqual(g.slab.map(x=>x.id),slabCatalog);
assert(g.slab.some(x=>x.status==='missing'));assert(g.slab.some(x=>x.name==='Copper Ore'&&x.status==='maxed'));
for(const [id,name,status] of [['GemP37','Funny 2hr Feather','maxed'],['Quest112','Funny 2hr Slice','maxed'],['EquipmentCape23','Lovely Balloon','missing']]){
 const item=g.slab.find(row=>row.id===id);
 assert.equal(item.name,name);assert.equal(item.status,status);assert(fs.existsSync(item.icon),item.icon);
}
assert(g.slabGreenStacks.length>0);assert(g.slabGreenStacks.some(x=>x.level==='Greenstacked'));assert(g.slabGreenStacks.some(x=>x.level==='Not greenstacked'));assert(g.slabGreenStacks.every(x=>fs.existsSync(x.icon)));
assert.equal(b.ProgressionModels.fmt(9e83),'9.00e83');assert.equal(b.ProgressionModels.fmt(100000000),'100M');assert.equal(b.ProgressionModels.fmt(25000),'25K');
assert.equal(Object.keys(b.ProgressionModels.build(new Map())).length,0);
const models=b.BonusSystems.systems(save),emp=models.get('emperor');for(let kill=0;kill<96;kill++){const clone={...emp,emperorKills:kill};const rows=b.ProgressionModels.build(new Map([['emperor',clone]])).emperorBonuses;assert.equal(rows.filter(x=>x.next).length,1,'exactly one next-kill reward at '+kill);assert.equal(rows.filter(x=>x.second).length,1,'exactly one second-kill reward at '+kill);for(const r of rows){assert.equal(r.levelTwo,r.levelOne+(r.second?1:0));assert(!/undefined|NaN|[{}$]/.test(r.afterTwo));if(!r.second)assert.equal(r.afterTwo,r.afterOne);}}
const shell=fs.readFileSync('index.html','utf8');assert(shell.includes('progression-pages.js'));assert(!shell.includes('id="navRefinery"'));assert(shell.indexOf('id="navUpgradeVault"')>shell.indexOf('<span>Misc</span>'));assert(shell.indexOf('id="navUpgradeVault"')<shell.indexOf('<span>World 1</span>'));
console.log('Progression pages: syntax, worker rows, Tome caps, Slab discovery, 96 Emperor projections, sprites and navigation pass.');

const breedingModels=new Map([['breeding',models.get('breeding')]]),unknown=b.ProgressionModels.build(breedingModels,{});
assert(unknown.petArena.every(r=>r.status==='unknown'&&r.level==='Unknown'));
assert(unknown.shinyPets.every(r=>r.status==='unknown'&&r.pets.every(p=>p.level===null)));
const rawData=structuredClone(save.data||save),breedRaw=typeof rawData.Breeding==='string'?JSON.parse(rawData.Breeding):rawData.Breeding;
breedRaw[22][0]=3;rawData.Breeding=breedRaw;
const boundary=b.ProgressionModels.build(breedingModels,{data:rawData});
assert.equal(boundary.shinyPets.flatMap(g=>g.pets).find(p=>p.id==='mushG').level,1,'At the threshold the client still reports Lv 1');
const group=boundary.shinyPets.find(g=>g.pets.some(p=>p.id==='mushG'));
assert(group.effect.includes('183%'),'Combined shiny speed recalculates from corrected individual levels');
delete breedRaw[22][0];
const incomplete=b.ProgressionModels.build(breedingModels,{data:rawData}).shinyPets.find(g=>g.bonusId===16);
assert.equal(incomplete.status,'unknown');assert(incomplete.effect.includes('incomplete'));
const opts=Array(90).fill(0);opts[89]=15;
const aliasRows=b.ProgressionModels.build(breedingModels,{OptLacc:JSON.stringify(opts)});
assert.equal(aliasRows.petArena.filter(r=>r.status==='maxed').length,5);
console.log('Breeding presentation: unknown arena data, shiny threshold equality, aggregate reconciliation, missing records and option aliases pass.');

const lockedWorld=b.ProgressionModels.build(breedingModels,{Breeding:breedRaw,OptLacc:opts});
assert(lockedWorld.breedingTeams[0].species.filter(p=>p.world===4).every(p=>p.unlocked===false));
assert(lockedWorld.shinyPets.flatMap(g=>g.pets).filter(p=>p.world===4).every(p=>p.unlocked===false));

for(const bad of ['', ' ', 'invalid', -1, 1.5]){
 const invalidOptions=[];invalidOptions[85]=bad;invalidOptions[89]=bad;
 const invalidBreeding=[];invalidBreeding[1]=[bad,bad,bad,bad];
 const result=b.ProgressionModels.build(breedingModels,{Breeding:invalidBreeding,OptLacc:invalidOptions});
 assert(result.petArena.every(r=>r.status==='unknown'));
 assert(result.breedingTeams[0].territories.every(t=>t.unlocked===null));
 assert(result.breedingTeams[0].species.every(p=>p.unlocked===null));
}
for(const partial of [{Pets:[]},{PetsStored:[]},{Pets:'broken',PetsStored:[]}])assert.equal(b.ProgressionModels.build(breedingModels,partial).breedingTeams[0].inventoryKnown,false);
assert.equal(b.ProgressionModels.build(breedingModels,{Pets:[],PetsStored:[]}).breedingTeams[0].inventoryKnown,true);
console.log('Partial-save audit: invalid progress stays unknown and both inventory collections are required.');
