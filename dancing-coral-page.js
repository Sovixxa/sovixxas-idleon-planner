(function (root) {
  'use strict';

  const names = ['Woodular Shrine', 'Isaccian Shrine', 'Crystal Shrine', 'Pantheon Shrine', 'Clover Shrine', 'Summereading Shrine', 'Crescent Shrine', 'Undead Shrine', 'Primordial Shrine'];
  const materials = ['Reef Coral', 'Vibrant Coral', 'Glowing Coral', 'Char Coral', 'Neon Coral', 'Aegean Coral', 'Gilded Coral', 'Twisted Coral', 'Eternal Coral'];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  const fmt = value => value === null ? 'Unknown' : value.toLocaleString();

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function coralInventory(orderValue, countsValue) {
    const order = read(orderValue), counts = read(countsValue);
    if (!Array.isArray(order) || !Array.isArray(counts)) return null;
    const totals = Object.create(null);
    for (const [i, id] of order.entries()) {
      if (!/^Coral[1-8]$/.test(id)) continue;
      (totals[id] ??= []).push(number(counts[i]));
    }
    return totals;
  }

  function price(base, overstim) {
    return base === null || overstim === null ? null : Math.ceil(base / (1 + (10 * overstim + 1.05 ** overstim) / 100));
  }

  function model(raw = {}, catalog = root.WORLD7_CATALOG) {
    const data = read(raw.data) || raw;
    const misc = read(read(data.Spelunk)?.[4]);
    const purchased = number(misc?.[6]);
    const overstim = number(misc?.[7]);
    const reef = number(misc?.[5]);
    const prices = catalog?.Spelunky?.[22] || [];
    const namesSaved = Array.isArray(raw.charNames) ? raw.charNames : [];
    const playerIds = new Set(namesSaved.map((_, index) => index));
    Object.keys(data).forEach(key => {
      const match = /^InventoryOrder_(\d+)$/.exec(key);
      if (match) playerIds.add(Number(match[1]));
    });
    const storage = coralInventory(data.ChestOrder, data.ChestQuantity);
    const characters = [...playerIds].sort((a, b) => a - b).map(id => ({ id, name: namesSaved[id] || `Character ${id + 1}`, inventory: coralInventory(data[`InventoryOrder_${id}`], data[`ItemQTY_${id}`]) }));
    function rows(character) {
      const owned = id => {
        if (!storage || !character?.inventory) return null;
        const values = [...(storage[id] || []), ...(character.inventory[id] || [])];
        return values.includes(null) ? null : values.reduce((sum, value) => sum + value, 0);
      };
      return names.map((name, index) => {
        const saved = index === 0 ? reef : owned(`Coral${index}`);
        const cost = price(number(prices[index]), overstim);
        const next = purchased === index;
        const status = purchased === null ? 'Unknown' : purchased > index ? 'Purchased' : !next ? 'Unlock earlier dances' : saved === null || cost === null ? 'Next dance' : saved >= cost ? 'Affordable' : 'Need more coral';
        return { index, name, material: materials[index], cost, saved, next, status };
      });
    }
    return { characters, rows };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { model, price };
  const arcade = root.ArcadePages;
  if (!arcade) return;
  const originalRender = arcade.render;
  arcade.render = async (host, key, raw, afterRender) => {
    if (key !== 'dancingCoral') return originalRender(host, key, raw, afterRender);
    const panel = document.createElement('section');
    panel.className = 'dancing-coral-game';
    panel.innerHTML = '<header>Dancing Coral</header><p class="dance-loading" role="status">Loading coral dances…</p>';
    host.replaceChildren(panel);
    try {
      const saved = model(raw);
      const bonuses = (await root.BonusSystems.getRowsAsync(raw)).dancingCoral || [];
      if (!host.contains(panel)) return;
      let selected = saved.characters[0];
      function paint() {
        panel.innerHTML = `<header>Dancing Coral</header>
          <div class="dance-stock-controls">${saved.characters.length ? `<label>Inventory <select aria-label="Character inventory">${saved.characters.map(x => `<option value="${x.id}"${x === selected ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><span>Includes shared storage</span>` : '<p>Import a save to see available coral.</p>'}</div>
          <main>${saved.rows(selected).map(row => `<article class="dance-row ${row.status === 'Purchased' ? 'owned' : ''}${row.next ? ' next' : ''}">
            <img src="assets/Coral${row.index}.png" alt="" loading="lazy" data-image-fallback="hide">
            <div class="dance-shrine"><strong>${esc(row.name)}</strong><span>+100 max shrine levels</span><span>${esc(bonuses[row.index]?.effect || '')}</span></div>
            <div class="dance-effect"><strong>${esc(row.status)}</strong>${row.status === 'Purchased' ? '' : `<span>${fmt(row.cost)} ${esc(row.material)}${row.saved === null ? '' : ` · ${fmt(row.saved)} available`}</span>`}</div>
          </article>`).join('')}</main>`;
        panel.querySelector('select')?.addEventListener('change', event => {
          selected = saved.characters.find(x => x.id === Number(event.target.value));
          paint();
          panel.querySelector('select')?.focus();
        });
      }
      paint();
    } catch {
      if (!host.contains(panel)) return;
      panel.innerHTML = '<p class="dance-loading" role="alert">Could not load Dancing Coral data from this save.</p>';
    }
    afterRender?.();
  };
})(globalThis);
