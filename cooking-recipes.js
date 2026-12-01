(function (root) {
  'use strict';

  const data = typeof module === 'object' ? require('./cooking-recipes-data.js') : root.CookingRecipesData;
  const { spiceMeals, outcomeOdds, validSpices, mealsFromSpices, possibleMeals } = data;
  const settings = new WeakMap();
  const pageSize = 6;
  let variants;

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function number(value) {
    return (typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value))
      ? Number(value) : null;
  }

  function recipeVariants(meal) {
    if (!variants) {
      variants = Array.from({ length: 74 }, () => []);
      function add(picked = [], from = 0) {
        for (let id = from; id < spiceMeals.length; id++) {
          const spices = [...picked, id];
          const meals = mealsFromSpices(spices);
          const variant = { spices, meals, key: spices.join(',') };
          for (const meal of meals) variants[meal].push(variant);
          if (spices.length < 4) add(spices, id + 1);
        }
      }
      add();
    }
    return variants[meal] || [];
  }

  function fireProgress(meals, mealCatalog, progress) {
    if (!meals.length) return null;
    const finalMeal = meals.at(-1);
    const base = 2 * Number(mealCatalog[Math.min(66, finalMeal)]?.[1]) * 25 ** Math.max(0, finalMeal - 66);
    if (!(base > 0)) return null;
    if (progress === null) return { base, level: null, remaining: null };
    let threshold = base;
    let level = 0;
    while (level < 100 && progress >= threshold) {
      level++;
      threshold *= 3;
    }
    return { base, level, remaining: level < 100 ? threshold - progress : null };
  }

  function recipeOdds(meals, levels, luck, fireLevel) {
    if (!meals.length || luck === null || fireLevel === null || fireLevel < 1 || meals.some(id => levels[id] == null)) return null;
    let undecided = 1;
    const chances = new Map();
    for (let index = meals.length - 1; index >= 0; index--) {
      const meal = meals[index];
      const probability = levels[meal] <= 0 ? outcomeOdds[index] * luck * 1.5 ** fireLevel : outcomeOdds[index];
      const chance = Math.min(1, probability);
      chances.set(meal, undecided * chance);
      undecided *= 1 - chance;
    }
    return chances;
  }

  function saveModel(raw, fallback = {}) {
    const saved = read(raw?.data) || raw || {};
    const meals = read(saved.Meals ?? fallback.Meals);
    const rawStock = read(meals?.[3]);
    const rawLevels = read(meals?.[0]);
    const stock = Array.from({ length: spiceMeals.length }, (_, id) => number(rawStock?.[id]));
    const levels = Array.from({ length: 74 }, (_, id) => number(rawLevels?.[id]));
    const kitchens = [];
    const rows = read(saved.Cooking ?? fallback.Cooking);
    if (Array.isArray(rows)) rows.forEach((entry, index) => {
      const row = read(entry);
      if (!Array.isArray(row)) return;
      const status = number(row?.[0]);
      if (!(status > 0)) return;
      const spices = validSpices(row.slice(2, 6));
      const luckLevel = number(row[8]);
      kitchens.push({ index, status, spices, progress: status === 3 ? number(row[10]) : null,
        luck: luckLevel !== null && luckLevel >= 0 ? 1 + (5 * luckLevel) ** .85 / 100 : null });
    });
    return { stock, levels, kitchens };
  }

  const escape = value => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const formatValue = value => Number.isFinite(value) ? (Math.abs(value) >= 1e12 ? value.toExponential(3) : format.format(value)) : 'Unavailable';
  const formatChance = value => value > 0 && value < .0001 ? '<0.01%' : `${format.format(100 * value)}%`;
  const spiceName = id => root.BREEDING_TERRITORIES?.[id] || `Spice ${id + 1}`;
  const mealName = (catalog, id) => String(catalog[id]?.[0] || `Meal ${id + 1}`).replaceAll('_', ' ');
  const isKnown = row => row.some(value => value !== null);
  const mealStatus = level => level === null ? 'Unknown' : level > 0 ? 'Discovered' : 'Undiscovered';
  const spiceStatus = stock => stock === null ? 'Unknown' : stock < 0 ? 'Locked' : `${formatValue(stock)} in stock`;
  const available = (spice, stock) => stock[spice] !== null && stock[spice] >= 0;

  function render(host, raw = {}, fallback = {}, context = {}) {
    const catalog = root.WORLD4_CATALOG.MealINFO;
    const { stock, levels, kitchens } = saveModel(raw, fallback);
    const stockKnown = isKnown(stock);
    const levelsKnown = isKnown(levels);
    let state = settings.get(raw);
    if (!state) {
      const kitchen = kitchens.find(kitchen => kitchen.status === 3) || kitchens[0];
      const firstMissing = levels.findIndex(level => level === 0);
      state = { kitchen: kitchen?.index ?? null, spices: kitchen?.status === 3 ? kitchen.spices : [0],
        meal: firstMissing < 0 ? 0 : firstMissing, page: 0, availableOnly: false };
      settings.set(raw, state);
    }
    let rankedMeal, candidates;

    function update(focusSelector) {
      const kitchen = kitchens.find(kitchen => kitchen.index === state.kitchen);
      const rate = context.selected?.kitchenStats?.find(stats => stats.index === state.kitchen)?.fireSpeed;
      const meals = possibleMeals(state.spices);
      const usingSaved = kitchen?.status === 3 && state.spices.join(',') === kitchen.spices.join(',');
      const progress = usingSaved ? kitchen.progress : 0;
      const fire = fireProgress(meals, catalog, progress);
      const rollLevel = fire?.level === null ? null : Math.max(1, fire?.level || 0);
      const chances = recipeOdds(meals, levels, kitchen?.luck ?? null, rollLevel);
      const newChance = chances ? meals.filter(id => levels[id] <= 0).reduce((sum, id) => sum + chances.get(id), 0) : null;
      if (rankedMeal !== state.meal) {
        rankedMeal = state.meal;
        candidates = recipeVariants(state.meal).map(variant => ({ ...variant,
          missing: variant.spices.filter(spice => !available(spice, stock)).length }))
          .sort((a, b) => a.missing - b.missing || a.spices.length - b.spices.length || a.meals.at(-1) - b.meals.at(-1));
      }
      const unlocked = candidates.filter(variant => !variant.missing);
      const shown = state.availableOnly ? unlocked : candidates;
      const pages = Math.max(1, Math.ceil(shown.length / pageSize));
      state.page = Math.min(state.page, pages - 1);
      const page = shown.slice(state.page * pageSize, (state.page + 1) * pageSize);
      const spiceIcon = id => `<img src="assets/CookingSpice${id}.png" alt="" width="24" height="24" loading="lazy">`;
      host.innerHTML = `<section class="cook-recipes">
        <p class="cook-recipes-summary">${levelsKnown ? `${levels.filter(level => level > 0).length}/${catalog.length} recipes discovered` : `${catalog.length} recipes`} · ${stockKnown ? `${stock.filter(value => value !== null && value >= 0).length}/${stock.length} spices unlocked` : `${stock.length} spices`}</p>
        <div class="cook-recipes-panels">
          <section class="cook-recipes-panel" aria-labelledby="cookRecipeFindTitle">
            <h3 id="cookRecipeFindTitle">Find a recipe</h3>
            <div class="cook-recipes-controls"><label>Meal<select id="cookRecipeMeal">${catalog.map((_, id) => `<option value="${id}" ${state.meal === id ? 'selected' : ''}>${escape(mealName(catalog, id))}${levelsKnown ? ` · ${mealStatus(levels[id])}` : ''}</option>`).join('')}</select></label>
              ${stockKnown ? `<label class="cook-recipes-check"><input type="checkbox" id="cookRecipeAvailable" ${state.availableOnly ? 'checked' : ''}>Unlocked spices only</label>` : ''}
            </div>
            <p class="cook-recipes-count" role="status">${format.format(shown.length)} ${shown.length === 1 ? 'combination' : 'combinations'}${stockKnown && !state.availableOnly ? ` · ${format.format(unlocked.length)} use unlocked spices` : ''}</p>
            <div class="cook-recipe-variants">${page.map(variant => `<button type="button" class="cook-recipe-variant" data-combination="${variant.key}" aria-pressed="${state.spices.join(',') === variant.key}">
              <span>${variant.spices.map(id => `<span class="cook-recipe-ingredient${stock[id] !== null && stock[id] < 0 ? ' is-locked' : ''}">${spiceIcon(id)}${escape(spiceName(id))}</span>`).join('')}</span>
              ${stockKnown ? `<small>${variant.missing ? `${variant.missing} ${variant.missing === 1 ? 'spice unavailable' : 'spices unavailable'}` : 'Spices unlocked'}</small>` : ''}
            </button>`).join('')}</div>
            ${shown.length ? '' : '<p>None of your unlocked spice combinations can discover this meal.</p>'}
            ${pages > 1 ? `<nav class="cook-recipes-pages" aria-label="Recipe combination pages"><button type="button" data-recipe-page="-1" ${state.page === 0 ? 'disabled' : ''}>Previous</button><span>${format.format(state.page + 1)} / ${format.format(pages)}</span><button type="button" data-recipe-page="1" ${state.page === pages - 1 ? 'disabled' : ''}>Next</button></nav>` : ''}
          </section>
          <section class="cook-recipes-panel" aria-labelledby="cookRecipePickerTitle">
            <h3 id="cookRecipePickerTitle">Recipe preview</h3>
            ${kitchens.length ? `<div class="cook-recipes-controls"><label>Kitchen<select id="cookRecipeKitchen">${kitchens.map(row => `<option value="${row.index}" ${row.index === state.kitchen ? 'selected' : ''}>Kitchen ${row.index + 1}${row.status === 3 ? ' · Discovering' : ''}</option>`).join('')}</select></label>${kitchen?.status === 3 ? '<button type="button" id="cookRecipeUseSaved">Use saved spices</button>' : ''}</div>` : '<p>Import kitchen data to calculate recipe chances and fire time.</p>'}
            <p>${state.spices.length ? state.spices.map(id => escape(spiceName(id))).join(' · ') : 'Choose up to four distinct spices.'}</p>
            ${fire ? `<dl class="cook-recipe-stats"><div><dt>${usingSaved ? 'Saved fire level' : 'Fire work for level 1'}</dt><dd>${usingSaved ? formatValue(fire.level) : formatValue(fire.base)}</dd></div>
              ${usingSaved ? `<div><dt>Saved fire work</dt><dd>${formatValue(progress)}</dd></div>` : ''}
              ${fire.remaining !== null && rate > 0 ? `<div><dt>Time to fire level ${fire.level + 1}</dt><dd>${formatTime(fire.remaining / rate)}</dd></div>` : ''}</dl>` : ''}
            ${chances ? `<p><strong>${escape(formatChance(newChance))}</strong> chance of a new recipe at fire level ${rollLevel}. Higher meals roll first.</p>` : ''}
            <div class="cook-recipe-outcomes">${meals.map(id => `<button type="button" data-recipe-outcome="${id}" aria-haspopup="dialog"><img src="assets/CookingM${id}.png" alt="" width="26" height="26"><span><strong>${escape(mealName(catalog, id))}</strong><small>${mealStatus(levels[id])}</small></span>${chances ? `<b>${escape(formatChance(chances.get(id)))}</b>` : ''}</button>`).join('')}</div>
            <section id="cookRecipeOutcome" class="connected-popup cook-recipe-popup" role="dialog" aria-labelledby="cookRecipeOutcomeTitle" popover="auto"><button type="button" class="secondary" aria-label="Close recipe details" popovertarget="cookRecipeOutcome" popovertargetaction="hide">×</button><h3 id="cookRecipeOutcomeTitle"></h3><div id="cookRecipeOutcomeBody"></div></section>
          </section>
        </div>
        <section class="cook-recipes-panel cook-recipe-spices" aria-labelledby="cookRecipeSpiceTitle">
          <div class="cook-recipes-spice-head"><h3 id="cookRecipeSpiceTitle">Spices</h3><span>${state.spices.length}/4 selected</span><button type="button" id="cookRecipeClear" ${state.spices.length ? '' : 'disabled'}>Clear selection</button></div>
          <div class="cook-recipe-spice-grid">${stock.map((amount, id) => `<button type="button" class="cook-recipe-spice${amount !== null && amount < 0 ? ' is-locked' : ''}" data-spice="${id}" aria-pressed="${state.spices.includes(id)}" ${state.spices.length === 4 && !state.spices.includes(id) ? 'disabled' : ''}>${spiceIcon(id)}<span><strong>${escape(spiceName(id))}</strong><small>${spiceStatus(amount)}</small></span></button>`).join('')}</div>
        </section>
      </section>`;

      function on(selector, event, change) {
        host.querySelector(selector)?.addEventListener(event, input => {
          change(input.currentTarget);
          update(selector);
        });
      }
      on('#cookRecipeMeal', 'change', select => { state.meal = Number(select.value); state.page = 0; });
      on('#cookRecipeAvailable', 'change', checkbox => { state.availableOnly = checkbox.checked; state.page = 0; });
      on('#cookRecipeKitchen', 'change', select => { state.kitchen = Number(select.value); });
      on('#cookRecipeUseSaved', 'click', () => { state.spices = kitchen.spices; });
      on('#cookRecipeClear', 'click', () => { state.spices = []; });
      for (const step of [-1, 1]) on(`[data-recipe-page="${step}"]`, 'click', () => { state.page += step; });
      for (const variant of page) on(`[data-combination="${variant.key}"]`, 'click', () => { state.spices = variant.spices; });
      stock.forEach((_, id) => on(`[data-spice="${id}"]`, 'click', () => {
        state.spices = state.spices.includes(id) ? state.spices.filter(spice => spice !== id) : validSpices([...state.spices, id]);
      }));

      const popup = host.querySelector('#cookRecipeOutcome');
      for (const button of host.querySelectorAll('[data-recipe-outcome]')) button.addEventListener('click', () => {
        const id = Number(button.dataset.recipeOutcome);
        popup.querySelector('h3').textContent = mealName(catalog, id);
        const level = levels[id];
        popup.querySelector('#cookRecipeOutcomeBody').innerHTML = `<p>${mealStatus(level)}${level > 0 ? ` · Lv. ${formatValue(level)}` : ''}</p><p>${escape(String(catalog[id][3]).replaceAll('_', ' ').replace('{', formatValue(Number(catalog[id][2]))))} per meal level</p>${chances ? `<p>${escape(formatChance(chances.get(id)))} chance at fire level ${rollLevel}</p>` : ''}`;
        popup.showPopover({ source: button });
      });
      if (focusSelector) host.querySelector(focusSelector)?.focus({ preventScroll: true });
    }

    update();
  }

  function formatTime(hours) {
    if (hours > 48) return `${formatValue(hours / 24)} days`;
    if (hours >= 1) return `${formatValue(hours)} hr`;
    if (hours >= 1 / 60) return `${formatValue(hours * 60)} min`;
    return `${Math.max(1, Math.ceil(hours * 3600))} sec`;
  }

  const api = { possibleMeals, recipeVariants, fireProgress, recipeOdds, saveModel, render };
  if (typeof module === 'object') module.exports = api;
  else root.CookingRecipes = api;
})(typeof window === 'object' ? window : globalThis);
