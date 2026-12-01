(function (root) {
  'use strict';

  const liquids = [
    { name: 'Water Drops', required: 0 },
    { name: 'Liquid N₂', required: 20 },
    { name: 'Trench H₂O', required: 35 },
    { name: 'Toxic Hg', required: 80, rateRequired: 120 }
  ];
  const coinCaps = { regen: 100, capacity: 80 };

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  function num(value) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function positive(value) {
    const number = num(value);
    return number !== null && number >= 0 ? number : null;
  }

  function rawData(raw) {
    return read(raw?.data) || raw || {};
  }

  function coinUpgrade(kind, level) {
    const max = coinCaps[kind];
    if (level === null) return { level, max, cost: null };
    if (level >= max) return { level, max, cost: null };
    const [base, growth, decay] = kind === 'regen' ? [2500, 1.19, .135] : [3500, 1.2, .13];
    return { level, max, cost: Math.round(base * (growth - decay * level / (100 + level)) ** level) };
  }

  function decant(level, progress) {
    const required = level === null ? null : Math.floor(1.6 + (1.25 * (level + 1)) ** 1.8);
    return { level, progress, required };
  }

  function capacityEffects(id, record, bonuses, rosterTotal, bleach, dragonic) {
    const additive = [
      ['Base', 10], ['Decant capacity', Math.round(record.decant.capacity.level)],
      ['Coin capacity', record.coins.capacity.level], ['Vials', bonuses.capacityVials[id] || 0],
      ['Da Daily Drip', bonuses.drip * (rosterTotal / 25) ** .3],
      ['Stamps', bonuses.capacityStamp], ['Arcade', Math.ceil(bonuses.arcade)]
    ];
    const capUpgrade = bleach && dragonic ? 2 + bonuses.saltLick / 100 : bleach ? .5 + bonuses.saltLick / 100 : Number(dragonic);
    const percentages = [
      ['Cauldron upgrades', capUpgrade * 100],
      ['Meals', bonuses.meals[id < 2 ? 0 : 1]],
      ['Alchemy mastery', 5 * bonuses.mastery]
    ];
    const base = additive.reduce((sum, [, value]) => sum + value, 0);
    const multiplier = 1 + percentages.reduce((sum, [, value]) => sum + value, 0) / 100;
    return { value: base * multiplier * bonuses.viaduct, additive, percentages, lab: bonuses.viaduct };
  }

  function rateEffects(record, bonuses, level, bleach, dragonic) {
    const upgradeActive = !record.rateRequired || level >= record.rateRequired;
    const first = [
      ['Decant rate', upgradeActive ? Math.round(2 * record.decant.regen.level) : 0],
      ['Coin regeneration', upgradeActive ? 400 * record.coins.regen.level / (100 + record.coins.regen.level) : 0],
      ['Vials', bonuses.rateVial]
    ];
    const second = [
      ['Assigned characters', record.workers.reduce((sum, worker) => sum + worker.rateBonus, 0)], ['Stamps', bonuses.rateStamp],
      ['Salt Lick', bonuses.saltLick], ['Peculiar Vial sigil', bonuses.sigil], ['Upgrade Vault', bonuses.vault]
    ];
    const factors = [
      ['Cauldron upgrades', bleach ? (dragonic ? 1.5 * 1.3 : 1.5) : 1],
      ['Viaduct of the Gods', 1 - 7.5 * (bonuses.viaduct - 1) / 100], ['Weekly vote', 1 + bonuses.vote / 100]
    ];
    const pool = rows => 1 + rows.reduce((sum, [, value]) => sum + value, 0) / 100;
    return { value: factors.reduce((result, [, value]) => result * value, pool(first) * pool(second)), first, second, factors };
  }

  function model(raw = {}, bonuses = null) {
    const data = rawData(raw);
    const alchemy = read(data.CauldronInfo);
    const rows = read(alchemy?.[8]);
    const savedLevels = read(data.CauldUpgLVs);
    const savedProgress = read(data.CauldUpgXPs);
    const shop = read(read(data.CauldronP2W)?.[1]);
    const jobs = read(data.CauldronJobs1);
    const gemShop = read(data.GemItemsPurchased);
    const options = read(data.OptionsListAccount ?? data.OptLacc);
    const names = Array.isArray(raw.charNames) ? raw.charNames : [];
    const ids = new Set(Object.keys(data).filter(key => /^Lv0_\d+$/.test(key)).map(key => Number(key.slice(4))));
    names.forEach((_, id) => ids.add(id));
    const roster = [...ids].sort((a, b) => a - b).map(id => ({
      id, name: String(names[id] || `Character ${id + 1}`), level: positive(read(data[`Lv0_${id}`])?.[5]), job: num(jobs?.[id])
    }));
    const completeRoster = roster.length > 0 && roster.every(character => character.level !== null);
    const knownLevels = roster.flatMap(character => character.level === null ? [] : [character.level]);
    const highest = knownLevels.length ? Math.max(...knownLevels) : null;
    const total = knownLevels.reduce((sum, level) => sum + level, 0);
    return liquids.map((info, id) => {
      const saved = num(read(alchemy?.[6])?.[id]);
      const balance = saved !== null && saved >= 0 ? saved : null;
      const unlocked = highest !== null && highest >= info.required || balance !== null
        ? true : completeRoster || saved === -1 ? false : null;
      const upgrades = read(rows?.[4 + id]);
      const getDecant = offset => {
        const index = 18 + id * 4 + offset;
        const row = read(upgrades?.[2 + offset]);
        return decant(positive(savedLevels?.[index] ?? row?.[1]), positive(savedProgress?.[index] ?? row?.[0]));
      };
      const workers = roster.filter(character => character.job === id + 4).map(character => ({
        ...character, rateBonus: character.level === null ? null : (2 * (character.level + 2)) ** .65
      }));
      const record = {
        id, ...info, balance, unlocked, workers, jobsKnown: roster.length > 0 && roster.every(character => character.job !== null),
        decant: { capacity: getDecant(0), regen: getDecant(1) },
        coins: { capacity: coinUpgrade('capacity', positive(shop?.[id * 2 + 1])), regen: coinUpgrade('regen', positive(shop?.[id * 2])) }
      };
      const bleach = positive(gemShop?.[106]);
      const dragonic = positive(options?.[123]);
      const upgradesKnown = bleach !== null && dragonic !== null;
      const ready = unlocked && completeRoster && bonuses && upgradesKnown;
      const cap = ready && record.decant.capacity.level !== null && record.coins.capacity.level !== null
        ? capacityEffects(id, record, bonuses, total, bleach > id, dragonic > id) : null;
      const rateUpgradesApply = !info.rateRequired || highest >= info.rateRequired;
      const rate = ready && record.jobsKnown && (!rateUpgradesApply || record.decant.regen.level !== null && record.coins.regen.level !== null)
        ? rateEffects(record, bonuses, highest, bleach > id, dragonic > id) : null;
      let hours = null;
      if (balance !== null && cap && rate?.value > 0) {
        const missing = cap.value - balance;
        hours = missing <= 2 * Number.EPSILON * Math.max(1, cap.value) ? 0 : missing / rate.value;
      }
      return { ...record, cap, rate, hours, bleach: bleach === null ? null : bleach > id, dragonic: dragonic === null ? null : dragonic > id };
    });
  }

  const api = { model, rawData };
  if (typeof module === 'object') module.exports = api;
  else root.AlchemyLiquidsModel = api;
})(globalThis);
