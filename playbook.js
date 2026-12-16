/* KéziStat Playbook 1.0 — account-scoped cloud library and tactical editor. */
(()=>{
'use strict';
const $=id=>document.getElementById(id), KEY='kezistat_playbook_v1';
const seed=[{id:'csurgo-bal',name:'Csurgó bal',category:'Felállt fal elleni támadás',folder:'Csurgó',defense:'',tags:[],video:'https://ijyhjuwd3qfvpp4q.public.blob.vercel-storage.com/Csurgo_bal_video_H264.mp4',tacticalVideo:'https://ijyhjuwd3qfvpp4q.public.blob.vercel-storage.com/Csurgo_bal_Animacio_H264.mp4',description:'',frames:[]}];
const categories=['Felállt fal elleni támadás','Lerohanás','Visszarendeződés','Védekezés','7:6','Emberelőny','Emberhátrány','Speciális'];
const defenses=['','6:0','5:1','3:2:1','4:2','3:3','5+1','Egyéb'];
const clone=x=>JSON.parse(JSON.stringify(x));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
let draft=null,frameIndex=0,mode='move',drag=null,arrowStart=null,raf=0,playing=false,dirty=false,storageError=false;
const svgNS='http://www.w3.org/2000/svg';
const modes=['move','run','pass','curve-run','curve-pass','arrowmove','bend','feint-left','feint-right','shot','screen','erase'];
let variantId='base';
let scope=null, cloudRows=[], cloudLoaded=false, busy=false, draftRevision=null;
const TABLE='handball_playbook';
function context(){return typeof cloudClient!=='undefined'&&typeof cloudUser!=='undefined'&&cloudClient&&cloudUser?.id?{client:cloudClient,id:cloudUser.id}:null;}
function sameScope(){const c=context();return scope?.id===c?.id&&scope?.client===c?.client;}
function ensureScope(){if(!sameScope())throw Error('A bejelentkezés megváltozott. Nyisd meg újra a Playbookot.');}
function cloudStatus(s){$('pb-cloud-status').textContent=s;$('pb-list-cloud-status').textContent=s;}
function lock(on){busy=on;for(const id of ['view-playbook','view-playbook-list','view-playbook-edit'])$(id).querySelector('.pb-shell').inert=on;}
function errorMessage(e){return e?.message||String(e);}
async function loadCloud(){ensureScope();if(!scope)return;const rows=[];for(let i=0;;i+=100){const {data,error}=await scope.client.from(TABLE).select('play_id,data,revision').eq('user_id',scope.id).order('play_id').range(i,i+99);if(error)throw error;ensureScope();rows.push(...(data||[]));if((data||[]).length<100)break;}if(rows.some(r=>!validPlay(r.data)))throw Error('A felhőben lévő egyik mozgás formátuma hibás; nem írjuk felül.');cloudRows=rows;cloudLoaded=true;}
async function cloudWrite(p,revision){ensureScope();const c=scope;const next=uid();const payload={user_id:c.id,play_id:p.id,data:p,revision:next,updated_at:new Date().toISOString()};let result;if(revision){result=await c.client.from(TABLE).update({data:p,revision:next,updated_at:payload.updated_at}).eq('user_id',c.id).eq('play_id',p.id).eq('revision',revision).select('revision').maybeSingle();}else{result=await c.client.from(TABLE).insert(payload).select('revision').single();}if(result.error)throw result.error;ensureScope();if(!result.data)throw Error('Másik eszközön módosították vagy törölték ezt a mozgást. A saját változatod megőrzéséhez exportáld a piszkozatot, majd nyisd meg újra a felhőből.');cloudRows=cloudRows.filter(r=>r.play_id!==p.id);cloudRows.push({play_id:p.id,data:clone(p),revision:result.data.revision});return result.data.revision;}
async function cloudDelete(p,revision){ensureScope();const {data,error}=await scope.client.from(TABLE).delete().eq('user_id',scope.id).eq('play_id',p.id).eq('revision',revision).select('play_id').maybeSingle();if(error)throw error;ensureScope();if(!data)throw Error('A mozgás időközben megváltozott. Frissítsd a listát.');cloudRows=cloudRows.filter(r=>r.play_id!==p.id);}
async function addToLibrary(items){ensureScope();const existing=read(),ids=new Set(existing.map(p=>p.id));const fresh=[];for(const p of items)if(!ids.has(p.id)){ids.add(p.id);fresh.push(p);}if(scope){for(const p of fresh)await cloudWrite(p,null);}else write([...existing,...fresh]);return fresh.length;}
const variantFields=['name','condition','priority','decisionMaker','keyTask','watch','mistake','video'];
let selectedArrow=-1;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function pointsOf(a){return Array.isArray(a.points)&&a.points.length>=2?a.points:[{x:a.x1,y:a.y1},{x:a.x2,y:a.y2}];}
function smooth(pts){
 let p=pts.map(v=>({...v}));
 if(p.length<=2)return p;
 for(let j=0;j<2;j++){const q=[p[0]];for(let i=0;i<p.length-1;i++){q.push(mix(p[i],p[i+1],.25),mix(p[i],p[i+1],.75));}q.push(p[p.length-1]);p=q;}
 return p;
}
function pathPoints(a){return smooth(pointsOf(a));}
function pathD(a){return pathPoints(a).map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join(' ');}
function setPoints(a,pts){a.points=pts;a.x1=pts[0].x;a.y1=pts[0].y;a.x2=pts.at(-1).x;a.y2=pts.at(-1).y;}
function isPass(a){return a.kind==='pass'||a.kind==='curve-pass';}
function isBallPath(a){return isPass(a)||a.kind==='shot';}
function boundPlayer(f,a){
 const start=pointsOf(a)[0];
 if(isBallPath(a)){const ball=f.players.find(p=>p.side==='b');return ball&&distance(ball,start)<=30?ball:null;}
 return f.players.filter(p=>p.side!=='b').sort((p,q)=>distance(p,start)-distance(q,start)).find(p=>distance(p,start)<=23)||null;
}
function bindArrow(f,a){const p=boundPlayer(f,a);a.playerId=p?.id||null;}
function activePath(f,p){return [...(f.arrows||[])].reverse().find(a=>a.playerId===p.id);}
function ballOwner(f){
 const ball=f.players.find(p=>p.side==='b');
 if(!ball)return null;
 return f.players.filter(p=>p.side!=='b'&&distance(p,ball)<=17).sort((a,b)=>distance(a,ball)-distance(b,ball))[0]||null;
}
function carryBall(ball,owner,dx,dy){ball.x=owner.x+dx;ball.y=owner.y+dy;}
function animatedPosition(a,b,p,q,u){
 if(p.side==='b'&&!activePath(a,p)){
  const owner=ballOwner(a),next=ballOwner(b);
  if(owner&&next&&owner.id===next.id){
   const pos=routePosition(a,b,owner,next,u);
   return {x:pos.x+(p.x-owner.x)*(1-u)+(q.x-next.x)*u,y:pos.y+(p.y-owner.y)*(1-u)+(q.y-next.y)*u};
  }
 }
 return routePosition(a,b,p,q,u);
}
function along(pts,t){
 const lengths=pts.slice(1).map((p,i)=>distance(p,pts[i]));const total=lengths.reduce((x,y)=>x+y,0);let rem=t*total;
 for(let i=0;i<lengths.length;i++){if(rem<=lengths[i]||i===lengths.length-1)return mix(pts[i],pts[i+1],lengths[i]?clamp(rem/lengths[i],0,1):0);rem-=lengths[i];}
 return pts[0];
}
function routePosition(a,b,p,q,u){
 u=timedProgress(a,p.id,u);
 const route=activePath(a,p);if(!route||distance(p,q)<.1)return mix(p,q,u);
 const pts=pathPoints(route),first=pts[0],last=pts.at(-1);
 // Match the exact authored starting and ending player positions while retaining the curve.
 const adjusted=pts.map((v,i)=>{const t=i/(pts.length-1);return {x:v.x+(p.x-first.x)*(1-t)+(q.x-last.x)*t,y:v.y+(p.y-first.y)*(1-t)+(q.y-last.y)*t};});
 return along(adjusted,u);
}
const defensePresets={
 '6:0':[[112,125],[175,178],[266,197],[334,197],[425,178],[488,125]],
 '5:1':[[112,125],[185,183],[300,197],[415,183],[488,125],[300,265]],
 '3:2:1':[[112,125],[300,197],[488,125],[203,247],[397,247],[300,300]],
 '4:2':[[112,125],[260,197],[340,197],[488,125],[190,260],[410,260]],
 '3:3':[[112,125],[300,197],[488,125],[148,265],[300,290],[452,265]]
};
function defaultFrame(){return {stepId:uid(),players:[
{id:'a1',label:'BSZ',side:'a',x:40,y:85},{id:'a2',label:'BÁ',side:'a',x:138,y:287},{id:'a3',label:'IR',side:'a',x:300,y:316},{id:'a4',label:'JÁ',side:'a',x:462,y:287},{id:'a5',label:'JSZ',side:'a',x:560,y:85},{id:'a6',label:'B',side:'a',x:300,y:198},
...defensePresets['6:0'].map(([x,y],i)=>({id:'d'+(i+1),label:String([1,2,3,3,2,1][i]),side:'d',x,y})),{id:'gk',label:'K',side:'g',x:300,y:38},{id:'ball',label:'',side:'b',x:310,y:308}],arrows:[],feints:[],screens:[],note:'',duration:2};}
function read(){if(scope){ensureScope();if(!cloudLoaded)throw Error('A felhőlista még nincs betöltve.');return cloudRows.map(r=>clone(r.data));}try{const v=localStorage.getItem(KEY);if(v===null){storageError=false;return clone(seed);}const a=JSON.parse(v);if(!Array.isArray(a))throw Error('Érvénytelen tárhely');storageError=false;return a;}catch(e){storageError=true;message('A mentett Playbook nem olvasható; az eredeti adatokat nem írjuk felül.');return [];}}
function write(a){if(scope)throw Error('Felhőmentéshez külön mentési művelet szükséges.');if(storageError)throw Error('A helyi tárhelyet előbb helyre kell állítani.');localStorage.setItem(KEY,JSON.stringify(a));}
function message(s){$('pb-status').textContent=s;}
function el(tag,txt){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;}
function button(txt,fn){const b=el('button',txt);b.type='button';b.className='pb-button';b.onclick=fn;return b;}
function fillSelect(id,items){const s=$(id);s.replaceChildren(...items.map(x=>{const o=el('option',x||'Nincs megadva');o.value=x;return o;}));}
function navigate(id){closeComparison();window.kezistatPlayerView?.close();closeVideoExport();stop();showScreen(id);}
function leave(){stop();if(dirty&&!confirm('A nem mentett módosítások elvesznek. Kilépsz?'))return;dirty=false;navigate('view-playbook');}
async function list(){if(busy)return;try{ensureScope();lock(true);if(scope)await loadCloud();navigate('view-playbook-list');renderList();cloudStatus(scope?'Felhő · szinkronizálva':'Helyi mód · nincs bejelentkezés');}catch(e){cloudStatus('Betöltési hiba: '+errorMessage(e));}finally{lock(false);}}
function safeLink(url){try{const u=new URL(url);return u.protocol==='https:'?u.href:'';}catch(e){return '';}}
function renderList(){
const host=$('pb-list');host.replaceChildren();
const q=$('pb-search').value.toLocaleLowerCase('hu').trim(), d=$('pb-filter').value;
const rows=read().filter(p=>(!q||[p.name,p.category,p.folder,p.description].join(' ').toLocaleLowerCase('hu').includes(q))&&(!d||p.defense===d));
$('pb-list-count').textContent=rows.length+' mozgás · '+(scope?'felhő':'helyi tárhely');
if(!rows.length)host.append(el('p','Nincs a szűrésnek megfelelő mozgás.'));
for(const p of rows){
const c=el('article');c.className='pb-item';c.append(el('h3',p.name),el('p',[p.category,p.defense,p.folder].filter(Boolean).join(' · ')));
const meta=el('small',(p.frames?.length||0)+' alaplépés · '+(1+(p.variants?.length||0))+' változat');c.append(meta);
const controls=el('div');controls.className='pb-actions';controls.append(button('Megnyitás / szerkesztés',()=>open(p)));
for(const [label,url] of [['Mérkőzésvideó',p.video],['Korábbi animáció',p.tacticalVideo]]){const href=safeLink(url);if(href){const a=el('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.className='pb-button';controls.append(a);}}
controls.append(button('Törlés',async()=>{if(busy||!confirm('Törlöd ezt a mozgást: '+p.name+'?'))return;try{ensureScope();lock(true);if(scope)await cloudDelete(p,cloudRows.find(r=>r.play_id===p.id)?.revision);else write(read().filter(x=>x.id!==p.id));renderList();}catch(e){alert('Törlési hiba: '+errorMessage(e));}finally{lock(false);}}));c.append(controls);host.append(c);
}}
function open(p){
if(busy)return;ensureScope();draftRevision=p&&scope?cloudRows.find(r=>r.play_id===p.id)?.revision||null:null;
stop();draft=p?clone(p):{id:uid(),name:'',category:categories[0],defense:'6:0',folder:'',description:'',video:'',tacticalVideo:'',frames:[]};
if(!Array.isArray(draft.frames)||!draft.frames.length)draft.frames=[defaultFrame()];
draft.variants=Array.isArray(draft.variants)?draft.variants:[];draft.baseVariant=draft.baseVariant||{name:'Alapváltozat'};
for(const f of [...draft.frames,...draft.variants.flatMap(v=>v.frames||[])])if(!f.stepId)f.stepId=uid();
variantId='base';frameIndex=0;mode='move';arrowStart=null;drag=null;selectedArrow=-1;dirty=false;
for(const k of ['name','category','defense','folder','description','video','tacticalVideo'])$( 'pb-'+k).value=draft[k]||'';
navigate('view-playbook-edit');message(p?'Mozgás megnyitva.':'Új mozgás · húzd a játékosokat a táblán.');render();
}
function variant(id=variantId){return id==='base'?draft.baseVariant:draft.variants.find(v=>v.id===id);}
function ownFrames(id=variantId){return id==='base'?draft.frames:variant(id).frames;}
function activeFrames(id=variantId,seen=new Set()){
 if(id==='base')return draft.frames;
 if(seen.has(id))throw Error('Körkörös változat');seen.add(id);
 const v=variant(id);if(!v)throw Error('Hiányzó változat');
 const parent=activeFrames(v.parentId,seen),i=parent.findIndex(f=>f.stepId===v.forkId);
 if(i<0)throw Error('Hiányzó döntési pont');
 // The branch has its own outgoing actions but inherits the decision-point positions.
 v.frames[0].players=clone(parent[i].players);
 return [...parent.slice(0,i),...v.frames];
}
function frame(){return activeFrames()[frameIndex];}
function isShared(f=frame()){return !ownFrames().includes(f);}
function isForkStart(f=frame()){return draft.variants.some(v=>v.frames[0]===f);}
function changeVariant(id){if(!draft||busy||id===variantId||!variant(id))return;stop();collect();const previousStep=frameIndex;variantId=id;const frames=activeFrames();const forkIndex=frames.indexOf(ownFrames()[0]);frameIndex=Math.min(frames.length-1,Math.max(previousStep,forkIndex));arrowStart=null;selectedArrow=-1;drag=null;render();}
function addVariant(){
 stop();collect();const from=frame(),n=(draft.nextVariantNumber||Math.max(1,...draft.variants.map(v=>v.number||1))+1);
 draft.nextVariantNumber=n+1;
 const f=clone(from);f.stepId=uid();f.arrows=[];f.feints=[];f.screens=[];delete f.timings;delete f.coachingMarks;delete f.templateName;f.note='';
 const parentId=draft.frames.includes(from)?'base':draft.variants.find(v=>v.frames.includes(from))?.id||variantId;
 const v={id:uid(),number:n,name:'Új változat',parentId,forkId:from.stepId,frames:[f]};
 draft.variants.push(v);variantId=v.id;frameIndex=activeFrames().length-1;arrowStart=null;selectedArrow=-1;dirty=true;render();message('Új változat: a döntési pont helyzete közös, a befejezést itt rajzolhatod meg.');
}
function removeVariant(){
 if(variantId==='base'){message('Az alapváltozat nem törölhető.');return;}
 if(draft.variants.some(v=>v.parentId===variantId)){message('Ennek a változatnak további elágazása van; előbb azokat töröld.');return;}
 if(!confirm('Törlöd ezt a változatot és saját lépéseit?'))return;
 stop();collect();const parent=variant().parentId;draft.variants=draft.variants.filter(v=>v.id!==variantId);variantId=parent;frameIndex=0;dirty=true;render();
}
function renderVariantList(){
 const host=$('pb-variant-list');host.replaceChildren();
 const entries=[['base',1,draft.baseVariant],...draft.variants.map(v=>[v.id,v.number,v])];
 const byId=new Map(entries.map(e=>[e[0],e]));
 for(const [id,n,v] of entries){
  const b=button('',()=>changeVariant(id));b.classList.add('pb-variant-card');b.classList.toggle('pb-selected',id===variantId);
  b.setAttribute('aria-pressed',String(id===variantId));b.setAttribute('data-variant-id',id);
  const number=el('span','V'+n);number.className='pb-variant-number';
  const content=el('span');content.className='pb-variant-content';
  const name=el('strong',v.name||'Névtelen');name.className='pb-variant-name';
  const parent=byId.get(v.parentId);
  const meta=el('small',id==='base'?'Alapváltozat':(parent?'V'+parent[1]+' elágazása':'Változat'));
  content.append(name,meta);b.append(number,content);host.append(b);
 }
 $('pb-variant-count').textContent=entries.length+' változat';
}
function renderVariants(){
 renderVariantList();
 $('pb-delete-variant').disabled=variantId==='base';
 for(const k of variantFields)$('pb-v-'+k).value=variant()[k]||'';
 $('pb-variant-info').textContent=isShared()?'Közös lépés · a módosítás minden kapcsolódó változatban látszik.':isForkStart()?'Döntési pont · közös játékospozíciók, saját nyilak és jelölések. A pozíciók a szülőváltozatban szerkeszthetők.':'Saját lépés az aktuális változatban.';
 $('pb-add-frame').disabled=isShared();$('pb-remove-frame').disabled=isShared()||isForkStart();
}
function collect(){
for(const k of ['name','category','defense','folder','description','video','tacticalVideo'])draft[k]=$('pb-'+k).value.trim();
frame().note=$('pb-step-note').value;frame().duration=Math.max(.5,Math.min(15,Number($('pb-duration').value)||2));
for(const k of variantFields)variant()[k]=$('pb-v-'+k).value.trim();
}
// Reflect the whole authored graph about the centre of the 600-unit board.
// Swap positional identities too, so the mirrored left wing is still labelled BSZ.
const mirrorPlayers={a1:'a5',a5:'a1',a2:'a4',a4:'a2',d1:'d6',d6:'d1',d2:'d5',d5:'d2',d3:'d4',d4:'d3'};
const mirrorLabels={BSZ:'JSZ',JSZ:'BSZ','BÁ':'JÁ','JÁ':'BÁ'};
const mirrorId=id=>Object.prototype.hasOwnProperty.call(mirrorPlayers,id)?mirrorPlayers[id]:id;
function mirrorWords(value,title=false){
 if(typeof value!=='string')return value;
 // Only explicit directional terms; free-form coaching text still requires review.
 const terms={'balra':'jobbra','jobbra':'balra','balról':'jobbról','jobbról':'balról','baloldal':'jobboldal','jobboldal':'baloldal','baloldali':'jobboldali','jobboldali':'baloldali','bal oldal':'jobb oldal','jobb oldal':'bal oldal','bal oldali':'jobb oldali','jobb oldali':'bal oldali','balátlövő':'jobbátlövő','jobbátlövő':'balátlövő','bal átlövő':'jobb átlövő','jobb átlövő':'bal átlövő','balszélső':'jobbszélső','jobbszélső':'balszélső','bal szélső':'jobb szélső','jobb szélső':'bal szélső','bal szél':'jobb szél','jobb szél':'bal szél','balszél':'jobbszél','jobbszél':'balszél','bal kéz':'jobb kéz','jobb kéz':'bal kéz','balkezes':'jobbkezes','jobbkezes':'balkezes','bal kézzel':'jobb kézzel','jobb kézzel':'bal kézzel','bsz':'jsz','jsz':'bsz','bá':'já','já':'bá'};
 // Handedness is a real player attribute, not a directional movement: leave it unchanged.
 for(const k of ['bal kéz','jobb kéz','balkezes','jobbkezes','bal kézzel','jobb kézzel'])delete terms[k];
 if(title){terms.bal='jobb';terms.jobb='bal';}
 const keys=Object.keys(terms).sort((a,b)=>b.length-a.length);
 const re=new RegExp('(^|[^\\p{L}\\p{N}])('+keys.join('|')+')(?=$|[^\\p{L}\\p{N}])','giu');
 return value.replace(re,(_,prefix,word)=>{const v=terms[word.toLocaleLowerCase('hu')];return prefix+(word===word.toLocaleUpperCase('hu')?v.toLocaleUpperCase('hu'):word[0]===word[0].toLocaleUpperCase('hu')?v[0].toLocaleUpperCase('hu')+v.slice(1):v);});
}
function mirroredCopy(source){
 const p=clone(source);p.id=uid();delete p.updatedAt;
 const originalName=p.name||'Új mozgás',swapped=mirrorWords(originalName,true);
 p.name=(swapped===originalName?originalName+' – tükrözött':swapped).slice(0,150);
 p.description=mirrorWords(p.description||'');p.video='';p.tacticalVideo='';
 const variants=p.variants||[],allFrames=[...(p.frames||[]),...variants.flatMap(v=>v.frames||[])];
 const steps=new Map(allFrames.map(f=>[f.stepId,uid()])),ids=new Map(variants.map(v=>[v.id,uid()]));
 for(const f of allFrames){
  f.stepId=steps.get(f.stepId);f.note=mirrorWords(f.note||'');
  for(const player of f.players){player.x=600-player.x;player.id=mirrorId(player.id);if(Object.prototype.hasOwnProperty.call(mirrorLabels,player.label))player.label=mirrorLabels[player.label];}
  for(const a of f.arrows){const pts=pointsOf(a).map(v=>({...v,x:600-v.x}));setPoints(a,pts);a.playerId=mirrorId(a.playerId);}
  for(const mark of f.feints||[]){mark.playerId=mirrorId(mark.playerId);mark.direction=mark.direction==='left'?'right':'left';}
  for(const mark of f.screens||[]){mark.playerId=mirrorId(mark.playerId);mark.angle=-mark.angle;}
  for(const t of f.timings||[])t.playerId=mirrorId(t.playerId);
  for(const m of f.coachingMarks||[]){m.playerId=mirrorId(m.playerId);if(m.otherId)m.otherId=mirrorId(m.otherId);if(Number.isFinite(m.angle))m.angle=-m.angle;}
  if(f.templateName)f.templateName=mirrorWords(f.templateName,true)+' – tükör';
 }
 for(const v of [p.baseVariant,...variants].filter(Boolean)){
  for(const k of variantFields){if(k==='video'){v[k]='';continue;}if(typeof v[k]==='string')v[k]=mirrorWords(v[k],k==='name');}
 }
 for(const v of variants){v.id=ids.get(v.id);v.parentId=v.parentId==='base'?'base':ids.get(v.parentId);v.forkId=steps.get(v.forkId);}
 if(!validPlay(p))throw Error('A tükrözött mozgás adatszerkezete hibás; nem mentjük el.');
 return p;
}
function mirrorDraft(){
 if(!draft||busy)return;
 stop();collect();
 if(!draft.name){message('Előbb nevezd el és mentsd el az eredeti mozgást.');return;}
 try{
  ensureScope();
  if(dirty||!read().some(p=>p.id===draft.id)){message('Előbb mentsd el az eredeti mozgást, hogy biztosan megmaradjon.');return;}
  if(!confirm('Elkészíted a teljes mozgás tükörképét külön új figuraként? Az eredeti megmarad. A videólinkeket nem másoljuk át, a szakmai szövegeket ellenőrizd.'))return;
  const copy=mirroredCopy(draft),oldName=draft.name;
  open(copy);draftRevision=null;dirty=true;
  message('Tükrözött piszkozat elkészült: '+oldName+' → '+copy.name+'. Ellenőrizd a szakmai szövegeket, nevezd át, majd Mentés.');
  $('pb-name').focus();$('pb-name').select();
 }catch(e){message('Tükrözési hiba: '+errorMessage(e));}
}
async function save(){
if(busy)return;stop();collect();if(!draft.name){message('Adj nevet a mozgásnak!');$('pb-name').focus();return;}
if([draft.video,draft.tacticalVideo,draft.baseVariant.video,...draft.variants.map(v=>v.video)].some(x=>x&&!safeLink(x))){message('A videólink HTTPS-cím legyen.');return;}
try{ensureScope();lock(true);draft.updatedAt=new Date().toISOString();const snapshot=clone(draft);if(!validPlay(snapshot))throw Error('A mozgás adatszerkezete hibás; nem mentjük felül.');if(scope){draftRevision=await cloudWrite(snapshot,draftRevision);message('Mozgás mentve a felhőbe.');}else{const a=read();write([...a.filter(x=>x.id!==draft.id),snapshot]);message('Mozgás mentve ezen a böngészőn (helyi mód).');}dirty=false;refreshTemplates();}
catch(e){message('Mentési hiba: '+errorMessage(e));}finally{lock(false);}
}
function S(tag,attrs={},txt){const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(txt!==undefined)n.textContent=txt;return n;}
function feintDirection(f,id){return (f.feints||[]).find(m=>m&&m.playerId===id)?.direction;}
function feintPath(direction){const k=direction==='left'?-1:1;return 'M '+(k*19)+' 11 L '+(k*26)+' 3 L '+(k*21)+' -3 L '+(k*36)+' -13 M '+(k*26)+' -14 L '+(k*36)+' -13 L '+(k*34)+' -3';}
function drawFeint(g,p,f,ghost){
 const direction=feintDirection(f,p.id);if(direction!=='left'&&direction!=='right')return;
 const d=feintPath(direction),k=direction==='left'?-1:1;
 const mark=S('g',{'data-feint':p.id,'aria-label':direction==='left'?'Csel balra':'Csel jobbra'});
 mark.append(S('path',{d,fill:'none',stroke:'#18232d','stroke-width':6,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));
 mark.append(S('path',{d,fill:'none',stroke:'#ffd15c','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));
 if(!ghost)mark.append(S('rect',{x:k<0?-41:17,y:-19,width:24,height:35,fill:'transparent','pointer-events':'all'}));
 g.append(mark);
}
function drawScreen(g,p,f,ghost){
 const mark=(f.screens||[]).find(m=>m.playerId===p.id);if(!mark)return;
 const t=S('g',{'data-screen':p.id,transform:'rotate('+mark.angle+')','aria-label':'Zárás'});
 const d='M 0 -18 V -33 M -13 -33 H 13';
 t.append(S('path',{d,fill:'none',stroke:'#18232d','stroke-width':7,'stroke-linecap':'round','pointer-events':'none'}));
 t.append(S('path',{d,fill:'none',stroke:'#7ef2cf','stroke-width':3.5,'stroke-linecap':'round','pointer-events':'none'}));
 if(!ghost)t.append(S('rect',{x:-17,y:-39,width:34,height:24,fill:'transparent','pointer-events':'all'}));
 g.append(t);
}
function draw(f,ghost=false){
const layer=$('pb-drawing');layer.replaceChildren();
for(const [i,a] of (f.arrows||[]).entries()){
 const pass=isPass(a),shot=a.kind==='shot',c=shot?'#f45151':pass?'#f7d15e':'#f5f8fb',d=pathD(a);
 if(!ghost&&i===selectedArrow)layer.append(S('path',{d,fill:'none',stroke:'#28d89a','stroke-width':9,opacity:.8,'pointer-events':'none'}));
 if(shot)layer.append(S('path',{d,fill:'none',stroke:c,'stroke-width':9,'stroke-linecap':'round','marker-end':'url(#pb-shot-head)','pointer-events':'none'}),S('path',{d,fill:'none',stroke:'#ffe4d5','stroke-width':2,'pointer-events':'none'}));
 else layer.append(S('path',{d,fill:'none',stroke:c,'stroke-width':3.5,'stroke-linecap':'round','stroke-linejoin':'round','stroke-dasharray':pass?'8 6':'none','marker-end':pass?'url(#pb-pass-head)':'url(#pb-run-head)','pointer-events':'none'}));
}
if(!ghost&&drag?.type==='draw'&&drag.points.length>=2){const a={kind:mode,points:drag.points};layer.append(S('path',{d:pathD(a),fill:'none',stroke:isPass(a)?'#f7d15e':'#fff','stroke-width':3.5,'stroke-linecap':'round','stroke-dasharray':isPass(a)?'8 6':'none','marker-end':isPass(a)?'url(#pb-pass-head)':'url(#pb-run-head)','pointer-events':'none'}));}
for(const p of [...f.players].sort((a,b)=>Number(a.side==='b')-Number(b.side==='b'))){const g=S('g',{'data-player':p.id,transform:'translate('+p.x+' '+p.y+')',style:'cursor:'+(ghost?'default':'grab')});
const color={a:'#176cb5',d:'#c64445',g:'#27a16d',b:'#f9ba3a'}[p.side]||'#fff';
if(!ghost&&ballOwner(f)?.id===p.id)g.append(S('circle',{r:20,fill:'none',stroke:'#f9ba3a','stroke-width':2,'pointer-events':'none'}));
g.append(S('circle',{r:p.side==='b'?7:17,fill:color,stroke:'#fff','stroke-width':p.side==='b'?1.5:2}));if(p.label)g.append(S('text',{'text-anchor':'middle',y:4,fill:'#fff','font-size':11,'font-weight':700,'pointer-events':'none'},p.label));if(p.side!=='b'){drawFeint(g,p,f,ghost);drawScreen(g,p,f,ghost);}layer.append(g);}
drawCoaching(layer,f,ghost);
if(arrowStart&&!ghost)layer.append(S('circle',{cx:arrowStart.x,cy:arrowStart.y,r:7,fill:'none',stroke:'#fff','stroke-width':2,'pointer-events':'none'}));
}
function render(){
if(!draft)return;const f=frame();draw(f);renderVariants();renderCoaching(f);
$('pb-step-note').value=f.note||'';$('pb-duration').value=f.duration||2;
$('pb-step-count').textContent=(frameIndex+1)+' / '+activeFrames().length+' lépés';
const host=$('pb-frames');host.replaceChildren(...activeFrames().map((f,i)=>{const b=button((isShared(f)?'↳ ':'')+String(i+1),()=>{stop();collect();frameIndex=i;arrowStart=null;selectedArrow=-1;render();});b.classList.toggle('pb-selected',i===frameIndex);return b;}));
for(const m of modes)$('pb-mode-'+m).classList.toggle('pb-selected',mode===m);
}
function setMode(m){stop();collect();mode=m;arrowStart=null;drag=null;selectedArrow=-1;render();
 const hint={move:'Húzd a játékost vagy a labdát.',run:'Koppints a kezdő- és végpontra.',pass:'Koppints a kezdő- és végpontra.', 'curve-run':'Húzd szabadon a futás ívét a játékostól.', 'curve-pass':'Húzd szabadon a passz ívét a labdától.',arrowmove:'Fogd meg a nyilat és húzd arrébb.',bend:'Fogd meg a nyíl középső részét és alakítsd az ívet.','feint-left':'Koppints a játékosra a balra csel jelöléséhez. Újabb koppintás törli.', 'feint-right':'Koppints a játékosra a jobbra csel jelöléséhez. Újabb koppintás törli.',shot:'Koppints a labda közelébe, majd a lövés célpontjára (akár a kapuba).',screen:'Koppints a záró játékosra, majd a zárás irányába; a meglévő T jelet húzva forgathatod.',erase:'Koppints a törlendő nyílra, csel- vagy zárásjelre.'};message(hint[m]);}
function point(e){const svg=$('pb-board'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(svg.getScreenCTM().inverse());return {x:Math.max(14,Math.min(586,p.x)),y:Math.max(mode==='shot'?3:14,Math.min(346,p.y))};}
function distToLine(p,a){const dx=a.x2-a.x1,dy=a.y2-a.y1;const t=Math.max(0,Math.min(1,((p.x-a.x1)*dx+(p.y-a.y1)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x1-t*dx,p.y-a.y1-t*dy);}
function hitArrow(f,p){
 let best={index:-1,d:20};
 (f.arrows||[]).forEach((a,i)=>{const pts=pathPoints(a);for(let j=1;j<pts.length;j++){const d=distToLine(p,{x1:pts[j-1].x,y1:pts[j-1].y,x2:pts[j].x,y2:pts[j].y});if(d<best.d)best={index:i,d};}});
 return best.index;
}
function commitArrow(f,a){
 bindArrow(f,a);f.arrows.push(a);selectedArrow=f.arrows.length-1;dirty=true;
 const player=f.players.find(p=>p.id===a.playerId);
 message(player?'Útvonal hozzárendelve: '+(player.label||'labda')+' · a következő lépés követi az ívet.':'Nyíl mentve rajzként. Az animációhoz a játékos vagy labda közeléből indítsd.');
}
function down(e){
 if(!draft||playing||e.button>0||drag)return;e.preventDefault();const p=point(e),f=frame();
 if(mode==='move'){
  if(isForkStart()){message('A döntési pont játékospozícióit a szülőváltozatban módosítsd.');return;}
  const key=e.target.closest('[data-player]')?.getAttribute('data-player');const obj=f.players.find(x=>x.id===key);if(!obj)return;const ball=f.players.find(x=>x.side==='b');const carrying=ball&&ballOwner(f)?.id===obj.id;
  drag={type:'player',id:key,dx:obj.x-p.x,dy:obj.y-p.y,pointer:e.pointerId,carry:carrying?{id:ball.id,dx:ball.x-obj.x,dy:ball.y-obj.y}:null};
 }else if(mode==='screen'){
  const mark=e.target.closest('[data-screen]')?.getAttribute('data-screen');
  if(mark){const player=f.players.find(x=>x.id===mark);if(player){drag={type:'screen',id:mark,pointer:e.pointerId};$('pb-board').setPointerCapture(e.pointerId);}return;}
  if(arrowStart?.playerId){
   const player=f.players.find(x=>x.id===arrowStart.playerId);if(player&&distance(player,p)>5){
    f.screens=(f.screens||[]).filter(m=>m.playerId!==player.id);
    f.screens.push({playerId:player.id,angle:Math.atan2(p.x-player.x,player.y-p.y)*180/Math.PI});dirty=true;
   }arrowStart=null;draw(f);return;
  }
  const key=e.target.closest('[data-player]')?.getAttribute('data-player');const player=f.players.find(x=>x.id===key&&x.side!=='b')||(key==='ball'?ballOwner(f):null);
  if(!player){message('Válassz záró játékost.');return;}arrowStart={x:player.x,y:player.y,playerId:player.id};draw(f);message('Most jelöld ki, melyik irányba zárjon.');return;
 }else if(mode==='feint-left'||mode==='feint-right'){
  const key=e.target.closest('[data-player]')?.getAttribute('data-player');
  let player=f.players.find(x=>x.id===key);
  if(player?.side==='b')player=ballOwner(f);
  if(!player){player=f.players.filter(x=>x.side!=='b'&&distance(x,p)<=17).sort((a,b)=>distance(a,p)-distance(b,p))[0];}
  if(!player){message('Válassz egy játékost a cseljelhez.');return;}
  const direction=mode==='feint-left'?'left':'right',old=feintDirection(f,player.id);
  f.feints=(f.feints||[]).filter(m=>m.playerId!==player.id);
  if(old!==direction)f.feints.push({playerId:player.id,direction});
  dirty=true;draw(f);message((player.label||'Játékos')+' · '+(old===direction?'Cseljel törölve':direction==='left'?'Csel balra':'Csel jobbra'));return;
 }else if(mode==='erase'){
  const screenKey=e.target.closest('[data-screen]')?.getAttribute('data-screen');
  if(screenKey){f.screens=(f.screens||[]).filter(m=>m.playerId!==screenKey);dirty=true;draw(f);message('Zárásjel törölve.');return;}
  const key=e.target.closest('[data-feint]')?.getAttribute('data-feint');
  if(key){f.feints=(f.feints||[]).filter(m=>m.playerId!==key);dirty=true;draw(f);message('Cseljel törölve.');return;}
  const i=hitArrow(f,p);if(i>=0){f.arrows.splice(i,1);selectedArrow=-1;dirty=true;draw(f);}return;
 }else if(mode==='arrowmove'||mode==='bend'){
  const i=hitArrow(f,p);if(i<0){selectedArrow=-1;draw(f);return;}
  selectedArrow=i;let pts=pointsOf(f.arrows[i]).map(x=>({...x}));
  if(mode==='bend'){const sampled=[];const path=pathPoints(f.arrows[i]);for(let j=0;j<=32;j++)sampled.push(along(path,j/32));pts=sampled;}
  let near=0;pts.forEach((v,j)=>{if(distance(v,p)<distance(pts[near],p))near=j;});
  drag={type:mode,index:i,points:pts,origin:p,near,pointer:e.pointerId};draw(f);
 }else if(mode==='curve-run'||mode==='curve-pass'){
  selectedArrow=-1;drag={type:'draw',points:[p],pointer:e.pointerId};draw(f);
 }else{
  if(!arrowStart){arrowStart=p;draw(f);}else{if(distance(p,arrowStart)>8){commitArrow(f,{x1:arrowStart.x,y1:arrowStart.y,x2:p.x,y2:p.y,kind:mode});}arrowStart=null;draw(f);}return;
 }
 $('pb-board').setPointerCapture(e.pointerId);
}
function move(e){
 if(!drag||drag.pointer!==e.pointerId)return;const p=point(e),f=frame();
 if(drag.type==='player'){const o=f.players.find(x=>x.id===drag.id);if(!o)return;o.x=clamp(p.x+drag.dx,14,586);o.y=clamp(p.y+drag.dy,14,346);if(drag.carry){const ball=f.players.find(x=>x.id===drag.carry.id);if(ball)carryBall(ball,o,drag.carry.dx,drag.carry.dy);}dirty=true;}
 else if(drag.type==='screen'){const player=f.players.find(x=>x.id===drag.id),mark=(f.screens||[]).find(m=>m.playerId===drag.id);if(player&&mark&&distance(player,p)>5){mark.angle=Math.atan2(p.x-player.x,player.y-p.y)*180/Math.PI;dirty=true;}}
 else if(drag.type==='draw'){if(drag.points.length<240&&distance(drag.points.at(-1),p)>=3)drag.points.push(p);}
 else{
  const a=f.arrows[drag.index];if(!a)return;let dx=p.x-drag.origin.x,dy=p.y-drag.origin.y;const pts=drag.points;
  if(drag.type==='arrowmove'){dx=clamp(dx,14-Math.min(...pts.map(v=>v.x)),586-Math.max(...pts.map(v=>v.x)));dy=clamp(dy,(a.kind==='shot'?3:14)-Math.min(...pts.map(v=>v.y)),346-Math.max(...pts.map(v=>v.y)));setPoints(a,pts.map(v=>({x:v.x+dx,y:v.y+dy})));}
  else{const n=pts.length-1,center=clamp(drag.near,1,n-1);setPoints(a,pts.map((v,i)=>{const w=i<=center?Math.sin(Math.PI/2*i/center):Math.sin(Math.PI/2*(n-i)/(n-center));return {x:clamp(v.x+dx*w,14,586),y:clamp(v.y+dy*w,14,346)};}));}
  dirty=true;
 }
 draw(f);
}
function up(e){
 if(!drag||e.pointerId!==drag.pointer)return;const d=drag,f=frame();
 if(d.type==='draw'&&e.type!=='pointercancel'){
  const p=point(e);if(distance(d.points.at(-1),p)>1)d.points.push(p);
  const length=d.points.slice(1).reduce((sum,v,i)=>sum+distance(v,d.points[i]),0);
  if(length>10){const a={kind:mode};setPoints(a,d.points);commitArrow(f,a);}
 }else if(d.type==='arrowmove'||d.type==='bend'){const a=f.arrows[d.index];if(a)bindArrow(f,a);}
 drag=null;draw(f);
}
function addFrame(){stop();collect();if(isShared()){message('Közös lépés beszúrásához válts a szülőváltozatra.');return;}const previous=frame(),f=clone(previous);f.stepId=uid();const owner=ballOwner(previous),oldBall=previous.players.find(p=>p.side==='b');for(const p of f.players){const a=activePath(previous,p);if(a){const end=pointsOf(a).at(-1);p.x=end.x;p.y=end.y;}}if(owner&&oldBall&&!activePath(previous,oldBall)){const nextOwner=f.players.find(p=>p.id===owner.id),ball=f.players.find(p=>p.id===oldBall.id);if(nextOwner&&ball)carryBall(ball,nextOwner,oldBall.x-owner.x,oldBall.y-owner.y);}f.arrows=[];f.feints=[];f.screens=[];delete f.timings;delete f.coachingMarks;delete f.templateName;f.note='';const own=ownFrames();own.splice(own.indexOf(previous)+1,0,f);frameIndex++;dirty=true;arrowStart=null;selectedArrow=-1;render();}
function removeFrame(){stop();if(isShared()||isForkStart()||ownFrames().length===1){message('Ez a lépés nem törölhető ebben a változatban.');return;}const f=frame();if(draft.variants.some(v=>v.forkId===f.stepId)){message('Ez egy döntési pont; előbb töröld az abból induló változatokat.');return;}collect();const own=ownFrames();own.splice(own.indexOf(f),1);frameIndex=Math.min(frameIndex,activeFrames().length-1);dirty=true;arrowStart=null;selectedArrow=-1;render();}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;const was=playing;playing=false;if($('pb-play'))$('pb-play').textContent='▶ Animáció';if(was&&draft)draw(frame());}
function play(){
if(playing){stop();return;}collect();if(activeFrames().length<2){message('Az animációhoz hozz létre legalább két lépést.');return;}playing=true;$('pb-play').textContent='■ Leállítás';let i=0,t0=null;const frames=clone(activeFrames());function tick(t){if(!playing)return;if(t0===null)t0=t;const a=frames[i],b=frames[i+1],u=Math.min(1,(t-t0)/(Math.max(.5,a.duration||2)*1000));const f=animationFrame(a,b,u);draw(f,true);if(u>=1){i++;t0=t;if(i>=frames.length-1){playing=false;raf=0;$('pb-play').textContent='▶ Animáció';frameIndex=frames.length-1;selectedArrow=-1;render();return;}}raf=requestAnimationFrame(tick);}raf=requestAnimationFrame(tick);
}
function downloadPlays(a,name){const url=URL.createObjectURL(new Blob([JSON.stringify({version:2,plays:a},null,2)],{type:'application/json'}));const link=el('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function exportAll(){try{ensureScope();const a=read();if(!storageError)downloadPlays(a,'kezistat-playbook.json');}catch(e){alert(errorMessage(e));}}
function exportDraft(){if(!draft||busy)return;collect();if(!draft.name){message('Adj nevet a mozgásnak!');return;}const p=clone(draft);p.id=uid();p.name+=' (piszkozat)';downloadPlays([p],'kezistat-playbook-piszkozat.json');}

const markTypes={dribble:'Labdavezetés',jump:'Felugrás',gap:'Területnyitás',switch:'Védőváltás',fake:'Lövőcsel',facing:'Testirány'};
function timedProgress(f,id,u){const t=(f.timings||[]).find(x=>x.playerId===id);return t?clamp((u-t.start)/(t.end-t.start),0,1):u;}
function animationFrame(a,b,u){return {arrows:a.arrows,feints:a.feints||[],screens:a.screens||[],coachingMarks:a.coachingMarks||[],phase:u,players:a.players.map(p=>{const q=b.players.find(x=>x.id===p.id)||p;return {...p,...animatedPosition(a,b,p,q,u)};})};}
function validCoaching(f){
 return (!f.timings||Array.isArray(f.timings)&&f.timings.every(t=>t&&typeof t.playerId==='string'&&Number.isFinite(t.start)&&Number.isFinite(t.end)&&t.start>=0&&t.end<=1&&t.start<t.end))&&
 (!f.coachingMarks||Array.isArray(f.coachingMarks)&&f.coachingMarks.every(m=>m&&Object.prototype.hasOwnProperty.call(markTypes,m.kind)&&typeof m.playerId==='string'&&(!m.otherId||typeof m.otherId==='string')&&Number.isFinite(m.angle??0)))&&
 (f.templateName===undefined||typeof f.templateName==='string');
}
function selectedOptions(id,items){const n=$(id),old=n.value;n.replaceChildren(...items.map(([v,label])=>{const o=el('option',label);o.value=v;return o;}));if(items.some(x=>x[0]===old))n.value=old;else n.value=items[0]?.[0]||'';}
function cleanStep(f){return !(f.arrows||[]).length&&!(f.feints||[]).length&&!(f.screens||[]).length&&!(f.coachingMarks||[]).length&&!(f.timings||[]).length;}
function applyDefense(){
 if(!draft||busy)return;stop();collect();const f=frame(),type=$('pb-defense-preset').value;
 if(!defensePresets[type])return;
 if(isShared()||isForkStart()||!cleanStep(f)){message('A védekezési sablon csak saját, jelölés nélküli lépésen alkalmazható.');return;}
 if(!confirm('A hat védő pozícióját '+type+' alapfelállásra állítod ezen a lépésen?'))return;
 const defenders=f.players.filter(p=>p.side==='d').sort((a,b)=>a.id.localeCompare(b.id));
 if(defenders.length!==6){message('A sablonhoz hat védő szükséges.');return;}
 defenders.forEach((p,i)=>{[p.x,p.y]=defensePresets[type][i];p.label=String(type==='6:0'?[1,2,3,3,2,1][i]:i+1);});
 if(frameIndex===0&&variantId==='base'){draft.defense=type;$('pb-defense').value=type;}
 dirty=true;render();message(type+' alaphelyzet beállítva. A többi lépés változatlan.');
}
function renderTiming(f){
 const id=$('pb-time-player').value,t=(f.timings||[]).find(x=>x.playerId===id),d=Number($('pb-duration').value)||f.duration||2;
 $('pb-time-start').value=String(Math.round((t?.start??0)*d*100)/100);$('pb-time-end').value=String(Math.round((t?.end??1)*d*100)/100);
 $('pb-time-summary').textContent=(f.timings||[]).map(t=>{const p=f.players.find(p=>p.id===t.playerId);return (p?.label||'Labda')+': '+(t.start*d).toFixed(2)+'–'+(t.end*d).toFixed(2)+' mp';}).join(' · ')||'Minden játékos a teljes lépésidő alatt mozog.';
}
function setTiming(reset=false){
 if(!draft||busy)return;stop();collect();const f=frame(),id=$('pb-time-player').value,d=f.duration;
 if(!f.players.some(p=>p.id===id))return;
 const start=Number($('pb-time-start').value),end=Number($('pb-time-end').value);
 if(!reset&&(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>d+.0001||end<=start)){message('Az időzítés 0 és '+d+' mp közé essen, a vége legyen később.');return;}
 f.timings=(f.timings||[]).filter(t=>t.playerId!==id);
 if(!reset&&(start>0||end<d))f.timings.push({playerId:id,start:start/d,end:Math.min(1,end/d)});
 dirty=true;renderTiming(f);message('Mozgásidőzítés beállítva. A játékos a kezdésig vár, a végén megáll.');
}
function markAction(remove=false){
 if(!draft||busy)return;stop();collect();const f=frame(),kind=$('pb-mark-kind').value,playerId=$('pb-mark-player').value,otherId=$('pb-mark-other').value,angle=Number($('pb-mark-angle').value)||0;
 if(!Object.prototype.hasOwnProperty.call(markTypes,kind)||!f.players.some(p=>p.id===playerId&&p.side!=='b'))return;
 const pair=['gap','switch'].includes(kind);
 if(!remove&&pair&&(otherId===playerId||!f.players.some(p=>p.id===otherId&&p.side!=='b'))){message('Válassz két különböző játékost.');return;}
 f.coachingMarks=(f.coachingMarks||[]).filter(m=>!(m.kind===kind&&m.playerId===playerId));
 if(!remove)f.coachingMarks.push({kind,playerId,...(pair?{otherId}:{}),angle:clamp(angle,-180,180)});
 dirty=true;render();message(remove?'Jelölés törölve.':markTypes[kind]+' jelölés hozzáadva.');
}
function markGeometry(f,m){
 const p=f.players.find(p=>p.id===m.playerId),q=f.players.find(p=>p.id===m.otherId);if(!p)return null;
 const x=p.x,y=p.y,phase=f.phase??0,a=(m.angle||0)*Math.PI/180;
 if((m.kind==='gap'||m.kind==='switch')&&q)return {x:(x+q.x)/2,y:(y+q.y)/2,points:[p,q],label:m.kind==='gap'?'RÉS':'VÁLTÁS',color:m.kind==='gap'?'#65efb0':'#b4e1ff'};
 return {x:x+Math.sin(a)*31,y:y-Math.cos(a)*31,label:({dribble:'LABDA',jump:'UGRÁS',fake:'CSEL',facing:'↑'})[m.kind]||markTypes[m.kind],color:m.kind==='fake'?'#ff8b79':'#ffe078',p,a,phase};
}
function drawCoaching(layer,f,ghost){
 for(const m of f.coachingMarks||[]){const g=markGeometry(f,m);if(!g)continue;
  if(g.points){const [p,q]=g.points;layer.append(S('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y,stroke:g.color,'stroke-width':m.kind==='gap'?15:3,opacity:.65,'stroke-dasharray':m.kind==='switch'?'7 5':'none','pointer-events':'none'}));}
  else if(m.kind==='facing'){layer.append(S('line',{x1:g.p.x,y1:g.p.y,x2:g.x,y2:g.y,stroke:g.color,'stroke-width':3,'marker-end':'url(#pb-run-head)','pointer-events':'none'}));continue;}
  else if(m.kind==='dribble'&&ghost){const r=4+3*Math.abs(Math.sin(g.phase*6*Math.PI));layer.append(S('circle',{cx:g.x,cy:g.y,r,fill:g.color,'pointer-events':'none'}));}
  layer.append(S('rect',{x:g.x-23,y:g.y-9,width:46,height:18,rx:5,fill:'#15232c',opacity:.9,'pointer-events':'none'}),S('text',{x:g.x,y:g.y+3,'font-size':9,'font-weight':700,'text-anchor':'middle',fill:g.color,'pointer-events':'none'},g.label));
 }
}
const builtinCombos=[['cross','Irányító–átlövő kereszt'],['cross2','Átlövő–átlövő kereszt'],['wing','Szélső befutása'],['pivot','Beálló felzárása'],['double','Dupla kereszt'],['swap','Helycsere'],['second','Második beálló']];
let templateEntries=[];
function refreshTemplates(){
 templateEntries=[];try{for(const p of read())for(const f of [...(p.frames||[]),...(p.variants||[]).flatMap(v=>v.frames||[])])if(f.templateName)templateEntries.push({name:p.name+' · '+f.templateName,frame:f});}catch(e){}
 selectedOptions('pb-combo',[...builtinCombos,...templateEntries.map((t,i)=>['saved:'+i,t.name])]);
}
function setComboDefaults(){const key=$('pb-combo').value;const pair={cross:['a3','a2'],cross2:['a2','a4'],wing:['a1','a2'],pivot:['a6','a3'],double:['a2','a4'],swap:['a2','a4'],second:['a1','a6']}[key];if(pair){$('pb-combo-player').value=pair[0];$('pb-combo-other').value=pair[1];}}
function renderCoaching(f){
 const people=f.players.map(p=>[p.id,p.label||'Labda']),nonball=people.filter(p=>p[0]!=='ball');
 selectedOptions('pb-time-player',people);selectedOptions('pb-mark-player',nonball);selectedOptions('pb-mark-other',nonball);const attackers=f.players.filter(p=>p.side==='a').map(p=>[p.id,p.label]);selectedOptions('pb-combo-player',attackers);selectedOptions('pb-combo-other',attackers);
 $('pb-template-name').value=f.templateName||'';renderTiming(f);refreshTemplates();if($('pb-combo-player').value===$('pb-combo-other').value)setComboDefaults();
 $('pb-mark-summary').textContent=(f.coachingMarks||[]).map(m=>markTypes[m.kind]+' · '+(f.players.find(p=>p.id===m.playerId)?.label||m.playerId)).join(' / ')||'Nincs külön jelölés.';
}
function saveTemplateName(){
 if(!draft||busy)return;stop();collect();const f=frame(),name=$('pb-template-name').value.trim().slice(0,100);if(isShared()){message('A közös lépést a szülőváltozatban jelöld meg.');return;}
 if(name&&cleanStep(f)){message('Előbb rajzolj vagy jelölj meg egy mozgáselemet.');return;}
 if(name)f.templateName=name;else delete f.templateName;
 dirty=true;message(name?'Mozgáselem megjelölve. Mentés után a többi figurában is választható.':'Mozgáselem neve törölve; a figura nem változik.');
}
function applyCombo(){
 if(!draft||busy)return;stop();collect();const f=frame(),key=$('pb-combo').value;
 if(isShared()||!cleanStep(f)){message('Mozgáskombinációt saját, üres jelölésű lépésre illessz be.');return;}
 const work=clone(f),find=id=>work.players.find(p=>p.id===id),path=(p,pts)=>{if(!p)return;const a={kind:pts.length>2?'curve-run':'run',playerId:p.id};setPoints(a,pts.map(v=>({x:clamp(v.x,14,586),y:clamp(v.y,14,346)})));work.arrows.push(a);};
 if(key.startsWith('saved:')){
  const src=templateEntries[Number(key.slice(6))]?.frame;if(!src)return;
  for(const a of src.arrows||[]){const op=src.players.find(p=>p.id===a.playerId),np=find(a.playerId);if(a.playerId&&(!op||!np)){message('A mozgáselemhez szükséges poszt hiányzik.');return;}
   const b=clone(a),dx=op?np.x-op.x:0,dy=op?np.y-op.y:0;
   const points=pointsOf(a);setPoints(b,points.map((v,i)=>{const weight=a.kind==='shot'?1-i/(points.length-1):1;return {x:clamp(v.x+dx*weight,14,586),y:clamp(v.y+dy*weight,a.kind==='shot'?3:14,346)};}));work.arrows.push(b);}
  for(const k of ['feints','screens','timings','coachingMarks'])work[k]=clone(src[k]||[]);
 }else{
  const p=find($('pb-combo-player').value),q=find($('pb-combo-other').value);
  if(!p||!q||p.id===q.id||p.side!=='a'||q.side!=='a'){message('A gyári kombinációhoz válassz két különböző támadó posztot.');return;}
  const dx=q.x-p.x,mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2};
  if(['cross','cross2','swap','double'].includes(key)){
   path(p,[p,{x:mid.x,y:mid.y+(key==='swap'?0:22)},q]);path(q,[q,{x:mid.x,y:mid.y-(key==='swap'?0:22)},p]);
   if(key==='double'){const r=work.players.find(v=>v.side==='a'&&v.id!==p.id&&v.id!==q.id&&v.id==='a3')||work.players.find(v=>v.side==='a'&&v.id!==p.id&&v.id!==q.id);if(r)path(r,[r,{x:(r.x+mid.x)/2,y:r.y+12},{x:mid.x,y:mid.y+50}]);}
  }else if(key==='wing'||key==='second'){path(p,[p,{x:(p.x+q.x)/2,y:Math.max(30,q.y-42)},{x:q.x+(dx>0?-36:36),y:Math.max(35,q.y-32)}]);}
  else if(key==='pivot'){const target={x:q.x+(dx>0?-35:35),y:q.y-18};path(p,[p,target]);work.screens=[{playerId:p.id,angle:dx>0?90:-90}];}
  else return;
 }
 if(!confirm('Beilleszted a mozgáselemet az aktuális lépésbe? Az útvonalakat utána szabadon alakíthatod.'))return;
 for(const k of ['arrows','feints','screens','timings','coachingMarks'])if(work[k])f[k]=work[k];
 dirty=true;render();message('Mozgáselem beillesztve. A Következő lépés gombbal mozgasd végig a játékosokat. Ellenőrizd a pozíciókat.');
}


let comparison=null,comparisonURL='',comparisonRAF=0;
function compareStatus(s){$('pb-compare-status').textContent=s;}
function stopComparison(){if(comparisonRAF)cancelAnimationFrame(comparisonRAF);comparisonRAF=0;$('pb-compare-video').pause();}
function closeComparison(){
 const d=$('pb-compare-dialog');if(!d||!d.open&&!comparison)return;
 stopComparison();const v=$('pb-compare-video');v.removeAttribute('src');v.load();
 if(comparisonURL)URL.revokeObjectURL(comparisonURL);comparisonURL='';comparison=null;
 $('pb-compare-file').value='';$('pb-compare-url').value='';$('pb-compare-canvas').getContext('2d').clearRect(0,0,$('pb-compare-canvas').width,$('pb-compare-canvas').height);if(d.open)d.close();
}
function snapshotForReview(){
 ensureScope();collect();const frames=clone(activeFrames()),duration=frames.slice(0,-1).reduce((s,f)=>s+Math.max(.5,f.duration||2),0);
 return {frames,duration,title:draft.name||'Új mozgás',variantName:variant().name||'Alapváltozat'};
}
function reviewFrame(s,t){
 let remain=clamp(t,0,s.duration),i=0;
 while(i<s.frames.length-1&&remain>=Math.max(.5,s.frames[i].duration||2)){remain-=Math.max(.5,s.frames[i].duration||2);i++;}
 const a=s.frames[i],b=s.frames[i+1];return {frame:b?animationFrame(a,b,clamp(remain/Math.max(.5,a.duration||2),0,1)):a,index:i,note:a.note||''};
}
function drawComparison(t){
 if(!comparison)return;const s=comparison,f=reviewFrame(s,t);renderExport(f.frame,s.title,s.variantName,clamp(t,0,s.duration),s.duration,$('pb-compare-canvas'));
 $('pb-compare-note').textContent=(f.index+1)+' / '+s.frames.length+' lépés'+(f.note?' · '+f.note:'');
 $('pb-compare-time').value=String(Math.round(1000*clamp(t/s.duration,0,1)));
 $('pb-compare-clock').textContent=clamp(t,0,s.duration).toFixed(2)+' / '+s.duration.toFixed(2)+' mp';
}
function comparisonBounds(){
 const v=$('pb-compare-video'),start=Number($('pb-compare-start').value),end=Number($('pb-compare-end').value);
 if(!Number.isFinite(v.duration)||v.duration<=0||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>v.duration+.02)throw Error('Érvényes kezdő- és végidőt adj meg a betöltött videón belül.');
 return {start,end:Math.min(end,v.duration)};
}
function compareSeek(p){
 if(!comparison)return;stopComparison();try{const {start,end}=comparisonBounds();$('pb-compare-video').currentTime=start+(end-start)*p;drawComparison(p*comparison.duration);}catch(e){compareStatus(errorMessage(e));}
}
function syncComparison(){
 if(!comparison)return;const v=$('pb-compare-video');
 try{const {start,end}=comparisonBounds(),p=clamp((v.currentTime-start)/(end-start),0,1);drawComparison(p*comparison.duration);if(!v.paused&&v.currentTime>=end){v.pause();v.currentTime=end;drawComparison(comparison.duration);}}
 catch(e){}
}
function compareTick(){comparisonRAF=0;if(!comparison)return;syncComparison();if(!$('pb-compare-video').paused)comparisonRAF=requestAnimationFrame(compareTick);}
function loadComparisonSource(src,isLocal=false){
 if(!comparison)return;stopComparison();const v=$('pb-compare-video');
 v.removeAttribute('src');v.load();if(comparisonURL)URL.revokeObjectURL(comparisonURL);comparisonURL=isLocal?src:'';
 $('pb-compare-play').disabled=true;$('pb-compare-time').disabled=true;v.src=src;v.load();compareStatus('Videó betöltése…');drawComparison(0);
}
function openComparison(){
 if(!draft||busy)return;stop();
 try{closeComparison();const s=snapshotForReview();if(s.duration<=0){message('Párhuzamos lejátszáshoz legalább két lépés szükséges.');return;}
 comparison=s;$('pb-compare-title').textContent=s.title+' · '+s.variantName;$('pb-compare-start').value='0';$('pb-compare-end').value=String(s.duration);$('pb-compare-speed').value='1';$('pb-compare-video').playbackRate=1;
 $('pb-compare-play').disabled=true;$('pb-compare-time').disabled=true;$('pb-compare-url').value=variant().video||draft.video||'';$('pb-compare-dialog').showModal();drawComparison(0);
 compareStatus('Válassz helyi videót, vagy tölts be közvetlen HTTPS-videólinket. A fájl nem kerül feltöltésre.');
 }catch(e){message('Videó és animáció: '+errorMessage(e));}
}
function openPlayerView(){
 if(!draft||busy)return;stop();try{const s=snapshotForReview();window.kezistatPlayerView.open({...s,title:s.title+' · '+s.variantName,interpolate:animatedPosition,pathPoints});}catch(e){message('3D nézet: '+errorMessage(e));}
}
$('pb-compare-open').onclick=openComparison;
$('pb-pov-open').onclick=openPlayerView;
$('pb-compare-close').onclick=closeComparison;
$('pb-compare-dialog').addEventListener('cancel',e=>{e.preventDefault();closeComparison();});
$('pb-compare-file').onchange=()=>{const f=$('pb-compare-file').files?.[0];if(f&&comparison)loadComparisonSource(URL.createObjectURL(f),true);};
$('pb-compare-load').onclick=()=>{const u=safeLink($('pb-compare-url').value.trim());if(!u){compareStatus('Közvetlen HTTPS-videólink szükséges.');return;}loadComparisonSource(u);};
const comparisonVideo=$('pb-compare-video');
comparisonVideo.addEventListener('loadedmetadata',()=>{if(!comparison)return;if(!Number.isFinite(comparisonVideo.duration)||comparisonVideo.duration<=0){compareStatus('Csak véges hosszúságú videófájl használható.');return;}
 $('pb-compare-start').value='0';$('pb-compare-end').value=String(Math.min(comparisonVideo.duration,comparison.duration));$('pb-compare-play').disabled=false;$('pb-compare-time').disabled=false;compareSeek(0);compareStatus('Állítsd be a jelenet kezdetét és végét. A videó és az animáció ezen a szakaszon együtt halad.');});
comparisonVideo.addEventListener('error',()=>{if(!comparison||!comparisonVideo.getAttribute('src'))return;stopComparison();$('pb-compare-play').disabled=true;$('pb-compare-time').disabled=true;compareStatus('A videó nem lejátszható. YouTube/Drive megosztási oldal helyett helyi fájl vagy közvetlen videólink kell.');});
for(const event of ['seeked','timeupdate','pause'])comparisonVideo.addEventListener(event,syncComparison);
comparisonVideo.addEventListener('play',()=>{if(!comparison)return;try{const {start,end}=comparisonBounds();if(comparisonVideo.currentTime<start||comparisonVideo.currentTime>=end-.03)comparisonVideo.currentTime=start;if(!comparisonRAF)comparisonRAF=requestAnimationFrame(compareTick);}catch(e){stopComparison();compareStatus(errorMessage(e));}});
$('pb-compare-play').onclick=async()=>{if(!comparison)return;try{const {start,end}=comparisonBounds();if(!comparisonVideo.paused){stopComparison();return;}if(comparisonVideo.currentTime<start||comparisonVideo.currentTime>=end-.03)comparisonVideo.currentTime=start;await comparisonVideo.play();}catch(e){compareStatus(errorMessage(e));}};
$('pb-compare-time').oninput=()=>compareSeek(Number($('pb-compare-time').value)/1000);
$('pb-compare-reset').onclick=()=>compareSeek(0);
$('pb-compare-speed').onchange=()=>{comparisonVideo.playbackRate=Number($('pb-compare-speed').value)||1;};
for(const id of ['pb-compare-start','pb-compare-end'])$(id).onchange=()=>compareSeek(0);
$('pb-compare-in').onclick=()=>{$('pb-compare-start').value=comparisonVideo.currentTime.toFixed(2);stopComparison();try{comparisonBounds();syncComparison();}catch(e){compareStatus(errorMessage(e));}};
$('pb-compare-out').onclick=()=>{$('pb-compare-end').value=String(Math.min(comparisonVideo.duration,comparisonVideo.currentTime));stopComparison();try{comparisonBounds();syncComparison();}catch(e){compareStatus(errorMessage(e));}};
window.addEventListener('pagehide',closeComparison);

let exportSnapshot=null,exportSession=null,exportURL='';
function exportStatus(s){$('pb-export-progress').textContent=s;}
function clearExportURL(){if(exportURL)URL.revokeObjectURL(exportURL);exportURL='';const v=$('pb-export-preview');v.pause();v.removeAttribute('src');v.load();v.hidden=true;const a=$('pb-export-download');a.removeAttribute('href');a.hidden=true;}
function exportLock(on){$('pb-export-start').disabled=on;$('pb-export-format').disabled=on;$('pb-export-cancel').hidden=!on;}
function cancelVideoExport(){const x=exportSession;if(!x)return;x.cancelled=true;x.clean();try{if(x.rec.state!=='inactive')x.rec.stop();}catch(e){}exportStatus('Videórögzítés megszakítva.');}
function closeVideoExport(){
 const dlg=$('pb-export-dialog');if(!dlg||!dlg.open&&!exportSnapshot)return;
 cancelVideoExport();clearExportURL();exportSnapshot=null;if(dlg.open)dlg.close();
}
function renderExport(f,title,variantName,elapsed,total,cv=$('pb-export-canvas')){
 const c=cv.getContext('2d');const W=cv.width,H=cv.height;c.textAlign='left';c.textBaseline='alphabetic';
 c.fillStyle='#101b24';c.fillRect(0,0,W,H);c.fillStyle='#5be5a8';c.font='700 28px system-ui';c.fillText('KÉZISTAT  /  PLAYBOOK',52,48);
 c.font='800 44px system-ui';c.fillStyle='#f5f7f8';c.fillText(title||'Mozgás',52,105,1430);c.font='500 24px system-ui';c.fillStyle='#a5bdbd';c.fillText(variantName||'Alapváltozat',52,142,1430);
 c.save();const scale=Math.min((W-170)/600,(H-245)/360);c.translate((W-600*scale)/2,166);c.scale(scale,scale);
 const line=(pts,color,width=2,dash=[])=>{if(pts.length<2)return;c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))c.lineTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.lineJoin='round';c.lineCap='round';c.stroke();c.setLineDash([]);};
 const circle=(x,y,r,fill,stroke='#fff',w=1.6)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
 const text=(v,x,y,size,color='#fff')=>{c.font='700 '+size+'px system-ui';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(v,x,y);};
 c.fillStyle='#bd9869';c.fillRect(0,0,600,360);c.fillStyle='#b99467';c.fillRect(10,12,580,337);c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(10,12,580,337);
 const six=new Path2D('M82.5 12 A174 174 0 0 0 256.5 186 H343.5 A174 174 0 0 0 517.5 12');c.fillStyle='#527e87';c.fill(six);c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke(six);
 const nine=new Path2D('M10 97.8 A261 261 0 0 0 256.5 273 H343.5 A261 261 0 0 0 590 97.8');c.setLineDash([9,7]);c.stroke(nine);c.setLineDash([]);
 line([{x:256.5,y:12},{x:256.5,y:3},{x:343.5,y:3},{x:343.5,y:12}],'#fff',5);line([{x:256.5,y:3},{x:343.5,y:3}],'#b84242',4,[11,11]);line([{x:285,y:215},{x:315,y:215}],'#fff',2.5);line([{x:290,y:128},{x:310,y:128}],'#fff',2.5);
 for(const a of f.arrows||[]){const pts=pathPoints(a),color=a.kind==='shot'?'#f45151':isPass(a)?'#f7d15e':'#f5f8fb';line(pts,color,a.kind==='shot'?5:3,isPass(a)?[8,6]:[]);const last=pts.at(-1),prev=pts.at(-2),ang=Math.atan2(last.y-prev.y,last.x-prev.x),l=10;c.beginPath();c.moveTo(last.x,last.y);c.lineTo(last.x-l*Math.cos(ang-.5),last.y-l*Math.sin(ang-.5));c.lineTo(last.x-l*Math.cos(ang+.5),last.y-l*Math.sin(ang+.5));c.closePath();c.fillStyle=color;c.fill();}
 for(const p of [...f.players].sort((a,b)=>Number(a.side==='b')-Number(b.side==='b'))){const col={a:'#176cb5',d:'#c64445',g:'#27a16d',b:'#f9ba3a'}[p.side]||'#fff';circle(p.x,p.y,p.side==='b'?7:17,col);if(p.label)text(p.label,p.x,p.y,11);
  const direction=feintDirection(f,p.id);if(direction){const k=direction==='left'?-1:1;line([{x:p.x+k*19,y:p.y+11},{x:p.x+k*26,y:p.y+3},{x:p.x+k*21,y:p.y-3},{x:p.x+k*36,y:p.y-13}],'#ffd15c',3);}
  const m=(f.screens||[]).find(m=>m.playerId===p.id);if(m){c.save();c.translate(p.x,p.y);c.rotate(m.angle*Math.PI/180);line([{x:0,y:-18},{x:0,y:-33}],'#7ef2cf',3.5);line([{x:-13,y:-33},{x:13,y:-33}],'#7ef2cf',3.5);c.restore();}
 }
 for(const m of f.coachingMarks||[]){const g=markGeometry(f,m);if(!g)continue;if(g.points)line(g.points,g.color,m.kind==='gap'?9:3,m.kind==='switch'?[7,5]:[]);if(m.kind==='facing'){line([g.p,{x:g.x,y:g.y}],g.color,3);continue;}if(m.kind==='dribble')circle(g.x,g.y,4+3*Math.abs(Math.sin(g.phase*6*Math.PI)),g.color,null);c.fillStyle='#15232c';c.fillRect(g.x-23,g.y-9,46,18);text(g.label,g.x,g.y,9,g.color);}
 c.restore();c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle='#a5bdbd';c.font='500 24px system-ui';c.fillText(elapsed.toFixed(1)+' / '+total.toFixed(1)+' mp',52,H-32);c.fillStyle='#32454d';c.fillRect(300,H-48,W-355,12);c.fillStyle='#5be5a8';c.fillRect(300,H-48,(W-355)*clamp(elapsed/Math.max(.01,total),0,1),12);
}
function openVideoExport(){
 if(!draft||busy)return;stop();collect();if(activeFrames().length<2){message('Videóhoz legalább két lépés szükséges.');return;}
 try{ensureScope();closeVideoExport();const frames=clone(activeFrames()),duration=frames.slice(0,-1).reduce((s,f)=>s+Math.max(.5,f.duration||2),0);
 if(duration>300){message('Egy videó legfeljebb 300 másodperc. Válassz rövidebb változatot.');return;}
 exportSnapshot={frames,title:draft.name,variantName:variant().name,duration};$('pb-export-dialog').showModal();renderExport(frames[0],exportSnapshot.title,exportSnapshot.variantName,0,duration);exportStatus('Válassz formátumot, majd indítsd a rögzítést.');}catch(e){message('Export: '+errorMessage(e));}
}
function startVideoExport(){
 if(!exportSnapshot||exportSession)return;const cv=$('pb-export-canvas'),choice=$('pb-export-format').value,snap=exportSnapshot;
 if(!cv.captureStream||typeof MediaRecorder==='undefined'){exportStatus('A böngésző nem támogatja a videórögzítést. Próbáld Chrome vagy Edge alatt.');return;}
 let stream,rec;const mp4=['video/mp4;codecs=avc1.420034','video/mp4'],webm=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
 try{
  stream=cv.captureStream(30);
  for(const type of choice==='mp4'?mp4:choice==='webm'?webm:[...mp4,...webm]){if(!MediaRecorder.isTypeSupported(type))continue;try{rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6000000});break;}catch(e){}}
  if(!rec)throw Error(choice==='mp4'?'Az MP4 nem támogatott; válaszd a WebM vagy automatikus formátumot.':'Nem támogatott videóformátum.');
  clearExportURL();const chunks=[],x={rec,raf:0,timer:0,cancelled:false,clean:()=>{if(exportSession!==x)return;if(x.raf)cancelAnimationFrame(x.raf);clearTimeout(x.timer);stream.getTracks().forEach(t=>t.stop());exportSession=null;exportLock(false);}};exportSession=x;exportLock(true);
  rec.ondataavailable=e=>{if(e.data.size&&!x.cancelled)chunks.push(e.data);};
  rec.onerror=()=>{x.cancelled=true;x.clean();exportStatus('Videórögzítési hiba. Próbálj rövidebb animációt vagy más formátumot.');};
  rec.onstop=()=>{if(exportSession!==x||x.cancelled)return;const mime=(rec.mimeType||chunks[0]?.type||'').split(';')[0];x.clean();if(!chunks.length||!['video/mp4','video/webm'].includes(mime)){exportStatus('Nem keletkezett videó.');return;}
   const blob=new Blob(chunks,{type:mime}),ext=mime==='video/mp4'?'mp4':'webm';if(!blob.size){exportStatus('Üres fájl.');return;}exportURL=URL.createObjectURL(blob);const a=$('pb-export-download'),v=$('pb-export-preview');a.href=exportURL;a.download=('playbook-'+(snap.title||'mozgas')+'-'+(snap.variantName||'alap')).replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,100)+'.'+ext;a.hidden=false;v.src=exportURL;v.hidden=false;exportStatus('Elkészült: '+ext.toUpperCase()+' · '+(blob.size/1048576).toFixed(1)+' MB.');};
  const frames=snap.frames;let start=null;
  function tick(now){if(exportSession!==x)return;try{if(start===null)start=now;let time=Math.min(snap.duration,(now-start)/1000),remain=time,i=0;
   while(i<frames.length-1&&remain>=Math.max(.5,frames[i].duration||2)){remain-=Math.max(.5,frames[i].duration||2);i++;}
   const f=i>=frames.length-1?frames.at(-1):animationFrame(frames[i],frames[i+1],clamp(remain/Math.max(.5,frames[i].duration||2),0,1));
   renderExport(f,snap.title,snap.variantName,time,snap.duration);exportStatus('Rögzítés: '+Math.round(100*time/snap.duration)+'% · maradj ezen a lapon.');
   if(time>=snap.duration){x.timer=setTimeout(()=>{if(exportSession===x&&rec.state==='recording')rec.stop();},450);return;}x.raf=requestAnimationFrame(tick);
  }catch(e){cancelVideoExport();exportStatus('Exportálási hiba: '+errorMessage(e));}}
  renderExport(frames[0],snap.title,snap.variantName,0,snap.duration);rec.start(250);x.raf=requestAnimationFrame(tick);
 }catch(e){if(exportSession)cancelVideoExport();else if(stream)stream.getTracks().forEach(t=>t.stop());exportLock(false);exportStatus(errorMessage(e));}
}
$('pb-video-export').onclick=openVideoExport;$('pb-export-start').onclick=startVideoExport;$('pb-export-cancel').onclick=cancelVideoExport;$('pb-export-close').onclick=closeVideoExport;$('pb-export-dialog').addEventListener('cancel',e=>{e.preventDefault();closeVideoExport();});
window.addEventListener('pagehide',closeVideoExport);
function validFrame(f){return !!f&&validCoaching(f)&&Array.isArray(f.players)&&Array.isArray(f.arrows)&&f.players.every(p=>p&&typeof p.id==='string'&&Number.isFinite(p.x)&&Number.isFinite(p.y))&&(!f.feints||Array.isArray(f.feints)&&f.feints.every(m=>m&&typeof m.playerId==='string'&&['left','right'].includes(m.direction)))&&(!f.screens||Array.isArray(f.screens)&&f.screens.every(m=>m&&typeof m.playerId==='string'&&Number.isFinite(m.angle)))&&f.arrows.every(a=>a&&['run','pass','curve-run','curve-pass','shot'].includes(a.kind)&&pointsOf(a).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));}
function validPlay(p){
 if(!p||typeof p.id!=='string'||!p.id.length||p.id.length>200||typeof p.name!=='string'||(p.frames!==undefined&&(!Array.isArray(p.frames)||!p.frames.every(validFrame))))return false;
 if(p.variants===undefined)return true;
 if(!Array.isArray(p.variants)||!p.frames?.length)return false;
 const ids=new Set(['base']),steps=new Set();
 for(const f of p.frames){if(typeof f.stepId!=='string'||steps.has(f.stepId))return false;steps.add(f.stepId);}
 for(const v of p.variants){if(!v||typeof v.id!=='string'||ids.has(v.id)||!Number.isInteger(v.number)||v.number<2||!Array.isArray(v.frames)||!v.frames.length||!v.frames.every(validFrame))return false;ids.add(v.id);for(const f of v.frames){if(typeof f.stepId!=='string'||steps.has(f.stepId))return false;steps.add(f.stepId);}}
 function path(id,seen=new Set()){if(id==='base')return p.frames;if(seen.has(id))throw Error('cycle');seen.add(id);const v=p.variants.find(x=>x.id===id);if(!v)throw Error('parent');const a=path(v.parentId,seen),i=a.findIndex(f=>f.stepId===v.forkId);if(i<0)throw Error('fork');return [...a.slice(0,i),...v.frames];}
 try{for(const v of p.variants)path(v.id);}catch(e){return false;}return true;
}
async function importAll(e){const f=e.target.files?.[0];e.target.value='';if(!f||busy)return;lock(true);try{const raw=JSON.parse(await f.text()),a=Array.isArray(raw)?raw:raw.plays;if(!Array.isArray(a)||!a.every(validPlay))throw Error('Nem érvényes Playbook fájl.');const count=await addToLibrary(a);renderList();alert(count+' új mozgás importálva. Az azonos azonosítójú mozgásokat nem írtuk felül.');}catch(e){alert('Importálási hiba: '+errorMessage(e)+' · Az esetleg már mentett mozgások megmaradtak.');}finally{lock(false);}}
fillSelect('pb-category',categories);fillSelect('pb-defense',defenses);fillSelect('pb-filter',defenses);
$('pb-new').onclick=()=>open();$('pb-existing').onclick=list;$('pb-back-list').onclick=()=>navigate('view-playbook');$('pb-back-edit').onclick=leave;$('pb-save').onclick=save;$('pb-search').oninput=renderList;$('pb-filter').onchange=renderList;$('pb-add-frame').onclick=addFrame;$('pb-remove-frame').onclick=removeFrame;$('pb-play').onclick=play;$('pb-export').onclick=exportAll;$('pb-import').onchange=importAll;
$('pb-add-variant').onclick=()=>{addVariant();$('pb-v-name').focus();$('pb-v-name').select();};$('pb-delete-variant').onclick=removeVariant;
for(const k of variantFields)$('pb-v-'+k).addEventListener('input',()=>{dirty=true;});
$('pb-v-name').addEventListener('input',()=>{if(!draft||busy)return;variant().name=$('pb-v-name').value.trim();renderVariantList();});
for(const m of modes)$('pb-mode-'+m).onclick=()=>setMode(m);
for(const k of ['name','category','defense','folder','description','video','tacticalVideo','step-note','duration'])$('pb-'+k).addEventListener('input',()=>{dirty=true;});
$('pb-board').addEventListener('pointerdown',down);$('pb-board').addEventListener('pointermove',move);$('pb-board').addEventListener('pointerup',up);$('pb-board').addEventListener('pointercancel',up);
$('pb-clear-arrows').onclick=()=>{stop();collect();frame().arrows=[];arrowStart=null;selectedArrow=-1;dirty=true;render();};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
$('pb-export-draft').onclick=exportDraft;
$('pb-mirror').onclick=mirrorDraft;
$('pb-defense-apply').onclick=applyDefense;$('pb-time-player').onchange=()=>renderTiming(frame());$('pb-time-apply').onclick=()=>setTiming();$('pb-time-reset').onclick=()=>setTiming(true);$('pb-mark-apply').onclick=()=>markAction();$('pb-mark-delete').onclick=()=>markAction(true);$('pb-template-save').onclick=saveTemplateName;$('pb-combo-apply').onclick=applyCombo;$('pb-combo').onchange=setComboDefaults;$('pb-duration').addEventListener('change',()=>{if(draft)renderTiming(frame());});
$('pb-import-seed').onclick=async()=>{if(busy)return;try{lock(true);const count=await addToLibrary(seed);renderList();alert(count?'Csurgó bal importálva.':'A Csurgó bal már megtalálható.');}catch(e){alert(errorMessage(e));}finally{lock(false);}};
$('pb-refresh-cloud').onclick=list;
window.kezistatOpenPlaybook=async()=>{if(busy)return;try{lock(true);if(typeof initCloud==='function')await initCloud();scope=context();cloudRows=[];cloudLoaded=false;dirty=false;draft=null;storageError=false;navigate('view-playbook');cloudStatus(scope?'Felhő betöltése…':'Helyi mód · felhőmentéshez jelentkezz be a KéziStatba.');if(scope){await loadCloud();cloudStatus('Felhő · szinkronizálva');}}catch(e){cloudStatus('Felhőbetöltési hiba: '+errorMessage(e)+' · Nyisd meg újra a Playbookot.');}finally{lock(false);}};
window.kezistatPlaybookAuthChanged=()=>{if(sameScope())return;closeComparison();window.kezistatPlayerView?.close();closeVideoExport();templateEntries=[];const open=['view-playbook','view-playbook-list','view-playbook-edit'].some(id=>$(id)?.classList.contains('active'));stop();cloudRows=[];cloudLoaded=false;draft=null;dirty=false;for(const k of ['name','category','defense','folder','description','video','tacticalVideo','step-note','duration',...variantFields.map(k=>'v-'+k)])$('pb-'+k).value='';$('pb-list').replaceChildren();$('pb-drawing').replaceChildren();$('pb-variant-list').replaceChildren();$('pb-variant-count').textContent='';$('pb-frames').replaceChildren();if(open)showScreen('view-home');};
})();