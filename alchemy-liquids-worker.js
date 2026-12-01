'use strict';

self.window = self;
importScripts('prayer-math-engine.js', 'alchemy-liquids-model.js');

self.onmessage = ({ data: raw }) => {
  try {
    const data = structuredClone(AlchemyLiquidsModel.rawData(raw));
    for (const key of ['CauldronInfo', 'CauldUpgLVs', 'CauldUpgXPs']) {
      if (typeof data[key] === 'string') data[key] = JSON.parse(data[key]);
    }
    const { account } = PrayerMath.parseData(data, raw.charNames, raw.companion, raw.guildData,
      raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
    const bonuses = PrayerMath.getAlchemyLiquidContext(account);
    if (!bonuses) throw new Error('Alchemy bonuses could not be read.');
    self.postMessage({ liquids: AlchemyLiquidsModel.model(raw, bonuses) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
