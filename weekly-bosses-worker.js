'use strict';

self.window = self;
importScripts('prayer-math-engine.js', 'weekly-bosses-model.js');
self.onmessage = ({ data: { raw, now } }) => {
  try { self.postMessage({ model: WeeklyBossesModel.model(raw, PrayerMath, now) }); }
  catch { self.postMessage({ error: 'Could not read Weekly Bosses data.' }); }
};
