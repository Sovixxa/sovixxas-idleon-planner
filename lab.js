(function (root) {
  'use strict';

  const parse = value => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  };
  const number = value => ((typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value)))
    ? Number(value) : null;
  const words = value => String(value ?? '').replaceAll('_', ' ').replaceAll('@', '\n');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const cache = new WeakMap();
  const board = { width: 2120, height: 475, prism: { x: 43, y: 229 } };
  const valueUnits = ['%', '×', '×', null, '×', null, '×', '×', '×', '%', '×', '%', null, '%', null, '%', '%', '%'];

  function decode(data = {}, account = {}, catalog = {}) {
    const lab = parse(data.Lab), names = Array.isArray(account.charNames) ? account.charNames : [];
    const positions = parse(lab?.[0]);
    const jade = parse(parse(data.Ninja)?.[102])?.[9];
    const ownedJewels = parse(lab?.[14]), ownedChips = parse(lab?.[15]);
    const ids = names.length ? names.map((_, i) => i)
      : Object.keys(data).filter(key => /^Lv0_\d+$/.test(key)).map(key => Number(key.slice(4))).sort((a, b) => a - b);
    const characters = ids.map(id => ({
      id, name: names[id] || `Character ${id + 1}`,
      level: number(parse(data[`Lv0_${id}`])?.[12]),
      chips: Array.from({ length: 7 }, (_, slot) => number(parse(lab?.[id + 1])?.[slot])),
      x: number(positions?.[2 * id]), y: number(positions?.[2 * id + 1])
    }));
    const chips = (catalog.ChipDesc || []).map((row, id) => {
      const total = number(ownedChips?.[id]);
      const used = characters.reduce((sum, character) => sum + character.chips.filter(chip => chip === id).length, 0);
      return { id, name: words(row[0]), description: words(row[1]).replaceAll('{', row[11]), total, used,
        available: total === null ? null : Math.max(0, total - used), image: `ConsoleChip${id}.png` };
    });
    const jewels = (catalog.JewelDesc || []).map((row, id) => ({
      id, name: words(row[11]), description: words(row[3]), base: number(row[12]),
      owned: number(ownedJewels?.[id]) === null ? null : Number(ownedJewels[id]) === 1,
      x: number(row[0]), y: number(row[1]), image: `ConsoleJwl${id}.png`
    }));
    const mainframe = [...(catalog.LabMainBonus || []), ...(catalog.jadeMainframe || [])].map((row, id) => ({
      id, name: words(row[6]), description: words(row[7]).split('Total Bonus:')[0].replace(/\n\s*-\s*$/u, '').trim(),
      unlocked: id < 14 ? true : typeof jade === 'string' ? jade.includes('hijk'[id - 14]) : null,
      x: number(row[1]), y: number(row[2]), image: `LabBonus${id}.png`
    }));
    const menagerie = (catalog.LabMainBonusDESC || []).slice(16).map((description, id) => ({
      id, name: `Crucible reward ${id + 1}`, description: words(description).replaceAll('|', ' '), image: 'MenaJelly2.png'
    }));
    const totalLevel = characters.length && characters.every(character => character.level !== null)
      ? characters.reduce((sum, character) => sum + character.level, 0) : null;
    return { characters, chips, jewels, mainframe, menagerie, totalLevel,
      hasPositions: Array.isArray(positions) && characters.some(character => boardPosition(character)) };
  }

  function layout(model, calculated) {
    const playerRows = new Map(calculated?.players?.map(player => [player.id, player]));
    const connected = new Map(calculated?.connected?.map(player => [player.id, player]));
    const bonusRows = new Map(calculated?.bonuses?.map(bonus => [bonus.id, bonus]));
    const jewelRows = new Map(calculated?.jewels?.map(jewel => [jewel.id, jewel]));
    const characters = model.characters.map(character => {
      const player = playerRows.get(character.id);
      const link = connected.get(character.id);
      return { ...character, ...player, connectedVia: link?.connectedVia,
        state: link ? 'Connected' : player ? player.inTube ? 'Out of reach' : 'Outside Lab' : 'Connection unknown' };
    });
    const mainframe = model.mainframe.map(item => {
      const bonus = bonusRows.get(item.id);
      return { ...item, ...bonus,
        state: item.unlocked === false ? 'Jade Emporium unlock' : item.unlocked === null ? 'Unlock unknown' : bonus ? bonus.active ? 'Active' : 'Inactive' : 'Connection unknown' };
    });
    const jewels = model.jewels.map(item => {
      const bonus = jewelRows.get(item.id);
      return { ...item, ...bonus,
        state: item.owned === false ? 'Unowned' : item.owned !== true ? 'Ownership unknown' : bonus ? bonus.active ? 'Active' : 'Inactive' : 'Connection unknown' };
    });
    return { ...model, characters, mainframe, jewels, connected: calculated ? connected.size : null };
  }

  function boardPosition(item) {
    return Number.isFinite(item.x) && item.x >= 0 && item.x <= board.width
      && Number.isFinite(item.y) && item.y >= 0 && item.y <= board.height;
  }

  function connections(model) {
    const players = new Map(model.characters.filter(boardPosition).map(character => [character.id, character]));
    return [...model.characters.filter(character => character.state === 'Connected'),
      ...model.mainframe.filter(bonus => bonus.state === 'Active'), ...model.jewels.filter(jewel => jewel.state === 'Active')]
      .filter(boardPosition).flatMap(target => {
        const origin = target.connectedVia === 'prism' ? board.prism : players.get(target.connectedVia);
        return origin ? [{ origin, target }] : [];
      });
  }

  function load(data, account) {
    if (cache.has(data)) return cache.get(data);
    const task = new Promise(resolve => {
      const worker = new Worker('lab-worker.js');
      const timeout = setTimeout(() => finish(null), 30000);
      function finish(layout) {
        clearTimeout(timeout);
        worker.terminate();
        resolve(layout);
      }
      worker.onmessage = event => finish(event.data.layout || event.data.shop ? event.data : null);
      worker.onerror = () => finish(null);
      try {
        worker.postMessage({ data, account: { charNames: account.charNames, companion: account.companion,
          guildData: account.guildData, serverVars: account.serverVars, accountCreateTime: account.accountCreateTime, tournament: account.tournament } });
      } catch { finish(null); }
    }).catch(() => null);
    cache.set(data, task);
    task.then(result => { if (!result && cache.get(data) === task) cache.delete(data); });
    return task;
  }

  const mapStyle = item => `left:${100 * item.x / board.width}%;top:${100 * item.y / board.height}%`;
  const itemKey = (kind, item) => `${kind}:${item.id}`;
  const statusClass = item => ['Active', 'Connected'].includes(item.state) ? ' lab-active' : ['Jade Emporium unlock', 'Unowned'].includes(item.state) ? ' lab-locked' : '';
  const formatBonus = value => Number.isFinite(value) ? format.format(value) : '—';
  const materialQuantity = value => Number.isFinite(value) && value >= 1e15 ? value.toExponential(2) : formatBonus(value);

  function shopHtml(shop, loading) {
    if (!shop) return `<p role="status">${loading ? 'Calculating Chip Repository offers…' : 'Import a save with a game timestamp to see the rotation.'}</p>`;
    return `<h3 class="lab-list-title">Chip Repository</h3><p>Future offers use the weekly rotation. Material counts use your saved storage.</p>${shop.map((week, offset) => `
      <h4 class="lab-shop-week">${offset ? 'Forecast' : 'Save week'} · ${new Date(week.date).toLocaleDateString()}</h4>
      <div class="lab-shop-grid">${week.offers.map(offer => {
        if (!offer) return '<article><strong>Offer unavailable</strong></article>';
        const icon = `Console${offer.jewel ? 'Jwl' : 'Chip'}${offer.id}.png`;
        const enough = offer.materials.length && offer.materials.every(item => item.saved !== null && item.saved >= item.amount);
        const status = offer.purchased ? 'Purchased' : offer.jewel && offer.owned ? 'Owned' : offer.locked
          ? 'Jewel shop locked' : enough ? 'Materials ready' : offer.jewel ? 'Jewel' : offer.owned == null ? 'Chip' : `${offer.owned} owned`;
        return `<article><header><img src="assets/${icon}" alt="" width="30" height="30"><div><strong>${esc(words(offer.name))}</strong><small>${esc(status)}</small></div></header>
          <dl>${offer.materials.map(item => `<div><dt>${esc(words(item.name))}</dt><dd>${materialQuantity(item.saved)} / ${materialQuantity(item.amount)}</dd></div>`).join('')}</dl></article>`;
      }).join('')}</div>
    `).join('')}`;
  }

  function boardHtml(model) {
    const lines = connections(model).map(({ origin, target }) => {
      const x = target.x - origin.x, y = target.y - origin.y;
      return `<i class="lab-link" aria-hidden="true" style="${mapStyle(origin)};width:${100 * Math.hypot(x, y) / board.width}%;transform:rotate(${Math.atan2(y, x)}rad)"></i>`;
    }).join('');
    const markers = (kind, items) => items.filter(boardPosition).map(item => {
      if (kind === 'characters' && item.state === 'Outside Lab') return '';
      const icon = item.image ? `<img src="assets/${item.image}" alt="">` : `<b>${format.format(item.id + 1)}</b>`;
      return `<button type="button" class="lab-marker lab-marker-${kind}${statusClass(item)}" style="${mapStyle(item)}" data-lab-item="${itemKey(kind, item)}" aria-label="${esc(item.name)} · ${item.state}">${icon}</button>`;
    }).join('');
    return `<div class="lab-layout-scroll" tabindex="0" role="region" aria-label="Scrollable saved Mainframe layout"><div class="lab-layout-board">
      ${lines}<span class="lab-prism" style="${mapStyle(board.prism)}" title="Starting prism" aria-label="Starting prism">◆</span>
      ${markers('mainframe', model.mainframe)}${markers('jewels', model.jewels)}${markers('characters', model.characters)}</div></div>`;
  }

  function render(host, data, account) {
    const rawModel = decode(data, account, root.LAB_CATALOG);
    const tabs = ['Mainframe', 'Characters', 'Chips', 'Jewels', 'Chip Repository', 'Menagerie'];
    let current = 'Mainframe', calculated = null, shop = null, loading = rawModel.hasPositions || !!data.TimeAway;
    const renderToken = {};
    host._labRender = renderToken;

    function paint() {
      const focusedTab = host.contains(document.activeElement) && document.activeElement.matches('[data-lab-tab]');
      const model = layout(rawModel, calculated);
      const chipIcon = id => model.chips[id]
        ? `<button type="button" data-lab-item="chips:${id}" title="${esc(model.chips[id].name)}"><img src="assets/ConsoleChip${id}.png" alt="${esc(model.chips[id].name)}"></button>`
        : `<span class="lab-empty" title="${id === null ? 'Slot data unavailable' : 'Empty slot'}">${id === null ? '?' : '—'}</span>`;
      const catalogHtml = kind => `<div class="lab-catalog">${model[kind].map(item => {
        const status = kind === 'chips' ? `${item.total ?? '?'} owned · ${item.used} equipped` : item.state || 'View reward';
        return `<button type="button" data-lab-item="${itemKey(kind, item)}" class="${statusClass(item).trim()}" title="${esc(item.name)}"><img src="assets/${item.image}" alt="" loading="lazy"><span>${esc(item.name)}</span><strong>${status}</strong></button>`;
      }).join('')}</div>`;

      let content;
      if (current === 'Mainframe') {
        const summary = model.connected === null ? (loading ? 'Calculating connections…' : 'Connection data unavailable')
          : `${model.connected} connected · ${model.mainframe.filter(item => item.state === 'Active').length} active bonuses · ${model.jewels.filter(item => item.state === 'Active').length} active jewels`;
        content = `<div class="lab-board-heading"><div><h3>Saved Mainframe</h3><p>${rawModel.hasPositions ? 'Scroll to see the full layout. Select a marker for details.' : 'Import a save to see character positions.'}</p></div>
          <span role="status">${summary}</span></div>${boardHtml(model)}<h3 class="lab-list-title">Mainframe bonuses</h3>${catalogHtml('mainframe')}`;
      } else if (current === 'Characters') {
        content = `<div class="lab-characters">${model.characters.map(character => `<article><div><button type="button" class="lab-character-name" data-lab-item="characters:${character.id}">${esc(character.name)}</button><small>Lab Lv ${character.level ?? '?'} · ${character.chips.filter(chip => chip !== null && chip >= 0).length}/7 chips equipped</small><small>${character.state}${character.inTube ? ` · ${formatBonus(character.lineWidth)} px` : ''}</small></div><div class="lab-chip-slots">${character.chips.map(chipIcon).join('')}</div></article>`).join('') || '<p>Load an account export to see character loadouts.</p>'}</div>`;
      } else if (current === 'Chip Repository') {
        content = shopHtml(shop, loading);
      } else {
        const label = current === 'Chips' ? 'Owned counts include equipped copies.' : current === 'Jewels' ? 'Select a jewel for its active effect.' : 'See Luminous Crucible progress in Menagerie.';
        content = `<p class="muted">${label}${current === 'Menagerie' ? ' <a href="#/menagerie">Open Menagerie</a>' : ''}</p>${catalogHtml(current.toLowerCase())}`;
      }

      host.innerHTML = `<div class="section-head compact"><div><p class="eyebrow">World 4</p><h2>Lab</h2></div><span class="muted">${model.totalLevel ?? '?'} total Lab levels · ${model.jewels.some(jewel => jewel.owned !== null) ? model.jewels.filter(jewel => jewel.owned).length : '?'} / ${model.jewels.length} jewels owned</span></div>
        <nav class="skill-tabs" aria-label="Lab sections" role="tablist">${tabs.map((tab, index) => `<button type="button" role="tab" id="labTab${index}" aria-controls="labTabPanel" aria-selected="${tab === current}" tabindex="${tab === current ? 0 : -1}" class="skill-tab ${tab === current ? 'active' : ''}" data-lab-tab="${tab}">${tab}</button>`).join('')}</nav>
        <div class="lab-content" id="labTabPanel" role="tabpanel" aria-labelledby="labTab${tabs.indexOf(current)}" tabindex="0">${content}</div>
        <section id="labDetail" class="lab-detail" role="dialog" popover="auto" aria-labelledby="labDetailTitle"></section>`;
      const tabButtons = [...host.querySelectorAll('[data-lab-tab]')];
      tabButtons.forEach(button => button.onclick = () => {
        current = button.dataset.labTab;
        paint();
      });
      host.querySelector('[aria-label="Lab sections"]').onkeydown = event => {
        const index = tabButtons.indexOf(event.target);
        if (index < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabButtons.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabButtons.length) % tabButtons.length;
        if (next === index) return;
        tabButtons[next].focus();
        tabButtons[next].click();
      };
      if (focusedTab) tabButtons[tabs.indexOf(current)].focus({ preventScroll: true });
      const panel = host.querySelector('#labDetail');
      host.querySelectorAll('[data-lab-item]').forEach(button => {
        button.setAttribute('popovertarget', 'labDetail');
        button.setAttribute('popovertargetaction', 'show');
        button.onclick = () => {
          const [kind, id] = button.dataset.labItem.split(':');
          const item = model[kind].find(value => value.id === Number(id));
          if (!item) return;
          let description = item.description || '';
          let details = '';
          if (kind === 'chips') {
            const users = model.characters.filter(character => character.chips.includes(item.id));
            details = `<p>${item.total ?? '?'} owned · ${item.used} equipped · ${item.available ?? '?'} spare</p><p>Equipped by ${esc(users.map(character => character.name).join(', ') || 'nobody')}</p>`;
          } else if (kind === 'mainframe') {
            const unit = valueUnits[item.id];
            if (item.state === 'Active' && unit && Number.isFinite(item.bonus)) details = `<p class="lab-detail-value">${unit === '%' ? '+' : ''}${formatBonus(item.bonus)}${unit}</p>`;
            if (item.state === 'Jade Emporium unlock') details = '<p><a href="#/jadeEmporium">View Jade Emporium</a></p>';
          } else if (kind === 'jewels') {
            description = description.replaceAll('}', formatBonus(item.state === 'Active' ? item.bonus : item.base));
          } else if (kind === 'characters') {
            details = `<p>Lab level ${item.level ?? 'unknown'}</p>${item.inTube ? `<p>${item.labAfk ? 'AFK in Lab' : 'Arctis link'} · ${formatBonus(item.lineWidth)} px line width</p>` : ''}`;
          }
          panel.innerHTML = `<header class="lab-detail-header">${item.image ? `<img src="assets/${item.image}" alt="" width="34" height="34">` : ''}<h3 id="labDetailTitle">${esc(item.name)}</h3><button type="button" class="lab-detail-close" aria-label="Close Lab details" popovertarget="labDetail" popovertargetaction="hide">×</button></header>
            ${item.state ? `<p class="lab-detail-status">${item.state}</p>` : ''}${details}${description ? `<p class="lab-description">${esc(description)}</p>` : ''}`;
        };
      });
    }

    paint();
    if (loading) load(data, account).then(result => {
      if (host._labRender !== renderToken || !host.querySelector('.lab-content')) return;
      loading = false;
      calculated = result?.layout || null;
      shop = result?.shop || null;
      const left = host.querySelector('.lab-layout-scroll')?.scrollLeft;
      paint();
      if (left) host.querySelector('.lab-layout-scroll').scrollLeft = left;
    });
  }

  const api = { decode, layout, connections, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lab = api;
})(typeof window !== 'undefined' ? window : globalThis);
