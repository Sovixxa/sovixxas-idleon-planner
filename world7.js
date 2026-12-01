(function(root){'use strict';
const parse=v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return v;}}return v;},num=v=>Number.isFinite(Number(v))?Number(v):0,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),pretty=v=>String(v??'').replaceAll('_',' ').replaceAll('@',' ').replace(/[{}^$]/g,'').replace(/\|/g,' ').replace(/\s+/g,' ').trim(),fmt=v=>num(v).toLocaleString(undefined,{maximumFractionDigits:2});
function mineheadBosses(data,c=root.WORLD7_CATALOG){
 const r=parse(data.Research)||[],state=r[7]||[],known=Array.isArray(r[7])&&r[7][4]!=null,beaten=Math.max(0,Math.floor(num(state[4]))),research=c.Research||[],order=research[10]||[],names=research[11]||[];
 const bosses=order.map((nameId,id)=>{const value=num(research[20]?.[id]),template=String(research[19]?.[id]||'Reward not listed');return{id,icon:`assets/MineH${num(nameId)}.png`,name:pretty(names[num(nameId)]||`Opponent ${id+1}`),title:pretty(research[16]?.[id]),hp:(5+2*id+id*id)*Math.pow(1.8,id)*Math.pow(1.85,Math.floor(Math.max(0,id-4)/3))*Math.pow(4,Math.floor(Math.max(0,id-5)/7)),mines:Math.round(Math.min(40,Math.max(1,1+Math.floor(id/3)+Math.floor(id/7)+Math.floor(id/13)+Math.min(1,Math.floor(id/15))+Math.floor(id/17)))),reward:pretty(template.replaceAll('{',String(value)).replaceAll('}',String(1+value/100)).replaceAll('$','[live value]').replaceAll('@','')),status:!known?'Unknown':id<beaten?'Defeated':id===beaten?'Current':'Locked',unlock:id?`Defeat ${pretty(names[num(order[id-1])])} (boss ${id})`:'First opponent after unlocking Minehead'};});
 return{bosses,known,beaten,bestHit:num(state[6]),tries:num(state[8])};
}
function minehead(data,c=root.WORLD7_CATALOG){const r=parse(data.Research)||[],levels=r[8]||[],misc=r[7]||[];return{available:Array.isArray(r)&&r.length>8,currency:num(misc[5]),levels,upgrades:c.MineheadUPG.map((x,id)=>({id,name:pretty(x[0]),max:num(x[1]),growth:num(x[2]),perLevel:num(x[3]),level:num(levels[id]),description:pretty(x[5])}))};}

const known = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
const mineStandard = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const mineScientific = new Intl.NumberFormat('en', { notation: 'scientific', maximumFractionDigits: 2 });
const mineNum = value => value == null || Number.isNaN(value) ? '—' : !Number.isFinite(value) ? 'Too large' :
  (Math.abs(value) >= 1e9 ? mineScientific : mineStandard).format(value);
