import {items, totems} from './vendor/idleon-toolbox/data/website-data';
import {parseData} from './vendor/idleon-toolbox/parsers/index';
import {getPlayerAnvil, getAnvilProductCatalog, calcAnvilExp} from './vendor/idleon-toolbox/parsers/world-1/anvil';
import {getChargeRate, getMaxCharge} from './vendor/idleon-toolbox/parsers/world-3/worship';
import {getCardLevel} from './vendor/idleon-toolbox/parsers/cards';
import {getMenagerieBonus} from './vendor/idleon-toolbox/parsers/world-7/menagerie';
import {getArmorSetBonus} from './vendor/idleon-toolbox/parsers/world-3/armorSmithy';
import {getArcadeBonus} from './vendor/idleon-toolbox/parsers/world-2/arcade';
import {getUpgradeVaultBonus} from './vendor/idleon-toolbox/parsers/misc/upgradeVault';
import {getAllBaseSkillEff,getAllEff} from './vendor/idleon-toolbox/parsers/efficiency';
import {getMaxDamage} from './vendor/idleon-toolbox/parsers/damage';
import {getTalentBonus,getMaestroHand,mainStatMap} from './vendor/idleon-toolbox/parsers/talents';
import {getStatsFromGear,calculateItemTotalAmount} from './vendor/idleon-toolbox/parsers/items';
import {getObolsBonus} from './vendor/idleon-toolbox/parsers/obols';
import {getBubbleBonus} from './vendor/idleon-toolbox/parsers/world-2/alchemy';
import {getStatueBonus} from './vendor/idleon-toolbox/parsers/world-1/statues';
import {getStampsBonusByEffect} from './vendor/idleon-toolbox/parsers/world-1/stamps';
import {getStarSignBonus} from './vendor/idleon-toolbox/parsers/starSigns';
import {getPostOfficeBonus} from './vendor/idleon-toolbox/parsers/world-3/postoffice';
import {getFoodBonus,isMasteryBonusUnlocked} from './vendor/idleon-toolbox/parsers/misc';
import {getAtomBonus} from './vendor/idleon-toolbox/parsers/world-3/atomCollider';
import {lavaLog} from './vendor/idleon-toolbox/utility/helpers';

const read=(value:any)=>{
 if(typeof value!=='string')return value;
 try{return JSON.parse(value);}catch{return null;}
};
const number=(value:any)=>{
 if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')return null;
 const n=Number(value);
 return Number.isFinite(n)?n:null;
};
const positive=(value:any)=>{
 const n=number(value);
 return n!==null&&n>=0?n:null;
};
const requiredPresent=(data:any,keys:string[])=>keys.every(key=>read(data[key])!=null);

export function forecastForge(ore:number,progress:number,oreCost:number,oreCooldown:number,level:number,godshard:number,menagerie:number,brimstone:boolean,oilType:string,oilAmount:number,oilCooldown:number,oilQuantity:number,bribe:number,autoRefill=false){
 const cycles=Math.floor(ore/oreCost);
 if(cycles===0)return {batches:0,nextBar:null,refill:autoRefill?null:0};
 // Auto-refill is checked after a batch completes, when at most one batch remains.
 const refillCycles=autoRefill?Math.max(1,Math.ceil(ore/oreCost)-1):cycles;
 // The client keeps Forge interval progress in cooldown units, with 4 × ForgeSpeeed per second.
 const base=Math.round((100+5*level+30*godshard)*(1+menagerie/100))/100*(brimstone?1.5:1);
 const oilSpeed=oilType==='SpeedForge'&&oilQuantity>0?1+oilAmount/100:1;
 const burn=oilCooldown*(1-bribe/100)/100;
 const boostedCycles=oilSpeed===1?0:burn>0?Math.min(refillCycles,Math.ceil(oilQuantity/burn)):refillCycles;
 const left=Math.max(0,refillCycles*oreCooldown-progress);
 const boosted=Math.min(left,Math.max(0,boostedCycles*oreCooldown-progress));
 return {batches:cycles,nextBar:Math.max(0,oreCooldown-progress)/(base*oilSpeed),refill:boosted/(base*oilSpeed)+(left-boosted)/base};
}

