'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('app.js','utf8');
const navigation=source.slice(source.indexOf('  function selectSideNav('),source.indexOf("  $('tabOptimizer').addEventListener"));
const nodes=new Map();
const $=id=>{if(!nodes.has(id))nodes.set(id,{classList:{values:new Set(),toggle(key,on){on?this.values.add(key):this.values.delete(key);},add(key){this.values.add(key);},remove(key){this.values.delete(key);},contains(key){return this.values.has(key);}}});const node=nodes.get(id);node.setAttribute=()=>{};node.removeAttribute=()=>{};return node;};
const context={clearTimeout,$,esc:String,location:{hash:""},history:{replaceState(){}},state:null,stopSearch(){},cancelJellyPanels(){},updateRoute(){},practice:null,SKILL_PAGES:{},document:{querySelector:()=>null,querySelectorAll:()=>[]},renderWorldPage(){},renderHomeActivities(){},renderHome(){},selectWorkspaceTab(){}};
context.window=context;
vm.createContext(context);vm.runInContext(navigation,context);
for(const name of ['communitySheets','credits','shadowCaps','loadouts']){
 context.selectSideNav(name);
 assert(!$('workspace').classList.values.has('hidden'),`${name} must be visible without a save`);
 assert(!$('inputPanel').classList.values.has('hidden'),`${name} must preserve an open import panel`);
 $('inputPanel').classList.add('hidden');context.selectSideNav(name);
 assert($('inputPanel').classList.values.has('hidden'),`${name} must preserve a closed import panel`);
 $('inputPanel').classList.remove('hidden');
}
context.selectSideNav('home');assert(!$('inputPanel').classList.values.has('hidden'));
const loadSaveButton={};
const world=$('worldContent');world.dataset={};world.querySelector=()=>loadSaveButton;
$('pageHeading').textContent='Divinity';
$('jsonInput').focus=()=>$('jsonInput').focused=true;
$('changeJsonBtn').click=()=>$('inputPanel').classList.remove('hidden');
$('inputPanel').classList.add('hidden');
context.selectSideNav('divinity');
assert.equal(world.dataset.page,'divinity');
assert.match(world.innerHTML,/Import your IdleOn save/);
assert(!$('workspace').classList.contains('hidden'));
assert(!$('panelWorld').classList.contains('hidden'));
loadSaveButton.onclick();
assert(!$('inputPanel').classList.contains('hidden'));
assert($('jsonInput').focused);
const html=fs.readFileSync('dist/index.html','utf8');
const release=html.match(/planner\.bundle\.js\?v=([a-f0-9]{12})/)[1];
for(const [,file] of html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))\?/g))if(!/^(?:https?:)?\/\//.test(file))assert(html.includes(file+"?v="+release));
for(const name of ['drop-rate','combat-stat-tabs']){
 const script=fs.readFileSync(`dist/${name}.js`,'utf8');
 assert(script.includes(`-worker.js?v=${release}`));
}
for(const name of ['drop-rate-worker','combat-stat-worker']){
 const script=fs.readFileSync(`dist/${name}.js`,'utf8');
 for(const file of ['prayer-math-engine.js','stat-todo-model.js'])assert(script.includes(`${file}?v=${release}`));
 new vm.Script(script);
}
console.log('Public navigation and versioned page/worker dependency graph pass.');

for(const file of fs.readdirSync('dist').filter(name=>name.endsWith('.js'))){
 const text=fs.readFileSync('dist/'+file,'utf8');
 for(const match of text.matchAll(/new\s+(?:[\w$]+\.)*Worker\(\s*['"]([^'"]+\.js(?:\?[^'"]*)?)['"]/g))assert(match[1].endsWith('?v='+release),file+': unversioned worker '+match[1]);
}
assert(fs.readFileSync('dist/privacy.html','utf8').includes('privacy.js?v='+release));
assert(fs.readFileSync('dist/privacy.html','utf8').includes('styles.css?v='+release));
console.log('All qualified Worker constructors and auxiliary HTML assets use the same release version.');

