'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {verifyDeployment}=require('./check-deployment.cjs');

(async()=>{
 const root=path.join(__dirname,'dist'),url='https://example.test/planner/';
 let missingFile,stale=false,corrupt=false;
 const fetcher=async request=>{
  const name=request.pathname.replace('/planner/','')||'index.html';
  if(name===missingFile)return new Response('',{status:404});
  if(stale&&name==='release-manifest.json')return Response.json({version:'old'});
  if(corrupt&&name==='planner.bundle.css')return new Response('wrong CSS');
  return new Response(fs.readFileSync(path.join(root,name)));
 };
 await verifyDeployment(url,{fetcher});
 const dropTables=['monsterDrops','monsters','shared-data'].map(name=>'vendor/idleon-toolbox/data/website-data/'+name+'.json');
 for(const file of ['planner.bundle.js','beanstalk-engine.js','decoder-cache.js','bonus-worker.js','dashboard-worker.js','dashboard-model.js','firebase-modules.js','creator-feed.json',...dropTables]){
  missingFile=file;
  await assert.rejects(verifyDeployment(url,{fetcher}),{message:'Deployment resource failed: '+file});
 }
 missingFile=null;
 stale=true;
 await assert.rejects(verifyDeployment(url,{fetcher}),/stale release/);
 stale=false;
 corrupt=true;
 await assert.rejects(verifyDeployment(url,{fetcher}),/Deployment bytes differ/);
 console.log('Deployment verification rejects stale releases, changed bytes, and missing runtime assets including True DR tables.');
})().catch(e=>{console.error(e);process.exitCode=1;});
