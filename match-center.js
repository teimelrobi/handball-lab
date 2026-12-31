/* KéziStat Match Center — read-only aggregation of existing match and clip records. */
(function(){
'use strict';
const arr=x=>Array.isArray(x)?x.filter(Boolean):[];
const str=x=>String(x??'');
const norm=x=>str(x).normalize('NFC').trim().toLocaleLowerCase('hu-HU').replace(/\s+/g,' ');
const date=x=>(str(x).match(/\b(\d{4})[-.](\d{2})[-.](\d{2})\b/)||[]).slice(1).join('-');
const official=x=>str(x).trim();
const matchKey=m=>[date(m?.date),norm(m?.homeName),norm(m?.awayName)].every(Boolean)?[date(m.date),norm(m.homeName),norm(m.awayName)].join('|'):'';
function autoMatch(project,matches){
 const p=project.match||{},id=official(p.matchId||p.mkszMatchId);
 if(id){const exact=matches.filter(m=>official(m.mkszMatchId)===id);if(exact.length===1)return exact[0];if(exact.length>1)return null;}
 const key=matchKey(p);if(!key)return null;
 const candidates=matches.filter(m=>matchKey(m)===key&&!(id&&official(m.mkszMatchId)&&id!==official(m.mkszMatchId)));
 return candidates.length===1?candidates[0]:null;
}
function buildRows(matches,projects,links){
 const rows=matches.map(m=>({key:'match:'+str(m.id),match:m,projects:[]}));
 for(const p of projects){
  const pid=str(p.id), forced=links[pid];
  const target=forced===null?null:forced!==undefined?matches.find(m=>str(m.id)===forced):autoMatch(p,matches);
  const row=target&&rows.find(r=>r.match===target);
  if(row)row.projects.push(p);else rows.push({key:'project:'+pid,match:null,projects:[p]});
 }
 return rows.sort((a,b)=>rowDate(b).localeCompare(rowDate(a))||rowName(a).localeCompare(rowName(b),'hu'));
}
const rowMeta=r=>r.match||r.projects[0]?.match||{};
const rowDate=r=>date(rowMeta(r).date);
const rowName=r=>{const m=rowMeta(r);return m.homeName&&m.awayName?m.homeName+' – '+m.awayName:str(r.match?.matchName||r.projects[0]?.title||'Névtelen mérkőzés');};
const kpis=(m,side)=>{const e=arr(m?.events).filter(x=>x.team===side),s=e.filter(x=>x.group==='shot'),g=s.filter(x=>x.result==='Gól');return {shots:s.length,goals:g.length,percentage:s.length?Math.round(g.length/s.length*100)+'%':'—',scorers:[...g.reduce((map,x)=>{const k=str(x.playerNum||'')+'|'+str(x.playerName||'');const row=map.get(k)||{name:x.playerName||('Mezszám: '+(x.playerNum||'—')),count:0};row.count++;map.set(k,row);return map;},new Map()).values()].sort((a,b)=>b.count-a.count)};};
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
const button=(txt,fn,primary=false)=>{const b=el('button','mc-btn'+(primary?' mc-primary':''),txt);b.type='button';b.onclick=fn;return b;};
const $=id=>document.getElementById(id);
let rows=[],projects=[],selected='',query='',filter='all',generation=0,owner='',loading=false,warning='',drafts=new Map();
const user=()=>str(cloudUser?.id||'local');
const storageKey=()=> 'kezistat_match_center_v1:'+user();
function readLocal(){try{const v=JSON.parse(localStorage.getItem(storageKey())||'{}');return {links:Object.assign(Object.create(null),v.links||{}),notes:Object.assign(Object.create(null),v.notes||{})};}catch(_){return {links:Object.create(null),notes:Object.create(null)};}}
function writeLocal(v){try{localStorage.setItem(storageKey(),JSON.stringify(v));return true;}catch(_){alert('A helyi mentés nem sikerült.');return false;}}
function matches(){return arr(db?.matches).filter(m=>m.id!=null);}
function active(){return $('view-match-center')?.classList.contains('active')&&owner===user();}
function info(p){return [p.title||'Videóprojekt',date(p.match?.date),p.match?.homeName&&p.match?.awayName?p.match.homeName+' – '+p.match.awayName:'',arr(p.clips).length+' jelenet'].filter(Boolean).join(' · ');}
function rebuild(){rows=buildRows(matches(),projects,readLocal().links);}
function renderList(){
 const host=$('mc-list');host.replaceChildren();
 const shown=rows.filter(r=>{const match=!!r.match,video=r.projects.length>0;return (filter==='all'||filter==='both'&&match&&video||filter==='stats'&&match||filter==='video'&&video)&&norm([rowName(r),rowDate(r),rowMeta(r).league,r.match?.matchName,...r.projects.map(p=>p.title)].join(' ')).includes(norm(query));});
 $('mc-count').textContent=shown.length+' mérkőzés / projekt';
 $('mc-status').textContent=loading?'Videóprojektek betöltése…':warning;
 if(!shown.length)host.append(el('div','mc-empty',loading?'Betöltés…':'Nincs a szűrésnek megfelelő mérkőzés.'));
 for(const r of shown){
  const b=button('',()=>{selected=r.key;renderList();renderDetail();});
  b.className='mc-match'+(selected===r.key?' mc-selected':'');b.setAttribute('aria-pressed',String(selected===r.key));
  b.append(el('span','mc-muted',rowDate(r)||'Dátum nélkül'),el('strong','',rowName(r)));
  const meta=el('span','mc-match-meta');
  if(r.match)meta.append(el('span','mc-tag', 'STAT'),el('span','mc-score-small',str(r.match.homeScore??'—')+' : '+str(r.match.awayScore??'—')));
  if(r.projects.length)meta.append(el('span','mc-tag mc-video',r.projects.reduce((a,p)=>a+arr(p.clips).length,0)+' jelenet'));
  b.append(meta);host.append(b);
 }
}
function section(host,title){const card=el('section','mc-card');card.append(el('h3','',title));host.append(card);return card;}
function renderDetail(){
 const root=$('mc-detail');root.replaceChildren();const r=rows.find(x=>x.key===selected);
 if(!r){root.append(el('div','mc-empty','Válassz ki egy mérkőzést a listából.'));return;}
 const m=r.match,meta=rowMeta(r),header=el('section','mc-match-header');
 header.append(el('div','mc-header-meta',[rowDate(r),meta.league||meta.title,meta.location].filter(Boolean).join(' · ')||'Mérkőzésadatok'));
 const score=el('div','mc-scoreboard');
 score.append(el('strong','',meta.homeName||rowName(r)),el('b','mc-score',m?str(m.homeScore??'—')+' : '+str(m.awayScore??'—'):'—'),el('strong','',meta.awayName||''));
 header.append(score,el('div','mc-header-meta',m?(m.locked?'Lezárt mérkőzés':'Archivált mérkőzés'):'Videóprojekt · statisztika nincs hozzárendelve'));root.append(header);
 const shortcuts=section(root,'Mérkőzés eszközei'),actions=el('div','mc-actions');
 if(m){actions.append(button('Részletes STAT',()=>openArchivedStats(m.id),true),button('Videószoba / események',()=>openVideoRoom(m.id)),button('Statisztika PDF',()=>{openArchivedStats(m.id);printStatDashboard();}),button('Lövéstérképek / hazai STAT',()=>{openArchivedStats(m.id);switchStatTab('home');}));}
 if(r.projects.length){actions.append(button('Videóvágó',()=>clipOpenProject(r.projects[0]),!m));}
 actions.append(button('Playbook',()=>kezistatOpenPlaybook()));shortcuts.append(actions);
 if(m){
  const stat=section(root,'Mérkőzésmutatók · rögzített események'),h=kpis(m,'home'),a=kpis(m,'away');
  const grid=el('div','mc-stat-grid');for(const [title,key] of [['Gól','goals'],['Lövés','shots'],['Lövéshatékonyság','percentage']]){const k=el('div','mc-stat');k.append(el('span','mc-muted',title),el('strong','',h[key]+' – '+a[key]));grid.append(k);}stat.append(grid,el('p','mc-muted',arr(m.events).length+' rögzített esemény · hazai / vendég sorrend'));
  const scorers=section(root,'Gólszerzők'),cols=el('div','mc-scorers');for(const [side,k] of [[m.homeName,h],[m.awayName,a]]){const col=el('div','');col.append(el('h4','',side||'Csapat'));if(!k.scorers.length)col.append(el('p','mc-muted','Nincs rögzített gól.'));for(const s of k.scorers){const line=el('div','mc-scorer');line.append(el('span','',s.name),el('strong','',s.count));col.append(line);}cols.append(col);}scorers.append(cols);
 }
 const clips=section(root,'Kapcsolódó videóprojektek');
 if(!r.projects.length)clips.append(el('p','mc-muted','Nincs összekapcsolt videóprojekt.'));
 for(const p of r.projects){
  const item=el('div','mc-project');const top=el('div','mc-project-head');top.append(el('strong','',p.title||'Videóprojekt'),button('Megnyitás',()=>clipOpenProject(p)));
  if(m)top.append(button('Leválasztás',()=>{if(!confirm('Leválasztod a videóprojektet erről a mérkőzésről? A projekt és a jelenetek megmaradnak.'))return;const v=readLocal();v.links[str(p.id)]=null;if(writeLocal(v)){rebuild();renderList();renderDetail();}}));
  item.append(top,el('p','mc-muted',info(p)));
  const details=el('details','mc-scenes');details.append(el('summary','',arr(p.clips).length+' jelenet'));
  for(const c of arr(p.clips)){const line=el('div','mc-scene');const desc=el('div','');desc.append(el('strong','',[formatTime(c.start)+'–'+formatTime(c.end),c.category,c.movementName].filter(Boolean).join(' · ')));if(c.note)desc.append(el('p','mc-muted',c.note));line.append(desc,button('Lejátszás',()=>clipTeamPlayScene(p,c)));details.append(line);}item.append(details);clips.append(item);
 }
 if(m){
  const used=new Set(rows.filter(x=>x.match).flatMap(x=>x.projects.map(p=>str(p.id))));
  const available=projects.filter(p=>!used.has(str(p.id)));
  if(available.length&&!loading){const line=el('div','mc-link');const sel=el('select','');const first=el('option','','Válassz videóprojektet…');first.value='';sel.append(first);for(const p of available){const o=el('option','',info(p));o.value=str(p.id);sel.append(o);}const link=button('Összekapcsolás',()=>{if(!sel.value)return;if(!confirm('Biztosan ehhez a mérkőzéshez tartozik a kiválasztott videóprojekt?'))return;const v=readLocal();v.links[sel.value]=str(m.id);if(writeLocal(v)){rebuild();renderList();renderDetail();}});line.append(sel,link);clips.append(el('p','mc-muted','Kézi összekapcsolás (ezen az eszközön mentve):'),line);}
 }
 const notes=section(root,'Edzői jegyzetek');const t=el('textarea','');t.rows=5;t.placeholder='Megfigyelések, fejlesztési pontok, taktikai teendők…';t.value=drafts.has(r.key)?drafts.get(r.key):(readLocal().notes[r.key]||'');t.oninput=()=>drafts.set(r.key,t.value);const saved=el('span','mc-muted','A jegyzet ezen az eszközön, a jelenlegi fiókhoz mentődik.');notes.append(t,button('Jegyzet mentése',()=>{if(!active())return;const v=readLocal();v.notes[r.key]=t.value;if(writeLocal(v)){drafts.delete(r.key);saved.textContent='Jegyzet elmentve ezen az eszközön.';}},true),saved);
}
async function open(id){
 if(owner!==user())drafts.clear();owner=user();const token=++generation;selected=id!=null?'match:'+str(id):'';query='';filter='all';warning='';loading=true;
 $('mc-search').value='';$('mc-filter').value='all';showScreen('view-match-center');
 projects=arr(clipLocalProjects()).filter(p=>p.id!=null);rebuild();if(!selected)selected=rows[0]?.key||'';renderList();renderDetail();
 const client=cloudClient,uid=cloudUser?.id;
 if(client&&uid){try{
  const {data,error}=await client.from('video_clip_projects').select('id,title,match_data,clips,video_name,updated_at').eq('user_id',uid).order('updated_at',{ascending:false});
  if(!active()||token!==generation)return;if(error)throw error;
  const merged=new Map(projects.map(p=>[str(p.id),p]));for(const p of arr(data)){const c={id:p.id,title:p.title,match:p.match_data,clips:p.clips,videoName:p.video_name,selectedSides:p.match_data?._clipSelectedSides,updatedAt:p.updated_at};const old=merged.get(str(p.id));if(!old||new Date(c.updatedAt)>new Date(old.updatedAt))merged.set(str(p.id),c);}projects=[...merged.values()];
 }catch(e){if(!active()||token!==generation)return;warning='A felhőből nem sikerült betölteni a videóprojekteket. A helyi projektek láthatók.';}}
 if(!active()||token!==generation)return;loading=false;rebuild();if(!rows.some(r=>r.key===selected))selected=rows[0]?.key||'';renderList();renderDetail();
}
window.kezistatOpenMatchCenter=open;
window.kezistatLinkedMatches=projects=>{
 const links=new Map();
 for(const row of buildRows(matches(),projects,readLocal().links)){
  if(row.match)for(const project of row.projects)links.set(project.id,row.match);
 }
 return links;
};
window.kezistatMatchCenterAuthChanged=()=>{if(owner&&owner!==user()){generation++;rows=[];projects=[];drafts.clear();selected='';owner='';$('mc-list')?.replaceChildren();$('mc-detail')?.replaceChildren();if($('view-match-center')?.classList.contains('active'))showScreen('view-home');}};
window.kezistatRefreshMatchCenter=()=>{if(active()&&!loading){rebuild();renderList();renderDetail();}};
$('mc-search').oninput=e=>{query=e.target.value;renderList();};
$('mc-filter').onchange=e=>{filter=e.target.value;renderList();};
})();
