import { tryToParse } from '@utility/helpers';
import { items } from '@website-data';
import { isCompanionBonusActive } from '@parsers/misc';
import { getHatRackBonus } from '@parsers/world-3/hatRack';

export const getCapeVine = (idleonData: any, account: any) => {
  const savedCapes = tryToParse(idleonData?.Spelunk)?.[54];
  const collectionKnown = Array.isArray(savedCapes);
  const capes = collectionKnown ? savedCapes : [];
  const bundles = tryToParse(idleonData?.BundlesReceived) ?? {};
  const options = account?.accountOptions ?? tryToParse(idleonData?.OptionsListAccount);
  const savedLevel = options?.[669];
  const goldenVineLevel = savedLevel != null && savedLevel !== '' && Number.isFinite(Number(savedLevel))
    ? Number(savedLevel) : null;
  const goldenVines = Math.round(1 + (goldenVineLevel ?? 0)
    + 3 * (Number(bundles.ban_o) === 1 ? 1 : 0));
  const companion = isCompanionBonusActive(account, 105) ? account?.companions?.list?.[105]?.bonus ?? 0 : 0;
  const multiplier = 1 + (capes.length + companion) / 100;
  const bonuses: Record<string, number> = {};
  const deposits: { id: string, golden: boolean, multiplier: number }[] = [];
  capes.forEach((id: string, index: number) => {
    if (typeof id !== 'string') return;
    const golden = index < goldenVines;
    const multi = multiplier * (golden ? 1 : .25);
    deposits.push({ id, golden, multiplier: multi });
    const item = items[id];
    if (item?.typeGen !== 'aCape') return;
    for (const slot of [1, 2]) {
      const stat = item[`UQ${slot}txt`];
      if (stat && stat !== '0') bonuses[stat] = (bonuses[stat] ?? 0) + multi * Number(item[`UQ${slot}val`] || 0);
    }
    // InitializeCapeBonuses reads PremHatBonTOT for each base-stat assignment,
    // rather than accumulating CapeVineBonTOT. Preserve that client behavior.
    for (const stat of ['Weapon_Power', 'STR', 'AGI', 'WIS', 'LUK', 'Defence']) {
      bonuses[stat] = getHatRackBonus(account, stat) + multi * Number(item[stat] || 0);
    }
  });
  return { bonuses, multiplier, goldenVines, goldenVineLevel, collectionKnown, deposits };
};

export const getCapeVineBonus = (account: any, stat: string) => account?.capeVine?.bonuses?.[stat] ?? 0;
