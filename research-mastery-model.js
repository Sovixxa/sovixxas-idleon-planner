(function(root){
  'use strict';
  const milestones = [
    {level:150, label:'+10% Research EXP', description:'Adds 10% to the Research EXP bonus pool.'},
    {level:200, label:'+1 minimum roll', description:'Raises the minimum Observation roll by 1.'},
    {level:300, label:'+1 Research Point', description:'Grants 1 extra point for the Research grid.'},
    {level:400, label:'+15% Research EXP', description:'Adds 15% to the Research EXP bonus pool.'},
    {level:500, label:'+1 Research Point', description:'Grants 1 more point for the Research grid.'},
    {level:750, label:'1.10× Research EXP', description:'Multiplies Research EXP by 1.10.'},
    {level:1000, label:'+1 maximum roll', description:'Raises the maximum Observation roll by 1.'}
  ];
  const requiredRiftClears = 15;

  function sumLevels(levels) {
    if (!levels.length || levels.some(level => !Number.isFinite(level))) return null;
    return Math.max(0, levels.reduce((sum, level) => sum + level, 0));
  }

  function evaluate(rift, combinedLevel) {
    const available = rift === null ? null : rift >= requiredRiftClears;
    const tiers = milestones.map(milestone => ({
      ...milestone,
      unlocked: available === false ? false : !available || combinedLevel === null ? null : combinedLevel >= milestone.level
    }));
    const [firstExp, minRoll, firstPoint, secondExp, secondPoint, expMulti, maxRoll] = tiers.map(tier => Number(tier.unlocked === true));
    return {
      available, combinedLevel, requiredRiftClears, tiers,
      additiveExp: 10 * firstExp + 15 * secondExp,
      minimumRoll: minRoll,
      points: firstPoint + secondPoint,
      expMultiplier: 1 + 0.10 * expMulti,
      maximumRoll: maxRoll
    };
  }

  const api = {sumLevels, evaluate};
  if (typeof module === 'object') module.exports = api;
  else root.ResearchMastery = api;
})(typeof window === 'object' ? window : globalThis);
