'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');

const directory=process.env.AUDIT_DIST==='1'?path.join(__dirname,'dist'):__dirname;
const origin='http://localhost:7331';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const extract=value=>typeof value==='string'?JSON.parse(value):value;
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'..','example json.txt'),'utf8'));
const data=extract(raw.data)||raw;
const order=extract(data.ForgeItemOrder),amounts=extract(data.ForgeItemQty),progress=extract(data.ForgeIntProg);
order.splice(0,3,'Copper','Blank','CopperBar');
amounts.splice(0,3,2500,0,90);
progress[0]=1;
data.ForgeItemOrder=JSON.stringify(order);
data.ForgeItemQty=JSON.stringify(amounts);
data.ForgeIntProg=JSON.stringify(progress);
if(typeof raw.data==='string')raw.data=JSON.stringify(data);

async function run(){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1440,height:920}}),errors=[];
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname.startsWith('/__'))return route.fulfill({json:{}});
      const file=path.resolve(directory,url.pathname==='/'?'index.html':'.'+decodeURIComponent(url.pathname));
      if(file.startsWith(directory+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file,contentType:types[path.extname(file)]});
      return route.fulfill({status:404,body:''});
    });
    const navigate=detail=>page.evaluate(page=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:page})),detail);
    await page.goto(`${origin}/`);
    await page.evaluate(()=>window.addEventListener('idleon:import-finished',()=>{window.productionFixture=true;},{once:true}));
    await page.locator('#fileInput').setInputFiles({name:'production-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(raw))});
    await page.waitForFunction(()=>window.productionFixture===true);
    const world=page.locator('#worldContent');

    async function layout(name){
      for(const width of [1440,390]){
        await page.setViewportSize({width,height:920});
        const notes=page.locator('#quickNotesToggle[aria-expanded="true"]');
        if(await notes.isVisible())await notes.click();
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} overflows at ${width}px`);
        if(process.env.PRODUCTION_SCREENSHOTS==='1')await page.screenshot({path:path.join(__dirname,'..','audit',`world-production-${name}-${width}.png`)});
      }
      await page.setViewportSize({width:1440,height:920});
    }

    await navigate('tasks');
    const selected=world.locator('.saved-daily-task');
    await selected.waitFor();
    assert.match(await selected.innerText(),/Saved daily task[\s\S]*\d.+\/\s*\d/);
    await layout('tasks');
    await world.getByRole('button',{name:'World 5',exact:true}).click();
    assert.equal(await selected.count(),0);
    await world.getByRole('button',{name:'World 1',exact:true}).click();
    await world.getByRole('button',{name:'Merit Shop',exact:true}).click();
    assert.match(await world.locator('.task-section-title').innerText(),/\d+ merits available/);
    assert((await world.locator('.merit-upgrade-cost').count())>0);
    await world.getByRole('button',{name:'Crafting Unlocks',exact:true}).click();
    assert.match(await world.locator('.task-crafting-metrics').innerText(),/Unlocks available/);

    await navigate('forge');
    const timing=world.locator('[data-forge-timing]');
    await timing.waitFor();
    assert.match(await timing.innerText(),/Timing estimates/);
    assert.match(await world.locator('.forge-slot').first().innerText(),/Bars ready to collect[\s\S]*90[\s\S]*Next bar[\s\S]*\d/);
    await layout('forge');

    await page.getByRole('tab',{name:'Anvil Upgrades',exact:true}).click();
    await world.locator('.anvil-grid').waitFor();
    assert.equal(await world.locator('[data-anvil-character] option').count(),raw.charNames.length);
    assert.equal(await world.locator('.anvil-grid article').count(),11);
    assert.doesNotMatch(await world.locator('.anvil-grid').innerText(),/Filler/);
    assert.match(await world.locator('.anvil-grid').innerText(),/Hammers[\s\S]*Items per hour[\s\S]*Full from save/);
    await world.locator('[data-anvil-character]').selectOption({index:1});
    await layout('anvil');

    await navigate('worship');
    await world.locator('[data-worship-yields]').waitFor();
    assert.equal(await world.locator('.worship-skulls > .worship-charge-grid article').count(),raw.charNames.length);
    assert.match(await world.locator('[data-worship-yields]').innerText(),/Saved wave[\s\S]*Charge cost[\s\S]*Souls per worship/);
    await layout('worship');
    assert.deepEqual(errors,[]);
    console.log('Tasks, Forge, Anvil and Worship passed a full-save import and desktop/mobile checks.');
  }finally{
    await browser.close();
  }
}

run().catch(error=>{console.error(error.name,error.message.split('Call log:')[0]);process.exitCode=1;});
