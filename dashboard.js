(function(root){
'use strict';
const M=root.DashboardModel,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUS={ready:'Needs attention',waiting:'In progress',clear:'No alert',unknown:'Needs data',setup:'Set a target',disabled:'Disabled'};
let worker,ticker,timeout,generation=0;
const pretty=M.pretty;
const viewEntry=e=>['royalGuardian','royalNodeCap'].includes(e.key)?{...e,section:'masterClasses',group:'Royal Guardian'}:e;
function duration(ms){const s=Math.ceil(ms/1000);if(s<=0)return 'Due — refresh save';const d=Math.floor(s/86400),h=Math.floor(s/3600)%24,m=Math.floor(s/60)%60;return d?`${d.toLocaleString()}d ${h}h`:h?`${h}h ${m}m`:`${m}m ${s%60}s`;}
function trackerSettings(raw){
 const key='idleon-tracker-v2:'+root.DailiesModel.accountKey(raw);let prefs={},notice='';
 try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{notice='Settings could not be read from browser storage.';}
 const defaults=M.settings(root.DashboardDefaults,{});M.registry(defaults).forEach(e=>e.config.checked=true);
 return {key,defaults,notice,config:M.settings(defaults,prefs.config),materials:prefs.materials&&typeof prefs.materials==='object'?prefs.materials:{}};
}
function loadHomeTrackers(raw){
 let request,deadline;
 const cancel=()=>{request?.terminate();clearTimeout(deadline);request=null;};
 const promise=new Promise((resolve,reject)=>{
  const finish=(error,result)=>{cancel();if(error)reject(new Error(error));else resolve(result);};
  try{
   const {config,materials}=trackerSettings(raw);
   config.characters={};
   request=new Worker('dashboard-worker.js');
   request.onmessage=({data})=>finish(data.error,data.result);
   request.onerror=()=>finish('Could not calculate trackers.');
   deadline=setTimeout(()=>finish('Tracker calculations timed out.'),60000);
   request.postMessage({id:1,raw,config,materials,observedAt:Date.now()});
  }catch{finish('Could not calculate trackers.');}
 });
 return {promise,cancel};
}
function render(host,raw){
 worker?.terminate();clearInterval(ticker);clearTimeout(timeout);const version=++generation;
 const {key,defaults,...settings}=trackerSettings(raw);
 let {notice,config,materials}=settings,result=null,busy=false,tab='account',filter='attention',world='all',character='all',search='',settingsOpen=false;
 let importRequest=0;
 const closeSettings=()=>{settingsOpen=false;importRequest++;};
 const save=()=>{try{localStorage.setItem(key,JSON.stringify({config,materials}));}catch{notice='Browser storage is unavailable. Export settings to keep your changes.';}};
 const name=k=>result?.itemNames?.[k]||pretty(k);
 const value=v=>typeof v==='boolean'?(v?'Available':'No'):typeof v==='number'?(Math.abs(v)>=1e7?v.toExponential(2):v.toLocaleString(undefined,{maximumFractionDigits:2})):name(v);
 function snippet(v){if(v==null)return '';if(Array.isArray(v)){const n=v.flat(Infinity).length;return n?`${n} ${n===1?'entry':'entries'} to review`:'';}if(typeof v==='object')return Object.entries(v).filter(([,x])=>M.meaningful(x)).slice(0,3).map(([k,x])=>`${pretty(k)}${typeof x==='number'?': '+value(x):Array.isArray(x)?': '+x.flat(Infinity).length:''}`).join(' · ');return value(v);}
 function card(row){const D=root.DashboardDetails,art=D.system(row);return `<article class="tracker-card is-${row.status}" data-tracker="${esc(row.id)}"><header><span class="tracker-world">${esc(row.character||row.group)}</span><span class="tracker-status">${STATUS[row.status]}</span></header><div class="tracker-card-title">${D.image(art)}<div><h3>${esc(row.label)}</h3><p class="tracker-description">${esc(row.message)}</p></div></div>${row.dueAt?`<strong class="tracker-countdown" data-deadline="${row.dueAt}">${duration(row.dueAt-Date.now())}</strong>`:`<p class="tracker-snippet">${esc(snippet(row.details))}</p>`}<footer>${row.details?`<details class="tracker-expanded-details" ${row.key==='shops'?'open':''}><summary>${row.key==='shops'?'Shopping list':'View details'}</summary><div class="tracker-detail-content" tabindex="0" role="region" aria-label="${esc(row.label)} details">${D.render(row.details,result?.itemNames,art)}</div></details>`:''}${row.page?`<button type="button" data-open="${esc(row.page)}">Open system ↗</button>`:''}${row.status==='setup'?'<button type="button" data-settings>Set targets</button>':''}</footer></article>`;}
 function characterCard(members){
  const first=members[0],D=root.DashboardDetails,art=D.system(first);
  const statuses=[...new Set(members.map(row=>row.status))],status=['ready','setup','unknown','waiting','clear','disabled'].find(value=>statuses.includes(value))||first.status;
  return `<article class="tracker-card tracker-character-group is-${status}" data-tracker="characters/${esc(first.key)}"><header><span class="tracker-world">${members.length} ${members.length===1?'character':'characters'}</span><span class="tracker-status">${statuses.length===1?STATUS[status]:'Mixed status'}</span></header><div class="tracker-card-title">${D.image(art)}<div><h3>${esc(first.label)}</h3></div></div><div class="tracker-character-list">${members.map(row=>`<details class="tracker-character" data-character-id="${esc(row.characterId)}"><summary><span>${esc(row.character)}</span></summary><div class="tracker-character-body">${statuses.length>1?`<p>${STATUS[row.status]}</p>`:''}${row.message&&row.message!==STATUS[row.status]?`<p>${esc(row.message)}</p>`:''}${row.dueAt?`<strong data-deadline="${row.dueAt}">${duration(row.dueAt-Date.now())}</strong>`:''}${row.details?`<div class="tracker-detail-content" tabindex="0" role="region" aria-label="${esc(row.character)} ${esc(row.label)} details">${D.render(row.details,result?.itemNames,art)}</div>`:''}</div></details>`).join('')}</div><footer>${first.page?`<button type="button" data-open="${esc(first.page)}">Open system ↗</button>`:''}${members.some(row=>row.status==='setup')?'<button type="button" data-settings>Set targets</button>':''}</footer></article>`;
 }
 function options(entry,i){return (entry.config.options||[]).map((o,j)=>`<div class="tracker-option"><label>${Object.hasOwn(o,'checked')?`<input type="checkbox" data-option="${i}:${j}" ${o.checked?'checked':''}>`:''}<span>${esc(pretty(o.name))}</span></label>${o.type==='input'?`<label class="tracker-threshold">${esc(o.props?.label||'Threshold')} <input type="number" data-number="${i}:${j}" value="${esc(o.props?.value)}" min="${o.props?.minValue??0}" ${o.props?.maxValue!=null?`max="${o.props.maxValue}"`:''} step="any"> ${esc(o.props?.endAdornment||'')}</label>`:''}${o.props?.value&&typeof o.props.value==='object'?`<details><summary>Choose ${esc(o.category||pretty(o.name))}</summary><div class="tracker-choices">${Object.entries(o.props.value).map(([k,v])=>`<label><input type="checkbox" data-choice="${i}:${j}" data-key="${esc(k)}" ${v?'checked':''}>${esc(name(k))}</label>`).join('')}</div></details>`:''}${o.helperText||o.props?.helperText?`<small>${esc(o.helperText||o.props.helperText)}</small>`:''}</div>`).join('');}
 function settingsHTML(){const entries=M.registry(config).map(viewEntry);return `<section class="tracker-settings" aria-label="Tracker settings"><header><div><h3>Make this your dashboard</h3><p>97 tracker groups. Settings are saved for this account in this browser.</p></div><button type="button" data-close-settings>Done</button></header><div class="tracker-settings-actions"><button type="button" data-enable-all>Enable every group</button><button type="button" data-export>Export settings</button><label class="tracker-file">Import settings<input type="file" id="trackerImport" accept=".json,application/json"></label><button type="button" data-reset>Restore defaults</button></div><div class="tracker-settings-groups">${['account','characters','masterClasses','timers'].map(section=>`<details><summary>${pretty(section)} <span>${entries.filter(e=>e.section===section).length} groups</span></summary>${entries.map((e,i)=>e.section===section?`<details class="tracker-setting"><summary>${esc(e.group)} · ${esc(M.LABELS[e.key]||pretty(e.key))}<span>${e.config.checked?'On':'Off'}</span></summary><label class="tracker-toggle"><input type="checkbox" data-enable="${i}" ${e.config.checked?'checked':''}>Enable this tracker</label>${options(e,i)}</details>`:'').join('')}</details>`).join('')}</div><details class="tracker-materials"><summary>Material targets <span>${Object.keys(materials).length}</span></summary><p>Choose an item and alert below a minimum or above a maximum. Leave both at zero to show its saved quantity.</p><form id="trackerMaterialForm"><label>Item <input name="item" list="trackerItems" required placeholder="Type an item name" autocomplete="off"></label><datalist id="trackerItems">${Object.entries(result?.itemNames||{}).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</datalist><label>Minimum <input name="lower" type="number" min="0" value="0" step="any" required></label><label>Maximum <input name="upper" type="number" min="0" value="0" step="any" required></label><button>Add target</button></form>${Object.entries(materials).map(([k,v])=>`<div class="tracker-target"><span>${esc(name(k))} · Min ${esc(value(v.lowerBound||0))} / Max ${esc(value(v.upperBound||0))}</span><button type="button" data-remove-target="${esc(k)}">Remove</button></div>`).join('')}</details><button type="button" class="tracker-apply" data-apply-settings>Apply settings</button></section>`;}
 function paint(){
  if(version!==generation||!['home','dailies'].includes(host.dataset.page))return;
  const all=(result?.rows||[]).map(viewEntry),active=all.filter(r=>r.enabled),counts={ready:active.filter(r=>r.status==='ready').length,waiting:active.filter(r=>r.status==='waiting').length,unknown:active.filter(r=>['unknown','setup'].includes(r.status)).length};
  const rows=all.filter(r=>r.section===tab&&(world==='all'||r.group===world)&&(character==='all'||String(r.characterId)===character)&&(filter==='all'||filter==='attention'&&r.status==='ready'||filter==='unknown'&&['unknown','setup'].includes(r.status)||r.status===filter)&&`${r.label} ${r.group} ${r.character||''} ${snippet(r.details)}`.toLowerCase().includes(search.toLowerCase()));
  const grouped=new Map();if(tab==='characters')for(const row of rows){if(!grouped.has(row.key))grouped.set(row.key,[]);grouped.get(row.key).push(row);}
  const cards=tab==='characters'?[...grouped.values()].map(characterCard):rows.map(card);
  host.innerHTML=`<section class="tracker-dashboard"><header class="tracker-heading"><div><h2>${host.dataset.page==='home'?'Dailies':'Activity dashboard'}</h2></div><button type="button" data-settings aria-expanded="${settingsOpen}">Customize trackers</button></header><div class="tracker-metrics">${[['ready',counts.ready,'Needs attention','From your saved progress'],['waiting',counts.waiting,'In progress','Collections and cooldowns'],['unknown',counts.unknown,'Needs data / setup','Missing data or personal targets'],['all',M.registry(config).filter(e=>e.config.checked).length,'Tracker groups enabled','45 account · 16 character · 36 timer']].map(([id,n,label,note])=>`<button type="button" data-filter-shortcut="${id}" class="tracker-metric"><span>${label}</span><strong>${n}</strong></button>`).join('')}</div><div class="tracker-save-note" role="status">${busy?'Calculating your account…':result?`${result.stamp.known?'Save from':'Loaded at'} ${esc(new Date(result.stamp.at).toLocaleString())}. ${!result.stamp.known?'Save time unavailable; countdowns are approximate. ':''}Apply a fresh save to confirm changes. Timers are estimates at saved rates.`:'Load a complete save to see your account status.'}</div>${notice?`<p class="tracker-notice" role="status">${esc(notice)}</p>`:''}${settingsOpen?settingsHTML():''}<nav class="tracker-tabs" aria-label="Tracker views">${['account','characters','masterClasses','timers'].map(t=>`<button type="button" data-tab="${t}" aria-pressed="${tab===t}" class="${tab===t?'active':''}">${pretty(t)} <span>${all.filter(r=>r.section===t&&r.status==='ready').length}</span></button>`).join('')}</nav><div class="tracker-filters"><label class="tracker-search"><span>Find a tracker</span><input id="trackerSearch" type="search" placeholder="Search activities…" value="${esc(search)}"></label><label>Show<select id="trackerStatus">${[['attention','Needs attention'],['all','All trackers'],['waiting','In progress'],['clear','No alert'],['unknown','Needs data / setup'],['disabled','Disabled']].map(([v,l])=>`<option value="${v}" ${filter===v?'selected':''}>${l}</option>`).join('')}</select></label>${tab==='characters'?`<label>Character<select id="trackerCharacter"><option value="all">All characters</option>${(result?.characters||[]).map(c=>`<option value="${c.id}" ${character===String(c.id)?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`:`<label>Area<select id="trackerWorld"><option value="all">All areas</option>${[...new Set(M.registry(config).map(viewEntry).filter(e=>e.section===tab).map(e=>e.group))].map(w=>`<option ${world===w?'selected':''}>${esc(w)}</option>`).join('')}</select></label>`}<small>${cards.length} ${tab==='characters'?'activities':'results'}</small></div><div class="tracker-results" aria-busy="${busy}">${(rows.length?`<div class="tracker-group"><div class="tracker-grid">${cards.join('')}</div></div>`:'')||`<div class="tracker-empty"><span>◇</span><h3>${busy?'Reading your account':!result?.characters.length?'Your account overview starts here':'Nothing in this view'}</h3><p>${busy?'Calculations run locally in the background.':!result?.characters.length?'Connect your account or import a full save.':'Try All trackers, another area, or adjust your alert settings.'}</p></div>`}</div>${!busy&&!result?'<button type="button" data-retry>Retry calculations</button>':''}</section>`;
  host.querySelector('.tracker-dashboard').dataset.saveAt=String(result?.stamp.at||'');
  const on=(s,f)=>host.querySelectorAll(s).forEach(el=>el.onclick=f);
  on('[data-settings]',()=>{if(settingsOpen)closeSettings();else settingsOpen=true;paint();host.querySelector('.tracker-settings')?.scrollIntoView({block:'start',behavior:'smooth'});});
  on('[data-close-settings]',()=>{closeSettings();run();});
  on('[data-tab]',e=>{tab=e.currentTarget.dataset.tab;world='all';character='all';paint();});
  on('[data-filter-shortcut]',e=>{filter=e.currentTarget.dataset.filterShortcut;filter=filter==='ready'?'attention':filter;if(filter==='waiting')tab='timers';world='all';character='all';paint();});
  on('[data-open]',e=>root.dispatchEvent(new CustomEvent('idleon:navigate',{detail:e.currentTarget.dataset.open})));
  on('[data-retry]',run);
  for(const [id,set] of [['trackerStatus',v=>filter=v],['trackerWorld',v=>world=v],['trackerCharacter',v=>character=v]]){const el=host.querySelector('#'+id);if(el)el.onchange=e=>{set(e.target.value);paint();host.querySelector('#'+id)?.focus();};}
  host.querySelector('#trackerSearch').oninput=e=>{search=e.target.value;paint();const el=host.querySelector('#trackerSearch');el.focus();};
  const entries=M.registry(config);
  host.querySelectorAll('[data-enable]').forEach(el=>el.onchange=()=>{entries[+el.dataset.enable].config.checked=el.checked;save();el.closest('details').querySelector('summary span').textContent=el.checked?'On':'Off';});
  for(const [attr,handle] of [['option',(o,el)=>o.checked=el.checked],['number',(o,el)=>{if(el.checkValidity()&&el.value!=='')o.props.value=Number(el.value);}],['choice',(o,el)=>o.props.value[el.dataset.key]=el.checked]])host.querySelectorAll('[data-'+attr+']').forEach(el=>el.onchange=()=>{const [i,j]=el.dataset[attr].split(':').map(Number);handle(entries[i].config.options[j],el);save();});
  on('[data-apply-settings]',()=>{closeSettings();run();});
  on('[data-enable-all]',()=>{importRequest++;entries.forEach(e=>e.config.checked=true);save();paint();});
  on('[data-reset]',()=>{importRequest++;config=M.settings(defaults,{});save();paint();});
  on('[data-export]',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({...config,materialTargets:materials},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='idleon-dashboard-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  const importer=host.querySelector('#trackerImport');
  if(importer)importer.onchange=async()=>{
   const request=++importRequest,file=importer.files[0];
   const isCurrent=()=>request===importRequest&&version===generation&&settingsOpen&&host.isConnected&&['home','dailies'].includes(host.dataset.page);
   if(!file)return;
   try{
    if(file.size>2000000)throw new Error();
    const source=await file.text();
    if(!isCurrent())return;
    const parsed=JSON.parse(source);
    if(!parsed.account||!parsed.characters||!parsed.timers)throw new Error();
    config=M.settings(defaults,parsed);
    if(parsed.materialTargets&&typeof parsed.materialTargets==='object')materials=parsed.materialTargets;
    notice='Settings imported. Apply settings to recalculate.';save();paint();
   }catch{
    if(!isCurrent())return;
    notice='Could not import this file. Choose a dashboard settings JSON export.';paint();
   }
  };
  const form=host.querySelector('#trackerMaterialForm');if(form)form.onsubmit=e=>{e.preventDefault();const f=new FormData(form),item=String(f.get('item')),lower=Number(f.get('lower')),upper=Number(f.get('upper'));if(!Object.hasOwn(result?.itemNames||{},item)){form.elements.item.setCustomValidity('Choose an item from the list after loading your account.');form.reportValidity();return;}form.elements.item.setCustomValidity('');if(upper&&lower>upper){notice='Minimum must not exceed maximum.';paint();return;}materials[item]={lowerBound:lower,upperBound:upper,includeNearly:false,note:''};config.account.General.materialTracker.checked=true;save();paint();};if(form)form.elements.item.oninput=()=>form.elements.item.setCustomValidity('');
  on('[data-remove-target]',e=>{delete materials[e.currentTarget.dataset.removeTarget];save();paint();});
 }
 function run(){
  worker?.terminate();clearTimeout(timeout);busy=true;result=null;save();paint();
  try{worker=new Worker('dashboard-worker.js');const current=worker;
   timeout=setTimeout(()=>{if(worker!==current||version!==generation)return;current.terminate();busy=false;notice='Calculations took too long. Retry or load a fresh export.';paint();},60000);
   current.onmessage=e=>{if(version!==generation||worker!==current)return;clearTimeout(timeout);busy=false;if(e.data.error)notice=e.data.error;else{result=e.data.result;notice=result.errors.length?`${result.errors.length} trackers could not be calculated. They are marked Needs data.`:'';}current.terminate();paint();};
   current.onerror=()=>{if(version!==generation||worker!==current)return;clearTimeout(timeout);busy=false;notice='The calculation worker could not load. Refresh the page and retry.';current.terminate();paint();};
   current.postMessage({id:version,raw,config,materials,observedAt:Date.now()});
  }catch{busy=false;notice='This browser could not start local calculations. Refresh and retry.';paint();}
 }
 run();ticker=setInterval(()=>{if(version!==generation||!host.querySelector('.tracker-dashboard')){clearInterval(ticker);worker?.terminate();clearTimeout(timeout);return;}host.querySelectorAll('[data-deadline]').forEach(el=>el.textContent=duration(Number(el.dataset.deadline)-Date.now()));},1000);
}
function dispose(){generation++;worker?.terminate();clearInterval(ticker);clearTimeout(timeout);}
root.Dashboard={render,duration,dispose,loadHomeTrackers};
})(window);
