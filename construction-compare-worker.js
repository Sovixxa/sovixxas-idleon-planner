'use strict';
importScripts('cog-board.js','cog-optimizer-engine.js','construction-compare-model.js');
onmessage=e=>{try{postMessage({groups:ConstructionCompare.calculate(e.data)});}catch(error){postMessage({error:error.message});}};