function forgePlan(data:any,account:any){
 const levels=read(data.FurnaceLevels??data.ForgeLV),gems=read(data.GemItemsPurchased),progress=read(data.ForgeIntervalProgress??data.ForgeIntProg);
 const order=read(data.ForgeItemOrder),counts=read(data.ForgeItemQuantity??data.ForgeItemQty);
 const brimstone=positive(gems?.[104]),level=positive(levels?.[2]);
 const bribe=account?.bribes?.[9];
 const autoRefill=positive(read(data.Lab)?.[16]?.[0]);
 const stock=new Map<string,number>();
 const chest=read(data.ChestOrder),quantities=read(data.ChestQuantity);
 if(chest&&quantities)for(const [slot,item] of Object.entries(chest)){
  const amount=positive(quantities[slot]);
  if(typeof item==='string'&&amount!==null)stock.set(item,(stock.get(item)||0)+amount);
 }
 const contextKnown=account&&read(data.Cards0??data.Cards)!=null&&read(data.BribeStatus)!=null;
 const godshard=contextKnown?getCardLevel(account.cards,'Godshard'):null;
 const menagerie=contextKnown?getMenagerieBonus(account,11):null;
 return Array.from({length:16},(_,id)=>{
  const oreId=order?.[3*id],oilId=order?.[3*id+1];
  if(!oreId||oreId==='Blank')return null;
  const ore=items[oreId],oil=items[oilId];
  const oreQty=positive(counts?.[3*id]),oilQty=positive(counts?.[3*id+1]);
  const slotProgress=positive(progress?.[id]);
  const base={orePerBatch:positive(ore?.Amount),storage:chest&&quantities?stock.get(oreId)||0:null,autoRefill:autoRefill===0||autoRefill===1?autoRefill===1:null};
  if(oreQty===null||!base.orePerBatch||!positive(ore?.Cooldown))return base;
  const willAutoRefill=base.autoRefill===true&&base.storage!==null&&base.storage>0;
  if(oreQty<base.orePerBatch)return {...base,batches:0,nextBar:null,refill:willAutoRefill?null:0};
  if([slotProgress,brimstone,level,godshard,menagerie].some(value=>value===null)||!contextKnown||!oilId||oilId!=='Blank'&&(!oil||oilQty===null))return base;
  return {...base,...forecastForge(oreQty,slotProgress!,base.orePerBatch,Number(ore.Cooldown),level!,godshard!,menagerie!,id<brimstone!,oil?.Effect||'',Number(oil?.Amount)||0,Number(oil?.Cooldown)||0,oilQty||0,bribe?.done?Number(bribe.value)||0:0,willAutoRefill)};
 });
}

export function anvilProjection(amount:number,progress:number,hammers:number,secondsPerUnit:number,productionPerHour:number,capacity:number){
 const rate=productionPerHour*hammers/secondsPerUnit;
 return {rate,timeToCapacity:rate>0?Math.max(0,capacity-amount-progress/secondsPerUnit)*3600/rate:null};
}

