(function (root) {
  'use strict';

  // The native RANDOlist rows for direct spice recipes and sorted outcome rolls.
  const spiceMeals = [0, 3, 5, 8, 10, 13, 15, 19, 20, 23, 27, 31, 33, 37, 41, 45, 48, 50, 53, 56, 58, 60, 63, 66, 70, 73];
  const outcomeOdds = [1, .20, .10, .05, .02, .01, .004, .001, .0005, .0003];
  const directMeals = new Set(spiceMeals);

  function validSpices(values) {
    const numeric = values.filter(value => typeof value === 'number' || typeof value === 'string' && value.trim()).map(Number);
    return [...new Set(numeric.filter(id => Number.isInteger(id) && id >= 0 && id < spiceMeals.length))]
      .slice(0, 4).sort((a, b) => a - b);
  }

  function mealsFromSpices(selected) {
    const results = new Set(selected.map(id => spiceMeals[id]));
    const sum = selected.reduce((value, id) => value + id, 0);
    const center = sum < 71 ? Math.min(55, sum) : sum < 87 ? Math.min(65, sum - 14) : sum - 22;
    const count = Math.min(selected.length, 3);
    if (center > 0) {
      for (let offset = 0; offset < count; offset++) {
        const meal = Math.min(73, Math.max(0, center + offset - Math.floor((count - 1) / 2)));
        if (!directMeals.has(meal)) results.add(meal);
      }
    }
    return [...results].sort((a, b) => a - b);
  }

  function possibleMeals(spices) {
    return mealsFromSpices(validSpices(spices));
  }

  const data = { spiceMeals, outcomeOdds, validSpices, mealsFromSpices, possibleMeals };
  if (typeof module === 'object') module.exports = data;
  else root.CookingRecipesData = data;
})(typeof window === 'object' ? window : globalThis);
