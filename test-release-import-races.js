'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=process.env.PLANNER_TEST_SOURCE==='1'?__dirname:path.join(__dirname,'dist');
const origin='http://localhost:7340';
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.json':'application/json'};
const savedAt=Math.floor(Date.now()/1000)-86400;
const fixture=name=>JSON.stringify({charNames:[name],data:{
  Research:Array.from({length:19},()=>[]),Lv0_0:[100],AFKtarget_0:'nothing',
  TimeAway:JSON.stringify({GlobalTime:savedAt,Player:savedAt-2700}),PTimeAway_0:(savedAt-3600)/1000,
}});

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    let releaseEngine;
    const engineGate=new Promise(resolve=>{releaseEngine=resolve;});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname.startsWith('/__'))return route.fulfill({body:'{}',contentType:'application/json'});
      if(url.pathname==='/beanstalk-engine.js')await engineGate;
      const file=path.join(root,url.pathname==='/'?'index.html':url.pathname);
      if(!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      return route.fulfill({body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'});
    });
    await page.addInitScript(()=>{
      const read=File.prototype.text;
      window.pendingFileReads=new Map();
      File.prototype.text=function(){
        if(!this.name.startsWith('slow-'))return read.call(this);
        return new Promise(resolve=>{
          window.pendingFileReads.set(this.name,async()=>{
            window.pendingFileReads.delete(this.name);
            resolve(await read.call(this));
          });
        });
      };
    });
    await page.goto(origin+'/');
    const json=page.locator('#jsonInput'),parse=page.locator('#parseBtn'),file=page.locator('#fileInput');
    const setFile=(name,text)=>file.setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});
    const holdFile=async name=>{
      await setFile(name,fixture('Old file'));
      await page.waitForFunction(name=>window.pendingFileReads.has(name),name);
    };
    const finishFile=async name=>{
      await page.evaluate(async name=>{
        await window.pendingFileReads.get(name)();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      },name);
    };
    await page.locator('#changeJsonBtn').click();
    await json.fill(fixture('Old pasted save'));
    const engineRequested=page.waitForRequest(request=>new URL(request.url()).pathname==='/beanstalk-engine.js');
    await parse.click();
    await engineRequested;
    await setFile('invalid.json','{invalid');
    await page.locator('#error').waitFor();
    releaseEngine();
    await page.waitForFunction(()=>window.PlannerFeatures.engineReady());
    assert.equal(await json.inputValue(),'{invalid');
    assert(await json.isVisible());
    assert(await parse.isEnabled());

    await holdFile('slow-overwrite.json');
    await setFile('newer.json',fixture('Newer file'));
    await page.locator('#characterDashboard').getByText('Newer file',{exact:true}).waitFor();
    assert.equal(await page.locator('.character-timer strong').innerText(),'1.0h');
    assert.match(await page.locator('#qolFreshness').innerText(),/^Save age:/);
    await finishFile('slow-overwrite.json');
    assert(await page.locator('#characterDashboard').getByText('Newer file',{exact:true}).isVisible());
    assert.equal(await json.inputValue(),'');

    await page.locator('#changeJsonBtn').click();
    await holdFile('slow-clear.json');
    await page.locator('#clearBtn').click();
    await finishFile('slow-clear.json');
    assert(await json.isVisible());
    assert.equal(await json.inputValue(),'');
    assert.equal(await page.locator('#qolFreshness').innerText(),'No save loaded');

    await holdFile('slow-paste.json');
    const draft=fixture('New pasted draft');
    await json.fill(draft);
    await finishFile('slow-paste.json');
    assert.equal(await json.inputValue(),draft);
    assert(await json.isVisible());
    await parse.click();
    await page.locator('#characterDashboard').getByText('New pasted draft',{exact:true}).waitFor();
    console.log('Import ordering: engine delay, newer file, Clear, and newer pasted draft pass.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
