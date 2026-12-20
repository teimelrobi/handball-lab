/* STAT → video room → MP4. Uses existing event IDs, clock mapping and encoder. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const same=(a,b)=>String(a??'')===String(b??'');
const types={against:'Kapott gólok',faults:'Faultok',blocks:'Sáncok',all:'Összes esemény',shots:'Összes lövés',goals:'Gólok',assists:'Gólpasszok',keypass:'Kulcspasszok',won7:'Kiharcolt 7 méteresek',won2:'Kiharcolt 2 percek',steals:'Labdaszerzések',errors:'Hibák',saves:'Védések',faced:'Kapura érkező lövések'};
function selectEvents(events,side,num,kind,keeper,passesFilter){
 const other=side==='home'?'away':'home';
 return events.filter(e=>{
  if(!passesFilter(e,side))return false;
  const direct=e.team===side&&same(e.playerNum,num),gk=keeper&&e.team===other&&e.group==='shot'&&e.defendingGk!=null&&String(e.defendingGk)!==''&&same(e.defendingGk,num),assist=e.team===side&&e.assist!=null&&String(e.assist)!==''&&same(e.assist,num);
  switch(kind){
   case 'all':return direct||gk||assist;
   case 'shots':return direct&&e.group==='shot';
   case 'goals':return direct&&e.group==='shot'&&e.result==='Gól';
   case 'assists':return assist;
   case 'keypass':return direct&&e.group==='attack'&&e.result==='Kulcspassz';
   case 'won7':return direct&&e.group==='attack'&&e.result==='Kiharcolt 7m';
   case 'won2':return direct&&e.group==='attack'&&e.result==='Kiharcolt 2 perc';
   case 'steals':return direct&&e.group==='defense'&&e.result==='Labdaszerzés';
   case 'errors':return direct&&e.group==='error';
   case 'saves':return gk&&e.result==='Védés';
   case 'faced':return gk&&['Gól','Védés'].includes(e.result);
   default:return false;
  }
 });
}
function openPlayer(side,num,kind){
 const roster=side==='home'?activeMatch.homeRoster:activeMatch.awayRoster,p=(roster||[]).find(x=>same(x.num,num));if(!p)return;
 const evs=selectEvents(globalEvents,side,num,kind,!!p.isGk,eventMatchesStatStrength);
 if(!evs.length)return alert('Ehhez a mutatóhoz nincs rögzített esemény.');
 const filter={kind:'player-stat',label:p.name+' · '+types[kind],eventIds:[...new Set(evs.map(e=>e.id))],preRoll:5,player:{num:p.num,name:p.name},side};
 $('stat-dashboard').style.display='none';openVideoRoom(activeMatch.id||null,filter,true);
}
function link(cell,text,side,p,kind){const b=document.createElement('button');b.type='button';b.className='ks-stat-video-link';b.textContent=text;b.title=types[kind]+' · videójelenetek';b.onclick=e=>{e.stopPropagation();openPlayer(side,p.num,kind);};cell.append(b);}
function decorate(side){
 const roster=(side==='home'?activeMatch.homeRoster:activeMatch.awayRoster)||[];
 for(const [id,gk] of [['stat-table-players',false],['stat-table-gk',true]]){
 const rows=Array.from($(id).querySelectorAll('tbody tr')),players=roster.filter(p=>p.name?.trim()&&!!p.isGk===gk);
 rows.forEach((tr,i)=>{const p=players[i];if(!p)return;const cells=tr.cells;
 const name=document.createElement('button');name.type='button';name.className='ks-stat-video-link ks-stat-video-all';name.textContent='▶';name.title='Összes játékosesemény';name.onclick=e=>{e.stopPropagation();openPlayer(side,p.num,'all');};cells[0].append(' ',name);
 const counts=cells[2].textContent.split('/').map(x=>x.trim());cells[2].replaceChildren();link(cells[2],counts[0],side,p,gk?'saves':'goals');cells[2].append(' / ');link(cells[2],counts[1]||'0',side,p,gk?'faced':'shots');
 const pct=cells[3].textContent;cells[3].replaceChildren();link(cells[3],pct,side,p,gk?'faced':'shots');
 if(!gk)for(const [col,kind] of [[4,'assists'],[5,'keypass'],[6,'won7'],[7,'won2'],[8,'steals'],[9,'errors']]){const value=cells[col].textContent;cells[col].replaceChildren();link(cells[col],value,side,p,kind);}
 });
 }
}
function plan(events,match,duration,before,after,mapper){
 const clips=[],skipped=[];const seen=new Set();
 for(const e of events){if(seen.has(e.id))continue;seen.add(e.id);let time=null,estimated=false;
 if(typeof e.videoTime==='number'&&Number.isFinite(e.videoTime)&&e.videoTime>=0)time=e.videoTime;
 else {const period=Number(e.period),raw=Number(e.seconds);if([1,2].includes(period)&&e.seconds!=null&&Number.isFinite(raw)&&raw>=0){const sec=period===2&&raw>=1800?raw-1800:raw;const mapped=mapper((period-1)*1800+sec,period,match);const sync=match.videoSyncPoints?.[String(period)];if(Number.isFinite(mapped))time=mapped;else if(sync!==undefined&&sync!==null&&sync!==''&&Number.isFinite(Number(sync)))time=Number(sync)+sec;estimated=true;}}
 if(time===null||time<0||time>=duration){skipped.push(e);continue;}
 const start=Math.max(0,time-before),end=Math.min(duration,time+after);if(end-start<.1){skipped.push(e);continue;}
 clips.push({id:e.id,start,end,estimated,category:e.result||e.action||e.group||'Esemény',player:{num:e.playerNum||'',name:e.playerName||''},event:e});
 }
 return {clips:clips.sort((a,b)=>a.start-b.start),skipped};
}
let draft=null,selected=new Set();
function render(){const root=$('ks-room-export-list');root.replaceChildren();if(!draft)return;const video=$('match-video');const result=plan(draft.events.filter(e=>selected.has(e.id)),draft.match,video.duration,Number($('ks-room-before').value),Number($('ks-room-after').value),officialVideoTimeAtGame);
 const byId=new Map(result.clips.map(c=>[c.id,c]));for(const e of draft.events){const label=document.createElement('label');label.className='ks-room-export-row';const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(e.id);check.onchange=()=>{if(check.checked)selected.add(e.id);else selected.delete(e.id);render();};const t=document.createElement('span');const c=byId.get(e.id);t.textContent=[e.time,e.playerName,e.result||e.action,c?(formatTime(c.start)+'–'+formatTime(c.end)+(c.estimated?' · becsült':'')):''].filter(Boolean).join(' · ');label.append(check,t);root.append(label);}
 $('ks-room-export-status').textContent=result.clips.length+' exportálható jelenet · '+Math.round(result.clips.reduce((a,c)=>a+c.end-c.start,0))+' mp'+(result.skipped.length?' · '+result.skipped.length+' nem időzíthető jelenet kihagyva':'')+(result.clips.some(c=>c.estimated)?' · Becsült videóidő is szerepel.':'');
 $('ks-room-export-run').disabled=!result.clips.length;
}
function open(){if(clipExportBusy)return alert('Másik export folyamatban van.');const v=$('match-video');if(!v.videoWidth||!Number.isFinite(v.duration)||v.duration<=0)return alert('Előbb töltsd be a mérkőzésvideót.');const evs=videoEventList();if(!evs.length)return alert('A szűréshez nincs jelenet.');v.pause();draft={events:evs.slice(),match:currentVideoMatch,src:v.src,user:cloudUser?.id||'local',player:currentVideoFilter?.player?{...currentVideoFilter.player}:null};selected=new Set(evs.map(e=>e.id));$('ks-room-export-title').textContent=currentVideoFilter?.label||'Szűrt események exportja';$('ks-room-export-dialog').showModal();render();}
async function run(){
 if(!draft||clipExportBusy)return;const d=draft,v=$('match-video'),status=$('ks-room-export-status');
 if(d.match!==currentVideoMatch||d.src!==v.src||d.user!==(cloudUser?.id||'local'))return alert('A mérkőzés vagy videó megváltozott. Nyisd meg újra az exportot.');
 const result=plan(d.events.filter(e=>selected.has(e.id)),d.match,v.duration,Number($('ks-room-before').value),Number($('ks-room-after').value),officialVideoTimeAtGame);
 if(!result.clips.length)return;
 if(result.clips.some(c=>c.estimated)&&!confirm('A kijelölt jelenetek között becsült videóidőpontok is vannak. Ellenőrizted a szinkront?'))return;
 if(result.skipped.length&&!confirm(result.skipped.length+' jelenetnek nincs használható videóidőpontja. Folytatod a többi exportját?'))return;
 const captions=$('ks-room-caption').checked,merge=$('ks-room-merge').checked,stamp='stat_'+Date.now(),temp=[];let ff;clipExportBusy=true;$('ks-room-export-run').disabled=true;$('ks-room-export-controls').inert=true;$('ks-room-export-list').inert=true;$('ks-room-export-close').disabled=true;
 try{
  status.textContent='Forrásvideó előkészítése…';
  let source=roomVideoFile;if(!source&&window.KSAnalysisDrive?.streamSource(d.src)){status.textContent='Exporthoz az eredeti videó letöltése…';source=await window.KSAnalysisDrive.downloadSource(d.src,status);}if(!source){const response=await fetch(d.src);if(!response.ok)throw Error('A betöltött videó nem olvasható.');source=await response.blob();}
  ff=await clipLoadFfmpeg(status);const src=stamp+'_source.mp4';temp.push(src);await ff.writeFile(src,new Uint8Array(await source.arrayBuffer()));const parts=[];
  for(let i=0;i<result.clips.length;i++){const c=result.clips[i],out=stamp+'_'+i+'.mp4';if(d.player)c.player=d.player;temp.push(out);status.textContent='Jelenet vágása: '+(i+1)+' / '+result.clips.length;const code=await clipExportPart(ff,c,src,out,stamp+'_p'+i,captions,false);if(code!==0)throw Error('Jelenet '+(i+1)+' · FFmpeg '+code);parts.push(out);if(!merge){clipDownload(new Blob([await ff.readFile(out)],{type:'video/mp4'}),'kezistat-jelenet-'+(i+1)+'.mp4');await ff.deleteFile(out);}}
  if(merge){const out=stamp+'_merged.mp4';temp.push(out);if(parts.length===1){clipDownload(new Blob([await ff.readFile(parts[0])],{type:'video/mp4'}),'kezistat-stat-jelenetek.mp4');}else{await clipJoinMp4Parts(ff,parts,out,status);clipDownload(new Blob([await ff.readFile(out)],{type:'video/mp4'}),'kezistat-stat-jelenetek.mp4');}}
  status.textContent='Elkészült · '+result.clips.length+' jelenet. Letöltés elindítva.';
 }catch(e){status.textContent='MP4-export hiba: '+e.message;}finally{if(ff)for(const f of temp)try{await ff.deleteFile(f);}catch(e){}clipExportBusy=false;$('ks-room-export-run').disabled=false;$('ks-room-export-controls').inert=false;$('ks-room-export-list').inert=false;$('ks-room-export-close').disabled=false;}
}
$('ks-room-before').onchange=render;$('ks-room-after').onchange=render;$('ks-room-all').onclick=()=>{selected=new Set(draft.events.map(e=>e.id));render();};$('ks-room-none').onclick=()=>{selected.clear();render();};$('ks-room-export-run').onclick=run;$('ks-room-export-close').onclick=()=>{if(!clipExportBusy)$('ks-room-export-dialog').close();};$('ks-room-export-dialog').addEventListener('cancel',e=>{if(clipExportBusy)e.preventDefault();});
function careerEvents(m,team,key,kind){
 const side=careerTeamSide(m,team);if(!side)return null;const p=careerMatchPlayer(m,side,key);if(!p)return null;
 const events=(m.events||[]).filter(e=>{
 const direct=e.team===side&&(careerNorm(e.playerName)===key||(!e.playerName&&same(e.playerNum,p.num)));
 const assist=e.team===side&&e.assist!=null&&String(e.assist)!==''&&same(e.assist,p.num);
 const gk=(p.isGk||careerNorm(p.position).includes('kapus'))&&e.team!==side&&e.group==='shot'&&same(e.defendingGk,p.num);
 if(kind==='all')return direct||assist||gk;
 if(kind==='assists')return assist;
 if(kind==='saves')return gk&&e.result==='Védés';
 if(kind==='faced')return gk&&['Gól','Védés'].includes(e.result);
 if(kind==='against')return gk&&e.result==='Gól';
 if(kind.startsWith('gkfrom:'))return gk&&['Gól','Védés'].includes(e.result)&&e.detailsFrom===kind.slice(7);
 if(kind.startsWith('gkto:'))return gk&&['Gól','Védés'].includes(e.result)&&e.detailsTo===kind.slice(5);
 if(!direct)return false;
 if(kind.startsWith('event:'))return careerEventLabel(e.group,e.result)===kind.slice(6);
 if(kind.startsWith('attacktype:'))return (e.possessionAttackType||e.attackType)===kind.slice(11);
 if(kind.startsWith('shotresult:'))return e.group==='shot'&&(e.result||'Nem jelölt')===kind.slice(11);
 if(kind.startsWith('shottype:'))return e.group==='shot'&&e.shotType===kind.slice(9);
 if(kind.startsWith('shotto:'))return e.group==='shot'&&e.detailsTo===kind.slice(7);
 if(kind.startsWith('shotfrom:')){const z=kind.slice(9);return e.group==='shot'&&([e.detailsFrom,e.shotFinish,e.shotWing,e.shotZone,...(Array.isArray(e.shotSituation)?e.shotSituation:[])].includes(z)||(z==='Lerohanás'&&(e.attackType==='Lerohanás'||e.possessionAttackType==='Lerohanás')));}

 if(kind==='shots')return e.group==='shot';
 if(kind==='goals')return e.group==='shot'&&e.result==='Gól';
 if(kind==='faults')return e.group==='defense'&&e.result==='Fault';
 if(kind==='blocks')return e.group==='defense'&&e.result==='Sánc';
 if(kind==='steals')return e.group==='defense'&&e.result==='Labdaszerzés';
 if(kind==='errors')return e.group==='error';
 return false;
 });return {m,p,side,events};
}
// Cross-match playback queue. Reuse the room and its private Drive stream, not MP4 export.
let queue=null,loadTimer=null,stepToken=0;
const video=()=>$('match-video');
function sortedQueue(matches){
 return matches.slice().sort((a,b)=>String(a.m.date||'').localeCompare(String(b.m.date||''))||String(a.m.id).localeCompare(String(b.m.id))).flatMap(x=>x.events.slice().sort((a,b)=>(Number(a.period)||1)-(Number(b.period)||1)||(Number(a.seconds)||0)-(Number(b.seconds)||0)||(Number(a.videoTime)||0)-(Number(b.videoTime)||0)).map(e=>({x,e})));
}
function queuePanel(){
 let p=$('ks-career-playlist');if(p)return p;
 p=document.createElement('div');p.id='ks-career-playlist';p.hidden=true;p.style.cssText='padding:10px 20px;background:#e4f3f5;border-bottom:1px solid #b9dbe0;color:#183a56;';
 const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap';
 const title=document.createElement('strong');title.id='ks-career-playlist-title';row.append(title);
 for(const [id,label,fn] of [['prev','◀ Előző jelenet',()=>queueStep(-1)],['toggle','Szünet / folytatás',()=>queueToggle()],['next','Következő jelenet ▶',()=>queueStep(1)],['skip','Következő mérkőzés',()=>queueSkipMatch()],['retry','Újrapróbálás',()=>queueOpen(true)],['stop','Sorozat leállítása',()=>queueStop(true)]]){
 const b=document.createElement('button');b.type='button';b.id='ks-career-playlist-'+id;b.className='btn-arch-action';b.textContent=label;b.onclick=fn;row.append(b);
 }
 const message=document.createElement('div');message.id='ks-career-playlist-message';message.style.cssText='font-size:12px;margin-top:5px';message.setAttribute('role','status');
 p.append(row,message);$('vr-new-event-toolbar').before(p);return p;
}
function queueText(message){
 if(!queue)return;queuePanel().hidden=false;const item=queue.items[queue.index];
 $('ks-career-playlist-title').textContent='Összes lejátszása · '+(queue.index+1)+' / '+queue.items.length+' · '+(item?.e.playerName||item?.x.p?.name||'')+' · '+(item?.e.result||item?.e.action||'');
 $('ks-career-playlist-message').textContent=message+(queue.skipped?' · Kihagyott jelenet: '+queue.skipped:'');
 $('ks-career-playlist-prev').disabled=queue.loading||queue.index===0;
 $('ks-career-playlist-next').disabled=queue.loading||queue.index>=queue.items.length-1;
 $('ks-career-playlist-skip').disabled=queue.loading||!queue.items.slice(queue.index+1).some(i=>i.x.m.id!==item.x.m.id);
 $('ks-career-playlist-toggle').disabled=queue.loading||!queue.clip;
 $('ks-career-playlist-retry').hidden=!queue.failed;
}
function queueStop(pause=false){
 clearTimeout(loadTimer);loadTimer=null;++stepToken;
 if(queue&&pause)video().pause();queue=null;const panel=$('ks-career-playlist');if(panel)panel.hidden=true;
}
function queueFail(message){
 if(!queue)return;clearTimeout(loadTimer);queue.loading=false;queue.failed=true;queue.running=false;queue.clip=null;video().pause();queueText(message+' · Újrapróbálás vagy következő jelenet/mérkőzés.');
}
function queueFilter(x){return {kind:'player-stat',careerPlaylist:true,label:queue.label,eventIds:x.events.map(e=>e.id),preRoll:5,player:x.p?{num:x.p.num,name:x.p.name}:null,side:x.side};}
function queueOpen(force=false){
 if(!queue||queue.user!==(cloudUser?.id||'local'))return queueStop(true);
 const item=queue.items[queue.index];if(!item)return queueStop(true);
 clearTimeout(loadTimer);++stepToken;queue.clip=null;queue.failed=false;queue.running=true;video().pause();
 if(!force&&currentVideoFilter?.careerPlaylist&&currentVideoMatch?.id===item.x.m.id&&video().readyState>=1&&Number.isFinite(video().duration)){queuePlay();return;}
 queue.loading=true;queueText('Mérkőzésvideó betöltése…');const token=stepToken;
 openVideoRoom(item.x.m.id,queueFilter(item.x),false);
 videoRoomReturnScreen=queue.returnScreen;videoRoomReturnToStats=false;
 $('vr-back-btn').textContent='← Vissza a statisztikához';
 loadTimer=setTimeout(()=>{if(queue&&stepToken===token&&queue.loading)queueFail('A videó még nem érhető el. Ellenőrizd a Drive-kapcsolatot.');},45000);
}
function queuePlay(){
 if(!queue||!currentVideoFilter?.careerPlaylist||queue.user!==(cloudUser?.id||'local'))return;
 const item=queue.items[queue.index],v=video();
 if(currentVideoMatch?.id!==item.x.m.id||!Number.isFinite(v.duration)||v.duration<=0)return;
 clearTimeout(loadTimer);queue.loading=false;queue.failed=false;
 const current=(currentVideoMatch.events||[]).find(e=>e.id===item.e.id);const c=current?plan([current],currentVideoMatch,v.duration,5,3,officialVideoTimeAtGame).clips[0]:null;
 if(!c){queue.skipped++;queue.clip=null;queueText('Nincs használható videóidőpont, a jelenet kimarad.');if(queue.index+1<queue.items.length){queue.index++;queueOpen();}else{queue.running=false;queueText('Lejátszási sor vége.');}return;}
 queue.clip=c;queue.running=true;const token=++stepToken;v.pause();
 videoPlaylistIndex=videoEventList().findIndex(e=>e.id===item.e.id);renderVideoEvents();updateVideoFilterBar();
 v.currentTime=c.start;queueText((item.x.m.homeName+' – '+item.x.m.awayName)+' · '+formatTime(c.start)+'–'+formatTime(c.end)+(c.estimated?' · becsült időpont':''));
 v.play().catch(()=>{if(queue&&token===stepToken){queue.running=false;queueText('A lejátszás indításához nyomj a Szünet / folytatás gombra.');}});
}
function queueStep(delta){if(!queue||queue.loading)return;const next=queue.index+delta;if(next<0||next>=queue.items.length)return;queue.index=next;queueOpen();}
function queueSkipMatch(){if(!queue||queue.loading)return;const id=queue.items[queue.index].x.m.id;const next=queue.items.findIndex((i,n)=>n>queue.index&&i.x.m.id!==id);if(next>=0){queue.skipped+=next-queue.index;queue.index=next;queueOpen();}}
function queueToggle(){if(!queue||!queue.clip||queue.loading)return;const v=video();if(!v.paused){queue.running=false;v.pause();}else{if(v.currentTime>=queue.clip.end){v.currentTime=queue.clip.start;}queue.running=true;v.play().catch(()=>{if(queue)queue.running=false;});}}
function queueJump(id){if(!queue||!currentVideoFilter?.careerPlaylist)return false;if(queue.loading)return true;const i=queue.items.findIndex(x=>x.x.m.id===currentVideoMatch?.id&&x.e.id===id);if(i<0)return false;queue.index=i;queueOpen();return true;}
function queueStart(matches,label){queueStop(true);const items=sortedQueue(matches);if(!items.length)return;queue={items,index:0,label,user:cloudUser?.id||'local',returnScreen:document.querySelector('.screen.active')?.id||'view-career-stats',skipped:0,loading:false,running:false,clip:null};queueOpen();}
video().addEventListener('loadedmetadata',()=>{if(queue&&currentVideoFilter?.careerPlaylist&&(queue.loading||queue.failed))queuePlay();});
video().addEventListener('error',()=>{if(queue&&currentVideoFilter?.careerPlaylist&&video().error)queueFail('A videó nem játszható le.');});
video().addEventListener('timeupdate',()=>{if(!queue||!queue.running||queue.loading||!queue.clip||video().seeking||video().paused)return;if(queue.user!==(cloudUser?.id||'local'))return queueStop(true);if(video().currentTime>=queue.clip.end){video().pause();if(queue.index+1<queue.items.length){queue.index++;queueOpen();}else{queue.running=false;queueText('Lejátszási sor vége · '+queue.items.length+' jelenet.');}}});
video().addEventListener('ended',()=>{if(queue&&queue.running&&!queue.loading&&queue.clip){if(queue.index+1<queue.items.length){queue.index++;queueOpen();}else{queue.running=false;queueText('Lejátszási sor vége.');}}});

function careerOpen(team,key,kind,matchId){
 const matches=(db.matches||[]).filter(m=>matchId==null||String(m.id)===String(matchId)).map(m=>careerEvents(m,team,key,kind)).filter(x=>x&&x.events.length);
 return openEventMatches(matches,types[kind]||kind.replace(/^[^:]+:/,''));
}
function openEventMatches(matches,label){
 if(!matches.length)return alert('Ehhez a mutatóhoz nincs visszanézhető esemény.');
 const go=x=>{openVideoRoom(x.m.id,{kind:'player-stat',label:(x.p?.name?x.p.name+' · ':'')+label,eventIds:x.events.map(e=>e.id),preRoll:5,player:x.p?{num:x.p.num,name:x.p.name}:null,side:x.side},false);};
 if(matches.length===1){go(matches[0]);return;}
 const dialog=document.createElement('dialog');dialog.style.cssText='margin:auto;width:min(620px,95vw);max-height:85vh;overflow:auto;background:white;color:#183a56;padding:20px;border-radius:12px;border:1px solid #cbdbe6';
 const h=document.createElement('h3');h.textContent=label+' · '+matches.reduce((n,x)=>n+x.events.length,0)+' esemény';dialog.append(h);
 const info=document.createElement('p');info.textContent='Válassz egy mérkőzést, vagy játszd le az összes jelenetet sorrendben.';dialog.append(info);
 const all=document.createElement('button');all.type='button';all.className='btn-stat-main';all.style.cssText='display:block;width:100%;margin:12px 0;padding:14px';all.textContent='▶ Összes lejátszása · '+matches.reduce((n,x)=>n+x.events.length,0)+' jelenet';all.onclick=()=>{dialog.close();queueStart(matches,(matches[0].p?.name?matches[0].p.name+' · ':'')+label);};dialog.append(all);
 for(const x of matches){const b=document.createElement('button');b.type='button';b.className='ks-stat-video-link';b.style.cssText='display:block;width:100%;margin:8px 0;padding:12px;text-align:left';b.textContent=[x.m.date,x.m.homeName+' – '+x.m.awayName,x.events.length+' esemény'].join(' · ');b.onclick=()=>{dialog.close();go(x);};dialog.append(b);}
 const close=document.createElement('button');close.textContent='Bezárás';close.onclick=()=>dialog.close();dialog.append(close);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}
function decorateCareer(team,key,rows,gk){
 const root=$('career-stat-content');if(!root)return;
 const mk=(text,kind,matchId)=>{const b=document.createElement('button');b.type='button';b.className='ks-stat-video-link';b.textContent=text;b.title='Videójelenetek megnyitása';b.onclick=e=>{e.stopPropagation();careerOpen(team,key,kind,matchId);};return b;};
 const pair=(cell,a,b,k1,k2,id,suffix='')=>cell.replaceChildren(mk(a,k1,id),' / ',mk(b,k2,id),suffix);
 const kpis=root.querySelectorAll('.career-kpis .career-kpi strong');
 if(gk){for(const [i,k] of [[2,'saves'],[3,'faced'],[4,'faced'],[5,'against']])if(kpis[i])kpis[i].replaceChildren(mk(kpis[i].textContent,k));}
 else{if(kpis[2]){const [a,b]=kpis[2].textContent.split('/');pair(kpis[2],a,b,'goals','shots');}for(const [i,k] of [[3,'shots'],[4,'assists']])if(kpis[i])kpis[i].replaceChildren(mk(kpis[i].textContent,k));}
 const head=root.querySelector('.career-player-head');if(head)head.append(mk('▶ Összes játékosesemény','all'));
 const directKinds={'Gól':'event:Lövés · Gól','Gólpassz':'assists','Kulcspassz':'event:Támadás · Kulcspassz','Kiharcolt 7m':'event:Támadás · Kiharcolt 7m','Kiharcolt 2 perc':'event:Támadás · Kiharcolt 2 perc','Megnyert 1:1':'event:Támadás · Megnyert 1:1','Fault':'faults','Sánc':'blocks','Labdaszerzés':'steals','Kiharcolt belemenés':'event:Védekezés · Kiharcolt belemenés','Okozott 7m':'event:Védekezés · Okozott 7m','Összes támadási hiba':'errors','2 perc':'event:Büntetés · 2 perc','Sárga lap':'event:Büntetés · Sárga lap','Piros lap':'event:Büntetés · Piros lap'};
 function clickable(node,kind,label){if(!kind||node.dataset.ksVideo)return;node.dataset.ksVideo='1';node.classList.add('ks-stat-video-card');node.tabIndex=0;node.setAttribute('role','button');node.setAttribute('aria-label',label+' · videójelenetek');node.title=label+' · videójelenetek';const go=()=>careerOpen(team,key,kind);node.onclick=e=>{e.stopPropagation();go();};node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};}
 for(const card of root.querySelectorAll('.career-stat-card')){
 const title=card.querySelector('h3')?.textContent.trim()||'';
 for(const item of card.querySelectorAll('.career-mini')){const label=item.querySelector('span')?.textContent.trim();if(!label)continue;let kind;
 if(title==='Támadástípusok')kind='attacktype:'+label;
 else if(title==='Lövések eredménye')kind='shotresult:'+label;
 else if(title==='Lövés módja')kind='shottype:'+label;
 else if(title.startsWith('Védési statisztika lövéshely'))kind='gkfrom:'+label;
 else if(title==='Összes rögzített esemény'||title==='Saját mezőnyesemények')kind='event:'+label;
 else kind=directKinds[label];
 clickable(item,kind,label);}
 for(const node of card.querySelectorAll('[data-ks-shotfrom],[data-ks-shotto],[data-ks-gkto]')){const kind=node.hasAttribute('data-ks-shotfrom')?'shotfrom:'+node.dataset.ksShotfrom:node.hasAttribute('data-ks-shotto')?'shotto:'+node.dataset.ksShotto:'gkto:'+node.dataset.ksGkto;clickable(node,kind,kind.split(':').slice(1).join(':'));}
 }
 const tables=[...root.querySelectorAll('.career-stat-card table.stats-table')];const table=tables.find(t=>t.querySelector('thead th')?.textContent==='Dátum'&&t.querySelectorAll('tbody tr').length===rows.length);
 if(!table)return;
 [...table.querySelectorAll('tbody tr')].forEach((tr,i)=>{const r=rows[i],c=tr.cells;if(!r||!c[3])return;
 if(gk){pair(c[3],r.gkSaves,r.gkFaced,'saves','faced',r.matchId);for(const [j,k] of [[4,'faced'],[5,'against']])c[j].replaceChildren(mk(c[j].textContent,k,r.matchId));}
 else{pair(c[3],r.goals,r.shots,'goals','shots',r.matchId,' ('+(r.shots?Math.round(100*r.goals/r.shots):0)+'%)');for(const [j,k] of [[4,'assists'],[5,'faults'],[6,'blocks'],[7,'steals'],[8,'errors']])c[j].replaceChildren(mk(c[j].textContent,k,r.matchId));}
 });
}
window.KSStatVideo={decorate,decorateCareer,open,selectEvents,plan,queueStop,queueJump,queueFail,openEventMatches};
})();