function anvilPlan(data:any,names:string[],account:any,characters:any[]){
 const ids=new Set([...names.map((_,id)=>id),...Object.keys(data).flatMap(key=>/^AnvilPA_(\d+)$/.test(key)?[Number(key.slice(8))]:[])]);
 const catalog=getAnvilProductCatalog();
 return Array.from(ids).sort((a,b)=>a-b).map(id=>{
  const queue=read(data[`AnvilPA_${id}`]),points=read(data[`AnvilPAstats_${id}`]),rawHammers=read(data[`AnvilPAselect_${id}`]);
  const selections=Array.isArray(rawHammers)?rawHammers:rawHammers===null||rawHammers===undefined?null:[rawHammers];
  const level=positive(read(data[`Lv0_${id}`])?.[2]);
  const character=characters.find(row=>row.playerId===id);
  let stats:any=null,exp=null;
  if(character&&points&&requiredPresent(data,[`PVStatList_${id}`,`Lv0_${id}`,`EquipOrder_${id}`,`SL_${id}`])){
   try{
    stats=getPlayerAnvil(character,characters,account).stats;
    exp=number(1+calcAnvilExp(character,characters,account,0,stats.xpPoints)/100);
   }catch{}
  }
  const capacity=positive(stats?.anvilCapacity),production=positive(stats?.anvilSpeed);
  const products=catalog.map((product,id)=>{
   const amount=positive(queue?.[id]?.[0]),progress=positive(queue?.[id]?.[2]);
   const hammers=selections===null?null:selections.filter(slot=>number(slot)===id).length;
   const timing=amount!==null&&progress!==null&&hammers!==null&&capacity!==null&&production!==null?anvilProjection(amount,progress,hammers,product.requiredAmount,production,capacity):null;
   return {item:product.rawName,name:product.displayName,level:product.levelReq,unlocked:level===null?null:level>=product.levelReq,amount,hammers,rate:timing?.rate??null,fullIn:timing?.timeToCapacity??null};
  });
  return {id,name:names[id]||`Character ${id+1}`,level,capacity,exp,available:points&&positive(points[0]),speed:points&&positive(points[4]),xp:points&&positive(points[3]),capacityPoints:points&&positive(points[5]),products};
 });
}

export function worshipReward(wave:number,minimum:number,efficient:number,food:number,set:number,bubba:number,roster:number,arcade:number,vault:number){
 const waveMultiplier=wave===0?0:((5+wave)/10)**2.6;
 const efficiencyBonus=efficient>=minimum?Math.floor(100*(efficient/(10*minimum))**.25):0;
 return Math.floor(5*(1+efficiencyBonus/100)*waveMultiplier*(1+(food+set+bubba)/100)*(1+roster/100)*(1+arcade/100)*(1+vault/100));
}

function worshipEfficiency(ch:any,characters:any[],account:any){
 const level=ch.skillsInfo?.worship?.level;
 const intel=ch.stats?.wisdom;
 if(!Number.isFinite(level)||!Number.isFinite(intel))return null;
 const talents=[...(ch.flatTalents||[]),...(ch.flatStarTalents||[])];
 const talent=(id:number)=>{
  const entry=talents.find(t=>Number(t.skillIndex)===id);
  return entry?getTalentBonus(talents,entry.name):0;
 };
 const skull=ch.tools?.[5]?.rawName!=='Blank'?Number(ch.tools?.[5]?.Weapon_Power)||0:0;
 const bubble=getBubbleBonus(account,'STRONK_TOOLS',false,mainStatMap[ch.class])||0;
 const power=skull*(1+bubble/100)+4+getStatsFromGear(ch,'Worship_Power',account,true).value+getObolsBonus(ch.obols,'Worship_Power')+getStatueBonus(account,16,ch.flatTalents);
 const playerInfo=account?.divinity?.deities?.[2]?.level>0?getMaxDamage(ch,characters,account):{maxHp:1,maxMp:1};
 const po=getPostOfficeBonus(ch.postOffice,'Crate_of_the_Creator',0);
 const right=getMaestroHand(ch,'worship',characters,account,'RIGHT_HAND_OF_ACTION');
 const star=getStarSignBonus(ch,account,'Worship_Efficiency');
 const mastery=isMasteryBonusUnlocked(account.rift,account?.totalSkillsLevels?.worship?.rank,1);
 const atom=getAtomBonus(account,'Helium_-_Talent_Power_Stacker')||0;
 const souls=calculateItemTotalAmount([...(account?.storage?.list||[]),...(ch.inventory||[])],'Soul1',true,true)||0;
 const stamp=getStampsBonusByEffect(account,'Worship_Efficiency',ch);
 const base=getAllBaseSkillEff(ch,account,characters,playerInfo)+stamp+Math.pow(intel+1,.6)*(1+talent(532)/100);
 return positive(10+(Math.pow(power,1.3)+base)*(1+level/200)*(1+(10*talent(445)*Number(mastery)+po+right+star)/100)*getAllEff(ch,characters,account)*(1+talent(476)*(atom+lavaLog(souls))/100));
}

