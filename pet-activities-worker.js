'use strict';
importScripts('prayer-math-engine.js', 'pet-activities-model.js');

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: PetActivitiesModel.model(data, PrayerMath.getTournament) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
