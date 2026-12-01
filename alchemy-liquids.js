(function (root) {
  'use strict';

  const pending = new WeakMap();
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const esc = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const fmt = value => Number.isFinite(value) ? (Math.abs(value) >= 1e12 ? value.toExponential(2) : number.format(value)) : '—';
  const metric = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;

  function duration(hours) {
    if (hours === null) return '—';
    if (hours === 0) return 'Full';
    if (hours < 1 / 60) return '<1 min';
    if (hours < 1) return `${Math.ceil(hours * 60)} min`;
    return hours < 24 ? `${fmt(hours)} hr` : `${fmt(hours / 24)} days`;
  }

  function breakdown(title, rows, unit = '') {
    return `<details class="liquid-breakdown"><summary>${esc(title)}</summary><dl>
      ${rows.map(([name, value]) => metric(name, `${fmt(value)}${unit}`)).join('')}
    </dl></details>`;
  }

  function coinText(upgrade) {
    if (upgrade.level === null) return '—';
    if (upgrade.cost === null) return `Lv ${upgrade.level} · Maxed`;
    return `Lv ${upgrade.level} · ${fmt(upgrade.cost)} coins`;
  }

  function decantText(upgrade) {
    if (upgrade.level === null) return '—';
    return `Lv ${upgrade.level} · ${fmt(upgrade.progress)} / ${fmt(upgrade.required)} progress`;
  }

  function card(liquid) {
    const title = `liquid-detail-title-${liquid.id}`;
    const target = `liquid-detail-${liquid.id}`;
    const icon = `assets/Liquid${liquid.id + 1}_x1.png`;
    const status = liquid.unlocked === true ? 'Unlocked' : liquid.unlocked === false ? 'Locked' : 'Unlock status unknown';
    const requirements = liquid.id === 0 ? 'First liquid cauldron' : `Alchemy Lv ${liquid.required}`;
    const staff = liquid.workers.map(worker => esc(worker.name)).join(', ');
    return `<article class="liquid-card" data-liquid-index="${liquid.id}">
      <header><img src="${icon}" width="31" height="31" alt=""><div><h3>${liquid.name}</h3><small>${status} · ${requirements}</small></div></header>
      <dl class="liquid-facts">
        ${metric('Saved balance', fmt(liquid.balance))}
        ${metric('Capacity', fmt(liquid.cap?.value))}
        ${metric('Regeneration / hr', fmt(liquid.rate?.value))}
        ${metric('Time to fill from save', duration(liquid.hours))}
      </dl>
      ${liquid.unlocked ? `<p class="liquid-workers">${staff || (liquid.jobsKnown ? 'No characters assigned' : 'Assignments unavailable')}</p>` : ''}
      <button type="button" class="liquid-open" popovertarget="${target}" aria-label="View ${liquid.name} details">Details</button>
      <section class="liquid-popover" id="${target}" popover="auto" role="dialog" aria-labelledby="${title}">
        <header><h3 id="${title}">${liquid.name}</h3><button class="liquid-close" type="button" popovertarget="${target}" popovertargetaction="hide" aria-label="Close liquid details">×</button></header>
        <dl>
          ${metric('Capacity coin upgrade', coinText(liquid.coins.capacity))}
          ${metric('Regeneration coin upgrade', coinText(liquid.coins.regen))}
          ${metric('Decant capacity', decantText(liquid.decant.capacity))}
          ${metric('Decant regeneration', decantText(liquid.decant.regen))}
        </dl>
        ${liquid.rateRequired ? `<p>Decant and coin regeneration apply at Alchemy Lv ${liquid.rateRequired}.</p>` : ''}
        ${liquid.bleach || liquid.dragonic ? `<p>${[liquid.bleach && 'Bleached', liquid.dragonic && 'Dragonic'].filter(Boolean).join(' · ')}</p>` : ''}
        ${liquid.workers.length ? breakdown('Assigned characters', liquid.workers.map(worker => [worker.name, worker.rateBonus]), '%') : ''}
        ${liquid.cap ? breakdown('Capacity · flat bonuses', liquid.cap.additive) +
          breakdown('Capacity · percentage bonuses', liquid.cap.percentages, '%') + breakdown('Capacity · Lab multiplier', [['Viaduct of the Gods', liquid.cap.lab]], '×') : ''}
        ${liquid.rate ? breakdown('Regeneration · upgrade pool', liquid.rate.first, '%') +
          breakdown('Regeneration · assignment and account pool', liquid.rate.second, '%') + breakdown('Regeneration · multipliers', liquid.rate.factors, '×') : ''}
      </section>
    </article>`;
  }

  function calculate(raw) {
    if (pending.has(raw)) return pending.get(raw);
    const promise = new Promise((resolve, reject) => {
      const worker = new Worker('alchemy-liquids-worker.js');
      const timeout = setTimeout(() => finish(new Error('Alchemy calculation timed out.')), 30000);
      function finish(error, liquids) {
        clearTimeout(timeout);
        worker.terminate();
        if (error) reject(error);
        else resolve(liquids);
      }
      worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data.liquids);
      worker.onerror = () => finish(new Error('Could not calculate Alchemy liquids.'));
      try { worker.postMessage(raw); } catch (error) { finish(error); }
    });
    pending.set(raw, promise);
    promise.catch(() => pending.delete(raw));
    return promise;
  }

  function render(host, raw = {}, addSubtabs = () => {}) {
    const request = {};
    host.liquidRequest = request;
    const initial = root.AlchemyLiquidsModel.model(raw);
    const hasSave = root.AlchemyLiquidsModel.rawData(raw).CauldronInfo != null;
    const isCurrent = () => host.liquidRequest === request && host.dataset.page === 'alchemyLiquids';
    function paint(liquids, status, retry = false) {
      const open = host.querySelector('.liquid-popover:popover-open')?.id;
      host.innerHTML = `<header class="section-head compact"><div><h2>Alchemy Liquids</h2><p>Saved balances, refill estimates, and cauldron upgrades.</p></div></header>
        <div class="liquid-status" role="status">${esc(status)}${retry ? ' <button type="button" class="liquid-open" data-liquid-retry>Retry</button>' : ''}</div>
        <div class="liquid-grid">${liquids.map(card).join('')}</div>`;
      addSubtabs();
      if (open) host.querySelector(`#${open}`)?.showPopover();
      host.querySelector('[data-liquid-retry]')?.addEventListener('click', () => render(host, raw, addSubtabs));
    }
    paint(initial, hasSave ? 'Calculating saved cauldron rates…' : 'Import a save to see your liquid cauldrons.');
    if (!hasSave) return;
    calculate(raw).then(liquids => {
      if (!isCurrent()) return;
      const partial = liquids.some(liquid => liquid.unlocked === null || liquid.unlocked && (!liquid.cap || !liquid.rate));
      paint(liquids, partial ? 'Some rates or capacities need a complete save.' : 'Estimates use your saved assignments and bonuses.');
    }).catch(() => {
      if (isCurrent()) paint(initial, 'Could not calculate the saved rates.', true);
    });
  }

  root.AlchemyLiquids = { render };
})(window);
