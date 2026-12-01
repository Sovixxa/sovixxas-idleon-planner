'use strict';
self.window = self;
importScripts('prayer-math-engine.js');

function parse(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}
const numeric = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

function breeding(data, raw) {
  const saved = parse(data.Breeding);
  const options = parse(data.OptionsListAccount ?? data.OptLacc);
  const merits = parse(parse(data.Tasks)?.[2] ?? data.TaskZZ2);
  const eggs = Array.isArray(saved?.[0]) ? saved[0].map(numeric) : [];
  const capacity = PrayerMath.getEggCapacity(saved, parse(data.GemItemsPurchased), merits);
  const elapsed = numeric(options?.[87]);
  let interval = null;
  if (Array.isArray(raw.charNames) && raw.charNames.length && data.Lab != null) {
    try { interval = PrayerMath.getEggIncubationSeconds(decode(data, raw).account); } catch {}
  }
  return { eggs, capacity, elapsed, interval };
}

function decode(data, raw) {
  return PrayerMath.parseData(data, raw.charNames, raw.companion, raw.guildData,
    raw.serverVars || {}, raw.accountCreateTime, raw.tournament);
}

self.onmessage = ({ data: { kind, data, raw } }) => {
  try {
    if (kind === 'breeding') {
      self.postMessage({ eggs: breeding(data, raw) });
    } else if (kind === 'farming' && Array.isArray(raw.charNames) && raw.charNames.length) {
      const parsed = decode(data, raw);
      // The first decoder pass builds Farming before Emperor is initialized.
      const farm = PrayerMath.getFarming(data, parsed.account, parsed.characters);
      self.postMessage({ prices: farm.market?.map(row => Number.isFinite(row.cost) ? row.cost : null) });
    } else if (kind === 'sneaking' && Array.isArray(raw.charNames) && raw.charNames.length) {
      const parsed = decode(data, raw);
      self.postMessage({ sneaking: PrayerMath.getSneakingSnapshot(parsed.characters, parsed.account) });
    } else {
      self.postMessage({});
    }
  } catch {
    self.postMessage({});
  }
};
