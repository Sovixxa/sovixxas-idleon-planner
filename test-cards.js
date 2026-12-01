'use strict';
const assert=require('node:assert');
const Cards=require('./cards.js');
const catalog={groups:[[['mushG','A0','5','+{%_HP','12'],['frogG','A1','5','+{_MP','10'],['Blank','A0','10','+{%','3']]],sets:[['{%_HP','8','CardSet0.png']]};
const data={Cards0:{mushG:12,frogG:2},CardEquip_0:['mushG'],CardPreset_0:[['mushG'],['B']],PlayerStuff_0:[0,0,1]};
const model=Cards.model(data,{charNames:['One']},catalog);
assert.equal(model.all.length,2);
assert.equal(model.all[0].tier,2);
assert.equal(model.all[0].bonusText,'+24% HP');
assert.equal(model.all[1].tier,1);
assert.equal(model.all[1].bonusText,'+10 MP');
assert.equal(model.characters[0].presets[0].cards[0].id,'mushG');
assert.equal(model.characters[0].activePreset,1);
assert.equal(model.sets[0].grade,1);
assert.equal(model.sets[0].bonus,8);
assert.equal(model.sets[0].progress,3);
assert.equal(model.sets[0].nextTarget,4);
for(const CardsField of [[data.Cards0],JSON.stringify([data.Cards0])]){
 const nested=Cards.model({Cards:CardsField},{},catalog);
 assert.equal(nested.owned,model.owned);
 assert.equal(nested.all[0].count,12);
}
assert.equal(Cards.cardLevel(1e12,10,'mushG',{Rift:[45],Spelunk:[[0,0,1]]}),7);
assert.equal(Cards.cardLevel(1,10,'mushG',{OptLacc:'{"603":"mushG"}'}),7);
assert.equal(Cards.cardLevel(1,10,'mushG',{OptionsListAccount:{155:'mushG'}}),6);
assert.equal(Cards.cardLevel(0,10,'mushG',{OptLacc:{603:'mushG'}}),0);
console.log('Cards tests passed.');
