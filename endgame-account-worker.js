'use strict';

self.window = self;
importScripts('prayer-math-engine.js');

const read = value => typeof value === 'string' ? JSON.parse(value) : value;
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;

function galleryData(account, characters) {
  if (!account?.gallery?.rawSpelunk) return null;
  function totals(source) {
    if (!source || !Number.isFinite(source.bonusMulti)) return null;
    const stats = new Map();
    for (const [index, entries] of [source.trophyBonuses, source.nametagBonuses].entries()) {
      for (const { name, value } of entries || []) {
        if (!name || !Number.isFinite(value) || value === 0) continue;
        const row = stats.get(name) || [0, 0];
        row[index] += value;
        stats.set(name, row);
      }
    }
    return { multiplier: source.bonusMulti, stats: [...stats].map(([name, [trophy, nametag]]) => ({ name, trophy, nametag, total: trophy + nametag })).sort((a, b) => b.total - a.total) };
  }
  const data = account.gallery;
  const podiums = Array.from({ length: data.podiumsOwned }, (_, i) => i < data.lv4PodiumsOwned ? 4
    : i < data.lv4PodiumsOwned + data.lv3PodiumsOwned ? 3
    : i < data.lv4PodiumsOwned + data.lv3PodiumsOwned + data.lv2PodiumsOwned ? 2 : 1);
  return { podiums, profiles: [
    { id: 'account', name: 'Account', ...totals(data) },
    ...characters.map(character => ({ id: String(character.playerId), name: character.name,
      locked: character.galleryUnlocked === false, ...totals(character.gallery) }))
  ] };
}

function buttonData(account, characters, task) {
  const characterTasks = [0, 1, 2, 3, 15, 16, 47, 49];
  function characterValue(character) {
    try { return finite(PrayerMath.getCharacterTaskProgress(task, character, account, characters)); } catch { return null; }
  }
  const result = { account: {}, characters: {} };
  if (characterTasks.includes(task)) {
    for (const character of characters) result.characters[character.playerId] = { [task]: characterValue(character) };
  } else if ([21, 26, 29, 41, 44, 45].includes(task)) {
    const current = account.button?.currentTask;
    if (current?.index === task && current.progress > 0) result.account[task] = finite(current.progress);
  }
  return result;
}

self.onmessage = ({ data: { raw, kind, task } }) => {
  try {
    const data = read(raw.data) || raw;
    const { account, characters } = PrayerMath.parseData({ ...data, OptLacc: data.OptLacc ?? data.OptionsListAccount }, raw.charNames,
      raw.companion, raw.guildData, read(raw.serverVars) || {}, raw.accountCreateTime, raw.tournament);
    self.postMessage({ result: kind === 'gallery' ? galleryData(account, characters || []) : buttonData(account, characters || [], task) });
  } catch {
    self.postMessage({ error: 'Could not calculate bonuses from this save.' });
  }
};
