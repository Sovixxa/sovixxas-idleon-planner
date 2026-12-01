'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
let requestHandler, startServer;
const watched=[], refreshes=[], intervals=[], snapshots=new Map();
const seedPath=path.join(__dirname,'creator-feed.json');
let seed=Buffer.from('{"channels":[]}');
const fakeFs={...fs,
 readFile(file,done){
  if(file===seedPath)return done(null,seed);
  if(snapshots.has(file))return done(null,snapshots.get(file));
  return fs.readFile(file,done);
 },
 watchFile(file){watched.push(path.basename(file));},watch(){return{};}
};
const context={
 __dirname,Buffer,URL,console:{log(){},warn(){}},process:{env:{JELLY_NO_OPEN:'1'},platform:process.platform},
 setTimeout,clearTimeout,setInterval(callback,delay){intervals.push({callback,delay});return{unref(){}};},
 require(name){
  if(name==='http')return{createServer(fn){requestHandler=fn;return{listen(_port,_host,callback){startServer=callback;}};}};
  if(name==='child_process')return{execFile(command,args,_options,callback){refreshes.push({command,args,callback});}};
  return name==='fs'?fakeFs:require(name);
 }
};
vm.runInNewContext(fs.readFileSync('server.js','utf8'),context);
function request(url,options={}){return new Promise(resolve=>{requestHandler({url,method:'GET',headers:{host:'127.0.0.1:3000'},...options},{setHeader(){},writeHead(status){this.status=status;},end(body){resolve({status:this.status,body:String(body)});}});});}
async function testCreatorFeed(){
 startServer();
 assert.equal(refreshes.length,1,'Creator Feed refresh starts with the server');
 const [refresh]=refreshes, [timer]=intervals;
 const [script,output,cache,previous,previousCache]=refresh.args;
 assert.equal(refresh.command,process.platform==='win32'?'python':'python3');
 assert.equal(script,path.join(__dirname,'scripts','refresh-creator-feed.py'));
 assert.equal(output,'--output');assert.equal(previous,'--previous');assert.equal(previousCache,cache);
 assert.equal(timer.delay,6*60*60*1000);
 timer.callback();
 assert.equal(refreshes.length,1,'Creator Feed refreshes do not overlap');
 assert.deepEqual(await request('/creator-feed.json'),{status:200,body:String(seed)});
 const cached=Buffer.from('{"channels":[],"cached":true}');
 snapshots.set(cache,cached);
 assert.deepEqual(await request('/creator-feed.json?v=1'),{status:200,body:String(cached)});
 assert.equal((await request('/'+path.basename(cache))).status,403);
 refresh.callback(Object.assign(new Error('Python unavailable'),{code:'ENOENT'}));
 timer.callback();
 assert.equal(refreshes.length,2,'Creator Feed retries at the next interval after a failure');
 seed=Buffer.from('{"channels":[],"filterVersion":1}');
 assert.deepEqual(await request('/creator-feed.json'),{status:200,body:String(seed)},'Changing the seed invalidates the old cache');
}
(async()=>{assert.equal((await request('/%')).status,400);assert.equal((await request('/%00')).status,400);assert.equal((await request('/%0A')).status,400);assert.equal((await request('/.git/config')).status,403);assert.equal((await request('/%2eenv')).status,403);assert.equal((await request('/__status',{headers:{host:'evil.example:3000'}})).status,403);assert.equal((await request('/__pull',{method:'POST',headers:{host:'127.0.0.1:3000',origin:'https://evil.example'}})).status,403);assert.equal((await request('/index.html',{method:'POST'})).status,405);assert.equal((await request('/index.html',{method:'HEAD'})).status,200);assert.equal((await request('/%E0%A4%A')).status,400);assert.equal((await request('/../outside')).status,403);assert.equal((await request('/__status')).status,200);for(const name of ['arcade-pages.js','progression-pages.js','endgame-models.js','quests-v5.js'])assert(watched.includes(name),name);console.log('Server: malformed URLs handled, traversal blocked, later requests work, current modules watched');})().catch(e=>{console.error(e);process.exitCode=1;});
testCreatorFeed().then(()=>console.log('Server: Creator Feed refresh schedule, cache and fallback work')).catch(error=>{console.error(error);process.exitCode=1;});
