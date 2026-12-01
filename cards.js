(function(root){'use strict';
const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return v;}}return v;},num=v=>Number.isFinite(Number(v))?Number(v):0,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('{','').replaceAll('|',' ').replace(/\s+/g,' ').trim(),fmt=v=>num(v).toLocaleString();
const compact=v=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(num(v));
const groupNames=['World 1','World 2','Easy Resources','Medium Resources','World 3','Hard Resources','World 4','World 5','World 6','World 7','Dungeons','Bosses & Minibosses','Events'];
function flatten(c){return c.groups.flatMap((rows,group)=>rows.map((r,index)=>({id:r[0],code:r[1],group,index,world:groupNames[group]||`Group ${group+1}`,name:root.CARD_NAMES?.[r[0]]||pretty(r[0]),dropRate:num(r[2]),effect:pretty(r[3]).replace(/^\+/,'+'),effectCode:String(r[3]),base:num(r[4]),icon:`assets/Cards${r[1]}.png`})).filter(card=>card.id!=='Blank'));}
function cardLevel(count,requirement,id,data){
 if(!(count>0))return 0;
 let level=1;
 const rift=parse(data.Rift)||[],spelunk=parse(data.Spelunk)||[],options=parse(data.OptLacc),legacy=parse(data.OptionsListAccount);
 const extraTiers=Number(num(rift[0])>=45)+Number(num(spelunk?.[0]?.[2])>=1);
 for(let step=0;step<4+extraTiers;step++){
  const base=step+1+Math.floor(step/3);
  const scale=id==='Boss3B'?base:base+16*Math.floor(step/4)+100*Math.floor(step/5);
  const threshold=(id==='Boss3B'?1.5:Math.max(0,requirement))*scale*scale;
  if(count>threshold)level=step+2;
 }
 const forced=index=>String(options?.[index]??options?.h?.[index]??legacy?.[index]??legacy?.h?.[index]??'').split(',').some(key=>key.trim()===id);
 if(forced(603))return Math.max(level,7);
 return forced(155)?Math.max(level,6):level;
}
function bonusLabel(card){return card.effect.replace(/^\+?(?:%|px)?\s*/,'').replace(/\bMulti\b/g,'Multiplier').trim();}
function bonusAmount(card,value){
 const code=card.effectCode,prefix=code.startsWith('+{')?'+':'';
 const unit=code.startsWith('}x')?'x':code.includes('{%')?'%':code.startsWith('+{px')?'px':'';
 return prefix+fmt(value)+unit;
}
function cardBonusText(card){return card.owned?`${bonusAmount(card,card.base*card.tier)} ${bonusLabel(card)}`:'Not collected';}
function equippedTotals(cards){
 const totals=new Map();
 for(const card of cards){
  const value=(totals.get(card.effectCode)?.value||0)+card.base*card.tier;
  totals.set(card.effectCode,{card,value});
 }
 return [...totals.values()].map(({card,value})=>`<p><strong>${esc(bonusAmount(card,value))}</strong> ${esc(bonusLabel(card))}</p>`).join('')||'<p>No card bonuses in this preset.</p>';
}
function equippedFor(data,id){const direct=parse(data[`CardEquip_${id}`]??data[`CardEquip${id}`]);if(Array.isArray(direct))return direct;const player=parse(data[`PlayerDATABASE_${id}`]??data[`PlayerData_${id}`]);const nested=parse(player?.CardEquip??player?.h?.CardEquip);return Array.isArray(nested)?nested:[];}
/* replaced below
function model(data,rawRoot={},c=root.CARDS_CATALOG){const all=flatten(c),owned=parse(data.Cards0)||{},names=rawRoot.charNames||data.charNames||[];all.forEach((x,i)=>{const raw=owned[x.id]??owned[x.code]??owned[i]??0;x.count=num(raw);x.tier=x.count>0?Math.min(6,Math.floor(x.count/Math.max(1,x.dropRate))):0;x.owned=x.count>0;});const find=v=>all.find(x=>x.id===v||x.code===v||x.id===v?.[0]||x.code===v?.[0]),characters=Array.from({length:12},(_,id)=>{const slots=equippedFor(data,id),cards=slots.map(find).filter(Boolean),rawPresets=parse(data[`CardPreset_${id}`])||[],presets=Array.from({length:7},(_,p)=>{const values=Array.isArray(rawPresets[p])?rawPresets[p]:p===0?slots:[];return{slots:values,cards:values.map(find).filter(Boolean)};}),stuff=parse(data[`PlayerStuff_${id}`])||[],setMap=parse(data[`CSetEq${id}`]??data[`CSetEq_${id}`])||{};return{id,name:names[id]||`Character ${id+1}`,slots,cards,presets,activePreset:Math.max(0,Math.min(6,num(stuff[2]))),setMap};}).filter(x=>x.cards.length||x.presets.some(p=>p.cards.length)||names[x.id]);const sets=(c.sets||[]).slice(0,13).map((r,id)=>{const group=all.filter(x=>x.group===id),grade=group.length?Math.min(...group.map(x=>x.tier)):0,name=groupNames[id]||`Set ${id+1}`,effect:pretty(r[0]),base:num(r[1]);return{id,name,effect,base,grade,bonus:base*grade,icon:`assets/${r[2]}`};});return{all,characters,sets,owned:all.filter(x=>x.owned).length};}
*/
function model(data,rawRoot={},c=root.CARDS_CATALOG){
 const all=flatten(c),owned=parse(parse(data.Cards)?.[0])??parse(data.Cards0)??{},names=rawRoot.charNames||data.charNames||[];
 all.forEach((x,i)=>{x.count=num(owned[x.id]??owned[x.code]??owned[i]??0);x.tier=cardLevel(x.count,x.dropRate,x.id,data);x.owned=x.count>0;x.bonusText=cardBonusText(x);});
 const find=v=>all.find(x=>x.id===v||x.code===v||x.id===v?.[0]||x.code===v?.[0]);
 const characters=Array.from({length:12},(_,id)=>{const slots=equippedFor(data,id),cards=slots.map(find).filter(Boolean),rawPresets=parse(data[`CardPreset_${id}`])||[],presets=Array.from({length:7},(_,p)=>{const values=Array.isArray(rawPresets[p])?rawPresets[p]:p===0?slots:[];return{slots:values,cards:values.map(find).filter(Boolean)};}),stuff=parse(data[`PlayerStuff_${id}`])||[],setMap=parse(data[`CSetEq${id}`]??data[`CSetEq_${id}`])||{};return{id,name:names[id]||`Character ${id+1}`,slots,cards,presets,activePreset:Math.max(0,Math.min(6,num(stuff[2]))),setMap};}).filter(x=>x.cards.length||x.presets.some(p=>p.cards.length)||names[x.id]);
 const sets=(c.sets||[]).slice(0,13).map((r,id)=>{const group=all.filter(x=>x.group===id&&x.id!=='Blank'),totalLevels=group.reduce((sum,x)=>sum+x.tier,0),grade=group.length?Math.floor(totalLevels/group.length):0,name=groupNames[id]||`Set ${id+1}`,saveKey=String(r[0]),effect=pretty(r[0]).replace(/^% /,''),base=num(r[1]),nextTarget=group.length*(Math.min(5,grade)+1);return{id,name,effect,saveKey,base,grade,bonus:base*grade,progress:totalLevels,nextTarget,icon:`assets/${r[2]}`};});
 return{all,characters,sets,owned:all.filter(x=>x.owned).length};
}
let active='equipped',world='World 1',tier='all',cardCharacter=0,cardPreset=0,setPage=0,cardSearch='';
function cardTile(x){return`<button class="card-tile ${x.owned?'owned':'locked'}" data-card="${esc(x.id)}" popovertarget="cardDetail" popovertargetaction="show" aria-haspopup="dialog"><div class="card-frame tier-${Math.min(7,x.tier)}"><img src="${x.icon}" alt=""></div><span>${x.tier?`Tier ${x.tier}`:x.owned?'Owned':'Missing'}</span><strong>${esc(x.name)}</strong><small>${esc(x.bonusText)}</small><em>${compact(x.count)} cards</em></button>`;}
function render(host,data,rawRoot={},c=root.CARDS_CATALOG){const m=model(data,rawRoot,c);cardCharacter=Math.min(cardCharacter,Math.max(0,m.characters.length-1));function paint(){let body;if(active==='equipped'){const ch=m.characters[cardCharacter],preset=ch?.presets[cardPreset]||{slots:[],cards:[]};const equippedSet=m.sets.find(x=>Object.hasOwn(ch?.setMap||{},x.effect)||Object.hasOwn(ch?.setMap||{},String(x.effect).replaceAll(' ', '_')));body=ch?`<div class="card-loadout-controls"><label>Character <select id="cardCharacter">${m.characters.map((x,i)=>`<option value="${i}" ${i===cardCharacter?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><span>Active in save: Preset ${ch.activePreset+1}</span></div><div class="card-workspace"><aside class="card-bonus-panel"><h3>Bonuses &amp; sets</h3><h4>Equipped bonuses</h4><div class="card-total-list">${equippedTotals(preset.cards)}</div><p class="set-help">Card sets</p><div class="card-set-list">${m.sets.map(x=>`<article class="${equippedSet?.id===x.id?'equipped':''}"><img src="${x.icon}" alt=""><div><strong>${esc(x.name)}</strong><span>${x.grade?`+${fmt(x.bonus)}% ${esc(x.effect)}`:'Locked'}</span></div><b>${equippedSet?.id===x.id?'EQUIPPED':x.grade?'UNLOCKED':'LOCKED'}</b><em>${x.grade>=6?'MAX':`Tier ${x.grade}`}</em></article>`).join('')}</div></aside><section class="game-card-loadout"><header><h3>Card loadout</h3></header><div class="card-preset-line"><span>Presets</span><div>${ch.presets.map((p,i)=>`<button class="${i===cardPreset?'active':''}" data-card-preset="${i}" title="Preset ${i+1}${i===ch.activePreset?' · active in save':''}"><img src="assets/CardSet${i}.png" alt=""><b>${i+1}</b>${i===ch.activePreset?'<i>ACTIVE</i>':''}</button>`).join('')}</div></div><h3 class="equipped-title">Equipped cards</h3><div class="game-equipped-cards">${Array.from({length:8},(_,i)=>{const x=findPresetCard(preset.slots[i],m.all);return x?cardTile(x):'<div class="empty-card-slot">Empty</div>';}).join('')}</div></section></div>`:'<p class="collection-note">No per-character card records were found in this export.</p>';}else{const worlds=[...new Set(m.all.map(x=>x.world))],filtered=m.all.filter(x=>x.world===world&&(tier==='all'||x.tier===Number(tier)));body=`<div class="card-filters"><label>World / group <select id="cardWorld">${worlds.map(x=>`<option ${x===world?'selected':''}>${esc(x)}</option>`).join('')}</select></label><label>Tier <select id="cardTier"><option value="all">All tiers</option>${[0,1,2,3,4,5,6,7].map(x=>`<option value="${x}" ${String(x)===tier?'selected':''}>${x===0?'Missing / Tier 0':`Tier ${x}`}</option>`).join('')}</select></label><strong>${filtered.filter(x=>x.owned).length} / ${filtered.length} owned</strong></div><div class="card-catalog">${filtered.sort((a,b)=>b.tier-a.tier||a.index-b.index).map(cardTile).join('')}</div>`;}
host.innerHTML=`<div class="cards-summary"><strong>${m.owned}</strong> / ${m.all.length} cards owned</div><nav class="skill-tabs"><button class="skill-tab${active==='equipped'?' active':''}" data-cards-tab="equipped">Character Cards</button><button class="skill-tab${active==='collection'?' active':''}" data-cards-tab="collection">All Cards</button></nav>${body}<section id="cardDetail" class="planner-detail-popover card-game-detail" popover="auto" role="dialog" aria-labelledby="cardDetailTitle"></section>`;host.querySelectorAll('[data-cards-tab]').forEach(b=>b.onclick=()=>{active=b.dataset.cardsTab;paint();});host.querySelector('#cardCharacter')?.addEventListener('change',e=>{cardCharacter=num(e.target.value);cardPreset=m.characters[cardCharacter]?.activePreset||0;paint();});host.querySelectorAll('[data-card-preset]').forEach(b=>b.onclick=()=>{cardPreset=num(b.dataset.cardPreset);paint();});host.querySelector('#cardWorld')?.addEventListener('change',e=>{world=e.target.value;paint();});host.querySelector('#cardTier')?.addEventListener('change',e=>{tier=e.target.value;paint();});enhanceCardsUi(host,m);}paint();if(active==='search')renderCardSearch(host,m);}
function findPresetCard(value,all){return all.find(x=>x.id===value||x.code===value||x.id===value?.[0]||x.code===value?.[0]);}
function enhanceCardSetPanel(host,m,force=false){
 const panel=host.querySelector('.card-bonus-panel'),list=panel?.querySelector('.card-set-list');if(!panel||!list||(!force&&panel.dataset.setEnhanced))return;
 const ch=m.characters[cardCharacter];
 const articles=[...list.querySelectorAll('article')],equippedSet=m.sets.find(x=>Object.hasOwn(ch?.setMap||{},x.saveKey)),pages=Math.max(1,Math.ceil(articles.length/3));setPage=Math.min(setPage,pages-1);
 articles.forEach((article,index)=>{const set=m.sets[index],equipped=equippedSet?.id===set?.id;article.hidden=index<setPage*3||index>=setPage*3+3;article.classList.toggle('equipped',equipped);const badge=article.querySelector('b');if(badge)badge.textContent=equipped?'EQUIPPED':set?.grade?'UNLOCKED':'LOCKED';});
 let pager=panel.querySelector('.card-set-pager');if(!pager){pager=document.createElement('nav');pager.className='card-set-pager';panel.append(pager);}
 pager.innerHTML=`<button data-set-page="prev" ${setPage===0?'disabled':''} aria-label="Previous card sets">&#9664;</button><span>${Array.from({length:pages},(_,i)=>`<button class="${i===setPage?'active':''}" data-set-page="${i}" aria-label="Card sets page ${i+1}">${i+1}</button>`).join('')}</span><button data-set-page="next" ${setPage===pages-1?'disabled':''} aria-label="Next card sets">&#9654;</button>`;
 pager.querySelectorAll('[data-set-page]').forEach(button=>button.onclick=()=>{const value=button.dataset.setPage;setPage=value==='prev'?Math.max(0,setPage-1):value==='next'?Math.min(pages-1,setPage+1):num(value);enhanceCardSetPanel(host,m,true);});panel.dataset.setEnhanced='1';
}
function enhanceCardDetails(host,m){
 const panel=host.querySelector('#cardDetail');
 if(!panel)return;
 host.querySelectorAll('[data-card]:not([data-rich-detail])').forEach(button=>{
  button.dataset.richDetail='1';
  button.onclick=()=>{
   const card=m.all.find(entry=>entry.id===button.dataset.card);
   if(!card)return;
   panel.innerHTML=`<header class="planner-detail-header"><h3 id="cardDetailTitle">${esc(card.name)}</h3><button type="button" class="planner-detail-close" popovertarget="cardDetail" popovertargetaction="hide" aria-label="Close card details" autofocus>×</button></header><div class="card-popup-copy"><p class="card-popup-tier"><span aria-hidden="true">${'★'.repeat(card.tier)}${'☆'.repeat(Math.max(0,7-card.tier))}</span> Tier ${card.tier||0} · ${esc(card.world)}</p><strong>${esc(card.bonusText)}</strong><p>${compact(card.count)} ${card.count===1?'card':'cards'} collected</p></div><div class="card-popup-art tier-${Math.min(7,card.tier)}"><img src="${card.icon}" alt=""></div>`;
  };
 });
}
function searchCards(m){const query=cardSearch.trim().toLowerCase();return m.all.filter(card=>!query||`${card.name} ${card.effect} ${card.world}`.toLowerCase().includes(query)).sort((a,b)=>Number(b.owned)-Number(a.owned)||b.tier-a.tier||a.name.localeCompare(b.name));}
function updateCardSearchResults(panel,m){const matches=searchCards(m),query=cardSearch.trim().toLowerCase(),count=panel.querySelector('[data-search-count]'),catalog=panel.querySelector('.card-search-results');if(count)count.textContent=`${matches.length} cards`;if(catalog)catalog.innerHTML=matches.map(cardTile).join('')||'<p class="collection-note">No cards match that search.</p>';panel.querySelectorAll('[data-card-query]').forEach(button=>button.classList.toggle('active',query===button.dataset.cardQuery.toLowerCase()));enhanceCardDetails(panel.closest('#content')||panel.parentElement,m);}
function renderCardSearch(host,m){
 const nav=host.querySelector('.skill-tabs'),detail=host.querySelector('#cardDetail');if(!nav||!detail)return;active='search';nav.querySelectorAll('.skill-tab').forEach(button=>button.classList.toggle('active',button.dataset.cardsTab==='search'));
 let node=nav.nextSibling;while(node&&node!==detail){const next=node.nextSibling;node.remove();node=next;}
 detail.insertAdjacentHTML('beforebegin',`<section class="card-search-panel"><div class="card-search-controls"><label>Search cards <input id="cardSearchInput" type="search" value="${esc(cardSearch)}" placeholder="Passive, multikill, drop rate…" autocomplete="off" dir="ltr"></label><strong data-search-count></strong></div><div class="card-search-chips">${['Passive','Multikill','Drop Rate','Damage','Skill','AFK'].map(label=>`<button data-card-query="${label}">${label}</button>`).join('')}<button data-card-query="">All</button></div><div class="card-catalog card-search-results"></div></section>`);
 const panel=host.querySelector('.card-search-panel'),input=host.querySelector('#cardSearchInput');input?.addEventListener('input',event=>{cardSearch=event.target.value;updateCardSearchResults(panel,m);});panel.querySelectorAll('[data-card-query]').forEach(button=>button.onclick=()=>{cardSearch=button.dataset.cardQuery;input.value=cardSearch;updateCardSearchResults(panel,m);input.focus();});updateCardSearchResults(panel,m);
}
function enhanceCardSearchTab(host,m){const nav=host.querySelector('.skill-tabs');if(!nav||nav.querySelector('[data-cards-tab="search"]'))return;const button=document.createElement('button');button.className=`skill-tab${active==='search'?' active':''}`;button.dataset.cardsTab='search';button.textContent='Search Cards';button.onclick=()=>renderCardSearch(host,m);nav.append(button);}
function enhanceCardsUi(host,m){enhanceCardSearchTab(host,m);enhanceCardDetails(host,m);enhanceCardSetPanel(host,m);}
const api={flatten,cardLevel,cardBonusText,model,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CardsPage=api;})(typeof window!=='undefined'?window:globalThis);
