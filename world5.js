(function(root){
  'use strict';
  const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return null;}}return v;},num=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('@',' ');
  const fmt=v=>{if(v===null)return'?';const n=Number(v),a=Math.abs(n);if(a>=1e18)return n.toExponential(2).replace('e+','e');for(const [d,s] of [[1e15,'Q'],[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']])if(a>=d)return(n/d).toLocaleString(undefined,{maximumFractionDigits:2})+s;return n.toLocaleString(undefined,{maximumFractionDigits:2});};
  const plantNames=['Empty','Sprout','FunGi','Bonsai','Cactus','Blossom','Voraci','Berri Bush','EverGreen','Chemical','Rat'];
  // The client appends the TournyStuff codes after Z in Number2Letter.
  const gamingCodes = '_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ肥肢肖肋肉職耐者箱管算箔策答筒筍白発癒痛痕病疾疲';
  const captainBonus=(id,value,level)=>id==null||id<0?'':pretty(root.WORLD5_CATALOG.CaptainBonuses[id]?.[3]||'').replace('{',fmt(Math.round((value||0)*(level||0)*10)/10));
  const tiers=['Missing','Normal','Ancient','Eldritch','Sovereign','Omnipotent','Transcendent','Verisimilitude'];
  function decodeSailing(data,c=root.WORLD5_CATALOG){
    const sailing=parse(data.Sailing),boats=parse(data.Boats)||[],captains=parse(data.Captains)||[],chests=parse(data.SailChests)||[],levels=sailing?.[3]||[];
    const artifacts=c.ArtifactInfo.map((row,id)=>({id,name:pretty(row[0]),tier:num(levels[id])??0,tierName:tiers[num(levels[id])??0]||`Tier ${levels[id]}`,effect:pretty(row[4]),icon:`assets/Arti${id}.png`}));
    const boatRows=boats.map((raw,id)=>{const b=parse(raw)||[],captainId=num(b[0]),island=num(b[1]);return{id,captainId,island,islandName:c.IslandInfo[island]?.[0],exploring:num(b[2])===1,lootLevel:num(b[3]),speedLevel:num(b[5]),frame:(num(b[3])+num(b[5])>=400&&Number(parse(data.Research)?.[0]?.[105])>0)?6:([25,50,100,200,300].findIndex(n=>num(b[3])+num(b[5])<n)<0?5:[25,50,100,200,300].findIndex(n=>num(b[3])+num(b[5])<n)),unlocked:(num(b[3])||0)>0||(captainId!==null&&captainId>=0)};}).filter(b=>b.unlocked);
    const captainRows=captains.slice(0,30).map((raw,id)=>{const x=parse(raw)||[];return{id,tier:num(x[0]),bonusA:num(x[1]),bonusB:num(x[2]),level:num(x[3]),exp:num(x[4]),trait:num(x[5]),traitB:num(x[6]),hired:num(x[0])>=0};}).filter(x=>x.hired);
    return{available:Array.isArray(sailing),goldBars:num(sailing?.[1]?.[0]),captainSlots:num(sailing?.[2]?.[0])===null?null:1+Number(sailing[2][0]),boatSlots:num(sailing?.[2]?.[1])===null?null:1+Number(sailing[2][1]),artifacts,boats:boatRows,captains:captainRows,chests:chests.length,islands:c.IslandInfo};
  }
  function plantIcon(type,evo){if(type===1)return`assets/GamingPlant${Math.min(4,Math.max(0,evo||0))}.png`;if(type===10)return 'assets/GamingItem8.png';if(type>=2&&type<=9)return`assets/GamingPlant${String.fromCharCode(95+type)}0.png`;return null;}
  function decodeGamingLogbook(data, gaming) {
    const discoveries = gaming?.[11], superbits = gaming?.[12], imports = gaming?.[6];
    const jade = parse(parse(data.Ninja)?.[102])?.[9];
    const crowns = parse(parse(data.Research)?.[11]);
    const crownCodes = Array.isArray(crowns) ? new Set(crowns) : null;
    const ratUnlocked = typeof imports === 'string' ? imports.includes(gamingCodes[8]) : null;
    const hasSuperbit = id => Number(superbits.includes(gamingCodes[id]));
    const stageCap = typeof superbits === 'string'
      ? 1 + Math.min(9, hasSuperbit(48) + hasSuperbit(57) + Math.min(7,
        3 + hasSuperbit(1) + hasSuperbit(5) + hasSuperbit(18) + Number(typeof jade === 'string' && jade.includes(gamingCodes[6]))))
      : null;
    const counts = Array.from({ length: 10 }, (_, id) => {
      if (typeof discoveries !== 'string') return null;
      const saved = gamingCodes.indexOf(discoveries[id] || '_');
      return saved >= 0 && saved <= 10 ? saved : null;
    });
    const stageCount = Math.max(stageCap ?? 10, ...counts);
    const families = plantNames.slice(1, ratUnlocked === false && !counts[9] ? 10 : 11)
      .map((name, id) => ({ name, icon: id === 0 ? 'assets/GamingPlanta0.png' : plantIcon(id + 1, 0),
        stages: Array.from({ length: stageCount }, (_, stage) => {
          const discovered = counts[id] === null ? null : stage < counts[id];
          return { number: stage + 1, discovered, crown: discovered && crownCodes ? crownCodes.has(`${id}${gamingCodes[stage]}`) : null };
        })
      }));
    const crownCount = crownCodes ? crowns.length : null;
    return { families, discovered: counts.includes(null) ? null : counts.reduce((total, count) => total + count, 0),
      capacity: ratUnlocked === null || stageCap === null ? null : (ratUnlocked ? 10 : 9) * stageCap,
      crowns: crownCount,
      crownMultiplier: crownCount === null ? null : Math.max(1, 1.13 ** crownCount + (Math.min(10, crownCount) + .5 * Math.max(0, crownCount - 10))) };
  }

  function logbookHtml(logbook) {
    return `<section class="gaming-logbook" aria-label="Gaming Logbook">
      <header><div><h3>Gaming Logbook</h3><p>Filled stages are discovered. ♛ marks a recovered crown.</p></div>
        <dl><div><dt>Species discovered</dt><dd>${logbook.discovered ?? '?'}${logbook.capacity === null ? '' : ` / ${logbook.capacity}`}</dd></div>
          <div><dt>Rat King crowns</dt><dd>${logbook.crowns ?? '?'} / 100</dd></div>
          ${logbook.crownMultiplier === null ? '' : `<div><dt>Crown bit multiplier</dt><dd>${fmt(logbook.crownMultiplier)}×</dd></div>`}</dl></header>
      <div class="gaming-logbook-grid">${logbook.families.map(family => `<article>
        <h4><img src="${family.icon}" width="28" height="28" alt="">${family.name}</h4>
        <ol aria-label="${family.name} evolution stages" style="--logbook-stages:${family.stages.length}">
          ${family.stages.map(stage => {
            const state = stage.crown ? 'Crown recovered' : stage.discovered ? 'Discovered' : stage.discovered === false ? 'Undiscovered' : 'Unknown';
            return `<li class="${stage.crown ? 'has-crown' : stage.discovered ? 'is-discovered' : ''}" title="Stage ${stage.number} · ${state}"><span>${stage.number}</span>${stage.crown ? '<span class="gaming-crown" aria-hidden="true">♛</span>' : ''}<span class="sr-only"> ${state}</span></li>`;
          }).join('')}</ol></article>`).join('')}</div>
    </section>`;
  }

  function decodeGaming(data,c=root.WORLD5_CATALOG){
    const gaming=parse(data.Gaming),sprouts=parse(data.GamingSprout)||[];
    const plants=sprouts.slice(0,25).map((raw,id)=>{const p=parse(raw)||[],type=num(p[1])||0,evo=num(p[3])||0;return{id,type,evo,progress:num(p[0]),x:num(p[4]),y:num(p[5]),occupied:type>0,icon:plantIcon(type,evo)};});
    const l1=num(gaming?.[1]),l2=num(gaming?.[2]),l3=num(gaming?.[3]),l7=num(gaming?.[7]);
    const upgrades=[{name:'Sprout Value',level:l1,effect:l1===null?'Unknown':`${fmt((1+4*l1)*Math.pow(1.065,l1))} base value`},{name:'Sprout Speed',level:l2,effect:l2===null?'Unknown':`+${fmt(2*l2)}% core growth speed`},{name:'Sprout Capacity',level:l3,effect:l3===null?'Unknown':`${Math.min(24,3+l3)} base slots`},{name:'Mutation',level:l7,effect:l7===null?'Unknown':`${fmt(100*(.13+.11*l7/(150+l7)))}% base growth chance`}];
    const superString=gaming?.[12];
    const superbits=c.GamingUpg.map((row,id)=>({id,name:pretty(row[3]).replace('|',' '),description:pretty(row[0]),owned:typeof superString==='string'&&gamingCodes[id]?superString.includes(gamingCodes[id]):null,cost:row[1],requiredLevel:Number(row[2])}));
    return{available:Array.isArray(gaming),bits:num(gaming?.[0]),bestNugget:num(gaming?.[8]),mutationLevel:num(gaming?.[4]),plants,upgrades,superbits,snailLevel:num(sprouts?.[32]?.[1]),imports:String(gaming?.[6]??''),logbook:decodeGamingLogbook(data,gaming)};
  }
  const tabs={sailing:'artifacts',gaming:'garden'};let superPage=0;
  function render(host,kind,data,rawRoot=data,afterRender=()=>{}){const c=root.WORLD5_CATALOG,model=kind==='sailing'?decodeSailing(data,c):decodeGaming(data,c);function paint(){
    const focusedTab=host.contains(document.activeElement)&&document.activeElement.matches('[data-w5-tab]');
    root.GamingBonuses?.dispose();root.SailingArtifactChance?.dispose();root.SailingTrade?.dispose();const tab=tabs[kind],tabList=kind==='sailing'?[['artifacts','Artifacts'],['artifact-chance','Artifact Find Chance'],['trade777','777 Trade'],['boats','Boats'],['captains','Captains']]:[['garden','Garden'],['logbook','Logbook'],['bonuses','Bonuses'],['upgrades','Upgrades'],['superbits','Superbits']];
    let body='';if(kind==='sailing'&&tab==='artifact-chance')body=root.SailingArtifactChance.content();
    else if(kind==='sailing'&&tab==='trade777')body=root.SailingTrade.content();
    else if(kind==='gaming'&&tab==='bonuses')body=root.GamingBonuses.content();
    else if(!model.available)body='<section class="exp-card"><h3>Save data unavailable</h3><p>Load a complete account export to decode this page.</p></section>';
    else if(kind==='gaming'&&tab==='logbook')body=logbookHtml(model.logbook);
    else if(kind==='sailing'&&tab==='artifacts')body=`<div class="w5-grid artifacts">${model.artifacts.map(a=>`<button class="w5-tile ${a.tier?'':'locked'}" data-w5="artifact" data-id="${a.id}">${a.icon?`<img src="${a.icon}" alt="">`:'<span class="w5-fallback">'+(a.id+1)+'</span>'}<strong>${esc(a.name)}</strong><small>${esc(a.tierName)}</small><div class="w5-tip"><b>${esc(a.name)}</b><span>${esc(a.effect)}</span></div></button>`).join('')}</div>`;
    else if(kind==='sailing'&&tab==='boats')body=root.SailingVoyages.content(model.boats);
    else if(kind==='sailing')body=`<div class="w5-list">${model.captains.map(x=>`<button class="w5-row" data-w5="captain" data-id="${x.id}"><img src="assets/Captain_${Math.max(0,Math.min(6,x.tier))}.png" alt=""><b>Captain ${x.id+1}</b><span>Lv ${fmt(x.level)}</span><span>Tier ${fmt(x.tier)}</span><span>${esc(captainBonus(x.bonusA,x.trait,x.level))}<br>${esc(captainBonus(x.bonusB,x.traitB,x.level))}</span></button>`).join('')||'<p>No hired captains found.</p>'}</div>`;
    else if(tab==='garden')body=`<section class="garden-help"><strong>Your saved garden</strong><p>Plants grow through evolution stages before you harvest them for bits. This is a snapshot, not a live timer. Select a plant for details; use Upgrades for growth and capacity, and Superbits for permanent bonuses.</p><span>${model.plants.filter(p=>p.occupied).length} plants growing · Best nugget ${fmt(model.bestNugget)}×</span></section><div class="gaming-garden">${model.plants.map(p=>`<button class="gaming-plant ${p.occupied?'':'empty'}" data-w5="plant" data-id="${p.id}">${p.icon?`<img src="${p.icon}" alt="">`:'<span>+</span>'}<b>${p.occupied?`${plantNames[p.type]||'Special plant'}`:'Empty'}</b><small>Slot ${p.id+1}${p.occupied?` · Stage ${p.evo+1}`:''}</small></button>`).join('')}</div>`;
    else if(tab==='upgrades')body=`<div class="gaming-upgrades">${model.upgrades.map((u,id)=>`<button class="w5-row" data-w5="upgrade" data-id="${id}"><b>${esc(u.name)}</b><span>Lv ${fmt(u.level)}</span><strong>${esc(u.effect)}</strong></button>`).join('')}</div>`;
    else {const pages=[['super','Super'],['duper','Duper'],['zuper','Zuper']],page=pages[superPage],shown=model.superbits.slice(superPage*24,superPage*24+24);body=`<div class="superbit-heading"><b>${page[1]}bits</b><span>Select an available bonus to see what it does.</span></div><div class="w5-grid superbits ${page[0]}">${shown.map(s=>`<button class="w5-tile superbit-card ${s.owned===false?'locked':''}" data-w5="superbit" data-id="${s.id}"><strong>${esc(s.name)}</strong><small>${s.owned===null?'UNKNOWN':s.owned?'UNLOCKED':`LOCKED · LV ${s.requiredLevel}`}</small><div class="w5-tip"><b>${esc(s.name)}</b><span>${esc(s.description)}</span></div></button>`).join('')}</div><nav class="superbit-pages" aria-label="Superbit tier">${pages.map(([id,label],i)=>`<button class="${id}${i===superPage?' active':''}" data-super-page="${i}">${label}</button>`).join('')}</nav>`;}
    const summary=kind==='sailing'?`${model.artifacts.filter(a=>a.tier>0).length}/${model.artifacts.length} artifacts · ${model.boats.length} boats · ${model.chests} chests`:`${fmt(model.bits)} bits · ${model.plants.filter(p=>p.occupied).length}/25 plants · Snail Lv ${fmt(model.snailLevel)}`;
    const title=kind==='sailing'?'Sailing':'Gaming';
    host.innerHTML=`<div class="section-head compact"><div><p class="eyebrow">World 5 · account-wide</p><h2>${title}</h2><p>${kind==='sailing'?'Artifacts, boats, captains, routes, and saved progression.':'Garden, bit gains, growth bonuses, upgrades, and Superbits.'}</p></div><strong class="w5-summary">${esc(summary)}</strong></div><nav class="skill-tabs" role="tablist" aria-label="${title} sections" data-w5-tablist>${tabList.map(([id,label])=>`<button type="button" role="tab" id="w5Tab-${id}" aria-controls="w5TabPanel" aria-selected="${tab===id}" tabindex="${tab===id?0:-1}" class="skill-tab${tab===id?' active':''}" data-w5-tab="${id}">${label}</button>`).join('')}</nav><div id="w5TabPanel" role="tabpanel" aria-labelledby="w5Tab-${tab}" tabindex="0">${body}</div>
      <section id="w5Detail" class="planner-detail-popover" role="dialog" popover="auto" aria-labelledby="w5DetailTitle">
        <header class="planner-detail-header"><h3 id="w5DetailTitle"></h3><button type="button" class="planner-detail-close" popovertarget="w5Detail" popovertargetaction="hide" aria-label="Close details" autofocus>×</button></header>
        <div class="w5-detail-body"></div>
      </section>`;
    const tabButtons=[...host.querySelectorAll('[data-w5-tab]')];
    tabButtons.forEach(button=>button.onclick=()=>{
      tabs[kind]=button.dataset.w5Tab;
      paint();
    });
    host.querySelector('[data-w5-tablist]').onkeydown=event=>{
      const index=tabButtons.indexOf(event.target);
      if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?tabButtons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabButtons.length)%tabButtons.length;
      if(next===index)return;
      tabButtons[next].focus();
      tabButtons[next].click();
    };
    const detail=host.querySelector('#w5Detail');
    host.querySelectorAll('[data-w5]').forEach(button=>{
      button.type='button';
      button.setAttribute('popovertarget','w5Detail');
      button.setAttribute('popovertargetaction','show');
      button.setAttribute('aria-haspopup','dialog');
      button.onclick=()=>show(detail,button.dataset.w5,Number(button.dataset.id));
    });
    host.querySelectorAll('[data-super-page]').forEach(b=>b.onclick=()=>{superPage=Number(b.dataset.superPage);paint();});
    if(kind==='sailing'&&tab==='artifact-chance')root.SailingArtifactChance.mount(host,rawRoot);
    if(kind==='sailing'&&tab==='trade777')root.SailingTrade.mount(host,rawRoot);
    if(kind==='sailing'&&tab==='boats')root.SailingVoyages.mount(host,rawRoot,model.boats);
    if(kind==='gaming'&&tab==='bonuses')root.GamingBonuses.mount(host,rawRoot);
    afterRender();
    if(focusedTab)tabButtons.find(button=>button.dataset.w5Tab===tab)?.focus({preventScroll:true});
  }
  function show(panel,type,id){
    let title,html;
    if(type==='artifact'){
      const artifact=model.artifacts[id];
      title=artifact.name;
      html=`<p><strong>Saved tier</strong> · ${esc(artifact.tierName)}</p><p><strong>Catalog effect</strong> · ${esc(artifact.effect)}</p>`;
    }else if(type==='captain'){
      const captain=model.captains.find(c=>c.id===id);
      title=`Captain ${id+1}`;
      html=`<p>Level ${fmt(captain.level)} · EXP ${fmt(captain.exp)} · Tier ${fmt(captain.tier)}</p><p>${esc(captainBonus(captain.bonusA,captain.trait,captain.level))}<br>${esc(captainBonus(captain.bonusB,captain.traitB,captain.level))}</p>`;
    }else if(type==='plant'){
      const plant=model.plants[id];
      title=`Garden slot ${id+1}`;
      html=plant.occupied?`<p>${esc(plantNames[plant.type]||'Special plant')} · Growth stage ${plant.evo+1}</p>`:'<p>This garden slot is empty.</p>';
    }else if(type==='upgrade'){
      const upgrade=model.upgrades[id];
      title=upgrade.name;
      html=`<p>Level ${fmt(upgrade.level)}</p><p><strong>Base effect</strong> · ${esc(upgrade.effect)}</p>`;
    }else{
      const superbit=model.superbits[id];
      title=superbit.name;
      html=`<p>${superbit.owned===null?'Ownership unavailable':superbit.owned?'Owned':'Not owned'} · requires Gaming Lv ${superbit.requiredLevel}</p><p>${esc(superbit.description)}</p>`;
    }
    panel.querySelector('#w5DetailTitle').textContent=title;
    panel.querySelector('.w5-detail-body').innerHTML=html;
  }
  paint();}
  const api={decodeSailing,decodeGaming,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.World5=api;
})(typeof window!=='undefined'?window:globalThis);
