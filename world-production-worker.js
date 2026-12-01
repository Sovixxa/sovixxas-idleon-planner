'use strict';
importScripts('prayer-math-engine.js');

self.onmessage=({data:{kind,raw}})=>{
  try { postMessage({rows:PrayerMath.getWorldProduction(kind,raw)}); }
  catch(error) { postMessage({error:String(error.message||error)}); }
};
