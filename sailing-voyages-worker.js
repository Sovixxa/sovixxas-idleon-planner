'use strict';
importScripts('prayer-math-engine.js');

self.onmessage = ({ data: raw }) => {
  try {
    const data = structuredClone(typeof raw.data === 'string' ? JSON.parse(raw.data) : raw.data || raw);
    const names = raw.charNames;
    if (!data.Sailing || !data.Boats || !data.Captains || !Array.isArray(names) || !names.length) {
      self.postMessage({ result: null });
      return;
    }
    if (!data.OptLacc) data.OptLacc = data.OptionsListAccount;
    const { account, characters } = PrayerMath.parseData(data, names, raw.companion, raw.guildData, raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
    self.postMessage({ result: PrayerMath.getSailingVoyages(data, account, characters) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
