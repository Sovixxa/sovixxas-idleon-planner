(function(root){'use strict';const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return v;}}return v;},num=v=>Number.isFinite(Number(v))?Number(v):0,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('{','').replaceAll('}','').replaceAll('|',' / ').replace(/\s+/g,' ').trim(),fmt=v=>num(v).toLocaleString();let tabs={guilds:'bonuses',tasks:'tasks',events:'cards'},page=0;
// TaskZZ indices are data categories, not world numbers (client save writer).
const knownNumber=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
function guild(data,c=root.ACCOUNT_CATALOG){
 const g=parse(data.Guild)||[],levels=parse(g[0])||[];
 const tasks=g.slice(1).map((entry,slot)=>{entry=parse(entry)||[];const id=knownNumber(entry[0]),r=id==null?null:c.GuildGPtasks[id];if(!r)return null;const progress=knownNumber(entry[2]),claimed=num(entry[1])>0;return{id,slot,name:pretty(r[0]),target:num(r[1]),gp:num(r[2]),progress,claimed,completed:claimed||progress!=null&&progress>=num(r[1])};}).filter(Boolean);
 return{available:g.length>0,gp:null,bonuses:c.GuildBonuses.map((r,id)=>{const level=knownNumber(levels[id]),amount=level==null?null:r[6]==='decay'?level*num(r[4])/(level+num(r[5])):r[6]==='add'?level*num(r[4]):null;const bonus=id===9&&amount!=null?100-amount:amount;return{id,name:pretty(r[0]),description:pretty(String(r[3]).replace(/[{}]/g,bonus==null?'—':Number(bonus.toFixed(2)).toLocaleString()).replaceAll(']',level==null?'—':fmt(level+10))),level,max:num(r[7]),base:num(r[4]),cost:num(r[10])};}),tasks};
}
const meritNames=[['Shared Inventory Bags','Monster Respawn','Lowest Character EXP','Goblet of Hemoglobin','Boss Key Drops','Amarok Recipes','Miniboss Talent Drops'],['Obol Drops','Monster Respawn','Family AFK Gains','Convert Better, Darnit','Boss Gem Drops','Efaunt Recipes','Miniboss Talent Drops','Arcade Ball Rate'],['Build & Food Slots','Monster Respawn','Library Book Levels','Telekinetic Storage','Printer Sample Size','Chizoar Recipes','Refinery Salt Costs','Miniboss Talent Drops'],['Daily Crystal Monsters','Monster Respawn','Breeding Egg Capacity','Spice Spillage','Lab Connection Range','Troll Recipes','No Bubble Left Behind'],['Elite Talent Points','Monster Respawn','Sailing Loot Capacity','Stat Overload','World 5 Skill EXP','Kattle Recipes','Atom Upgrade Costs'],['Master Talent Points','Monster Respawn','Farming EXP & Plots','Sneaking Jade Gain','Summoning Winner Bonuses','Emperor Recipes'],['Spelunking Power','Monster Respawn','Spelunking Stamina','Research Points','Minehead Currency','Nautilus Recipes']];
function meritDescription(r,level){const text=String(r[0]+' '+(r[1]==='Descline2'?'':r[1]));if(text.includes('}')){const choices=String(r[9]).split('|').filter(x=>x!=='SoldOut'),unlocked=level==null?'Unknown':level===0?'None':choices.slice(0,level).join(', ');return text.startsWith('Unlocks_recipe')?`Unlocked recipes: ${unlocked}.`:`Shared inventory bags: ${unlocked}. Requires the bag on your first character.`;}return pretty(text.replaceAll('{',level==null?'Unknown':String(Number((level*num(r[11])).toFixed(2)))));}
const unlockPointRequirement=index=>9*index+2*Math.max(0,index-5)+7*Math.max(0,index-12)+11*Math.max(0,index-20)+1;
const unlockColumnThresholds=[0,7,22,60,90,106,119];
function craftingUnlocks(defs,saved,taskPoints,anvilTabs){
 const columns=defs.map((nodes,id)=>({id,nodes:nodes.map((rewards,index)=>{
  const flag=knownNumber(parse(saved?.[id])?.[index]);
  return {id:index,unlocked:flag===0||flag===1?flag===1:null,rewards:rewards.map(([item,amount,recipe])=>({item,amount:num(amount),recipe:num(recipe)}))};
 })}));
 const nodes=columns.flatMap(column=>column.nodes);
 const unlocked=nodes.length&&nodes.every(node=>node.unlocked!==null)?nodes.filter(node=>node.unlocked).length:null;
 let earned=null;
 if(taskPoints!==null){
  earned=0;
  while(earned<1499&&unlockPointRequirement(earned+1)<=taskPoints)earned++;
 }
 const available=earned!==null&&unlocked!==null?Math.max(0,earned-unlocked):null;
 for(const column of columns){
  const threshold=unlockColumnThresholds[column.id];
  column.requiredUnlocks=unlocked===null?null:Math.max(0,threshold-unlocked);
  column.requiredAnvil=column.id+1;
  column.open=column.id===0?true:column.requiredUnlocks===null||anvilTabs===null?null:column.requiredUnlocks===0&&anvilTabs>=column.requiredAnvil;
 }
 return {columns,taskPoints,unlocked,available,anvilTabs,next:earned===null?null:unlockPointRequirement(earned+1)};
}

