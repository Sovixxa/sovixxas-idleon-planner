'use strict';
self.window = self;
importScripts('prayer-math-engine.js');

self.onmessage = ({ data: { data, account } }) => {
  try {
    const parsed = PrayerMath.parseData(data, account.charNames, account.companion, account.guildData,
      account.serverVars || {}, account.accountCreateTime, account.tournament);
    const save = parsed.account, lab = save.lab;
    const shop = Number(save.timeAway?.GlobalTime) > 0 && lab?.chips?.length && lab?.jewels?.length
      ? PrayerMath.getChipsAndJewels(save, 3).map((week, i) => ({
        date: week.date.getTime(),
        offers: week.items.map((item, slot) => {
          if (!item) return null;
          const jewel = slot === 2, jewelUnlock = save.accountOptions?.[91];
          return {
            id: item.index, name: item.name, jewel,
            purchased: i === 0 && Array.isArray(lab.currentRotation) ? Number(lab.currentRotation[slot]) === item.index : null,
            owned: jewel ? item.acquired === true : Number.isFinite(item.totalAmount) ? item.totalAmount : null,
            locked: jewel && jewelUnlock != null && Number(jewelUnlock) < 1.5,
            materials: (item.requirements || []).map(material => {
              const { name, rawName, amount } = material;
              const known = rawName?.includes('Spice') ? data.Cooking != null
                : rawName?.includes('CookingM') ? data.Meals != null : data.ChestOrder != null && data.ChestQuantity != null;
              return { name, amount, saved: known ? PrayerMath.getRequirementAmount(name, rawName, save) ?? null : null };
            })
          };
        })
      })) : null;
    const hasPositions = lab?.playersCords?.length && lab.playersCords.every(player => typeof data[`AFKtarget_${player.playerId}`] === 'string');
    self.postMessage({ shop, layout: hasPositions ? {
      players: lab.playersCords.map(({ playerId: id, x, y, lineWidth, labAfk, inTube }) => ({ id, x, y, lineWidth, labAfk, inTube })),
      connected: lab.connectedPlayers.map(({ playerId: id, connectedVia }) => ({ id, connectedVia })),
      bonuses: lab.labBonuses.map(({ index: id, active, unlocked, connectedVia, bonusOn }) => ({ id, active: !!active, unlocked, connectedVia, bonus: bonusOn })),
      jewels: lab.jewels.map(({ index: id, active, connectedVia, bonus, multiplier }) => ({ id, active: !!active, connectedVia, bonus: bonus * multiplier }))
    } : null });
  } catch {
    self.postMessage({ unavailable: true });
  }
};
