(function (root) {
  'use strict';

  const coinCosts = [null, 8.2e6, 75e6, 4e8, 8e9, 5e10, 2.13e12, 6e13, 2e15, 1e17];
  const kitchenStatuses = ['Locked', 'Idle', 'Cooking meal', 'Discovering recipe'];
  const upgradeNames = ['Speed', 'Fire', 'Luck'];
  const spiceCount = 26;
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const escape = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function parse(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function number(value) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function nonnegative(value) {
    const parsed = number(value);
    return parsed !== null && parsed >= 0 ? parsed : null;
  }

  function position(value, length) {
    const parsed = number(value);
    return Number.isInteger(parsed) && parsed >= 0 && parsed < length ? parsed : null;
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return '—';
    return Math.abs(value) >= 1e9 || (value !== 0 && Math.abs(value) < .01)
      ? value.toExponential(2) : format.format(value);
  }

  function dailyUpgradePreview(rows, jewelBonus) {
    const bonus = nonnegative(jewelBonus);
    if (bonus === null || !rows.length) return null;
    const limit = Math.min(3, Math.floor(bonus));
    if (!limit) return [];
    const eligible = [];
    // The client considers consecutive unlocked kitchens and selects the later slot on ties.
    for (const kitchen of rows) {
      if (kitchen.status === null) return null;
      if (!kitchen.unlocked) break;
      for (const [slot, upgrade] of kitchen.upgrades.entries()) {
        if (upgrade.level === null) return null;
        if (upgrade.level >= 1 && upgrade.level < 999) eligible.push({ index: kitchen.index, slot, ...upgrade });
      }
    }
    return eligible.sort((a, b) => a.level - b.level || b.index - a.index || b.slot - a.slot).slice(0, limit);
  }

  function model(data = {}, catalog = [], selected, names = root.BREEDING_TERRITORIES || []) {
    const kitchens = parse(data.Cooking);
    const meals = parse(data.Meals);
    const territory = parse(data.Territory);
    const gemPurchases = parse(data.GemItemsPurchased);
    const superbits = parse(data.Gaming)?.[12];
    const claimMultiplier = typeof superbits === 'string' || Array.isArray(superbits)
      ? (superbits.includes('n') ? 1.5 : 1) * (superbits.includes('q') ? 2 : 1) : null;
    const richelin = nonnegative(gemPurchases?.[120]);
    const readyBySpice = new Map();
    for (const row of Array.isArray(territory) ? territory : []) {
      for (const slot of [3, 5, 7]) {
        const id = /^CookingSpice(\d+)$/.exec(row?.[slot]);
        const amount = nonnegative(row?.[slot + 1]);
        if (!id || amount === null) continue;
        const spice = Number(id[1]);
        readyBySpice.set(spice, (readyBySpice.get(spice) ?? 0) + amount);
      }
    }

    const spices = Array.from({ length: spiceCount }, (_, id) => {
      const quantity = number(meals?.[3]?.[id]);
      const pending = readyBySpice.get(id) ?? null;
      return { id, name: names[id] || `Spice ${id + 1}`, quantity: nonnegative(quantity),
        locked: quantity === -1, pending, ready: pending === null || claimMultiplier === null ? null : pending * claimMultiplier };
    });

    const statsByIndex = new Map((selected?.kitchenStats || []).map(kitchen => [kitchen.index, kitchen]));
    let open = 0;
    const rows = (Array.isArray(kitchens) ? coinCosts : []).map((coins, index) => {
      const kitchen = kitchens[index];
      const status = position(kitchen?.[0], kitchenStatuses.length);
      const unlocked = status > 0;
      const mealId = status === 2 ? position(kitchen[1], catalog.length) : null;
      const meal = mealId === null ? null : catalog[mealId];
      const workPerMeal = nonnegative(meal?.[1]);
      const stats = statsByIndex.get(index);
      const speed = unlocked ? nonnegative(stats?.speed ?? selected?.speeds?.[open]) : null;
      if (unlocked) open++;
      const upgrades = unlocked ? upgradeNames.map((name, upgrade) => {
        const spice = spices[2 * index + upgrade];
        const cost = nonnegative(stats?.[`${name.toLowerCase()}Cost`]);
        const affordable = cost === null || spice.quantity === null ? null : spice.quantity >= cost;
        return { name, level: nonnegative(kitchen[6 + upgrade]), spice, cost, affordable };
      }) : [];
      const luckLevel = upgrades[2]?.level;
      return {
        index, status, unlocked, coins, speed, upgrades,
        richelin: unlocked && richelin !== null ? index < richelin : null,
        totalLevels: upgrades.length && upgrades.every(upgrade => upgrade.level !== null)
          ? upgrades.reduce((sum, upgrade) => sum + upgrade.level, 0) : null,
        mealId, mealName: meal?.[0]?.replaceAll('_', ' ') ?? null,
        production: speed !== null && workPerMeal > 0 ? speed / workPerMeal : null,
        workPerMeal, mealProgress: mealId === null ? null : nonnegative(meals?.[1]?.[mealId]),
        fireSpeed: nonnegative(stats?.fireSpeed),
        mealLuck: nonnegative(stats?.mealLuck) ?? (luckLevel == null ? null : 1 + Math.pow(5 * luckLevel, .85) / 100),
        recipeProgress: status === 3 ? nonnegative(kitchen[10]) : null,
        ingredientIds: status === 3 ? Array.from(kitchen.slice(2, 6), value => position(value, spiceCount)).filter(id => id !== null) : []
      };
    });

    return { rows, spices, open, claimMultiplier, daily: dailyUpgradePreview(rows, selected?.dailyKitchenUpgrades),
      knownStock: spices.some(spice => spice.quantity !== null || spice.locked || spice.pending !== null) };
  }

  function fact(label, value) {
    return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  }

  function image(id, type) {
    return `<img src="assets/Cooking${type}${id}.png" alt="" width="24" height="24" loading="lazy">`;
  }

  function upgradeDetail(upgrade) {
    const { name, level, spice, cost, affordable } = upgrade;
    const state = spice.locked ? 'Spice locked' : affordable === true ? 'Affordable' : affordable === false
      ? `${formatNumber(cost - spice.quantity)} short` : 'Availability unknown';
    return `<li><div><strong>${name} · Lv ${formatNumber(level)}</strong><small>${state}</small></div>
      <div>${image(spice.id, 'Spice')}<span>${escape(spice.name)}<small>${formatNumber(cost)} needed · ${formatNumber(spice.quantity)} on hand</small></span></div></li>`;
  }

  function kitchenCard(kitchen, spices) {
    const { index, status, unlocked, mealId, mealName, speed, production, recipeProgress, coins, totalLevels, richelin } = kitchen;
    const name = `Kitchen ${index + 1}`;
    const statusLabel = kitchenStatuses[status] ?? 'Status unknown';
    const popup = `cook-kitchen-detail-${index}`;
    const heading = `<header><h4>${name}</h4><span class="cook-kitchen-mode">${statusLabel}</span></header>`;
    if (!unlocked) return `<article class="cook-kitchen-card cook-kitchen-locked" data-kitchen-index="${index}">${heading}
      <p>${status === 0 && coins !== null ? `${formatNumber(coins)} coins to unlock` : status === 0 ? 'Starting kitchen' : 'Missing from this save.'}</p></article>`;

    const assignment = status === 2 ? `<p class="cook-kitchen-assignment">${mealId === null ? '' : image(mealId, 'M')}${escape(mealName ?? 'Meal unknown')}</p>` : '';
    const ingredientNames = kitchen.ingredientIds.map(id => escape(spices[id].name)).join(', ');
    const detail = `<section popover="auto" role="dialog" class="cook-kitchen-popover" id="${popup}" aria-labelledby="${popup}-title">
      <header><h4 id="${popup}-title">${name}${richelin ? ' · Richelin' : ''}</h4>
        <button type="button" class="cook-kitchen-close" popovertarget="${popup}" popovertargetaction="hide" aria-label="Close details">×</button></header>
      <dl class="cook-kitchen-facts">
        ${fact('Meal work / hr', formatNumber(speed))}${fact('Recipe fire / hr', formatNumber(kitchen.fireSpeed))}
        ${fact('Recipe luck', kitchen.mealLuck === null ? '—' : `${formatNumber(kitchen.mealLuck)}×`)}
        ${fact('Total upgrade levels', formatNumber(totalLevels))}
      </dl>
      ${status === 2 ? `<p>Saved meal progress ${formatNumber(kitchen.mealProgress)} / ${formatNumber(kitchen.workPerMeal)} work. Kitchens on the same meal share progress.</p>` : ''}
      ${status === 3 && ingredientNames ? `<p>${ingredientNames}</p>` : ''}
      <h5>Next kitchen upgrades</h5><ul class="cook-kitchen-upgrades">${kitchen.upgrades.map(upgradeDetail).join('')}</ul>
    </section>`;
    return `<article class="cook-kitchen-card" data-kitchen-index="${index}">${heading}${assignment}
      <dl class="cook-kitchen-facts">
        ${status === 3 ? fact('Saved fire progress', formatNumber(recipeProgress)) : fact('Meal work / hr', formatNumber(speed))}
        ${status === 2 ? fact('Meals / hr', formatNumber(production)) : fact('Recipe fire / hr', formatNumber(kitchen.fireSpeed))}
      </dl>
      <p class="cook-kitchen-levels">${kitchen.upgrades.map(upgrade => `${upgrade.name} ${formatNumber(upgrade.level)}`).join(' · ')}</p>
      <footer>${richelin ? '<span class="cook-kitchen-richelin">Richelin</span>' : ''}<button type="button" class="cook-kitchen-button" popovertarget="${popup}" aria-haspopup="dialog" aria-label="${name} details">Details</button></footer>
      ${detail}</article>`;
  }

  function render(host, { data, catalog, selected, loading = false }) {
    const { rows, spices, open, knownStock, claimMultiplier, daily } = model(data, catalog, selected);
    const unlocksKnown = rows.every(kitchen => kitchen.status !== null);
    const claimLabel = claimMultiplier === null ? 'Stored reward' : 'Ready to claim';
    const claimDetail = claimMultiplier > 1 ? ` Pending claims include ${formatNumber(claimMultiplier)}× from Gaming.`
      : claimMultiplier === null && spices.some(spice => spice.pending !== null) ? ' Gaming claim bonuses are unknown.' : '';
    host.innerHTML = `<div class="cook-kitchens-pane">
      <header class="cook-kitchen-section-heading"><div><h3>Kitchen assignments</h3><p>Rates use the selected character and preset.</p></div>
        ${rows.length && unlocksKnown ? `<strong>${open} of ${rows.length} unlocked</strong>` : ''}</header>
      ${loading && open ? '<p class="cook-note" role="status">Calculating kitchen rates and upgrade costs…</p>' : ''}
      ${rows.length ? `<div class="cook-kitchen-grid">${rows.map(kitchen => kitchenCard(kitchen, spices)).join('')}</div>` : '<p class="cook-note">Import a save with Cooking data to see your kitchen assignments.</p>'}
      ${selected?.dailyKitchenUpgrades >= 1 ? `<section class="cook-kitchen-daily">
        <header class="cook-kitchen-section-heading"><div><h3>Next daily kitchen upgrades</h3><p>Sapphire Pyramite gives each selected upgrade +1 level at the next reset.</p></div></header>
        ${daily?.length ? `<ul>${daily.map(upgrade => `<li>Kitchen ${upgrade.index + 1} · ${upgrade.name} <strong>${formatNumber(upgrade.level)} → ${formatNumber(upgrade.level + 1)}</strong></li>`).join('')}</ul>`
          : `<p class="cook-note">${daily === null ? 'Kitchen levels are missing from this save.' : 'No eligible upgrades at your saved levels.'}</p>`}
      </section>` : ''}
      <header class="cook-kitchen-section-heading"><div><h3>Spice inventory</h3><p>On-hand spice and pending Breeding claims.${claimDetail}</p></div></header>
      ${knownStock ? `<div class="cook-spice-grid">${spices.map(spice => `<article class="cook-spice-card${spice.locked ? ' cook-kitchen-locked' : ''}">${image(spice.id, 'Spice')}
        <div><h4>${escape(spice.name)}</h4><dl>${fact('On hand', spice.locked ? 'Locked' : formatNumber(spice.quantity))}${fact(claimLabel, formatNumber(claimMultiplier === null ? spice.pending : spice.ready))}</dl></div>
      </article>`).join('')}</div>` : '<p class="cook-note">Spice balances are missing from this save.</p>'}
    </div>`;
  }

  const api = { model, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CookingKitchens = api;
})(typeof window !== 'undefined' ? window : globalThis);
