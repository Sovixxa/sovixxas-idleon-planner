'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const origin='http://localhost:7336';
const settingsKey='idleon-planner-qol-v1';
const snapshotKey='idleon-planner-snapshot-v1';
const quickNotesKey='idleon-planner-quick-notes-v1';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'};

(async()=>{
  const browser=await chromium.launch();
  try{
    const context=await browser.newContext();
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname.startsWith('/__'))return route.fulfill({body:'{}',contentType:'application/json'});
      const file=path.resolve(__dirname,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      return route.fulfill({body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'});
    });
    const first=await context.newPage(),second=await context.newPage();
    const readSettings=(page=first)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),settingsKey);
    const navigate=(page,name)=>page.evaluate(name=>window.dispatchEvent(new CustomEvent('idleon:navigate',{detail:name})),name);
    await first.goto(origin+'/#/home');
    await second.goto(origin+'/#/credits');
    await first.locator('#qolNotesOpen').click();
    await second.locator('#qolNotesOpen').click();
    assert.equal(await first.locator('#qolPageNote').getAttribute('maxlength'),'100000');
    await Promise.all([
      first.locator('#qolPageNote').fill('First tab note'),
      second.locator('#qolPageNote').fill('Second tab note'),
    ]);
    await first.waitForFunction(key=>{
      const notes=JSON.parse(localStorage.getItem(key))?.notes;
      return notes?.home==='First tab note'&&notes?.credits==='Second tab note';
    },settingsKey);
    await second.locator('[data-close]').click();
    await navigate(second,'shadowCaps');
    await second.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.lastPage==='shadowCaps',settingsKey);
    assert.equal(await first.evaluate(()=>window.plannerQoL.lastPage()),'home');
    assert.deepEqual((await readSettings()).notes,{home:'First tab note',credits:'Second tab note'});
    await first.locator('[data-close]').click();

    await first.locator('#quickNotesInput').fill('First shared note');
    await second.waitForFunction(()=>document.getElementById('quickNotesInput').value==='First shared note');
    await second.locator('#quickNotesInput').fill('Note edited in the other tab');
    await first.waitForFunction(()=>document.getElementById('quickNotesInput').value==='Note edited in the other tab');
    await first.evaluate(key=>localStorage.setItem(key,'Newer note before notification'),quickNotesKey);
    await first.locator('#quickNotesInput').fill('Stale draft');
    await first.getByText(/Quick Notes changed elsewhere/).waitFor();
    assert.equal(await first.evaluate(key=>localStorage.getItem(key),quickNotesKey),'Newer note before notification');
    assert.equal(await first.locator('#quickNotesInput').inputValue(),'Stale draft');
    for(const width of [1280,390]){
      await first.setViewportSize({width,height:844});
      assert(await first.locator('#quickNotesLoadSaved').evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.width>0&&rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight;
      }));
    }
    await first.locator('#quickNotesLoadSaved').click();
    assert.equal(await first.locator('#quickNotesInput').inputValue(),'Newer note before notification');
    await first.setViewportSize({width:1280,height:844});

    await first.evaluate(key=>{
      const settings=JSON.parse(localStorage.getItem(key));
      settings.notes.home='x'.repeat(100001);
      settings.favorites=['credits'];
      settings.goals=[{id:'legacy',name:'Existing goal',page:'characters',current:12,target:200,metric:'character:0',account:'unnamed-export'}];
      localStorage.setItem(key,JSON.stringify(settings));
    },settingsKey);
    await first.reload();
    await first.locator('#qolNotesOpen').click();
    assert.equal((await first.locator('#qolPageNote').inputValue()).length,100001);
    await first.locator('[data-close]').click();
    await navigate(first,'credits');
    await first.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.lastPage==='credits',settingsKey);
    assert.deepEqual((await readSettings()).favorites,['credits']);

    const importSummary=(raw)=>first.evaluate(async raw=>{
      window.BonusSystems.getRowsAsync=async()=>({});
      await window.plannerQoL.onImport(raw);
    },raw);
    await importSummary({Lv0_0:[100]});
    await importSummary({Lv0_0:[101]});
    await first.locator('#qolChangesOpen').click();
    assert.match(await first.locator('.qol-dialog').innerText(),/Load a save with character names/);
    assert.equal(await first.locator('.qol-change').count(),0);
    await first.locator('[data-close]').click();
    assert.equal((await readSettings()).goals[0].current,12);
    await first.locator('#qolSearchOpen').click();
    await first.locator('#qolQuery').fill('Character 1');
    await first.locator('[data-track]').click();
    assert(await first.locator('#qolGoalForm [name=current]').isEditable());
    await first.getByRole('button',{name:'Save goal'}).click();
    await first.getByRole('heading',{name:'Goals & checklist'}).waitFor();
    await first.locator('[data-close]').click();
    await importSummary({Lv0_0:[102]});
    assert.deepEqual((await readSettings()).goals.map(goal=>[goal.current,goal.metric]),[[12,'character:0'],[101,undefined]]);

    await importSummary({charNames:['Example'],data:{Lv0_0:[120]}});
    await first.locator('#qolSearchOpen').click();
    await first.locator('#qolQuery').fill('Example');
    await first.locator('[data-track]').click();
    assert.equal(await first.locator('#qolGoalForm [name=current]').getAttribute('readonly'),'');
    await first.getByRole('button',{name:'Save goal'}).click();
    await first.getByRole('heading',{name:'Goals & checklist'}).waitFor();
    await first.locator('[data-close]').click();
    await importSummary({charNames:['Different'],data:{Lv0_0:[600]}});
    assert.equal((await readSettings()).goals[2].current,120);
    await importSummary({charNames:['Example'],data:{Lv0_0:[121]}});
    assert.equal((await readSettings()).goals[2].current,121);
    await first.locator('#qolChangesOpen').click();
    assert.match(await first.locator('.qol-change').innerText(),/120 → 121/);
    assert.equal(await first.locator('.qol-change').getByText('Example',{exact:true}).count(),1);
    await first.evaluate(()=>{
      window.BonusSystems.getRowsAsync=()=>new Promise((_,reject)=>{window.rejectComparison=reject;});
      void window.plannerQoL.onImport({charNames:['Different'],data:{Lv0_0:[601]}});
    });
    await first.getByText('Reading save comparison…',{exact:true}).waitFor();
    assert.equal(await first.locator('.qol-change').count(),0);
    await first.evaluate(()=>window.rejectComparison(new Error('Decode failed')));
    await first.getByText('Could not compare this save.',{exact:true}).waitFor();
    assert.equal(await first.locator('.qol-change').count(),0);
    await first.locator('[data-close]').click();

    await first.evaluate(()=>{
      window.BonusSystems.getRowsAsync=()=>new Promise(resolve=>{window.finishOlderImport=()=>resolve({});});
      window.olderImport=window.plannerQoL.onImport({charNames:['Example'],data:{Lv0_0:[101]}});
    });
    await second.evaluate(async()=>{
      window.BonusSystems.getRowsAsync=async()=>({});
      await window.plannerQoL.onImport({charNames:['Example'],data:{Lv0_0:[130]}});
    });
    await first.evaluate(()=>{window.finishOlderImport();return window.olderImport;});
    assert.equal((await readSettings()).goals[2].current,130);
    assert.equal(await first.evaluate(key=>JSON.parse(localStorage.getItem(key+':Example')).rows['character:0'].value,snapshotKey),130);
    assert.match(await first.locator('.qol-home-goals').innerText(),/130 \/ 121/);

    await first.evaluate(key=>{
      const legacy=window.PlannerQoL.snapshot({charNames:['Legacy'],data:{Lv0_0:[300]}},{});
      localStorage.setItem(key,JSON.stringify(legacy));
    },snapshotKey);
    await first.reload();
    await importSummary({charNames:['Different'],data:{Lv0_0:[602]}});
    assert(await first.evaluate(key=>!!localStorage.getItem(key),snapshotKey));
    await importSummary({charNames:['Legacy'],data:{Lv0_0:[301]}});
    await first.locator('#qolChangesOpen').click();
    assert.match(await first.locator('.qol-change').innerText(),/300 → 301/);
    assert(await first.evaluate(key=>localStorage.getItem(key)===null&&!!localStorage.getItem(key+':Legacy')&&!!localStorage.getItem(key+':Different'),snapshotKey));
    await first.locator('[data-close]').click();

    await first.evaluate(()=>{
      const read=File.prototype.text;
      window.backupReads=new Map();
      File.prototype.text=function(){
        if(!this.name.startsWith('slow-'))return read.call(this);
        return new Promise(resolve=>{window.backupReads.set(this.name,async()=>resolve(await read.call(this)));});
      };
    });
    await first.locator('#qolBackupOpen').click();
    const file=first.locator('#qolRestore'),backupStatus=first.locator('#qolBackupStatus');
    const selectBackup=(name,notes,extra={})=>file.setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'idleon-planner-backup',version:1,settings:{notes},extra}))});
    await selectBackup('slow-old.json',{home:'Older note'});
    await first.waitForFunction(()=>window.backupReads.has('slow-old.json'));
    await selectBackup('new.json',{home:'Newest home note',credits:'Newest credits note'});
    await first.locator('#qolApplyRestore').waitFor();
    await first.evaluate(()=>window.backupReads.get('slow-old.json')());
    assert.match(await backupStatus.innerText(),/2 page notes/);
    await first.locator('#qolApplyRestore').click();
    await first.getByText(/^Settings restored\./).waitFor();
    assert.deepEqual((await readSettings()).notes,{home:'Newest home note',credits:'Newest credits note'});

    await selectBackup('slow-closed.json',{home:'Closed note'});
    await first.waitForFunction(()=>window.backupReads.has('slow-closed.json'));
    await first.locator('[data-close]').click();
    await first.locator('#qolBackupOpen').click();
    await first.evaluate(()=>window.backupReads.get('slow-closed.json')());
    assert.equal(await first.locator('#qolApplyRestore').count(),0);
    assert.equal(await backupStatus.innerText(),'');

    await first.evaluate(key=>{
      const settings=JSON.parse(localStorage.getItem(key));
      settings.notes=Object.fromEntries(Array.from({length:17},(_,i)=>['page'+i,'한'.repeat(90000)]));
      localStorage.setItem(key,JSON.stringify(settings));
      const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
      URL.createObjectURL=function(blob){window.auditBackup=blob;return create.call(this,blob);};
      HTMLAnchorElement.prototype.click=function(){if(this.download!=='idleon-planner-backup.json')return click.call(this);};
    },settingsKey);
    await first.locator('#qolExport').click();
    assert((await first.evaluate(()=>window.auditBackup.size))>4000000);
    await first.evaluate(()=>{
      const transfer=new DataTransfer(),picker=document.getElementById('qolRestore');
      transfer.items.add(new File([window.auditBackup],'exported.json',{type:'application/json'}));
      picker.files=transfer.files;picker.dispatchEvent(new Event('change'));
    });
    await first.locator('#qolApplyRestore').click();
    await first.getByText(/^Settings restored\./).waitFor();
    assert.equal(Object.keys((await readSettings()).notes).length,17);

    await first.locator('[data-close]').click();
    await first.evaluate(key=>localStorage.setItem(key,'Newer saved note'),quickNotesKey);
    await first.locator('#quickNotesInput').fill('Draft to keep during restore');
    await first.getByText(/Quick Notes changed elsewhere/).waitFor();
    await first.locator('#qolBackupOpen').click();
    await selectBackup('keep-draft.json',{home:'Restored settings'},{[quickNotesKey]:'Note from backup'});
    await first.locator('#qolApplyRestore').click();
    await first.getByText(/^Settings restored\./).waitFor();
    assert.equal(await first.locator('#quickNotesInput').inputValue(),'Draft to keep during restore');
    await first.locator('[data-close]').click();
    await first.locator('#quickNotesLoadSaved').click();
    assert.equal(await first.locator('#quickNotesInput').inputValue(),'Note from backup');
    await first.locator('#qolBackupOpen').click();

    await first.evaluate(key=>localStorage.setItem(key,'x'.repeat(2700000)),quickNotesKey);
    const largeNotes=Object.fromEntries(Array.from({length:27},(_,i)=>['replacement'+i,'y'.repeat(100000)]));
    await selectBackup('quota-replacement.json',largeNotes);
    await first.locator('#qolApplyRestore').click();
    await first.getByText(/^Settings restored\./).waitFor();
    assert.equal(await first.evaluate(key=>localStorage.getItem(key),quickNotesKey),null);
    assert.equal(await first.locator('#quickNotesInput').inputValue(),'');
    assert.equal(Object.keys((await readSettings()).notes).length,27);

    await first.evaluate(key=>{
      localStorage.setItem(key,'Restored after failure');
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(name==='idleon-dailies-v1')throw new DOMException('Storage is full','QuotaExceededError');
        return set.call(this,name,value);
      };
    },quickNotesKey);
    await selectBackup('quota-rollback.json',{home:'Failed change'},{'idleon-dailies-v1':'new settings'});
    await first.locator('#qolApplyRestore').click();
    await first.getByText(/^Could not restore because browser storage/).waitFor();
    assert.equal(await first.evaluate(key=>localStorage.getItem(key),quickNotesKey),'Restored after failure');
    assert.equal(Object.keys((await readSettings()).notes).length,27);
    await first.locator('[data-close]').click();

    await navigate(first,'home');
    await first.locator('#homeTimersTab').click();
    await first.locator('#homeActivities [data-settings]').click();
    const dashboardFile=first.locator('#trackerImport'),dashboardKey='idleon-tracker-v2:local';
    const selectDashboard=(name,marker)=>dashboardFile.setInputFiles({
      name,mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({account:{},characters:{},timers:{},materialTargets:{[marker]:{lowerBound:1}}})),
    });
    const readDashboard=()=>first.evaluate(key=>JSON.parse(localStorage.getItem(key))?.materials,dashboardKey);
    await selectDashboard('slow-older-tracker.json','old');
    await first.waitForFunction(()=>window.backupReads.has('slow-older-tracker.json'));
    await selectDashboard('latest-tracker.json','latest');
    await first.getByText(/^Settings imported\./).waitFor();
    await first.evaluate(()=>window.backupReads.get('slow-older-tracker.json')());
    assert.deepEqual(await readDashboard(),{latest:{lowerBound:1}});
    await selectDashboard('slow-unmounted-tracker.json','abandoned');
    await first.waitForFunction(()=>window.backupReads.has('slow-unmounted-tracker.json'));
    await navigate(first,'credits');
    await first.evaluate(()=>window.backupReads.get('slow-unmounted-tracker.json')());
    assert.deepEqual(await readDashboard(),{latest:{lowerBound:1}});

    await navigate(first,'jsonCompare');
    const secondSave=first.locator('#jsonCompare1');
    await secondSave.fill('{"test":"kept until Clear"}');
    await first.locator('[data-save-json]').click();
    await first.reload();
    await secondSave.waitFor();
    assert.equal(await secondSave.inputValue(),'{"test":"kept until Clear"}');
    await first.locator('[data-clear]').click();
    await first.reload();
    await secondSave.waitFor();
    assert.equal(await secondSave.inputValue(),'');
    assert.equal(await first.evaluate(()=>localStorage.getItem('idleon-json-compare-last-v1')),null);
    console.log('Planner integrity: concurrent notes and tracked goals, account history, backup ordering, quota recovery, dashboard import lifecycle, and comparison clearing passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
