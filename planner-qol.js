(function(root){
  'use strict';
  const KEY='idleon-planner-qol-v1', SNAPSHOT_KEY='idleon-planner-snapshot-v1';
  const NOTE_LIMIT=100000;
  const BACKUP_LIMIT=32*1024*1024;
  const EXTRA_KEYS=['idleon-dailies-v1','idleon-planner-quick-notes-v1','idleon-planner-quick-notes-collapsed-v1','idleon-planner-quick-notes-position-v1','idleon-account-review-plan-v1'];
  const saveClock=()=>root.PlannerSaveClock||(typeof module!=='undefined'&&module.exports?require('./save-clock'):null);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const parse=value=>{try{return typeof value==='string'?JSON.parse(value):value;}catch{return null;}};
  const knownAccount=account=>typeof account==='string'&&account.trim()!==''&&account!=='unnamed-export';
  const sameAccount=(left,right)=>knownAccount(left)&&left===right;
  const isBaseline=(save,account)=>save?.version===1&&sameAccount(save.account,account)
    &&Number.isFinite(save.importedAt)&&save.rows&&typeof save.rows==='object'&&!Array.isArray(save.rows);
  const defaults=()=>({favorites:[],notes:{},goals:[],tasks:[],pages:{},groups:{},lastPage:'home',resetHour:0,resetDay:1});
  const safeKey=k=>!['__proto__','prototype','constructor'].includes(k);
  function validate(value){
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid planner settings.');
    const out=defaults();
    for(const key of ['favorites','goals','tasks'])if(value[key]!==undefined){if(!Array.isArray(value[key])||value[key].length>500)throw Error('Invalid '+key);out[key]=value[key];}
    if(out.favorites.some(x=>typeof x!=='string'||x.length>100))throw Error('Invalid favorites.');
    for(const key of ['notes','pages','groups'])if(value[key]!==undefined){if(!value[key]||typeof value[key]!=='object'||Array.isArray(value[key])||Object.keys(value[key]).some(k=>!safeKey(k)))throw Error('Invalid '+key);out[key]=value[key];}
    if(Object.values(out.notes).some(x=>typeof x!=='string'))throw Error('Invalid notes.');
    for(const g of out.goals)if(!g||typeof g.id!=='string'||typeof g.name!=='string'||typeof g.page!=='string'||!Number.isFinite(g.current)||!Number.isFinite(g.target)||g.current<0||g.target<=0||(g.metric!==undefined&&typeof g.metric!=='string'))throw Error('Invalid goal.');
    for(const t of out.tasks)if(!t||typeof t.id!=='string'||typeof t.name!=='string'||!['once','daily','weekly'].includes(t.repeat)||(t.done!==null&&!Number.isFinite(t.done)))throw Error('Invalid task.');
    for(const p of Object.values(out.pages))if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!safeKey(k))||Object.values(p).some(v=>!['string','boolean'].includes(typeof v)))throw Error('Invalid page preferences.');
    if(Object.values(out.groups).some(v=>typeof v!=='boolean'))throw Error('Invalid sidebar preferences.');
    if(typeof value.lastPage==='string')out.lastPage=value.lastPage;
    if(Number.isInteger(value.resetHour)&&value.resetHour>=0&&value.resetHour<=23)out.resetHour=value.resetHour;
    if(Number.isInteger(value.resetDay)&&value.resetDay>=0&&value.resetDay<=6)out.resetDay=value.resetDay;
    return out;
  }
  function restoreStorage(storage,values){
    const saved=Object.fromEntries(Object.keys(values).map(key=>[key,storage.getItem(key)]));
    const entrySize=(key,value)=>value===null?0:key.length+value.length;
    const growth=key=>entrySize(key,values[key])-entrySize(key,saved[key]);
    const keys=Object.keys(values).filter(key=>saved[key]!==values[key]).sort((a,b)=>growth(a)-growth(b));
    const write=(key,value)=>value===null?storage.removeItem(key):storage.setItem(key,value);
    const applied=[];
    try{
      for(const key of keys){write(key,values[key]);applied.push(key);}
    }catch{
      let rolledBack=true;
      for(const key of applied.reverse())try{write(key,saved[key]);}catch{rolledBack=false;}
      if(!rolledBack)throw Error('Could not restore all settings. Some previous settings could not be recovered.');
      throw Error('Could not restore because browser storage is full or unavailable.');
    }
  }
  function periodStart(now,repeat,hour=0,day=1){
    const date=new Date(now);date.setHours(hour,0,0,0);if(date.getTime()>now)date.setDate(date.getDate()-1);
    if(repeat==='weekly')date.setDate(date.getDate()-(date.getDay()-day+7)%7);
    return date.getTime();
  }
  function isDone(task,now,settings){return task.done!==null&&(task.repeat==='once'||task.done>=periodStart(now,task.repeat,settings.resetHour,settings.resetDay));}
  function levelNumber(value){
    if(typeof value==='number')return Number.isFinite(value)?value:null;
    const match=String(value??'').match(/^(?:Lv\.?\s*|Level\s*)?([\d,]+(?:\.\d+)?)(?=\s*(?:\/|·|$|MAX))/i);
    return match?Number(match[1].replaceAll(',','')):null;
  }
  function completed(row){
    if(['maxed','completed','complete'].includes(row.status))return true;
    const label=String(row.level??'');if(/\bMAX(?:ED)?\b/.test(label))return true;
    const m=label.match(/^(?:Lv\.?\s*)?([\d,]+)\s*\/\s*([\d,]+)\s*$/i);
    return !!m&&Number(m[2].replaceAll(',',''))>0&&Number(m[1].replaceAll(',',''))>=Number(m[2].replaceAll(',',''));
  }
  function snapshot(raw,groups,now=Date.now()){
    const data=parse(raw.data)||raw, names=Array.isArray(raw.charNames)?raw.charNames:[], rows={}, seen=new Map();
    for(const [page,list] of Object.entries(groups||{}))if(Array.isArray(list))for(const row of list){
      if(!row?.name)continue;
      const base=JSON.stringify([page,row.source||'',row.name]),n=seen.get(base)||0;seen.set(base,n+1);
      rows[base+':'+n]={page,name:String(row.name),source:String(row.source||''),level:String(row.level??''),value:levelNumber(row.level),status:String(row.status||''),complete:completed(row),effect:String(row.effect||'')};
    }
    for(const key of Object.keys(data)){const m=key.match(/^Lv0_(\d+)$/);if(!m)continue;const lv=parse(data[key]),value=Number(lv?.[0]);if(Number.isFinite(value))rows['character:'+m[1]]={page:'characters',name:names[Number(m[1])]||'Character '+(Number(m[1])+1),source:'Character level',level:String(value),value,status:'active',complete:false,effect:''};}
    const account=knownAccount(names[0])?names[0]:null;
    return {version:1,account,importedAt:now,savedAt:saveClock()?.snapshotAt(raw,now)??null,rows};
  }
  function compare(previous,current){
    if(!sameAccount(previous?.account,current.account))return [];
    const changes=[];
    for(const [id,row] of Object.entries(current.rows)){const old=previous.rows[id];if(!old)continue;
      const unlock=['missing','locked'].includes(old.status)&&!['missing','locked'].includes(row.status);
      if(old.level!==row.level||unlock||old.complete!==row.complete)changes.push({...row,id,before:old.level,kind:!old.complete&&row.complete?'Completed':unlock?'Unlocked':row.value!==null&&old.value!==null&&row.value>old.value?'Level gained':'Changed'});
    }
    return changes;
  }
  function init({pages,navigate}){
    const doc=root.document;if(!doc)return;
    const registry={home:{title:'Home'},jelly:{title:'Jelly Operator'},...pages};
    const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
    const notice=message=>{doc.getElementById('qolStatus').textContent=message;};
    function readSettings(){
      try{return validate(parse(localStorage.getItem(KEY))||defaults());}catch{return null;}
    }
    let settings=readSettings()||defaults();
    let current=Object.hasOwn(registry,settings.lastPage)?settings.lastPage:'home';
    let latest=null,previous=null,visibleSave=null,changes=[],importToken=0,comparisonStatus='empty',restoring=false,restoreBudget=0,pending=false;
    let searchRows=[],searchQuery='';
    const baselines=new Map();
    const unsavedEdits=[];
    const withSettingsLock=work=>root.navigator?.locks?root.navigator.locks.request(KEY,work):work();
    function refreshSettings(){
      const stored=readSettings();
      if(!stored)return;
      for(const edit of unsavedEdits)edit(stored);
      settings=stored;
    }
    function applySettingsEdit(edit){
      refreshSettings();
      const next=structuredClone(settings);
      edit(next);
      const serialized=JSON.stringify(next);
      if(!unsavedEdits.length&&serialized===JSON.stringify(settings))return;
      try{validate(next);}catch(error){notice(error.message);return;}
      settings=next;
      try{localStorage.setItem(KEY,serialized);unsavedEdits.length=0;}
      catch{unsavedEdits.push(edit);notice('Browser storage is full or unavailable. Export a backup to keep your changes.');}
    }
    const editSettings=edit=>withSettingsLock(()=>applySettingsEdit(edit));
    const title=key=>registry[key]?.title||key;
    const go=key=>{if(registry[key])navigate(key);};
    const shell=doc.querySelector('.shell');
    const bar=doc.createElement('section');bar.className='qol-bar';bar.setAttribute('aria-label','Planner shortcuts');
    bar.innerHTML='<div class="qol-actions"><button id="qolSearchOpen" class="secondary" aria-label="Search pages and bonuses" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span>Search pages & bonuses…</span><kbd>Ctrl K</kbd></button><button id="qolFavorite" class="secondary" aria-pressed="false">☆ Favorite</button><button id="qolNotesOpen" class="secondary">Page notes</button><button id="qolPlanOpen" class="secondary">Goals & checklist</button><button id="qolChangesOpen" class="secondary">Changes</button><button id="qolBackupOpen" class="secondary">Backup</button></div><div class="qol-meta"><span id="qolPageName">Home</span><span id="qolFreshness">No save loaded</span></div><p id="qolStatus" role="status"></p>';
    shell.prepend(bar);
    const dialog=doc.createElement('dialog');dialog.className='qol-dialog';dialog.setAttribute('aria-labelledby','qolDialogTitle');doc.body.append(dialog);
    const homeGoals=doc.createElement('section');homeGoals.className='qol-home-goals';homeGoals.setAttribute('aria-label','Pinned goals');doc.getElementById('characterDashboard')?.before(homeGoals);
    const homeFavorites=doc.createElement('div');homeFavorites.id='qolFavoritesDropdown';homeFavorites.className='qol-favorites-dropdown';homeFavorites.setAttribute('popover','auto');homeFavorites.setAttribute('aria-label','Favorites');doc.body.append(homeFavorites);
    const favoriteButton=doc.getElementById('qolFavorite');favoriteButton.removeAttribute('aria-pressed');favoriteButton.setAttribute('aria-expanded','false');favoriteButton.setAttribute('aria-controls',homeFavorites.id);
    homeFavorites.addEventListener('toggle',e=>favoriteButton.setAttribute('aria-expanded',String(e.newState==='open')));
    const button=(id,fn)=>doc.getElementById(id).addEventListener('click',fn);
    function openDialog(heading,html){
      dialog.innerHTML=`<header><h2 id="qolDialogTitle">${esc(heading)}</h2><button class="secondary" data-close aria-label="Close dialog">Close</button></header><div class="qol-dialog-body">${html}</div>`;
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();if(!dialog.open)dialog.showModal();
    }
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
    function paintFavorites(){
      const saved=settings.favorites.filter(k=>registry[k]),isSaved=saved.includes(current);
      homeFavorites.innerHTML=`<button type="button" id="qolFavoriteCurrent">${isSaved?'★ Remove current page':'☆ Add current page'}</button><nav aria-label="Favorite pages">${saved.map(k=>`<button type="button" data-go="${esc(k)}">${esc(title(k))}<span aria-hidden="true">↗</span></button>`).join('')||'<p>No favorites yet.</p>'}</nav>`;
      homeFavorites.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{homeFavorites.hidePopover();go(b.dataset.go);});
      homeFavorites.querySelector('#qolFavoriteCurrent').onclick=async()=>{
        const page=current;
        await editSettings(next=>{
          if(isSaved)next.favorites=next.favorites.filter(k=>k!==page);
          else if(!next.favorites.includes(page))next.favorites.push(page);
        });
        paintFavorites();homeFavorites.querySelector('#qolFavoriteCurrent').focus();
      };
      favoriteButton.textContent='★ Favorites ▾';
    }
    button('qolFavorite',()=>{
      if(homeFavorites.matches(':popover-open')){homeFavorites.hidePopover();return;}
      refreshSettings();paintFavorites();const rect=favoriteButton.getBoundingClientRect();homeFavorites.style.left=Math.max(8,Math.min(rect.left,root.innerWidth-288))+'px';homeFavorites.style.top=(rect.bottom+6)+'px';homeFavorites.style.maxHeight=Math.max(120,root.innerHeight-rect.bottom-14)+'px';homeFavorites.showPopover();
    });
    function search(){
      openDialog('Find a page or bonus','<label>Search pages, systems, and imported bonuses<input id="qolQuery" type="search" autocomplete="off" placeholder="Printer, stamps, damage…"></label><p class="qol-help">Enter opens the first result. Tab moves through results. Escape closes.</p><div id="qolResults"></div>');
      const input=doc.getElementById('qolQuery');input.value=searchQuery;input.oninput=()=>{searchQuery=input.value;paintSearch();};input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();dialog.querySelector('[data-open-result]')?.click();}if(e.key==='ArrowDown'){e.preventDefault();dialog.querySelector('[data-open-result]')?.focus();}};paintSearch();input.focus();
    }
    function paintSearch(){
      const host=doc.getElementById('qolResults');if(!host)return;
      const query=searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean),matches=text=>query.every(q=>text.toLowerCase().includes(q));
      const result=[...Object.entries(registry).filter(([key,p])=>matches(`${key} ${p.title} ${p.world||''} ${p.copy||''}`)).map(([page,p])=>({page,name:p.title,source:p.world||'Page'})),...(query.length?searchRows.filter(r=>matches(`${r.name} ${r.source} ${r.effect}`)):[])].slice(0,60);
      host.innerHTML=result.map((r,i)=>`<article class="qol-result"><button class="secondary" data-open-result="${i}"><strong>${esc(r.name)}</strong><small>${esc(r.source)}${r.level?' · '+esc(r.level):''}</small></button>${r.value!=null?`<button class="secondary" data-track="${i}">Track goal</button>`:''}</article>`).join('')||'<p>No matches. Import a save to search its decoded bonuses.</p>';
      host.querySelectorAll('[data-open-result]').forEach(b=>b.onclick=()=>{dialog.close();go(result[Number(b.dataset.openResult)].page);});
      host.querySelectorAll('[data-track]').forEach(b=>b.onclick=()=>goalForm(result[Number(b.dataset.track)]));
    }
    button('qolSearchOpen',search);doc.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();}});
    function notes(){
      refreshSettings();
      const page=current;openDialog(title(page)+' notes',`<label>Notes for this page<textarea id="qolPageNote" rows="12" maxlength="${NOTE_LIMIT}" placeholder="What do you want to remember here?"></textarea></label><p class="qol-help">Saved in this browser as you type.</p>`);
      const input=doc.getElementById('qolPageNote');input.value=settings.notes[page]||'';
      input.oninput=async()=>{const value=input.value;await editSettings(next=>{next.notes[page]=value;});paintNotes();};
      input.focus();
    }
    const paintNotes=()=>doc.getElementById('qolNotesOpen').textContent=settings.notes[current]?'Page notes •':'Page notes';
    button('qolNotesOpen',notes);
    function goalValue(g){return g.current;}
    function paintHomeGoals(){
      homeGoals.hidden=!settings.goals.length;
      homeGoals.innerHTML=settings.goals.length?`<div class="qol-section-head"><h3>Pinned goals</h3><button class="secondary" data-manage-goals>Manage goals</button></div><div class="qol-goals">${settings.goals.slice(0,6).map(g=>{const value=goalValue(g);return `<button class="secondary qol-goal" data-home-goal="${esc(g.page)}"><strong>${esc(g.name)}</strong><span>${value.toLocaleString()} / ${g.target.toLocaleString()}${value>=g.target?' · Complete':''}</span><progress value="${Math.min(value,g.target)}" max="${g.target}"></progress></button>`;}).join('')}</div>`:'';
      homeGoals.querySelector('[data-manage-goals]')?.addEventListener('click',plan);homeGoals.querySelectorAll('[data-home-goal]').forEach(b=>b.onclick=()=>go(b.dataset.homeGoal));
    }
    function goalForm(metric=null,existing=null){
      const g=existing||{name:metric?.name||'',current:metric?.value||0,target:(metric?.value||0)+1,page:metric?.page||current};
      const account=existing?existing.account:latest?.account,metricId=metric?.id||g.metric,tracked=metricId&&knownAccount(account);
      const help=tracked?'Current value updates from matching imported saves.':metric||g.metric?'Edit progress manually. Automatic tracking needs a save with character names.':'Edit the current value as you make progress.';
      openDialog(existing?'Edit goal':'Pin a goal',`<form id="qolGoalForm"><label>Goal name<input name="name" required maxlength="160" value="${esc(g.name)}"></label><div class="qol-fields"><label>Current value<input name="current" type="number" min="0" step="any" required value="${goalValue(g)}" ${tracked?'readonly':''}></label><label>Target<input name="target" type="number" min="0.000001" step="any" required value="${g.target}"></label></div><label>Related page<select name="page">${Object.keys(registry).map(k=>`<option value="${esc(k)}" ${k===g.page?'selected':''}>${esc(title(k))}</option>`).join('')}</select></label><p class="qol-help">${help}</p><button class="primary">Save goal</button></form>`);
      doc.getElementById('qolGoalForm').onsubmit=async e=>{
        e.preventDefault();
        const f=new FormData(e.target),item={id:existing?.id||crypto.randomUUID(),name:String(f.get('name')).trim(),current:Number(f.get('current')),target:Number(f.get('target')),page:String(f.get('page'))};
        if(!item.name)return;
        if(tracked){item.metric=metricId;item.account=account;}
        await editSettings(next=>{
          if(!existing){
            const baseline=tracked?latestBaseline(account):null,current=baseline?.rows[metricId]?.value;
            next.goals.push(current!=null?{...item,current,currentImportedAt:baseline.importedAt}:item);
            return;
          }
          next.goals=next.goals.map(goal=>goal.id===existing.id?{...goal,...item,current:tracked?goal.current:item.current}:goal);
        });
        plan();
      };
    }
    function plan(){
      refreshSettings();paintHomeGoals();
      const now=Date.now();
      openDialog('Goals & checklist',`<div class="qol-section-head"><h3>Pinned goals</h3><button class="secondary" id="qolAddGoal">Add goal</button></div><div class="qol-goals">${settings.goals.map(g=>{const value=goalValue(g);return `<article class="qol-goal"><strong>${esc(g.name)}</strong><span>${value.toLocaleString()} → ${g.target.toLocaleString()}${value>=g.target?' · Complete':''}</span><progress value="${Math.min(value,g.target)}" max="${g.target}"></progress><small>${g.metric&&knownAccount(g.account)?(sameAccount(g.account,latest?.account)&&latest.rows[g.metric]?'Updates from imported save':'Waiting for a matching save'):'Manual progress'}</small><div><button class="secondary" data-goal-page="${esc(g.page)}">${esc(title(g.page))}</button><button class="secondary" data-edit-goal="${esc(g.id)}">Edit</button><button class="secondary" data-delete-goal="${esc(g.id)}">Remove</button></div></article>`;}).join('')||'<p>No pinned goals yet. Add one or use “Track goal” in Search.</p>'}</div><h3>Repeating checklist</h3><p class="qol-help">Personal reminders. Resets use your device’s local time; set these to match your routine.</p><form id="qolTaskForm" class="qol-fields"><label>Task<input name="name" required maxlength="160" placeholder="Check refinery salts"></label><label>Repeat<select name="repeat"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="once">Once</option></select></label><button class="primary">Add task</button></form><div class="qol-fields"><label>Reset hour (local)<select id="qolResetHour">${Array.from({length:24},(_,i)=>`<option value="${i}" ${i===settings.resetHour?'selected':''}>${String(i).padStart(2,'0')}:00</option>`).join('')}</select></label><label>Weekly reset<select id="qolResetDay">${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>`<option value="${i}" ${i===settings.resetDay?'selected':''}>${d}</option>`).join('')}</select></label><button id="qolResetTasks" class="secondary">Reset checks now</button></div><div>${settings.tasks.map(t=>`<div class="qol-task"><label><input type="checkbox" data-task="${esc(t.id)}" ${isDone(t,now,settings)?'checked':''}> ${esc(t.name)} <small>${t.repeat}</small></label><button class="secondary" data-delete-task="${esc(t.id)}" aria-label="Remove ${esc(t.name)}">Remove</button></div>`).join('')||'<p>No repeating tasks yet.</p>'}</div><h3>Account Review · My Plan</h3><p>Your saved upgrade recommendations remain in Account Review.</p><button id="qolReviewPlan" class="secondary">Open My Plan</button>`);
      button('qolAddGoal',()=>goalForm());button('qolReviewPlan',()=>{dialog.close();go('accountReview');});
      dialog.querySelectorAll('[data-goal-page]').forEach(b=>b.onclick=()=>{dialog.close();go(b.dataset.goalPage);});
      dialog.querySelectorAll('[data-edit-goal]').forEach(b=>b.onclick=()=>goalForm(null,settings.goals.find(g=>g.id===b.dataset.editGoal)));
      dialog.querySelectorAll('[data-delete-goal]').forEach(b=>b.onclick=async()=>{await editSettings(next=>{next.goals=next.goals.filter(g=>g.id!==b.dataset.deleteGoal);});plan();});
      dialog.querySelectorAll('[data-task]').forEach(b=>b.onchange=()=>{
        const done=b.checked?Date.now():null;
        editSettings(next=>{const task=next.tasks.find(t=>t.id===b.dataset.task);if(task)task.done=done;});
      });
      dialog.querySelectorAll('[data-delete-task]').forEach(b=>b.onclick=async()=>{await editSettings(next=>{next.tasks=next.tasks.filter(t=>t.id!==b.dataset.deleteTask);});plan();});
      doc.getElementById('qolTaskForm').onsubmit=async e=>{
        e.preventDefault();const f=new FormData(e.target),name=String(f.get('name')).trim();if(!name)return;
        const task={id:crypto.randomUUID(),name,repeat:String(f.get('repeat')),done:null};
        await editSettings(next=>next.tasks.push(task));plan();
      };
      for(const [id,key] of [['qolResetHour','resetHour'],['qolResetDay','resetDay']])doc.getElementById(id).onchange=async e=>{const value=Number(e.target.value);await editSettings(next=>{next[key]=value;});plan();};
      button('qolResetTasks',async()=>{await editSettings(next=>next.tasks.forEach(t=>{t.done=null;}));plan();});
    }
    button('qolPlanOpen',plan);
    function paintChanges(){
      doc.getElementById('qolChangesOpen').textContent=changes.length?`Changes (${changes.length})`:'Changes';
      const body=dialog.querySelector('[data-qol-changes]');
      if(!dialog.open||!body)return;
      const message=comparisonStatus==='loading'?'Reading save comparison…':comparisonStatus==='error'?'Could not compare this save.':!latest?'Import a save to start tracking progress.':!knownAccount(latest.account)?'Load a save with character names to compare progress.':!previous?'Baseline saved. Import another save from this account to compare progress.':`${changes.length} changes since ${new Date(previous.importedAt).toLocaleString()}.`;
      body.innerHTML=`<p role="status">${esc(message)}</p><p class="qol-help">Compares character levels and decoded system levels, unlocks, and completion states. Values reflect the imported saves.</p><div>${changes.slice(0,500).map(r=>`<article class="qol-change"><span class="qol-tag">${esc(r.kind)}</span><strong>${esc(r.name)}</strong><span>${esc(r.before||'—')} → ${esc(r.level||'—')}</span><button class="secondary" data-change-page="${esc(r.page)}">${esc(title(r.page))}</button></article>`).join('')}${changes.length>500?'<p>Showing the first 500 changes.</p>':''}</div>`;
      body.querySelectorAll('[data-change-page]').forEach(b=>b.onclick=()=>{dialog.close();go(b.dataset.changePage);});
    }
    function showChanges(){
      openDialog('What changed?','<div data-qol-changes></div>');
      paintChanges();
    }
    button('qolChangesOpen',showChanges);
    function backup(){
      openDialog('Personal settings backup','<p>Export favorites, page preferences, notes, goals, checklists, and Account Review’s My Plan. Game saves and import history are not included.</p><button id="qolExport" class="primary">Download backup</button><label class="qol-import">Restore backup<input id="qolRestore" type="file" accept=".json,application/json"></label><p id="qolBackupStatus" role="status"></p><div id="qolRestorePreview"></div>');
      const picker=doc.getElementById('qolRestore'),status=doc.getElementById('qolBackupStatus'),preview=doc.getElementById('qolRestorePreview');
      let request=0;
      button('qolExport',()=>{
        refreshSettings();const extra={};
        for(const k of EXTRA_KEYS){const value=read(k);if(value!==null)extra[k]=value;}
        const blob=new Blob([JSON.stringify({format:'idleon-planner-backup',version:1,settings,extra})],{type:'application/json'});
        if(blob.size>BACKUP_LIMIT){status.textContent='The backup exceeds the 32 MiB file limit.';return;}
        const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download='idleon-planner-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
      picker.onchange=async()=>{
        const token=++request,file=picker.files[0];
        const currentRequest=()=>token===request&&dialog.open&&dialog.contains(picker);
        preview.replaceChildren();status.textContent='';
        if(!file)return;
        status.textContent='Reading backup…';
        try{
          if(file.size>BACKUP_LIMIT)throw Error('The backup exceeds the 32 MiB file limit.');
          const text=await file.text();
          if(!currentRequest())return;
          const payload=JSON.parse(text);
          if(payload?.format!=='idleon-planner-backup'||payload.version!==1)throw Error('Choose a version 1 planner backup.');
          const next=validate(payload.settings),extra=payload.extra||{};
          for(const [k,v] of Object.entries(extra))if(!EXTRA_KEYS.includes(k)||typeof v!=='string')throw Error('Backup contains unsupported settings.');
          const planValue=extra['idleon-account-review-plan-v1'];if(planValue){const planData=parse(planValue);if(!Array.isArray(planData)||planData.some(x=>!x||typeof x.id!=='string'||typeof x.name!=='string'))throw Error('Invalid My Plan backup.');}
          status.textContent=`Ready to restore ${next.favorites.length} favorites, ${Object.keys(next.notes).length} page notes, ${next.goals.length} goals, and ${next.tasks.length} tasks. This replaces your personal settings.`;
          preview.innerHTML='<button id="qolApplyRestore" class="primary">Restore these settings</button>';
          const apply=preview.firstElementChild;
          apply.onclick=async()=>{
            if(!currentRequest()||apply.disabled)return;
            apply.disabled=true;
            try{
              await withSettingsLock(()=>{
                if(!currentRequest())return;
                const values=Object.fromEntries(EXTRA_KEYS.map(key=>[key,extra[key]??null]));
                values[KEY]=JSON.stringify(next);
                restoreStorage(localStorage,values);
                settings=next;unsavedEdits.length=0;paintFavorites();paintNotes();
                root.dispatchEvent(new Event('idleon:quick-notes-restored'));
                applyGroups();go(registry[settings.lastPage]?settings.lastPage:'home');status.textContent='Settings restored. Reload to apply the restored notepad position.';preview.replaceChildren();
              });
            }catch(error){if(currentRequest())status.textContent=error.message;}
            finally{if(currentRequest())apply.disabled=false;}
          };
        }catch(error){if(currentRequest())status.textContent=error.message;}
      };
    }
    button('qolBackupOpen',backup);
    function freshness(){
      const host=doc.getElementById('qolFreshness');
      if(!visibleSave){host.textContent='No save loaded';host.removeAttribute('title');host.classList.remove('qol-stale');return;}
      const {savedAt,importedAt}=visibleSave,time=savedAt??importedAt;
      const minutes=Math.max(0,Math.floor((Date.now()-time)/60000)),age=minutes<60?minutes+'m':minutes<1440?Math.floor(minutes/60)+'h':Math.floor(minutes/1440)+'d';
      host.textContent=(savedAt?'Save age: ':'Imported: ')+age+(savedAt?'':' ago');host.title=(savedAt?'Save timestamp: ':'Save timestamp unavailable. Imported: ')+new Date(time).toLocaleString();host.classList.toggle('qol-stale',minutes>=1440);
    }
    const content=doc.getElementById('worldContent');
    function fieldKey(el){if(el.id)return 'field:#'+el.id;return 'field:'+el.tagName+':'+(el.name||el.getAttribute('aria-label')||el.getAttribute('placeholder')||Array.from(el.attributes).filter(a=>a.name.startsWith('data-')).map(a=>a.name).join('|'));}
    const controls=()=>[...content.querySelectorAll('select,input[type="search"],input[type="checkbox"]')].filter(el=>!el.closest('.dailies,.outpost-eta,[data-qol-ignore]')).filter(el=>el.id||el.name||el.getAttribute('aria-label')||el.getAttribute('placeholder')||Array.from(el.attributes).some(a=>a.name.startsWith('data-')));
    const tabKey=el=>el.closest('[data-qol-ignore-tab]')?null:Array.from(el.attributes).find(a=>(/^data-.*(?:tab|page|loadout|preset)$/.test(a.name)||['data-category','data-character-choice'].includes(a.name))&&!['data-skill-tab','data-hole-group','data-page','data-review-page'].includes(a.name));
    const pref=(next,page)=>next.pages[page]||(next.pages[page]={});
    content.addEventListener('input',remember,true);content.addEventListener('change',remember,true);
    function remember(e){
      if(restoring||!controls().includes(e.target))return;
      const page=current,key=fieldKey(e.target),value=e.target.type==='checkbox'?e.target.checked:e.target.value;
      restoreBudget=0;editSettings(next=>{pref(next,page)[key]=value;});
    }
    content.addEventListener('click',e=>{
      if(restoring)return;
      const button=e.target.closest('button'),attr=button&&tabKey(button);
      if(!attr)return;
      const page=current,key='tab:'+attr.name,value=attr.value;
      restoreBudget=0;editSettings(next=>{pref(next,page)[key]=value;});
    },true);
    function restore(){
      if(restoreBudget<=0)return;restoring=true;
      try{const p=settings.pages[current]||{};for(const el of controls()){if(el.disabled)continue;const v=p[fieldKey(el)];if(v===undefined)continue;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v))continue;const old=el.type==='checkbox'?el.checked:el.value;if(old!==v){if(el.type==='checkbox')el.checked=v;else el.value=v;restoreBudget--;el.dispatchEvent(new Event(el.type==='search'?'input':'change',{bubbles:true}));return;}}
        for(const [key,value] of Object.entries(p)){if(!key.startsWith('tab:'))continue;const b=[...content.querySelectorAll('button')].find(b=>{const attr=tabKey(b);return attr?.name===key.slice(4)&&attr.value===value;});if(b&&!b.disabled&&!b.classList.contains('active')&&!b.classList.contains('selected')&&b.getAttribute('aria-selected')!=='true'&&b.getAttribute('aria-pressed')!=='true'){restoreBudget--;b.click();return;}}
      }finally{restoring=false;}
    }
    new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;restore();});}).observe(content,{childList:true,subtree:true});
    function applyGroups(){doc.querySelectorAll('.side-group>span').forEach(label=>{const collapsed=settings.groups[label.textContent.trim()];if(collapsed!==undefined){label.parentElement.classList.toggle('collapsed',collapsed);label.setAttribute('aria-expanded',String(!collapsed));const reveal=label.parentElement.querySelector('.side-group-reveal');if(reveal)reveal.inert=collapsed;}});}
    doc.querySelectorAll('.side-group>span').forEach(label=>{
      const record=()=>{const key=label.textContent.trim(),collapsed=label.parentElement.classList.contains('collapsed');editSettings(next=>{next.groups[key]=collapsed;});};
      label.addEventListener('click',record);label.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')record();});
    });
    applyGroups();
    root.addEventListener('storage',event=>{
      if(event.key!==KEY&&event.key!==null)return;
      refreshSettings();paintFavorites();paintNotes();paintHomeGoals();applyGroups();
    });
    function onNavigate(page){
      current=page;refreshSettings();restoreBudget=24;
      const parent=registry[page]?.parent;
      const persisted=editSettings(next=>{if(parent)pref(next,parent).lastSubtab=page;next.lastPage=page;});
      doc.getElementById('qolPageName').textContent=title(page);paintFavorites();paintNotes();paintHomeGoals();
      Promise.resolve(persisted).then(()=>{if(current===page)restore();});
    }
    function latestBaseline(account,legacy=parse(read(SNAPSHOT_KEY))){
      const saved=parse(read(SNAPSHOT_KEY+':'+account));
      return [baselines.get(account),saved,legacy].reduce((newest,entry)=>
        isBaseline(entry,account)&&(!newest||entry.importedAt>newest.importedAt)?entry:newest,null);
    }
    function changeBaseline(next){
      const {account}=next,key=SNAPSHOT_KEY+':'+account;
      const legacy=parse(read(SNAPSHOT_KEY)),baseline=latestBaseline(account,legacy);
      if(!baseline||baseline.importedAt<=next.importedAt){
        baselines.set(account,next);
        try{
          localStorage.setItem(key,JSON.stringify(next));
          if(isBaseline(legacy,account))localStorage.removeItem(SNAPSHOT_KEY);
        }catch{notice('Import comparison is available this session. Browser storage could not save its baseline.');}
      }
      return baseline;
    }
    function resetComparison(status){
      comparisonStatus=status;latest=null;previous=null;changes=[];searchRows=[];
      paintChanges();paintSearch();paintHomeGoals();
    }
    async function onImport(raw){
      const token=++importToken,importedAt=Date.now();
      visibleSave={importedAt,savedAt:saveClock()?.snapshotAt(raw,importedAt)??null};
      freshness();resetComparison('loading');
      try{
        const groups=await root.BonusSystems.getRowsAsync(raw);
        if(token!==importToken)return;
        const next=snapshot(raw,groups,importedAt);
        if(knownAccount(next.account)){
          await withSettingsLock(()=>{
            if(token!==importToken)return;
            previous=changeBaseline(next);
            if(previous?.importedAt>next.importedAt){refreshSettings();return;}
            applySettingsEdit(currentSettings=>{
              if(token!==importToken||latestBaseline(next.account)?.importedAt>next.importedAt)return;
              for(const goal of currentSettings.goals){
                const value=next.rows[goal.metric]?.value;
                if(goal.metric&&sameAccount(goal.account,next.account)&&value!=null&&!(goal.currentImportedAt>next.importedAt)){
                  goal.current=value;
                  goal.currentImportedAt=next.importedAt;
                }
              }
            });
          });
          if(token!==importToken)return;
        }
        latest=next;changes=compare(previous,next);comparisonStatus='ready';
        searchRows=Object.entries(next.rows).filter(([,r])=>registry[r.page]).map(([id,r])=>({id,...r}));
        paintChanges();paintSearch();paintHomeGoals();
      }catch(error){if(token===importToken){resetComparison('error');notice('Could not prepare import comparison: '+error.message);}}
    }
    function clear(){importToken++;visibleSave=null;freshness();resetComparison('empty');}
    setInterval(()=>{freshness();if(dialog.open&&doc.getElementById('qolTaskForm'))dialog.querySelectorAll('[data-task]').forEach(el=>{const task=settings.tasks.find(t=>t.id===el.dataset.task);if(task)el.checked=isDone(task,Date.now(),settings);});},30000);
    paintFavorites();paintNotes();paintHomeGoals();
    return {onNavigate,onImport,clear,lastPage:()=>current,resolvePage:page=>{refreshSettings();const sub=settings.pages[page]?.lastSubtab;return registry[sub]?.parent===page?sub:page;}};
  }
  const api={init,validate,periodStart,isDone,levelNumber,completed,snapshot,compare};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PlannerQoL=api;
})(typeof window!=='undefined'?window:globalThis);
