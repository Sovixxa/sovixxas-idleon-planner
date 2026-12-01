'use strict';

importScripts('prayer-math-engine.js');

self.onmessage = ({ data: raw }) => {
  try {
    const data = typeof raw.data === 'string' ? JSON.parse(raw.data) : raw.data ?? raw;
    const { account } = PrayerMath.parseData(data, raw.charNames, raw.companion, raw.guildData,
      raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
    if (!account?.capeVine?.collectionKnown) throw new Error('Could not read Cape Vine bonuses.');
    self.postMessage({ vine: account.capeVine });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
