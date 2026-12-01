(function(root){
'use strict';
const parse=v=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{return null;}};
function calculate(raw){
 const data=parse(raw?.data)||raw||{},model=root.CogBoard.decode(data,raw||{});
 const groups={cmp_constructionExp:[],cmp_buildRate:[],cmp_flaggyRate:[]};
 if(!model.available)return groups;
 const result=root.CogOptimizer.evaluate(model),board=model.board;
 const known=!board.some(s=>s.locked===null||(!s.locked&&!s.empty&&!s.statsKnown));
 const row=(id,name,value,unit,group)=>({id,name,value:Number.isFinite(value)?value:null,unit,group,status:Number.isFinite(value)?'active':'unknown'});
 for(const [key,metric,stat,title] of [['cmp_constructionExp','exp','b','Construction EXP'],['cmp_buildRate','build','a','Build rate'],['cmp_flaggyRate','flag','c','Flaggy rate']]){
   const rows=groups[key],missing=!known||board.some(s=>!s.locked&&!s.empty&&s.isPlayer&&s.stats[stat]==null),flagKnown=metric!=='flag'||model.gemFlagKnown;
   rows.push(row('total',title,missing||!flagKnown?null:result.totals[metric],' / hr','Total rate'));
   const buckets=new Map();
   board.forEach((slot,i)=>{
     if(slot.locked||slot.empty||(metric==='exp'&&!slot.isPlayer))return;
     const id=slot.isPlayer?'characters':/^Cog[0-3]/.test(slot.item)?slot.item.slice(0,4):slot.item;
     const bucket=buckets.get(id)||{name:slot.isPlayer?'Characters on the board':(/^Cog[0-3]/.test(slot.item)?['Basic','Decent','Superb','Ultimate'][Number(slot.item[3])]+' cogs':/^CogCry[0-5]$/.test(slot.item)?['Topaz','Ruby','Amethyst','Garnet','Emerald','Bluegem'][Number(slot.item.slice(-1))]+' cogs':/^CogZA/.test(slot.item)?'Yin piece '+(Number(slot.item.slice(-1))+1):slot.item==='CogY'?'Yang cogs':slot.item.replace(/^Cog/,'Cog ')),value:0,known:true};
     bucket.known&&=(!slot.isPlayer||slot.stats[stat]!=null)&&flagKnown;bucket.value+=result.rates[i][metric]||0;buckets.set(id,bucket);
   });
   for(const [id,b] of buckets)rows.push(row(id,b.name,b.known?b.value:null,' / hr','Rate contributions'));
   if(metric==='exp'){
     rows.push(row('board-exp','Board EXP bonus',known?result.totals.rawBonus:null,'%','Bonuses'));
     rows.push(row('tiny-exp','Small cog EXP bonus',model.left.concat(model.right).reduce((n,s)=>n+(Number(s.stats.tinyExp)||0),0),'%','Bonuses'));
   }
   if(metric!=='exp'){const base=board.reduce((n,s)=>n+(!s.locked&&!s.empty?(Number(s.stats[stat])||0):0),0),boosted=result.totals[metric]/(metric==='flag'?model.flagMultiplier:1);rows.push(row('directional','Directional cog boosts',!missing&&base>0?100*(boosted/base-1):base===0?0:null,'%','Bonuses'));}
   if(metric==='flag')rows.push(row('gem-flags','Gem Shop flaggy multiplier',model.gemFlagKnown?model.flagMultiplier:null,'×','Bonuses'));
   if(metric!=='exp')rows.push(row('tiny','Small cog '+(metric==='build'?'build':'flaggy')+' bonus',model.left.concat(model.right).reduce((n,s)=>n+(Number(s.stats[metric==='build'?'tinyBuild':'tinyFlag'])||0),0),'%','Bonuses'));
 }
 return groups;
}
root.ConstructionCompare={calculate};
if(typeof module!=='undefined')module.exports=root.ConstructionCompare;
})(globalThis);
