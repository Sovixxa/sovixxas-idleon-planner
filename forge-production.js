(function (root) {
  'use strict';

  const upgrades = [
    ['Forge slots', 16], ['Ore capacity', 50, 1.41], ['Forge speed', 90, 1.2],
    ['Forge EXP', 85, 1.21], ['Bar Bonanza', 75, 1.25], ['Puff Puff Go', 60, 1.33]
  ];
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const fmt = value => value === null ? '—' : number.format(value);
  const esc = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function quantity(value) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }

  function duration(seconds) {
    if (!Number.isFinite(seconds)) return '—';
    if (seconds < 60) return `${Math.ceil(seconds)}s`;
    const mins = Math.ceil(seconds / 60);
    return mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${fmt(seconds / 86400)}d`;
  }

  const forecastCache = new WeakMap();
  function load(kind, raw) {
    let jobs = forecastCache.get(raw);
    if (!jobs) forecastCache.set(raw, jobs = new Map());
    if (jobs.has(kind)) return jobs.get(kind);
    const task = new Promise((resolve,reject) => {
      const worker = new root.Worker('world-production-worker.js');
      const finish = (error,rows) => {
        root.clearTimeout(timer);
        worker.terminate();
        error ? reject(new Error(error)) : resolve(rows);
      };
      const timer = root.setTimeout(() => finish('Production calculation timed out.'),30000);
      worker.onmessage = ({data}) => finish(data.error,data.rows);
      worker.onerror = () => finish('Could not calculate production.');
      try { worker.postMessage({kind,raw}); }
      catch (error) { finish(error.message); }
    });
    jobs.set(kind,task);
    task.catch(() => jobs.delete(kind));
    return task;
  }

  function costOf(id, level) {
    if (level === null || level >= upgrades[id][1]) return null;
    if (id === 0) return Math.round(200 * 5.4 ** (level ** .83));
    if (level < 5) return Math.round(50 * 2.5 ** (level ** .51));
    return Math.round(400 * upgrades[id][2] ** (level - 5));
  }

  function model(raw = {}) {
    const data = read(raw?.data) || raw || {};
    const order = read(data.ForgeItemOrder);
    const counts = read(data.ForgeItemQuantity ?? data.ForgeItemQty);
    const levels = read(data.FurnaceLevels ?? data.ForgeLV);
    const brimstone = quantity(read(data.GemItemsPurchased)?.[104]);
    const unlocked = quantity(levels?.[0]);
    const slots = Array.from({ length: upgrades[0][1] }, (_, id) => {
      const items = [0, 1, 2].map(offset => {
        const index = id * 3 + offset;
        const item = typeof order?.[index] === 'string' ? order[index] : null;
        return { item, quantity: quantity(counts?.[index]) };
      });
      return { id, brimstone: brimstone === null ? null : id < brimstone, items };
    }).filter(({ id, items }) => unlocked === null
      ? items.some(({ item, quantity }) => (item && item !== 'Blank') || quantity > 0)
      : id < unlocked);
    return {
      hasQueue: order != null || counts != null, unlocked, slots,
      upgrades: upgrades.map(([name, max], id) => {
        const level = quantity(levels?.[id]);
        return { name, max, level, cost: costOf(id, level) };
      })
    };
  }

  function itemRow({ item, quantity: count }, label) {
    const name = item && item !== 'Blank' ? root.ITEM_NAMES?.[item] || item : item === 'Blank' ? 'Empty' : '—';
    const icon = item && item !== 'Blank' && /^[a-z\d_]+$/i.test(item)
      ? `<img src="assets/${esc(item)}.png" width="24" height="24" alt="" loading="lazy" data-image-fallback-src="assets/${esc(item)}_x1.png" data-image-fallback="hide">` : '';
    return `<div><dt>${esc(label)}</dt><dd>${icon}<span>${esc(name)}</span><strong>${fmt(count)}</strong></dd></div>`;
  }

  function slotCard({ id, brimstone, items },forecast = null) {
    const ready=items[2].quantity>0;
    const autoRefill=forecast?.autoRefill&&forecast.storage>0;
    const refill=forecast?.batches===0?'Add ore to resume':duration(forecast?.refill);
    const details=forecast?`<div class="forge-slot-timing"><span>Next bar <strong>${duration(forecast.nextBar)}</strong></span><span>${autoRefill?'Next auto-refill':'Ore refill'} <strong>${refill}</strong></span>${forecast.storage!==null?`<span>Ore in storage <strong>${fmt(forecast.storage)}</strong></span>`:''}</div>`:items[0].item==='Blank'&&items[0].quantity===0?'<div class="forge-slot-timing"><span>Ore refill <strong>Queue empty</strong></span></div>':'';
    return `<article class="forge-slot"><h3>Slot ${id + 1}${brimstone ? '<small>Brimstone</small>' : ''}</h3>
      <dl>${items.map((item, index) => itemRow(item, ['Ore queued', 'Oil equipped', ready?'Bars ready to collect':'Bars ready'][index])).join('')}</dl>${details}</article>`;
  }

  function render(host, raw, addSubtabs = () => {}) {
    const { hasQueue, unlocked, slots, upgrades } = model(raw);
    let queueStatus = '';
    if (!hasQueue) queueStatus = unlocked === null ? 'Import a save to see your Forge slots.' : 'Forge slot contents are unavailable.';
    else if (slots.length === 0) queueStatus = unlocked === 0 ? 'No Forge slots unlocked.' : 'No slot contents available.';
    else if (unlocked !== null) queueStatus = `${fmt(unlocked)} / 16 slots unlocked`;
    const upgradeRows = upgrades.map(({ name, max, level, cost }) => {
      const price = cost !== null ? root.GameCurrency?.html(cost) || `${fmt(cost)} coins` : level >= max ? 'Maxed' : '—';
      return `<div><dt>${esc(name)}<small>${level === null ? 'Level unavailable' : `Lv ${fmt(level)} / ${max}`}</small></dt><dd>${price}</dd></div>`;
    });
    const renderSlots=forecasts=>slots.map(slot=>slotCard(slot,forecasts?.[slot.id])).join('');
    host.innerHTML = `<header class="section-head compact"><div><h2>Forge</h2><p>Ore queues, ready bars, and next upgrade costs.</p></div></header>
      ${queueStatus ? `<p class="forge-status" role="status">${esc(queueStatus)}</p>` : ''}
      ${hasQueue ? `<p class="forge-status" data-forge-timing hidden></p><div class="forge-grid">${renderSlots()}</div>` : ''}
      <section class="forge-upgrades"><h3>Forge upgrades</h3><dl>${upgradeRows.join('')}</dl></section>`;
    addSubtabs();
    if (typeof root.Worker!=='function'||!slots.some(slot=>slot.items[0].item&&slot.items[0].item!=='Blank'))return;
    const grid=host.querySelector('.forge-grid'),status=host.querySelector('[data-forge-timing]');
    load('forge',raw).then(rows=>{
      if(!grid.isConnected)return;
      grid.innerHTML=renderSlots(rows);
      status.hidden=false;
      status.textContent=rows.some(row=>Number.isFinite(row?.nextBar))?'Timing estimates start at the saved queue.':'Import a complete save for Forge timing.';
    }).catch(()=>{
      if(!grid.isConnected)return;
      status.hidden=false;
      status.textContent='Forge timing unavailable.';
    });
  }

  function renderAnvil(host,raw,addSubtabs=()=>{}) {
    const data=read(raw?.data)||raw||{};
    host.innerHTML='<header class="section-head compact"><div><h2>Anvil Upgrades</h2><p>Character production, hammer assignments, and stored materials.</p></div></header><div class="anvil-workspace"></div>';
    addSubtabs();
    const panel=host.querySelector('.anvil-workspace');
    if(!Object.keys(data).some(key=>/^AnvilPA_\d+$/.test(key))){panel.innerHTML='<p role="status">Import a save with Anvil production data.</p>';return;}
    panel.innerHTML='<p role="status">Reading Anvil production…</p>';
    load('anvil',raw).then(rows=>{
      if(!panel.isConnected)return;
      const byId=new Map(rows.map(row=>[row.id,row]));
      const detail=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
      const amount=value=>value==null?'—':fmt(value);
      const name=value=>esc(String(value||'').replaceAll('_',' '));
      const picker=`<label class="production-character">Character<select data-anvil-character>${rows.map(row=>`<option value="${row.id}">${name(row.name)}</option>`).join('')}</select></label>`;
      panel.innerHTML=picker+'<div data-anvil-products></div>';
      const select=panel.querySelector('[data-anvil-character]'),products=panel.querySelector('[data-anvil-products]');
      const paint=()=>{
        const row=byId.get(Number(select.value));
        if(!row)return;
        const ready=product=>Number(product.amount>0||product.hammers>0);
        const visible=row.products.filter(product=>product.name!=='Filler').sort((a,b)=>ready(b)-ready(a));
        products.innerHTML=`<dl class="production-overview">${detail('Smithing level',amount(row.level))}${detail('Capacity per product',amount(row.capacity))}${detail('Unspent points',amount(row.available))}${detail('Speed points',amount(row.speed))}${detail('Capacity points',amount(row.capacityPoints))}${detail('EXP points',amount(row.xp))}${detail('Production EXP',row.exp==null?'—':`${amount(row.exp)}×`)}</dl><div class="forge-grid anvil-grid">${visible.map(product=>`<article class="forge-slot"><h3>${name(product.name||product.item)}${product.unlocked===false?`<small>Unlocks at Lv ${product.level}</small>`:''}</h3><dl>${detail('Ready to collect',amount(product.amount))}${detail('Hammers',amount(product.hammers))}${detail('Items per hour',amount(product.rate))}${detail('Full from save',product.fullIn===0?'Full':duration(product.fullIn))}</dl></article>`).join('')}</div>`;
      };
      select.addEventListener('change',paint);
      paint();
    }).catch(()=>{if(panel.isConnected)panel.innerHTML='<p role="status">Anvil production unavailable.</p>';});
  }

  const api = { model, render, renderAnvil, load, duration };
  if (typeof module === 'object') module.exports = api;
  else root.ForgeProduction = api;
})(globalThis);