function taskModel(data,c=root.ACCOUNT_CATALOG){
 const achievements=parse(data.AchieveReg)||[];
 const taskData=parse(data.Tasks);
 const [progress,tiers,merits,unlocks,balances,selected]=Array.from({length:6},(_,index)=>parse(data[`TaskZZ${index}`]??taskData?.[index])||[]);
 const worlds=Array.from({length:7},(_,id)=>{
  const savedProgress=parse(progress[id])||[],savedTiers=parse(tiers[id])||[],savedMerits=parse(merits[id])||[];
  const defs=c.TaskDescriptions[id]||[],shop=c.TaskShopDesc[id]||[];
  const meritBalance=knownNumber(balances[id+1]);
  const selection=knownNumber(selected[id]);
  const dailyId=selection!==null&&Number.isInteger(selection)&&selection>=0?8+selection:null;
  const tasks=defs.map((r,i)=>{
   if(/^(Undisclosed_Task|Nope|Nuh_uh)$/.test(r[0])||id===6&&i>=4)return null;
   const daily=i>=8,level=daily?null:knownNumber(savedTiers[i]),current=daily?null:knownNumber(savedProgress[i]);
   const thresholds=r.slice(i===7?4:5).filter(v=>knownNumber(v)!=null);
   const target=daily?knownNumber(r[5]):level==null?null:knownNumber(thresholds[Math.min(level,thresholds.length-1)]);
   const description=String(r[1]).replaceAll('{',target==null?'—':fmt(target)).replaceAll('}',String(r[2]||'').split('|')[Math.min(level??0,String(r[2]||'').split('|').length-1)]||'');
   return{id:i,name:pretty(r[0]),description:pretty(description),level,progress:current,tiers:thresholds,target,max:daily?null:thresholds.length,daily,complete:!daily&&level!=null&&level>=thresholds.length};
  }).filter(Boolean);
  const objective=id<4&&dailyId!==null?tasks.find(task=>task.id===dailyId):null;
  const flag=knownNumber(savedTiers[8]),dailyProgress=knownNumber(savedProgress[8]);
  const claim=flag===1?true:flag===0?false:null;
  const dailyTask=objective?{...objective,progress:dailyProgress,claimed:claim,
   claimable:claim===null||objective.target===null||dailyProgress===null?null:!claim&&dailyProgress>=objective.target}:null;
  return{id,name:'World '+(id+1),tasks,dailyTask,meritBalance,shop:shop.map((r,i)=>{
   if(r[0]==='IDK_YET'||id===6&&i>=5)return null;
   const level=knownNumber(savedMerits[i]),max=num(r[5]),cost=knownNumber(r[6]);
   const requirementId=num(r[2])===0?null:num(r[3]);
   const requiredTier=requirementId===null||level===null?null:num(r[4])+level;
   const savedTier=requirementId===null?null:knownNumber(savedTiers[requirementId]);
   const requirementMet=requirementId===null?true:savedTier===null||requiredTier===null?null:savedTier>=requiredTier;
   const affordable=level===null||meritBalance===null||cost===null||requirementMet===null?null:level<max&&meritBalance>=cost&&requirementMet;
   return{id:i,name:meritNames[id]?.[i]||`Merit upgrade ${i+1}`,description:meritDescription(r,level),level,max,icon:r[10],cost,affordable,
    requirement:requirementId===null?null:{name:pretty(defs[requirementId]?.[0]||`Task ${requirementId+1}`),tier:requiredTier,met:requirementMet}};
  }).filter(Boolean)};
 });
 return{worlds,crafting:craftingUnlocks(c.TaskUnlocks||[],unlocks,knownNumber(balances[0]),knownNumber(data.CYAnvilTabsOwned??parse(data.CurrenciesOwned)?.AnvilTabsOwned)),
  achievements:c.RegAchieves.map((r,id)=>({id,world:Math.floor(id/70),order:(c.AchieveOrderingz?.[Math.floor(id/70)]||[]).indexOf(id%70),name:pretty(r[0]),description:pretty(r[2]),reward:pretty(r[3]),complete:knownNumber(achievements[id])==null?null:num(achievements[id])!==0})).filter(x=>!/^FILLER|^IDK_YET/i.test(x.name)).sort((a,b)=>a.world-b.world||(a.order<0?a.id:a.order)-(b.order<0?b.id:b.order))};
}
function events(data){const cards=(root.CardsPage?.model(data)?.all||[]).filter(card=>card.group===12).map(card=>({...card,effect:card.bonusText}));const seasonal=/event|anniversary|falloween|summer|spring|snow|frost|lovely|chocolate|gingerbread|egg|gold/i,tags=(root.GALLERY_CATALOG?.nametags||[]).filter(x=>seasonal.test(x.name)),trophies=(root.GALLERY_CATALOG?.trophies||[]).filter(x=>seasonal.test(x.name));return{cards,tags,trophies};}
function render(host,kind,data,rawRoot={}){const c=root.ACCOUNT_CATALOG;if(kind==='guilds')renderGuild(host,guild(data,c));else if(kind==='tasks')renderTasks(host,taskModel(data,c));else renderEvents(host,events(data));}
function shell(host,title,copy,summary,nav,body){const current=title==='Guilds'?tabs.guilds:title.startsWith('Tasks')?tabs.tasks:tabs.events;host.innerHTML=`<div class="account-page-summary"><span>${esc(summary)}</span></div><nav class="skill-tabs">${nav.map(([id,n])=>`<button class="skill-tab${current===id?' active':''}" data-ap-tab="${id}">${n}</button>`).join('')}</nav>${body}`;}
function guildIcon(kind){const paths={gift:'M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C5 8 5 2 8 3c3 0 4 5 4 5s1-5 4-5c3-1 3 5-4 5',stats:'M5 20V12h3v8 M11 20V7h3v13 M17 20V3h3v17',bag:'M6 9h12l2 12H4L6 9z M8 9V6a4 4 0 0 1 8 0v3',sword:'M4 20l5-5 M5 12l7 7 M8 15L18 3h3v3L11 18',moon:'M20 15A9 9 0 1 1 9 3a8 8 0 0 0 11 12',hammer:'M4 21l9-9 M10 4l5-2 7 7-5 5-7-10z',tool:'M4 20l12-12 M3 5c6-4 11-3 17 3 M13 3l5 7',coin:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9 M12 6v12',people:'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M2 21v-3a6 6 0 0 1 12 0v3 M16 5a3 3 0 0 1 0 6 M17 15a5 5 0 0 1 5 5',star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',card:'M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4',gem:'M3 9l4-6h10l4 6-9 13L3 9z M3 9h18 M7 3l5 19 5-19',pan:'M3 11h13v3a6 6 0 0 1-12 0v-3 M16 11l6-3 M7 7V3 M12 7V3',dice:'M4 4h16v16H4z M8 8h.01 M16 8h.01 M12 12h.01 M8 16h.01 M16 16h.01',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',check:'M4 12l5 5L20 6',flag:'M5 22V3h14l-3 4 3 4H5'};return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[kind]||paths.flag}"/></svg>`;}
function renderGuild(host,m){const icons=['gift','stats','bag','sword','moon','hammer','tool','moon','coin','people','gem','star','card','gem','pan','dice','stats','clock'],taskIcons={0:'sword',1:'flag',2:'flag',3:'sword',4:'clock',5:'people',6:'tool',7:'bag',8:'flag',9:'flag',10:'sword',11:'tool',12:'card',13:'tool',14:'tool',15:'people',21:'card',22:'gem',23:'sword',24:'people'};
const paint=()=>{const body=tabs.guilds==='bonuses'?`<div class="guild-bonus-grid">${m.bonuses.map(x=>{const maxed=x.max>0&&x.level>=x.max;return `<article class="guild-bonus ${maxed?'is-maxed':''}"><header><span class="guild-icon">${guildIcon(icons[x.id])}</span><div><h3>${esc(x.name)}</h3><span>${x.level==null?'Level unknown':`Lv ${fmt(x.level)}${x.max?' / '+fmt(x.max):''}`}</span></div>${maxed?'<small>MAX</small>':''}</header><p>${esc(x.description)}</p>${x.max?`<div class="guild-meter" aria-hidden="true"><i style="width:${Math.min(100,100*(x.level||0)/x.max)}%"></i></div>`:''}</article>`;}).join('')}</div>`:`<div class="guild-task-list">${m.tasks.map(x=>`<article class="guild-task ${x.completed?'is-done':''}"><span class="guild-icon">${guildIcon(taskIcons[x.id])}</span><div class="guild-task-copy"><h3>${esc(x.name)}</h3><span>${x.claimed?'Claimed':x.completed?'Ready to claim':x.progress==null?'Progress unknown':`${fmt(x.progress)} / ${fmt(x.target)}`}</span>${!x.claimed?`<div class="guild-meter" aria-hidden="true"><i style="width:${Math.min(100,100*(x.progress||0)/Math.max(1,x.target))}%"></i></div>`:''}</div><strong>+${fmt(x.gp)} <small>GP</small></strong>${x.claimed?`<span class="guild-task-check">${guildIcon('check')}</span>`:''}</article>`).join('')}</div>`;shell(host,'Guilds','',m.available?`${m.bonuses.filter(x=>x.max>0&&x.level>=x.max).length} maxed bonuses / ${m.tasks.filter(x=>x.completed).length}/${m.tasks.length} tasks complete`:'Guild save data unavailable',[['bonuses','Bonuses'],['tasks','Tasks']],body);host.querySelectorAll('[data-ap-tab]').forEach(b=>b.onclick=()=>{tabs.guilds=b.dataset.apTab;paint();});};paint();}
function renderMerits(world){
 const balance=world.meritBalance===null?'Merit balance unknown':`${fmt(world.meritBalance)} merits available`;
 return `<div class="task-section-title"><h3>World ${world.id+1} Merit Shop</h3><span>${balance}</span></div><div class="merit-grid">${world.shop.map(upgrade=>{
  const {name,icon,level,max,cost,requirement,affordable,description}=upgrade;
  const maxed=level!==null&&max>0&&level>=max;
  const status=maxed?'Maxed':requirement?.met===false?`Needs ${requirement.name}, tier ${fmt(requirement.tier)}`:requirement?.met===null?'Task requirement unknown':affordable===true?'Affordable':affordable===false&&world.meritBalance<cost?`${fmt(cost-world.meritBalance)} merits short`:'Affordability unknown';
  return `<article class="merit-upgrade"><header><span class="merit-art"><img src="assets/${esc(icon)}.png" alt="" loading="lazy"></span><div><h3>${esc(name)}</h3><span>${level===null?'Level unknown':`Level ${level} / ${max}`}</span></div></header><p>${esc(description)}</p><footer class="merit-upgrade-cost"><strong>${maxed?'Maxed':cost===null?'Cost unknown':`${fmt(cost)} merits`}</strong>${maxed?'':`<span>${esc(status)}</span>`}</footer><div class="guild-meter" aria-hidden="true"><i style="width:${Math.min(100,100*(level||0)/Math.max(1,max))}%"></i></div></article>`;
 }).join('')||'<p>No merit upgrades in this world.</p>'}</div>`;
}

function renderDailyTask(world){
 const task=world.dailyTask;
 if(world.id>=4)return '';
 if(!task)return '<section class="saved-daily-task"><h3>Daily task</h3><p>The selected task is unavailable in this save.</p></section>';
 const status=task.claimed?'Claimed':task.claimable?'Ready to claim':task.claimed===null?'Claim status unknown':'In progress';
 const progress=task.progress===null||task.target===null?'Progress unavailable':`${fmt(task.progress)} / ${fmt(task.target)}`;
 const ratio=task.progress===null||!task.target?null:Math.max(0,Math.min(100,100*task.progress/task.target));
 return `<section class="saved-daily-task"><div class="task-section-title"><h3>Saved daily task</h3><span>${status}</span></div><strong>${esc(task.name)}</strong><p>${esc(task.description)}</p><div class="task-progress">${ratio===null?'':`<div class="guild-meter" aria-hidden="true"><i style="width:${ratio}%"></i></div>`}<span>${progress}</span></div></section>`;
}

function renderCrafting(model,columnIndex){
 const column=model.columns[columnIndex];
 const metric=(label,value)=>`<div><dt>${label}</dt><dd>${value===null?'Unknown':fmt(value)}</dd></div>`;
 const columns=model.columns.map(col=>`<button type="button" data-craft-column="${col.id}" class="${col.id===columnIndex?'active':''}" aria-pressed="${col.id===columnIndex}">Column ${col.id+1}</button>`).join('');
 const nameOf=reward=>reward.item==='PremiumGem'?`${fmt(reward.amount)} Gems`:pretty(root.ITEM_NAMES?.[reward.item]||reward.item);
 const gate=column?.open===false?`<p class="task-catalog-note">${column.requiredUnlocks>0?`${fmt(column.requiredUnlocks)} more unlocks needed. `:''}Requires Anvil Tab ${column.requiredAnvil}.</p>`:'';
 return `<dl class="task-crafting-metrics">${metric('Task points',model.taskPoints)}${metric('Next unlock at',model.next)}${metric('Unlocks available',model.available)}${metric('Nodes unlocked',model.unlocked)}</dl><nav class="task-worlds" aria-label="Crafting unlock column">${columns}</nav>${gate}<div class="task-row-grid">${column?.nodes.map(node=>{
  const names=node.rewards.map(nameOf);
  const state=node.unlocked?'Unlocked':node.unlocked===null||column.open===null?'Unknown':!column.open?'Column locked':model.available===null?'Unlock balance unknown':model.available>0?'Available':'Needs an unlock';
  return `<article class="task-row ${node.unlocked?'is-complete':''}"><span class="task-symbol">${guildIcon(node.unlocked?'check':'hammer')}</span><div class="task-copy"><header><h3>${esc(names[0]||'Crafting unlock')}</h3><span class="task-state">${state}</span></header>${names.length>1?`<p>${esc(names.slice(1).join(' · '))}</p>`:''}</div></article>`;
 }).join('')||'<p>Crafting unlock data is unavailable.</p>'}</div>`;
}

function renderTasks(host,m){let world=0,query='',achievementFilter='all',achievementWorld=0,craftColumn=0;const iconFor=x=>/chop|mine|fish|catch/i.test(x.name+' '+x.description)?'tool':/defeat|kill|monster|boss/i.test(x.description)?'sword':/craft/i.test(x.description)?'hammer':/card/i.test(x.description)?'card':/afk|hour/i.test(x.description)?'clock':/friend|guild/i.test(x.description)?'people':'flag';
const paint=()=>{const worldNav=`<nav class="task-worlds" aria-label="Task world">${m.worlds.map(x=>`<button type="button" data-task-world="${x.id}" class="${world===x.id?'active':''}" aria-pressed="${world===x.id}">World ${x.id+1}</button>`).join('')}</nav>`;let body;
const taskRow=(x,kind='task')=>{const done=x.complete||kind==='merit'&&x.max>0&&x.level>=x.max,ratio=x.max?Math.min(100,100*(x.level||0)/x.max):0;return `<article class="task-row ${done?'is-complete':''}" data-task-search="${esc((x.name+' '+x.description).toLowerCase())}"><span class="task-symbol">${guildIcon(done?'check':iconFor(x))}</span><div class="task-copy"><header><h3>${esc(x.name)}</h3>${!x.daily?`<span class="task-state ${done?'done':''}">${done?'Complete':x.level==null?'Unknown':`${kind==='merit'?'Level':'Tier'} ${x.level} / ${x.max}`}</span>`:''}</header><p>${esc(x.description)}</p>${!x.daily&&!done&&x.level!=null?`<div class="task-progress"><div class="guild-meter" aria-hidden="true"><i style="width:${ratio}%"></i></div>${x.progress!=null?`<span title="${fmt(x.progress)} saved">${Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(x.progress)}${x.target!=null?' / '+Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(x.target):''}</span>`:''}</div>`:''}</div></article>`;};
if(tabs.tasks==='achievements'){const size=24,filtered=m.achievements.filter(x=>x.world===achievementWorld&&(achievementFilter==='all'||(achievementFilter==='complete'?x.complete===true:x.complete===false))&&`${x.name} ${x.description} ${x.reward}`.toLowerCase().includes(query.toLowerCase().trim())),pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages-1);const shown=filtered.slice(page*size,page*size+size);body=`<nav class="task-worlds" aria-label="Achievement world">${m.worlds.map(w=>`<button type="button" data-achievement-world="${w.id}" class="${achievementWorld===w.id?'active':''}" aria-pressed="${achievementWorld===w.id}">World ${w.id+1}</button>`).join('')}</nav><div class="achievement-tools"><label class="achievement-search"><span class="sr-only">Search achievements</span><input id="achievementSearch" type="search" placeholder="Search achievements or rewards" value="${esc(query)}" aria-label="Search achievements or rewards"></label><div class="achievement-filters" aria-label="Completion filter">${[['all','All'],['incomplete','Incomplete'],['complete','Complete']].map(([id,label])=>`<button type="button" data-achievement-filter="${id}" class="${achievementFilter===id?'active':''}" aria-pressed="${achievementFilter===id}">${label}</button>`).join('')}</div><span class="achievement-count">${filtered.length} results</span></div><div class="achievement-list">${shown.map(x=>{const steam=/STEAM EXCLUSIVE/i.test(x.reward),reward=x.reward.replace(/STEAM EXCLUSIVE/gi,'').replace(/&\s*\*/g,' | ').replace(/[&*]/g,' ').replace(/^\s*\|\s*/,'').replace(/\s+/g,' ').trim();return `<article class="achievement-item ${x.complete?'is-earned':''}"><span class="achievement-mark" title="${x.complete==null?'Status unknown':x.complete?'Complete':'Incomplete'}" aria-label="${x.complete==null?'Status unknown':x.complete?'Complete':'Incomplete'}">${guildIcon(x.complete?'check':'star')}</span><div><h3>${esc(x.name)}</h3><p>${esc(x.description)}</p>${reward?`<div class="achievement-reward"><span class="reward-icon">${guildIcon('gift')}</span><span>${esc(reward)}</span>${steam?'<small>Steam only</small>':''}</div>`:''}</div></article>`;}).join('')||'<p class="achievement-empty">No achievements match these filters.</p>'}</div><div class="achievement-pager"><span>${filtered.length?`${page*size+1}-${Math.min(filtered.length,(page+1)*size)} of ${filtered.length}`:'0 results'}</span><div><button type="button" id="apPrev" ${page===0?'disabled':''}>Previous</button><span>${page+1} / ${pages}</span><button type="button" id="apNext" ${page>=pages-1?'disabled':''}>Next</button></div></div>`;
}else if(tabs.tasks==='crafting'){
 body=renderCrafting(m.crafting,craftColumn);
}else{
 const w=m.worlds[world];
 if(tabs.tasks==='merits')body=worldNav+renderMerits(w);
 else{
  const tiered=w.tasks.filter(x=>!x.daily),daily=w.tasks.filter(x=>x.daily);
  body=worldNav+renderDailyTask(w)+`<div class="task-section-title"><h3>Tiered tasks</h3><span>${tiered.filter(x=>x.complete).length} / ${tiered.length} complete</span></div><div class="task-row-grid">${tiered.map(x=>taskRow(x)).join('')}</div>`;
  if(daily.length)body+=`<details class="daily-task-catalog"><summary><span>Daily task catalog</span><small>${daily.length} tasks</small></summary><div class="task-row-grid">${daily.map(x=>taskRow(x)).join('')}</div></details>`;
 }
}
shell(host,'Tasks / Achievements / Merit Shop','',`${m.achievements.filter(x=>x.complete).length}/${m.achievements.length} achievements`,[['tasks','Tasks'],['achievements','Achievements'],['merits','Merit Shop'],['crafting','Crafting Unlocks']],`<div class="tasks-workspace">${body}</div>`);host.querySelectorAll('[data-ap-tab]').forEach(b=>b.onclick=()=>{tabs.tasks=b.dataset.apTab;paint();});host.querySelectorAll('[data-task-world]').forEach(b=>b.onclick=()=>{world=num(b.dataset.taskWorld);paint();});host.querySelectorAll('[data-craft-column]').forEach(b=>b.onclick=()=>{craftColumn=num(b.dataset.craftColumn);paint();});host.querySelectorAll('[data-achievement-world]').forEach(b=>b.onclick=()=>{achievementWorld=num(b.dataset.achievementWorld);page=0;paint();});host.querySelectorAll('[data-achievement-filter]').forEach(b=>b.onclick=()=>{achievementFilter=b.dataset.achievementFilter;page=0;paint();});host.querySelector('#achievementSearch')?.addEventListener('input',e=>{query=e.target.value;page=0;paint();host.querySelector('#achievementSearch')?.focus({preventScroll:true});});host.querySelector('#apPrev')?.addEventListener('click',()=>{page--;paint();});host.querySelector('#apNext')?.addEventListener('click',()=>{page++;paint();});};paint();}
function renderEvents(host,m){const paint=()=>{const list=tabs.events==='cards'?m.cards:tabs.events==='nametags'?m.tags:m.trophies,body=`<div class="event-collection ${tabs.events==='nametags'?'event-tags':''}">${list.map(x=>`<article class="event-item ${x.owned===false?'is-unowned':''}"><div class="event-art">${tabs.events==='nametags'?`<img class="event-item-icon" src="assets/${esc(x.itemId)}.png" alt=""><div class="event-tag-preview" aria-hidden="true"><img src="assets/NametagLeft_${x.id}.png" alt=""><img src="assets/NametagMiddle_${x.id}.png" alt=""><img src="assets/NametagRight_${x.id}.png" alt=""></div>`:`<img src="${esc(x.icon||'assets/'+x.itemId+'.png')}" alt="">`}</div><div class="event-item-copy"><h3>${esc(x.name)}</h3><div class="event-effects">${x.effect?`<span>${esc(x.effect)}</span>`:(x.bonuses||[]).map(b=>`<span><strong>+${fmt(b.value)}%</strong> ${esc(pretty(b.name))}</span>`).join('')||'<span>Cosmetic reward</span>'}</div></div></article>`).join('')||'<p>No matching items found.</p>'}</div>`;shell(host,'Event Bonuses','',`${list.length} ${tabs.events==='cards'?'cards':tabs.events==='nametags'?'nametags':'trophies'}`,[['cards','Cards'],['nametags','Nametags'],['trophies','Trophies']],body);host.querySelectorAll('[data-ap-tab]').forEach(b=>b.onclick=()=>{tabs.events=b.dataset.apTab;paint();});};paint();}
const api={guild,taskModel,events,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AccountPages=api;})(typeof window!=='undefined'?window:globalThis);
