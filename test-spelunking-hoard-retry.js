'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=process.env.AUDIT_DIST==='1'?path.join(__dirname,'dist'):__dirname;
const base='http://localhost:7332/planner/';

(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(base))return route.abort();
   const name=new URL(url).pathname.slice('/planner/'.length)||'index.html';
   const file=path.resolve(root,name);
   if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.fulfill({status:404});
   return route.fulfill({contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream',path:file});
  });
  await page.addInitScript(()=>{
   const NativeWorker=window.Worker,nativeSetTimeout=window.setTimeout;
   window.hoardStarts=0;
   window.Worker=function(url,options){
    if(/spelunking-hoard-worker\.js(?:\?|$)/.test(String(url))){
     window.hoardStarts++;
     if(window.hoardStarts===1)throw new Error('Worker startup failed');
     if(window.hoardStarts===2)return {postMessage(){},terminate(){window.hoardStopped=true;}};
    }
    return new NativeWorker(url,options);
   };
   window.setTimeout=(fn,delay,...args)=>nativeSetTimeout(fn,window.hoardStarts===2&&delay===30000?20:delay,...args);
  });
  await page.goto(base+'#/home');
  await page.locator('#fileInput').setInputFiles(path.join(__dirname,'..','example json.txt'));
  await page.locator('#characterDashboard .character-card').first().waitFor();
  const openUpgrades=async()=>{
   await page.evaluate(()=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:'spelunking'})));
   await page.locator('[data-category="Upgrades"]').click();
  };
  const retry=page.getByRole('button',{name:'Retry Amber Hoard',exact:true});
  await openUpgrades();
  await page.getByText('Could not calculate Amber Hoard from this save.',{exact:false}).waitFor();
  await retry.click();
  await page.getByText('Amber Hoard calculation timed out.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>window.hoardStopped),true);
  await retry.click();
  const calculated=page.getByText('Calculated Amber Hoard ON',{exact:false});
  await calculated.waitFor();
  await page.locator('#navHome').click();
  await openUpgrades();
  await calculated.waitFor();
  assert.equal(await page.evaluate(()=>window.hoardStarts),3,'Reuse a successful calculation for the same save');
  console.log('Amber Hoard recovers from startup failure and timeouts without reimporting.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
