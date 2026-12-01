(function(root){
  'use strict';
  const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return null;}}return v;};
  const map=v=>{v=parse(v);return v?.h||v||{};};
  const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const n=v=>number(v)??0;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('@',' ');
  const fmt=v=>v===null?'—':!Number.isFinite(v)?'Too large':Math.abs(v)>=1e6?v.toExponential(2):v.toLocaleString(undefined,{maximumFractionDigits:1});
  const freeMealLevelCap=150;
  // Allocate multiplicative growth in log space, rounding shares to exactly 100.0%.
  function bonusShares(sources){
    const rows=sources.filter(s=>s.name!=='Base').map(s=>({...s,weight:Number.isFinite(s.value)&&s.value>1?Math.log(s.value):0}));
    const total=rows.reduce((sum,s)=>sum+s.weight,0);
    rows.forEach(s=>{s.units=total?s.weight/total*1000:0;s.tenths=Math.floor(s.units);});
    const remaining=total?1000-rows.reduce((sum,s)=>sum+s.tenths,0):0;
    [...rows].sort((a,b)=>(b.units-b.tenths)-(a.units-a.tenths)).slice(0,remaining).forEach(s=>s.tenths++);
    return rows.sort((a,b)=>b.weight-a.weight).map(s=>({...s,share:s.tenths/10}));
  }
  function duration(h){if(h===null)return 'Set speed';if(h===0)return 'Ready';if(!Number.isFinite(h))return 'Too long';if(h<1/60)return '<1 min';if(h<1)return Math.ceil(h*60)+' min';if(h<24)return fmt(h)+' hr';if(h<8760)return fmt(h/24)+' days';return fmt(h/8760)+' years';}
  // Verified against the installed client: CookingR, EmporiumBonus and the daily NMLB loop.
  function decode(data,rawRoot={}){
    const meals=parse(data.Meals),ninja=parse(data.Ninja),sailing=parse(data.Sailing),spelunk=parse(data.Spelunk),grim=parse(data.Grimoire);
    const owned=ninja?.[102]?.[9],has=id=>typeof owned==='string'?owned.includes('_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[id]):false;
    const bundle=map(data.BundlesReceived),jade=has(16),paid=n(bundle.bun_s)===1;
    const capParts=[['Base',30],['Causticolumn',10*Math.min(7,Math.max(0,n(sailing?.[3]?.[17])))],['Jade Emporium',10*Number(has(20))+10*Number(has(21))],['Spelunking lore',n(spelunk?.[0]?.[5])>=1?30:0],['Grimoire',Math.min(20,Math.max(0,n(grim?.[26])))],['Menagerie',n(parse(data.Menagerie)?.[2]?.[20])>=1?10:0]];
    const cap=capParts.reduce((sum,p)=>sum+p[1],0),levels=Array.isArray(meals?.[0])?meals[0].map(number):[];
    const capKnown=!!(sailing&&ninja&&spelunk&&grim)&&!levels.some(v=>v>cap);
    const options=parse(data.OptionsListAccount??data.OptLacc??rawRoot.OptionsListAccount??rawRoot.OptLacc),dream=parse(data.Dream),weekly=map(data.WeeklyBoss),ach=parse(data.AchieveReg);
    const comp=map(rawRoot.companion),borrowed=String(options?.[606]??'').split(',').includes('162');
    let companion=0;
    for(const row of comp.l||[]){const a=String(row).split(',');if(n(a[0])===162)companion=Math.max(companion,n(a[4])===1?1.6:1);}
    if(borrowed)companion=1;
    const reduction=Math.max(.001,Math.pow(n(weekly.d_33)===-1?.58:.8,Math.min(n(options?.[193]),n(dream?.[11]))));
    return {levels,stock:Array.isArray(meals?.[2])?meals[2].map(number):[],progress:Array.isArray(meals?.[1])?meals[1].map(number):[],cap,capKnown,capParts,jade,paid,gain:Number(jade)+2*Number(paid),nmlbKnown:typeof owned==='string'&&parse(data.BundlesReceived)!=null,companion,companionKnown:Array.isArray(comp.l)||borrowed,discount:reduction/(n(ach?.[233])===-1?1.1:1),discountKnown:!!(options&&dream&&parse(data.WeeklyBoss)&&ach)};
  }
  function cost(level,discount=1,companion=0){
    if(level===null)return null;
    const tier=Math.floor((level+1000)/1111);
    return Math.max(.001,1/Math.max(1,5*companion))*discount*Math.pow(10,22*tier)*(10+level+level*level)*Math.pow(1.2+.05*level,level)*Math.pow(1+.4*tier,level);
  }
  function forecast(levels,cap,gain,days=14){
    cap=Math.min(cap,freeMealLevelCap);
    const copy=levels.slice(),out=[];if(!(gain>0&&cap>0))return out;
    for(let day=1;day<=days;day++){
      let id=-1,lowest=999;
      copy.forEach((v,i)=>{if(v!==null&&v>=2&&v<=lowest&&v<cap){id=i;lowest=v;}});
      if(id<0)break;
      const after=Math.min(cap,lowest+gain);out.push({day,id,before:lowest,after});copy[id]=after;
    }return out;
  }
  function estimate({level,stock,progress,requirement,discount,companion,speed,ladleBonus}){
    const needed=cost(level,discount,companion);
    if(needed===null||stock===null||progress===null)return {needed,remaining:null,hours:null,ladles:null};
    const remaining=Math.max(0,Math.ceil(needed)-stock);
    const work=Math.max(0,remaining*requirement-progress);
    const hours=work===0?0:speed>0?work/speed:null;
    return {needed,remaining,hours,ladles:hours===null?null:Math.ceil(hours/(1+ladleBonus/100))};
  }
  // Cumulative costs: use saved stock/progress once and round the total ladles once.
  function targets({level,stock,progress,requirement,discount=1,companion=0,speed,ladleBonus=0,cap,steps=3}){
    if(!Number.isInteger(level)||level<1||level>=cap)return [];
    const out=[];let needed=0;
    for(let target=level+1;target<=Math.min(cap,level+steps);target++){
      needed+=Math.ceil(cost(target-1,discount,companion));
      const remaining=stock===null?null:Math.max(0,needed-stock);
      const work=remaining===null||progress===null?null:Math.max(0,remaining*requirement-progress);
      const hours=work===null?null:work===0?0:speed>0?work/speed:null;
      out.push({level:target,ladles:hours===null?null:Math.ceil(hours/(1+ladleBonus/100)),hours,remaining});
    }
    return out;
  }
  function compareLadles(a,b){
    const av=Number.isFinite(a.ladles)?a.ladles:Infinity,bv=Number.isFinite(b.ladles)?b.ladles:Infinity;
    return av<bv?-1:av>bv?1:a.id-b.id;
  }
  const mealEffect=(row,value)=>pretty(row[3]).replace('{',value===null?'?':fmt(value));
  const factorFormat=new Intl.NumberFormat(undefined,{maximumFractionDigits:4});
  function mealDetails(row,id,model,estimate,bonus,config,capConfirmed){
    const level=model.levels[id]??null,stock=model.stock[id]??null;
    const factors=bonus?.factors;
    const metric=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
    const factor=(label,value)=>metric(label,number(value)===null?'Unavailable':`${factorFormat.format(value)}×`);
    const info=level===null?'Import a save for meal levels and upgrade estimates.':level===0?'Discover this recipe to start cooking it.':capConfirmed&&level>=config.cap?'This meal is at its level cap.':'';
    return `<header class="cook-detail-heading"><img src="assets/CookingM${id}.png" width="32" height="32" alt=""><div>
      <h3 id="cookDetailTitle">${esc(pretty(row[0]))}</h3>${level>0?`<p>Level ${level}${capConfirmed?' / '+config.cap:''}</p>`:''}
      </div><button type="button" id="cookClose" class="cook-detail-close" aria-label="Close meal details" popovertarget="cookDetail" popovertargetaction="hide">×</button></header>
      ${level>0?`<dl class="cook-detail-values">${bonus?metric('Saved bonus',mealEffect(row,bonus.bonus)):''}${metric('Base bonus',mealEffect(row,n(row[2])*level))}${metric('In stock',fmt(stock))}</dl>`:''}
      ${info?`<p>${info}</p>`:`<h4>Next level</h4><dl class="cook-detail-values">
        ${metric('Meal cost',fmt(estimate.needed))}${metric('Still needed',fmt(estimate.remaining))}
        ${metric('Saved progress',fmt(model.progress[id]??null))}${metric('Work per meal',fmt(Number(row[1])))}
        ${metric('With all kitchens',estimate.hours===null?'Unavailable':duration(estimate.hours))}${metric('Ladles',fmt(estimate.ladles))}
      </dl><p>Estimate uses the selected setup and current kitchen speed.</p>`}
      ${level>0&&factors?`<details class="cook-detail-breakdown"><summary>Bonus multipliers</summary><dl class="cook-detail-values">
        ${factor(bonus.ribbonRank===null?'Ribbon':`Ribbon rank ${bonus.ribbonRank}`,factors.ribbon)}
        ${factor(`Yellow mastery · ${bonus.masteryPoints} pts`,factors.mastery)}
        ${factor('Lab jewel and shiny pets',factors.jewelAndShiny)}${factor('Summoning',factors.summoning)}${factor('Companion',factors.companion)}
      </dl></details>`:''}`;
  }
  // Rate inputs stay with this save object during navigation; never leak to another imported account.
  const settings=new WeakMap();
  const calculations=new WeakMap();
  function calculate(data,raw){
    if(calculations.has(data))return calculations.get(data);
    const job=new Promise(resolve=>{
      let worker;let timeout;
      const finish=result=>{clearTimeout(timeout);worker?.terminate();resolve(result);};
      try{worker=new Worker('cooking-worker.js');worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish({error:'Cooking calculation unavailable.'});timeout=setTimeout(()=>finish({error:'Cooking calculation timed out.'}),60000);worker.postMessage(raw&&Object.keys(raw).length?raw:{data});}
      catch{finish({error:'Cooking calculation unavailable.'});}
    });
    calculations.set(data,job);
    job.then(result=>{if(result?.error&&calculations.get(data)===job)calculations.delete(data);});
    return job;
  }
  function render(host,data,rawRoot={},initialTab='Meals'){
    const model=decode(data,rawRoot),catalog=root.WORLD4_CATALOG.MealINFO;
    const tabs=['Meals','Kitchens','Recipes','Cheapest upgrades','Optimizer','Blue Jellyfish','Mastery','Cooking EXP','NMLB'];
    let config=settings.get(data);if(!config){config={speed:'',ladleBonus:0,companion:model.companion,cap:model.cap};settings.set(data,config);}
    let tab=initialTab,setup=false,mealFilter='all',planSteps=3,query='',rateLoading=!config.rates,rateError='';
    const masteryState={raw:rawRoot&&Object.keys(rawRoot).length?rawRoot:{data}};
    const renderToken={};host._cookingRender=renderToken;
    const estimates=()=>catalog.map((r,id)=>estimate({level:model.levels[id]??null,stock:model.stock[id]??null,progress:model.progress[id]??null,requirement:Number(r[1]),discount:model.discount,companion:config.companion,speed:number(config.speed),ladleBonus:config.ladleBonus}));
    function paint(){
      const focusedTab=host.contains(document.activeElement)&&document.activeElement.matches('[data-cook-tab]');
      const scenario=config.scenarios?.find(s=>s.id===config.scenario),selected=config.rates?.find(c=>c.id===config.character);
      const savedBonuses=new Map((config.scenarios?.find(s=>s.id==='current')?.mealBonuses||[]).map(meal=>[meal.id,meal]));
      const openedMeal=host.querySelector('#cookDetail:popover-open')?.dataset.meal;
      const displayedEffect=id=>mealEffect(catalog[id],savedBonuses.get(id)?.bonus??(model.levels[id]==null?null:n(catalog[id][2])*model.levels[id]));
      const rows=estimates(),days=forecast(model.levels.slice(0,catalog.length),config.cap,model.gain),next=days[0],capConfirmed=model.capKnown||config.capConfirmed;
      const visible=catalog.map((r,id)=>({r,id})).filter(({r,id})=>(pretty(r[0])+' '+pretty(r[3])).toLowerCase().includes(query)&&(mealFilter==='all'||mealFilter==='missing'&&model.levels[id]===0||mealFilter==='maxed'&&capConfirmed&&model.levels[id]>=config.cap||mealFilter==='progress'&&model.levels[id]>0&&(!capConfirmed||model.levels[id]<config.cap)));
      const planning=tab==='Cheapest upgrades'||tab==='Optimizer';
      const displayed=planning?visible.filter(({id})=>model.levels[id]>0&&model.levels[id]<config.cap).sort((a,b)=>compareLadles({id:a.id,ladles:rows[a.id].ladles},{id:b.id,ladles:rows[b.id].ladles})):visible;
      const targetRows=id=>targets({level:model.levels[id],stock:model.stock[id]??null,progress:model.progress[id]??null,requirement:Number(catalog[id][1]),discount:model.discount,companion:config.companion,speed:number(config.speed),ladleBonus:config.ladleBonus,cap:config.cap,steps:planSteps});
      const collection=model.levels.slice(0,catalog.length);
      const collectionLabel=collection.some(level=>level!==null)?`${collection.filter(level=>level>0).length}/${catalog.length} meals · ${capConfirmed?'Cap':'Estimated cap'} ${config.cap}`:`${catalog.length} meals`;
      host.innerHTML=`<div class="section-head compact"><div><p class="eyebrow">World 4</p><h2>Cooking</h2><p class="cook-intro">Check your kitchens, discover recipes, and plan meal upgrades.</p></div><span class="muted">${collectionLabel}</span></div>
        <div class="cook-toolbar"><div class="cook-tabs" role="tablist" aria-label="Cooking sections" ${initialTab!=='Meals'?'data-qol-ignore-tab':''}>${tabs.map((t,i)=>`<button type="button" role="tab" id="cookTab${i}" aria-selected="${tab===t}" aria-controls="cookTabPanel" tabindex="${tab===t?0:-1}" data-cook-tab="${t}">${t==='NMLB'?'Daily free levels':t}</button>`).join('')}</div><button id="cookSetup" aria-expanded="${setup}" aria-controls="cookSettings">${setup?'Hide settings':'Set up estimates'}</button></div>
        ${setup?`<form id="cookSettings" class="cook-settings"><label>Combined cooking speed / hr<input name="speed" aria-label="Combined cooking speed per hour" inputmode="decimal" placeholder="e.g. 1.5e30" value="${esc(config.speed)}"></label><label>Overflowing Ladle bonus %<input name="bonus" aria-label="Overflowing Ladle bonus percent" type="number" min="0" max="100" step="any" value="${config.ladleBonus}"></label><label>Meal cost companion<select name="companion"><option value="0" ${config.companion===0?'selected':''}>None / F2P baseline</option><option value="1" ${config.companion===1?'selected':''}>5× cheaper</option><option value="1.6" ${config.companion===1.6?'selected':''}>8× cheaper (upgraded)</option></select></label><label>Meal level cap<input name="cap" aria-label="Meal level cap" type="number" min="30" max="200" value="${config.cap}"></label><button type="submit">Apply</button><p>Add the cooking speeds shown on the kitchens you plan to use. Estimates assume those kitchens all cook the selected meal, with unchanged speed. Enter the bonus shown on the character using your ladles. These settings only affect this planner.</p><p id="cookError" role="alert"></p></form>`:''}
        <section id="cookTabPanel" role="tabpanel" aria-labelledby="cookTab${tabs.indexOf(tab)}" tabindex="0">${tab==='Cooking EXP'?'<div id="cookExp"></div>':tab!=='NMLB'?`
          <div class="cook-rate-summary">${rateLoading?'Calculating kitchen speed from your save…':config.rates?`<label>Ladles used by <select id="cookCharacter" aria-label="Character using ladles">${config.rates.map(c=>`<option value="${c.id}" ${config.character===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><span>${config.manual?'Manual estimate settings':`${config.rates.find(c=>c.id===config.character)?.kitchens} kitchens · ${fmt(1+config.ladleBonus/100)} hours per ladle`}</span>` : config.manual&&number(config.speed)>0?'Using manual speed and ladle bonus.':`${esc(rateError)} Open Set up estimates to enter your speed manually.`}</div>
          ${scenario?`<div class="cook-preset"><label>Voidwalker setup <select id="cookPreset">${config.scenarios.map(s=>`<option value="${s.id}" ${s.id===config.scenario?'selected':''}>${esc(s.label)}</option>`).join('')}</select></label><span>${scenario.switches.length?scenario.switches.map(s=>`Switch ${esc(s.name)} to preset ${s.preset} in-game: Blood Marrow ${s.before} → ${s.after}.`).join(' '):scenario.blood.map(s=>`${esc(s.name)}: Blood Marrow level ${s.level} (preset ${s.preset})`).join(' · ')}</span></div>`:''}
          ${scenario&&selected&&!['Mastery','Kitchens','Recipes'].includes(tab)?`<details class="cook-breakdown"><summary>Meal speed bonuses · ${fmt(selected.speed)} / hr${config.manual?' (save calculation; manual override in use)':''}</summary><p>First kitchen: ${fmt(selected.speeds[0])} / hr. All ${selected.kitchens} kitchen speeds are added for ladle estimates.</p><p>Diamond Chef level ${scenario.diamond.level}: ${fmt(scenario.diamond.perMeal)}× per diamond meal, raised to the power of ${scenario.diamond.meals} meals. Prisma ${scenario.diamond.prisma?'applied at '+scenario.diamond.prismaMulti.toFixed(4)+'×':'not unlocked for Diamond Chef'} before that exponent.</p><p>Blood Marrow compounds across ${fmt(scenario.totalMealLevels)} total meal levels. These multipliers show the selected preset setup.</p><p>Share of total bonus growth for the first kitchen, ranked largest first. Logarithmic shares add to 100%; base speed is excluded. Arcade’s Prisma boost is included in Diamond Chef.</p><div class="cook-source-list">${bonusShares(selected.sources).map(s=>`<div><span>${esc(s.name==='Arcade'?'Arcade (direct cooking)':s.name)}</span><b class="cook-source-value">${s.name==='Base'?`${fmt(s.value)} / hr`:`${fmt(s.value)}× <small>${s.value>=1?'+':''}${fmt((s.value-1)*100)}%</small><small>${s.share.toFixed(1)}% log share</small>`}</b></div>`).join('')}</div><h4>Meals contributing to cooking speed</h4><div class="cook-source-list">${scenario.mealBonuses.filter(m=>['Mcook','KitchenEff','zMealFarm'].includes(m.stat)).map(m=>`<div><span>${esc(pretty(m.name))} · level ${m.level}</span><b>+${fmt(m.bonus)}%</b></div>`).join('')}</div><p>Meal values include Lab, shiny pets, Summoning meal bonuses, companion, ribbons and mastery. Cabbage scales with each kitchen’s upgrades; Marshmallow scales with the selected character’s farming level.</p><details><summary>Prisma sources (base 2×, capped at 5×)</summary><div class="cook-source-list">${scenario.prisma.map(s=>`<div><span>${esc(s.name)}</span><b>+${fmt(s.value)}%</b></div>`).join('')}</div></details></details>`:''}
          ${tab==='Blue Jellyfish'?'<div id="cookBlueJelly"></div>':tab==='Mastery'?'<div id="cookMastery"></div>':tab==='Kitchens'?'<div id="cookKitchens"></div>':tab==='Recipes'?'<div id="cookRecipes"></div>':`
          <p class="cook-note">${planning?'Sorted by next-upgrade ladles, lowest first. Only discovered meals below the cap are shown. ':''}${tab==='Optimizer'?'Each target shows TOTAL ladles from your saved level, not extra ladles after the previous target. Speed stays fixed for this comparison; upgrading speed bonuses can reduce the actual cost.':'Ladles needed for one upgrade, using all unlocked kitchens on that meal. Each meal is estimated separately at current speed.'}${model.discountKnown?'':' Meal discount data is incomplete.'}</p>
          <div class="cook-controls"><label>Find a meal or bonus<input id="cookSearch" type="search" aria-label="Search meals" placeholder="Search name or bonus…" value="${esc(query)}"></label><label ${planning?'hidden':''}>Show<select id="cookFilter" aria-label="Meal status"><option value="all">All meals</option><option value="progress">Needs levels</option><option value="missing">Undiscovered</option><option value="maxed">Maxed out</option></select></label>${tab==='Optimizer'?`<label>Levels ahead<select id="cookPlanSteps"><option value="3">Next 3 levels</option><option value="5">Next 5 levels</option><option value="10">Next 10 levels</option></select></label>`:''}<span role="status">${displayed.length} of ${catalog.length} meals</span></div>${tab==='Optimizer'?`<div class="cook-plans">${displayed.map(({r,id})=>`<article class="cook-plan"><button class="cook-plan-title" data-meal="${id}"><img src="assets/CookingM${id}.png" alt=""><span>${esc(pretty(r[0]))}<small>Saved level ${model.levels[id]} · ${esc(displayedEffect(id))}</small></span></button><ol class="cook-targets">${targetRows(id).map(t=>`<li><span>Level ${t.level}</span><strong>${t.ladles===null?'Unavailable':fmt(t.ladles)+' ladles'}</strong><small>total from level ${model.levels[id]}</small></li>`).join('')}</ol></article>`).join('')}</div>`:`<div class="cook-list">${displayed.map(({r,id})=>{const lv=model.levels[id]??null,e=rows[id],max=capConfirmed&&lv>=config.cap,locked=lv===0;
            return `<button class="cook-meal ${max?'cook-max':''}" data-meal="${id}" title="${esc(pretty(r[0]))} — ${max?'Max level':locked?'Discover this recipe first':`Next level needs ${fmt(e.remaining)} more meals. ${duration(e.hours)}; ${fmt(e.ladles)} ladles.`}"><span class="cook-identity"><img src="assets/CookingM${id}.png" alt=""><span class="cook-name">${esc(pretty(r[0]))}</span><strong>${lv===null?'No save':max?'MAX · '+lv:'Level '+lv+' / '+config.cap}</strong></span><span class="cook-effect">${esc(displayedEffect(id))}</span><span class="cook-upgrade">${max?'Max level':locked?'Undiscovered':lv===null?'No save':e.ladles===null?(rateLoading?'Calculating…':'Estimate unavailable'):`<b>${fmt(e.ladles)}</b> ladles <small>to level ${lv+1}</small>`}</span></button>`;}).join('')}</div>`}${displayed.length?'':'<p class="cook-empty">No meals match your search and filter. Try another name or bonus, or choose All meals.</p>'}<p class="cook-note">${savedBonuses.size?'Bonuses include the saved account multipliers.':'Base bonuses are shown until saved multipliers are available.'} Select a meal for stock and upgrade costs.</p>`}`:
          `<div class="cook-nmlb-head"><div><h3>No Meal Left Behind</h3><p>${!model.nmlbKnown?'NMLB unlock data is incomplete. Import a full export.':model.gain?`+${model.gain} levels to one meal per daily trigger`:'Locked — unlock No Meal Left Behind in the Jade Emporium.'}</p><small>Jade upgrade: ${model.jade?'owned (+1)':'not owned'} · Paid bundle: ${model.paid?'owned (+2)':'not owned'}</small></div><div><b>${capConfirmed?'Account cap':'Estimated cap'}: ${config.cap}</b><small>${model.capParts.filter(p=>p[1]).map(p=>p[0]+' +'+p[1]).join(' · ')}</small></div></div>
          <p class="cook-note">Daily free levels go to the lowest eligible meal, up to level ${Math.min(config.cap,freeMealLevelCap)}. Meals qualify from level 2. Ties go to the meal later in the list. The forecast assumes no other meal upgrades.</p>
          ${!capConfirmed?'<p class="cook-note">Cap data is incomplete. Confirm your in-game cap in Set up estimates to enable the forecast.</p>':!model.nmlbKnown?'':next?`<div class="cook-next"><img src="assets/CookingM${next.id}.png" alt=""><div><small>NEXT DAILY TRIGGER</small><h3>${esc(pretty(catalog[next.id][0]))}</h3></div><strong>Lv ${next.before} → ${next.after}</strong></div><div class="cook-forecast">${days.map(d=>`<button data-meal="${d.id}"><span>Day ${d.day}</span><img src="assets/CookingM${d.id}.png" alt=""><span>${esc(pretty(catalog[d.id][0]))}</span><strong>${d.before} → ${d.after}</strong></button>`).join('')}</div>`:model.gain?'<p>No meals are eligible for daily free levels.</p>':''}`}</section><section id="cookDetail" class="cook-detail" popover="auto" aria-labelledby="cookDetailTitle"></section>`;
      if(tab==='Cooking EXP')root.CookingExp.mount(host.querySelector('#cookExp'),masteryState.raw);
      if(tab==='Blue Jellyfish')root.BlueJelly.render(host.querySelector('#cookBlueJelly'),{data,model,catalog,selected,config,loading:rateLoading});
      if(tab==='Kitchens')root.CookingKitchens.render(host.querySelector('#cookKitchens'),{data,rawRoot:masteryState.raw,catalog,selected,loading:rateLoading});
      if(tab==='Recipes')root.CookingRecipes.render(host.querySelector('#cookRecipes'),masteryState.raw,data,{selected,loading:rateLoading});
      if(tab==='Mastery'){const target=host.querySelector('#cookMastery');if(rateLoading)target.innerHTML='<p class="cook-note">Loading mastery bonuses…</p>';else root.CookingMastery.render(target,scenario,selected,masteryState);}
      const tabButtons=[...host.querySelectorAll('[data-cook-tab]')];
      tabButtons.forEach(button=>button.onclick=()=>{
        if(tab===button.dataset.cookTab)return;
        tab=button.dataset.cookTab;
        if(tab==='Cheapest upgrades'||tab==='Optimizer')mealFilter='all';
        paint();
      });
      host.querySelector('.cook-tabs').onkeydown=event=>{
        const index=tabButtons.indexOf(event.target);
        if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
        event.preventDefault();
        const next=event.key==='Home'?0:event.key==='End'?tabButtons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabButtons.length)%tabButtons.length;
        tabButtons[next].focus();
        tabButtons[next].click();
      };
      if(focusedTab)tabButtons[tabs.indexOf(tab)]?.focus({preventScroll:true});
      const steps=host.querySelector('#cookPlanSteps');if(steps){steps.value=String(planSteps);steps.onchange=()=>{planSteps=Number(steps.value);paint();};}
      const preset=host.querySelector('#cookPreset');if(preset)preset.onchange=()=>{config.scenario=preset.value;config.rates=config.scenarios.find(s=>s.id===preset.value).values;const c=config.rates.find(c=>c.id===config.character);Object.assign(config,{speed:c.speed,ladleBonus:c.ladleBonus,manual:false});paint();};
      const character=host.querySelector('#cookCharacter');if(character)character.onchange=()=>{const c=config.rates.find(c=>c.id===Number(character.value));Object.assign(config,{character:c.id,speed:c.speed,ladleBonus:c.ladleBonus,manual:false});paint();};
      const search=host.querySelector('#cookSearch');if(search)search.oninput=()=>{const pos=search.selectionStart;query=search.value.toLowerCase();paint();const next=host.querySelector('#cookSearch');next.focus();try{next.setSelectionRange(pos,pos);}catch{}};const filter=host.querySelector('#cookFilter');if(filter){filter.value=mealFilter;filter.onchange=()=>{mealFilter=filter.value;paint();};}
      host.querySelector('#cookSetup').onclick=()=>{setup=!setup;paint();};
      host.querySelector('#cookSettings')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.target),speed=String(f.get('speed')).trim(),bonus=Number(f.get('bonus')),cap=Number(f.get('cap'));
        if((speed!==''&&!(Number.isFinite(Number(speed))&&Number(speed)>0))||!Number.isFinite(bonus)||bonus<0||bonus>100||!Number.isInteger(cap)||cap<30||cap>200||model.levels.some(v=>v>cap)){host.querySelector('#cookError').textContent='Enter a positive speed (scientific notation works), 0–100% ladle bonus, and a cap at least as high as your saved meals.';return;}
        Object.assign(config,{manual:true,speed,ladleBonus:bonus,cap,companion:Number(f.get('companion')),capConfirmed:true});setup=false;paint();});
      const panel=host.querySelector('#cookDetail');
      function fillMealDetail(button){
        const id=Number(button.dataset.meal);
        panel.dataset.meal=button.dataset.meal;
        panel.innerHTML=mealDetails(catalog[id],id,model,rows[id],savedBonuses.get(id),config,capConfirmed);
      }
      host.querySelectorAll('[data-meal]').forEach(button=>{
        button.setAttribute('popovertarget','cookDetail');
        button.setAttribute('popovertargetaction','show');
        button.onclick=()=>fillMealDetail(button);
      });
      const previousButton=openedMeal===undefined?null:host.querySelector(`[data-meal="${openedMeal}"]`);
      if(previousButton){fillMealDetail(previousButton);panel.showPopover({source:previousButton});}
    }paint();
    if(!config.rates)calculate(data,rawRoot).then(result=>{
      rateLoading=false;
      if(result.values?.length){
        config.scenarios=result.scenarios;
        const output=s=>Math.max(...s.values.map(c=>c.speed*(1+c.ladleBonus/100)));
        const preferred=result.scenarios?.reduce((best,s)=>output(s)>output(best)?s:best);
        config.scenario=preferred?.id;config.rates=preferred?.values||result.values;
        const best=config.rates.reduce((a,b)=>b.speed*(1+b.ladleBonus/100)>a.speed*(1+a.ladleBonus/100)?b:a);
        config.character=best.id;
        if(!config.manual)Object.assign(config,{speed:best.speed,ladleBonus:best.ladleBonus});
      }else rateError=result.error||'Could not calculate kitchen speed.';
      if(tab!=='Cooking EXP'&&host._cookingRender===renderToken&&host.querySelector('[data-cook-tab]'))paint();
    });
  }
  const api={bonusShares,calculate,decode,cost,forecast,estimate,targets,compareLadles,duration,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Cooking=api;
})(typeof window!=='undefined'?window:globalThis);
