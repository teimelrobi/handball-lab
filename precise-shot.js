/* Precise shot coordinates, in metres relative to goal centre. Attacking toward top. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const valid=p=>!!p&&typeof p.x==='number'&&typeof p.y==='number'&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=10&&p.y>=0&&p.y<=20;
const round=n=>Math.round(n*100)/100;
const techniques=['Normál lőtt labda','Ejtés','Cunder'];
function metrics(p,start){
 if(!valid(p))return null;
 const a=Math.atan2(-p.x,p.y),b=Math.atan2(-1.5-p.x,p.y),c=Math.atan2(1.5-p.x,p.y);
 const opening=p.y===0?0:Math.abs(c-b)*180/Math.PI;
 let direction='';
 if(valid(start)){
  const dx=p.x-start.x;
  if(Math.abs(dx)<0.35)direction=Math.abs(p.y-start.y)<0.35?'Helyben':'Egyenes';
  else if(start.x*p.x<0&&Math.abs(start.x)>0.35&&Math.abs(p.x)>0.35)direction='Középen át';
  else if(Math.abs(p.x)<Math.abs(start.x)-0.35)direction='Befelé';
  else if(Math.abs(p.x)>Math.abs(start.x)+0.35)direction='Kifelé';
  else direction='Oldalirányú';
 }
 return {distance:round(Math.hypot(p.x,p.y)),angle:round(Math.abs(a)*180/Math.PI),goalOpening:round(opening),direction};
}
function normalized(e){
 const p=valid(e?.shotPoint)?{...e.shotPoint}:null;
 return {point:p,start:p&&valid(e?.shotStartPoint)?{...e.shotStartPoint}:null,technique:techniques.includes(e?.shotTechnique)?e.shotTechnique:''};
}
function payload(state){
 return {shotPoint:valid(state.point)?{x:state.point.x,y:state.point.y}:null,shotStartPoint:valid(state.point)&&valid(state.start)?{x:state.start.x,y:state.start.y}:null,shotTechnique:techniques.includes(state.technique)?state.technique:''};
}
function zone(p){
 if(Math.abs(p.x)>=6&&p.y<=5)return {wing:p.x<0?'Bal szél':'Jobb szél',zone:null};
 const position=p.x<-2.5?'Bal átlövő':p.x>2.5?'Jobb átlövő':'Közép';
 const d=Math.hypot(p.x,p.y);
 return {wing:null,zone:position+' · '+(d<6?'6 m-en belül':d<9?'6–9 m':d<=11?'9–11 m':'11 m felett')};
}
// 20 x 20 m half-court. Six/nine metre lines consist of straight segment and arcs centred on the inner posts.
const court='<rect x="-10" y="0" width="20" height="20" rx=".06" fill="#e1f1f0" stroke="#487786" stroke-width=".08"/><path d="M-7.5 0 A6 6 0 0 0 -1.5 6 H1.5 A6 6 0 0 0 7.5 0 Z" fill="#c6e2e4" stroke="#487786" stroke-width=".08"/><path d="M-10 2.958 A9 9 0 0 0 -1.5 9 H1.5 A9 9 0 0 0 10 2.958" fill="none" stroke="#487786" stroke-width=".09" stroke-dasharray=".32 .23"/><path d="M-.5 7H.5 M-.075 4H.075 M-1.5 0 V-.65 H1.5 V0" stroke="#28586d" stroke-width=".12" fill="none"/><g fill="#386374" font-size=".48" text-anchor="middle" pointer-events="none"><text x="0" y="5.65">6 m</text><text x="0" y="8.65">9 m</text><text x="-8.1" y="1">Bal szél</text><text x="8.1" y="1">Jobb szél</text><text x="0" y="19.5">Félpálya</text></g>';
const svgNS='http://www.w3.org/2000/svg';
function svgNode(tag,attrs){const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
function pitch(){const svg=svgNode('svg',{viewBox:'-10.4 -1 20.8 21.4',class:'ks-precise-court',role:'img','aria-label':'Kézilabda félpálya, támadási irány felfelé'});svg.innerHTML=court;return svg;}
function editor(host,state,changed){
 host.replaceChildren();const svg=pitch(),marks=svgNode('g',{'pointer-events':'none'});svg.append(marks);
 const tools=el('div','ks-precise-controls'),info=el('div','ks-precise-info'),tech=el('select','ks-precise-technique');tech.setAttribute('aria-label','Lövés technikája');
 for(const t of ['Nincs megadva',...techniques]){const opt=el('option','',t);opt.value=t==='Nincs megadva'?'':t;tech.append(opt);}tech.value=state.technique;
 let mode='point';const btn=(label,fn)=>{const b=el('button','ks-precise-btn',label);b.type='button';b.onclick=fn;return b;};
 const pbtn=btn('Lövés helye',()=>{mode='point';draw();}),sbtn=btn('Mozgás kezdete',()=>{mode='start';draw();}),clear=btn('Pontok törlése',()=>{state.point=null;state.start=null;mode='point';draw();changed('clear');});
 const clearStart=btn('Kezdőpont törlése',()=>{state.start=null;mode='point';draw();changed('start');});
 tools.append(pbtn,sbtn,clear,clearStart);
 const techRow=el('label','ks-precise-techrow','Lövés technikája (opcionális)');techRow.append(tech);
 function draw(){
  marks.replaceChildren();
  if(valid(state.point)&&valid(state.start)){marks.append(svgNode('line',{x1:state.start.x,y1:state.start.y,x2:state.point.x,y2:state.point.y,stroke:'#b36a12','stroke-width':'.16','stroke-dasharray':'.3 .18'}));marks.append(svgNode('circle',{cx:state.start.x,cy:state.start.y,r:'.25',fill:'#f7b348',stroke:'#7d4b0d','stroke-width':'.08'}));}
  if(valid(state.point))marks.append(svgNode('circle',{cx:state.point.x,cy:state.point.y,r:'.29',fill:'#087f8c',stroke:'#fff','stroke-width':'.1'}));
  pbtn.classList.toggle('selected',mode==='point');sbtn.classList.toggle('selected',mode==='start');sbtn.disabled=!valid(state.point);clearStart.disabled=!state.start;
  const m=metrics(state.point,state.start);
  info.textContent=m?m.distance.toFixed(2)+' m a kapu közepétől · '+m.angle.toFixed(1)+'° oldalirányú szög · '+m.goalOpening.toFixed(1)+'° kapunyílás'+(m.direction?' · '+m.direction:''):'Kattints a lövés elengedésének becsült helyére. A kezdőpont opcionális.';
 }
 svg.style.cursor='crosshair';svg.addEventListener('click',e=>{const matrix=svg.getScreenCTM();if(!matrix)return;const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(matrix.inverse());if(q.x<-10||q.x>10||q.y<0||q.y>20)return;const pos={x:round(q.x),y:round(q.y)};if(mode==='start'&&state.point){state.start=pos;mode='point';draw();changed('start');}else{state.point=pos;draw();changed('point');}});
 tech.onchange=()=>{state.technique=tech.value;changed('technique');};
 const hint=el('small','ks-precise-muted','Támadó nézet: bal oldal balra, kapu felül. A pont kézi megfigyelés, nem automatikus mérés.');
 host.append(tools,svg,info,techRow,hint);draw();return draw;
}
let state=normalized(null),mainHost=null;
function reset(e){state=normalized(e);if(mainHost)renderMain();}
function renderMain(){
 editor(mainHost,state,kind=>{
  if(kind==='point'){
   const z=zone(state.point);selShotZone=z.zone;selShotWing=z.wing;
   if(selShotFinish==='7 méteres'){selShotZone=null;selShotWing=null;}
   document.querySelectorAll('.shot-zone.selected,.shot-wing-btn.selected').forEach(n=>n.classList.remove('selected'));
   selFrom=deriveShotOrigin();updateShotZoneDescription();checkReady();
  }
  if(kind==='clear'){// Keep the coarse category so deleting a precise point does not erase legacy data.
   updateShotZoneDescription();checkReady();
  }
 });
}
function clearPoint(){state.point=null;state.start=null;if(mainHost)renderMain();}
function init(){
 const wrap=document.querySelector('#tab-shot .shot-pitch-wrap');if(!wrap)return;
 const old=wrap.querySelector('.shot-pitch');if(!old)return;
 mainHost=el('div','ks-precise-editor');wrap.prepend(mainHost);
 const legacy=el('details','ks-precise-legacy');legacy.append(el('summary','','Régi zónás kiválasztás (opcionális)'),old);wrap.append(legacy);renderMain();
 const bar=$('vr-new-event-toolbar');if(bar){const b=el('button','btn-arch-action','Lövések pontosítása');b.type='button';b.onclick=()=>openReview();bar.append(b);}
}
const finishOptions=['Átlövés','Betörés','Beálló','7 méteres'];
const sevenLabel=value=>/^(?:7\s*(?:m|meter|meteres)(?:\s*[- ]?\s*(?:loves|es))?|hetmeteres)$/.test(String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());
const isSeven=e=>e?.group==='shot'&&(sevenLabel(e.shotFinish)||sevenLabel(e.detailsFrom));
function changeFinish(e,value){
 if(!finishOptions.includes(value))return;
 e.shotFinish=value;e.detailsFrom=value;
 if(value==='7 méteres'){e.shotZone='';e.shotWing='';}
}
function eligibleIndices(r){return r.events.map((e,i)=>(r.includeSeven||!isSeven(e))&&(!r.missingOnly||!valid(e.shotPoint))?i:-1).filter(i=>i>=0);}
function nextIndex(r,delta){const ids=eligibleIndices(r);return delta>0?ids.find(i=>i>r.index):ids.slice().reverse().find(i=>i<r.index);}
let dlg=null,review=null,clipStop=null;
function stopReviewClip(pause=true){if(clipStop){const stop=clipStop;clipStop=null;stop(pause);}}
function reviewClipBounds(e,m,duration,mapper){
 if(!Number.isFinite(duration)||duration<=0)return null;
 const direct=typeof e.videoTime==='number'&&Number.isFinite(e.videoTime)?e.videoTime:null;
 let sec=Number(e.seconds)||0;if(Number(e.period)===2&&sec>=1800)sec-=1800;
 const mapped=direct===null?mapper((Number(e.period||1)-1)*1800+sec,e.period,m):null;
 const t=direct??mapped;if(!Number.isFinite(t)||t<0||t>duration)return null;
 const start=Math.max(0,t-6),end=Math.min(duration,t+1.5);if(end<=start)return null;return {start,end,estimated:direct===null};
}
function closeReview(){stopReviewClip();if(dlg){const old=dlg;dlg=null;review=null;if(old.open)old.close();old.remove();}}
function openReview(id){
 const match=currentVideoMatch;if(!match||match.locked)return alert('A mérkőzés zárolt. A pontosításhoz először oldd fel az archívumban.');
 const events=(id==null?videoEventList():match.events||[]).filter(e=>e.group==='shot'&&(id==null||e.id===id)).slice().sort((a,b)=>a.period-b.period||a.seconds-b.seconds);
 if(!events.length)return alert('Nincs lövés a kiválasztott események között.');
 window.KSStatVideo?.queueStop(true);closeReview();review={match,events,index:0,includeSeven:id!=null,missingOnly:id==null,owner:cloudUser?.id||'local'};
 review.index=eligibleIndices(review)[0]??0;
 dlg=el('dialog','ks-precise-dialog');const ownDialog=dlg;dlg.addEventListener('close',()=>{ownDialog.remove();if(dlg===ownDialog){dlg=null;review=null;}},{once:true});document.body.append(dlg);drawReview();dlg.show();
}
function drawReview(){
 stopReviewClip();const r=review;if(!r||!dlg)return;
 const ids=eligibleIndices(r),e=r.events[r.index],sevenCount=r.events.filter(isSeven).length;
 dlg.replaceChildren();
 const filter=el('label','ks-precise-seven-filter'),check=el('input');check.type='checkbox';check.checked=r.includeSeven;filter.append(check,el('span','','7 méteresek is ('+sevenCount+')'));
 const missingFilter=el('label','ks-precise-seven-filter'),missingCheck=el('input');missingCheck.type='checkbox';missingCheck.checked=r.missingOnly;missingFilter.append(missingCheck,el('span','','Csak a még nem pontosított lövések'));
 function refilter(){const shown=eligibleIndices(r);if(!shown.includes(r.index))r.index=shown.find(i=>i>=r.index)??shown.at(-1)??0;drawReview();}
 check.onchange=()=>{r.includeSeven=check.checked;refilter();};missingCheck.onchange=()=>{r.missingOnly=missingCheck.checked;refilter();};
 const button=(label,fn)=>{const b=el('button','btn-arch-action',label);b.type='button';b.onclick=fn;return b;};
 if(!ids.length||!e||!ids.includes(r.index)){dlg.append(el('h3','','Lövések pontosítása'),filter,missingFilter,el('p','','A jelenlegi szűrésben nincs több pontosítandó lövés.'),button('Bezárás',closeReview));return;}
 const data=normalized(e),h=el('h3','','Lövés pontosítása · '+(ids.indexOf(r.index)+1)+' / '+ids.length);
 const sub=el('p','','#'+e.playerNum+' '+(e.playerName||'')+' · '+e.period+'. félidő '+e.time+' · '+e.result+' · '+(e.shotZone||e.detailsFrom||''));
 const relevant=r.events.filter(x=>r.includeSeven||!isSeven(x)),complete=relevant.filter(x=>valid(x.shotPoint)).length;
 const progress=el('small','ks-precise-muted',complete+' / '+relevant.length+' pontos hely rögzítve'+(!r.includeSeven?' · '+sevenCount+' hetes kihagyva':''));
 const finishRow=el('div','ks-precise-finish-row'),finishLabel=el('label','ks-precise-techrow','Befejezés módja'),finish=el('select','ks-precise-technique');
 const original=isSeven(e)?'7 méteres':(e.shotFinish||e.detailsFrom||'Nincs megadva');
 const keep=el('option','','Változatlan: '+original);keep.value='';finish.append(keep);
 for(const name of finishOptions){const opt=el('option','',name);opt.value=name;finish.append(opt);}
 finishLabel.append(finish);
 const seven=button('7 m lövés',()=>{finish.value=finish.value==='7 méteres'?'':'7 méteres';refreshFinish();});
 seven.classList.add('ks-precise-seven-btn');
 const finishHint=el('small','ks-precise-muted');
 function refreshFinish(){const marked=finish.value==='7 méteres'||(!finish.value&&isSeven(e));seven.classList.toggle('selected',marked);seven.setAttribute('aria-pressed',String(marked));finishHint.textContent=marked?'A heteshez nem kötelező pályapontot megadni.':'A meglévő befejezés csak akkor változik, ha itt másikat választasz.';}
 finish.onchange=refreshFinish;finishRow.append(finishLabel,seven,finishHint);refreshFinish();
 const host=el('div','ks-precise-editor');editor(host,data,()=>{});
 const bar=el('div','ks-precise-controls');
 const feedback=el('div','ks-precise-feedback',r.savedMessage||'');feedback.setAttribute('role','status');
 function jump(quiet=false){
  stopReviewClip();const v=$('match-video');
  if(!v?.getAttribute('src')||v.readyState<1){feedback.textContent='A videó még nem áll készen. Töltsd be, majd indítsd újra a jelenetet.';return;}
  const c=reviewClipBounds(e,r.match,v.duration,officialVideoTimeAtGame);
  if(!c){feedback.textContent='Nincs használható mentett vagy szinkronizált videóidőpont ehhez a lövéshez.';return;}
  const source=v.currentSrc||v.src;
  function stop(pause){v.removeEventListener('timeupdate',tick);v.removeEventListener('ended',ended);v.removeEventListener('emptied',ended);if(pause)v.pause();}
  function ended(){if(clipStop===stop)stopReviewClip(false);}
  function tick(){if(review!==r||(v.currentSrc||v.src)!==source){if(clipStop===stop)stopReviewClip(false);return;}if(!v.seeking&&v.currentTime>=c.end){stopReviewClip();}}
  v.pause();v.currentTime=c.start;clipStop=stop;v.addEventListener('timeupdate',tick);v.addEventListener('ended',ended);v.addEventListener('emptied',ended);
  feedback.textContent=(r.savedMessage?r.savedMessage+' · ':'')+'Jelenet: '+formatTime(c.start)+'–'+formatTime(c.end)+(c.estimated?' (becsült)':'');
  v.play().catch(()=>{if(clipStop===stop){stopReviewClip(false);feedback.textContent='A lejátszás nem indult el. Kattints a Jelenet lejátszása gombra.';}});
 }
 function save(next){
  if(currentVideoMatch!==r.match||r.match.locked||r.owner!==(cloudUser?.id||'local'))return alert('A mérkőzés vagy a fiók megváltozott.');
  const stored=videoRoomIsLive?r.match:(db.matches||[]).find(m=>String(m.id)===String(r.match.id));
  if(stored!==r.match||stored?.locked)return alert('A mérkőzés a mentés közben megváltozott. Nyisd meg újra a Videószobát; a mostani módosítás még nincs mentve.');
  const actual=(stored.events||[]).find(x=>x.id===e.id);if(!actual)return alert('Az esemény már nem található.');
  const old={...actual},patch=payload(data);const i=nextIndex(r,1);
  try{
   Object.assign(actual,patch);changeFinish(actual,finish.value);persistVideoRoomMatch();
   if(!videoRoomIsLive){
    const saved=JSON.parse(localStorage.getItem('handball_db')||'null')?.matches?.find(m=>String(m.id)===String(stored.id))?.events?.find(x=>x.id===actual.id);
    if(!saved||JSON.stringify(saved.shotPoint??null)!==JSON.stringify(patch.shotPoint)||JSON.stringify(saved.shotStartPoint??null)!==JSON.stringify(patch.shotStartPoint)||(saved.shotTechnique||'')!==patch.shotTechnique||saved.shotFinish!==actual.shotFinish||saved.detailsFrom!==actual.detailsFrom)throw Error('A helyi mentés visszaellenőrzése sikertelen.');
   }
  }catch(err){
   for(const k of ['shotPoint','shotStartPoint','shotTechnique','shotFinish','detailsFrom','shotZone','shotWing']){if(Object.prototype.hasOwnProperty.call(old,k))actual[k]=old[k];else delete actual[k];}
   feedback.textContent='Mentési hiba: '+(err?.message||err);return;
  }
  r.savedMessage=valid(actual.shotPoint)?'Pontos lövéshely helyben mentve':isSeven(actual)?'7 méteres jelölés helyben mentve':'Módosítás helyben mentve (pontos hely nincs megadva)';
  const st=$('room-video-save-status');if(st)st.textContent=r.savedMessage+' · felhőszinkron a szokásos módon';
  renderVideoEvents();
  if(next&&i!==undefined){r.index=i;drawReview();}else closeReview();
 }
 const prev=button('← Előző',()=>{const i=nextIndex(r,-1);if(i!==undefined){r.index=i;drawReview();}});prev.disabled=nextIndex(r,-1)===undefined;
 const next=button('Kihagyás / következő →',()=>{const i=nextIndex(r,1);if(i!==undefined){r.index=i;drawReview();}else closeReview();});
 bar.append(button('Jelenet lejátszása',()=>jump()),prev,next,button('Mentés',()=>save(false)),button('Mentés és következő',()=>save(true)),button('Bezárás',closeReview));
 dlg.append(h,sub,filter,missingFilter,progress,finishRow,host,feedback,bar,el('small','ks-precise-muted','A pontos koordináta, kezdőpont és technika menthető; a befejezés csak külön választással módosul. Az eredmény, játékos és időpont változatlan.'));jump(true);
}
// Mutually exclusive shot areas, based on the recorded release point (not player position).
const sectorNames=['Bal szélső terület','Bal félterület','Közép','Jobb félterület','Jobb szélső terület'];
function sector(p){const a=Math.atan2(p.x,p.y)*180/Math.PI;return sectorNames[a<-55?0:a<-20?1:a<=20?2:a<=55?3:4];}
function distanceBand(p){const d=Math.hypot(p.x,p.y);return d<6?'6 m alatt':d<9?'6–9 m':d<=11?'9–11 m':'11 m felett';}
function areaStats(events){
 const all=events.filter(e=>e.group==='shot'),field=all.filter(e=>!isSeven(e)),known=field.filter(e=>valid(e.shotPoint)),sevens=all.filter(isSeven);
 const sectors=new Map(),zones=new Map(),bins=new Map();
 function add(map,key,init,e){let row=map.get(key);if(!row){row={...init,events:[],goals:0,onTarget:0};map.set(key,row);}row.events.push(e);if(e.result==='Gól')row.goals++;if(['Gól','Védés'].includes(e.result))row.onTarget++;}
 for(const e of known){
  const p=e.shotPoint,name=sector(p),range=distanceBand(p),x=Math.min(8,Math.floor(p.x/2)*2),y=Math.min(18,Math.floor(p.y/2)*2);
  add(sectors,name,{name},e);add(zones,name+' · '+range,{name:name+' · '+range},e);add(bins,x+','+y,{x,y},e);
 }
 const sorted=map=>[...map.values()].sort((a,b)=>b.events.length-a.events.length||(a.name||'').localeCompare(b.name||'','hu'));
 return {all,field,known,sevens,missing:field.filter(e=>!valid(e.shotPoint)),sectors:sorted(sectors),zones:sorted(zones),bins:sorted(bins)};
}
function statPanel(host,events,play,matchGroups=[],scope='all'){
 if(!host)return;host.querySelector(':scope > .ks-precise-stats')?.remove();
 const scoped=scope==='all'?events:(matchGroups[Number(scope)]?.events||[]),data=areaStats(scoped);
 const {all,field,known,sevens,missing}=data,techCount=all.filter(e=>techniques.includes(e.shotTechnique)).length;
 const panel=el('section','ks-precise-stats');panel.append(el('h3','','Pontos lövéselemzés'));
 if(matchGroups.length){
  const row=el('label','ks-precise-techrow','Mérkőzés'),select=el('select','ks-precise-technique');
  const opt=el('option','','Összes mérkőzés');opt.value='all';select.append(opt);
  matchGroups.forEach((g,i)=>{const a=areaStats(g.events),opt=el('option','',[g.m.date,g.m.homeName+' – '+g.m.awayName,a.known.length+'/'+a.field.length+' pontos'].join(' · '));opt.value=String(i);select.append(opt);});
  select.value=scope;select.onchange=()=>statPanel(host,events,play,matchGroups,select.value);row.append(select);panel.append(row);
 }
 const coverage=el('div','ks-area-coverage'),pct=field.length?Math.round(100*known.length/field.length):0;
 coverage.append(el('strong','',known.length+' / '+field.length+' mezőnylövés pontos helye ismert ('+pct+'%)'));
 const track=el('div','ks-area-track'),fill=el('div','ks-area-fill');fill.style.width=pct+'%';track.append(fill);coverage.append(track,el('small','ks-precise-muted',all.length+' összes lövés · '+sevens.length+' hetes külön kezelve · '+missing.length+' hiányzó mezőnypont · '+techCount+' technika megadva'));
 if(missing.length)coverage.append(el('p','ks-area-warning','A területi rangsor csak a pontosított mezőnylövéseket mutatja, nem a teljes lövésállományt.'));
 panel.append(coverage);
 if(matchGroups.length){
  const details=el('details','ks-area-matches'),summary=el('summary','','Mérkőzésenkénti pontosítási állapot');details.open=scope==='all';details.append(summary);
  const table=el('table','ks-area-table'),head=el('tr');for(const t of ['Mérkőzés','Pontos / mezőny','Hiányzik','7 m'])head.append(el('th','',t));const thead=el('thead');thead.append(head);table.append(thead);const body=el('tbody');
  matchGroups.forEach((g,i)=>{const a=areaStats(g.events),tr=el('tr'),cell=el('td'),btn=el('button','ks-area-match-link',[g.m.date,g.m.homeName+' – '+g.m.awayName].join(' · '));btn.type='button';btn.onclick=()=>statPanel(host,events,play,matchGroups,String(i));cell.append(btn);tr.append(cell,el('td','',a.known.length+' / '+a.field.length),el('td','',String(a.missing.length)),el('td','',String(a.sevens.length)));body.append(tr);});table.append(body);details.append(table);panel.append(details);
 }
 const layout=el('div','ks-precise-statlayout'),map=el('div','ks-area-map'),svg=pitch(),side=el('div','ks-precise-statdetails');
 map.append(el('h4','','Lövési gyakoriság · 2 × 2 m'),svg);
 const max=Math.max(1,...data.bins.map(b=>b.events.length));
 function bindSvg(node,rows,label){if(!play)return;node.style.cursor='pointer';node.setAttribute('tabindex','0');node.setAttribute('role','button');node.setAttribute('aria-label',label);node.addEventListener('click',()=>play(rows,label));node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();play(rows,label);}});}
 for(const b of data.bins){
  const n=b.events.length,g=svgNode('g',{}),label=n+' lövés · '+b.goals+' gól · 2 × 2 m terület';
  const rect=svgNode('rect',{x:b.x,y:b.y,width:2,height:2,fill:'#c65f15',opacity:.23+.7*n/max,stroke:'#fff','stroke-width':'.035'});
  const t=svgNode('text',{x:b.x+1,y:b.y+1.12,'font-size':'.65','font-weight':'800','text-anchor':'middle',fill:n/max>.62?'#fff':'#512a13','pointer-events':'none'});t.textContent=String(n);
  const title=svgNode('title',{});title.textContent=label;g.append(rect,t,title);bindSvg(g,b.events,label);svg.append(g);
 }
 const dots=svgNode('g',{});dots.style.display='none';
 for(const e of known){const c=svgNode('circle',{cx:e.shotPoint.x,cy:e.shotPoint.y,r:'.16',fill:e.result==='Gól'?'#168043':'#b83746',stroke:'#fff','stroke-width':'.045'});const label=(e.playerName||'Lövés')+' · '+e.result;const t=svgNode('title',{});t.textContent=label;c.append(t);bindSvg(c,[e],label);dots.append(c);}svg.append(dots);
 const points=el('label','ks-precise-techrow'),check=el('input');check.type='checkbox';check.onchange=()=>dots.style.display=check.checked?'':'none';points.append(check,el('span','','Egyedi lövéspontok megjelenítése'));
 map.append(points,el('small','ks-precise-muted','Sötétebb mező = több lövés. A szám a lövések darabszáma. Kattints a mezőre a jelenetekhez.'));
 if(!known.length)map.append(el('p','ks-area-warning','Még nincs pontosított mezőnylövés ebben a kiválasztásban.'));
 function ranking(title,rows){
  const section=el('div','ks-area-ranking');section.append(el('h4','',title));
  if(!rows.length)section.append(el('p','ks-precise-muted','Nincs pontos helyadat.'));
  for(const [i,r] of rows.entries()){
   const n=r.events.length,share=Math.round(100*n/known.length),eff=Math.round(100*r.goals/n);
   const item=el(play?'button':'div','ks-area-rank');if(play){item.type='button';item.onclick=()=>play(r.events,r.name);}
   const head=el('div','ks-area-rank-head');head.append(el('strong','',(i+1)+'. '+r.name),el('b','',n+' lövés'));
   const bar=el('div','ks-area-track'),f=el('div','ks-area-fill');f.style.width=share+'%';bar.append(f);
   item.append(head,bar,el('small','ks-precise-muted',share+'% a pontosított mezőnylövésekből · '+r.goals+'/'+n+' gól ('+eff+'%) · '+r.onTarget+' kaput eltaláló'));section.append(item);
  }side.append(section);
 }
 ranking('Leggyakoribb lövési területek',data.sectors);
 ranking('Terület és távolság együtt',data.zones);
 const ms=known.map(e=>metrics(e.shotPoint,e.shotStartPoint)),avg=k=>ms.length?(ms.reduce((a,m)=>a+m[k],0)/ms.length).toFixed(1):'—';
 const detail=el('details','ks-area-matches');detail.append(el('summary','','További lövési mutatók'));
 detail.append(el('p','','Átlagos távolság: '+avg('distance')+(ms.length?' m':'')),el('p','','Átlagos oldalirányú szög: '+avg('angle')+(ms.length?'°':'')),el('p','','Átlagos kapunyílás: '+avg('goalOpening')+(ms.length?'°':'')));
 function group(title,labels,key,source=field){detail.append(el('h4','',title));for(const label of labels){const list=source.filter(e=>key(e)===label),g=list.filter(e=>e.result==='Gól').length;const row=el(list.length&&play?'button':'div','ks-precise-statline',label+' · '+g+'/'+list.length+(list.length?' ('+Math.round(100*g/list.length)+'%)':''));if(list.length&&play){row.type='button';row.onclick=()=>play(list,title+' · '+label);}detail.append(row);}}
 group('Lövési távolság a kapu közepétől',['6 m alatt','6–9 m','9–11 m','11 m felett','Nincs megadva'],e=>valid(e.shotPoint)?distanceBand(e.shotPoint):'Nincs megadva');
 group('Technika (hetessel együtt)',[...techniques,'Nincs megadva'],e=>techniques.includes(e.shotTechnique)?e.shotTechnique:'Nincs megadva',all);
 group('Mozgásirány',['Befelé','Kifelé','Középen át','Egyenes','Oldalirányú','Helyben','Nincs megadva'],e=>metrics(e.shotPoint,e.shotStartPoint)?.direction||'Nincs megadva');
 layout.append(map,side);panel.append(layout,detail,el('small','ks-precise-muted','A szektorok a kapuközéptől számított oldalirányú szög alapján képződnek (20° és 55° határokkal), nem játékosposztok. A kaput eltaláló lövés itt gól vagy védés. A hetesek és ismeretlen pontok nem kerülnek a területi rangsorba.'));host.append(panel);
}
function career(team,key,gk){
 const events=[],links=new Map(),matchGroups=[];for(const m of db.matches||[]){const side=careerTeamSide(m,team);if(!side)continue;const p=key?careerMatchPlayer(m,side,key):null;if(key&&!p)continue;
 const group={m,p,side,events:[]};
 for(const e of m.events||[]){if(e.group!=='shot')continue;if(gk){if(e.team!==side&&String(e.defendingGk||'')===String(p.num)&&['Gól','Védés'].includes(e.result)){events.push(e);group.events.push(e);links.set(e,{m,p,side});}}else if(e.team===side&&(!key||careerNorm(e.playerName)===key||(!e.playerName&&String(e.playerNum)===String(p.num)))){events.push(e);group.events.push(e);links.set(e,{m,p,side});}}
 matchGroups.push(group);
 }matchGroups.sort((a,b)=>String(b.m.date||'').localeCompare(String(a.m.date||'')));
 statPanel($('career-stat-content'),events,(selected,label)=>{const grouped=new Map();for(const e of selected){const l=links.get(e);if(!l)continue;const x=grouped.get(l.m.id)||{...l,events:[]};x.events.push(e);grouped.set(l.m.id,x);}window.KSStatVideo?.openEventMatches([...grouped.values()],label);},matchGroups);
}
function matchStats(side){const selected=filterPlayerNum,roster=side==='home'?activeMatch.homeRoster:activeMatch.awayRoster,gk=selected!=null&&roster.some(p=>String(p.num)===String(selected)&&p.isGk);
 const events=globalEvents.filter(e=>e.group==='shot'&&eventMatchesStatStrength(e,side)&&(gk?e.team!==side&&String(e.defendingGk)===String(selected)&&['Gól','Védés'].includes(e.result):e.team===side&&(selected==null||String(e.playerNum)===String(selected))));
 const host=$('shot-zone-summary')?.parentElement;statPanel(host,events,(list,label)=>openVideoRoom(activeMatch.id||null,{kind:'player-stat',label,eventIds:list.map(e=>e.id),preRoll:5,side},true));
}
window.KSPreciseShot={reset,clearPoint,payload:()=>payload(state),openReview,closeReview,career,matchStats,metrics,zone,hasPoint:e=>valid(e?.shotPoint)};init();
})();