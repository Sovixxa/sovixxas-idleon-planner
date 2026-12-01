(function(root){
'use strict';
function calculate(raw){
 raw=structuredClone(raw||{});
 const parse=v=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{return null;}};
 const data=parse(raw.data)||raw;
 if(!data.Breeding)return {missing:true};
 if(!data.OptLacc)data.OptLacc=data.OptionsListAccount;
 const {account,characters}=root.DashboardMath.parseData(data,raw.charNames,raw.companion,raw.guildData,raw.serverVars||{},raw.accountCreateTime,raw.tournament);
 const ranges=account.breeding?.eggsPowerRange;
 const hasRanges=Array.isArray(ranges)&&ranges.length===11&&ranges.every(range=>
  Number.isFinite(range?.minPower)&&range.minPower>0&&Number.isFinite(range.maxPower)&&range.maxPower>=range.minPower
 );
 return {...root.DashboardMath.getBreedingExpBonuses(account,characters),eggsPowerRange:hasRanges?ranges:null};
}
root.BreedingExpBonusesModel={calculate};
})(globalThis);
