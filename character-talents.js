(function(root){'use strict';const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return v;}}return v;},num=v=>Number.isFinite(Number(v))?Number(v):0,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),pretty=v=>String(v??'').replaceAll('_',' ').replace(/\s+/g,' ').trim().replace(/\b\w/g,c=>c.toUpperCase());let selected=0,loadout=0,page=0,renderGeneration=0;
function sparse(v){v=parse(v)||{};if(Array.isArray(v))return v;const out=[];for(const [k,n] of Object.entries(v))if(Number.isFinite(Number(k)))out[Number(k)]=num(n);return out;}
// Game RunCodeOfTypeXforThingY("TalentBannedforAllLV", talentId).
function superBanned(id){return id>=615||(id>=49&&id<=59)||[149,374,539,505].includes(id);}
function model(data,rawRoot={},c=root.TALENT_CATALOG){
 const names=rawRoot.charNames||[],ids=Object.keys(data).map(k=>k.match(/^Lv0_(\d+)$/)?.[1]).filter(x=>x!=null).map(Number).sort((a,b)=>a-b);
 return ids.map(id=>{const stuff=parse(data['PlayerStuff_'+id])||[],active=Math.max(0,Math.min(1,num(stuff[1]))),current=sparse(data['SL_'+id]),inactive=sparse(data['SLpre_'+id]),caps=sparse(data['SM_'+id]),classId=num(data['CharacterClass_'+id]),sets=[];sets[active]=current;sets[1-active]=inactive;
 const classPages=c.ClassTalentPages?.[classId]||[],pageNames=[...classPages,...Object.keys(c.TalentPages||{}).filter(name=>name.startsWith('Special Talent '))];
 const definitions=pageNames.length?pageNames.map(name=>({name,ids:c.TalentPages[name]})):[{name:'Talents',ids:[...new Set(c.TalentOrder||[])]}];
 const spelunk=parse(data.Spelunk)||[];
 const talents=sets.map((levels,preset)=>{const assigned=parse(spelunk[20+id+12*preset])||[];const supers=new Set((Array.isArray(assigned)?assigned:[]).filter(value=>value!==null&&value!==undefined&&value!==''&&Number.isInteger(Number(value))&&Number(value)>=0).map(Number));return definitions.flatMap((definition,page)=>definition.ids.map((tid,slot)=>{const rawName=c.TalentIconNames[tid]||'',level=num(levels[tid]),cap=num(caps[tid]);return {id:tid,name:pretty(rawName),level,cap,supered:supers.has(tid)&&!superBanned(tid),page,slot,empty:!rawName||rawName==='_'||rawName==='FILLER'};}));});
 return {id,name:names[id]||'Character '+(id+1),level:num((parse(data['Lv0_'+id])||[])[0]),classId,active,pageNames:definitions.map(x=>pretty(x.name.replace(/^\d+:/,''))),loadouts:talents};});
}
const accountTalentCache=new WeakMap();
function accountTalents(raw){
 if(accountTalentCache.has(raw))return accountTalentCache.get(raw);
 const job=new Promise((resolve,reject)=>{const worker=new Worker('character-talents-worker.js');const timer=setTimeout(()=>{worker.terminate();reject(Error('Account talent calculation timed out.'));},60000);
 const finish=(error,value)=>{clearTimeout(timer);worker.terminate();error?reject(error):resolve(value);};worker.onmessage=e=>finish(e.data.error?Error(e.data.error):null,e.data.characters);worker.onerror=e=>finish(Error(e.message));worker.postMessage(raw);});
 accountTalentCache.set(raw,job);job.catch(()=>accountTalentCache.delete(raw));return job;
}
function growth(kind,level,a,b){a=Number(a);b=Number(b);if(level<=0)return 0;switch(kind){case 'add':return a*level+b*level*(level+1)/2;case 'bigBase':return a+b*level;case 'decay':return a*level/(level+b);case 'decayMulti':return 1+a*level/(level+b);case 'intervalAdd':return a+Math.floor(level/b);case 'reduce':return a-b*level;default:return null;}}
function descriptionAt(id,level,c=root.TALENT_CATALOG){const entry=c.TalentDescriptions?.[id],raw=entry?.[0]?.[0];if(!raw)return 'Description unavailable for this talent.';const values=entry[1]||[];return raw.replaceAll('_',' ').replace(/[|@]/g,' ').replace(/[{}]/g,token=>{const i=token==='{'?0:3,value=growth(values[i+2],level,values[i],values[i+1]);return Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:2}):'unavailable';}).replace(/\s+/g,' ').trim();}
function render(host,data,rawRoot={},c=root.TALENT_CATALOG){const generation=++renderGeneration,chars=model(data,rawRoot,c);const account=typeof Worker==='function'&&chars.length?accountTalents(rawRoot.data?rawRoot:{...rawRoot,data}):null;selected=Math.min(selected,Math.max(0,chars.length-1));function paint(){const ch=chars[selected],talents=ch?.loadouts[loadout]||[],pages=Math.max(1,ch?.pageNames.length||1);page=Math.min(page,pages-1);const shown=talents.filter(x=>x.page===page);host.innerHTML=`<div class="talent-hero"><div><p class="eyebrow">Account · Characters</p><h2>Characters &amp; Talents</h2></div><strong>${chars.length} characters</strong></div>${chars.length?`<div class="talent-controls"><div class="talent-character-picker"><button type="button" id="talentCharacter" popovertarget="talentCharacterMenu" aria-label="Choose character"><img src="assets/ClassIcons${ch.classId}.png" alt=""><span>${esc(ch.name)}</span><small>Lv ${ch.level.toLocaleString()}</small><span class="picker-chevron" aria-hidden="true"></span></button><div id="talentCharacterMenu" popover="auto" aria-label="Characters">${chars.map((x,i)=>`<button type="button" data-character-choice="${i}" aria-pressed="${i===selected}"><img src="assets/ClassIcons${x.classId}.png" alt=""><span>${esc(x.name)}</span><small>Lv ${x.level.toLocaleString()}</small>${i===selected?'<b aria-hidden="true">✓</b>':'<b></b>'}</button>`).join('')}</div></div><span>Active in save: Loadout ${ch.active+1}</span></div><section class="game-talent-book"><header><h3>${esc(ch.pageNames[page])}</h3><div class="talent-page-tabs">${Array.from({length:pages},(_,i)=>`<button class="${i===page?'active':''}" data-talent-page="${i}" title="${esc(ch.pageNames[i])}" aria-label="${esc(ch.pageNames[i])}" aria-pressed="${i===page}"><img src="assets/TalentBook${Math.min(5,i+1)}.png" alt=""><span>${i+1}</span></button>`).join('')}</div></header><div class="talent-grid${ch.pageNames[page].startsWith('Special Talent')?' special-talent-grid':''}">${shown.map(x=>(x.empty?'<div class="talent-card empty"></div>':`<button type="button" data-talent-id="${x.id}" popovertarget="talentDetail" popovertargetaction="show" aria-haspopup="dialog" class="talent-card ${x.supered?'supered':''}" title="${esc(x.name)}"><div class="talent-icon"><img src="assets/UISkillIcon${x.id}.png" alt=""></div>${x.supered?'<b class="super-badge">SUPER</b>':''}<strong>${esc(x.name)}</strong><span data-talent-level>LV ${x.effectiveLevel??x.level}${x.cap?` / ${x.cap}`:''}</span></button>`)).join('')}${Array.from({length:Math.max(0,(ch.pageNames[page].startsWith('Special Talent')?13:15)-shown.length)},()=>'<div class="talent-card empty"></div>').join('')}</div><footer><strong>${esc(ch.name)}</strong><span>${talents.filter(x=>x.level>0).length} leveled · ${talents.filter(x=>x.supered).length} SUPER</span><div class="preset-books"><button class="${loadout===0?'active':''}" data-talent-loadout="0"><img src="assets/TalentBook1.png" alt=""><b>1</b><small>${ch.active===0?'ACTIVE':''}</small></button><button class="${loadout===1?'active':''}" data-talent-loadout="1"><img src="assets/TalentBook2.png" alt=""><b>2</b><small>${ch.active===1?'ACTIVE':''}</small></button><em>Presets</em></div></footer></section>`:'<p class="collection-note">No character talent records were found in this export.</p>'}<section id="talentDetail" class="talent-detail-dialog planner-detail-popover" popover="auto" role="dialog" aria-labelledby="talentDetailTitle"><header class="planner-detail-header"><img data-talent-icon alt=""><div><h3 id="talentDetailTitle"></h3><span data-talent-detail-level></span></div><button type="button" class="planner-detail-close" popovertarget="talentDetail" popovertargetaction="hide" aria-label="Close talent details" autofocus>×</button></header><p data-talent-description></p><small role="status"></small></section>`;const detail=host.querySelector('#talentDetail');host.querySelectorAll('[data-talent-id]').forEach(button=>button.onclick=()=>{
 const talent=shown.find(x=>x.id===num(button.dataset.talentId));
 detail.dataset.talentDetailId=String(talent.id);
 detail.querySelector('[data-talent-icon]').src=`assets/UISkillIcon${talent.id}.png`;
 detail.querySelector('#talentDetailTitle').textContent=talent.name;
 const fill=(level,note='')=>{
  if(!detail.isConnected||detail.dataset.talentDetailId!==String(talent.id))return;
  detail.querySelector('[data-talent-detail-level]').textContent=`Level ${level}${level!==talent.level?' · '+talent.level+' allocated':''}`;
  detail.querySelector('[data-talent-description]').textContent=descriptionAt(talent.id,level,c);
  detail.querySelector('[role="status"]').textContent=note;
 };
 fill(talent.effectiveLevel??talent.level,talent.effectiveLevel==null&&account?'Calculating bonuses…':'');
 const preset=loadout;
 account?.then(characters=>{
  const adjusted=characters.find(x=>x.id===ch.id)?.presets[preset]?.[talent.id];
  fill(adjusted?.level??talent.level,adjusted||talent.id>=615?'':'Saved level shown.');
 }).catch(()=>fill(talent.level,'Saved level shown.'));
 });const trigger=host.querySelector('#talentCharacter'),menu=host.querySelector('#talentCharacterMenu');
 if(trigger&&menu){
  trigger.onclick=()=>{const r=trigger.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(r.left,innerWidth- Math.min(360,innerWidth-16)-8))+'px';menu.style.top=(r.bottom+6)+'px';menu.style.maxHeight=Math.max(100,innerHeight-r.bottom-18)+'px';};
  menu.addEventListener('keydown',e=>{const buttons=[...menu.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}});
  menu.querySelectorAll('[data-character-choice]').forEach(choice=>choice.onclick=event=>{
   if(menu.matches(':popover-open'))menu.hidePopover();
   selected=num(choice.dataset.characterChoice);page=0;paint();
   if(event.isTrusted)host.querySelector('#talentCharacter')?.focus();
  });
 }host.querySelectorAll('[data-talent-loadout]').forEach(b=>b.onclick=()=>{loadout=num(b.dataset.talentLoadout);page=0;paint();});host.querySelectorAll('[data-talent-page]').forEach(b=>b.onclick=()=>{page=num(b.dataset.talentPage);paint();});host.bonusAfterRender?.();}paint();
 account?.then(decoded=>{
  if(generation!==renderGeneration||!host.querySelector('.game-talent-book'))return;
  for(const ch of chars){
   const accountChar=decoded.find(x=>x.id===ch.id);
   ch.loadouts.forEach((talents,preset)=>talents.forEach(t=>{t.effectiveLevel=accountChar?.presets[preset]?.[t.id]?.level??t.level;}));
  }
  const talents=chars[selected].loadouts[loadout].filter(t=>t.page===page);
  for(const button of host.querySelectorAll('.talent-card[data-talent-id]')){
   const talent=talents.find(t=>t.id===num(button.dataset.talentId));
   button.querySelector('[data-talent-level]').textContent='LV '+talent.effectiveLevel+(talent.cap?' / '+talent.cap:'');
  }
 }).catch(()=>{});
}
const api={model,render,growth,descriptionAt,superBanned};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CharacterTalents=api;})(typeof window!=='undefined'?window:globalThis);