function worshipPlan(data:any,names:string[],account:any,characters:any[]){
 const waves=read(data.TotemInfo)?.[0];
 const ids=new Set([...names.map((_,id)=>id),...Object.keys(data).flatMap(key=>/^PlayerStuff_(\d+)$/.test(key)?[Number(key.slice(12))]:[])]);
 const rosterBonus=Math.max(0,...Array.from(ids).map(id=>{
  const type=number(data[`CharacterClass_${id}`]);
  const levels=read(data[`Lv0_${id}`]);
  return type!==null&&type<6?(Number(levels?.[7])||0)+(Number(levels?.[9])||0)-100:0;
 }));
 return Array.from(ids).sort((a,b)=>a-b).map(id=>{
  const level=positive(read(data[`Lv0_${id}`])?.[9]);
  const charge=positive(read(data[`PlayerStuff_${id}`])?.[0]);
  const ch=characters.find(row=>row.playerId===id);
  const skullId=read(data[`EquipOrder_${id}`])?.[1]?.[5];
  const skull=typeof skullId==='string'&&skullId!=='Blank'?(items[skullId]?.displayName||skullId):null;
  let rate=null,capacity=null,efficiency=null,yields=null;
  if(ch&&level!==null&&skullId&&requiredPresent(data,[`CharacterClass_${id}`,`SL_${id}`])){
   try{rate=positive(getChargeRate(ch,account));capacity=positive(getMaxCharge(ch,account));}catch{}
   try{
    if(skull&&waves&&requiredPresent(data,[`PVStatList_${id}`,`CardEquip_${id}`,`Prayers_${id}`])){
     efficiency=worshipEfficiency(ch,characters,account);
     const food=getFoodBonus({ ...ch,food:ch.food?.filter((item:any)=>Number(item.amount)>0) },account,'WorshipSoulBoosts');
     const set=getArmorSetBonus(account,'DEMENTIA_SET'),bubba=account?.bubba?.bonuses?.soulGain?.bonus||0;
     const arcade=getArcadeBonus(account?.arcade?.shop,24)?.bonus||0,vault=getUpgradeVaultBonus(account?.upgradeVault?.upgrades,50)||0;
     if(efficiency!==null)yields=totems.map((totem,index)=>{
      const wave=positive(waves[index]);
      return {charge:totem.chargeReq,level:totem.skillReq,wave,unlocked:level>=totem.skillReq,reward:wave===null||level<totem.skillReq?null:worshipReward(wave,totem.minEfficiency,efficiency!,food,set,bubba,rosterBonus,arcade,vault)};
     });
    }
   }catch{}
  }
  const fullIn=rate&&capacity!==null&&charge!==null?Math.max(0,(capacity-charge)*3600/rate):null;
  return {id,name:names[id]||`Character ${id+1}`,level,charge,rate,capacity,fullIn,skull,efficiency,yields};
 });
}

export function getWorldProduction(kind:string,raw:any){
 const data=read(raw?.data)||raw||{},names=Array.isArray(raw?.charNames)?raw.charNames:[];
 let account=null,characters=[];
 if(names.length&&read(data.OptLacc??data.OptionsListAccount)!=null){
  try{
   const parsed=parseData({...data,OptLacc:data.OptLacc??data.OptionsListAccount},names,raw.companion,raw.guildData,raw.serverVars||{},raw.accountCreateTime,raw.tournament);
   account=parsed.account;characters=parsed.characters||[];
  }catch{}
 }
 if(kind==='forge')return forgePlan(data,account);
 if(kind==='anvil')return anvilPlan(data,names,account,characters);
 if(kind==='worship')return worshipPlan(data,names,account,characters);
 throw new Error('Unknown production page');
}
