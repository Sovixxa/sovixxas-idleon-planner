(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : 'Unknown';
  const label = name => String(name || '').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
  const flat = new Set(['Weapon_Power', 'STR', 'AGI', 'WIS', 'LUK', 'Defence']);
  const gradeMultipliers = [1, 1.6, 2, 2.3, 2.5];
  const podiumMultipliers = [1, 1.5, 2, 2.5];

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function model(raw, catalog = root.GALLERY_CATALOG) {
    const data = read(raw?.data) || raw || {};
    const spelunk = read(data.Spelunk);
    const slots = Array.isArray(spelunk?.[16]) ? spelunk[16].map(Number) : [];
    const grades = Array.isArray(spelunk?.[17]) ? spelunk[17] : [];
    const trophies = catalog.trophies.map(item => {
      const stored = slots.slice(0, 48).filter(id => id === item.id).length;
      const displayed = slots.slice(48).filter(id => id === item.id).length;
      return { ...item, count: stored + displayed, stored, displayed, owned: stored + displayed > 0 };
    });
    const nametags = catalog.nametags.map(item => {
      const grade = Number(grades[item.id]) || 0;
      return { ...item, grade, gradeMultiplier: gradeMultipliers[Math.min(4, Math.max(0, grade - 1))], owned: grade > 0 };
    });
    return { available: Array.isArray(spelunk) && spelunk.length > 17, slots, trophies, nametags,
      equipped: slots.slice(48).filter(id => id > 0).length, ownedTrophies: trophies.filter(item => item.owned).length, ownedNametags: nametags.filter(item => item.owned).length };
  }

  function load(raw) {
    return new Promise(resolve => {
      const worker = new Worker('endgame-account-worker.js');
      function finish(result) { clearTimeout(timer); worker.terminate(); resolve(result); }
      const timer = setTimeout(() => finish(null), 30000);
      worker.onmessage = ({ data }) => finish(data.result || null);
      worker.onerror = () => finish(null);
      try { worker.postMessage({ raw, kind: 'gallery' }); } catch { finish(null); }
    });
  }

  const bonusText = (name, amount) => `+${fmt(amount)}${flat.has(name) ? '' : '%'} ${label(name)}`;
  const extra = (item, multiplier = 1) => item.bonuses.length ? item.bonuses.map(bonus => `<span>${esc(bonusText(bonus.name, bonus.value * multiplier))}</span>`).join('') : '<span>Cosmetic reward</span>';
  const art = id => `<div class="nametag-art">${['Left', 'Middle', 'Right'].map(part => `<img src="assets/Nametag${part}_${id}.png" alt="">`).join('')}</div>`;
  const tabs = [['gallery', 'Gallery'], ['trophies', 'Trophies'], ['nametags', 'Nametags'], ['bonuses', 'Bonuses']];
  let active = 'trophies', query = '', ownership = 'all';

  function render(host, raw, catalog = root.GALLERY_CATALOG) {
    const saved = model(raw, catalog);
    const section = document.createElement('section');
    section.className = 'gallery-page';
    host.replaceChildren(section);
    let effective = saved.available ? undefined : null, selected = 'account';
    function paint() {
      const roster = effective?.profiles || [];
      const profile = roster.find(row => row.id === selected);
      const podiums = effective?.podiums;
      const match = item => (!query || item.name.toLowerCase().includes(query)) && (ownership === 'all' || (ownership === 'owned') === item.owned);
      const podiumCount = podiums?.length ?? Math.max(0, saved.slots.length - 48);
      const displayed = saved.slots.slice(48, 48 + podiumCount);
      const tagCard = item => `<button type="button" class="nametag-card ${item.owned ? 'owned' : 'locked'}" data-gallery-kind="nametag" data-id="${item.id}">${art(item.id)}<div><span>${item.owned ? `Grade ${item.grade}` : 'Not owned'}</span><strong>${esc(item.name)}</strong><small>${extra(item)}</small></div></button>`;
      let body;
      if (active === 'gallery') {
        body = `<section class="gallery-room"><header><span>Trophy Gallery</span><strong>${displayed.filter(id => id > 0).length} displayed · ${podiums ? `${podiumCount} podiums unlocked` : 'Podium grades unknown'}</strong></header><div class="pedestal-grid">${displayed.map((id, i) => {
          const item = saved.trophies.find(trophy => trophy.id === id);
          const grade = podiums?.[i];
          return `<article class="pedestal ${item ? 'filled' : ''}">${item ? `<img src="assets/Trophy${id}disp.png" data-image-fallback-src="assets/Trophy${id}.png" alt=""><b>${esc(item.name)}</b>` : `<i>${i + 1}</i><b>Empty display</b>`}<small>${grade ? `Lv ${grade} · ${podiumMultipliers[grade - 1]}× base` : `Gallery slot ${i + 1}`}</small></article>`;
        }).join('') || '<p class="gallery-empty">No trophy slots were found.</p>'}</div></section><h3 class="gallery-heading">Owned nametags</h3><div class="nametag-list">${saved.nametags.filter(item => item.owned).map(tagCard).join('') || '<p class="gallery-empty">No nametag grades were found.</p>'}</div>`;
      } else if (active === 'trophies') {
        body = `<div class="trophy-catalog gallery-card-grid">${saved.trophies.filter(match).map(item => `<button type="button" class="trophy-card arcade-tile ${item.owned ? 'owned' : 'locked'}" data-gallery-kind="trophy" data-id="${item.id}"><img src="assets/Trophy${item.id}.png" alt="" loading="lazy" data-image-fallback="hide"><span>${item.owned ? `${item.stored} stored · ${displayed.filter(id => id === item.id).length} displayed` : 'Not in Gallery'}</span><strong>${esc(item.name)}</strong><div>${extra(item)}</div></button>`).join('')}</div>`;
      } else if (active === 'nametags') {
        body = `<div class="nametag-list">${saved.nametags.filter(match).map(tagCard).join('')}</div>`;
      } else {
        const totals = profile?.locked ? '<p>This character has not unlocked Gallery bonuses.</p>' : profile?.stats
          ? `<p>${fmt(profile.multiplier)}× Gallery multiplier. Includes podium grades and saved bonuses.</p><div>${profile.stats.map(row => `<article><span>${esc(label(row.name))}</span><strong>${esc(`+${fmt(row.total)}${flat.has(row.name) ? '' : '%'}`)}</strong></article>`).join('') || '<p>No active bonuses found.</p>'}</div>`
          : `<p role="status">${effective === undefined ? 'Calculating Gallery bonuses…' : 'Import a complete save to calculate Gallery bonuses.'}</p>`;
        body = `<section class="gallery-totals"><h3>Effective Gallery bonuses</h3>${roster.length > 1 ? `<label>Profile <select aria-label="Gallery profile">${roster.map(row => `<option value="${esc(row.id)}"${row.id === selected ? ' selected' : ''}>${esc(row.name)}</option>`).join('')}</select></label>` : ''}${totals}</section>`;
      }
      section.innerHTML = `<div class="gallery-hero"><img src="assets/Trophy25.png" alt=""><div><h2>Gallery</h2><p>Trophies, nametags, and account bonuses.</p></div><strong>${saved.ownedTrophies}/${saved.trophies.length} trophies · ${saved.ownedNametags}/${saved.nametags.length} nametags</strong></div>${saved.available ? '' : '<p class="collection-note">Import a save to see your Gallery.</p>'}
        <nav class="skill-tabs" aria-label="Gallery sections">${tabs.map(([id, name]) => `<button type="button" class="skill-tab${active === id ? ' active' : ''}" data-gallery-tab="${id}" aria-pressed="${active === id}">${name}</button>`).join('')}</nav>
        ${['trophies', 'nametags'].includes(active) ? `<div class="arcade-page-controls"><input type="search" aria-label="Search Gallery" placeholder="Search collection…" value="${esc(query)}"><select aria-label="Gallery status"><option value="all">All items</option><option value="owned">In Gallery</option><option value="missing">Missing from Gallery</option></select></div>` : ''}${body}
        <section id="galleryDetail" class="gallery-detail-popup" popover="auto" aria-labelledby="galleryDetailTitle"></section>`;
      const search = section.querySelector('input');
      if (search) search.oninput = () => { query = search.value.toLowerCase(); paint(); section.querySelector('input').focus(); };
      const filter = section.querySelector('[aria-label="Gallery status"]');
      if (filter) { filter.value = ownership; filter.onchange = () => { ownership = filter.value; paint(); }; }
      const choice = section.querySelector('[aria-label="Gallery profile"]');
      if (choice) choice.onchange = () => { selected = choice.value; paint(); section.querySelector('[aria-label="Gallery profile"]').focus(); };
      section.querySelectorAll('[data-gallery-tab]').forEach(button => { button.onclick = () => { active = button.dataset.galleryTab; paint(); }; });
      section.querySelectorAll('[data-gallery-kind]').forEach(button => { button.onclick = () => {
        const trophy = button.dataset.galleryKind === 'trophy';
        const item = (trophy ? saved.trophies : saved.nametags).find(row => row.id === Number(button.dataset.id));
        const panel = section.querySelector('#galleryDetail');
        const account = roster[0];
        const podiumTotal = displayed.reduce((sum, id, i) => sum + (id === item.id ? podiumMultipliers[(podiums?.[i] ?? 1) - 1] : 0), 0);
        const multiplier = account && item.owned ? account.multiplier * (trophy ? item.stored * .3 + podiumTotal : item.gradeMultiplier) : null;
        panel.innerHTML = `<header><h3 id="galleryDetailTitle">${esc(item.name)}</h3><button type="button" class="gallery-detail-close" popovertarget="galleryDetail" popovertargetaction="hide" aria-label="Close Gallery details">×</button></header><p>${item.owned ? trophy ? `${item.stored} stored · ${displayed.filter(id => id === item.id).length} displayed` : `Grade ${item.grade} · ${item.gradeMultiplier}× base` : 'Not owned'}</p><p>${multiplier === null ? 'Base bonuses' : 'Account contribution'}</p><div class="gallery-detail-bonuses">${extra(item, multiplier ?? 1)}</div>`;
        panel.showPopover();
      }; });
    }
    paint();
    if (saved.available) load(raw).then(result => { if (!host.contains(section)) return; effective = result; if (!section.querySelector(':popover-open')) paint(); });
  }

  const api = { model, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Gallery = api;
})(globalThis);
