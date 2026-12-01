'use strict';
importScripts('prayer-math-engine.js');

onmessage=({data:raw})=>{
 try{
  const data=raw.data;
  const options=data.OptLacc??data.OptionsListAccount;
  if(!options||!raw.charNames?.length)throw Error('Saved account bonuses are unavailable.');
  const {account}=PrayerMath.parseData({...data,OptLacc:options},raw.charNames,raw.companion,raw.guildData,raw.serverVars||{},raw.accountCreateTime,raw.tournament);
  if(!Array.isArray(account.printer))throw Error('Saved account bonuses are unavailable.');
  const outputs=account.printer.map(slots=>(slots||[])
   .filter(slot=>slot.active&&slot.item&&slot.item!=='Blank'&&Number(slot.value)>0)
   .map(slot=>Number.isFinite(slot.boostedValue)?Math.round(.1+slot.boostedValue):null));
  postMessage({outputs});
 }catch(error){postMessage({error:error.message});}
};
