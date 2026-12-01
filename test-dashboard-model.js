'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const defaults=require('./dashboard-config'),model=require('./dashboard-model');
const saveClock=require('./save-clock');
const logs=[],context={Date,structuredClone,console:{log(){},warn(){},error(...args){logs.push(args.map(x=>x?.message||String(x)).join(' '));}}};vm.createContext(context);
for(const file of ['save-clock.js','dashboard-math.js','dashboard-model.js','dashboard-timers.js','dashboard-config.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const config=model.settings(defaults,{}),registry=model.registry(config);
const now=Date.UTC(2026,10,30),savedAt=now-3*86400000;
const data={TimeAway:JSON.stringify({GlobalTime:savedAt/1000,Player:savedAt/1000-2700})};
assert.deepEqual(model.snapshotTime({data:JSON.stringify(data),lastUpdated:now},now),{at:savedAt,known:true});
assert.deepEqual(model.snapshotTime({},now),{at:now,known:false});
assert.equal(saveClock.afkSeconds(savedAt,(savedAt/1000-3600)/1000,now),3600);
assert.equal(saveClock.afkSeconds(savedAt,undefined,now),null);
assert.equal(registry.length,97);assert.equal(new Set(registry.map(e=>e.id)).size,97);
assert.deepEqual(['account','characters','timers'].map(s=>registry.filter(e=>e.section===s).length),[45,16,36]);
const custom=model.settings(defaults,{account:{'World 2':{alchemy:{checked:false,options:[{name:'liquids',checked:false,props:{value:900}}]}}}});
assert.equal(custom.account['World 2'].alchemy.checked,false);assert.equal(custom.account['World 2'].alchemy.options.find(o=>o.name==='liquids').props.value,100);
assert.notEqual(defaults.account['World 2'].alchemy.options.find(o=>o.name==='liquids').props.value,100);
context.raw=JSON.parse(fs.readFileSync('../example json.txt','utf8'));const original=JSON.stringify(context.raw);
vm.runInContext(`config=DashboardModel.settings(DashboardDefaults,{});for(const e of DashboardModel.registry(config)){e.config.checked=true;for(const o of e.config.options||[]){if(Object.hasOwn(o,'checked'))o.checked=true;if(o.props?.value&&typeof o.props.value==='object')for(const k of Object.keys(o.props.value))o.props.value[k]=true;}}result=DashboardModel.calculate(raw,config,DashboardMath);`,context);
assert.deepEqual(Array.from(context.result.errors),[]);assert.deepEqual(logs,[],'Parsers must not silently fall back on the example save');
assert.equal(JSON.stringify(context.raw),original,'Calculations do not mutate the save');assert.equal(context.Date,Date,'Date is restored');assert.equal(context.localStorage,undefined);
assert.equal(context.result.rows.filter(r=>r.section==='characters').length,16*context.result.characters.length);
assert.equal(context.result.rows.filter(r=>r.section==='timers').length,36);
assert.equal(context.result.rows.filter(r=>r.status==='unknown').length,0);
assert(context.result.rows.filter(r=>r.section==='timers').every(r=>r.dueAt==null||Number.isFinite(r.dueAt)));
const timerRow=key=>context.result.rows.find(r=>r.section==='timers'&&r.key===key);
const sailingPeriod=6*60*60*1000;
assert.equal(timerRow('sailingTrades').dueAt,(Math.floor(context.result.stamp.at/sailingPeriod)+1)*sailingPeriod);
assert.equal(timerRow('sailingTrades').status,'waiting');
assert.equal(timerRow('library').page,'library');
context.empty={};vm.runInContext('emptyResult=DashboardModel.calculate(empty,config,DashboardMath)',context);assert(context.emptyResult.rows.every(r=>r.status==='unknown'));
vm.runInContext(`timer=DashboardTimers.calculate({key:'daily',group:'General',config:{}},{timeAway:{ShopRestock:10}},[],{},1000,{TimeAway:{}})`,context);assert.equal(context.timer.dueAt,11000);assert.equal(context.timer.status,'waiting');
vm.runInContext(`timer=DashboardTimers.calculate({key:'daily',group:'General',config:{}},{timeAway:{}},[],{},1000,{TimeAway:{}})`,context);assert.equal(context.timer.status,'unknown');
const sailingTimer=trades=>context.DashboardTimers.calculate(
 {key:'sailingTrades',group:'World 5',config:{}},
 {finishedWorlds:{World4:true},sailing:{trades}},[],{},savedAt,{Sailing:[]}
);
const activeTrade={date:new Date(savedAt),rawName:'Active'};
const nextTrade={date:new Date(savedAt+sailingPeriod),rawName:'Next'};
const rotation=sailingTimer([activeTrade,nextTrade]);
assert.equal(rotation.dueAt,savedAt+sailingPeriod,'A window that starts exactly at the saved time is already active');
assert.equal(rotation.details.item,'Next');
assert.equal(sailingTimer([activeTrade]).status,'clear');
console.log('Dashboard model: all 97 groups, all alert options, character expansion, save immutability, no parser fallbacks, sparse-save handling, settings validation and timer boundaries passed.');
const royalCap=(connectedNodes,hoursToNodeCap=null)=>context.DashboardTimers.calculate(
 {key:'royalNodeCap',group:'General',config:{}},
 {royalGuardian:{outposts:[{connectedNodes,hoursToNodeCap}]}},[],{},1000,{RoyalG:[]}
);
assert.equal(royalCap([{exhausted:false,drainRate:0}]).status,'clear');
assert.equal(royalCap([{exhausted:true,drainRate:0}]).status,'ready');
assert.equal(royalCap([{exhausted:false,drainRate:1}],2).dueAt,7201000);
