'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.join(__dirname,'dist'),base='http://localhost:7339/planner/';
const publishedBase='https://sovixxa.github.io/sovixxas-idleon-planner/';
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[],requests=[];let failEngine=false,failTools=false;
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname!=='localhost'&&!url.href.startsWith(publishedBase))return route.abort();if(url.pathname.startsWith('/__'))return route.fulfill({contentType:'application/json',body:'{}'});const relative=url.pathname.replace(/^\/(?:planner|sovixxas-idleon-planner)\//,'');if(failEngine&&relative==='beanstalk-engine.js'){failEngine=false;return route.abort();}if(failTools&&relative==='planner.skills.js'){failTools=false;return route.abort();}const file=path.resolve(root,relative||'index.html');if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''});return route.fulfill({contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream',body:path.extname(file)==='.html'?fs.readFileSync(file,'utf8').replace('</body>','<script>window.unsafeInlineScript=true</script></body>'):fs.readFileSync(file)});});
 await page.goto(base+'#/credits');await page.locator('#qolSearchOpen').waitFor();
 assert.match(await page.title(),/^Credits/);assert.equal(await page.locator('#navCredits').getAttribute('aria-current'),'page');
 assert(await page.locator('#quickNotes').evaluate(e=>e.classList.contains('collapsed')),'Mobile notes default to collapsed');
 assert(!requests.some(url=>url.includes('beanstalk-engine.js')),'No large account engine on the empty shell');
 assert(!requests.some(url=>url.includes('planner.features.')),'Home and Credits must not eagerly download tool scripts or styles');
 assert(!requests.some(url=>url.endsWith('creator-feed.json')),'The creator feed loads on demand');
 assert(!requests.some(url=>new URL(url).pathname==='/__status'),'Published builds do not call the local status endpoint');
 assert(fs.statSync(path.join(root,'planner.bundle.js')).size<300000,'Keep the startup JS below 300 KB');assert(fs.statSync(path.join(root,'planner.bundle.css')).size<120000,'Keep startup CSS below 120 KB');
 await page.locator('.side-group').filter({has:page.locator('#navSkills')}).locator(':scope > span').click();
 failTools=true;await page.locator('#navSkills').click();await page.getByRole('button',{name:'Retry loading',exact:true}).waitFor();await page.locator('#navHome').click();assert.match(await page.title(),/^Home/);await page.locator('#navSkills').click();await page.waitForFunction(()=>window.PlannerFeatures.toolsReady('skills'));
 assert(!requests.some(url=>url.includes('planner.features.')),'Skills works without downloading the shared tool bundle');
 assert(fs.statSync(path.join(root,'planner.skills.js')).size+fs.statSync(path.join(root,'planner.skills.css')).size<75000,'Keep the first Skills payload below 75 KB');
 await page.locator('#navHome').click();await page.locator('#navSkills').click();assert.match(page.url(),/#\/skills$/);assert.equal(await page.locator('#pageHeading').evaluate(e=>e===document.activeElement),true);
 await page.goBack();assert.match(await page.title(),/^Home/);await page.goForward();assert.match(await page.title(),/^Skills/);
 await page.reload();assert.equal(await page.locator('#navSkills').getAttribute('aria-current'),'page');
 await page.keyboard.press('Tab');await page.locator('.skip-link').focus();const beforeSkip=page.url();await page.keyboard.press('Enter');assert.equal(page.url(),beforeSkip);assert.equal(await page.locator('#pageHeading').evaluate(e=>e===document.activeElement),true);
 await page.locator('#navCreatorFeed').click();
 const creatorGrid=page.locator('.creator-feed-grid');
 await creatorGrid.locator('a').first().waitFor();
 assert.match(page.url(),/#\/creatorFeed$/);
 const dates=await creatorGrid.locator('time').evaluateAll(items=>items.map(item=>Date.parse(item.dateTime)));
 assert.equal(dates.length,12);assert(dates.every((date,i)=>i===0||dates[i-1]>=date),'Uploads are newest first');
 const newestVideo=await creatorGrid.locator('a').first().getAttribute('href');
 await page.getByRole('button',{name:'Show more videos'}).click();assert.equal(await creatorGrid.locator('a').count(),24);
 await page.getByLabel('Creator',{exact:true}).selectOption({label:'GriffyBit'});
 const filtered=await creatorGrid.locator('p').allTextContents();assert(filtered.length>0&&filtered.every(text=>text.startsWith('GriffyBit · ')));
 assert.equal(await page.getByRole('link',{name:'Open YouTube channel'}).getAttribute('href'),'https://www.youtube.com/channel/UCt5WC8O9Jrb-UeNcI5T9BoQ');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.locator('#navHome').click();
 const board=page.locator('.home-board'),homeVideos=board.locator('#homeVideoPosts a');
 const dailySummary=page.locator('.home-dailies');
 assert.match(await dailySummary.locator('#homeDailiesStatus').innerText(),/Load a save/);
 await homeVideos.first().waitFor();assert.equal(await homeVideos.count(),6);
 assert.equal(await homeVideos.first().getAttribute('href'),newestVideo,'Home and Creator Feed use the same latest upload');
 await board.getByRole('button',{name:'Planner news'}).click();assert(!await homeVideos.first().isVisible());assert(await board.locator('#homePlannerNews').isVisible());
 await board.getByRole('button',{name:'Videos',exact:true}).click();assert(await homeVideos.first().isVisible());assert(!await board.locator('#homePlannerNews').isVisible());
 await board.getByRole('button',{name:'All',exact:true}).click();
 const rosterTab=board.getByRole('tab',{name:'Characters',exact:true});
 await rosterTab.focus();await page.keyboard.press('ArrowRight');
 await board.locator('#homeActivities .tracker-dashboard').waitFor();assert(!await board.locator('#homeCharactersPanel').isVisible());assert(await homeVideos.first().isVisible());
 await board.getByRole('tab',{name:'Daily timers'}).focus();await page.keyboard.press('ArrowLeft');assert(await board.locator('#homeCharactersPanel').isVisible());
 await page.locator('#changeJsonBtn').click();await page.locator('#jsonInput').fill('{invalid');await page.locator('#parseBtn').click();assert(await page.locator('#error').isVisible());assert(!requests.some(url=>url.includes('beanstalk-engine.js')),'Invalid imports do not download the account engine');
 // Synthetic fixture: no personal save, authentication or private client is required in CI.
 const fixture={Research:Array.from({length:19},()=>[]),OptionsListAccount:Array(77).fill(null)};
 fixture.Research[7][2]=5;fixture.Research[7][8]=0;
 fixture.OptionsListAccount[55]=1;fixture.OptionsListAccount[76]=0;
 failEngine=true;await page.locator('#jsonInput').fill(JSON.stringify(fixture));await page.locator('#parseBtn').click();await page.waitForFunction(()=>!document.getElementById('parseBtn').disabled);assert.match(await page.locator('#error').innerText(),/could not load/);assert.equal(await page.locator('#jsonInput').inputValue(),JSON.stringify(fixture));
 await page.locator('#parseBtn').click();await page.waitForFunction(()=>!document.getElementById('parseBtn').disabled&&document.getElementById('jsonInput').value==='');assert(await page.locator('#changeJsonBtn').isVisible());
 assert(!requests.some(url=>url.includes('planner.features.')),'Import and Home alerts work without downloading every tool');
 const visibleDailies=dailySummary.locator('.home-daily-tile');
 const visibleDailyIds=()=>visibleDailies.evaluateAll(rows=>rows.map(row=>row.dataset.daily));
 assert.deepEqual(await visibleDailyIds(),['blueJelly','research']);
 await dailySummary.getByRole('button',{name:'Collections',exact:true}).click();assert.deepEqual(await visibleDailyIds(),['library']);
 await dailySummary.getByRole('button',{name:'Weekly',exact:true}).click();assert.deepEqual(await visibleDailyIds(),[]);
 assert.match(await dailySummary.locator('#homeDailiesStatus').innerText(),/No open checks/);
 // Exercise the Home presentation independently of the dashboard engine and game balance.
 await page.evaluate(()=>{
  const rows=[
   {id:'daily-reset',key:'daily',section:'timers',status:'waiting',label:'Account daily reset',dueAt:Date.now()+7200000},
   {id:'inactive-timer',key:'closestTrap',section:'timers',status:'clear',label:'Next trap collection'},
   {id:'stamps',key:'stamps',section:'account',status:'ready',label:'Stamps',page:'stamps',group:'World 1',details:{gildedStamps:2}},
   {id:'cooking',key:'cooking',section:'account',status:'clear',label:'Cooking',group:'World 4'},
   {id:'materials',key:'materialTracker',section:'account',status:'setup',label:'Material Tracker',group:'General'},
   {id:'alchemy',key:'alchemy',section:'account',status:'unknown',label:'Alchemy',group:'World 2'},
  ].map(row=>({...row,enabled:true}));
  window.Dashboard.loadHomeTrackers=raw=>{
   const complete=(raw.data||raw).Research[7][2]===0;
   const result=rows.map(row=>complete&&row.id==='stamps'?{...row,status:'clear',details:null}:row);
   return {promise:Promise.resolve({rows:result}),cancel(){}};
  };
 });
 await dailySummary.getByRole('button',{name:'Timers',exact:true}).click();await visibleDailies.first().waitFor();assert.deepEqual(await visibleDailyIds(),['daily-reset']);
 assert.equal(await visibleDailies.locator('[data-home-due-at]').count(),1);
 await dailySummary.getByRole('button',{name:'Alerts',exact:true}).click();assert.deepEqual(await visibleDailyIds(),['stamps']);
 assert.equal(await dailySummary.locator('.home-alert-group h3').innerText(),'World 1');
 assert.match(await visibleDailies.innerText(),/2 Gilded Stamps available/);
 await dailySummary.getByRole('button',{name:'Daily',exact:true}).click();
 await dailySummary.getByRole('link',{name:/Blue Jellyfish/}).click();
 await page.locator('#cookBlueJelly').waitFor();assert.match(page.url(),/#\/blueJellyMeals$/);
 assert.equal(await page.getByRole('tab',{name:'Blue Jellyfish',exact:true}).getAttribute('aria-selected'),'true');
 await page.getByRole('tab',{name:'Meals',exact:true}).click();
 await page.goBack();await dailySummary.waitFor();
 await dailySummary.getByRole('link',{name:/Blue Jellyfish/}).click();await page.locator('#cookBlueJelly').waitFor();
 await page.goBack();await dailySummary.waitFor();
 const beforeImportRoute=page.url();fixture.Research[7][2]=0;
 await page.locator('#changeJsonBtn').click();await page.locator('#jsonInput').fill(JSON.stringify(fixture));await page.locator('#parseBtn').click();assert.equal(page.url(),beforeImportRoute,'Save refresh does not add an intermediate route');
 await dailySummary.locator('[data-daily="research"]').waitFor({state:'detached'});
 assert.deepEqual(await visibleDailyIds(),['blueJelly'],'Completed activities disappear when a new save is applied');
 await dailySummary.getByRole('button',{name:'Alerts',exact:true}).click();
 await dailySummary.getByText('No active alerts in this save.',{exact:true}).waitFor();
 assert.equal(await visibleDailies.count(),0,'Resolved alerts also disappear on a fresh save');
 const navigate=key=>page.evaluate(key=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:key})),key);
 await navigate('statues');
 await page.locator('[data-statue-tab]').first().waitFor();
 const boosts=await page.evaluate(()=>RemainingWorlds.statues({
  Lv0_0:[100],CharacterClass_0:4,SL_0:{56:50,647:0},StatueLevels_0:[[1,0]],
 }).boostStatus);
 assert.equal(boosts['Voidwalker statue talent'].state,'owned','Cold Statues route loads the learned talent');
 assert.match(boosts['Voidwalker statue talent'].detail,/Lv 50/);
 assert.equal(boosts['Statue Metallurgy'].state,'missing','An unlearned talent cannot show as owned');
 await navigate('alchemy');
 await page.waitForFunction(()=>PlannerFeatures.toolsReady('alchemy'));
 const caps=await page.evaluate(()=>({
  explanations:BubbleOptimizer.model({},ALCHEMY_CATALOG).rows.filter(row=>row.evidence).length,
  standaloneViewLoaded:!!window.ShadowCaps,
  stampsLoadData:PlannerFeatureBundles.routes.stamps.includes('shadow-cap-data'),
 }));
 assert(caps.explanations>0,'Cold Alchemy route has its cap explanations');
 assert.equal(caps.standaloneViewLoaded,false,'Cap data can load independently of the Shadow Caps page');
 assert(caps.stampsLoadData,'Stamps requests cap data on direct navigation');
 await page.locator('#navHome').click();
 assert(requests.filter(u=>u.includes('beanstalk-engine.js')).every(u=>new URL(u).searchParams.has('v')),'Lazy resources share the release cache version');
 await page.locator('#quickNotesToggle').click();await page.evaluate(()=>{window.testStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='idleon-planner-quick-notes-v1')throw new DOMException('Quota','QuotaExceededError');return window.testStorageSet.call(this,key,value);};});
 await page.locator('#quickNotesInput').fill('Keep this unsaved draft');await page.locator('#quickNotesRecovery').waitFor();assert.match(await page.locator('.quick-notes-status').innerText(),/Not saved/);assert.equal(await page.evaluate(()=>localStorage.getItem('idleon-planner-quick-notes-v1')),null);
 const download=page.waitForEvent('download');await page.locator('#quickNotesDownload').click();assert.equal((await download).suggestedFilename(),'idleon-notes.txt');
 await page.evaluate(()=>{Storage.prototype.setItem=window.testStorageSet;});await page.locator('#quickNotesRetry').click();await page.locator('#quickNotesRecovery').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>localStorage.getItem('idleon-planner-quick-notes-v1')),'Keep this unsaved draft');assert.equal(await page.locator('.quick-notes-status').innerText(),'Saved locally');
 // Deliberate user preference wins over the responsive default after reload.
 await page.reload();assert(!await page.locator('#quickNotes').evaluate(e=>e.classList.contains('collapsed')));
 await page.locator('#quickNotesToggle').click();await page.setViewportSize({width:320,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const csp=await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');assert.match(csp,/script-src-attr 'none'/);assert.match(csp,/'strict-dynamic'/);assert.match(csp,/'sha256-/);
 assert.equal(await page.evaluate(()=>!!window.unsafeInlineScript),false,'Unexpected inline script blocks must be rejected');
 assert.equal(await page.evaluate(()=>{const b=document.createElement('button');b.setAttribute('onclick','window.unsafeInlineExecuted=true');document.body.append(b);b.click();b.remove();return !!window.unsafeInlineExecuted;}),false,'Inline event injection is blocked');
 assert.deepEqual(errors,[]);assert.equal(await page.locator('script[src^="planner.bundle.js"]').count(),1);assert.equal(await page.locator('link[href^="planner.bundle.css"]').count(),1);
 assert(!requests.some(url=>url.startsWith('https://raw.githubusercontent.com/')),'Local preview uses its own feed');

 const feedUrl='https://raw.githubusercontent.com/Sovixxa/sovixxas-idleon-planner/refs/heads/creator-feed/creator-feed.json';
 const fallback=JSON.parse(fs.readFileSync(path.join(root,'creator-feed.json'),'utf8'));
 const channel={...fallback.channels[0],name:'Scheduled feed fixture'};
 let publishedSnapshot={channels:[channel]};
 await page.route(feedUrl,route=>route.fulfill({json:publishedSnapshot,headers:{'access-control-allow-origin':'*'}}));
 await page.goto(publishedBase+'#/credits');
 await page.waitForFunction(()=>window.CreatorFeed);
 const publishedChannels=()=>page.evaluate(()=>window.CreatorFeed.loadChannels());
 assert.equal((await publishedChannels())[0].name,channel.name,'The public planner prefers the scheduled feed');
 assert(!requests.includes(publishedBase+'creator-feed.json'),'The fallback is loaded only when needed');
 publishedSnapshot={channels:null};
 assert.equal((await publishedChannels())[0].name,fallback.channels[0].name,'An invalid scheduled feed uses the Pages snapshot');
 assert(requests.includes(publishedBase+'creator-feed.json'));
 console.log('Built release: deep links, Back/Forward, reload, skip/focus, lazy import and retry, note quota recovery/download, mobile preference, CSP and subpath assets pass.');
 }finally{await browser.close();}})().catch(error=>{console.error(error.name,String(error.message).split('Call log:')[0]);process.exitCode=1;});
