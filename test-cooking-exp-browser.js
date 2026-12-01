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
 if(!await page.locator('#jsonInput').isVisible())await page.locator('#changeJsonBtn').click();
 const raw=JSON.parse(fs.readFileSync('../example json.txt','utf8'));
 await page.locator('#jsonInput').fill(JSON.stringify(raw));await page.locator('#parseBtn').click();
 await page.waitForFunction(()=>/^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent),{},{timeout:60000});



 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:'cooking'})));
 await page.locator('[data-cook-tab="Cooking EXP"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-cook-exp-total]')?.textContent.includes('46 sources'),{},{timeout:60000});
 assert.equal(await page.locator('[data-cook-exp-rows] tr').count(),46);
 const rates=page.locator('[data-cook-exp-rates]');
 assert.equal(await rates.locator('.cook-exp-rate').count(),raw.charNames.length);
 assert.match(await rates.innerText(),/EXP \/ hour/);
 assert.match(await rates.innerText(),/Base ladles \/ day/);
 await page.locator('[data-cook-exp-filter]').selectOption('multi');
 assert.equal(await page.locator('[data-cook-exp-rows] tr').count(),4);
 await page.locator('[data-cook-exp-filter]').selectOption('');
 await page.locator('[data-cook-exp-search]').fill('chow');
 assert.equal(await page.locator('[data-cook-exp-rows] tr').count(),1);
 await page.locator('[data-cook-exp-search]').fill('');
 assert.equal(await page.locator('[data-cook-exp-character]').count(),0,'Account view has no character selector');
 assert((await page.locator('[data-cook-exp-total]').textContent()).includes('Account-wide'));
 assert((await page.locator('.cook-exp-account thead').textContent()).includes('Maximum / hard cap'));
 assert((await page.locator('[data-cook-exp-rows]').textContent()).includes('450'));
 await page.locator('[data-cook-exp-hide]').check();
 assert(await page.locator('[data-cook-exp-rows] tr').count()<46);
 await page.locator('[data-cook-exp-hide]').uncheck();
 await page.evaluate(()=>document.querySelector('#quickNotesToggle')?.click());
 await page.screenshot({path:'../audit/cooking-exp-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No mobile page overflow');
 assert(await rates.locator('.cook-exp-rate-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length>=2),'Cooking rates should use two columns at 390px');
 await page.screenshot({path:'../audit/cooking-exp-mobile.png',fullPage:true});
 await page.locator('[data-cook-tab="Meals"]').click();
 assert(await page.locator('.cook-meal').count()>0);
 const meals=page.getByRole('tab',{name:'Meals',exact:true});
 const kitchens=page.getByRole('tab',{name:'Kitchens',exact:true});
 await meals.press('ArrowRight');
 assert.equal(await kitchens.getAttribute('aria-selected'),'true');
 assert(await kitchens.evaluate(el=>document.activeElement===el));
 assert.equal(await page.locator('[data-cook-tab][tabindex="0"]').count(),1);
 assert.equal(await page.locator('#cookTabPanel').getAttribute('aria-labelledby'),await kitchens.getAttribute('id'));
 await kitchens.press('Home');
 assert(await meals.evaluate(el=>document.activeElement===el));
 assert.deepEqual(errors,[]);
 console.log('Cooking EXP browser: per-character AFK rates, account sources, search, filters, caps, mobile grid, and Meals return passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
