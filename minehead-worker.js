'use strict';

self.window = self;
importScripts('prayer-math-engine.js');

const read = value => typeof value === 'string' ? JSON.parse(value) : value;

self.onmessage = ({ data: raw }) => {
  try {
    const data = read(raw.data) || raw;
    const save = { ...data, OptLacc: data.OptLacc ?? data.OptionsListAccount };
    const serverVars = read(raw.serverVars) || {};
    const { account } = PrayerMath.parseData(save, raw.charNames, raw.companion, raw.guildData,
      serverVars, raw.accountCreateTime, raw.tournament);
    const minehead = account?.minehead;
    if (!minehead?.upgrades?.length) throw new Error('Minehead data unavailable');
    self.postMessage({
      minehead,
      researchLevel: account.research?.researchLevel,
      glimboBogoLevel: PrayerMath.getResearchGridBonus(account, 169, 1),
      tunedHP: serverVars.A_MineHP != null && Number.isFinite(Number(serverVars.A_MineHP)),
      tunedCost: serverVars.A_MineCost != null && Number.isFinite(Number(serverVars.A_MineCost))
    });
  } catch {
    self.postMessage({ error: 'Could not calculate Minehead and Glimbo from this save.' });
  }
};
