(function (root) {
  'use strict';

  const requests = new WeakMap();
  const jobs = new WeakMap();
  const weekMilliseconds = 604800000;
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const fmt = value => Number.isFinite(value) ? format.format(value) : 'Unknown';
  const pretty = value => String(value ?? '').replaceAll('_', ' ').replaceAll('@', ' ');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function load(raw) {
    const now = Date.now();
    const week = Math.floor(now / weekMilliseconds);
    const cached = jobs.get(raw);
    if (cached?.week === week) return cached.promise;
    const job = new Promise((resolve, reject) => {
      const worker = new Worker('weekly-bosses-worker.js');
      const timer = setTimeout(() => finish({ error: 'Weekly Bosses took too long to load.' }), 30000);
      function finish(result) {
        clearTimeout(timer);
        worker.terminate();
        if (result.error) reject(new Error(result.error));
        else resolve(result.model);
      }
      worker.onmessage = ({ data }) => finish(data);
      worker.onerror = () => finish({ error: 'Could not load Weekly Bosses.' });
      try { worker.postMessage({ raw, now }); } catch { finish({ error: 'Could not read this save.' }); }
    });
    const entry = { week, promise: job };
    jobs.set(raw, entry);
    job.catch(() => { if (jobs.get(raw) === entry) jobs.delete(raw); });
    return job;
  }

  const metric = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  const actionKind = ['Attack', 'Buff', 'Misc'];

  function turnCard(row, active) {
    const stat = pretty(row.statText).replace(/\s+of \{$|^\{\s+/i, '').replace(/\bLV\b/g, 'level').replace('Choppin level', 'Chopping level');
    const id = `wb-turn-${row.index}`;
    return `<article class="wb-turn"><button type="button" class="wb-tile${active ? ' wb-active' : ''}" popovertarget="${id}">
      <small>Turn ${row.index + 1}${active ? ' · Active' : ''}</small><strong>${esc(row.name || stat)}</strong>${row.name ? `<span>${esc(stat)}</span>` : ''}
    </button><section id="${id}" class="wb-popup" popover="auto" aria-labelledby="${id}-title">
      <header><h3 id="${id}-title">${esc(row.name || `Turn ${row.index + 1}`)}</h3><button type="button" class="wb-close" popovertarget="${id}" popovertargetaction="hide" aria-label="Close turn details">×</button></header>
      <dl class="wb-facts">${metric(stat, fmt(row.amount))}${metric('Power', row.power === null ? 'Unknown' : `${fmt(row.power * 100)}%`)}</dl>
      <h4>Action choices</h4><ul>${row.actions.map(action => `<li><strong>${esc(actionKind[action.x4] || 'Action')}</strong><span>${esc(pretty(action.description).replace(/^\([^)]+\)\s*/, '').replace('{', action.base === null ? '?' : fmt(action.base)))}</span></li>`).join('')}</ul>
      <p>Amounts shown before battle buffs and special effects.</p>
    </section></article>`;
  }

  function offerCard(offer, index) {
    const id = `wb-offer-${index}`;
    const status = offer.owned ? 'Owned' : offer.short === null ? 'Balance unknown' : offer.short > 0 ? `Need ${fmt(offer.short)} more` : 'Affordable';
    const name = pretty(offer.name);
    return `<article class="wb-turn"><button type="button" class="wb-tile" popovertarget="${id}">
      <small>${offer.type}</small><strong>${esc(name)}</strong><span>${fmt(offer.x1)} trophies · ${esc(status)}</span></button>
      <section id="${id}" class="wb-popup" popover="auto" aria-labelledby="${id}-title">
        <header><h3 id="${id}-title">${esc(name)}</h3><button type="button" class="wb-close" popovertarget="${id}" popovertargetaction="hide" aria-label="Close reward details">×</button></header>
        <dl class="wb-facts">${metric('Cost', `${fmt(offer.x1)} trophies`)}${metric('With saved balance', status)}</dl>
        <p>${offer.type === 'Theme' ? 'Unlocks this interface theme for your characters.' : esc(pretty(offer.description))}</p>
      </section></article>`;
  }

  function content(model, offset) {
    const rotation = model.rotations[offset];
    const savedFight = !offset && model.sameWeek;
    const dateLabel = date.format(new Date(rotation.date));
    return `<section class="weekly-bosses">
      <header class="section-head compact"><div><h2>Weekly Bosses</h2><p>Boss rotations, turns, and trophy rewards.</p></div></header>
      ${model.unlocked === false ? '<p>Weekly bosses unlock at class level 60.</p>' : ''}
      ${!model.snapshot ? '<p>Import a save for fight progress, trophy balance, and theme ownership.</p>' : !model.sameWeek ? '<p>Fight progress is unavailable for the rotation shown.</p>' : ''}
      <div class="wb-heading"><div><h3>${esc(pretty(rotation.bossName))}</h3><p>Week starting ${esc(dateLabel)}</p></div>
        <label>Rotation<select id="wbRotation">${model.rotations.map((week, i) => `<option value="${i}" ${i === offset ? 'selected' : ''}>${i === 0 && model.snapshot ? 'Save week' : week.current ? 'Current week' : date.format(new Date(week.date))}</option>`).join('')}</select></label></div>
      <dl class="wb-facts wb-summary">
        ${metric('Trophy balance', fmt(model.trophyBalance))}${metric(savedFight ? 'Boss HP' : 'Starting boss HP', fmt(rotation.hp))}
        ${savedFight ? `${metric('Current damage', fmt(model.damage))}${metric('Skulls this run', fmt(model.skulls))}${metric('Best skulls', model.best === null ? 'Unknown' : `${fmt(model.best)} / 5`)}${metric('Daily attempt', model.attempt === null ? 'Unknown' : model.attempt > 0 ? 'Used' : 'Available')}${metric('Run progress', model.turn === null ? 'Unknown' : model.turn < 0 ? 'Run ended' : `Turn ${model.turn + 1}`)}` : ''}
      </dl>
      <section><h3>Fight turns</h3><div class="wb-grid">${rotation.tacticRows.map(row => turnCard(row, savedFight && model.turn === row.index)).join('')}</div></section>
      <section><h3>Rotating trophy shop</h3><div class="wb-grid">${rotation.offers.map(offerCard).join('')}</div></section>
    </section>`;
  }

  async function render(host, raw = {}) {
    const token = {};
    requests.set(host, token);
    const active = () => requests.get(host) === token && host.dataset.page === 'weeklyBosses';
    host.innerHTML = '<p role="status">Loading Weekly Bosses…</p>';
    try {
      const model = await load(raw);
      if (!active()) return;
      function paint(offset) {
        host.innerHTML = content(model, offset);
        host.querySelector('#wbRotation').onchange = event => {
          paint(Number(event.target.value));
          host.querySelector('#wbRotation').focus();
        };
      }
      paint(0);
    } catch (error) {
      if (!active()) return;
      host.innerHTML = `<p role="alert">${esc(error.message)}</p><button type="button" class="secondary" data-wb-retry>Retry</button>`;
      host.querySelector('[data-wb-retry]').onclick = () => render(host, raw);
    }
  }

  root.WeeklyBosses = { render };
})(window);
