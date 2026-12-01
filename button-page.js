(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value)) ? Number(value) : null;
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
  const fmt = value => value === null ? 'Unknown' : value >= 1e12 ? value.toExponential(3) : format.format(value);
  const characterTasks = new Set([0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15, 16, 30, 31, 32, 33, 34, 35, 47, 49, 52]);
  const derivedTasks = new Set([0, 1, 2, 3, 15, 16, 21, 26, 29, 41, 44, 45, 47, 49]);

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function requirement(task, presses) {
    const base = Number(task[1]), factor = Number(task[3]);
    if (task[2] === 'linear') return Math.ceil(base + presses * factor);
    if (task[2] === 'step') return Math.ceil(base + presses / factor);
    return base * factor ** presses;
  }

  function savedProgress(data, options, task, player) {
    const field = key => read(data[key]);
    const character = key => player == null ? null : field(`${key}_${player}`) ?? (player === 0 ? field(key) : null);
    if (task >= 8 && task <= 14) return number(character('StatueLevels')?.[[29, 2, 6, 8, 9, 15, 16][task - 8]]?.[0]);
    if (task >= 30 && task <= 35) return number(character('Lv0')?.[[12, 17, 19, 1, 3, 14][task - 30]]);
    if (task >= 18 && task <= 20) return number(field('CauldronInfo')?.[task - 18]?.[0]);
    const optionSlot = { 4: 330, 5: 358, 6: 390, 7: 391, 23: 253, 53: 369, 55: 267 }[task];
    if (optionSlot != null) {
      const saved = number(options?.[optionSlot]);
      return saved === null ? null : saved + Number(task === 53);
    }
    switch (task) {
      case 17: return number((field('StampLv') ?? field('StampLevel'))?.[2]?.[2]);
      case 22: {
        const printer = field('Print') ?? field('Printer');
        if (!Array.isArray(printer)) return null;
        const index = printer.indexOf('Copper');
        return index < 0 ? 0 : number(printer[index + 1]);
      }
      case 24: {
        const totems = field('TotemInfo')?.[0];
        if (!Array.isArray(totems) || totems.length < 8) return null;
        const rows = totems.slice(0, 8).map(number);
        return rows.includes(null) ? null : rows.reduce((sum, v) => sum + v, 0);
      }
      case 25: return number(field('PetsStored')?.[0]?.[2]);
      case 27: return number(field('Ribbon')?.[92]);
      case 28: return number(field('Meals')?.[0]?.[56]);
      case 36: return number(field('Divinity')?.[24]);
      case 37: return number(field('Sailing')?.[1]?.[0]);
      case 39: return number(field('Gaming')?.[0]);
      case 40: return number(field('GamingSprout')?.[28]?.[1]);
      case 42: {
        const slab = field('Cards1') ?? field('Cards')?.[1];
        return Array.isArray(slab) ? slab.length : null;
      }
      case 43: return number(field('Summon')?.[2]?.[0]);
      case 46: return number(field('Ninja')?.[102]?.[1]);
      case 48: {
        const crops = field('FarmCrop');
        return crops && typeof crops === 'object' ? Object.keys(crops.h || crops).length : null;
      }
      case 51: return number(field('Spelunk')?.[1]?.[4]);
      case 52: return number(character('Money'));
      case 54: return number(field('Sushi')?.[4]?.[3]);
      case 56: return number(field('Bubba')?.[0]?.[0]);
      default: return null;
    }
  }

  function model(raw, catalog = root.WORLD7_CATALOG) {
    const data = read(raw?.data) || raw || {};
    const savedOptions = read(data.OptionsListAccount ?? data.OptLacc);
    const options = savedOptions?.h || savedOptions;
    const presses = number(options?.[594]);
    const skips = number(options?.[595]);
    const names = Array.isArray(raw?.charNames) ? raw.charNames : [];
    const ids = new Set(names.map((_, i) => i));
    Object.keys(data).forEach(key => { const match = /^Lv0_(\d+)$/.exec(key); if (match) ids.add(Number(match[1])); });
    const characters = [...ids].sort((a, b) => a - b).map(id => ({ id, name: names[id] || `Character ${id + 1}` }));
    const tasks = catalog?.ButtonTasks || [], permutation = catalog?.Research?.[39] || [];
    const sequence = presses == null ? [] : Array.from({ length: 10 }, (_, i) => {
      const count = presses + i;
      const id = Number(permutation[count % permutation.length]) % tasks.length;
      if (!tasks[id]) return null;
      const needed = requirement(tasks[id], count);
      const name = String(tasks[id][0]).replaceAll('_', ' ').replaceAll('{', fmt(needed));
      return { id, count, name, required: needed, character: characterTasks.has(id), derived: derivedTasks.has(id) };
    }).filter(Boolean);
    const progress = (task, player, saved) => {
      const estimated = task.character ? saved?.characters?.[player]?.[task.id] : saved?.account?.[task.id];
      const progress = task.derived ? number(estimated) : savedProgress(data, options, task.id, player);
      return { progress, estimated: task.derived && progress !== null, ready: progress === null ? null : progress >= task.required };
    };
    return { characters, presses, skips, sequence, progress };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { model, requirement };
  const arcade = root.ArcadePages;
  if (!arcade) return;
  const originalRender = arcade.render;
  arcade.render = async (host, key, raw, afterRender) => {
    if (key !== 'button') return originalRender(host, key, raw, afterRender);
    const panel = document.createElement('section');
    panel.className = 'button-page-layout';
    panel.innerHTML = '<p class="button-loading" role="status">Loading The Button…</p>';
    host.replaceChildren(panel);
    try {
      const saved = model(raw), current = saved.sequence[0];
      let selected = saved.characters[0]?.id ?? null, parsed;
      const rows = (await root.BonusSystems.getRowsAsync(raw)).button || [];
      const bonuses = rows.filter(row => row.group !== 'Tasks & next presses');
      if (!host.contains(panel)) return;
      function paint() {
        const tiles = bonuses.map(row => `<article class="button-bonus${row.next ? ' next' : ''}"><strong>${esc(row.effect || row.name)}</strong><span>${esc(row.level)}${row.next ? ' · Current bonus' : ''}</span></article>`).join('');
        const info = current && saved.progress(current, selected, parsed);
        panel.innerHTML = `<section class="button-game button-active-game"><header>The Button</header>
          <div class="button-progress-overview"><div><span>Total presses</span><strong>${fmt(saved.presses)}</strong></div><div><span>Instant skips left</span><strong>${fmt(saved.skips)}</strong></div><div><span>Current bonus</span><strong>${saved.presses === null ? 'Unknown' : `${saved.presses % 5} / 5 presses`}</strong></div></div>
          <h3>Permanent bonuses</h3><div class="button-bonuses">${tiles || '<p>No bonuses available.</p>'}</div></section>
          <section class="button-game button-next-game"><header>Next presses</header>${current ? `
            <div class="button-current-task"><div><span>Press ${fmt(current.count + 1)}</span><h3>${esc(current.name)}</h3></div>
            ${current.character && saved.characters.length ? `<label>Character <select aria-label="Task character">${saved.characters.map(x => `<option value="${x.id}"${x.id === selected ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
            <div data-button-progress><strong>${fmt(info.progress)} / ${fmt(current.required)}</strong><span>${info.ready === null ? (current.derived && parsed === undefined ? 'Calculating saved progress…' : 'Progress unavailable') : info.estimated ? (info.ready ? 'Estimated ready' : 'Estimated shortfall') : info.ready ? 'Ready in save' : 'In progress'}</span></div></div>
            <div class="button-bonuses next-presses">${saved.sequence.slice(1).map(task => `<article class="button-bonus"><strong>${esc(task.name)}</strong><span>Press ${fmt(task.count + 1)}</span></article>`).join('')}</div>` : '<p class="button-loading">Import a save to see your next press.</p>'}</section>`;
        panel.querySelector('select')?.addEventListener('change', event => {
          selected = Number(event.target.value);
          paint();
          panel.querySelector('select')?.focus();
        });
      }
      paint();
      if (current?.derived) {
        const worker = new Worker('endgame-account-worker.js');
        const finish = data => { clearTimeout(timer); worker.terminate(); parsed = data; if (host.contains(panel)) paint(); };
        const timer = setTimeout(() => finish(null), 30000);
        worker.onmessage = ({ data }) => finish(data.result || null);
        worker.onerror = () => finish(null);
        try { worker.postMessage({ raw, kind: 'button', task: current.id }); } catch { finish(null); }
      }
    } catch {
      if (!host.contains(panel)) return;
      panel.innerHTML = '<p class="button-loading" role="alert">Could not load The Button from this save.</p>';
    }
    afterRender?.();
  };
})(globalThis);
