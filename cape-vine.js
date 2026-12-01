(function (root) {
  'use strict';

  const escape = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const formatFactor = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
  const baseStats = ['Weapon_Power', 'STR', 'AGI', 'WIS', 'LUK', 'Defence'];
  const requests = new WeakMap();
  const cache = new WeakMap();

  function parse(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function load(raw) {
    if (cache.has(raw)) return cache.get(raw);
    const promise = new Promise((resolve, reject) => {
      const worker = new Worker('cape-vine-worker.js');
      const timeout = setTimeout(() => finish(new Error('Cape Vine calculation timed out.')), 30000);
      function finish(error, vine) {
        clearTimeout(timeout);
        worker.terminate();
        if (error) reject(error);
        else resolve(vine);
      }
      worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data.vine);
      worker.onerror = () => finish(new Error('Could not load Cape Vine bonuses.'));
      try { worker.postMessage(raw); } catch (error) { finish(error); }
    });
    cache.set(raw, promise);
    promise.catch(() => cache.delete(raw));
    return promise;
  }

  function label(name) {
    return name.replace(/^%_?/, '').replaceAll('_', ' ').replaceAll('|', ' ')
      .replace(/\b[A-Z]{4,}\b/g, word => word.toLowerCase())
      .replace(/^\w/, letter => letter.toUpperCase()).replace(/\bmulti\b/gi, 'multiplier');
  }

  function bonusList(rows) {
    const entries = rows.filter(([, value]) => Number.isFinite(value) && value !== 0);
    if (!entries.length) return '<p>No bonuses.</p>';
    return `<dl class="cape-vine-bonuses">${entries.map(([name, value]) => `<div>
      <dt>${escape(label(name))}</dt>
      <dd>${value > 0 ? '+' : ''}${format.format(value)}${name.startsWith('%') ? '%' : ''}</dd>
    </div>`).join('')}</dl>`;
  }

  function tile(item, deposit, collectionKnown, slotsKnown, index) {
    const name = label(item.displayName);
    const slot = deposit ? (slotsKnown ? (deposit.golden ? 'Golden Vine' : 'Regular Vine') : 'Deposited')
      : (collectionKnown ? 'Not deposited' : '');
    const factor = slotsKnown && deposit ? deposit.multiplier : 1;
    const effects = [1, 2].filter(key => item[`UQ${key}txt`] && item[`UQ${key}txt`] !== '0')
      .map(key => [item[`UQ${key}txt`], factor * Number(item[`UQ${key}val`])]);
    const stats = baseStats.map(stat => [stat, Number(item[stat])]);
    const popup = `cape-vine-details-${index}`;
    return `<article class="cape-vine-item">
      <button type="button" class="cape-vine-tile${deposit?.golden && slotsKnown ? ' is-golden' : ''}"
        popovertarget="${popup}">
        <img src="assets/${escape(item.id)}_x1.png" alt="" width="36" height="36" loading="lazy">
        <strong>${escape(name)}</strong>${slot ? `<small>${slot}</small>` : ''}
      </button>
      <section class="cape-vine-popup" id="${popup}" popover="auto" aria-labelledby="${popup}-title">
        <header><h3 id="${popup}-title">${escape(name)}</h3>
          <button type="button" class="cape-vine-close" popovertarget="${popup}" popovertargetaction="hide" aria-label="Close details">×</button>
        </header>
        ${slot ? `<p>${slot}${slotsKnown && deposit ? ` · ${formatFactor.format(factor)}× effect` : ''}</p>` : ''}
        ${effects.length ? `<h4>${slotsKnown && deposit ? 'Current cape effects' : 'Base cape effects'}</h4>${bonusList(effects)}` : ''}
        <h4>Base item stats</h4>${bonusList(stats)}
      </section>
    </article>`;
  }

  function content(vine, status) {
    const catalog = root.ExpEquipment.filter(item => item.typeGen === 'aCape' && Number(item.lvReqToCraft) !== 69420);
    const catalogById = new Map(catalog.map(item => [item.id, item]));
    const known = !!vine?.collectionKnown;
    const slotsKnown = known && vine.goldenVineLevel !== null;
    const deposits = vine?.deposits || [];
    const depositedIds = new Set(deposits.map(entry => entry.id));
    const collected = deposits.filter(entry => catalogById.has(entry.id));
    const available = catalog.filter(item => item.id !== 'EquipmentCape1' && !depositedIds.has(item.id));
    const summary = known ? `<dl class="cape-vine-summary" aria-label="Cape Vine progress">
      <div><dt>Deposited capes</dt><dd>${deposits.length}</dd></div>
      <div><dt>Golden Vines</dt><dd>${slotsKnown ? format.format(vine.goldenVines) : 'Unavailable'}</dd></div>
      <div><dt>Vine multiplier</dt><dd>${format.format(vine.multiplier)}×</dd></div>
    </dl>${slotsKnown ? `<p>Reach class Lv. ${format.format(1000 + 500 * vine.goldenVineLevel)} and ask Catherine for the next Golden Vine.</p>` : ''}` : '';
    const totals = slotsKnown && collected.length ? `<section class="panel cape-vine-totals">
      <h3>Saved vine bonuses</h3>${bonusList(Object.entries(vine.bonuses))}
      <p>Base-stat totals include Hat Rack values and the last deposited cape.</p>
    </section>` : '';
    return `<section class="cape-vine">
      <header class="section-head compact"><div><h2>Cape Vine</h2>
        <p>Golden Vines grant full cape effects. Regular Vines grant 25%. Each deposit adds 1% to the Vine multiplier.</p>
      </div></header>
      ${status ? `<p class="cape-vine-status" role="status">${escape(status)}</p>` : ''}
      ${summary}${totals}
      ${known ? `<section><h3>Deposited capes</h3>${deposits.length > collected.length ? '<p>This save contains capes outside the current catalog.</p>' : ''}
        ${collected.length ? `<div class="cape-vine-grid">${collected.map((deposit, index) => tile(catalogById.get(deposit.id), deposit, true, slotsKnown, index)).join('')}</div>`
          : (deposits.length ? '' : '<p>No capes deposited yet.</p>')}</section>` : ''}
      <section><h3>${known ? 'Other capes' : 'Cape catalog'}</h3>
        <div class="cape-vine-grid">${available.map((item, index) => tile(item, null, known, false, index + collected.length)).join('')}</div>
        ${available.length ? '' : '<p>All catalogued capes are deposited.</p>'}
      </section>
    </section>`;
  }

  async function render(host, raw) {
    const request = {};
    requests.set(host, request);
    const data = parse(raw.data) ?? raw;
    if (!Array.isArray(parse(data.Spelunk)?.[54])) {
      host.innerHTML = content(null, 'Import a recent save with Cape Vine data to see your deposits and bonuses.');
      return;
    }
    host.innerHTML = '<p role="status">Loading Cape Vine…</p>';
    const isCurrent = () => requests.get(host) === request && host.dataset.page === 'capeVine';
    try {
      const vine = await load(raw);
      if (isCurrent()) host.innerHTML = content(vine);
    } catch (error) {
      if (!isCurrent()) return;
      host.innerHTML = content(null, error.message);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'secondary';
      retry.textContent = 'Retry';
      retry.onclick = () => render(host, raw);
      host.querySelector('.cape-vine-status').after(retry);
    }
  }

  root.CapeVine = { render };
})(window);
