/* Compact archive list. Read-only Drive status from the account-owned link table. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const str=x=>String(x??'');
const normalize=x=>str(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('hu');
const isOwnTeam=name=>/\bbudai\s+farkasok\b/.test(normalize(name));
function matchOutcome(m){
 const home=isOwnTeam(m.homeName),away=isOwnTeam(m.awayName);
 if(home===away||m.homeScore==null||m.awayScore==null||str(m.homeScore).trim()===''||str(m.awayScore).trim()==='')return '';
 const h=Number(m.homeScore),a=Number(m.awayScore);
 if(!Number.isFinite(h)||!Number.isFinite(a)||h<0||a<0||h===a)return '';
 return (home?h>a:a>h)?'win':'loss';
}
const owner=()=>cloudUser?.id||'local';
let generation=0,query='',lastOwner='',menu=null,trigger=null;
function closeMenu(focus=false){if(menu)menu.remove();if(trigger){trigger.setAttribute('aria-expanded','false');if(focus&&trigger.isConnected)trigger.focus();}menu=null;trigger=null;}
function actionMenu(m,b){
 if(trigger===b){closeMenu(true);return;}closeMenu();trigger=b;b.setAttribute('aria-expanded','true');
 const p=el('div','ks-archive-menu');p.setAttribute('role','group');p.setAttribute('aria-label','Mérkőzés műveletei');
 const actions=[
 ['fas fa-th-large','Mérkőzésközpont',()=>kezistatOpenMatchCenter(m.id)],
 ['fas fa-chart-line','STAT',()=>openArchivedStats(m.id)],
 ['fas fa-video','Videószoba',()=>openVideoRoom(m.id)],
 ['fas fa-edit','Utólagos szerkesztés',()=>openArchiveEventEditor(m.id)],
 [m.locked?'fas fa-unlock':'fas fa-lock',m.locked?'Feloldás':'Lezárás',()=>toggleArchiveLock(m.id)],
 ['fas fa-calendar-alt','Dátum módosítása',()=>editArchiveDate(m.id)],
 ['fas fa-trophy','Bajnokság módosítása',()=>editArchiveLeague(m.id)],
 ['fas fa-map-marker-alt','Helyszín módosítása',()=>editArchiveLocation(m.id)],
 ['fas fa-users','Csapatnevek módosítása',()=>editArchiveTeams(m.id)],
 ['fas fa-download','CSV export',()=>exportArchiveCSV(m.id)],
 ['fas fa-stopwatch','Játékidő CSV import',()=>importPlayTimeCSV(m.id)],
 ['fas fa-trash','Törlés',()=>deleteMatch(m.id)]
 ];
 for(const [icon,label,fn] of actions){const n=el('button',label==='Törlés'?'ks-archive-danger':'');n.type='button';n.append(el('i',icon),el('span','',label));n.onclick=e=>{e.stopPropagation();closeMenu();fn();};p.append(n);}
 menu=p;document.body.append(p);const r=b.getBoundingClientRect();const w=p.offsetWidth,h=p.offsetHeight;
 p.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';p.style.top=Math.max(8,Math.min(innerHeight-h-8,r.bottom+5))+'px';
 p.querySelector('button')?.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target)&&!trigger?.contains(e.target))closeMenu();});
document.addEventListener('keydown',e=>{if(menu&&e.key==='Escape'){e.preventDefault();closeMenu(true);}});
window.addEventListener('resize',()=>closeMenu());document.addEventListener('scroll',e=>{if(menu&&!menu.contains(e.target))closeMenu();},true);
function status(node,state,name){
 node.className='ks-archive-video ks-archive-video-'+state;
 node.replaceChildren(el('i',state==='yes'?'fas fa-video':state==='no'?'fas fa-video-slash':state==='loading'?'fas fa-circle-notch fa-spin':'fas fa-question-circle'),el('span','',state==='yes'?'Van videó':state==='no'?'Nincs videó':state==='loading'?'Ellenőrzés…':'Nem ellenőrizhető'));
 node.title=state==='yes'?'Hozzárendelt Drive-videó'+(name?': '+name:''):state==='no'?'Nincs mentett Drive-hivatkozás.':'A Drive-hivatkozás állapota '+(state==='loading'?'betöltés alatt.':'nem ellenőrizhető.');
}
async function resolveLinks(matches,nodes,token,uid){
 if(!cloudClient||!cloudUser){for(const m of matches)status(nodes.get(str(m.id)),m.analysisDriveVideo?.id?'yes':'unknown',m.analysisDriveVideo?.name);return;}
 const client=cloudClient;
 // Batch exact account-owned match keys, avoiding the default row limit.
 for(let start=0;start<matches.length;start+=60){
  const batch=matches.slice(start,start+60),keys=batch.map(m=>'match:'+str(m.id));
  try{
   const {data,error}=await client.from('handball_analysis_video_links').select('match_key,drive_id,file_name').eq('user_id',uid).in('match_key',keys);
   if(token!==generation||uid!==owner())return;if(error)throw error;
   const byKey=new Map((data||[]).map(r=>[r.match_key,r]));
   for(const m of batch){const ref=byKey.get('match:'+str(m.id))||m.analysisDriveVideo;status(nodes.get(str(m.id)),ref?.drive_id||ref?.id?'yes':'no',ref?.file_name||ref?.name);}
  }catch(e){if(token!==generation||uid!==owner())return;for(const m of batch)status(nodes.get(str(m.id)),m.analysisDriveVideo?.id?'yes':'unknown',m.analysisDriveVideo?.name);}
 }
}
function render(matches){
 closeMenu();const token=++generation,uid=owner();if(lastOwner!==uid){lastOwner=uid;query='';}
 const root=$('archive-grid-container');root.replaceChildren();root.classList.add('ks-archive-list');
 const sorted=matches.filter(m=>m&&m.id!=null).slice().reverse().sort((a,b)=>str(b.date).localeCompare(str(a.date)));
 const bar=el('div','ks-archive-toolbar'),input=el('input','ks-archive-search');input.type='search';input.placeholder='Keresés csapatra, dátumra, bajnokságra…';input.value=query;input.setAttribute('aria-label','Mérkőzések keresése');
 const counter=el('span','ks-archive-count');bar.append(input,counter);root.append(bar);
 const wrap=el('div','ks-archive-scroll'),table=el('table','ks-archive-table'),thead=el('thead'),head=el('tr');
 for(const name of ['Dátum','Hazai','Vendég','Eredmény','Videó','Állapot','']){const th=el('th','',name);th.scope='col';if(!name)th.setAttribute('aria-label','Műveletek');head.append(th);}
 thead.append(head);table.append(thead);const body=el('tbody');table.append(body);wrap.append(table);root.append(wrap);
 const nodes=new Map(),rows=[];
 for(const m of sorted){
  const outcome=matchOutcome(m);const tr=el('tr','ks-archive-row'+(outcome?' ks-archive-'+outcome:''));tr.onclick=()=>kezistatOpenMatchCenter(m.id);
  const day=el('td','ks-archive-date',m.date||'—');if(m.league)day.append(el('small','',m.league));if(m.location)day.title=m.location;
  const home=el('td','ks-archive-team'+(isOwnTeam(m.homeName)?' ks-archive-own':'')),open=el('button','ks-archive-open',m.homeName||'—');open.type='button';open.title='Mérkőzésközpont megnyitása';open.onclick=e=>{e.stopPropagation();kezistatOpenMatchCenter(m.id);};home.append(open);
  const away=el('td','ks-archive-team'+(isOwnTeam(m.awayName)?' ks-archive-own':''),m.awayName||'—');
  const score=el('td','ks-archive-score',str(m.homeScore??'—')+' : '+str(m.awayScore??'—'));
  const vc=el('td'),v=el('span');status(v,'loading');vc.append(v);nodes.set(str(m.id),v);
  const lock=el('td','ks-archive-lock');lock.append(el('i',m.locked?'fas fa-lock':'fas fa-lock-open'),el('span','',m.locked?'Lezárt':'Nyitott'));
  const ac=el('td','ks-archive-actions'),b=el('button','ks-archive-more','⋯');b.type='button';b.setAttribute('aria-label','Mérkőzés műveletei: '+m.homeName+' – '+m.awayName);b.setAttribute('aria-expanded','false');b.onclick=e=>{e.stopPropagation();actionMenu(m,b);};ac.append(b);
  tr.append(day,home,away,score,vc,lock,ac);body.append(tr);rows.push({tr,text:normalize([m.date,m.homeName,m.awayName,m.matchName,m.league,m.location].join(' '))});
 }
 const empty=el('p','ks-archive-empty','Nincs a keresésnek megfelelő mérkőzés.');root.append(empty);
 function filter(){closeMenu();let n=0;for(const r of rows){r.tr.hidden=!r.text.includes(normalize(query).trim());if(!r.tr.hidden)n++;}counter.textContent=n+' / '+rows.length+' mérkőzés';empty.hidden=n>0;wrap.hidden=n===0;if(!rows.length)empty.textContent='Nincs elmentett mérkőzés.';}
 input.oninput=()=>{query=input.value;filter();};filter();resolveLinks(sorted,nodes,token,uid);
}
window.KSArchiveList={render,closeMenu,refresh:()=>{if($('view-archive')?.classList.contains('active'))render(db.matches||[]);}};
})();