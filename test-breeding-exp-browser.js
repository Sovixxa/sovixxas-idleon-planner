'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},locale:'en-US'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost:7331/**',async route=>{
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname);
  if(pathname.startsWith('/__'))return route.fulfill({contentType:'application/json',body:'{}'});
  const file=path.resolve(__dirname,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
  const type={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream';
  return route.fulfill({contentType:type,body:fs.readFileSync(file)});
 });

 await page.goto('http://localhost:7331/');
 const raw=JSON.parse(fs.readFileSync('../example json.txt','utf8'));
 await page.locator('#changeJsonBtn').click();
 await page.locator('#jsonInput').fill(JSON.stringify(raw));await page.locator('#parseBtn').click();
 await page.waitForFunction(()=>/^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent),{},{timeout:60000});


 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:'breeding'})));
 await page.locator('[data-breeding-page="breedingExp"]').click();
 const grid=page.locator('#breedExpResults > .breed-exp-table:first-child');
 await grid.waitFor();
 assert.equal(await page.locator('.breed-exp-best, [data-breed-power-note]').count(),0);
 await page.locator('[data-breed-exp-import][data-state="loaded"]').waitFor();
 const multiplier=page.locator('[name="multi"]');
 const exactMultiplier=await multiplier.inputValue();
 const importedMultiplier=Number(exactMultiplier);
 assert(importedMultiplier>1,'Saved EXP multiplier must replace the x1 placeholder');
 assert.notEqual(importedMultiplier,Number(importedMultiplier.toFixed(2)),'The saved multiplier retains its full precision');
 const multiplierPreview=page.locator('[data-breed-display="multi"]');
 assert.equal((await multiplierPreview.textContent()).trim(),importedMultiplier.toLocaleString('en-US',{maximumFractionDigits:2}));
 const previewVisible=()=>multiplierPreview.evaluate(preview=>{
  const style=getComputedStyle(preview);
  return preview.getClientRects().length>0&&style.visibility==='visible'&&Number(style.opacity)>0;
 });
 assert(await previewVisible(),'The rounded multiplier is shown while the field is idle');
 await multiplier.focus();
 assert.equal(await multiplier.inputValue(),exactMultiplier);
 assert(!(await previewVisible()),'Focusing the field exposes the exact editable multiplier');
 await multiplier.blur();
 assert(await previewVisible());

 const settingsFields=page.locator('.breed-exp-settings > label');
 const fieldLayout=()=>settingsFields.evaluateAll(labels=>{
  const bounds=labels.map(label=>label.getBoundingClientRect());
  return {
   fields:bounds.length,
   columns:new Set(bounds.map(rect=>Math.round(rect.left))).size,
   rows:new Set(bounds.map(rect=>Math.round(rect.top))).size
  };
 });
 const optimizeButton=page.locator('button[type="submit"]').filter({hasText:'Optimize EXP'});
 const checkActionHeight=async()=>{
  const {height}=await optimizeButton.boundingBox();
  assert(height>=38&&height<=42,`Expected a compact Optimize EXP action, got ${height}px`);
 };
 assert.deepEqual(await fieldLayout(),{fields:6,columns:6,rows:1});
 await checkActionHeight();
 assert.equal(await page.locator('[name="legend"]').inputValue(),'900');
 assert.equal(await page.locator('[name="mode"]').inputValue(),'natural');
 assert.equal(await page.locator('[name="rarity"]').getAttribute('max'),'10');
 assert.equal(await grid.locator('tbody tr').count(),11);
 assert.equal(await grid.getByRole('columnheader').count(),7);
 assert.equal(await page.locator('[name="rarity"]').inputValue(),'10');
 const petPowerCells=page.locator('[data-breed-pet-power]');
 const petPowerRange=/^[\d,]+\s*–\s*[\d,]+$/;
 await page.waitForFunction(()=>/\d/.test(document.querySelector('[data-breed-pet-power]')?.textContent));
 assert.equal(await page.getByRole('columnheader',{name:'Pet power range'}).count(),1);
 const petPowerRanges=(await petPowerCells.allTextContents()).map(value=>value.trim());
 assert.equal(petPowerRanges.length,11);
 assert(petPowerRanges.every(range=>petPowerRange.test(range)));
 assert.match(petPowerRanges[0],/^223,764\s*–\s*1,110,249$/);
 assert.match(petPowerRanges[10],/^1,875,067\s*–\s*3,793,350$/);
 await page.locator('[name="rarity"]').fill('0');await optimizeButton.click();
 const bestRow=grid.locator('.breed-exp-winner');
 assert.equal(await bestRow.getByRole('rowheader').innerText(),'Normal · Best');
 assert.deepEqual((await petPowerCells.allTextContents()).map(value=>value.trim()),petPowerRanges);
 await page.locator('[name="rarity"]').fill('10');await optimizeButton.click();
 if(await page.locator('#quickNotes').evaluate(el=>!el.classList.contains('collapsed')))await page.locator('.quick-notes-toggle').click();
 assert.equal(await page.locator('[name="capacity"]').inputValue(),'15','Imported merit-shop egg slots are included');
 assert.equal(await grid.getByRole('columnheader',{name:'Est. egg items / hatch'}).count(),1);
 const eggCost=await bestRow.locator('[data-breed-egg-cost]').innerText();
 const sampleHatches=Number((await bestRow.getByRole('cell').last().innerText()).replaceAll(',',''));
 assert(sampleHatches>=100);
 assert.equal(eggCost,(150000/sampleHatches).toLocaleString('en-US',{maximumFractionDigits:2}));

 await page.locator('.breeding-exp').screenshot({path:'../audit/breeding-exp-desktop.png'});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(await fieldLayout(),{fields:6,columns:2,rows:3});
 await checkActionHeight();
 assert(await petPowerCells.first().evaluate(cell=>{
  const bounds=cell.getBoundingClientRect(),table=cell.closest('.breed-exp-table').getBoundingClientRect();
  return bounds.left>=table.left&&bounds.right<=table.right+1;
 }),'Pet power range should fit in the first mobile view of the table');
 await page.locator('.breeding-exp').screenshot({path:'../audit/breeding-exp-mobile.png'});
 await page.locator('[data-breed-exp-tab="bonuses"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-breed-bonus-total] h3')?.textContent.includes('×'));
 assert.equal(await page.locator('[data-breed-bonus-total] h3').textContent(),importedMultiplier.toLocaleString('en-US',{maximumFractionDigits:2})+'×');
 assert.equal(await page.locator('[data-breed-bonus-rows] tr').count(),14);
 await page.locator('[data-breed-bonus-search]').fill('Oinkin');assert.equal(await page.locator('[data-breed-bonus-rows] tr').count(),1);
 assert((await page.locator('[data-breed-bonus-rows]').innerText()).includes('Nest Eggs'));
 await page.locator('[data-breed-bonus-search]').fill('');await page.locator('[data-breed-bonus-hide]').check();assert(await page.locator('[data-breed-bonus-rows] tr').count()<14);
 await page.locator('[data-breed-bonus-hide]').uncheck();await page.locator('[data-breed-bonus-filter]').selectOption('Multiplier');assert.equal(await page.locator('[data-breed-bonus-rows] tr').count(),3);
 await page.locator('[data-breed-bonus-filter]').selectOption('');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('.breed-bonuses').screenshot({path:'../audit/breeding-exp-bonuses-mobile.png'});
 await page.setViewportSize({width:1440,height:1000});await page.locator('.breed-bonuses').screenshot({path:'../audit/breeding-exp-bonuses-desktop.png'});
 await page.locator('[data-breed-exp-tab="optimizer"]').click();assert.equal(await page.locator('[name="rarity"]').inputValue(),'10');
 await page.locator('[data-skill-tab="arenaTeams"]').click();await page.locator('#arenaSize').waitFor();
 const asyncCases=await page.evaluate(async raw=>{
  const NativeWorker=window.Worker,workers=[],host=document.createElement('div');document.body.append(host);
  window.Worker=class {constructor(){workers.push(this);}postMessage(){}terminate(){this.stopped=true;}};
  try{
   window.BreedingExp.render(host,{},()=>{});
   const noSavePowers=[...host.querySelectorAll('[data-breed-pet-power]')];
   const noSave=noSavePowers.length===11&&noSavePowers.every(cell=>!/\d/.test(cell.textContent));
   window.BreedingExp.render(host,raw,()=>{});
   for(const [name,value] of [['multi','7'],['legend','123']]){const input=host.querySelector(`[name="${name}"]`);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}
   workers[0].onmessage({data:{result:{total:99,legendRarity:900}}});
   const preserved=host.querySelector('[name="multi"]').value==='7'&&host.querySelector('[name="legend"]').value==='123'&&workers[0].stopped;
   window.BreedingExp.render(host,raw,()=>{});workers[1].onerror();
   const fallback=host.querySelector('[data-breed-exp-import]').dataset.state==='fallback'&&workers[1].stopped;
   window.BreedingExp.render(host,raw,()=>{});host.replaceChildren();await Promise.resolve();
   return {noSave,preserved,fallback,stopped:workers[2].stopped};
  }finally{window.Worker=NativeWorker;host.remove();}
 },raw);
 assert.deepEqual(asyncCases,{noSave:true,preserved:true,fallback:true,stopped:true});
 assert.deepEqual(errors,[]);console.log('Breeding EXP browser: save import, navigation, recalculation and mobile overflow passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
