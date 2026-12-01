(function (root) {
  'use strict';

  const weekSeconds = 604800;
  const skillSlots = { 0: 1, 1: 4, 2: 3, 3: 9, 4: 5, 5: 6, 6: 7, 7: 10, 8: 12, 9: 14, 18: 0, 24: 8 };
  const read = value => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  };
  const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value)) ? Number(value) : null;
  const natural = value => {
    const result = number(value);
    return Number.isInteger(result) && result >= 0 ? result : null;
  };

  function model(raw, math, now = Date.now()) {
    const save = read(raw?.data) || raw || {};
    const savedOptions = read(save.OptionsListAccount ?? save.OptLacc);
    const options = savedOptions?.h || savedOptions;
    const boss = read(save.WeeklyBoss);
    const flags = boss?.h || boss;
    const time = read(save.TimeAway);
    const timeSeconds = number(time?.GlobalTime ?? time?.h?.GlobalTime);
    const savedWeek = natural(options?.[191]);
    const timestampWeek = timeSeconds > 0 ? Math.floor(timeSeconds / weekSeconds + (number(flags?.testinglmao) ?? 0)) : null;
    const currentWeek = Math.floor(now / 1000 / weekSeconds);
    const week = timestampWeek ?? (savedWeek > 0 ? savedWeek : currentWeek);
    const sameWeek = savedWeek === week && savedWeek > 0;
    const trophyBalance = natural(options?.[188]);
    const turn = sameWeek ? number(options?.[185]) : null;
    const damage = sameWeek ? number(options?.[186]) : null;
    const skulls = sameWeek ? natural(options?.[187]) : null;
    const best = sameWeek ? natural(options?.[189]) : null;
    const attempt = sameWeek ? natural(options?.[190]) : null;
    const names = Array.isArray(raw?.charNames) ? raw.charNames : [];
    const rosterSize = names.length || Math.max(0, ...Object.keys(save).map(key => /^Lv0_(\d+)$/.test(key) ? Number(key.slice(4)) + 1 : 0));
    const levels = Array.from({ length: Math.min(rosterSize, 15) }, (_, index) => read(save[`Lv0_${index}`]));
    const unlocked = levels.some(row => number(row?.[0]) >= 60) ? true : levels.length > 0 && levels.every(row => number(row?.[0]) !== null) ? false : null;
    let parsed;
    function taskValue(index, taskId) {
      if (Object.hasOwn(skillSlots, taskId)) return number(levels[index]?.[skillSlots[taskId]]);
      if (!math.parseData || names.length === 0 || !save[`CharacterClass_${index}`]) return null;
      if (parsed === undefined) {
        try {
          parsed = math.parseData(structuredClone(save), names, raw.companion, raw.guildData, raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
        } catch { parsed = null; }
      }
      const position = parsed?.characters?.findIndex(character => character.playerId === index);
      try {
        return position >= 0 ? number(math.getWeeklyBossTaskQuantity(position, taskId, parsed.account, parsed.characters)) : null;
      } catch { return null; }
    }
    const forWeek = (id, count) => math.getWeeklyBoss({ timeAway: { GlobalTime: id * weekSeconds } }, count);
    const currentRotations = forWeek(currentWeek, 4);
    // Keep the save's fight alongside the current rotation, even when the save is old.
    const choices = week === currentWeek ? currentRotations : [...forWeek(week, 1), ...currentRotations];
    const rotations = choices.map((rotation, offset) => ({
      ...rotation,
      current: Number(rotation.date) === currentWeek * weekSeconds * 1000,
      hp: offset === 0 && skulls !== null ? rotation.baseHp * rotation.hpGrowth ** skulls : rotation.baseHp,
      tacticRows: rotation.triplets.map(({ actions, task }, index) => {
        const amount = index < levels.length ? taskValue(index, task.taskIndex) : null;
        const power = amount === null ? null : Math.max(0, amount / Math.max(1, amount + task.x1));
        return { index, name: names[index] || (index < rosterSize ? `Character ${index + 1}` : ''), statText: task.statText, amount, power,
          actions: actions.map(action => ({ ...action, base: power === null ? null : Math.floor(power ** action.x1 * action.x2) })) };
      }),
      offers: rotation.shopItems.map((item, index) => {
        const type = index < 2 ? 'Theme' : 'Item';
        const owned = type === 'Theme' && flags && typeof flags === 'object' ? Number(flags[`UI_${item.rawName.slice(-1)}`]) === 1 : null;
        return { ...item, type, owned, short: trophyBalance === null ? null : Math.max(0, item.x1 - trophyBalance) };
      })
    }));
    return { week, savedWeek, sameWeek, snapshot: timestampWeek !== null || savedWeek > 0, trophyBalance, turn, damage, skulls, best, attempt, unlocked, rotations };
  }

  const api = { model, weekSeconds };
  if (typeof module === 'object') module.exports = api;
  else root.WeeklyBossesModel = api;
})(globalThis);
