(function(root){
  'use strict';
  const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return null;}}return v;};
  const num=v=>v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('@','\n');
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>n===null?'?':n.toLocaleString(undefined,{maximumFractionDigits:1,notation:n>=100000?'compact':'standard'});
  function decode(kind,data,c){
    if(kind==='cooking'){const meals=parse(data.Meals);return c.MealINFO.map((r,id)=>({name:pretty(r[0]),image:`CookingM${id}.png`,value:num(meals?.[0]?.[id]),label:'Lv',description:`Effect: ${pretty(r[3]).replace('{%','%').replace('{','')}.\n${pretty(r[4])}\nThis page shows saved meal levels. Account-wide effect multipliers are not calculated here.`}));}
    if(kind==='rift'){const rift=parse(data.Rift),level=num(rift?.[0]);return Array.from({length:c.RiftStuff[1].length/5},(_,id)=>({name:pretty(c.RiftStuff[1][id*5+2]),value:level===null?null:level>=5*(id+1)?1:0,label:'Rift '+5*(id+1),description:`Unlocks at Rift ${5*(id+1)}.\nYour saved progress: ${level??'unavailable'}.\n${level===null?'Load a full save to check this reward.':level>=5*(id+1)?'Unlocked.':`${5*(id+1)-level} more Rift clears needed.`}`}));}
    const pets=parse(data.Pets),stored=parse(data.PetsStored),list=[];
    for(const [zone,values] of [['Assigned',pets],['Storage',stored]])for(const [slot,raw] of Object.entries(values||{})){const p=parse(raw);if(!Array.isArray(p)||p[0]==null||['blank','none','_'].includes(String(p[0]).toLowerCase())||num(p[2])===null||Number(p[2])<=0)continue;const gene=c.PetGenes[Number(p[1])];list.push({name:pretty(c.MonsterNames?.[p[0]]||p[0]),value:num(p[2]),label:zone+' #'+(Number(slot)+1),ability:pretty(gene?.[0]||'Unknown ability'),description:`${zone} slot ${Number(slot)+1}\nAbility: ${pretty(gene?.[0]||'Unknown')}\n${pretty(gene?.[5]||'')}\n${pretty(gene?.[6]||'')}`});}
    return list;
  }
  const skills = ['Mining', 'Smithing', 'Chopping', 'Fishing', 'Alchemy', 'Catching', 'Trapping', 'Construction', 'Worship',
    'Cooking', 'Breeding', 'Laboratory', 'Sailing', 'Divinity', 'Gaming', 'Farming', 'Sneaking', 'Summoning', 'Spelunking', 'Research'];
  const masterySpecial = {
    1: '+25% Forge ore capacity', 4: '+5% all liquid capacity', 7: '+15% shrine level-up rate', 10: '+15% egg incubation speed',
    12: '+15% boat sailing speed', 13: '+15% Divinity points', 14: '1.15× Gaming bits', 15: '1.15× crop evolution chance',
    16: '1.10× Jade coins', 17: '1.10× Essence gain'
  };
  const passiveCards = new Set([0, 2, 3, 5, 6, 8]);

  function skillMastery(data, rawRoot){
    const model=typeof module==='object'?require('./research-mastery-model'):root.ResearchMastery;
    const names=parse(rawRoot?.charNames);
    const roster=Array.isArray(names)&&names.length
      ? names.map((_,id)=>`Lv0_${id}`)
      : Object.keys(data).filter(key=>/^Lv0_\d+$/.test(key));
    if(!roster.length&&data.Lv0!=null)roster.push('Lv0');
    const levelRows=roster.map(key=>parse(data[key]));
    const clears=num(parse(data.Rift)?.[0]);
    return skills.map((name, id) => {
      const mastery=model.evaluate(clears,model.sumLevels(levelRows.map(levels=>num(levels?.[id+1]))));
      const common = [`+25% ${name} EXP`, masterySpecial[id] || `+10% ${name} efficiency`,
        passiveCards.has(id) ? `All ${name} cards become passive` : '+5% total damage',
        '+10% all skill EXP', '+5% all skill efficiency', '+1% Printer output', '+25% all skill EXP'];
      const labels = id === 18 ? ['+25% Spelunking EXP', '+30% Spelunking efficiency', 'All Spelunking cards become passive',
        '+15 max stamina for every character', '+3 daily page reads', '+10% stamina regeneration', '1.50× Amber gain'] : common;
      const tiers=id===19?mastery.tiers:mastery.tiers.map(({level,unlocked},index)=>({level,unlocked,label:labels[index]}));
      return id===19 ? {...mastery,name} : {name, combinedLevel:mastery.combinedLevel, tiers};
    });
  }
  const researchMastery = (data, rawRoot) => skillMastery(data, rawRoot)[19];
  function renderRift(host,data,rawRoot){
    const catalog=root.WORLD4_CATALOG;
    const rewards=decode('rift',data,catalog);
    const rift=parse(data.Rift),cleared=num(rift?.[0]);
    const unlocked=rewards.filter(reward=>reward.value===1).length;
    const nextReward=rewards.find(reward=>reward.value===0);
    const task=cleared===null?'':pretty(catalog.RiftStuff[0][Number(catalog.RiftStuff[4][cleared%100])]).replace('{',fmt(num(rift?.[1])));
    const roster=skillMastery(data,rawRoot), mastery=roster[19];
    const nextTier=mastery.tiers.find(tier=>tier.unlocked===false);
    const progress=mastery.available===false?`Clear the first ${mastery.requiredRiftClears} Rift challenges to unlock.`:
      mastery.available===null?'Load a save with Rift progress.':
      mastery.combinedLevel===null?'Research levels are unavailable for this roster.':
      nextTier?`${fmt(nextTier.level-mastery.combinedLevel)} levels to the next reward.`:'All seven rewards unlocked.';
    const status=value=>value===null?'Unknown':value?'Unlocked':'Locked';
    host.innerHTML=`
      <div class="section-head compact"><div><p class="eyebrow">World 4</p><h2>Rift</h2></div><span class="muted">${cleared===null?'Rift progress unavailable':`${fmt(cleared)} clears · ${unlocked}/${rewards.length} rewards unlocked`}</span></div>
      ${task?`<p class="w4-task"><strong>Current challenge</strong><br>${esc(task)}</p>`:''}
      <section class="w4-mastery" aria-labelledby="w4SkillMasteryTitle">
        <div class="section-head compact"><div><h3 id="w4SkillMasteryTitle">Skill Mastery</h3><p>${mastery.available===false?'Unlocks at 15 Rift clears.':'Family levels and the next reward for each skill.'}</p></div></div>
        <div class="w4-grid w4-mastery-grid">${roster.slice(0,19).map((skill,id)=>{
          const next=skill.tiers.find(tier=>tier.level>skill.combinedLevel);
          const detail=skill.combinedLevel===null?'Levels unavailable':next?`${fmt(next.level-skill.combinedLevel)} levels to Lv ${fmt(next.level)}`:'All thresholds reached';
          return `<button type="button" class="w4-tile" data-rift-skill="${id}" popovertarget="w4RiftDetails" aria-haspopup="dialog">
            <strong>${esc(skill.name)}</strong><b class="w4-rift-number">${fmt(skill.combinedLevel)} total</b><span>${esc(detail)}</span>
          </button>`;
        }).join('')}</div>
      </section>
      <section class="w4-mastery" aria-labelledby="w4MasteryTitle">
        <div class="section-head compact"><div><h3 id="w4MasteryTitle">Research Skill Mastery</h3><p>${esc(progress)}</p></div><span class="muted">${mastery.combinedLevel===null?'Combined level unavailable':`${fmt(mastery.combinedLevel)} combined Research levels`}</span></div>
        <div class="w4-grid w4-mastery-grid">${mastery.tiers.map((tier,id)=>`
          <button type="button" class="w4-tile" data-rift-mastery="${id}" popovertarget="w4RiftDetails" aria-haspopup="dialog">
            <b class="w4-rift-number">Lv ${fmt(tier.level)}</b><span>${esc(tier.label)}</span><strong>${status(tier.unlocked)}</strong>
          </button>`).join('')}</div>
      </section>
      <section class="w4-rift-rewards" aria-labelledby="w4RiftRewardsTitle">
        <div class="section-head compact"><h3 id="w4RiftRewardsTitle">Rift rewards</h3>${nextReward?`<span class="muted">Next · ${esc(nextReward.name)} at ${esc(nextReward.label)}</span>`:''}</div>
        ${cleared===null?'':`<progress class="w4-rift-progress" max="${rewards.length}" value="${unlocked}" aria-label="Rift rewards unlocked"></progress>`}
        <div class="w4-grid w4-rift">${rewards.map((reward,id)=>`
          <button type="button" class="w4-tile ${reward.value===0?'w4-zero':''}" data-rift-reward="${id}" popovertarget="w4RiftDetails" aria-haspopup="dialog">
            ${id<12?`<img src="assets/Rift_${id}.png" alt="">`:''}<b class="w4-rift-number">${esc(reward.label)}</b>
            <span>${esc(reward.name)}</span><strong>${status(reward.value)}</strong>
          </button>`).join('')}</div>
      </section>
      <section id="w4RiftDetails" class="w4-rift-popup" popover="auto" role="dialog" aria-labelledby="w4RiftDetailTitle">
        <header><h3 id="w4RiftDetailTitle"></h3><button type="button" class="secondary" popovertarget="w4RiftDetails" popovertargetaction="hide" aria-label="Close details">×</button></header>
        <p data-rift-detail-text></p><p data-rift-detail-status></p>
      </section>`;
    const detail=host.querySelector('#w4RiftDetails');
    const show=(title,description,info)=>{
      detail.querySelector('h3').textContent=title;
      detail.querySelector('[data-rift-detail-text]').textContent=description;
      detail.querySelector('[data-rift-detail-status]').textContent=info;
      detail.querySelector('[data-rift-roster-tiers]')?.remove();
    };
    host.querySelectorAll('[data-rift-skill]').forEach(button=>button.addEventListener('click',()=>{
      const skill=roster[Number(button.dataset.riftSkill)];
      show(skill.name,`${fmt(skill.combinedLevel)} combined levels`, '');
      detail.insertAdjacentHTML('beforeend',`<dl class="w4-mastery-tiers" data-rift-roster-tiers>${skill.tiers.map(tier=>`
        <div><dt>Lv ${fmt(tier.level)} · ${esc(status(tier.unlocked))}</dt><dd>${esc(tier.label)}</dd></div>
      `).join('')}</dl>`);
    }));
    host.querySelectorAll('[data-rift-reward]').forEach(button=>button.addEventListener('click',()=>{
      const reward=rewards[Number(button.dataset.riftReward)];
      show(reward.name,reward.description,'');
    }));
    host.querySelectorAll('[data-rift-mastery]').forEach(button=>button.addEventListener('click',()=>{
      const tier=mastery.tiers[Number(button.dataset.riftMastery)];
      show(tier.label,tier.description,`${status(tier.unlocked)} · ${fmt(tier.level)} combined Research levels required`);
    }));
  }
  const eggNames = ['', 'Normal', 'Copper', 'Silver', 'Gold', 'Platinum', 'Dementia', 'Void', 'Lustre', 'Starfire', 'Dreadlo', 'Godshard'];
  const eggLoads = new WeakMap();

  function intervalLabel(seconds) {
    let left=Math.max(0,Math.ceil(seconds));
    const hours=Math.floor(left/3600);
    left%=3600;
    const minutes=Math.floor(left/60), secs=left%60;
    return [hours?`${hours}h`:'',minutes?`${minutes}m`:'',secs||(!hours&&!minutes)?`${secs}s`:''].filter(Boolean).join(' ');
  }

  function eggRack(model,message) {
    if(!model?.eggs.length) return `<section class="w4-egg-rack" data-egg-rack><h3>Egg Rack</h3><p role="status">${esc(message)}</p></section>`;
    const {eggs,capacity,elapsed,interval}=model;
    const slots=capacity===null?eggs:eggs.slice(0,capacity);
    const timerKnown=Number.isFinite(interval)&&interval>0&&Number.isFinite(elapsed);
    const queued=timerKnown?Math.max(0,Math.ceil(elapsed/interval)-1):0;
    const timer=timerKnown?(queued?`${fmt(queued)} incubations ready in the save`:`${intervalLabel(interval-elapsed)} to next incubation at save`):'Incubation timer unavailable';
    const occupancy=capacity!==null&&slots.length===capacity&&slots.every(tier=>tier!==null)
      ? `${slots.filter(tier=>tier>0).length} / ${fmt(capacity)} occupied`
      : 'Capacity unavailable';
    return `<section class="w4-egg-rack" data-egg-rack><header><h3>Egg Rack</h3><span>${esc(occupancy)}</span></header>
      <p>${esc(timer)}${timerKnown?` · ${intervalLabel(interval)} per incubation`:''}</p>
      <ol>${slots.map((tier,index)=>`<li>${tier>=1&&tier<=11?`<img src="assets/PetEgg${tier}.png" alt="" width="26" height="26">`:''}
        <strong>${esc(tier===null?'Unknown':tier===0?'Empty':eggNames[tier]||`Tier ${tier}`)}</strong><small>Slot ${index+1}</small></li>`).join('')}</ol></section>`;
  }

  function loadEggRack(host,data,raw,complete) {
    const request={};
    host.eggRackRequest=request;
    let task=eggLoads.get(data);
    if(!task) {
      task=new Promise(resolve=>{
        const worker=new Worker('world-activity-worker.js');
        const timer=setTimeout(()=>finish(null),30000);
        function finish(result) {
          clearTimeout(timer);
          worker.terminate();
          resolve(result);
        }
        worker.onmessage=event=>finish(event.data.eggs||null);
        worker.onerror=()=>finish(null);
        try { worker.postMessage({kind:'breeding',data,raw:raw||{}}); } catch { finish(null); }
      }).catch(()=>null);
      eggLoads.set(data,task);
      task.then(result=>{if(!result&&eggLoads.get(data)===task)eggLoads.delete(data);});
    }
    task.then(result=>{if(host.eggRackRequest===request&&host.querySelector('[data-egg-rack]'))complete(result);});
  }

  function render(host,kind,data,rawRoot){
    if(kind==='cooking'&&root.Cooking){root.Cooking.render(host,data,rawRoot);return;}
    if(kind==='rift'){renderRift(host,data,rawRoot);return;}
    const c=root.WORLD4_CATALOG,rows=decode(kind,data,c),title={cooking:'Cooking',breeding:'Breeding'}[kind];let page=0,filter='All',eggs=null,eggStatus='Loading saved eggs…';
    function paint(){
      const shown=kind==='breeding'&&filter!=='All'?rows.filter(r=>r.label.startsWith(filter)):rows,pageSize=24,pages=Math.max(1,Math.ceil(shown.length/pageSize));page=Math.min(page,pages-1);
      const summary=kind==='cooking'?`${rows.filter(r=>r.value>0).length}/${rows.length} meals leveled · ${rows.reduce((n,r)=>n+(r.value||0),0)} total levels`:`${rows.length} saved pets · ${rows.length?fmt(Math.max(...rows.map(r=>r.value||0))):'—'} best power`;
      host.innerHTML=`<div class="section-head compact"><div><p class="eyebrow">World 4</p><h2>${title}</h2></div><span class="muted">${summary}</span></div>${kind==='breeding'?'<nav class="skill-tabs" role="tablist" aria-label="Breeding sections"><button class="skill-tab active" data-breeding-page="breeding">Breeding</button><button class="skill-tab" data-breeding-page="breedingExp">Breeding EXP</button><button class="skill-tab" data-breeding-page="petArena">Pet Arena</button><button class="skill-tab" data-breeding-page="arenaTeams">Arena Setup</button><button class="skill-tab" data-breeding-page="spiceTeams">Best Spices</button><button class="skill-tab" data-breeding-page="shinyPets">Shiny Pets</button></nav>':''}${kind==='breeding'?eggRack(eggs,eggStatus):''}<div class="w4-controls">${kind==='breeding'?`<label>Pets <select id="w4Filter">${['All','Assigned','Storage'].map(v=>`<option ${filter===v?'selected':''}>${v}</option>`).join('')}</select></label>`:''}${pages>1?`<button id="w4Prev" ${page===0?'disabled':''}>‹</button><span>Page ${page+1} / ${pages}</span><button id="w4Next" ${page===pages-1?'disabled':''}>›</button>`:''}</div><div class="w4-grid">${shown.slice(page*pageSize,(page+1)*pageSize).map(r=>`<button class="w4-tile ${r.value===0?'w4-zero':''}" data-w4="${rows.indexOf(r)}" title="${esc(r.name)}">${r.image?`<img src="assets/${r.image}" alt="">`:`<small>${esc(r.label)}</small>`}<span>${esc(r.name)}</span><strong>${kind==='cooking'?'Lv '+fmt(r.value):fmt(r.value)+' power'}</strong>${r.ability?`<small>${esc(r.ability)}</small>`:''}</button>`).join('')||'<p>These records are missing from the loaded export.</p>'}</div><section id="w4Detail" class="exp-card w4-detail" hidden></section>`;
      host.querySelectorAll('[data-breeding-page]').forEach(button=>button.onclick=()=>root.dispatchEvent(new CustomEvent('idleon:navigate',{detail:button.dataset.breedingPage})));
      host.querySelector('#w4Prev')?.addEventListener('click',()=>{page--;paint();});host.querySelector('#w4Next')?.addEventListener('click',()=>{page++;paint();});host.querySelector('#w4Filter')?.addEventListener('change',e=>{filter=e.target.value;page=0;paint();});
      host.querySelectorAll('[data-w4]').forEach(b=>b.onclick=()=>{const r=rows[Number(b.dataset.w4)],panel=host.querySelector('#w4Detail');panel.hidden=false;panel.innerHTML=`<button id="w4Close" class="secondary" aria-label="Close details">Close</button><h3>${esc(r.name)}</h3><p>${kind==='cooking'?'Level '+fmt(r.value):'Power '+fmt(r.value)}</p><p style="white-space:pre-line">${esc(r.description)}</p>`;host.querySelector('#w4Close').onclick=()=>{panel.hidden=true;};});
    }
    paint();
    if(kind==='breeding'&&data.Breeding!=null){
      loadEggRack(host,data,rawRoot,result=>{
        eggs=result;
        eggStatus='Saved egg data unavailable.';
        const current=host.querySelector('[data-egg-rack]');
        if(current) current.outerHTML=eggRack(eggs,eggStatus);
      });
    }else if(kind==='breeding'){
      const rack=host.querySelector('[data-egg-rack]');
      if(rack) rack.outerHTML=eggRack(null,'Import a save with Breeding data.');
    }
  }
  const api={decode,render,researchMastery,skillMastery};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.World4=api;
})(typeof window!=='undefined'?window:globalThis);
