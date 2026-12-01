(function(root){'use strict';
const parse=v=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{return null;}};
const num=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v==null?'—':v.toLocaleString(undefined,{maximumFractionDigits:0});
const duration=s=>s==null?'Learning rate':s===0?'Ready':s<60?'< 1 min':s<3600?Math.ceil(s/60)+' min':s<86400?(s/3600).toFixed(1)+' hr':(s/86400).toFixed(1)+' days';
// Normalize saved values so JSON strings and decoded arrays have identical signatures.
function setupSignature(raw,full=false){
 const d=parse(raw?.data)||raw||{};
 const ignored=/^(TimeAway|RoyalMaps|CurrentMap_|KillsLeft2Advance_|MonsterKills_|Exp0_|Exp1_|Exp2_)/;
 const stable=v=>{v=parse(v)??v;if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));return v;};
 return JSON.stringify([Object.fromEntries(Object.keys(d).sort().filter(k=>!ignored.test(k)&&(full||! /^(ChestQuantity$|ItemQuantity_)/.test(k))).map(k=>[k,stable(d[k])])),raw?.companion,raw?.guildData,raw?.serverVars]);
}
function snapshot(raw,catalog=root.OUTPOST_ETA_DATA){
 const d=parse(raw?.data)||raw||{},maps=parse(d.RoyalMaps),g=parse(d.RoyalG)||[],levels=parse(g[2])||[],time=num(parse(d.TimeAway)?.GlobalTime);
 const identity=JSON.stringify(raw?.charNames||raw?.accountCreateTime||Object.keys(d).filter(k=>/^CharacterClass_/.test(k)).map(k=>[k,d[k]]));
 const assignments=[];
 for(let w=0;w<8;w++){
  const types=parse(g[6+2*w])||[],targets=parse(g[7+2*w])||[];
  if(!Array.isArray(types))throw new Error('Royal Guardian assignments in this export are invalid.');
  types.forEach((t,i)=>{if(Number(t)===4)assignments.push(Number(targets[i]));});
 }
 const characters=Object.keys(d).filter(k=>/^CharacterClass_/.test(k)&&Number(d[k])===16).map(k=>Number(d['CurrentMap_'+k.split('_')[1]]));
 const fingerprint=JSON.stringify([levels,g[23],assignments,characters,setupSignature(raw)]);
 const unlocked=1+levels.slice(2,9).reduce((sum,v)=>sum+(Number(v)||0),0);
 const rows=Array.isArray(maps)?maps.flatMap((entry,id)=>{const row=parse(entry),meta=catalog?.maps?.[id];if(!Array.isArray(row)||!row.length||!meta)return [];const built=row.length>=2,credit=built?null:num(row[0]),required=num(meta.required);return [{id,name:meta.name,world:Math.floor(id/50)+1,built,credit,required,remaining:built?0:credit==null||required==null?null:Math.max(0,required-credit),militia:assignments.filter(x=>x===id).length,rg:characters.includes(id),locked:Math.floor(id/50)>=unlocked}];}):[];
 return {identity,time,fingerprint,rows,available:Array.isArray(maps),activeUnlocked:num(levels[58])>0};
}
function createTracker(){
 let previous=null,history=new Map(),reason='Waiting for a second save';
 return {reset(){previous=null;history.clear();reason='Measurement restarted';},observe(s){
  if(!s.available||s.time==null){history.clear();previous=null;reason='Save timing unavailable';return;}
  if(previous&&previous.identity!==s.identity){history.clear();previous=null;}
  if(previous&&s.time===previous.time)return;
  const dt=previous?s.time-previous.time:0;
  if(previous&&dt<0){history.clear();previous=s;reason='Older save loaded; measurement restarted';return;}
  if(!previous||dt>900||previous.fingerprint!==s.fingerprint){history.clear();reason=!previous?'Waiting for a second save':dt>900?'Long save gap; measurement restarted':'Setup changed; measurement restarted';previous=s;return;}
  const old=new Map(previous.rows.map(r=>[r.id,r]));
  for(const row of s.rows){const before=old.get(row.id);if(row.built||row.locked||row.credit==null||!before||before.built||before.credit==null||row.credit<before.credit){history.delete(row.id);continue;}
   const list=history.get(row.id)||[];list.push({seconds:dt,credit:row.credit-before.credit});history.set(row.id,list.slice(-5));
  }
  previous=s;reason='Measured between saves';
 },rate(id){const list=history.get(id)||[],seconds=list.reduce((s,x)=>s+x.seconds,0),credit=list.reduce((s,x)=>s+x.credit,0);return {perHour:seconds>=60?credit/seconds*3600:null,seconds,samples:list.length};},get reason(){return reason;}};
}
const tracker=createTracker(),contexts=new Map(),customBuilds=new Map(),expanded=new Map();let current=null,currentRaw=null,world='all',query='',showBuilt=false,selected=null,diOverride=null;
let outpostTab='calculator',talentMap=null,optimizeMap=null,optimizeLevels=1;const optimizeTargets=new Map();
let renderedSource=null,renderedCombat=null,pendingCombat=null,sampleNotice='';
let orbSample={enabled:false,character:null,map:null,count:'',seconds:60};
function observe(raw){const next=snapshot(raw);if(current&&current.identity!==next.identity){selected=null;diOverride=null;optimizeTargets.clear();customBuilds.clear();orbSample.enabled=false;}current=next;currentRaw=raw;tracker.observe(current);}
function combat(raw,rows){
 const mapIds=rows.filter(r=>!r.built&&!r.locked).map(r=>r.id),key=JSON.stringify([raw.charNames,raw.accountCreateTime,setupSignature(raw,true),mapIds]);
 if(contexts.has(key))return contexts.get(key);
 if(pendingCombat)pendingCombat.cancel();
 const promise=new Promise((resolve,reject)=>{const worker=new Worker('outpost-eta-worker.js');let job;
 const stop=()=>{clearTimeout(timeout);worker.terminate();if(pendingCombat===job)pendingCombat=null;};
 const timeout=setTimeout(()=>{stop();reject(Error('Calculation timed out. Reopen this tab to retry.'));},60000);
 job={cancel(){stop();reject(Error('Calculation superseded by a newer save.'));}};pendingCombat=job;
 worker.onmessage=({data})=>{stop();data.error?reject(Error(data.error)):resolve(data.characters);};
 worker.onerror=()=>{stop();reject(Error('Combat calculation unavailable. Reopen this tab to retry.'));};worker.postMessage({raw,mapIds});});
 contexts.set(key,promise);if(contexts.size>3)contexts.delete(contexts.keys().next().value);
 promise.catch(()=>contexts.delete(key));return promise;
}
function calibrationSignature(character,mapId){
 if(!character)return null;
 const {currentMap,name,index,maps,cards,accountCoverage,skills,...bonuses}=character;
 const map=maps.find(m=>m.id===mapId);
 if(!map)return null;
 const {respawnBreakdown,uncappedRespawn,crystal,...stats}=map;
 const {sources,...crystalStats}=crystal||{};
 return JSON.stringify([index,bonuses,cards,skills,stats,crystalStats]);
}
function skillCoverage(character,di){
 if(!character)return '';
 return `<p>Effective talent levels include the saved preset, added-level caps and super talents. Direct clearing multipliers and spawn rules are calculated. Attack coverage and cooldown rotations remain in the wave-clear assumption.</p><p>Divine Intervention: <strong>${di?'maintained':'off'}</strong> · +${character.diCritBonus.toFixed(2)}% critical damage while maintained. Other saved buffs: ${esc(character.activeBuffs.filter(n=>n!=='DIVINE_INTERVENTION').map(n=>n.replaceAll('_',' ')).join(', ')||'none')}.</p><p>Militia: 4,000 × (1 + ${fmt(character.militiaArmory)} / 100) × Warbound × Orblet/Advice Fish × Jelly, per assigned unit per hour.</p><div class="outpost-skill-grid">${character.skills.map(t=>`<article><div><strong>${esc(t.name.replaceAll('_',' '))}</strong><small>LV ${fmt(t.level)} · ${t.equipped?'on action bar':t.active?'saved buff active':t.baseLevel>0?'learned':'unlearned'}${t.superTalent?' · super talent':''}</small></div><span>${esc(t.category)}</span><p>${esc(t.note)}</p></article>`).join('')}</div><p><strong>Other combat sources:</strong> gear, cards, obols, food, stamps, alchemy, statues (including Royal damage), prayers, star signs and account damage/accuracy bonuses are read through the shared stat calculator. Speed, range, multihit, summon placement and cooldown reductions affect automatic timing and the pace learned from an Orb sample; they are not independently simulated or treated as extra clearing credit.</p><p>Crystal kills include map-specific spawn chance (10% cap), equipped Chocolatey Chip chains, 15× base HP and 2.5× defence. Daily guaranteed spawns are consumed once per map estimate; rows are alternative destinations, not a shared itinerary. The 200ms base-spawn limit is modeled as a rate cap; simultaneous bursts can suppress more spawns. Movement between chain spawns, giant spawns, player deaths, mana outages, lag and missed casts are not simulated. This remains a planning model, not a frame-by-frame combat simulation.</p>`;
}
function cardCoverage(c){
 if(!c)return '';
 const a=c.accountCoverage,crystal=c.maps.find(m=>m.crystal)?.crystal?.sources||{};
 return `<p>The imported character’s equipped slots and active card set are used, including card tiers, Omega chip doubling and the card-effect bonus. Stored inactive presets are not combined.</p><div class="outpost-skill-grid">${c.cards.map(card=>`<article><strong>Slot ${card.slot}: ${esc(card.name.replaceAll('_',' '))}</strong><p>${esc(card.effect.replace('{',card.bonus.toFixed(2)).replaceAll('_',' '))}</p><small>${card.stars??0}★ · chip ×${card.chipBoost} · card effect ×${card.legendBonus.toFixed(2)}</small></article>`).join('')}</div><p>Active set: ${esc((a.cardSet.name||'None').replaceAll('_',' '))} · ${esc((a.cardSet.effect||'').replace('{',Number(a.cardSet.bonus||0).toFixed(2)).replaceAll('_',' '))}</p><p>Purchased +50% damage bonus: <strong>${a.damagePack?'included':'not owned in this save'}</strong>. Paid equipment contributes through its equipped stats; purchased card upgrades through their saved tiers; companion bonuses through their decoded effects. Ownership is not added as a second multiplier. EXP/drop-only packs and cards do not grant extra physical outpost kills.</p><p>Equipped chips: ${esc(a.chips.map(n=>n.replaceAll('_',' ')).join(', ')||'none')}. Crystal inputs include Armadillo (+${Number(crystal['Companion (Armadillo)']||0).toFixed(1)}%), Event Shop (flat term ${Number(crystal['Event Shop']||0).toFixed(1)}), Jelly (+${Number(crystal.Jelly||0).toFixed(1)}%), shrine, Post Office, stamp and Crystals 4 Dayys. These feed the spawn formula, not separate kill multipliers. Per-map respawn sources are shown below.</p>`;
}
function etaArithmetic(row,c,p,cal){
 const rate=cal||p;if(rate.eta==null)return '';
 return `<details class="outpost-respawn"><summary>Why this ETA?</summary><p>Requirement: ${fmt(row.required)} credit − ${fmt(row.credit)} already cleared = <strong>${fmt(row.remaining)} remaining</strong>.</p><p>${c.customTotals?.creditPerKill?'Custom credit per kill overrides the formula below. ':''}Credit per physical kill: ${c.warbound.toFixed(3)} Warbound × ${(1+(c.orblet+c.fish)/100).toFixed(4)} Orblet/Advice Fish × ${(1+c.jelly/100).toFixed(2)} Jelly × ${(c.armory>=1?1+c.armory/100:0).toFixed(2)} Armory = <strong>${(c.warbound*(1+(c.orblet+c.fish)/100)*(1+c.jelly/100)*(c.armory>=1?1+c.armory/100:0)).toFixed(3)}</strong>. Applied: ${c.creditPerKill.toFixed(3)}${c.customTotals?.creditPerKill?' (custom)':''}.</p>${cal?`<p>Orb: ${fmt(Number(orbSample.count))} ÷ ${Number(orbSample.seconds)}s × 3,600 = ${fmt(cal.countsPerHour)} counts/hour. After crystal and Regal correction: ${fmt(cal.killsLow)}–${fmt(cal.killsHigh)} physical kills/hour.</p><p>Even treating every Orb count as a physical kill gives ${duration(cal.optimisticFloor)} at these saved bonuses and militia assignments. This is an optimistic comparison, not the corrected estimate.</p>`:''}<p>${fmt(rate.activeKills)} physical kills/hour × ${c.creditPerKill.toFixed(3)} + ${fmt(rate.militia)} militia credit/hour = ${fmt(rate.creditPerHour)} total credit/hour${cal?' at the conservative end':''}.</p><p>${fmt(row.remaining)} ÷ ${fmt(rate.creditPerHour)} = ${(rate.eta/3600).toFixed(1)} hours${cal?' at the conservative end':''}. Days assume continuous active play, 24 hours per day, with this build and militia. Orb samples already include your damage, attack speed, cards, paid combat effects and skill rotation; those are not multiplied into the measured rate again.</p></details>`;
}
function respawnDetails(map){
 if(!map?.supported||!map.respawnBreakdown)return '';
 const categories=map.respawnBreakdown.categories||[];
 const sources=categories.flatMap(c=>(c.sources||[]).map(s=>({name:s.name,value:typeof s.value==='number'?(s.name==='Base'?s.value.toFixed(2)+'s':(s.value*100).toFixed(2)+'%'):s.value})).concat((c.subSections||[]).flatMap(section=>(section.sources||[]).map(s=>({name:s.name,value:typeof s.value==='number'?s.value.toFixed(2)+'%':s.value})))));
 return `<details class="outpost-respawn"><summary>Respawn bonuses</summary><ul>${sources.map(s=>`<li>${esc(s.name)}: ${esc(s.value)}</li>`).join('')}</ul><p>${map.uncappedRespawn.toFixed(2)}s after bonuses → ${map.respawn.toFixed(2)}s normal active respawn (4s minimum). Divine Intervention is a separate revive.</p></details>`;
}
function detailKey(el){return el.id||((el.closest('[data-outpost-map]')?.dataset.outpostMap||'page')+':'+el.querySelector('summary')?.textContent);}
function rememberDetails(host){host.querySelectorAll('details').forEach(el=>expanded.set(detailKey(el),el.open));}
function restoreDetails(host){host.querySelectorAll('details').forEach(el=>{if(expanded.has(detailKey(el)))el.open=expanded.get(detailKey(el));});}
function setHTML(el,html){if(el.outpostHTML!==html){el.innerHTML=html;el.outpostHTML=html;}}
function render(host,raw){
 const s=snapshot(raw),source=raw,token={};host.outpostToken=token;
 renderedSource=source;
 if(host.querySelector('.outpost-eta'))rememberDetails(host);
 host.ontoggle=event=>{if(event.target.tagName==='DETAILS'&&event.target.isConnected)expanded.set(detailKey(event.target),event.target.open);};
 // toggle does not bubble; capture updates before any parent page replacement.
 if(host.outpostToggle)host.removeEventListener('toggle',host.outpostToggle,true);
 host.outpostToggle=host.ontoggle;host.ontoggle=null;host.addEventListener('toggle',host.outpostToggle,true);
 host.innerHTML=`<section class="outpost-eta"><div class="section-head compact"><div><p class="eyebrow">Royal Guardian</p><h2>Outpost ETA</h2><p>Active clearing and militia contribute together.</p></div></div><p class="outpost-note" id="outpostStatus">${s.available?'Calculating your RG talents, clearing bonuses and map respawn times…':'Import a complete account JSON or connect cloud sync to see your outposts.'}</p><div class="outpost-controls"><label>Royal Guardian<select id="outpostCharacter" disabled><option>Loading characters…</option></select></label><label class="outpost-check"><input id="outpostDI" type="checkbox" disabled> Maintain Divine Intervention</label></div><div class="outpost-subtabs" role="tablist" aria-label="Outpost tools"><button type="button" role="tab" id="outpostCalculatorTab" aria-controls="outpostCalculatorPanel" data-outpost-view="calculator">Calculator</button><button type="button" role="tab" id="outpostOptimizerTab" aria-controls="outpostOptimizerPanel" data-outpost-view="optimizer">Optimizer</button></div><div id="outpostCalculatorPanel" role="tabpanel" aria-labelledby="outpostCalculatorTab"><details class="outpost-note" id="outpostCalculatorSettings"><summary>Calculator settings and Orb calibration</summary><section id="outpostWaveSettings"><h3>Automatic combat timing</h3><p id="outpostAutoWave"></p><p>Timing comes from your saved attack speed, movement speed and map target spacing. An enabled Orb sample tunes skill coverage automatically; other maps use that learned pace with their own combat stats. Transferred estimates remain approximate because terrain and disciple placement differ.</p></section><div id="outpostBonuses" class="outpost-summary"></div><section id="outpostOrbPanel"><h3>Calibrate with your Orb counter</h3><p>On one map, note the counter increase over X seconds while the same Orb is active. Enter the increase, not a count carried from before the interval. Use a representative interval with your usual cards, buffs and skills.</p><div class="outpost-controls"><label>Sample map<select id="outpostOrbMap" disabled></select></label><label>Orb count per run<input id="outpostOrbCount" type="number" min="0" step="1" value="${orbSample.count}"></label><label>Orb duration / seconds observed<input id="outpostOrbSeconds" type="number" min="0.1" step="0.1" value="${orbSample.seconds}"></label><label class="outpost-check"><input id="outpostOrbUse" type="checkbox"> Use for this map’s ETA</label></div><p id="outpostOrbInfo"></p><p>Regal share is estimated automatically from Regal Intervention spawns and your equipped Guardian Disciple. Guardian placement is not recorded in your save, so its possible coverage produces an ETA range instead of an invented percentage. Crystals cannot also receive Guardian’s Regal mark. Crystal share is modeled over your observed interval, independently of remaining outpost credit. Crystals and Regal mobs are already inside your counter: they are not added again. Militia is added separately. Orb downtime does not stop physical kills; this extrapolates your sampled pace, without applying an Orb-uptime multiplier. Progress-only saves preserve your sample. Changed saved setups, character changes and DI changes require re-enabling it.</p></section></details><div class="outpost-controls"><label>World<select id="outpostWorld"><option value="all">All worlds</option>${Array.from({length:7},(_,i)=>`<option value="${i+1}"${world===String(i+1)?' selected':''}>World ${i+1}</option>`).join('')}</select></label><label>Find a map<input id="outpostSearch" type="search" placeholder="Map name…" value="${esc(query)}"></label><label class="outpost-check"><input id="outpostBuilt" type="checkbox" ${showBuilt?'checked':''}> Include built outposts</label></div><div id="outpostSummary" class="outpost-summary"></div><div id="outpostRows" class="outpost-rows"></div><details class="outpost-note"><summary>Cards and account bonuses</summary><div id="outpostCardCoverage"></div></details><details class="outpost-note"><summary>Skills and buff coverage</summary><div id="outpostSkillCoverage">Load a complete save to see skill coverage.</div></details><details class="outpost-note"><summary>Calculation and assumptions</summary><p>Active kills × RG clearing credit per kill + assigned militia credit/hour. Clearing bonuses include the highest applicable Warbound Politics talent, Armory, Orblet Market, Advice Fish and Jelly. Normal multikill, AFK gains, Royal Statue extra-kill credit and extra Orb kill credit are not outpost multipliers.</p><p>Map monster counts, respawn bonuses (with the active 4-second minimum), equipped character damage, accuracy and prayer-adjusted monster HP come from the saved build. With Divine Intervention maintained, critical damage is recalculated with its buff and the wave model uses the shorter of normal respawn and the client’s 2.4-second revive delay. Regal Intervention contributes its expected extra mobs per cycle at twice normal HP; those mobs also take time to kill.</p><p>Divine Intervention defaults on only when equipped in the saved action bar. This assumes you keep it active with sufficient mana. Automatic timing estimates attack cadence and travel. Orb calibration tunes the resulting pace for skill coverage and casting. Their duration alone cannot determine kills per second. Terrain, Guardian/Knightly Disciple placement and cooldown rotations remain approximate. The fast scenario uses the strongest equipped attack; the central and slow scenarios use average basic-hit damage. No full combat simulation or survival guarantee is implied. Scenario ranges are not confidence intervals.</p><p>Gathering, boss and unsupported maps use militia only. Unknown combat inputs do not become invented active kills. Requirements and RG mechanics checked against the September 28, 2026 client.</p></details><details class="outpost-note"><summary>Optional cloud measurement</summary><p>${esc(tracker.reason)}. Consecutive saves add an observed rate on each map for comparison. These include active kills and militia and do not replace the primary estimate. Samples are collected in the background while connected; long gaps and setup changes restart them. Measurements reset on reload.</p><button class="secondary" id="outpostReset">Restart measurement</button></details></div><div id="outpostOptimizerPanel" role="tabpanel" aria-labelledby="outpostOptimizerTab" hidden><div id="outpostOptimizerContent"></div></div></section>`;
 restoreDetails(host);
 let characters=[],error='',loading=s.available,calculationKey='',automaticCache=null,predictionCache=new Map();
 let optimizerKey='',optimizerResult=null;
 const drawOptimizer=()=>{
  if(outpostTab!=='optimizer')return;
  const c=characters.find(c=>c.index===selected),di=!!c?.knowsDI&&(diOverride??c.hasDI),key=JSON.stringify([selected,optimizeMap,optimizeLevels,optimizeTargets.get(selected),di,orbSample,loading,error]);
  if(key!==optimizerKey){optimizerKey=key;optimizerResult=root.OutpostOptimizer.analyze(s.rows,c,{mapId:optimizeMap,di,sample:orbSample,levels:optimizeLevels,targets:optimizeTargets.get(selected)||{}});}
  setHTML(host.querySelector('#outpostOptimizerContent'),loading?'<p class="outpost-note">Calculating your account inputs…</p>':error?'<p class="outpost-note">'+esc(error)+'</p>':root.OutpostOptimizer.html(optimizerResult));
  const levelInput=host.querySelector('#outpostOptimizeLevels');if(levelInput)levelInput.onchange=e=>{optimizeLevels=Math.max(1,Math.min(1000,Math.floor(Number(e.target.value)||1)));optimizeTargets.delete(selected);drawOptimizer();};
  host.querySelectorAll('[data-outpost-target]').forEach(input=>input.onchange=e=>{const value=Number(e.target.value);if(e.target.value===''||!Number.isFinite(value)){drawOptimizer();return;}const values={...(optimizeTargets.get(selected)||{}),[input.dataset.outpostTarget]:Math.max(Number(input.min),Math.min(Number(input.max),Math.floor(value)))};optimizeTargets.set(selected,values);drawOptimizer();});
  const input=host.querySelector('#outpostOptimizeMap');if(input)input.onchange=e=>{optimizeMap=Number(e.target.value);drawOptimizer();};
 };
 const selectView=view=>{outpostTab=view;host.querySelector('#outpostCalculatorPanel').hidden=view!=='calculator';host.querySelector('#outpostOptimizerPanel').hidden=view!=='optimizer';host.querySelectorAll('[data-outpost-view]').forEach(b=>{const active=b.dataset.outpostView===view;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});drawOptimizer();};
 host.querySelectorAll('[data-outpost-view]').forEach(b=>{b.onclick=()=>selectView(b.dataset.outpostView);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const views=['calculator','optimizer'],next=e.key==='Home'?views[0]:e.key==='End'?views[1]:views[(views.indexOf(outpostTab)+1)%2];selectView(next);host.querySelector('[data-outpost-view="'+next+'"]').focus();}};});
 selectView(outpostTab);
 const draw=()=>{
  rememberDetails(host);
  const savedCharacter=characters.find(c=>c.index===selected),overrides=customBuilds.get(selected)||{},c=root.OutpostETAModel.customize(savedCharacter,overrides),di=!!c?.knowsDI&&(diOverride??c?.hasDI);
  host.querySelector('#outpostStatus').textContent=!s.available?'Import a complete account JSON or connect cloud sync to see your outposts.':error||loading?'Calculating your RG talents, clearing bonuses and map respawn times…':c?'':'No Royal Guardian was found in this save.';
  if(error)host.querySelector('#outpostStatus').textContent=error;
  host.querySelector('#outpostStatus').hidden=!host.querySelector('#outpostStatus').textContent;
  host.querySelector('#outpostDI').checked=!!di;host.querySelector('#outpostDI').disabled=!c?.knowsDI;
  const fields=[['creditPerKill','Credit per active kill',1],['militiaPerHour','Credit/hr per militia',1],['warbound','Warbound multiplier (×)',1],['armory','Active clearing Armory (%)',1],['orblet','Orblets (%)',1],['fish','Advice Fish (%)',1],['jelly','Jelly (%)',1],['militiaArmory','Militia Armory (%)',1],['riChance','Regal Intervention chance (%)',100],['riMobs','Regal Intervention mobs',1]];
  // Replacing a focused number input may fire change during removal.
  host.querySelectorAll('[data-outpost-bonus]').forEach(input=>input.onchange=null);
  setHTML(host.querySelector('#outpostBonuses'),c?`<div><h3>Clearing calculator</h3><p>Starts with your account values. Change any number to try a different setup. Editing a bonus recalculates both credit totals; entering a credit total directly overrides that total. Custom values remain until you reset them or switch accounts.</p><div class="outpost-controls">${fields.map(([key,label,scale])=>`<label>${label}<input data-outpost-bonus="${key}" type="number" min="0" ${key==='riChance'?'max="100"':''} step="any" value="${Number((c[key]*scale).toPrecision(12))}"><small>Account: ${Number((savedCharacter[key]*scale).toPrecision(8))}${Object.hasOwn(overrides,key)?' · custom':key==='creditPerKill'||key==='militiaPerHour'?' · calculated':''}</small></label>`).join('')}</div><button class="secondary" id="outpostRestoreBonuses">Reset to account values</button><p>Saved Guardian: ${c.guardianDuration.toFixed(1)}s · Knightly: ${c.knightlyDuration.toFixed(1)}s. Disciple durations are coverage information: they do not directly multiply kills. Guardian duration determines whether its possible Regal coverage is included; placement and attack rotation still depend on the wave model or Orb sample. Skill-level details below describe the saved build.</p></div>`:'');
  host.querySelectorAll('[data-outpost-bonus]').forEach(input=>input.onchange=()=>{
   const key=input.dataset.outpostBonus,scale=fields.find(f=>f[0]===key)[2],next={...overrides},value=num(input.value);
   if(value==null)delete next[key];else next[key]=key==='riChance'?Math.min(100,value)/100:key==='riMobs'?Math.floor(value):value/scale;
   if(['warbound','armory','orblet','fish','jelly','militiaArmory'].includes(key)){delete next.creditPerKill;delete next.militiaPerHour;}
   customBuilds.set(selected,next);draw();
  });
  const restore=host.querySelector('#outpostRestoreBonuses');if(restore)restore.onclick=()=>{customBuilds.delete(selected);draw();};
  setHTML(host.querySelector('#outpostSkillCoverage'),skillCoverage(c,di));
  setHTML(host.querySelector('#outpostCardCoverage'),cardCoverage(c));
  const sampleMaps=s.rows.filter(r=>!r.built&&!r.locked&&c?.maps.some(m=>m.id===r.id&&m.supported));
  if(!loading&&!sampleMaps.some(r=>r.id===orbSample.map))orbSample.map=sampleMaps.find(r=>r.id===c?.currentMap)?.id??sampleMaps[0]?.id??null;
  const orbMap=host.querySelector('#outpostOrbMap');orbMap.disabled=!sampleMaps.length;
  setHTML(orbMap,sampleMaps.map(r=>`<option value="${r.id}"${r.id===orbSample.map?' selected':''}>${esc(r.name)}</option>`).join(''));
  const orbUse=host.querySelector('#outpostOrbUse');orbUse.checked=orbSample.enabled;orbUse.disabled=!c?.orb.learned||!sampleMaps.length;
  const sampleRow=sampleMaps.find(r=>r.id===orbSample.map);
  const nextKey=JSON.stringify([selected,overrides,di,orbSample,loading]);
  if(nextKey!==calculationKey){calculationKey=nextKey;automaticCache=sampleRow?root.OutpostETAModel.inferWaveTime(sampleRow,c,orbSample,di):null;predictionCache.clear();}
  const automatic=automaticCache;
  const predictionFor=r=>{if(!predictionCache.has(r.id))predictionCache.set(r.id,root.OutpostETAModel.estimateAutomatic(r,c,di,orbSample,automatic));return predictionCache.get(r.id);};
  const calibrated=sampleRow?root.OutpostETAModel.calibrateOrb(sampleRow,c,predictionFor(sampleRow),orbSample):null;
  const blockedCrystalSample=!!(sampleRow&&orbSample.enabled&&orbSample.character===c?.index&&c?.orb.learned&&Number(orbSample.count)>0&&Number(orbSample.seconds)>0&&!automatic&&!calibrated&&predictionFor(sampleRow).guaranteed>0);
  const crystalWarning='This Orb sample cannot be fitted while guaranteed crystals remain. Using the automatic estimate with a finite crystal allowance. Check the count and duration, or sample again after guaranteed spawns are used.';
  host.querySelector('#outpostAutoWave').textContent=blockedCrystalSample?crystalWarning:automatic?`Automatically estimated for ${sampleRow.name}: ${automatic.fast.toFixed(2)}–${automatic.slow.toFixed(2)} seconds per one-hit wave (${automatic.seconds.toFixed(2)}s midpoint used). This pace also tunes estimates on other maps automatically.`:calibrated?'This sample cannot determine a wave time within the model’s 0.25–300s range. The Orb ETA still uses your measured counter rate; saved combat timing supplies the modeled kill mix.':'Timing is calculated automatically from your saved build and each map. An optional Orb sample improves the estimate.';
  host.querySelector('#outpostOrbInfo').textContent=c?`${sampleNotice} Saved Orb duration: ${c.orb.duration.toFixed(1)}s; ${c.orb.equipped?'on action bar':'not on saved action bar'}. Regal kills add an average ${c.orb.regalExtra.toFixed(3)} extra counter credit. ${blockedCrystalSample?crystalWarning:calibrated?`Converted: ${fmt(calibrated.killsLow)}–${fmt(calibrated.killsHigh)} physical kills/hr. Automatic Regal range: ${(calibrated.regalMin*100).toFixed(1)}–${(calibrated.regalMax*100).toFixed(1)}%; ${(calibrated.crystalFraction*100).toFixed(1)}% modeled crystal share.`:orbSample.enabled?'Enter a nonnegative counter increase and positive seconds to calculate.':'Automatic estimates remain active until you enable a valid sample.'}`:'Load your RG to calibrate.';
  const rows=s.rows.filter(r=>(showBuilt||!r.built)&&(world==='all'||String(r.world)===world)&&r.name.toLowerCase().includes(query.toLowerCase()));
  setHTML(host.querySelector('#outpostSummary'),`<span>${rows.filter(r=>!r.built&&!r.locked).length} unbuilt maps in unlocked worlds</span><span>Saved ${s.time?esc(new Date(s.time*1000).toLocaleString()):'time unavailable'}</span>`);
  setHTML(host.querySelector('#outpostRows'),rows.length?rows.map(r=>{
   const p=predictionFor(r),observed=tracker.rate(r.id),pct=r.built?100:r.required>0&&r.credit!=null?Math.min(100,100*r.credit/r.required):0;
   const cal=root.OutpostETAModel.calibrateOrb(r,c,p,orbSample),result=cal||p;
   const status=r.built?'Built':r.locked?'World locked':r.remaining===0?'Ready to build':loading?'Calculating…':result.eta!=null?(cal?duration(cal.fast)+' – '+duration(cal.slow):duration(result.eta)):c?'No clearing rate':'Estimate unavailable';
   return `<article class="outpost-card" data-outpost-map="${r.id}"><div class="outpost-map-heading"><small>World ${r.world}${r.rg?' · RG saved here':''}</small><h3>${esc(r.name)}</h3></div><div class="outpost-result"><strong>${esc(status)}</strong>${!r.built&&!r.locked&&result.eta!=null&&r.remaining>0?`<small>${cal?'Orb-calibrated · this map':p.activeKills>0?(automatic?'Estimated · Orb-informed timing':'Estimated · automatic timing'):'Estimated · militia only'}</small>`:''}</div><div class="outpost-progress"><small>${r.built?'Outpost constructed':fmt(r.remaining)+' credit remaining'}</small><progress max="100" value="${pct}" aria-label="${esc(r.name)} clearing progress"></progress></div><details class="outpost-map-details"><summary>Details</summary><small>Map ${r.id} · ${r.built?'Complete':fmt(r.credit)+' / '+fmt(r.required)+' credit'}</small>${!r.built&&!r.locked&&c?`<p class="outpost-detail">${p.map?.supported?`${p.map.count} mobs · ${p.map.respawn.toFixed(2)}s normal respawn · ${p.wait?.toFixed(2)??'—'}s model wait<br>${fmt(p.activeKills)} active kills/hr (includes ${fmt(p.crystalKills)} crystal kills/hr) · ${p.hits?.toFixed(1)??'—'} expected basic hits per kill`:'Active combat unavailable here; militia only.'}<br>${r.militia} militia · ${fmt(p.militia)} credit/hr</p>${p.map?.crystal?`<p class="outpost-detail">Crystals: ${(p.map.crystal.chance*100).toFixed(2)}% spawn chance · ${(p.map.crystal.chainChance*100).toFixed(0)}% Chocolatey chain chance · ${fmt(p.guaranteed)} guaranteed spawns left. Each crystal earns ${c.creditPerKill.toFixed(2)} outpost credit but averages ${Math.max(1,p.map.crystal.rawChance/.1).toFixed(2)} base Orb counts, before Regal credit.</p>`:''}${respawnDetails(p.map)}${etaArithmetic(r,c,p,cal)}${cal?`<p class="outpost-detail">Orb sample: ${fmt(cal.killsLow)}–${fmt(cal.killsHigh)} physical kills/hr after automatic counter correction. Automatic estimate: ${duration(p.eta)}.</p>`:''}`:''}${!r.built&&!r.locked&&result.eta!=null&&r.remaining>0?`<p>${cal?'Conservative rate':'Estimated rate'}: ${fmt(result.creditPerHour)} credit/hr<br>${cal?'Counter conversion range':'Scenario range'}: ${duration(result.fast)} – ${duration(result.slow)}</p>`:''}${observed.perHour!=null&&!r.built&&!r.locked?`<p>Observed: ${fmt(observed.perHour)} credit/hr · ${observed.samples} intervals · ${Math.round(observed.seconds/60)} min</p>`:''}</details></article>`;

  }).join(''):'<p class="outpost-note">'+(s.available?'No maps match these filters.':'Your map progress will appear here after importing a save.')+'</p>');
  restoreDetails(host);drawOptimizer();
 };
 host.querySelector('#outpostWorld').onchange=e=>{world=e.target.value;draw();};host.querySelector('#outpostSearch').oninput=e=>{query=e.target.value;draw();};host.querySelector('#outpostBuilt').onchange=e=>{showBuilt=e.target.checked;draw();};host.querySelector('#outpostDI').onchange=e=>{diOverride=e.target.checked;orbSample.enabled=false;draw();};host.querySelector('#outpostCharacter').onchange=e=>{selected=Number(e.target.value);diOverride=null;orbSample.enabled=false;draw();};host.querySelector('#outpostReset').onclick=()=>{tracker.reset();tracker.observe(s);render(host,source);};draw();
 for(const [id,key] of [['outpostOrbCount','count'],['outpostOrbSeconds','seconds']])host.querySelector('#'+id).oninput=e=>{orbSample[key]=e.target.value;draw();};
 host.querySelector('#outpostOrbMap').onchange=e=>{orbSample.map=Number(e.target.value);orbSample.enabled=false;draw();};
 host.querySelector('#outpostOrbUse').onchange=e=>{orbSample.enabled=e.target.checked;sampleNotice='';orbSample.character=selected;draw();};
 if(s.available)combat(source,s.rows).then(result=>{if(host.outpostToken!==token||!host.querySelector('#outpostRows'))return;if(orbSample.enabled&&renderedCombat){
 const before=renderedCombat.find(c=>c.index===orbSample.character),after=result.find(c=>c.index===orbSample.character);
 if(calibrationSignature(before,orbSample.map)!==calibrationSignature(after,orbSample.map)){orbSample.enabled=false;sampleNotice='Combat setup changed. Check your Orb sample and enable it again.';}
 }renderedCombat=result;characters=result;loading=false;if(!characters.some(c=>c.index===selected))selected=characters[0]?.index;const select=host.querySelector('#outpostCharacter');select.disabled=!characters.length;select.innerHTML=characters.length?characters.map(c=>`<option value="${c.index}"${c.index===selected?' selected':''}>${esc(c.name)}</option>`).join(''):'<option>No RG found</option>';draw();}).catch(e=>{if(host.outpostToken!==token||!host.querySelector('#outpostRows'))return;loading=false;error=e.message;draw();});
}
function renderTalents(host,raw){
 const s=snapshot(raw),token={};host.outpostToken=token;
 host.innerHTML='<section class="outpost-eta" id="outpostTalentsPanel"><div class="section-head compact"><div><p class="eyebrow">Royal Guardian</p><h2>Talent plan</h2><p>Allocate both RGs for faster outpost clearing.</p></div></div><div id="outpostTalentsContent"><p role="status">Reading both RG point budgets and talent caps…</p></div></section>';
 const content=host.querySelector('#outpostTalentsContent');
 if(!s.available){content.innerHTML='<p>Import a complete account save to plan both RGs.</p>';return;}
 combat(raw,s.rows).then(characters=>{
  if(host.outpostToken!==token||!host.contains(content))return;
  const draw=()=>{setHTML(content,root.OutpostTalents.html(root.OutpostTalents.analyze(s.rows,characters,{mapId:talentMap})));
   const input=content.querySelector('#outpostTalentMap');if(input)input.onchange=e=>{talentMap=Number(e.target.value);draw();};};draw();
 }).catch(e=>{if(host.outpostToken===token&&host.contains(content))content.innerHTML='<p role="alert">'+esc(e.message)+'</p>';});
}
const api={renderTalents,setupSignature,calibrationSignature,snapshot,createTracker,observe,render,clear(){outpostTab='calculator';talentMap=null;optimizeMap=null;optimizeLevels=1;optimizeTargets.clear();pendingCombat?.cancel();contexts.clear();expanded.clear();renderedSource=null;renderedCombat=null;sampleNotice='';customBuilds.clear();orbSample={enabled:false,character:null,map:null,count:'',seconds:60};current=null;currentRaw=null;selected=null;diOverride=null;tracker.reset();}};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OutpostETA=api;
})(globalThis);
