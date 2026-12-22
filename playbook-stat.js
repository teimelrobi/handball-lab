/* Playbook STAT: one explicitly tagged figure per completed possession. */
(function(){
'use strict';
const $=id=>document.getElementById(id), arr=v=>Array.isArray(v)?v:[], str=v=>String(v??'');
let catalog=[], owner='', request=0;
const identity=()=>cloudUser?.id||'local';
const elem=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
function opt(select,value,label){const o=elem('option',label);o.value=value;select.append(o);}
function variants(p){return [{id:'base',name:p.baseVariant?.name||'Alapváltozat'},...arr(p.variants).filter(v=>v?.id).map(v=>({id:str(v.id),name:v.name||'Változat'}))];}
function fill(saved){
 const s=$('ks-figure'),v=$('ks-variant');s.replaceChildren();opt(s,'','Nincs jelölve');
 for(const p of catalog)opt(s,str(p.id),p.name||'Névtelen figura');
 if(saved?.id&&!catalog.some(p=>str(p.id)===saved.id))opt(s,saved.id,saved.name+' (korábbi figura)');
 s.value=saved?.id||'';v.replaceChildren();const p=catalog.find(p=>str(p.id)===s.value);
 if(p)for(const x of variants(p))opt(v,x.id,x.name);
 else opt(v,saved?.variantId||'base',saved?.variantName||'Alapváltozat');
 if(saved?.variantId&&!Array.from(v.options).some(o=>o.value===saved.variantId))opt(v,saved.variantId,saved.variantName||'Korábbi változat');
 v.value=saved?.variantId||'base';v.disabled=!s.value;
}
async function attackPlays(uid=identity()){
 let list=[];
 if(cloudUser?.id&&cloudClient){for(let i=0;;i+=100){const {data,error}=await cloudClient.from('handball_playbook').select('play_id,data').eq('user_id',uid).order('play_id').range(i,i+99);if(error)throw error;if(uid!==identity())return [];list.push(...arr(data).map(r=>r.data));if(arr(data).length<100)break;}}
 else {const raw=localStorage.getItem('kezistat_playbook_v1');list=raw===null?[{id:'csurgo-bal',name:'Csurgó bal'}]:JSON.parse(raw);}
 return arr(list).filter(p=>p?.id&&p.name&&!['Védekezés','Visszarendeződés'].includes(p.category));
}
async function load(saved){
 const token=++request,uid=identity();owner=uid;catalog=[];fill(saved);$('ks-figure-status').textContent='Playbook betöltése…';
 try{
 const list=await attackPlays(uid);
 if(token!==request||uid!==identity())return;
 const chosen=$('ks-figure').value?{id:$('ks-figure').value,name:$('ks-figure').selectedOptions[0].textContent.replace(/ \(korábbi figura\)$/,''),variantId:$('ks-variant').value,variantName:$('ks-variant').selectedOptions[0]?.textContent}:null;catalog=list;fill(chosen);$('ks-figure-status').textContent=catalog.length+' támadó figura';
 }catch(e){if(token===request&&uid===identity())$('ks-figure-status').textContent='A Playbook nem tölthető be. A korábbi jelölés megmarad.';}
}
function open(){const ev=editingEventId?globalEvents.find(e=>e.id===editingEventId):null;load(ev?.playbookFigure||null);visibility();}
function visibility(){$('ks-figure-panel').hidden=!['shot','attack','error'].includes(activeActionGroup);}
function selected(){const s=$('ks-figure'),v=$('ks-variant');if(owner!==identity()||!['shot','attack','error'].includes(activeActionGroup)||!s.value)return null;return {id:s.value,name:s.selectedOptions[0].textContent.replace(/ \(korábbi figura\)$/,''),variantId:v.value||'base',variantName:v.selectedOptions[0]?.textContent||'Alapváltozat'};}
$('ks-figure').onchange=()=>{const p=catalog.find(p=>str(p.id)===$('ks-figure').value);const v=$('ks-variant');v.replaceChildren();for(const x of p?variants(p):[{id:'base',name:'Alapváltozat'}])opt(v,x.id,x.name);v.disabled=!$('ks-figure').value;};
function summarize(matches,filter){
 const rows=new Map();let total=0,tagged=0,conflicts=0;
 for(const m of matches){
 const events=arr(m.events).map(e=>({...e}));const possessions=recalculateDerivedEventData(events);
 const byId=new Map();for(const e of events){if(!e.possessionId)continue;if(!byId.has(e.possessionId))byId.set(e.possessionId,[]);byId.get(e.possessionId).push(e);}
 for(const p of possessions){const team=p.team==='home'?m.homeName:m.awayName;if(filter.team&&team!==filter.team||filter.defense&&p.defenseSystem!==filter.defense||filter.strength&&p.strengthCode!==filter.strength||filter.period&&str(p.endEvent.period)!==filter.period)continue;
 total++;const marks=(byId.get(p.id)||[]).filter(e=>e.team===p.team&&e.playbookFigure?.id).map(e=>e.playbookFigure);
 const unique=new Map(marks.map(f=>[JSON.stringify([f.id,f.variantId||'base']),f]));if(unique.size>1){conflicts++;continue;}if(!unique.size)continue;tagged++;
 const f=[...unique.values()][0],key=JSON.stringify([f.id,filter.variant?f.variantId||'base':'']);let row=rows.get(key);if(!row){row={name:f.name,variant:filter.variant?f.variantName:'',n:0,g:0,shots:0,errors:0,players:new Map()};rows.set(key,row);}
 row.n++;row.g+=Number(p.goal);row.shots+=Number(p.endType==='Lövés');row.errors+=Number(p.endType!=='Lövés');
 const e=p.endEvent;if(e.team===p.team&&e.playerNum){const k=str(e.playerNum)+' '+str(e.playerName);const a=row.players.get(k)||{n:0,g:0};a.n++;a.g+=Number(p.goal);row.players.set(k,a);}
 }}
 return {rows:[...rows.values()].sort((a,b)=>b.n-a.n||b.g-a.g),total,tagged,conflicts};
}
let current=false;
function render(){
 const host=$('ks-figure-results');host.replaceChildren();
 const matches=current?[{...activeMatch,events:globalEvents}]:arr(db?.matches);
 const f={team:$('ks-figure-team').value,defense:$('ks-figure-defense').value,strength:$('ks-figure-strength').value,period:$('ks-figure-period').value,variant:$('ks-figure-variants').checked};
 const data=summarize(matches,f);
 if(!current)window.KSMovement?.report(host,f);
 host.append(elem('p',data.tagged+' / '+data.total+' lezárt támadás jelölve · '+data.conflicts+' többféle jelölés miatt kihagyva.'));
 if(!data.rows.length){host.append(elem('p','Még nincs egyértelműen figurához rendelt lezárt támadás.'));return;}
 const table=elem('table');table.className='ks-figure-table';const head=elem('tr');for(const t of ['Figura','Támadás','Gól','Hatékonyság','Lövéssel zárt','Labdavesztés / hiba','Befejező játékosok'])head.append(elem('th',t));const thead=elem('thead');thead.append(head);table.append(thead);const body=elem('tbody');
 for(const r of data.rows){const tr=elem('tr');for(const t of [[r.name,r.variant].filter(Boolean).join(' · '),r.n,r.g,(100*r.g/r.n).toFixed(1)+'%',r.shots,r.errors,[...r.players.entries()].sort((a,b)=>b[1].n-a[1].n).map(([k,a])=>k+': '+a.g+'/'+a.n).join(' · ')||'—'])tr.append(elem('td',t));body.append(tr);}table.append(body);host.append(table);
}
function report(one){current=one;const s=$('ks-figure-team');s.replaceChildren();opt(s,'','Mindkét / összes csapat');const matches=one?[activeMatch]:arr(db?.matches);for(const n of [...new Set(matches.flatMap(m=>[m.homeName,m.awayName]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'hu')))opt(s,n,n);if(one&&activeMatch.homeName)s.value=activeMatch.homeName;$('ks-figure-report-title').textContent=one?'Figurák · aktuális mérkőzés':'Figurák · archivált mérkőzések';render();$('ks-figure-report').showModal();}
for(const id of ['ks-figure-team','ks-figure-defense','ks-figure-strength','ks-figure-period','ks-figure-variants'])$(id).onchange=render;
window.KSFigure={open,visibility,selected,report,summarize,attackPlays,variants};
})();