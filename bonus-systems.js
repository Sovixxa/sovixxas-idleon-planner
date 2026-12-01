(function(root){'use strict';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const num=v=>Number.isFinite(Number(v))?Number(v):0,fmt=v=>num(v).toLocaleString(undefined,{maximumFractionDigits:2});

const words=v=>String(v??'').replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());

const fill=(text,value)=>String(text||'Bonus').replace(/[{}]/g,fmt(value)).replaceAll('@',' ').replaceAll('~',' ').replace(/\s+/g,' ').trim();

const effect=(text,value)=>String(text||'Bonus').replaceAll('+{%',`+${fmt(value)}%`).replaceAll('}x',`${fmt(value)}x`).replaceAll('$%',`${fmt(value)}%`).replaceAll('+{',`+${fmt(value)}`).replaceAll('{',fmt(value)).replaceAll('@',' ').replaceAll('~',' ').replace(/\s+/g,' ').trim();

const monumentTitle=(text,fallback='Monument Bonus')=>words(String(text||fallback).replace(/^\s*\+\{%?\s*/,'').replace(/^\s*\}x\s*/,'').replace(/^\s*\$%\s*/,'').replace(/[{}]/g,'').trim());

let cachedRoot=null,cached=null,cachedRowsRoot=null,cachedRows=null,enrichedRoot=null,enrichedRows=null;

const pendingRows=new Map(),rosters=new WeakMap(),clickers=new WeakMap();

function systems(rawRoot={}){if(rawRoot===cachedRoot&&cached)return cached;cachedRoot=rawRoot;try{cached=root.BeanValueEngine?.systems?.(rawRoot)||new Map();}catch(error){cachedRoot=null;cached=null;throw error;}return cached;}

function row(source,name,effect,level,status='active',icon=null,search=''){if(icon)icon=icon.replace(/(MotherlodeTREE|(?:Bone|Dust|Tach|DungRNG)\d+)\.png$/, '$1_x1.png');return{source,name,effect:String(effect||'Bonus'),level,status,icon,search};}

// Fractal Island catalogue and thresholds verified against the installed client.

function fractalRows(rawRoot){

 const parse=value=>{try{return typeof value==='string'?JSON.parse(value):value;}catch{return null;}};

 const saved=parse(rawRoot?.data)||rawRoot||{},options=parse(saved.OptionsListAccount??saved.OptLacc);

 const hours=Math.max(0,num(options?.[184]));

 const rewards=[

  [24,'Trophy Chance','1 in 100,000 chance for a Trophy per hour of Nothing AFK'],

  [200,'Dungeon Credits and Flurbos','1.25x Dungeon Credits and Flurbos gained'],

  [750,'Kitchen Cost Reduction','30% cheaper Kitchen upgrade costs'],

  [2500,'Sailing Artifact Chance','1.20x chance to find Sailing Artifacts'],

  [10000,'Gold Nuggets','Dirty Shovel digs up +25% more Gold Nuggets'],

  [20000,'Star Talent Points','+100 Star Talent Points'],

  [40000,'Sneaking Stealth','All Ninja Twins get +2% Stealth per Sneaking LV'],

  [60000,'World 7 Bonus (placeholder)','World 7 Bonus... I wonder what it will be...']

 ];

 return rewards.map(([required,name,description])=>({...row('Fractal Island',name,description,

  (hours>=required?'Unlocked':'Locked')+' · '+fmt(hours)+' / '+fmt(required)+' Nothing AFK hours',

  hours>=required?'active':'missing'),required,hours}));

}

function getRows(rawRoot={}){if(rawRoot===enrichedRoot&&enrichedRows)return enrichedRows;if(rawRoot===cachedRowsRoot&&cachedRows)return cachedRows;const d=systems(rawRoot),groups={};

 // Keep character-specific Power of 10 coefficients in the shared bonus catalogue.

 const power10=/pow(?:er)?s?[ _-]*(?:of[ _-]*)?10/i;

 groups.power10Talents=(d.get('players')||[]).flatMap(player=>(player.talents||[]).filter(t=>power10.test(`${t.description} ${t.lvlUpText}`)).map(t=>row(`Talents · ${player.playerName||'Character '+(player.playerID+1)}`,t.name,`${t.getBonusText?.()||t.description} · Per-power coefficient from the saved talent preset; resource scaling is not applied to this value.`,`Lv ${num(t.level)}`,num(t.level)?'active':'missing',`assets/UISkillIcon${t.skillIndex}.png`,'power of 10 pow 10')));

 const crossover=d.get('bubba')?.upgrades?.find(x=>power10.test(x.data?.description||''));

 groups.power10Clickers=crossover?[row('Bubba',crossover.data.name,String(crossover.data.description).replace('{',fmt(num(crossover.data.bonus)*num(crossover.getRealLevel?.()??crossover.level1))),`Lv ${num(crossover.getRealLevel?.()??crossover.level1)}`,crossover.unlocked&&(num(crossover.level1)||num(crossover.level2))?'active':'missing',null,'power of 10 pow 10')]:[];

 const salt=d.get('saltLick');groups.saltLick=(salt?.bonuses||[]).map((x,i)=>row('Salt Lick',`Salt Lick Bonus ${i+1}`,salt.getBonusText?.(i)||fill(x.data?.desc,num(x.level)*num(x.data?.baseBonus)),`Lv ${num(x.level)} / ${num(x.data?.maxLevel)}`,num(x.level)?'active':'missing'));

 const alch=d.get('alchemy');groups.vials=(alch?.vials||[]).map(x=>row('Alchemy Vials',x.name,x.getBonusText?.()||fill(x.description,x.getBonus?.()),`Lv ${num(x.level)}${num(x.level)>=13?' · MAX':''}`,num(x.level)?'active':'missing'));

 const sig=d.get('sigils');groups.sigils=(sig?.sigils||[]).map(x=>row('Alchemy Sigils',x.data?.name,x.getBonusText?.()||fill(x.data?.desc,x.getBonus?.()),num(x.boostLevel)?`Boost ${num(x.boostLevel)}`:num(x.progress)?`${fmt(x.progress)} charge`:'Locked',num(x.boostLevel)||num(x.progress)?'active':'missing'));

 const votes=d.get('votes');groups.votes=(votes?.bonuses||[]).map((x,i)=>{const active=i===num(votes.currentBonusIndex);return row('Weekly Votes',`Vote Bonus ${i+1}`,fill(x.data?.text,x.data?.bonus),active?'Current weekly bonus':'Not active',active?'active':'missing');});

 const kill=d.get('killroy');groups.killroy=kill?Object.entries(kill).filter(([k,v])=>typeof v==='number'||typeof v==='boolean').map(([k,v])=>row('Killroy Prime',words(k),typeof v==='boolean'?(v?'Unlocked':'Locked'):`${fmt(v)}× multiplier`,'Account total',v?'active':'missing')):[];

 const breed=d.get('breeding');groups.shinyPets=(breed?.shinyBonuses||[]).map(x=>row('Shiny Pets',fill(x.data?.text,x.getBonus?.()).replace(/^\+/,''),fill(x.data?.text,x.getBonus?.()),`${num(x.totalLevels)} total shiny levels`,num(x.totalLevels)?'active':'missing'));

 const vault=d.get('upgradeVault');groups.upgradeVault=(vault?.bonuses||[]).map(x=>row('Upgrade Vault',x.data?.name,x.getDescription?.()||fill(x.data?.description_line1,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)} / ${num(x.data?.max_level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing'));

 const gaming=d.get('gaming');groups.gamingPalette=(gaming?.paletteColors||[]).map((x,i)=>{const bonus=gaming.getPaletteBonus?.(i),effect=fill(x.data?.bonus,bonus);return row('Gaming Palette',x.data?.name,effect,`Lv ${num(x.level)}`,num(x.level)&&!/nothing yet/i.test(effect)?'active':'missing');});

 const legend=d.get('legendTalents');groups.legendTalents=(legend?.talents||[]).map(x=>row('Legend Talents',x.data?.name,x.getDesc?.()||fill(x.data?.description,x.getBonus?.()),`Lv ${num(x.level)} / ${num(x.data?.maxLevel)}`,num(x.level)?'active':'missing'));

 const emperor=d.get('emperor');groups.emperorBonuses=(emperor?.emperorBonuses||[]).map(x=>{const value=typeof x.getBonus==='function'?x.getBonus():num(x.data?.bonusValue)*num(x.level),template=x.data?.bonusName,name=String(template||`Emperor Bonus ${num(x.index)+1}`).replace(/^\+?\{%?\s*|^\}x\s*|^\$%\s*/,'').trim();return row('Emperor Bonuses',name,effect(template,value),`Lv ${num(x.level)} · ${num(emperor.emperorKills)} Emperor kills`,num(x.level)?'active':'missing');});

 for(const [key,source] of [['compass','Compass'],['grimoire','Grimoire'],['tesseract','Tesseract']]){const system=d.get(key),upgrades=system?.upgrades||[];groups[key]=upgrades.map(x=>{let description=x.data?.description||'Upgrade bonus';try{description=x.getDescription?.(upgrades)||description;}catch{}const max=num(x.data?.maxLevel??x.data?.max_level),level=num(x.level),levelText=`Lv ${level}${max&&max<999999?` / ${max}`:''}`;return row(source,x.data?.name||`${source} Upgrade ${num(x.id)+1}`,description,x.unlocked?levelText:`Locked · ${levelText}`,x.unlocked?'active':'missing',null,`${x.data?.upgradeType||''} cost ${fmt(x.cost)}`);});}

 const signs=d.get('starsigns'),infinite=new Set((signs?.infinityStarSigns||[]).map(x=>x.name));groups.starSigns=(signs?.unlockedStarSigns||[]).map(x=>{const multi=num(x.seraphCosmosBonus)||1,merit=1+num(x.meritocratyBonus)/100,chip=x.hasChip?2:1,description=(x.bonuses||[]).map(b=>`${num(b.bonus)*multi*merit*chip<0?'':'+'}${fmt(num(b.bonus)*multi*merit*chip)}${b.percent?'%':''} ${b.text}`).join(' · '),always=infinite.has(x.name);return row('Star Signs',x.name,description,always?'Infinite Star Sign':x.aligned?'Currently aligned':'Unlocked, not aligned',always||x.aligned?'active':'missing');});

 const rift=d.get('rift');groups.riftRewards=(rift?.bonuses||[]).map(x=>row('Rift Rewards',x.name,x.description||x.desc,`Rift ${num(x.unlockAt)-1}`,x.active?'active':'missing'));

 const constellations=Object.values(d.get('constellations')||{});groups.constellations=constellations.filter(x=>x.data?.name&&x.data.name!=='Filler').map(x=>{const points=num(x.data?.starChartPoints),requirement=String(x.data?.requirement||'').split(/\s*@\s*Progress:/i)[0].replaceAll('_',' ').trim();return {...row('Constellations',x.data.name,`Awards ${points} Star Chart Points to unlock Star Signs.`,x.isComplete?'Completed':'Incomplete',x.isComplete?'active':'missing',null,x.data?.area||''),value:`${points} Star Chart Points`,detail:[x.data?.area?`Location: ${x.data.area}`:'',requirement?`Requirement: ${requirement}`:''].filter(Boolean).join(' · ')};});

 const shrines=Object.values(d.get('shrines')||{});groups.shrines=shrines.map(x=>{let description=x.boost||'Shrine bonus';try{description=x.getBonusText?.()||description;}catch{}return row('Shrines',x.name,description,`Lv ${num(x.level)}${x.worldTour?' · World Tour':''}`,num(x.level)?'active':'missing');});

 const death=d.get('deathnote'),killMap=death?.getKillsMap?.()||new Map();groups.deathNote=[];for(const [world,mobs] of killMap)for(const [name,kills] of mobs){const rank=world==='Minibosses'?death.getDeathnoteMinibossRank(kills):death.getDeathnoteRank(kills),next=world==='Minibosses'?death.getNextMinibossRankReq(rank):death.getNextRankReq(rank);groups.deathNote.push(row('Death Note',name,`Skull rank ${rank} contributing to ${world} multikill`,`${fmt(kills)} kills${next?` · next ${fmt(next)}`:' · MAX'}`,rank?'active':'missing',null,world));}

 const forge=d.get('forge');groups.forgeBonuses=(forge?.upgrades||[]).map(x=>row('Forge Bonuses',x.name,x.getBonusText?.()||fill(x.bonus,x.getBonus?.()),`Lv ${num(x.level)} / ${num(x.maxLevel)}`,num(x.level)?'active':'missing'));

 const shop=d.get('eventShop');groups.eventShop=(shop?.bonuses||[]).map(x=>({...row('Event Shop',x.data?.name,x.data?.desc,x.owned?'Owned':'Not owned',x.owned?'active':'missing',`assets/EventShopBuy${x.index}.png`),price:num(x.data?.price)}));
 groups.familyBonuses=familyRows(rawRoot);

 for(const [key,source] of [['orion','Orion'],['poppy','Poppy'],['bubba','Bubba']]){const system=d.get(key);groups[key]=(system?.bonuses||[]).map(x=>{const value=system.getGlobalBonus?.(x.index)??x.value??0,template=x.desc||x.data?.desc,unlocked=key==='bubba'?!!system.unlocked:!!value;return row(source,`${source} Bonus ${num(x.index)+1}`,effect(template,value),key==='bubba'&&!system.unlocked?'Clicker not unlocked':'Permanent clicker bonus',unlocked?'active':'missing');});}

 const clam=d.get('clamworks');groups.clamworks=[...(clam?.workBonuses||[]).map((x,i)=>row('Clamworks',`Clam Work ${i+1}`,clam.getClamBonusText?.(i)||x.data?.description,`Lv ${num(x.level)}`,num(x.level)?'active':'missing')),...(clam?.promoBonuses||[]).map((x,i)=>row('Clamworks Promotions',`Promotion ${i+1}`,x.bonus,x.active?`Active · Promo ${num(clam.promoLevel)}`:`Locked · Promo ${num(clam.promoLevel)}`,x.active?'active':'missing'))];

 const merit=d.get('meritocraty');groups.meritocracy=(merit?.bonuses||[]).map((x,i)=>{const active=i===num(merit.currentBonusIndex);return row('Meritocracy',`Merit Bonus ${i+1}`,effect(x.data?.text,x.data?.bonus),active?'Current bonus':'Not selected',active?'active':'missing');});

 const fish=d.get('bigFish');groups.bigFish=(fish?.bonuses||[]).map(x=>row('Advice Fish',x.data?.name,x.getBonusText?.()||effect(x.data?.desc,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing'));

 const kid=d.get('coralKid');groups.coralKid=(kid?.coralKidBonuses||[]).map((x,i)=>row('Coral Kid',`Coral Kid Bonus ${i+1}`,x.getBonusText?.()||effect(x.bonus,x.getBonus?.()),`Lv ${num(x.level)}`,num(x.level)?'active':'missing'));

 const reef=d.get('coralReef');groups.coralReef=(reef?.upgrades||[]).map((x,i)=>row('Coral Reef',`Coral Reef Upgrade ${i+1}`,x.getBonusText?.()||x.data?.desc,x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing'));

 const dance=d.get('dancingCoral');groups.dancingCoral=(dance?.bonuses||[]).map(x=>row('Dancing Coral',x.data?.name,x.getBonusText?.()||effect(x.data?.desc,x.getBonus?.()),x.purchased?'Purchased':'Not purchased',x.purchased?'active':'missing'));

 for(const [key,source] of [['hoops','Hoops'],['darts','Darts']]){const system=d.get(key);groups[key]=(system?.bonuses||[]).map(x=>row(source,`${source} Bonus ${num(x.index)+1}`,(x.getBonusText?.()||effect(x.desc,x.getBonus?.())).replace(/\}x/g,fmt(1+num(x.getBonus?.())/100)+'x'),x.unlocked?`Lv ${num(x.level)} · Best ${num(system.highestScore)}`:`Unlock at score ${num(x.unlockThreshold)}`,x.unlocked&&num(x.level)?'active':'missing'));}

 const zen=d.get('zenithMarket');groups.zenithMarket=(zen?.bonuses||[]).map(x=>row('Zenith Market',x.data?.name,effect(x.data?.description,x.getBonus?.()),`Lv ${num(x.level)} / ${num(x.data?.maxLevel)}`,num(x.level)?'active':'missing'));

 const lab=d.get('lab');groups.labMainframe=(lab?.bonuses||[]).map(x=>row('Lab Mainframe',x.name,x.getBonusText?.()||x.description,x.active?'Active connection':x.unlocked?'Unlocked, disconnected':'Locked',x.active?'active':'missing'));groups.labJewels=(lab?.jewels||[]).map(x=>row('Lab Jewels',x.data?.name,x.getBonusText?.()||effect(x.data?.effect,x.getBonus?.()),x.active?'Active':x.available?'Owned, disconnected':'Not owned',x.active?'active':'missing'));

 const collider=d.get('collider');groups.atomCollider=(collider?.atoms||[]).map(x=>row('Atom Collider',x.data?.name,effect(x.data?.desc,num(x.level)*num(x.data?.bonusPerLv)),`Lv ${num(x.level)}`,num(x.level)?'active':'missing'));

 groups.islandExpeditions=fractalRows(rawRoot);

 const po=d.get('POExtra');groups.poExtras=po?[row('Post Office Extras','Orders Completed',`${fmt(po.complete)} completed Post Office orders`,'Account progress',num(po.complete)?'active':'missing'),row('Post Office Extras','Order Streak',`${fmt(po.streak)} current order streak`,'Account progress',num(po.streak)?'active':'missing'),row('Post Office Extras','Miscellaneous PO Progress',fmt(po.misc),'Saved total',num(po.misc)?'active':'missing')]:[];

 const sushi=d.get('sushi');groups.sushi=(sushi?.sushi||[]).map(x=>row('Sushi',x.data?.name,effect(x.data?.unlockDescription,x.getBonus?.()),x.unlocked?'Unlocked':'Locked',x.unlocked?'active':'missing',null,x.data?.knowledgeBonusCategory||''));

 const button=d.get('button');groups.button=(button?.bonuses||[]).map(x=>row('The Button',x.data?.name,`+${fmt(x.getBonus?.())}% ${x.data?.name}`,`${num(x.categoryPresses)} presses`,num(x.categoryPresses)?'active':'missing'));

 const anvils=d.get('anvil'),playerAnvils=anvils?.playerAnvils?Object.values(anvils.playerAnvils):[];groups.anvilUpgrades=playerAnvils.map(x=>row('Anvil Upgrades',`Character ${num(x.playerID)+1}`,`${fmt(x.anvilSpeed)} production speed · ${fmt(x.anvilXP)}× XP · ${fmt(x.productCapacity)} capacity`,`${num(x.speedPoints)} speed · ${num(x.capPoints)} capacity points`,num(x.speedPoints)||num(x.capPoints)||num(x.xpPoints)?'active':'missing'));

 const gemCatalog=root.GEM_SHOP_CATALOG||(typeof require==='function'?require('./gem-shop-data.js'):[]);

 let gemPurchases=(rawRoot.data||rawRoot).GemItemsPurchased;try{if(typeof gemPurchases==='string')gemPurchases=JSON.parse(gemPurchases);}catch{gemPurchases=null;}

 groups.gemShop=gemCatalog.map(x=>{const known=gemPurchases!=null,owned=known?num(gemPurchases[x.index]):null,max=x.max,repeatable=max>=100000,title=x.name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\b(Exp|Afk|Str|Agi|Wis|Luk)\b/g,s=>s.toUpperCase());return Object.assign(row('Gem Shop',title,(!x.description||x.description==='Blah')?'Description unavailable in the game catalog.':x.description,known?`${owned} purchased`:'Purchase data unavailable',known&&owned>=max?'maxed':owned?'active':'missing',`assets/${x.code}.png`),{...x,name:title,effect:(!x.description||x.description==='Blah')?'Description unavailable in the game catalog.':x.description,owned,max,repeatable,known});});

 const friendData=rawRoot.data||rawRoot;let friendOptions=friendData.OptionsListAccount??friendData.OptLacc;try{if(typeof friendOptions==='string')friendOptions=JSON.parse(friendOptions);}catch{friendOptions=[];}

 const friendNames=['Total damage','Class EXP','Skill efficiency','Drop rate','Skill EXP','Coins','Extra kills'],friends=[];

 for(const entry of String(friendOptions?.[476]||'').split(';')){const [type,level,sender]=entry.split(','),id=Number(type);if(!sender||!Number.isInteger(id)||id<0||!Number.isFinite(Number(level)))continue;friends.push({...row('Friend Bonuses',friendNames[id]||'Bonus type '+id,friendNames[id]||'Bonus type '+id,sender,'active'),statIndex:id,friendName:sender,accountLevel:Number(level)});}

 groups.friendBonuses=friends;

 const hole=d.get('hole'),majiks=hole?.majiks?Object.values(hole.majiks).flat():[];groups.holeSchematics=(hole?.schematics||[]).map(x=>row('The Hole · Engineer',x.data?.name,x.getDescription?.()||effect(x.data?.desc,x.getBonus?.()),x.unlocked?'Created':`Missing · ${fmt(x.data?.baseCost)} ${x.data?.costType||''}`,x.unlocked?'active':'missing',`assets/HoleUIbuildUpg${num(x.index)}.png`));

 groups.holeMajik=majiks.map(x=>row('The Hole · Bonuses',x.data?.name,x.getDescription?.()||effect(x.data?.desc,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing','assets/HoleUIvillager2.png'));

 groups.holeStudies=(hole?.studies||[]).map(x=>row('The Hole · Studies',x.data?.name,x.getDescription?.()||effect(x.data?.description,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing','assets/HoleUIvillager4.png'));

 groups.holeMeasurements=(hole?.measurements||[]).map(x=>row('The Hole · Measure',x.data?.measurementType?.name||`Measurement ${num(x.index)+1}`,x.getDescription?.()||effect(x.data?.description,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing','assets/HoleUIvillager3.png'));

 const floorNames=['The Well','The Motherlode','The Dawg Den','Bravery Monument','The Bell','The Harp','The Lamp','The Hive','Gloomie Grotto','Justice Monument','The Jars','The Evertree','Wisdom Monument','The Gambit','Ancient Golem Sanctum','The Fountain','Bottomless Trench','Crystal Glunko Cove'],floorDesc=['Fill sediment buckets and buy permanent upgrades.','Mine through Motherlode layers for Opals.','Fight increasingly difficult monster waves.','Play Bravery stories for stacking rewards.','Ring the Bell for improvements and bonuses.','Produce notes and unlock Harp strings.','Spend daily wishes on permanent upgrades.','Catch through Undying Hive layers for Opals.','Defeat Gloomies and challenge the Monarch.','Judge Justice cases for stacking rewards.','Collect and enchant cavern collectibles.','Chop through Evertree layers for Opals.','Match cards through Wisdom stories.','Complete challenges for Gambit points.','Fight Ancient Golems and progress the Sanctum.','Stack coins, fill bars, and marbleize upgrades.','Cast down through increasing Trench depths.','Farm Crystal Glunkos for shapes and Cove upgrades.'],floorIcons=['HoleWellBucket0','HoleUIbuildUpg15','HoleShroomBTN','HoleBraverySword','HoleBellAction0','HoleHarpNote0','HoleLampWish','HoleUIbuildUpg50','HoleShroomSpark','HoleJusticeGavel','HoleJar0','HoleUIbuildUpg51','HoleWisdomCard','HoleGambit0','HoleTempleSpark','HoleFountainCoin0','HoleUIbuildUpg105','HoleGshape0'],explorerLevel=num(hole?.villagers?.[0]?.level);groups.holeFloors=floorNames.map((name,i)=>row(`The Hole · Cavern ${i+1}`,name,floorDesc[i],explorerLevel>=i+1?'Unlocked':`Requires Explorer Lv ${i+1}`,explorerLevel>=i+1?'active':'missing',`assets/${floorIcons[i]}.png`));

 groups.holeBell=[...(hole?.bell?.improvements||[]).map(x=>row('The Hole · Bell Improvements',`Bell Improvement ${num(x.index)+1}`,effect(x.data?.bonus,num(x.level)*num(x.data?.baseValue)),`Lv ${num(x.level)} · ${x.data?.resource||'resource'}`,num(x.level)?'active':'missing',`assets/HoleBellAction${num(x.index)%4}.png`)),...(hole?.bell?.bonuses||[]).map(x=>row('The Hole · Bell Bonuses',`Bell Bonus ${num(x.index)+1}`,x.getDescription?.()||effect(x.data?.description,x.getBonus?.()),`Lv ${num(x.level)}`,num(x.level)?'active':'missing','assets/HoleBellUpg.png'))];

 groups.holeWell=[...(hole?.well?.sediments||[]).map((x,i)=>row('The Hole · Well',x.data?.name,`${fmt(x.current)} / ${fmt(x.currentMax)} sediment`,`Bar expansions ${num(x.expansions)}`,x.unlocked?'active':'missing',`assets/HoleWellSedi${i}.png`)),...(hole?.well?.buckets||[]).map((x,i)=>row('The Hole · Well',`Bucket ${i+1}`,`Collects ${hole?.well?.sediments?.[num(x.sedimentIndex)]?.data?.name||`sediment ${num(x.sedimentIndex)+1}`}`,x.unlocked?'Unlocked':x.unlockMethod||'Locked',x.unlocked?'active':'missing',`assets/HoleWellBucket${Math.min(i,1)}.png`))];

 groups.holeFountain=(hole?.fountain?.upgrades||[]).map(x=>row('The Hole · Fountain',x.data?.name,effect(x.data?.description,x.getBonus?.()),`Lv ${num(x.level)} · Marble ${num(x.marbleizationLevel)}`,num(x.level)?'active':'missing',`assets/HoleFountainUpg${num(x.category||0)}_${num(x.index)%20}.png`));

 groups.holeHarp=[...(hole?.harp?.strings||[]).map(x=>row('The Hole · Harp',`String ${x.data?.stringLetter||num(x.index)+1}`,x.getDescription?.()||effect(x.data?.description,x.getBonus?.()),x.unlocked?`Lv ${num(x.level)}`:'Locked',x.unlocked&&num(x.level)?'active':'missing',`assets/HoleHarpStr${num(x.index)%7}.png`)),...(hole?.harp?.notes||[]).map((x,i)=>row('The Hole · Harp Notes',x.name,`${fmt(x.current)} notes`,'Current amount',num(x.current)?'active':'missing',`assets/HoleHarpNote${i}.png`))];

 const rawHoleValue=(rawRoot?.data||rawRoot)?.Holes,rawHoles=(()=>{if(Array.isArray(rawHoleValue))return rawHoleValue;if(Array.isArray(rawHoleValue?.h))return rawHoleValue.h;if(typeof rawHoleValue==='string')try{return JSON.parse(rawHoleValue);}catch{}return[];})(),unusedLampWishes=num(rawHoles?.[11]?.[25]),unlockedLampWishes=num(rawHoles?.[11]?.[24]),lampMeasurement=num(hole?.measurements?.find(x=>num(x.index)===4)?.getBonus?.()),lampCosmo=num(hole?.majiks?.HoleUpgrades?.find(x=>num(x.index)===2)?.getBonus?.()),lampBell=num(hole?.bell?.bonuses?.find(x=>num(x.index)===3)?.getBonus?.()),lampJustice=num(hole?.monuments?.monuments?.Justice?.bonuses?.find(x=>num(x.index)===7)?.getBonus?.()),lampStudy=num(hole?.getStudyBolaiaBonuses?.(6)),dailyLampGain=explorerLevel>=7?1+(lampMeasurement+lampCosmo+lampBell+lampJustice+100*lampStudy)/100:0,lampCost=(x,i)=>{const used=num(x.wishCount);return i===0?(used<11?Math.floor(1+2*used+used**2):999999):i===2?Math.floor(1+2*used+used**1.7):Math.floor(used*num(x.data?.x2)+num(x.data?.x1));};groups.holeLamp=(hole?.lamp?.wishes||[]).map((x,i)=>{const cost=lampCost(x,i),unlocked=i<=unlockedLampWishes;return Object.assign(row('The Hole · Lamp',x.data?.name,String(x.data?.desc||'Lamp wish').replaceAll('{',fmt(hole.lamp.getBonus(false,Math.max(0,Math.floor((i-4+Math.floor(i/11))/2)),0))).replaceAll('}',fmt(hole.lamp.getBonus(false,Math.max(0,Math.floor((i-4+Math.floor(i/11))/2)),1))).replaceAll('~',fmt(hole.lamp.getBonus(false,Math.max(0,Math.floor((i-4+Math.floor(i/11))/2)),2))).replaceAll('#',fmt(1+hole.lamp.getBonus(true)/100)).replaceAll('@',' '),unlocked?`Used ${fmt(x.wishCount)} times · Costs ${fmt(cost)} wishes`:`Locked · unlock with More Wishes`,unlocked?'active':'missing',`assets/HoleLampUpg${i}.png`),{lampCost:cost,lampUsed:num(x.wishCount),lampUnlocked:unlocked,lampSummary:{unused:unusedLampWishes,daily:dailyLampGain}});});

 groups.holeResources=[...Object.values(hole?.resourceCavrens?.cavrens||{}).map((x,i)=>row('The Hole · Resource Caverns',x.name,`${x.efficiencyType} cavern extracting ${x.resource}`,`Layer ${num(x.layer)} · ${fmt(x.resourceExtracted)} extracted`,num(x.layer)||num(x.resourceExtracted)?'active':'missing',`assets/HoleUIbuildUpg${[15,50,51][i]||15}.png`)),row('The Hole · Resource Caverns','Bottomless Trench','Every depth cast lowers the resources needed to destroy other skilling caverns.','Cavern 17',explorerLevel>=17?'active':'missing','assets/HoleUIbuildUpg105.png')];

 groups.holeDawgDen=hole?.dawgDen?[row('The Hole · Dawg Den','Best Dawg Den Score',fmt(hole.dawgDen.bestScore),'Personal best',num(hole.dawgDen.bestScore)?'active':'missing')]:[];

 const jarTypes=[['Simple Jar','Contains a random basic rupie'],['Tall Jar','Has a chance to contain an Opal'],['Ornate Jar','Has a chance to contain a new collectible'],['Great Jar','Contains a random decent rupie'],['Enchanted Jar','Has a chance to enchant a collectible, doubling its bonus'],['Artisan Jar','Contains a white rupie'],['Epic Jar','Contains a random elegant rupie'],['Gilded Jar','Doubles the rupies from the next jar opened'],['Ceremony Jar','Contains a dark rupie'],['Heirloom Jar','Contains the one and only master rupie']],collectibles=[['Abnormal Rupie',20,'Rupies found are worth +{% more'],['Sapphire Droplet',10,'Jar production rate is +{% faster'],['Effervescent Diamond',20,'}x higher chance to find Opals in Tall Jars'],['Tortole Rock',25,'All rupies found are worth }x more'],['Natural Pearl',15,'All villagers gain +{% more EXP'],['Amethyst Heartstone',10,'All skilling caverns require {% less resources for Opals'],['Amber Square',25,'Rupies found are worth +{% more'],['Verdant Thorns',25,'}x higher chance to find new Collectibles'],['Violent Violets',20,'All buckets get }x Bucket Fill Rate'],['Blue Faberge Egg',15,'}x higher chance to enchant a Collectible'],['Shadow Prism',20,'All villagers gain +{% more EXP'],['Big Beef Rock',25,'}x faster Bell Ring Rate'],['Emerald Ore',30,'All villagers gain +{% more EXP'],['Dawn Prism',30,'Rupies found are worth +{% more'],['Swampstone',25,'}x higher chance to find Opals in Tall Jars'],['Frost Spirestone',12,'Jar production rate is +{% faster'],['Rosemerald',10,'}x faster Study rate for Bolaia'],['Blood Glass',40,'All rupies found are worth }x more'],['Sunrise Diamond',25,'}x higher chance to enchant a Collectible'],['Minceraft Gem',20,'+{% Monument AFK Gain rate'],['Crimson Spade',20,'The Harp produces }x more Notes'],['Stained Glassdrop',35,'Rupies found are worth +{% more'],['Tabula Rasastone',32,'All villagers gain +{% more EXP'],['Deep Blue Square',1,'+{% Gambit Points'],['Earthbound Geode',15,'Jar production rate is +{% faster'],['Inferno Droplet',40,'}x higher chance to find new Collectibles'],['Octogonal Gem',30,'}x higher chance to enchant a Collectible'],['Solarfang',32,'}x higher chance to find Opals in Tall Jars'],['Mystic Ore',50,'All rupies found are worth }x more'],['Arcane Prism',38,'All villagers gain +{% more EXP'],['Murky Faberge Egg',1,'+{% Gambit Points'],['Corpore Rock',1,'Boosts a future cavern'],['Twilight Prism',1,'Boosts a future cavern'],['Tewball Orbstone',40,'Rupies found are worth +{% more'],['Mad Muscle Rock',40,'}x higher chance to enchant a Collectible'],['Sunroot Splinters',40,'All villagers gain +{% more EXP'],['Twisted Rupie',75,'}x faster Bell Ring Rate'],['Overloaded Relic',1,'Boosts a future cavern'],['Sunburst Pearl',1,'Boosts a future cavern'],['Bloodfang Spires',1,'Boosts a future cavern']],jarUnlock=num(rawHoles?.[11]?.[37]),jarProduction=Array.from({length:3},(_,i)=>({type:num(rawHoles?.[25]?.[i]),progress:num(rawHoles?.[25]?.[i+3])})),collectibleLevels=rawHoles?.[24]||[];groups.holeJars=[...jarTypes.map(([name,description],i)=>{const slots=jarProduction.map((x,s)=>x.type===i?s+1:0).filter(Boolean),unlocked=jarUnlock>=i;return Object.assign(row('The Hole · Jar Production',name,description,slots.length?`Producing in slot ${slots.join(', ')}${jarProduction.find(x=>x.type===i)?.progress?` · ${fmt(jarProduction.find(x=>x.type===i).progress)} progress`:''}`:unlocked?'Unlocked':'Locked',unlocked?'active':'missing',`assets/HoleJar${i}.png`),{jarSection:'Jar production'});}),...collectibles.map(([name,bonus,description],i)=>{const level=num(collectibleLevels[i]),value=level*bonus;return Object.assign(row('The Hole · Collection',name,level?effect(description,value):description,level?`Enchant Lv ${level}`:'Not found',level?'active':'missing',`assets/HoleJarC${i}.png`),{jarSection:'Collectibles'});})];

 const monuments=hole?.monuments?.monuments?Object.values(hole.monuments.monuments):[],monumentRows=m=>(m?.bonuses||[]).map((x,i)=>{const level=num(x.level),multiplier=num(x.data?.multiplier),decays=multiplier>=30,softLevel=2250,ratio=level/(250+level),selfBoost=num(x.monumentSelfBoost),cosmoBoost=num(x.cosmoBonus),fountainBoost=num(x.fountainBonus),boost=(x.index===9?1:1+selfBoost/100+cosmoBoost/100)*(1+fountainBoost/100),hardValue=decays?0.1*Math.ceil(10*multiplier*boost):null,softValue=decays?0.1*Math.ceil(9*multiplier*boost):null,capState=!decays?'uncapped':level>=softLevel?'soft-capped':'below-cap',remaining=decays?Math.max(0,softLevel-level):null,capText=decays?`Realistic max Lv ${fmt(softLevel)} · ${Math.min(100,ratio*100).toFixed(1)}% of game cap`:'Linear bonus · no game hard cap',capDetail=decays?`Current JSON level: ${fmt(level)}. Realistic max: Lv ${fmt(softLevel)} (${fmt(softValue)}, 90% of the ceiling). Game hard cap: ${fmt(hardValue)} (theoretical value ceiling; no finite level reaches it).${remaining?` ${fmt(remaining)} levels to the realistic max.`:' Realistic max reached.'}`:`Current JSON level: ${fmt(level)}. This bonus uses the game’s linear Monument formula, so it has no soft or hard value cap.`;return Object.assign(row(`The Hole · ${m.name}`,monumentTitle(x.data?.description,`Bonus ${num(x.index)+1}`),effect(x.data?.description,x.getBonus?.()),`Lv ${fmt(level)} · Round ${fmt(m.highestRound)}`,level?'active':'missing',`assets/HoleUIstudypage${i%4}.png`),{capState,capText,capDetail,softLevel,hardValue,isMonument:true,bonusNumber:num(x.index)+1});});groups.holeBravery=monumentRows(monuments.find(x=>/bravery/i.test(x.name)));groups.holeJustice=monumentRows(monuments.find(x=>/justice/i.test(x.name)));groups.holeWisdom=monumentRows(monuments.find(x=>/wisdom/i.test(x.name)));groups.holeMonuments=[...groups.holeBravery,...groups.holeJustice,...groups.holeWisdom];groups.holeSanctum=[row('The Hole · Cavern 15','Ancient Golem Sanctum','Fight Ancient Golems and collect Sanctum rewards.','Cavern 15',explorerLevel>=15?'active':'missing','assets/HoleTempleSpark.png')];

 groups.holeGambit=[...(hole?.gambit?.bonuses||[]).map(x=>row('The Hole · Gambit',String(x.data?.name||`Gambit Bonus ${num(x.index)+1}`).replace(/[{}]/g,fmt(x.getBonus?.())),effect(x.data?.description,x.getBonus?.()),x.unlocked?'Unlocked':`Requires ${fmt(x.getScoreThreshold?.())} points`,x.unlocked?'active':'missing')),...(hole?.gambit?.challenges||[]).map(x=>row('The Hole · Gambit Challenges',x.name,x.description,`${x.getDisplayTime?.()||fmt(x.maxTime)} · ${fmt(x.getScoreValue?.())} points`,num(x.maxTime)?'active':'missing'))];

 const allHoleBonusKeys=['holeSchematics','holeMajik','holeStudies','holeMeasurements','holeBravery','holeJustice','holeWisdom','holeBell','holeFountain','holeHarp','holeLamp','holeJars','holeGambit'];

 groups.holeAllBonuses=allHoleBonusKeys.flatMap(key=>(groups[key]||[]).filter(x=>(key!=='holeJars'||x.jarSection==='Collectibles')&&(key!=='holeHarp'||!String(x.source).includes('Harp Notes'))&&(key!=='holeGambit'||!String(x.source).includes('Challenges'))).map(x=>Object.assign({},x,{holeGroup:META?.[key]?.[1]||String(x.source).replace('The Hole · ','')})));

 cachedRowsRoot=rawRoot;cachedRows=groups;return groups;

}

function getRowsAsync(rawRoot={}){

 if(!Object.keys(rawRoot?.data||rawRoot||{}).length)return Promise.resolve({});

 if(rawRoot===enrichedRoot&&enrichedRows)return Promise.resolve(enrichedRows);

 if(pendingRows.has(rawRoot))return pendingRows.get(rawRoot);

 const remember=groups=>{enrichedRoot=rawRoot;enrichedRows=groups;return groups;};

 const job=Promise.resolve().then(()=>{

  if(typeof Worker==='undefined'){const groups={...getRows(rawRoot)};for(const model of [root.ArcadePageModels,root.ProgressionModels,root.EndgameModels,root.JsonCompareModels])if(model)Object.assign(groups,model.build(systems(rawRoot),rawRoot));return groups;}

  return new Promise((resolve,reject)=>{const worker=new Worker('bonus-worker.js');worker.onmessage=event=>{worker.terminate();if(event.data?.error){reject(new Error(event.data.error));return;}rosters.set(rawRoot,event.data.roster||[]);clickers.set(rawRoot,event.data.clickers||{});root.BeanValueEngine?.primeCalculated?.(rawRoot,event.data.goldFood);resolve(event.data.groups||{});};worker.onerror=event=>{worker.terminate();reject(new Error(event.message||'Bonus decoder failed'));};try{worker.postMessage(rawRoot);}catch(error){worker.terminate();reject(error);}});

 }).then(remember).finally(()=>pendingRows.delete(rawRoot));

 pendingRows.set(rawRoot,job);return job;

}

const META={vials:['World 2 · Alchemy','Vials'],sigils:['World 2 · Alchemy','Sigils'],votes:['World 2','Weekly Votes'],killroy:['World 2','Killroy Prime'],saltLick:['World 3','Salt Lick'],shinyPets:['World 4 · Breeding','Shiny Pets'],upgradeVault:['World 5','Upgrade Vault'],gamingPalette:['World 5 · Gaming','Gaming Palette'],emperorBonuses:['World 6','Emperor Bonuses'],compass:['Masterclasses · Wind Walker','Compass'],grimoire:['Masterclasses · Death Bringer','Grimoire'],tesseract:['Masterclasses · Arcane Cultist','Tesseract'],orion:['Clickers','Orion'],poppy:['Clickers','Poppy'],bubba:['Clickers','Bubba'],starSigns:['World 1','Star Signs'],constellations:['World 1 · Star Signs','Constellations'],forgeBonuses:['World 1','Forge Bonuses'],anvilUpgrades:['World 1 · Smithing','Anvil Upgrades'],islandExpeditions:['World 2','Island Expeditions'],poExtras:['World 2 · Post Office','Post Office Extras'],shrines:['World 3 · Construction','Shrines'],deathNote:['World 3','Death Note'],atomCollider:['World 3','Atom Collider'],eventShop:['Account','Event Shop'],familyBonuses:['Account','Family Bonuses'],gemShop:['Account','Gem Shop Upgrades'],friendBonuses:['Account','Friend Bonuses'],holeAllBonuses:['World 5 · The Hole','All Hole Bonuses'],holeSchematics:['World 5 · The Hole','Engineer'],holeMajik:['World 5 · The Hole','Bonuses'],holeStudies:['World 5 · The Hole','Studies'],holeMeasurements:['World 5 · The Hole','Measure'],holeFloors:['World 5 · The Hole','Cavern Floors'],holeBravery:['World 5 · The Hole','Bravery Monument'],holeJustice:['World 5 · The Hole','Justice Monument'],holeWisdom:['World 5 · The Hole','Wisdom Monument'],holeSanctum:['World 5 · The Hole','Ancient Golem Sanctum'],holeBell:['World 5 · The Hole','Bell'],holeWell:['World 5 · The Hole','The Well'],holeFountain:['World 5 · The Hole','Fountain'],holeHarp:['World 5 · The Hole','Harp'],holeLamp:['World 5 · The Hole','Lamp'],holeResources:['World 5 · The Hole','Resource Caverns'],holeDawgDen:['World 5 · The Hole','Dawg Den'],holeJars:['World 5 · The Hole','Jars'],holeGambit:['World 5 · The Hole','Gambit'],clamworks:['World 7','Clamworks'],meritocracy:['World 7','Meritocracy'],bigFish:['World 7','Advice Fish'],coralKid:['World 7','Coral Kid'],coralReef:['World 7','Coral Reef'],dancingCoral:['World 7','Dancing Coral'],hoops:['World 7','Hoops'],darts:['World 7','Darts'],zenithMarket:['World 7','Zenith Market'],sushi:['World 7','Sushi'],button:['World 7','The Button'],legendTalents:['World 7','Legend Talents']};

function masterSummary(key,rawRoot){if(!['compass','grimoire','tesseract','orion','poppy','bubba','clamworks','coralReef','zenithMarket'].includes(key))return '';const x=systems(rawRoot).get(key),pairs=key==='compass'?[['Total Compass Levels',x?.totalCompassLevel],['Dust Collected',x?.totalDustsCollected],['Medallions',x?.medallionsCollected?.length],['Portals Completed',x?.portalsCompleted?.length],['Tempest Damage',x?.currentTempestDamage],['Dust Multiplier',x?.currentDustMultiplier]]:key==='grimoire'?[['Total Grimoire Levels',x?.totalGrimoireLevel],['Wraith Damage',x?.currentWraithDamage],['Bone Drop Rate',x?.currentBoneDropRate],['Wraith Accuracy',x?.currentWraithAccuracy],['Wraith Defence',x?.currentWraithDefense]]:key==='tesseract'?[['Total Tesseract Levels',x?.totalTesseractLevel],['Arcane Damage',x?.currentArcaneDamage],['Tachyon Drop Rate',x?.currentTachyonDropRate],['Arcane Accuracy',x?.currentArcaneAccuracy],['Arcane Defence',x?.currentArcaneDefense],['Prisma Bubbles Found',x?.prismaBubblesFound]]:key==='orion'?[['Feathers',x?.ownedFeather],['Shiny Feathers',x?.ownedShinyFeather],['Mega Feathers',x?.ownedMegafeathers],['Total Feathers',x?.totalProducedFeather]]:key==='poppy'?[['Bluefin Fish',x?.ownedFishes],['Tartar Fish',x?.ownedTartarFishes],['Mega Fish',x?.ownedMegafishes],['Shiny Fish Types',x?.shinyFishes?.length]]:key==='bubba'?[['Unlocked',x?.unlocked?'Yes':'No'],['Happiness',x?.happiness],['Flesh',x?.ownedFlesh],['Mega Flesh',x?.ownedMegaflesh]]:key==='clamworks'?[['Promotion Level',x?.promoLevel],['Pearls Owned',x?.pearlsOwned]]:key==='coralReef'?[['Daily Coral',x?.dailyCoralGains],['Coral Owned',x?.ownedCoral]]:key==='zenithMarket'?[['Deposited Clusters',x?.depositedClusters]]:[];return pairs.filter(([,v])=>v!=null).map(([label,value])=>`<div><span>${esc(label)}</span><strong>${esc(typeof value==='number'?fmt(value):value)}</strong></div>`).join('');}

function renderEventShop(host,rows){let filter='all';host.innerHTML=`<section class="event-shop"><div class="event-shop-toolbar"><input type="search" aria-label="Search event shop" placeholder="Search items or bonuses"><div>${[['all','All'],['missing','Missing'],['active','Owned']].map(([id,label])=>`<button type="button" data-event-filter="${id}" class="${id==='all'?'active':''}" aria-pressed="${id==='all'}">${label}</button>`).join('')}</div><span>${rows.filter(x=>x.status==='active').length} / ${rows.length} owned</span></div><div class="event-shop-grid">${rows.map(x=>`<article class="event-shop-item ${x.status}" data-event-status="${x.status}" data-search="${esc((x.name+' '+x.effect).toLowerCase())}"><header><img src="${esc(x.icon)}" alt="" loading="lazy"><h3>${esc(x.name)}</h3><span title="${x.status==='active'?'Owned':'Not owned'}" aria-label="${x.status==='active'?'Owned':'Not owned'}">${x.status==='active'?'&#10003;':'Missing'}</span></header><p>${esc(x.effect)}</p>${x.status==='missing'?`<small>${fmt(x.price)} event points</small>`:''}</article>`).join('')}</div><p class="event-shop-empty" hidden>No matching items.</p></section>`;const input=host.querySelector('input'),items=[...host.querySelectorAll('[data-event-status]')],apply=()=>{const q=input.value.trim().toLowerCase();items.forEach(el=>el.hidden=(filter!=='all'&&el.dataset.eventStatus!==filter)||!el.dataset.search.includes(q));host.querySelector('.event-shop-empty').hidden=items.some(el=>!el.hidden);};input.oninput=apply;host.querySelectorAll('[data-event-filter]').forEach(button=>button.onclick=()=>{filter=button.dataset.eventFilter;host.querySelectorAll('[data-event-filter]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});apply();});}
function renderFriendBonuses(host,rows,rawRoot){

 const token={};host.friendRequest=token;

 const paint=(stats=null,failed=false)=>{

 const bonuses=stats?stats.bonuses.filter(x=>x.friendName).map(x=>({...x,name:x.name.replace(/^%\s*/,''),accountLevel:x.level})):rows;

 host.innerHTML=`<section class="friend-panel" aria-label="Received friend bonuses"><div class="friend-summary"><span><b>${bonuses.length}</b> saved entries${stats?` <i>·</i> ${stats.bonuses.filter(x=>x.active).length} active / ${stats.slots} slots`:''}</span>${stats&&stats.multiplier!==1?`<span>×${fmt(stats.multiplier)} bonus multiplier</span>`:''}</div><div class="friend-grid">${bonuses.map(x=>`<article class="friend-card"><header><h3>${esc(x.name)}</h3><strong>${Number.isFinite(x.value)?'+'+fmt(x.value)+'%':'—'}</strong></header><footer><span class="friend-avatar" aria-hidden="true">${esc(x.friendName.slice(0,1).toUpperCase())}</span><div><b>${esc(x.friendName)}</b><small>Account Lv ${fmt(x.accountLevel)}${x.active===false?' · Outside active slots':''}</small></div></footer></article>`).join('')||'<p class="friend-empty">No received friend bonuses in this save.</p>'}</div>${!stats&&bonuses.length?`<p class="friend-note" role="status">${failed?'Bonus values could not be calculated.':'Calculating bonus values…'}</p>`:''}</section>`;

 };paint();

 if(rows.length&&typeof Worker==='function'){

 const worker=new Worker('friend-bonuses-worker.js');worker.onmessage=e=>{worker.terminate();if(host.friendRequest===token&&host.querySelector('.friend-panel'))paint(e.data.stats||null,!!e.data.error);};worker.onerror=()=>{worker.terminate();if(host.friendRequest===token&&host.querySelector('.friend-panel'))paint(null,true);};worker.postMessage(rawRoot);

 }

}

function familyRows(rawRoot){const c=root.FAMILY_CATALOG||(typeof require==='function'?require('./family-data.js'):null);if(!c)return [];const data=rawRoot.data||rawRoot,parse=v=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{return null;}},players=Object.keys(data).filter(k=>/^Lv0_\d+$/.test(k)).map(k=>{const id=Number(k.split('_')[1]),classId=num(data['CharacterClass_'+id]),level=num(parse(data[k])?.[0]);return{id,classId,level,classes:(c.pages[classId]||[]).map(p=>Number(p.split(':')[0]))};});return c.order.filter(id=>c.bonuses[id]?.[0].includes('{')).map(id=>{const def=c.bonuses[id],providers=players.filter(p=>p.classes.includes(id)).sort((a,b)=>b.level-a.level||a.id-b.id),provider=providers[0],level=Math.max(0,Math.round((provider?.level||0)-num(c.levels[id]?.[1]))),a=num(def[1]),b=num(def[2]),value=!provider?0:def[3]==='intervalAdd'?a+Math.floor(level/b):def[3]==='decay'?a*level/(level+b):def[3]==='decayMulti'?1+a*level/(level+b):a*level;const effect=def[0].replace('{',fmt(value)).replaceAll('_',' ').replaceAll('|',' ').replaceAll('@',' ').replaceAll('千','x');return {...row('Family Bonuses',words(String(c.names[id]).toLowerCase()),effect,provider?`Character ${provider.id+1} · Class ${id}`:'No matching character',provider?'active':'missing'),classId:id,provider,providers};});}
function renderPostExtras(host,rows){
 host.innerHTML=`<section class="post-extras-stats" aria-label="Post Office Extras">${rows.map((x,i)=>`<article><img src="assets/UIboxUpg${[0,1,2][i]||0}.png" alt=""><div><h3>${esc(x.name)}</h3><strong>${esc(String(x.effect).match(/^[\d,.]+(?:[KMBT])?/)?.[0]||x.effect)}</strong></div></article>`).join('')||'<p>No saved Post Office progress.</p>'}</section>`;
}
function renderVotes(host,rows){
 const labels=['Damage','Damage','All Stats','Defence & Accuracy','Guild Points','Kill per Kill','AFK Gains','Mining','Fishing','Chopping','Catching','3D Printer','Alchemy Liquids','Cooking','Dungeon Currencies','Class EXP','Breeding','Sigil EXP','Construction','Shrine EXP','Artifact Discovery','Gaming Mutations','Gold Nuggets','Divinity','Sailing','Sneaking','Golden Food','Drop Rate','Summoning','Farming','Trapping & Worship','Lab EXP','Equinox','Refinery','Monster Cash'];
 const icons=['EquipmentStatues1','EquipmentStatues1','nav-Characters','EquipmentStatues8','nav-Guilds','nav-DeathNote','nav-Dailies','EquipmentStatues3','EquipmentStatues9','EquipmentStatues7','EquipmentStatues10','nav-Construction','nav-Alchemy','nav-Cooking','DungCredits2','EquipmentStatues11','nav-Breeding','nav-Alchemy','nav-Construction','nav-Prayers','nav-Sailing','nav-Gaming','nav-Gaming','nav-Divinity','nav-Sailing','nav-Sneaking','EquipmentStatues4','nav-Slab','nav-Summoning','nav-Farming','nav-Worship','nav-Lab','nav-Prayers','nav-SaltLick','EquipmentStatues20'];
 const active=rows.map((x,i)=>({...x,index:i})).filter(x=>x.status==='active');
 host.innerHTML=`<section class="votes-board"><header class="votes-heading"><img src="assets/nav-Votes.png" alt=""><h2>Weekly Votes</h2></header><div class="votes-current">${active.map(x=>`<article><span class="votes-feature-icon"><img src="assets/${icons[x.index]||'nav-Votes'}.png" alt=""></span><div><small>ACTIVE IN YOUR SAVE</small><h3>${esc(labels[x.index]||x.name)}</h3><p>${esc(x.effect)}</p></div><span class="votes-active-mark" aria-label="Active">✓</span></article>`).join('')||'<p>No active weekly bonus recorded in this save.</p>'}</div><div class="votes-toolbar"><h3>Bonus catalog</h3><input type="search" aria-label="Search weekly bonuses" placeholder="Search bonuses"><span class="votes-count">${rows.length} bonuses</span></div><div class="votes-catalog">${rows.map((x,i)=>`<article class="${x.status==='active'?'is-current':''}" data-vote-search="${esc(((labels[i]||x.name)+' '+x.effect).toLowerCase())}"><img src="assets/${icons[i]||'nav-Votes'}.png" alt="" loading="lazy"><div><header><h4>${esc(labels[i]||x.name)}</h4><small>${x.status==='active'?'Active':'#'+String(i+1).padStart(2,'0')}</small></header><p>${esc(x.effect)}</p></div></article>`).join('')}</div><p class="votes-empty" hidden>No matching bonuses.</p></section>`;
 const cards=[...host.querySelectorAll('[data-vote-search]')];host.querySelector('input').oninput=e=>{const q=e.target.value.trim().toLowerCase();cards.forEach(c=>c.hidden=!c.dataset.voteSearch.includes(q));const n=cards.filter(c=>!c.hidden).length;host.querySelector('.votes-count').textContent=n+' bonuses';host.querySelector('.votes-empty').hidden=!!n;};
}
function renderIslands(host,rows){
 const icons=['Trophy1','DungCredits2','nav-Cooking','nav-Sailing','nav-Gaming','TalentBook5','nav-Sneaking','nav-LegendTalents'],hours=rows[0]?.hours??0,active=rows.filter(x=>x.status==='active').length;
 host.innerHTML=`<section class="island-board"><header class="island-heading"><div><h2>Island Expeditions</h2><span>Fractal Island</span></div><div class="island-total"><strong>${fmt(hours)}</strong><span>Nothing AFK hours</span></div></header><div class="island-toolbar"><input type="search" placeholder="Search rewards" aria-label="Search island rewards"><span>${active} / ${rows.length} unlocked</span></div><div class="island-rewards">${rows.map((x,i)=>{const unlocked=x.status==='active',progress=x.required?Math.min(100,hours/x.required*100):0;return `<article class="island-reward ${unlocked?'is-unlocked':'is-locked'}" data-island-search="${esc((x.name+' '+x.effect).toLowerCase())}"><header><span class="island-icon"><img src="assets/${icons[i]||'Island0'}.png" alt="" loading="lazy"></span><h3>${esc(x.name)}</h3><small>${unlocked?'✓ Unlocked':'Locked'}</small></header><p>${esc(x.effect)}</p><footer><span>${fmt(x.required)} hours</span><strong>${unlocked?'Reached':fmt(Math.max(0,x.required-hours))+' to go'}</strong></footer><div class="island-progress" role="progressbar" aria-label="${esc(x.name)} unlock progress" aria-valuemin="0" aria-valuemax="${x.required}" aria-valuenow="${Math.min(hours,x.required)}"><i style="width:${progress}%"></i></div></article>`;}).join('')}</div><p class="island-empty" hidden>No matching rewards.</p></section>`;
 const cards=[...host.querySelectorAll('[data-island-search]')];host.querySelector('input').oninput=e=>{const q=e.target.value.toLowerCase().trim();cards.forEach(c=>c.hidden=!c.dataset.islandSearch.includes(q));host.querySelector('.island-empty').hidden=cards.some(c=>!c.hidden);};
}
function renderStarSigns(host,rows){
 const categories=[...new Set(rows.map(x=>x.level))];
 host.innerHTML=`<section class="stars-compact"><div class="stars-toolbar"><input type="search" aria-label="Search star signs" placeholder="Search signs or bonuses"><span class="stars-count">${rows.length} signs</span></div>${categories.map((category,i)=>`<section class="stars-group"><header><h3>${category==='Infinite Star Sign'?'Infinite Star Signs':esc(category)}</h3><span>${rows.filter(x=>x.level===category).length}</span></header><div class="stars-grid">${rows.filter(x=>x.level===category).map(x=>`<article data-star-search="${esc((x.name+' '+x.effect).toLowerCase())}"><h4>${esc(x.name)}</h4><p>${esc(x.effect)}</p></article>`).join('')}</div></section>`).join('')}<p class="stars-empty" hidden>No matching star signs.</p></section>`;
 const input=host.querySelector('input'),cards=[...host.querySelectorAll('[data-star-search]')];
 input.oninput=()=>{const q=input.value.trim().toLowerCase();cards.forEach(x=>x.hidden=!x.dataset.starSearch.includes(q));host.querySelectorAll('.stars-group').forEach(g=>{const count=[...g.querySelectorAll('article')].filter(x=>!x.hidden).length;g.hidden=!count;g.querySelector('header>span').textContent=count;});const count=cards.filter(x=>!x.hidden).length;host.querySelector('.stars-count').textContent=count+' signs';host.querySelector('.stars-empty').hidden=!!count;};
}
function renderFamilyBonuses(host,rows,rawRoot){
 const active=rows.filter(x=>x.status==='active').length,names=rawRoot.charNames||[],groups=new Map();
 for(const x of rows){const key=x.provider?.id??'missing';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x);}
 const ordered=[...groups].sort(([a],[b])=>a==='missing'?1:b==='missing'?-1:a-b);
 host.innerHTML=`<section class="family-panel"><header class="family-heading"><h2>Family Bonuses</h2><span><b>${active}</b> active <i>·</i> ${rows.length-active} missing</span></header><p class="family-note">Grouped by the character providing each base bonus. The Family Guy talent can increase bonuses for the character using it.</p><div class="family-characters">${ordered.map(([id,bonuses])=>{
  const provider=bonuses[0].provider,name=provider?(names[id]||`Character ${id+1}`):'Not unlocked';
  return `<details class="family-character"><summary>${provider?`<img src="assets/ClassIcons${provider.classId}.png" alt="">`:'<span class="family-locked" aria-hidden="true">—</span>'}<span class="family-character-name"><strong>${esc(name)}</strong>${provider?`<small>Lv ${fmt(provider.level)}</small>`:''}</span><span class="family-character-count">${bonuses.length} ${bonuses.length===1?'bonus':'bonuses'}</span><span class="family-chevron" aria-hidden="true"></span></summary><div class="family-grid">${bonuses.map(x=>{
   const parts=String(x.effect).match(/^([+−-]?[\d,.]+%?(?:x)?)\s+(.+)$/i);
   const label=(parts?parts[2]:x.effect).toLowerCase().replace(/\b(agi|wis|luk|str|afk|lv|exp)\b/g,v=>v.toUpperCase());
   return `<article class="family-card ${x.status==='missing'?'is-missing':''}"><div class="family-effect"><small class="family-class"><img src="assets/ClassIcons${x.classId}.png" alt="" loading="lazy">${esc(x.name)}</small><strong>${parts?esc(parts[1]):'—'}</strong><h3>${esc(label)}</h3></div></article>`;
  }).join('')}</div></details>`;
 }).join('')}</div></section>`;
}

function render(host,key,rawRoot={},decodedRows=null){const requestedPage=host.dataset?.page;if(decodedRows===null&&(rawRoot!==cachedRowsRoot||!cachedRows)){const request={};host.bonusRequest=request;host.innerHTML='<section class="bonus-system-empty"><h2>Loading account bonuses…</h2><p>The save is being decoded in the background.</p></section>';getRowsAsync(rawRoot).then(groups=>{if(host.isConnected&&host.dataset?.page===requestedPage&&host.bonusRequest===request){render(host,key,rawRoot,groups);host.bonusAfterRender?.();}}).catch(e=>{if(host.isConnected&&host.dataset?.page===requestedPage&&host.bonusRequest===request)host.innerHTML=`<section class="bonus-system-empty"><h2>Could not decode this save</h2><p>${esc(e.message)}</p></section>`;});return;}host.bonusRequest=null;let rows=[];try{rows=(decodedRows||getRows(rawRoot))[key]||[];}catch(e){host.innerHTML=`<section class="bonus-system-empty"><h2>Could not decode this save</h2><p>${esc(e.message)}</p></section>`;return;}if(key==='poExtras'){renderPostExtras(host,rows);return;}if(key==='votes'){renderVotes(host,rows);return;}if(key==='islandExpeditions'){renderIslands(host,rows);return;}if(key==='starSigns'){renderStarSigns(host,rows);return;}if(key==='eventShop'){renderEventShop(host,rows);return;}if(key==='friendBonuses'){renderFriendBonuses(host,rows,rawRoot);return;}if(key==='familyBonuses'){renderFamilyBonuses(host,rows,rawRoot);return;}if(key==='gemShop'){renderGemShop(host,rows);return;}const [world,title]=META[key]||['Account',words(key)],active=rows.filter(x=>x.status==='active').length,summary=masterSummary(key,rawRoot);if(key.startsWith('hole')){renderHole(host,key,rows,world,title,active);return;}host.innerHTML=`<div class="bonus-system-hero"><div><p class="eyebrow">${esc(world)}</p><h2>${esc(title)}</h2><p>Decoded directly from the imported IdleOn Toolbox save.</p></div><strong>${active} active · ${rows.length-active} missing</strong></div>${summary?`<section class="master-summary">${summary}</section>`:''}<div class="bonus-system-controls"><input type="search" aria-label="Search ${esc(title)}…" placeholder="Search ${esc(title)}…"><span>${rows.length} bonuses</span></div><div class="bonus-system-grid">${rows.map(x=>`<article class="${x.status==='missing'?'is-missing':''}" data-search="${esc(`${x.name} ${x.effect}`.toLowerCase())}"><span>${esc(x.level)}</span><h3>${esc(x.name)}</h3><p>${esc(x.effect)}</p></article>`).join('')||'<p>No entries were found in this export.</p>'}</div>`;const input=host.querySelector('input'),cards=[...host.querySelectorAll('[data-search]')];input.oninput=()=>{const q=input.value.toLowerCase().trim();cards.forEach(x=>x.hidden=q&&!x.dataset.search.includes(q));};}

function renderHole(host,key,rows,world,title,active){
 const allBonuses=key==='holeAllBonuses';
 const hasMonuments=!allBonuses&&rows.some(x=>x.isMonument);
 const lampSummary=rows.find(x=>x.lampSummary)?.lampSummary;
 const art=x=>x.icon?`<span class="hole-bonus-art${x.icon.includes('villager')?' portrait':''}"><img src="${esc(x.icon)}" alt="" loading="lazy" data-image-fallback="hide"></span>`:'';
 const tile=(x,i)=>`<button type="button" class="hole-bonus-tile ${x.status==='missing'?'is-missing':''} ${x.capState?`cap-${esc(x.capState)}`:''}" data-hole-bonus="${i}" data-search="${esc(`${x.name} ${x.effect} ${x.capText||''} ${x.holeGroup||''}`.toLowerCase())}" popovertarget="holeBonusDetail" popovertargetaction="show" aria-haspopup="dialog">${art(x)||'<span class="hole-bonus-art fallback">✦</span>'}${x.isMonument?`<span class="monument-number">BONUS ${String(x.bonusNumber).padStart(2,'0')}</span>`:''}<strong>${esc(x.name)}</strong><small>${esc(x.level)}</small>${x.lampCost!=null&&x.lampUnlocked?`<span class="lamp-cost">Next: ${fmt(x.lampCost)} wishes</span>`:''}${x.capText?`<span class="monument-cap-line">${esc(x.capText)}</span>`:''}</button>`;
 const grid=allBonuses?[...new Set(rows.map(x=>x.holeGroup))].map(group=>`<section class="hole-all-group" data-hole-group-section><header><h3>${esc(group)}</h3><span>${rows.filter(x=>x.holeGroup===group).length} bonuses</span></header><div class="hole-bonus-grid">${rows.map((x,i)=>x.holeGroup===group?tile(x,i):'').join('')}</div></section>`).join(''):`<div class="hole-bonus-grid${hasMonuments?' monument-grid':''}">${rows.map(tile).join('')||'<p>No entries were found in this export.</p>'}</div>`;
 host.innerHTML=`<div class="bonus-system-hero"><div><p class="eyebrow">${esc(world)}</p><h2>${esc(title)}</h2><p>${allBonuses?'Every decoded Hole bonus, organized by its system. ':''}Select a bonus to see its full effect.</p></div><strong>${active} active · ${rows.length-active} missing</strong></div>
 ${lampSummary&&key!=='holeAllBonuses'?`<section class="lamp-summary"><div><span>Unused wishes</span><strong>${fmt(lampSummary.unused)}</strong></div><div><span>Average daily gain</span><strong>+${fmt(lampSummary.daily)} / day</strong></div><p>Costs below are the next purchase cost calculated from the current wish count in your JSON.</p></section>`:''}
 <div class="bonus-system-controls"><input type="search" aria-label="Search ${esc(title)}…" placeholder="Search ${esc(title)}…"><span>${rows.length} bonuses</span></div>${grid}
 <section id="holeBonusDetail" class="planner-detail-popover" role="dialog" popover="auto" aria-labelledby="holeBonusDetailTitle">
 <header class="planner-detail-header"><div class="hole-detail-head"></div><button type="button" class="planner-detail-close" popovertarget="holeBonusDetail" popovertargetaction="hide" aria-label="Close bonus details" autofocus>×</button></header>
 <div data-hole-detail-body></div></section>`;
 const cards=[...host.querySelectorAll('[data-hole-bonus]')],detail=host.querySelector('#holeBonusDetail');
 let selected;
 cards.forEach(button=>button.onclick=()=>{
  const x=rows[Number(button.dataset.holeBonus)];
  selected?.classList.remove('selected');
  selected=button;
  selected.classList.add('selected');
  detail.querySelector('.hole-detail-head').innerHTML=`${art(x)}<div><p class="eyebrow">${esc(x.source)}${x.isMonument?` · BONUS ${String(x.bonusNumber).padStart(2,'0')}`:''}</p><h3 id="holeBonusDetailTitle">${esc(x.name)}</h3><strong>${esc(x.level)}</strong></div>`;
  const description=String(x.effect??'').replaceAll('@',' ').replace(/\s+/g,' ').trim();
  detail.querySelector('[data-hole-detail-body]').innerHTML=`<p class="exp-benefit">${esc(description)}</p>
  ${x.capText?`<section class="monument-cap-detail ${esc(x.capState)}"><strong>${esc(x.capText)}</strong>${x.hardValue!=null?`<p>Value ceiling: ${fmt(x.hardValue)}</p>`:''}</section>`:''}
  ${x.lampCost!=null&&x.lampUnlocked?`<p>${fmt(x.lampSummary.unused)} wishes available</p>`:''}`;
 });
 detail.addEventListener('toggle',event=>{
  if(event.newState==='closed'&&!detail.matches(':popover-open')){
   selected?.classList.remove('selected');
   selected=null;
  }
 });
 host.querySelector('input').oninput=event=>{
  const query=event.target.value.toLowerCase().trim();
  cards.forEach(card=>card.hidden=!!query&&!card.dataset.search.includes(query));
  if(selected?.hidden&&detail.matches(':popover-open'))detail.hidePopover();
  host.querySelectorAll('[data-hole-group-section]').forEach(section=>section.hidden=!!query&&![...section.querySelectorAll('[data-hole-bonus]')].some(card=>!card.hidden));
 };
}

function renderGemShop(host,rows){

 const maxed=rows.filter(x=>x.status==='maxed').length,owned=rows.filter(x=>x.owned>0).length,sections=[...new Set(rows.map(x=>x.section))];

 const tile=(x,i)=>`<button type="button" class="arcade-tile gem-shop-tile ${x.status==='missing'?'arcade-zero':''}" data-gem-shop="${i}" data-search="${esc(`${x.name} ${x.code} ${x.effect} ${x.section}`.toLowerCase())}" aria-pressed="false"><img class="arcade-icon" src="${esc(x.icon)}" alt="" loading="lazy" data-image-fallback-src="assets/PremiumGem.png"><span class="arcade-name">${esc(x.name)}</span><strong>${x.status==='maxed'?'MAX':`${x.known?(x.repeatable?fmt(x.owned)+' purchased':fmt(x.owned)+' / '+fmt(x.max)):'Unknown'}`}</strong><span class="gem-shop-state ${x.status}">${x.status==='maxed'?'✓ Maxed':x.owned?'Purchased':'Not purchased'}</span><span class="upgrade-tip"><strong>${esc(x.name)}</strong><span>${esc(x.effect)}</span></span></button>`;

 host.innerHTML=`<div class="friend-summary"><span><b>${owned}</b> purchased � ${maxed} at limit</span></div><div class="bonus-system-controls"><input type="search" aria-label="Search Gem Shop upgrades…" placeholder="Search Gem Shop upgrades…"><span>${rows.length} shop items</span></div><div class="gem-shop-catalogue">${sections.map(section=>{const sectionRows=rows.map((x,i)=>({x,i})).filter(({x})=>x.section===section);return `<section class="gem-shop-section" data-gem-section="${esc(section.toLowerCase())}"><h3>${esc(section)}</h3><div class="gem-shop-grid compact-upgrades">${sectionRows.map(({x,i})=>tile(x,i)).join('')}</div></section>`;}).join('')}</div><section id="gemShopDetail" class="exp-card upgrade-detail detail-dismissed" aria-live="polite"></section>`;

 const detail=host.querySelector('#gemShopDetail'),buttons=[...host.querySelectorAll('[data-gem-shop]')],show=i=>{const x=rows[i],nextCost=x.known?x.cost+x.costIncrement*x.owned:null;buttons.forEach((b,n)=>{b.classList.toggle('selected',n===i);b.setAttribute('aria-pressed',String(n===i));});detail.innerHTML=`<button class="secondary gem-shop-detail-close" aria-label="Close upgrade details">Close</button><div class="gem-shop-detail-head"><img src="${esc(x.icon)}" alt="" data-image-fallback-src="assets/PremiumGem.png"><div><p class="eyebrow">${esc(x.section)}</p><h3>${esc(x.name)}</h3><strong>${x.status==='maxed'?'✓ Maximum purchases reached':`${x.known?(x.repeatable?fmt(x.owned)+' purchased':fmt(x.owned)+' / '+fmt(x.max)):'Unknown'} purchased`}</strong></div></div><p class="exp-benefit">${esc(x.effect)}</p>${x.quantity>1?`<p>Quantity per purchase: ${fmt(x.quantity)}</p>`:''}${x.status==='maxed'?'<p class="gem-cost">Purchase limit reached.</p>':`<p class="gem-cost"><img src="assets/PremiumGem.png" alt="Gems"> <strong>${nextCost===null?'Unknown':fmt(nextCost)} gems</strong> for the next purchase</p>`}<p class="muted">Restocking items show the saved purchase counter. Limited offers and shop availability may change.</p>`;detail.classList.remove('detail-dismissed');detail.querySelector('.gem-shop-detail-close').onclick=()=>detail.classList.add('detail-dismissed');};

 buttons.forEach((b,i)=>b.onclick=()=>show(i));const input=host.querySelector('input');input.oninput=()=>{const q=input.value.toLowerCase().trim();buttons.forEach(x=>x.hidden=q&&!x.dataset.search.includes(q));host.querySelectorAll('[data-gem-section]').forEach(section=>section.hidden=q&&![...section.querySelectorAll('[data-gem-shop]')].some(tile=>!tile.hidden));};

}

const getRosterAsync=raw=>getRowsAsync(raw).then(()=>rosters.get(raw)||[]);

const getClicker=(raw,key)=>root.ClickerModels.hydrate(clickers.get(raw)?.[key],key);

const api={familyRows,metadata:META,getClicker,systems,getRows,getRowsAsync,getRosterAsync,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BonusSystems=api;})(typeof window!=='undefined'?window:globalThis);