const mineStats = entries => `<dl class="mine-progress-stats">${entries.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
const mineheadJobs = new WeakMap();

function loadMinehead(raw) {
  if (mineheadJobs.has(raw)) return mineheadJobs.get(raw);
  const job = new Promise(resolve => {
    const worker = new Worker('minehead-worker.js');
    const finish = result => {
      clearTimeout(timeout);
      worker.terminate();
      resolve(result);
    };
    const timeout = setTimeout(() => finish({error:'Minehead calculation timed out.'}), 30000);
    worker.onmessage = ({data}) => finish(data);
    worker.onerror = () => finish({error:'Could not load the Minehead calculator.'});
    try { worker.postMessage(raw); } catch { finish({error:'Could not read the saved account.'}); }
  }).catch(() => ({error:'Could not load the Minehead calculator.'}));
  mineheadJobs.set(raw, job);
  job.then(result => { if (result.error) mineheadJobs.delete(raw); });
  return job;
}

function mineheadBossBoard(data, decoded) {
  const m = mineheadBosses(data);
  const saved = decoded?.minehead;
  const statusText = m.known ? `${Math.min(m.beaten, m.bosses.length)} / ${m.bosses.length} defeated` : 'Progress unavailable';
  const rows = m.bosses.map(x => {
    const actual = saved?.opponents?.[x.id];
    const hp = actual?.maxHP ?? x.hp;
    const charges = actual?.minesCount ?? x.mines;
    const adjustedHP = !!actual && (x.id < 10 || decoded.tunedHP);
    return `<article class="mine-boss-card ${x.status==='Current'?'current':''}"><header>
      <span class="mine-boss-portrait"><img src="${esc(x.icon)}" alt="" loading="lazy"><span class="mine-boss-number">${x.id+1}</span></span>
      <div><h4>${esc(x.name)}</h4><small>${esc(x.title)}</small></div><span class="mine-boss-status">${esc(x.status)}</span></header>
      <dl><div><dt>${adjustedHP?'Health':'Base health'}</dt><dd title="${esc(hp)}">${esc(mineNum(hp))} HP</dd></div><div><dt>${actual?'Depth charges':'Base depth charges'}</dt><dd>${charges}</dd></div></dl>
      <p class="mine-boss-unlock"><strong>Unlock</strong>${esc(x.unlock)}</p><div class="mine-boss-reward"><span>${x.status==='Defeated'?'Reward earned':'Defeat reward'}</span><p>${esc(x.reward)}</p></div></article>`;
  });
  return `<section class="mine-boss-board"><header><div><h3>Minehead bosses</h3><p>${esc(statusText)}</p></div></header>
    <div class="mine-boss-grid">${rows.join('')}</div></section>`;
}

function mineheadOverview(decoded, raw, state) {
  const mine = decoded?.minehead;
  const board = mine?.board;
  const savedFound = Array.isArray(raw[0]) && known(state[6]) !== null && Array.isArray(raw[8]);
  const tries = known(state[8]);
  const attempts = tries === null ? '—' : mine ? `${mineNum(tries)} / ${mineNum(mine.dailyTriesMax)}` : mineNum(tries);
  const boardSize = board?.columns > 0 && board?.rows > 0 ? `${board.columns} × ${board.rows}` : '—';
  const income = savedFound && mine ? mineNum(mine.currencyGain) : '—';
  return `<section><header class="mine-overview-head"><h3>Depth Charge</h3>${income!=='—'?'<button type="button" class="secondary mine-sources" data-mine-detail="income" popovertarget="mine-progress-detail" popovertargetaction="show">Mine Currency sources</button>':''}</header>${mineStats([
    ['Mine Currency / hr', income], ['Base damage', mineNum(mine?.baseDMG)], ['Best saved hit', mineNum(known(state[6]))],
    ['Max HP', mineNum(mine?.maxHP_You)], ['Daily tries', attempts], ['Board size', boardSize],
    ['Gold tiles', mineNum(board?.goldTiles)], ['Blockers', mineNum(board?.blockers)], ['Instant reveals', mineNum(board?.instantReveals)],
    ['Flags', mineNum(board?.flags)], ['Bonus damage per revealed tile', board ? `+${mineNum(board.tileDamage)}%` : '—'],
    ['Bluecrown chance', board ? `${mineNum(100*board.bluecrownChance)}%` : '—'],
    ['Bluecrown damage', board?.bluecrownChance > 0 ? `${mineNum(board.bluecrownMulti)}×` : '—'],
    ['Jackpot chance', board ? `${mineNum(100*board.jackpotChance)}%` : '—'], ['Jackpot tiles', mineNum(board?.jackpotTiles)]
  ])}</section>`;
}

function mineUpgradeRows(data, decoded) {
  const model = minehead(data);
  const currency = known(parse(data.Research)?.[7]?.[5]);
  return model.upgrades.map(upgrade => {
    const saved = decoded?.minehead?.upgrades?.[upgrade.id];
    const level = known(model.levels[upgrade.id]);
    const req = 1 + 3*upgrade.id + Math.floor(upgrade.id/3) + Math.floor(upgrade.id/11);
    const researchLevel = decoded?.researchLevel;
    const cost = level === null ? null : (saved?.cost ?? null);
    const npc = upgrade.max === 0;
    const maxed = level !== null && upgrade.max < 999 && level >= upgrade.max;
    const locked = !maxed && researchLevel > 0 && researchLevel < req;
    const exactCost = upgrade.id < 10 || decoded?.tunedCost === true || cost === null;
    const status = npc ? 'NPC upgrade' : maxed ? 'Maxed' : locked ? 'Locked' : level === null || cost === null || currency === null || !(researchLevel > 0) ? 'Unavailable' :
      !exactCost ? 'Base cost' : currency >= cost ? 'Affordable' : 'Needs currency';
    return {...upgrade, level, req, cost, exactCost, maxed, status, savedEffect: saved?.description};
  });
}

function mineheadUpgrades(rows, filter) {
  const entries = rows.filter(row => filter === 'All' || row.status === filter);
  return `<section><div class="mine-upgrade-controls"><label for="mine-upgrade-filter">Show upgrades</label><select id="mine-upgrade-filter">${['All','Affordable','Needs currency','Locked','Maxed'].map(option=>`<option${option===filter?' selected':''}>${option}</option>`).join('')}</select></div>
    ${entries.length ? `<div class="mine-upgrade-grid">${entries.map(x=>`<button class="mine-upgrade-card" type="button" data-mine-detail="${x.id}" popovertarget="mine-progress-detail" popovertargetaction="show">
      <img src="assets/MineUpg${x.id}.png" width="38" height="38" alt="" loading="lazy">
      <span><strong>${esc(x.name)}</strong><small>${x.level===null?'Level unavailable':`Level ${mineNum(x.level)}`} · ${x.status}</small></span>
      <span class="mine-upgrade-value">${x.status==='NPC upgrade'?'—':x.maxed?'Maxed':x.status==='Locked'?`Research ${x.req}`:x.cost===null?'—':`${mineNum(x.cost)} ${x.exactCost?'':'base'}`}</span></button>`).join('')}</div>` : '<p>No upgrades match this filter.</p>'}</section>`;
}

function glimboRows(raw, decoded, data) {
  const catalog = root.WORLD7_CATALOG.Research;
  const storageItems = parse(data.ChestOrder);
  const storageCounts = parse(data.ChestQuantity);
  const storage = Array.isArray(storageItems) && Array.isArray(storageCounts) ? new Map() : null;
  if (storage) storageItems.forEach((item, index) => storage.set(item, (storage.get(item) ?? 0) + num(storageCounts[index])));
  return catalog[27].map((item, index) => {
    const saved = decoded?.minehead?.glimbo?.[index];
    const trades = known(raw[12]?.[index]);
    const name = pretty(saved?.itemName || root.ITEM_NAMES?.[item] || root.World7?.glimboItemNames?.[item] || item);
    const cap = trades === null || !saved ? '—' : `${mineNum(saved.currentMaxLevel)} → ${mineNum(saved.nextMaxLevel)}`;
    return { item, trades, name, cap, cost: trades === null ? null : saved?.cost, storage: storage ? (storage.get(item) ?? 0) : null,
      bogo: String(catalog[29]?.[index]) === '1',
      upgrade: pretty(saved?.upgradeName || `Vault upgrade ${Number(catalog[26][index])+1}`) };
  });
}

function glimboBoard(rows, bogoLevel) {
  return `<section class="mine-trades">${mineStats([['Glimbo BOGO level',mineNum(bogoLevel)],['BOGO-eligible trades',mineNum(rows.filter(row=>row.bogo).length)]])}
  <div class="mine-upgrade-grid">${rows.map(row=>`<article class="mine-trade-card">
    <header><img src="assets/${esc(row.item)}.png" width="36" height="36" alt="" loading="lazy"><div><h3>${esc(row.name)}</h3><span>${esc(row.upgrade)}</span></div></header>
    ${mineStats([['Next cost',mineNum(row.cost==null?null:Math.ceil(row.cost))],['In storage',mineNum(row.storage)],['Trades',mineNum(row.trades)],['Vault level cap',row.cap]])}
  </article>`).join('')}</div></section>`;
}

function bindMineheadDetails(host, upgrades, decoded, currency) {
  const popup = host.querySelector('#mine-progress-detail');
  host.querySelectorAll('[data-mine-detail]').forEach(button => button.addEventListener('click', () => {
    let title, details;
    if (button.dataset.mineDetail === 'income') {
      title = 'Mine Currency sources';
      const breakdown = decoded.minehead.currencyGainBreakdown;
      details = mineStats([['Base per hour',mineNum(breakdown.base)], ...breakdown.categories[0].sources.filter(x=>x.value!==1).map(x=>[x.name,`${mineNum(x.value)}×`])]);
    } else {
      const x = upgrades[Number(button.dataset.mineDetail)];
      title = x.name;
      const deficit = x.cost == null || currency === null ? null : Math.max(0,x.cost-currency);
      const rate = decoded?.minehead?.currencyGain;
      details = mineStats([
        ['Saved level',mineNum(x.level)],['Max level',x.max<999?mineNum(x.max):'Uncapped'],['Research level needed',mineNum(x.req)],
        [x.exactCost?'Next cost':'Base-tuning cost',x.maxed?'—':mineNum(x.cost)],
        ...(!x.maxed && x.exactCost && deficit > 0 && rate > 0 ? [['Time to afford at current rate',`${mineNum(deficit/rate)} hr`]] : [])
      ]) + (x.savedEffect?`<p>${esc(x.savedEffect.replaceAll('$','—'))}</p>`:'');
    }
    popup.innerHTML = `<header><h3 id="mine-progress-title">${esc(title)}</h3><button type="button" class="mine-progress-close" popovertarget="mine-progress-detail" popovertargetaction="hide" aria-label="Close details">×</button></header>${details}`;
  }));
}

const mineTabs = [['upgrades','Upgrades'],['doublers','Doublers'],['bosses','Bosses'],['overview','Overview']];
let mineTab = 'upgrades';

function renderMinehead(host, kind, data, rawRoot) {
  const raw = parse(data.Research) || [];
  const state = raw[7] || [];
  const currency = known(state[5]);
  const mine = kind === 'minehead';
  const levels = raw[mine ? 8 : 12];
  const hasSave = Array.isArray(levels) && levels.some(value=>known(value)!==null);
  let decoded = null, error = '', filter = 'All';
  const request = {};
  host.mineheadRequest = request;

  function paint() {
    const upgrades = mine ? mineUpgradeRows(data, decoded) : [];
    const trades = mine ? [] : glimboRows(raw, decoded, data);
    const totalTrades = decoded?.minehead?.glimboTotalTrades ?? (trades.every(row=>row.trades!==null) ? trades.reduce((sum,row)=>sum+row.trades,0) : null);
    const summary = mine ? `${mineNum(currency)} Mine Currency` : `${mineNum(totalTrades)} total trades`;
    const body = !mine ? glimboBoard(trades, decoded?.glimboBogoLevel) : mineTab === 'bosses' ? mineheadBossBoard(data, decoded) :
      mineTab === 'overview' ? mineheadOverview(decoded, raw, state) : mineTab === 'doublers' ? root.StationDoublers.content('minehead', data) : mineheadUpgrades(upgrades, filter);
    const notice = error || (!hasSave ? 'Load a save to see progress and adjusted costs.' : !decoded ? 'Calculating saved rates and prices…' : '');
    host.innerHTML = `<div class="mine-progress" data-minehead-view="${kind}"><header class="w7-hero mine-progress-hero">
      <img src="assets/${mine?'MineHead0':'nav-Glimbo'}.png" alt=""><div><p class="eyebrow">World 7</p><h2>${mine?'Minehead':'Glimbo’s Swap Meet'}</h2>
      <p>${mine?'Depth Charge upgrades, bosses, and board stats.':'Trade materials to raise Upgrade Vault level caps.'}</p></div><strong>${esc(summary)}</strong></header>
      ${mine?`<nav class="skill-tabs" aria-label="Minehead pages">${mineTabs.map(([tab,label])=>`<button type="button" class="skill-tab${mineTab===tab?' active':''}" aria-pressed="${mineTab===tab}" data-mine-tab="${tab}">${label}</button>`).join('')}</nav>`:''}
      ${notice?`<p class="mine-progress-status" role="status">${esc(notice)}</p>`:''}${body}
      <section id="mine-progress-detail" class="mine-progress-popup" popover="auto" aria-labelledby="mine-progress-title"></section></div>`;
    host.querySelectorAll('[data-mine-tab]').forEach(button=>button.addEventListener('click',()=>{mineTab=button.dataset.mineTab;paint();host.querySelector(`[data-mine-tab="${mineTab}"]`).focus();}));
    host.querySelector('#mine-upgrade-filter')?.addEventListener('change',event=>{filter=event.currentTarget.value;paint();host.querySelector('#mine-upgrade-filter').focus();});
    if(mineTab==='doublers' && mine) root.StationDoublers.bind(host);
    bindMineheadDetails(host, upgrades, decoded, currency);
  }
  paint();
  if (hasSave) loadMinehead(rawRoot && typeof rawRoot==='object' ? rawRoot : {data}).then(result=>{
    if(host.mineheadRequest!==request || !host.querySelector(`[data-minehead-view="${kind}"]`)) return;
    if(result.error) error=result.error;
    else decoded=result;
    paint();
  });
}
function spelunk(data,c=root.WORLD7_CATALOG){const s=parse(data.Spelunk)||[],tunnelState=s[0]||[],stamina=s[3]||[],misc=s[4]||[],upg=s[5]||[],found=new Set(s[6]||[]),grand=s[44]||[];const tunnels=c.Spelunky[6].map((name,id)=>({id,name:pretty(name),unlocked:num(tunnelState[id])>0,stamina:num(stamina[id]),depthReq:num(c.Spelunky[7][id]),grand:num(grand[id])}));const upgrades=c.SpelunkUpg.map((x,id)=>({id,name:pretty(x[0]),description:pretty(x[12]),level:num(upg[id]),max:num(x[3]),baseCost:num(x[1]),growth:num(x[2])}));const rocks=[];c.SpelunkRocks.forEach((list,tunnel)=>list.forEach((x,index)=>rocks.push({id:`${tunnel}-${index}`,tunnel,index,name:pretty(x[0]),found:found.has(x[0]),power:num(x[1]),tier:num(x[2])})));return{available:Array.isArray(s)&&s.length>0,amber:num(misc[0]),dailyCoral:num(misc[5]),tunnels,upgrades,rocks,found:rocks.filter(x=>x.found).length,chapters:c.SpelunkChapters};}
function research(data,c=root.WORLD7_CATALOG){const r=parse(data.Research)||[],grid=r[0]||[],assigned=r[1]||[],obs=r[4]||[],lenses=r[5]||[],shapeSave=r[6]||[],misc=r[7]||[],squares=c.ResGridSquares||[];const bonuses=squares.map((row,id)=>({id,name:pretty(row?.[0]),description:pretty(row?.[5]),base:num(row?.[2]),type:num(row?.[1]),level:num(grid[id]),highlighted:num(assigned[id])>=0,real:row?.[0]&&row[0]!=='Name'}));const observations=obs.map((level,id)=>({id,level:num(level),unlocked:num(level)>0}));const shapes=(c.Research[3]||[]).map((name,id)=>({id,name:pretty(name),effect:pretty(c.Research[4]?.[id]),value:num(c.Research[5]?.[id]),x:num(shapeSave[id*4]),y:num(shapeSave[id*4+1]),rotation:num(shapeSave[id*4+2]),placed:num(shapeSave[id*4+3])>0}));return{available:Array.isArray(r)&&r.length>0,points:num(misc[4]),exp:num(misc[3]),rolls:num(misc[2]),grid,assigned,bonuses,observations,lenses:lenses.length/4,shapes,spent:grid.reduce((a,b)=>a+Math.max(0,num(b)),0)};}
function researchGame(m){const cells=m.bonuses.filter(x=>x.real||x.level>0),glyph=['','★','⬢','●','◆'];return`<div class="research-game"><section class="research-sheet"><div class="research-board">${cells.map(x=>{const col=x.id%20,row=Math.floor(x.id/20),type=x.type||1;return`<button class="research-node rt${type} ${x.level?'leveled':'available'}" style="--gx:${col};--gy:${row}" data-w7-item="${x.id}" data-w7-type="research"><i>${glyph[type]||'■'}</i><b>${x.level||''}</b></button>`;}).join('')}${m.shapes.filter(x=>x.placed).map(x=>`<div class="research-shape shape-${x.id%5}" style="left:${Math.max(2,Math.min(90,x.x/8))}%;top:${Math.max(2,Math.min(86,x.y/4))}%;transform:rotate(${x.rotation}deg)" title="${esc(x.name)}"></div>`).join('')}</div><div class="research-footer"><div><span>🗒️ POSTY NOTES</span><span>📐 ADJUST SHAPES</span></div><h3>RESEARCH GRID</h3><p>Available Points: <strong>${fmt(m.points)}</strong> · ${fmt(m.spent)} grid levels</p></div></section><aside class="observation-sheet"><div class="observation-icons">${m.observations.slice(0,48).map((x,i)=>`<div class="ob-icon oi${i%6} ${x.unlocked?'found':''}" title="Observation ${i+1}, Lv ${fmt(x.level)}">${['♜','◉','⚗','♨','♞','✥'][i%6]}</div>`).join('')}</div><div class="shape-tray">${m.shapes.map((x,i)=>`<button class="shape-token st${i%5}" data-shape="${i}" title="${esc(x.name)}"><i></i><span>${esc(x.name)}</span></button>`).join('')}</div><footer><h3>OBSERVATIONS</h3><strong>${m.observations.filter(x=>x.unlocked).length} found</strong><span>${fmt(m.exp)} Research EXP · ${fmt(m.rolls)} rolls</span></footer></aside></div>`;}
function coral(data,c=root.WORLD7_CATALOG){const s=parse(data.Spelunk)||[],owned=s[12]||[],levels=s[13]||[],currency=num(s[4]?.[5]);return{available:Array.isArray(s)&&s.length>13,currency,reefs:c.CoralReef.map((x,id)=>({id,description:pretty(String(x[0]).replace("{",id===0?10*num(levels[id]):id===1?num(levels[id]):id===4?3*num(levels[id]):"{").replace("}",id===4?Math.ceil(num(levels[id])/4):"}")),max:num(x[1]),baseCost:num(x[2]),growth:num(x[3]),unlocked:num(owned[id])>0,level:num(levels[id])}))};}
const active={spelunking:'tunnels',research:'grid',coral:'reefs'};let gridPage=0,rockPage=0,upgradePage=0;
function render(host,kind,data,rawRoot){if(kind==='minehead'||kind==='glimbo'){renderMinehead(host,kind,data,rawRoot);return;}const m=kind==='spelunking'?spelunk(data):kind==='research'?research(data):coral(data);function pager(type,page,pages){return`<div class="collection-pager"><button class="secondary" data-w7-page="${type}" data-dir="prev" ${page===0?'disabled':''}>Previous</button><span>${page+1} / ${pages}</span><button class="secondary" data-w7-page="${type}" data-dir="next" ${page>=pages-1?'disabled':''}>Next</button></div>`;}function cards(items,type){return`<div class="w7-card-grid">${items.map((x,i)=>`<button class="w7-card ${x.unlocked===false||x.found===false?'locked':''}" data-w7-item="${i}" data-w7-type="${type}">${x.icon?`<img src="${x.icon}" alt="">`:''}<span>${x.level!==undefined?'Lv '+fmt(x.level):x.found?'Discovered':x.unlocked?'Unlocked':'Locked'}</span><strong>${esc(x.name||x.description)}</strong>${x.description&&x.name?`<small>${esc(x.description)}</small>`:''}${x.max?`<em>Max ${fmt(x.max)}</em>`:''}</button>`).join('')}</div>`;}function paint(){
let nav=[],body='',summary='',icon='';if(kind==='spelunking'){nav=[['tunnels','Tunnels'],['upgrades','Upgrades'],['discoveries','Discoveries']];summary=`${fmt(m.amber)} Amber · ${m.found} discoveries`;icon='Spelunking0';if(active[kind]==='tunnels')body=`<div class="tunnel-grid">${m.tunnels.map(x=>`<button class="tunnel-card ${x.unlocked?'':'locked'}" data-w7-tunnel="${x.id}"><img src="assets/Spelunking${x.id%7}.png" alt=""><strong>${esc(x.name)}</strong><span>${x.unlocked?'Unlocked':'Locked'} · Stamina ${fmt(x.stamina)}</span><small>Depth milestone ${fmt(x.depthReq)} · Grand discoveries ${fmt(x.grand)}</small></button>`).join('')}</div>`;else if(active[kind]==='upgrades'){const size=24,pages=Math.ceil(m.upgrades.length/size),shown=m.upgrades.slice(upgradePage*size,upgradePage*size+size);body=cards(shown,'spelunk')+pager('upgrades',upgradePage,pages);}else{const size=45,pages=Math.ceil(m.rocks.length/size),shown=m.rocks.slice(rockPage*size,rockPage*size+size);body=`<div class="rock-grid">${shown.map(x=>`<button class="rock-card ${x.found?'found':''}" data-w7-rock="${x.tunnel}-${x.index}"><img src="assets/Spelunking${x.tunnel%7}.png" alt=""><strong>${esc(x.name)}</strong><span>${x.found?'Discovered':'Missing'}</span></button>`).join('')}</div>${pager('rocks',rockPage,pages)}`;}}
else if(kind==='research'){nav=[['grid','Research Grid'],['observations','Observation List'],['summary','Summary']];summary=`${fmt(m.points)} points · ${fmt(m.spent)} levels`;icon='ResearchQuick0';if(active[kind]==='grid')body=researchGame(m);else if(active[kind]==='observations')body=`<div class="observation-grid">${m.observations.length?m.observations.map(x=>`<article class="observation ${x.unlocked?'unlocked':''}"><b>Observation ${x.id+1}</b><strong>Lv ${fmt(x.level)}</strong></article>`).join(''):'<p>No observation levels are present in this export.</p>'}</div>`;else body=`<div class="w7-stats"><article><span>Research EXP</span><strong>${fmt(m.exp)}</strong></article><article><span>Research Points</span><strong>${fmt(m.points)}</strong></article><article><span>Daily rolls</span><strong>${fmt(m.rolls)}</strong></article><article><span>Placed lenses</span><strong>${fmt(m.lenses)}</strong></article></div><section class="w7-info"><h3>Grid progress</h3><p>${fmt(m.spent)} total saved grid levels across ${m.grid.filter(x=>num(x)>0).length} leveled squares.</p></section>`;}
else{nav=[['reefs','Coral Reefs'],['overview','Overview']];summary=`${fmt(m.currency)} Daily Coral`;icon='Coral0';body=active[kind]==='reefs'?`<div class="reef-grid">${m.reefs.map(x=>`<button class="reef-card ${x.unlocked?'':'locked'}" data-w7-reef="${x.id}"><img src="assets/Coral${x.id}.png" alt=""><span>${x.unlocked?'Unlocked':'Locked'}</span><strong>Reef ${x.id+1}</strong><small>${esc(x.description)}</small><em>Lv ${fmt(x.level)} / ${fmt(x.max)}</em></button>`).join('')}</div>`:`<div class="w7-stats"><article><span>Daily Coral</span><strong>${fmt(m.currency)}</strong></article><article><span>Reefs unlocked</span><strong>${m.reefs.filter(x=>x.unlocked).length} / ${m.reefs.length}</strong></article><article><span>Total reef levels</span><strong>${fmt(m.reefs.reduce((a,b)=>a+b.level,0))}</strong></article><article><span>Maxed reefs</span><strong>${m.reefs.filter(x=>x.level>=x.max).length}</strong></article></div>`;}
host.innerHTML=`<div class="w7-hero ${kind}"><img src="assets/${icon}.png" alt=""><div><p class="eyebrow">World 7 · ${esc(kind)}</p><h2>${esc(kind==='minehead'?'Minehead':kind[0].toUpperCase()+kind.slice(1))}</h2><p>${kind==='minehead'?'Depth Charge currency and every permanent upgrade.':kind==='spelunking'?'Tunnels, discoveries, Amber, stamina, and shop upgrades.':kind==='research'?'Research Grid bonuses, observations, lenses, EXP, and points.':'Daily Coral and every permanent reef upgrade.'}</p></div><strong>${esc(summary)}</strong></div>${!m.available?'<p class="collection-note">This save field was not found. The complete in-game catalog is still shown.</p>':''}<nav class="skill-tabs">${nav.map(([id,label])=>`<button class="skill-tab${active[kind]===id?' active':''}" data-w7-tab="${id}">${label}</button>`).join('')}</nav>${body}<section id="w7Detail" class="exp-card w5-detail detail-dismissed"></section>`;
root.StationDoublers.bind(host);
host.querySelectorAll('[data-w7-tab]').forEach(b=>b.onclick=()=>{active[kind]=b.dataset.w7Tab;paint();});host.querySelectorAll('[data-w7-page]').forEach(b=>b.onclick=()=>{const d=b.dataset.dir==='next'?1:-1;if(b.dataset.w7Page==='grid')gridPage+=d;else if(b.dataset.w7Page==='rocks')rockPage+=d;else upgradePage+=d;paint();});host.querySelectorAll('[data-w7-item]').forEach(b=>b.onclick=()=>{let list;if(b.dataset.w7Type==='research')list=m.bonuses;else list=m.upgrades.slice(upgradePage*24,upgradePage*24+24);detail(list[num(b.dataset.w7Item)]);});host.querySelectorAll('[data-w7-reef]').forEach(b=>b.onclick=()=>detail(m.reefs[num(b.dataset.w7Reef)]));host.querySelectorAll('[data-w7-rock]').forEach(b=>b.onclick=()=>{const [t,i]=b.dataset.w7Rock.split('-').map(Number);detail(m.rocks.find(x=>x.tunnel===t&&x.index===i));});host.querySelectorAll('[data-w7-tunnel]').forEach(b=>b.onclick=()=>detail(m.tunnels[num(b.dataset.w7Tunnel)]));function detail(x){if(!x)return;const p=host.querySelector('#w7Detail');p.innerHTML=`<button class="secondary w7-close">Close</button><h3>${esc(x.name||x.description||'Details')}</h3>${x.name&&x.description?`<p>${esc(x.description)}</p>`:''}${x.level!==undefined?`<p><strong>Saved level:</strong> ${fmt(x.level)}${x.max?` / ${fmt(x.max)}`:''}</p>`:''}${x.baseCost?`<p><strong>Base cost:</strong> ${fmt(x.baseCost)} · Growth ${fmt(x.growth)}×</p>`:''}${x.stamina!==undefined?`<p>Stamina ${fmt(x.stamina)} · Depth milestone ${fmt(x.depthReq)}</p>`:''}`;p.classList.remove('detail-dismissed');p.querySelector('.w7-close').onclick=()=>p.classList.add('detail-dismissed');}}
paint();}
const api={mineheadBosses,minehead,spelunk,research,coral,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.World7=api;})(typeof window!=='undefined'?window:globalThis);
