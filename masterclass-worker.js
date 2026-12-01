self.window = self;
self.localStorage = { getItem() { return null; }, setItem() {} };
importScripts('royal-armory-data.js', 'royal-armory.js', 'masterclass-model.js');

const read = value => typeof value === 'string' ? JSON.parse(value) : value;

function armoryPricing(raw, data) {
  const options = read(data.OptionsListAccount ?? data.OptLacc);
  const research = read(data.Research);
  const royal = read(data.RoyalG);
  const spent = options?.[480];
  const obstructions = research?.[7]?.[9];
  if (spent == null || obstructions == null || royal?.[23]?.[7] == null) return null;
  try {
    if (!self.PrayerMath) importScripts('prayer-math-engine.js');
    const { account } = PrayerMath.parseData({ ...data, OptLacc: data.OptLacc ?? data.OptionsListAccount }, raw.charNames,
      raw.companion, raw.guildData, read(raw.serverVars) || {}, raw.accountCreateTime, raw.tournament);
    const slots = self.ROYAL_ARMORY_CATALOG.slotToId.map(Number);
    const jelly11 = PrayerMath.getJellyReward(account, 11);
    const jelly26 = PrayerMath.getJellyReward(account, 26);
    const legend = PrayerMath.getLegendTalentBonus(account, 23) ?? 0;
    return {
      normal: PrayerMath.getArmoryCostReduction(account, false),
      legend: PrayerMath.getArmoryCostReduction(account, true),
      legendRemaining: Math.max(0, Math.ceil(legend - Number(spent))),
      jelly: slots.map((_, slot) => PrayerMath.getArmorySlotCostMultiplier(slot, slots, jelly11, jelly26))
    };
  } catch { return null; }
}

self.onmessage = ({ data: { key, raw } }) => {
  try {
    const data = read(raw?.data) || raw || {};
    let systems = null;
    let pricing = null;
    if (data[self.MasterclassModel.configs[key].save] != null) {
      if (key === 'royalArmory') pricing = armoryPricing(raw, data);
      else {
        if (!self.BeanValueEngine) importScripts('beanstalk-engine.js');
        systems = self.BeanValueEngine.systems(raw);
      }
    }
    self.postMessage({ model: self.MasterclassModel.snapshot(key, raw, systems, pricing) });
  } catch (error) { self.postMessage({ error: error.message }); }
};
