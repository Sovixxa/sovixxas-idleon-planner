'use strict';
const fs=require('fs'),path=require('path'),esbuild=require('esbuild');
const featureGroups={
 'account':{scripts:['bonus-systems','outpost-eta-data','outpost-eta-model','outpost-eta']},
 'skills':{scripts:['afk-tester'],styles:['afk-tester']},
 'community-sheets':{scripts:['community-sheet-data','community-sheets'],styles:['community-sheets']},
 'shadow-cap-data':{scripts:['shadow-caps-data']},
 'shadow-caps':{scripts:['shadow-caps'],styles:['shadow-caps']},
 'pocket-watches':{scripts:['pocket-watches'],styles:['pocket-watches']},
 'qol-recommendations':{scripts:['qol-recommendations'],styles:['qol-recommendations']},
 'item-names':{scripts:['item-name-data']},
 'greenstacks':{scripts:['greenstack-sources','greenstack-icons','greenstack-items','greenstacks'],styles:['greenstacks']},
 'character-talents':{scripts:['talents-data','character-talents'],styles:['character-talents']},
 'equipment':{scripts:['equipment-data','equipment-stones-data','equipment-slot-check','equipment-overview','cape-vine'],styles:['equipment-overview','cape-vine']},
 'stat-items':{scripts:['stat-item-data','stat-items']},
 'dashboard':{scripts:['dailies-data','dailies-model','dailies','dashboard-config','dashboard-model','dashboard-assets','dashboard-details','dashboard'],styles:['dailies','dashboard','dashboard-details']},
};
const defaultGroups=['features','item-names'];
const capGroups=[...defaultGroups,'shadow-cap-data'];
const featureRoutes={
 home:[],credits:[],creatorFeed:[],
 homeTimers:['dashboard'],
 import:['account','dashboard'],
 skills:['skills'],
 communitySheets:['community-sheets'],
 shadowCaps:['shadow-cap-data','shadow-caps'],
 alchemy:capGroups,
 alchemyCollection:capGroups,
 stamps:capGroups,
 stampCollection:capGroups,
 pocketWatches:['pocket-watches'],
 qolRecommendations:['qol-recommendations'],
 greenstacks:['item-names','greenstacks'],
 characters:['character-talents'],
 statues:[...defaultGroups,'character-talents'],
 equipment:['equipment'],
 capeVine:['equipment'],
 loadouts:[...defaultGroups,'stat-items'],
};
function runtimeFiles(out){
 const dropTables=['monsterDrops','monsters','shared-data'].map(name=>'vendor/idleon-toolbox/data/website-data/'+name+'.json');
 for(const file of dropTables){
  if(!fs.statSync(path.join(out,file),{throwIfNoEntry:false})?.isFile())throw new Error('Static build is missing: '+file);
 }
 const files=new Set(['firebase-modules.js','creator-feed.json',...dropTables,
  ...fs.readdirSync(out).filter(name=>name.endsWith('-worker.js'))]);
 for(const file of files){
  if(!file.endsWith('.js'))continue;
  const source=fs.readFileSync(path.join(out,file),'utf8');
  for(const [,args] of source.matchAll(/\bimportScripts\(([^)]*)\)/g)){
   for(const [,dependency] of args.matchAll(/["']([\w./-]+\.js)(?:\?[^"']*)?["']/g)){
    files.add(path.posix.join(path.posix.dirname(file),dependency));
   }
  }
 }
 return [...files].sort();
}
module.exports=function bundle(out,version){
 const file=path.join(out,'index.html');let html=fs.readFileSync(file,'utf8');const regular=[],deferred=[],css=[];
 html=html.replace(/<script\b([^>]*?)src="([^"\s]+)"([^>]*)><\/script>/g,(tag,before,url,after)=>{
  if(/^(?:https?:)?\/\//.test(url))return tag;const file=url.split('?')[0];if(!file.endsWith('.js'))return tag;
  (/\bdefer\b/.test(before+after)?deferred:regular).push(file);return '';
 });
 const scripts=[...regular,...deferred];
 const shell=new Set(['image-fallbacks.js','engine.js','feature-loader.js','save-clock.js','planner-qol.js','live-reload.js','analytics-config.js','analytics.js','creator-feed.js','home-bulletin.js','app.js','back-to-top.js','hug-button.js','live-sync.js','live-sync-ui.js']);
 const features=scripts.filter(f=>!shell.has(f));
 html=html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g,tag=>{const url=tag.match(/href="([^"\s]+)"/)?.[1];if(!url||/^(?:https?:)?\/\//.test(url))return tag;css.push(url.split('?')[0]);return '';});
 const shellStyles=new Set(['styles.css','credits.css','live-sync.css','planner-qol.css','ambient-background.css','back-to-top.css','hug-button.css','creator-feed.css','home-bulletin.css']);
 const featureStyles=css.filter(f=>!shellStyles.has(f));
 const read=f=>fs.readFileSync(path.join(out,f),'utf8');
 const javascript=files=>files.map(f=>'\n;/* '+f+' */\n'+read(f)).join('\n');
 const stylesheets=files=>files.map(read).join('\n');
 const write=(file,code,loader)=>fs.writeFileSync(path.join(out,file),esbuild.transformSync(code,{loader,minify:true,target:'es2022',legalComments:'none'}).code);
 const usedScripts=new Set(),usedStyles=new Set(),bundles={};
 function collect(names,files,used,ext){
  const selected=new Set((names||[]).map(name=>name+ext));
  for(const name of selected){
   if(!files.includes(name)||used.has(name))throw new Error('Invalid feature bundle source: '+name);
   used.add(name);
  }
  return files.filter(file=>selected.has(file));
 }
 function feature(name,sources,styles){
  const assets=bundles[name]={js:'planner.'+name+'.js'};
  write(assets.js,javascript(sources),'js');
  if(styles.length){assets.css='planner.'+name+'.css';write(assets.css,stylesheets(styles),'css');}
 }
 for(const [name,group] of Object.entries(featureGroups)){
  feature(name,collect(group.scripts,features,usedScripts,'.js'),collect(group.styles,featureStyles,usedStyles,'.css'));
 }
 feature('features',features.filter(file=>!usedScripts.has(file)),featureStyles.filter(file=>!usedStyles.has(file)));
 bundles.features.requires=['account'];
 const config={bundles,routes:featureRoutes,defaultGroups};
 write('planner.bundle.js','window.PlannerFeatureBundles='+JSON.stringify(config)+';\n'+javascript(scripts.filter(f=>shell.has(f))),'js');
 write('planner.bundle.css',stylesheets(css.filter(f=>shellStyles.has(f))),'css');
 html=html.replace('</head>','<link rel="stylesheet" href="planner.bundle.css?v='+version+'">\n</head>').replace('</body>','<script src="planner.bundle.js?v='+version+'"></script>\n</body>');fs.writeFileSync(file,html);
 const lazy=['beanstalk-engine.js','decoder-cache.js',...Object.values(bundles).flatMap(({js,css})=>css?[js,css]:[js])];
 fs.writeFileSync(path.join(out,'release-manifest.json'),JSON.stringify({version,scripts,styles:css,shell:scripts.filter(f=>shell.has(f)),features,lazy,runtime:runtimeFiles(out)}));
 console.log('Built the planner shell and '+Object.keys(bundles).length+' on-demand feature bundles.');
};
