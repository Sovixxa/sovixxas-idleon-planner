(function(root){
'use strict';
const M=root.DivinityPlannerModel,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v===null||v===undefined||!Number.isFinite(Number(v))?'Unavailable':Math.abs(v)>=1e9?Number(v).toExponential(3).replace('e+','e'):Number(v).toLocaleString(undefined,{maximumFractionDigits:3});
const stat=(label,value)=>`<article class="divinity-stat"><small>${esc(label)}</small><strong>${esc(value)}</strong></article>`;
const cache=new WeakMap();let kidTab='upgrades',characterId=0,metric='points';
function links(host){host.querySelectorAll('[data-div-open]').forEach(b=>b.onclick=()=>root.dispatchEvent(new CustomEvent('idleon:navigate',{detail:b.dataset.divOpen})));}
function renderCoral(host,raw,afterRender){
 const model=M.decode(raw),god=root.DIVINITY_CATALOG?.gods[model.chosen-1];
 function paint(){
  const singular=kidTab==='singularities',rows=model.upgrades.slice(singular?6:0,singular?12:6);
  host.innerHTML=`<div class="section-head compact"><div><p class="eyebrow">World 7 · Divinity</p><h2>Coral Kid</h2><p>Turn devotion into account bonuses. Compare your current upgrades with the next level.</p></div></div><div class="divinity-stats">${stat('Divinity points',fmt(model.points))}${stat('Total Divinity levels',fmt(model.totalLevel))}${stat('God Rank',fmt(model.rank))}${stat('Account-wide link',god?.name||(model.chosen===null?'Unavailable':'None selected'))}${stat('Singularity mode',model.unlocked===null?'Unknown':model.unlocked?'Unlocked':'Locked')}${stat('Spirals · storage + bags',fmt(model.spirals))}</div><nav class="skill-tabs" aria-label="Coral Kid sections">${[['upgrades','Coral Upgrades'],['singularities','Singularities']].map(([id,label])=>`<button type="button" class="skill-tab ${kidTab===id?'active':''}" data-kid-tab="${id}" aria-pressed="${kidTab===id}">${label}</button>`).join('')}</nav>${!model.available?'<section class="exp-card"><h3>Load your account</h3><p>Import a complete export to see saved levels, upgrade costs and transmutation progress.</p></section>':''}${singular?singularity(model):`<section class="exp-card coral-link"><img src="assets/CoralKid.png" alt="Coral Kid"><div><p class="eyebrow">Divinity upgrades</p><h3>Coral Kid</h3><p>Spend Divinity points and Singularity Spirals to strengthen your account.</p><small>${god?'Current volcano link: '+esc(god.name)+'. ':''}Upgrade unlocks depend on your total Divinity levels.</small></div><button type="button" class="secondary" data-div-open="divinity">View Divinity</button></section>`}<div class="coral-upgrades">${rows.map(u=>upgrade(u,model)).join('')}</div><p class="muted coral-footnote">Upgrade names here describe their effects. Costs and bonuses use the saved level; the preview does not spend resources or change your save.</p>`;
  host.querySelectorAll('[data-kid-tab]').forEach(b=>b.onclick=()=>{kidTab=b.dataset.kidTab;paint();});links(host);afterRender?.();
 }paint();
}
function upgrade(u,m){const wallet=u.id<6?m.points:m.spirals,canAfford=wallet!==null&&u.cost!==null?wallet>=u.cost:null,status=u.eligible===false?'Locked':u.eligible===null?'Unlock unknown':canAfford===null?'Cost check unavailable':canAfford?'Affordable':'Save up';return `<article class="coral-upgrade ${u.eligible===false?'is-locked':''}"><header><span class="coral-upgrade-number">${u.id+1}</span><div><h3>${esc(u.name)}</h3><small>Level ${u.level===null?'?':fmt(u.level)}</small></div><span class="coral-status ${canAfford&&u.eligible?'ready':''}">${status}</span></header><div class="coral-upgrade-values"><div><small>CURRENT</small><p>${esc(M.effect(u.id,u.value,m))}</p></div><div><small>NEXT LEVEL</small><p>${esc(M.effect(u.id,u.next,m))}</p></div></div><footer><div><small>NEXT UPGRADE COST</small><strong>${fmt(u.cost)} ${esc(u.currency)}</strong></div><small>${u.requirement?`${fmt(u.requirement)} total Divinity levels`:'First upgrade'}${u.id>=6?' · Menagerie unlock required':''}</small></footer>${wallet!==null&&u.cost!==null&&!canAfford?`<p class="muted">${fmt(Math.max(0,u.cost-wallet))} more ${esc(u.currency)} needed.</p>`:''}</article>`;}
function singularity(m){const c=m.conversion;return `<section class="exp-card singularity-panel"><div class="section-head compact"><div><p class="eyebrow">Singularity Spirals</p><h3><img class="singularity-icon" src="assets/CKsing.png" alt="">Transmutation preview</h3><p>${m.unlocked===true?'Unlocked through the Luminous Menagerie.':m.unlocked===false?'Unlock Singularity Mode in the Luminous Menagerie to transmute.':'Menagerie unlock status is unavailable in this export.'}</p></div><button type="button" class="secondary" data-div-open="menagerie">Menagerie</button></div><div class="singularity-inputs">${stat('Points to convert',fmt(m.points))}${stat('Active kills banked',fmt(m.kills))}${stat('Claimed AFK hours',fmt(m.hours))}</div><div class="divinity-equation">${c?`${fmt(c.base)} base × ${fmt(c.killMulti)} kill multiplier × ${fmt(c.timeMulti)} time multiplier<br><strong>${fmt(c.spirals)} Singularity Spirals</strong>`:'Transmutation inputs unavailable. Import a newer complete save.'}</div><p>Transmuting in the game consumes all saved Divinity points and resets the banked kills and hours. The payout is rounded down and capped at 1 billion Spirals.</p><details><summary>How the three factors work</summary><p><strong>Base:</strong> game log of points + 5 × the amount above log 12, multiplied by Transmute Base.</p><p><strong>Kills:</strong> 1 + [5 × max(0, log₂(kills) − 16) + max(0, 25 × floor(game log(kills) − 5))] / 100.</p><p><strong>Time:</strong> 0.1 + [5 × min(120, hours) + 5 × √max(0, hours − 120)] / 100.</p><p>Game log uses ln(max(value, 1)) / 2.30259. Claimed Divinity AFK supplies whole hours. Other AFK activities contribute ${fmt(m.upgrades[9].value===null?null:Math.min(100,m.upgrades[9].value))}% with Time from All AFK; unclaimed time is not included.</p></details></section>`;}
function renderBreakdown(host,raw){
 host.innerHTML='<section class="exp-card" role="status">Calculating Divinity sources for your characters…</section>';
 const token={};host.divinityRequest=token;
 const show=result=>{if(host.divinityRequest!==token||!host.isConnected)return;paintBreakdown(host,result);};
 if(cache.has(raw)){show(cache.get(raw));return;}
 const worker=new Worker('divinity-breakdown-worker.js');
 const timeout=setTimeout(()=>{worker.terminate();fail('The calculation timed out. Reopen Breakdown to retry.');},90000);
 function fail(message){clearTimeout(timeout);worker.terminate();if(host.divinityRequest!==token||!host.isConnected)return;host.innerHTML=`<section class="exp-card"><h3>Breakdown unavailable</h3><p>${esc(message)}</p></section>`;}
 worker.onmessage=e=>{clearTimeout(timeout);worker.terminate();if(e.data.error){fail(e.data.error);return;}cache.set(raw,e.data.result);show(e.data.result);};
 worker.onerror=e=>fail(e.message||'Unable to load the calculation engine.');worker.postMessage(raw);
}
function paintBreakdown(host,result){
 if(!result.length){host.innerHTML='<section class="exp-card">No characters found. Load a complete account export.</section>';return;}
 const ch=result.find(c=>c.id===characterId)||result[0];characterId=ch.id;const b=ch[metric];
 const bonusLabel=(source,type)=>{
  const unit=type==='add'?'%':'×';
  const value=source.value===null?'Unavailable':fmt(source.value)+unit;
  const maximum=Number.isFinite(source.maximum)?fmt(source.maximum)+unit:'variable';
  return `${value} / ${maximum}`;
 };
 const sourceRows=(rows,type)=>rows.map((s,index)=>`<tr><td><button type="button" class="divinity-source-link" data-div-source="${type}:${index}" aria-haspopup="dialog">${esc(s.name)}</button></td><td class="divinity-source-limit">${s.limits?`<strong>${esc(s.limits.kind)}</strong><p>${esc(s.limits.detail)}</p>`:''}</td><td class="divinity-source-value">${bonusLabel(s,type)}</td></tr>`).join('');
 host.innerHTML=`<div class="divinity-breakdown-controls"><label>Character<select aria-label="Divinity breakdown character">${result.map(c=>`<option value="${c.id}" ${c.id===characterId?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><div class="skill-tabs" aria-label="Divinity breakdown metric">${[['points','Divinity Points'],['exp','Divinity EXP']].map(([id,label])=>`<button type="button" class="skill-tab ${metric===id?'active':''}" data-div-metric="${id}" aria-pressed="${metric===id}">${label}</button>`).join('')}</div></div><div class="divinity-stats breakdown-stats">${stat((root.DIVINITY_CATALOG?.styles[ch.styleId]?.name||'Style')+' base / hour',fmt(b.base))}${stat('Additive pool',b.pool===null?'Unavailable':fmt(b.pool)+'×')}${stat('Total rate multiplier',b.multiplier===null?'Unavailable':fmt(b.multiplier)+'×')}${stat('Style rate before activity',b.rate===null?'Unavailable':fmt(b.rate)+' / hr')}</div><div class="divinity-source-columns"><section class="exp-card"><h3>Additive bonuses · ${b.pool===null?'Unavailable':'+'+fmt((b.pool-1)*100)+'%'}</h3><p>These percentages add together once.</p><table class="divinity-source-table"><thead><tr><th scope="col">Source</th><th scope="col">Cap / breakpoint</th><th scope="col">Bonus / max</th></tr></thead><tbody>${sourceRows(b.additive,'add')}</tbody></table></section><section class="exp-card"><h3>Separate multipliers</h3><p>Multiply these factors together and by the additive pool.</p><table class="divinity-source-table"><thead><tr><th scope="col">Source</th><th scope="col">Cap / breakpoint</th><th scope="col">Factor / max</th></tr></thead><tbody>${sourceRows(b.multipliers,'multiply')}</tbody></table></section></div>${metric==='exp'&&ch.gear?.some(s=>s.name&&Number.isFinite(s.value))?`<details class="exp-card"><summary>Inside the equipment EXP bonus</summary><p class="muted">These values are already included in the equipment row above.</p><table class="divinity-source-table"><tbody>${ch.gear.filter(s=>s.name&&Number.isFinite(s.value)).map(s=>`<tr><td>${esc(s.name)}</td><td>+${fmt(s.value)}%</td></tr>`).join('')}</tbody></table></details>`:''}`;
 host.querySelector('select').onchange=e=>{characterId=Number(e.target.value);paintBreakdown(host,result);};host.querySelectorAll('[data-div-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.divMetric;paintBreakdown(host,result);});links(host);
 host.querySelectorAll('[data-div-source]').forEach(button=>button.onclick=()=>{
  const [group,index]=button.dataset.divSource.split(':');
  const source=(group==='add'?b.additive:b.multipliers)[Number(index)];
  showSourceInfo(host,source,button,bonusLabel(source,group));
 });
}
function showSourceInfo(host,source,trigger,bonus){
 host.querySelector('.divinity-source-dialog')?.remove();
 const detail=document.createElement('section');
 detail.id='divinitySourceDetail';detail.className='divinity-source-dialog planner-detail-popover';
 detail.setAttribute('popover','auto');
 detail.setAttribute('role','dialog');
 detail.setAttribute('aria-labelledby','divinity-source-title');
 const descriptions={
  'Polytheism · shared points bonus':'Uses your highest effective Polytheism level for all characters.',
  'Shared Beliefs':'Uses your highest effective Shared Beliefs level for all characters.',
  'Box of Gosh':'Third box bonus for the selected character.',
  'King Doot · Pet Mart+':'Upgraded Doot multiplies Divinity points by 1.25×.',
  'Meritocracy · all skill EXP':'Multiplies all skill EXP.',
  'Legend talent · all skill EXP':'Multiplies all skill EXP.',
  'All-skill EXP companion':'Includes the upgraded companion bonus.',
  'Divinity EXP companion':'A separate multiplier to Divinity EXP.',
  'Guild skill EXP':'Your guild’s skill EXP bonus.'
 };
 const description=descriptions[source.name]??source.where?.replace(/ \(client slot \d+\)/,'');
 detail.innerHTML=`<header class="planner-detail-header"><h3 id="divinity-source-title">${esc(source.name)}</h3><button type="button" class="planner-detail-close" data-source-close popovertarget="divinitySourceDetail" popovertargetaction="hide" aria-label="Close bonus details" autofocus>×</button></header><p><strong>${esc(bonus)}</strong> · Bonus / max</p>${description?`<p>${esc(description)}</p>`:''}${source.limits?`<p class="divinity-source-dialog-limit"><strong>${esc(source.limits.kind)}</strong><br>${esc(source.limits.detail)}</p>`:''}${source.page?'<footer><button type="button" class="secondary" data-source-page>Go to page</button></footer>':''}`;
 host.append(detail);
 detail.querySelector('[data-source-page]')?.addEventListener('click',()=>{detail.hidePopover();root.dispatchEvent(new CustomEvent('idleon:navigate',{detail:source.page}));});
 detail.addEventListener('toggle',event=>{if(event.newState==='closed')detail.remove();});
 detail.showPopover({source:trigger});
}
root.DivinityPlanner={renderCoral,renderBreakdown};
})(window);
