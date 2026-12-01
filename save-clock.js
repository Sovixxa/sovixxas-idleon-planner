(function (root) {
  'use strict';

  const earliestSave = Date.UTC(2000, 0, 1);
  const clockTolerance = 300000;
  const parse = value => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return null; }
  };

  function epochMilliseconds(value, now) {
    const secondsOrMilliseconds = Number(parse(value));
    const at = secondsOrMilliseconds < earliestSave ? secondsOrMilliseconds * 1000 : secondsOrMilliseconds;
    return Number.isFinite(at) && at >= earliestSave && at <= now + clockTolerance ? at : null;
  }

  function snapshotAt(raw, now = Date.now()) {
    const data = parse(raw?.data) || raw;
    const time = parse(data?.TimeAway);
    return epochMilliseconds(time?.GlobalTime, now)
      ?? epochMilliseconds(raw?.lastUpdated, now)
      ?? epochMilliseconds(time?.Player, now);
  }

  function afkSeconds(snapshot, savedCharacterTime, now = Date.now()) {
    const value = Number(parse(savedCharacterTime));
    if (snapshot == null || !Number.isFinite(value) || value <= 0) return null;
    // Native PTimeAway is the last claim epoch in seconds divided by 1,000.
    const claimedAt = epochMilliseconds(value < earliestSave / 1000 ? value * 1000 : value, now);
    return claimedAt == null ? null : Math.max(0, (snapshot - claimedAt) / 1000);
  }

  const api = { snapshotAt, afkSeconds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PlannerSaveClock = api;
})(typeof self !== 'undefined' ? self : globalThis);
