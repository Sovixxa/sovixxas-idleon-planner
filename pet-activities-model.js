(function (root) {
  'use strict';

  function read(value) {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  }

  const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) && Number.isFinite(Number(value)) ? Number(value) : null;
  const map = value => {
    const decoded = read(value);
    return decoded?.h || decoded;
  };

  function model(raw = {}, getTournament) {
    const data = map(raw.data) || raw;
    const options = map(data.OptionsListAccount ?? data.OptLacc) || [];
    const companion = map(raw.companion ?? data.companion ?? data.Companion);
    const tournament = map(raw.tournament ?? data.tournament);
    const global = map(tournament?.global);
    const user = map(tournament?.user);
    const match = map(tournament?.match);
    const leaderboard = read(tournament?.leaderboard);
    const crystals = number(companion?.s);
    const normalized = {
      global: { ...global, B: Array.isArray(global?.B) ? global.B : [] },
      user,
      match: { d: Array.isArray(match?.d) ? match.d : [] },
      leaderboard: Array.isArray(leaderboard) ? leaderboard.filter(row => typeof row === 'string') : []
    };
    const tournamentResult = getTournament({}, { accountOptions: options, companions: { petCrystals: crystals } }, normalized);
    const tournamentDay = number(global?.T ?? options[496]);
    const tournamentRegistration = number(options[511]);
    const raidDay = number(global?.RD);
    const raidRegistration = number(options[611]);
    const raidClosed = typeof global?.RC === 'boolean' ? global.RC : null;
    const rewards = (Array.isArray(global?.RR) ? global.RR : []).map((group, index) => ({
      difficulty: index + 1,
      rewards: typeof group === 'string' && group ? group.split(';').flatMap(entry => {
        const [id, denominator] = entry.split(',').map(number);
        return Number.isInteger(id) && id >= 0 && denominator > 0 ? [{ id, denominator }] : [];
      }) : []
    }));
    return {
      savedAt: number(map(data.TimeAway)?.GlobalTime),
      tournament: {
        day: tournamentDay > 0 ? tournamentDay : null,
        division: number(options[495]) !== null ? tournamentResult.divisionName : null,
        rank: number(user?.r),
        entered: tournamentDay > 0 && tournamentRegistration !== null ? tournamentRegistration > tournamentDay : null,
        matches: tournamentResult.matches,
        leaderboard: tournamentResult.leaderboard
      },
      shop: { day: number(global?.S), crystals, offers: tournamentResult.petMart.offers, plusOffers: tournamentResult.petMart.plusOffers },
      raid: {
        day: raidDay > 0 ? raidDay : null,
        entered: raidDay > 0 && raidRegistration !== null ? raidRegistration > raidDay : null,
        closed: raidClosed,
        rewards
      }
    };
  }

  const api = { model };
  if (typeof module === 'object') module.exports = api;
  else root.PetActivitiesModel = api;
})(globalThis);
