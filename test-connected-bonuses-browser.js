'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost:7331/**',async route=>{
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname);
  if(pathname.startsWith('/__'))return route.fulfill({contentType:'application/json',body:'{}'});
  const file=path.resolve(__dirname,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
  const type={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream';
  return route.fulfill({contentType:type,body:fs.readFileSync(file)});
 });
 await page.goto('http://localhost:7331/');

 const account=fs.readFileSync(path.join(__dirname,'..','example json.txt'));
 await page.locator('#fileInput').setInputFiles({name:'account.json',mimeType:'application/json',buffer:account});
 await page.waitForFunction(()=>/^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent),{},{timeout:60000});
 await page.evaluate(()=>{window.connectedSourceLookups=0;for(const source of [window.CombatSourceInfo,window.DropSourceInfo]){const get=source.get;source.get=function(...args){window.connectedSourceLookups++;return get.apply(this,args);};}});
 await page.locator('.side-group > span').filter({hasText:/^Bonuses$/}).click();
 await page.locator('#navConnectedBonuses').click();
 await page.locator('[data-total="bits"]').waitFor({state:'attached',timeout:180000});
 await page.locator('#connectedSearch').waitFor({timeout:120000});
 await page.locator('#connectedBenefit').selectOption('power10');
 await page.locator('#connectedSearch').fill('power of 10');const powerCount=await page.locator('#connectedCount').innerText();
 await page.locator('#connectedSearch').fill('pow 10');assert.equal(await page.locator('#connectedCount').innerText(),powerCount);
 assert(!powerCount.startsWith('0 '));
 await page.locator('#connectedSearch').fill('');await page.locator('#connectedBenefit').selectOption('');
 await page.locator('[data-bonus-view="data"]').click();
 assert(await page.locator('#connectedTotals').isHidden());
 await page.locator('#connectedStatus').selectOption('all');
 const powerNames=[];function collectPower(x){if(!x||typeof x!=='object')return;if(x.name&&/pow(?:er)?s?[ _-]*(?:of[ _-]*)?10/i.test([x.description,x.desc,x.bonus,x.lvlUpText].join(' ')))powerNames.push(x.name);Object.values(x).filter(v=>v&&typeof v==='object').forEach(collectPower);}
 for(const file of fs.readdirSync('vendor/idleon-toolbox/data/website-data').filter(f=>f.endsWith('.json')))collectPower(JSON.parse(fs.readFileSync('vendor/idleon-toolbox/data/website-data/'+file,'utf8')));
 await page.locator('#connectedBenefit').selectOption('power10');
 const renderedNames=await page.locator('.connected-data-table th[scope="row"]').allTextContents(),normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
 assert.deepEqual(powerNames.filter(n=>!renderedNames.some(r=>normalize(r)===normalize(n))),[],'Every bundled Power of 10 bonus must be present in the Power of 10 filter');
 await page.locator('#connectedBenefit').selectOption('');
 await page.locator('#connectedStatus').selectOption('current');

 assert(await page.locator('.connected-data-table tbody tr').count()>100,JSON.stringify(errors));
 assert(!await page.locator('.connected-data-table tbody').innerText().then(t=>t.includes('Missing / locked')));
 await page.locator('#connectedSource').selectOption('Stamps');
 assert(await page.locator('.connected-data-table tbody tr').count()>0);
 assert(await page.locator('.connected-data-table tbody tr td:first-child').evaluateAll(cells=>cells.every(c=>c.textContent==='Stamps')));
 await page.locator('.connected-data-table [data-connected-entry]').first().click();assert(await page.locator('#connectedPopup').isVisible());await page.keyboard.press('Escape');
 await page.locator('#connectedSearch').fill('zzzz-no-bonus');assert.equal(await page.locator('.connected-data-table').count(),0);
 await page.locator('#connectedSearch').fill('');await page.locator('#connectedSource').selectOption('');
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Readable data mobile overflow');
 await page.screenshot({path:'../audit/readable-account-data-mobile.png'});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'../audit/readable-account-data-desktop.png'});
 await page.locator('[data-bonus-view="overview"]').click();assert(await page.locator('#connectedTotals').isVisible());
 console.log('Interaction benchmark (ms):',await page.evaluate(()=>{const input=document.querySelector('#connectedStatSearch'),searchStart=performance.now();for(const text of ['damage','capacity','exp','agi','']){input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));}const search=performance.now()-searchStart;const filter=document.querySelector('#connectedSearch'),catalogueStart=performance.now();for(const text of ['damage','cooking','stamp','']){filter.value=text;filter.dispatchEvent(new Event('input',{bubbles:true}));}return {fiveStatSearches:Math.round(search),fourCatalogueSearches:Math.round(performance.now()-catalogueStart)};}));
 assert.equal(await page.evaluate(()=>window.connectedSourceLookups),0,'Closed popup source descriptions must not be constructed on load or search');
 assert(await page.locator('[data-total]').count()>90);
 assert.equal(await page.locator('.connected-stat-group[open]').count(),0);
 await page.locator('.connected-stat-group > summary').first().click();assert.equal(await page.locator('.connected-stat-group[open]').count(),1);await page.locator('.connected-stat-group > summary').first().click();assert.equal(await page.locator('.connected-stat-group[open]').count(),0);
 await page.evaluate(()=>document.querySelectorAll('.connected-stat-group').forEach(g=>g.open=true));
 const emptyLedgers=await page.evaluate(()=>{const failures=[];for(const tile of document.querySelectorAll('[data-total]')){tile.click();const popup=document.querySelector('#connectedPopup');if(!popup.querySelector('.connected-factor,.connected-pool,.connected-trace-step'))failures.push(tile.dataset.total);if([...popup.querySelector('[data-connected-popup-body]').childNodes].some(n=>n.nodeType===3&&n.textContent.trim()==='}'))failures.push(tile.dataset.total+' stray brace');if(!popup.querySelector('[data-calculation-pool]'))failures.push(tile.dataset.total+' no pools');if(/not available for this stat/.test(popup.textContent))failures.push(tile.dataset.total+' fallback');for(const pool of popup.querySelectorAll('[data-calculation-pool]')){if(pool.open)failures.push(tile.dataset.total+' expanded pool');const values=[...pool.querySelectorAll(':scope > .connected-ranked-row')].map(r=>r.dataset.sourceValue).filter(v=>v!=='').map(Number);if(values.some((v,i)=>i&&v>values[i-1]))failures.push(tile.dataset.total+' unsorted pool');}}return failures;});assert.deepEqual(emptyLedgers,[]);await page.keyboard.press('Escape');
 await page.locator('[data-total="maxHp"]').click();assert.match(await page.locator('#connectedPopup').innerText(),/Calculation steps/);assert(await page.locator('#connectedPopup .connected-trace-step').count()>20);await page.screenshot({path:'../audit/connected-hp-ledger.png'});await page.keyboard.press('Escape');
 await page.locator('[data-total="maxHp"]').click();
 const pool=page.locator('#connectedPopup [data-calculation-pool]').first();await pool.locator(':scope > summary').click();assert(await pool.evaluate(el=>el.open));await pool.locator(':scope > summary').click();assert(!(await pool.evaluate(el=>el.open)));await page.keyboard.press('Escape');
 await page.mouse.move(0,0);await page.locator('#connectedStatSearch').focus();
 const tileStyle=await page.locator('[data-total="maxHp"]').evaluate(el=>({height:el.getBoundingClientRect().height,background:getComputedStyle(el).backgroundImage}));assert(tileStyle.height<85);assert(tileStyle.background.includes('48, 32, 63'),'Purple tile gradient');
 await page.locator('[data-total="agility"]').click();assert.match(await page.locator('#connectedPopup').innerText(),/31,166,367/);assert.match(await page.locator('#connectedPopup').innerText(),/Not reconciled/);assert.match(await page.locator('#connectedPopup').textContent(),/SWIFT STEPPIN/);assert.match(await page.locator('#connectedPopup').textContent(),/Golden Grilled Cheese Nomwich/);await page.screenshot({path:'../audit/connected-agi-reconstruction.png'});await page.locator('#connectedPopup [data-calculation-pool]').filter({hasText:'All-stat % pool'}).locator(':scope > summary').click();await page.locator('#connectedPopup [data-stat-open="goldFood"]').click();assert.match(await page.locator('#connectedPopupTitle').innerText(),/Golden food effect/);await page.keyboard.press('Escape');
 const count=await page.locator('.connected-group').count();assert(count>40);
 assert.equal(await page.locator('.connected-group[open]').count(),0);
 await page.locator('[data-total="damage"]').click();assert(await page.locator('#connectedPopup .connected-factor').count()>30);
 await page.locator('[data-total="cooking"]').click();assert.match(await page.locator('#connectedPopup').textContent(),/Diamond Chef/);
 await page.keyboard.press('Escape');assert(await page.locator('#connectedPopup').isHidden());
 await page.locator('[data-total="defence"]').click();assert.match(await page.locator('#connectedPopup').innerText(),/Calculation sources/);await page.keyboard.press('Escape');
 await page.locator('#connectedStatSearch').fill('capacity');assert(await page.locator('[data-total]').count()>=8);await page.locator('#connectedStatSearch').fill('');
 await page.locator('#connectedBenefit').selectOption('cooking');assert(await page.locator('.connected-group').count()>2);
 await page.locator('#connectedSource').selectOption('Stamps');assert.equal(await page.locator('.connected-group').count(),1);
 await page.locator('.connected-group>summary').click();assert(await page.locator('.connected-entry').count()>0);await page.locator('.connected-entry').first().click();assert(await page.locator('#connectedPopup').isVisible());await page.keyboard.press('Escape');
 await page.locator('#connectedSource').selectOption('');await page.locator('#connectedBenefit').selectOption('');
 const before=await page.locator('[data-total="damage"] strong').innerText();await page.locator('#connectedTotalCharacter').selectOption('1');const after=await page.locator('[data-total="damage"] strong').innerText();assert.notEqual(before,after);
 await page.locator('#connectedSearch').fill('zzzz-no-bonus');assert.match(await page.locator('#connectedCount').innerText(),/^0 unique/);await page.locator('#connectedSearch').fill('');
 if(await page.locator('#quickNotes').evaluate(el=>!el.classList.contains('collapsed')))await page.locator('.quick-notes-toggle').click();
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'../audit/connected-bonuses-desktop.png'});
 await page.locator('[data-total="cooking"]').click();await page.screenshot({path:'../audit/connected-bonuses-popup.png'});await page.keyboard.press('Escape');
 const damageTile=page.locator('[data-total="damage"]'),damageGrid=damageTile.locator('..');
 const details=page.locator('#connectedPopup:popover-open'),closeDetails=details.getByRole('button',{name:'Close bonus details'});
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const gridHeight=await damageGrid.evaluate(el=>el.offsetHeight);
  await damageTile.press('Enter');
  await details.waitFor();
  assert.equal(await damageGrid.evaluate(el=>el.offsetHeight),gridHeight);
  assert(await closeDetails.evaluate(el=>el===document.activeElement));
  assert(await details.evaluate(el=>{
   const box=el.getBoundingClientRect();
   return box.top>=0&&box.left>=0&&innerWidth-box.right<=24&&innerHeight-box.bottom<=24&&
    box.right<=innerWidth&&box.bottom<=innerHeight&&getComputedStyle(el,'::backdrop').backgroundColor==='rgba(0, 0, 0, 0)';
  }));
  await page.keyboard.press('Escape');
  await details.waitFor({state:'detached'});
  assert(await damageTile.evaluate(el=>el===document.activeElement));
  await damageTile.press('Space');
  await details.waitFor();
  await page.mouse.click(3,3);
  await details.waitFor({state:'detached'});
 }
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'../audit/connected-bonuses-mobile.png'});
 await page.locator('[data-total="damage"]').click();await page.locator('#connectedPopup [data-connected-destination="damage"]').click();await page.locator('[data-stat-tab="damage"].active').waitFor({timeout:15000}).catch(async error=>{console.log(await page.locator('#worldContent').innerText());console.log(errors);throw error;});
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:'connectedBonuses'})));await page.locator('[data-total="cooking"]').waitFor({state:'attached',timeout:15000}).catch(async error=>{console.log((await page.locator('#worldContent').innerText()).slice(0,3000));console.log(errors);throw error;});
 await page.evaluate(()=>{window.ConnectedBonuses.render(document.getElementById('worldContent'),{},{});});assert.match(await page.locator('#worldContent').innerText(),/Load your account save/);
 assert.deepEqual(errors,[]);console.log('Connected bonuses: 100+ compact stat totals and Arcade-style popups, source breakdowns, collapsed system catalogue, filters, character switch and mobile pass.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

