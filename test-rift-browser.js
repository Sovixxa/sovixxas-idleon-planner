'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');

const site=process.env.AUDIT_DIST==='1'?path.join(__dirname,'dist'):__dirname;
const address='http://localhost:7332/';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'};
const roster=Array.from({length:11},(_,id)=>`Character ${id+1}`);
const levels=Array.from({length:21},(_,slot)=>slot===20?91:slot===0?300:0);
const fixture={charNames:roster,data:{
  Rift:[15,0],Research:Array.from({length:19},()=>[]),
  ...Object.fromEntries(roster.map((_,id)=>[`Lv0_${id}`,levels]))
}};

async function check(page,name,width,height,gap){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='localhost')return route.abort();
    if(url.pathname.startsWith('/__'))return route.fulfill({contentType:'application/json',body:'{}'});
    const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(site+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
    return route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
  });
  await page.goto(address+'#/rift');
  const mastery=page.getByRole('region',{name:'Research Skill Mastery'});
  await mastery.getByText('Combined level unavailable').waitFor();
  assert.equal(await mastery.getByText('Unknown',{exact:true}).count(),7);
  if(await page.locator('#quickNotes:not(.collapsed)').count())await page.locator('#quickNotesToggle').click();

  await page.locator('#navHome').click();
  await page.locator('#changeJsonBtn').click();
  await page.locator('#jsonInput').fill(JSON.stringify(fixture));
  await page.locator('#parseBtn').click();
  await page.waitForFunction(()=>!document.getElementById('parseBtn').disabled&&document.getElementById('jsonInput').value==='');
  await page.evaluate(()=>{location.hash='#/rift';});
  await mastery.getByText('1,001 combined Research levels').waitFor();
  assert.equal(await mastery.getByText('Unlocked',{exact:true}).count(),7);

  const cards=mastery.locator('.w4-mastery-grid');
  const card=cards.locator('[data-rift-mastery="5"]');
  await card.scrollIntoViewIfNeeded();
  const before=await cards.boundingBox();
  await card.click();
  const popup=page.locator('#w4RiftDetails:popover-open');
  assert.match(await popup.innerText(),/Multiplies Research EXP by 1.10/);
  assert.deepEqual(await cards.boundingBox(),before,'Opening details preserves the grid layout');
  const box=await popup.boundingBox();
  assert(Math.abs(width-box.x-box.width-gap)<=1&&Math.abs(height-box.y-box.height-gap)<=1,'Popup stays in the bottom-right corner');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
  assert.equal(await popup.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(32, 21, 43)');
  if(process.env.RIFT_TEST_SCREENSHOTS==='1')await page.screenshot({path:path.join(__dirname,'../audit',`rift-research-mastery-${name}.png`)});

  await page.keyboard.press('Escape');
  assert.equal(await popup.count(),0);
  await card.click();
  await popup.getByRole('button',{name:'Close details'}).click();
  assert.equal(await popup.count(),0);
  await card.click();
  await page.mouse.click(5,5);
  assert.equal(await popup.count(),0);
  await page.locator('[data-rift-reward="2"]').click();
  assert.match(await popup.innerText(),/Skill Mastery/);
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    for(const [name,width,height,gap] of [['desktop',1440,980,18],['mobile',390,844,12]]){
      const page=await browser.newPage({viewport:{width,height},locale:'en-US'});
      await check(page,name,width,height,gap);
      await page.close();
    }
    console.log('Rift: save import, seven Research mastery rewards, and desktop/mobile detail popovers pass.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
