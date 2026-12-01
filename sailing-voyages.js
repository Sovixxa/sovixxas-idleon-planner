(function (root) {
  'use strict';

  const jobs = new WeakMap();
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, notation: 'compact' });
  const fmt = value => Number.isFinite(value) ? format.format(value) : '—';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const item = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  function duration(value) {
    if (!Number.isFinite(value)) return '—';
    const minutes = Math.ceil(Math.max(0, value) / 60000);
    if (minutes === 0) return 'Ready';
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    return [days && `${days}d`, hours % 24 && `${hours % 24}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(' ');
  }

  function load(raw) {
    if (jobs.has(raw)) return jobs.get(raw);
    const job = new Promise((resolve, reject) => {
      const worker = new Worker('sailing-voyages-worker.js');
      const timer = setTimeout(() => finish({ error: 'Voyage calculation timed out.' }), 30000);
      function finish(message) {
        clearTimeout(timer);
        worker.terminate();
        if (message.error) reject(new Error(message.error));
        else resolve(message.result);
      }
      worker.onmessage = event => finish(event.data);
      worker.onerror = () => finish({ error: 'Could not calculate voyages.' });
      try { worker.postMessage(raw); } catch { finish({ error: 'Could not read this save.' }); }
    });
    jobs.set(raw, job);
    job.catch(() => jobs.delete(raw));
    return job;
  }

  function draw(boats, context = null) {
    const byId = new Map((context?.boats || []).map(boat => [boat.id, boat]));
    return `<div class="sailing-voyage-grid">${boats.map(boat => {
      const values = byId.get(boat.id);
      const name = `Boat ${boat.id + 1}`;
      const island = (values?.island || boat.islandName || 'Harbor').replaceAll('_', ' ');
      const id = `sailing-boat-${boat.id}`;
      const progress = Number.isFinite(values?.traveled) && values?.distance > 0 ? `${fmt(Math.max(0, Math.min(100, 100 * values.traveled / values.distance)))}%` : '—';
      const speed = Number.isFinite(values?.speed) ? `${fmt(values.speed)} / hr` : '—';
      return `<article><button type="button" class="sailing-voyage-card" popovertarget="${id}"><img src="assets/Boat_Frame_${boat.frame}.png" width="38" height="34" alt=""><strong>${name}</strong><span>${esc(island)}</span><small>${speed} · ${duration(values?.timeLeft)}</small></button>
        <section id="${id}" class="sailing-voyage-popover" popover="auto" aria-labelledby="${id}-title"><header><h3 id="${id}-title">${name}</h3><button type="button" popovertarget="${id}" popovertargetaction="hide" aria-label="Close voyage details">×</button></header>
          <p>${esc(island)} · ${boat.island < 0 ? 'Docked' : boat.exploring ? 'Exploring' : 'Collecting loot'}</p><dl>
            ${item('Effective speed', speed)}${item('Uncapped speed', fmt(values?.rawSpeed))}${item('Loot value', fmt(values?.loot))}${item('Time remaining in save', duration(values?.timeLeft))}${item('Full trip', duration(values?.maxTime))}${item('Travel progress', progress)}${item('Loot / speed levels', `${fmt(boat.lootLevel)} / ${fmt(boat.speedLevel)}`)}${item('Captain', boat.captainId >= 0 ? `Captain ${boat.captainId + 1}` : '—')}
          </dl></section></article>`;
    }).join('')}</div>`;
  }

  function content(boats) {
    return `<section class="sailing-voyages"><p role="status">Calculating saved voyages…</p><div data-voyages>${boats.length ? draw(boats) : '<p>No unlocked boats found.</p>'}</div></section>`;
  }

  async function mount(host, raw, boats) {
    const section = host.querySelector('.sailing-voyages');
    if (!section) return;
    const status = section.querySelector('[role=status]');
    try {
      const result = await load(raw);
      if (!section.isConnected) return;
      status.textContent = result ? `Voyage times at export · minimum loot trip ${duration(result.minimumTravelTime * 60000)}` : 'Import a complete save for voyage rates and travel times.';
      if (result && boats.length) section.querySelector('[data-voyages]').innerHTML = draw(boats, result);
    } catch (error) {
      if (!section.isConnected) return;
      status.textContent = error.message;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'secondary';
      retry.textContent = 'Retry';
      retry.onclick = () => { status.textContent = 'Calculating saved voyages…'; mount(host, raw, boats); };
      status.append(' ', retry);
    }
  }

  root.SailingVoyages = { content, mount };
})(window);
