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
function eligibleIndices(r){return r.events.map((e,i)=>r.includeSeven||!isSeven(e)?i:-1).filter(i=>i>=0);}
function nextIndex(r,delta){const ids=eligibleIndices(r);return delta>0?ids.find(i=>i>r.index):ids.slice().reverse().find(i=>i<r.index);}
let dlg=null,review=null;
function closeReview(){if(dlg){const old=dlg;dlg=null;review=null;if(old.open)old.close();old.remove();}}
function openReview(id){
 const match=currentVideoMatch;if(!match||match.locked)return alert('A mérkőzés zárolt. A pontosításhoz először oldd fel az archívumban.');
 const events=(id==null?videoEventList():match.events||[]).filter(e=>e.group==='shot'&&(id==null||e.id===id)).slice().sort((a,b)=>a.period-b.period||a.seconds-b.seconds);
 if(!events.length)return alert('Nincs lövés a kiválasztott események között.');
 window.KSStatVideo?.queueStop(true);closeReview();review={match,events,index:0,includeSeven:id!=null||events.every(isSeven),single:id!=null,owner:cloudUser?.id||'local'};
 review.index=eligibleIndices(review)[0];
 dlg=el('dialog','ks-precise-dialog');const ownDialog=dlg;dlg.addEventListener('close',()=>{ownDialog.remove();if(dlg===ownDialog){dlg=null;review=null;}},{once:true});document.body.append(dlg);drawReview();dlg.show();
}
function drawReview(){
 const r=review;if(!r||!dlg)return;
 const ids=eligibleIndices(r),e=r.events[r.index],sevenCount=r.events.filter(isSeven).length;
 dlg.replaceChildren();
 const filter=el('label','ks-precise-seven-filter'),check=el('input');check.type='checkbox';check.checked=r.includeSeven;filter.append(check,el('span','','7 méteresek is ('+sevenCount+')'));
 check.onchange=()=>{r.includeSeven=check.checked;const shown=eligibleIndices(r);if(!shown.includes(r.index))r.index=shown.find(i=>i>=r.index)??shown.at(-1)??0;drawReview();};
 const button=(label,fn)=>{const b=el('button','btn-arch-action',label);b.type='button';b.onclick=fn;return b;};
 if(!ids.length||!e||!ids.includes(r.index)){dlg.append(el('h3','','Lövések pontosítása'),filter,el('p','','Minden kiválasztott lövés már 7 méteresnek van jelölve.'),button('Bezárás',closeReview));return;}
 const data=normalized(e),h=el('h3','','Lövés pontosítása · '+(ids.indexOf(r.index)+1)+' / '+ids.length);
 const sub=el('p','','#'+e.playerNum+' '+(e.playerName||'')+' · '+e.period+'. félidő '+e.time+' · '+e.result+' · '+(e.shotZone||e.detailsFrom||''));
 const progress=el('small','ks-precise-muted',ids.filter(i=>valid(r.events[i].shotPoint)).length+' / '+ids.length+' pontos hely rögzítve'+(!r.includeSeven?' · '+sevenCount+' hetes kihagyva':''));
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
 function jump(quiet=false){const v=$('match-video');if(!v?.getAttribute('src')||v.readyState<1){if(!quiet)alert('Előbb töltsd be a videót a Videószobában.');return;}const direct=typeof e.videoTime==='number'&&Number.isFinite(e.videoTime)?e.videoTime:null;const abs=eventAbsoluteSeconds(e.period,Number(e.seconds)||0);const mapped=officialVideoTimeAtGame(abs,e.period,r.match);const t=direct??mapped;if(t==null||!Number.isFinite(t)){if(!quiet)alert('Nincs mentett vagy szinkronizált videóidőpont ehhez a lövéshez.');return;}v.pause();v.currentTime=Math.max(0,Math.min(v.duration||t,t));}
 function save(next){
  if(currentVideoMatch!==r.match||r.match.locked||r.owner!==(cloudUser?.id||'local'))return alert('A mérkőzés vagy a fiók megváltozott.');
  const actual=(r.match.events||[]).find(x=>x.id===e.id);if(!actual)return alert('Az esemény már nem található.');
  Object.assign(actual,payload(data));changeFinish(actual,finish.value);persistVideoRoomMatch();renderVideoEvents();
  const i=nextIndex(r,1);if(next&&i!==undefined){r.index=i;drawReview();}else closeReview();
 }
 const prev=button('← Előző',()=>{const i=nextIndex(r,-1);if(i!==undefined){r.index=i;drawReview();}});prev.disabled=nextIndex(r,-1)===undefined;
 const next=button('Kihagyás / következő →',()=>{const i=nextIndex(r,1);if(i!==undefined){r.index=i;drawReview();}else closeReview();});
 bar.append(button('Ugrás a videón',()=>jump()),prev,next,button('Mentés',()=>save(false)),button('Mentés és következő',()=>save(true)),button('Bezárás',closeReview));
 dlg.append(h,sub,filter,progress,finishRow,host,bar,el('small','ks-precise-muted','A pontos koordináta, kezdőpont és technika menthető; a befejezés csak külön választással módosul. Az eredmény, játékos és időpont változatlan.'));jump(true);
}
function statPanel(host,events,play){
 if(!host)return;host.querySelector(':scope > .ks-precise-stats')?.remove();
 const all=events.filter(e=>e.group==='shot'),known=all.filter(e=>valid(e.shotPoint)),techCount=all.filter(e=>techniques.includes(e.shotTechnique)).length;
 const panel=el('section','ks-precise-stats');panel.append(el('h3','','Pontos lövéselemzés'),el('p','ks-precise-muted',known.length+' / '+all.length+' lövés pontos helye ismert · '+techCount+' technika megadva'));
 const layout=el('div','ks-precise-statlayout'),svg=pitch(),side=el('div','ks-precise-statdetails');
 // Count grid: shaded 1m x 1m cells and individual shot markers.
 const bins=new Map();for(const e of known){const x=Math.min(9,Math.floor(e.shotPoint.x)),y=Math.min(19,Math.floor(e.shotPoint.y)),k=x+','+y;const b=bins.get(k)||{x,y,n:0};b.n++;bins.set(k,b);}
 const max=Math.max(1,...Array.from(bins.values()).map(b=>b.n));
 for(const b of bins.values())svg.append(svgNode('rect',{x:b.x,y:b.y,width:1,height:1,fill:'#db8a34',opacity:.12+.40*b.n/max}));
 for(const e of known){const circle=svgNode('circle',{cx:e.shotPoint.x,cy:e.shotPoint.y,r:'.17',fill:e.result==='Gól'?'#168043':'#b83746',stroke:'#fff','stroke-width':'.04'});const title=svgNode('title',{});title.textContent=(e.playerName||'')+' · '+e.result+' · '+metrics(e.shotPoint,e.shotStartPoint).distance+' m';circle.append(title);if(play){circle.style.cursor='pointer';circle.setAttribute('tabindex','0');circle.setAttribute('role','button');circle.setAttribute('aria-label',title.textContent);circle.addEventListener('click',()=>play([e],'Pontos lövés'));circle.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();play([e],'Pontos lövés');}});}svg.append(circle);}
 const ms=known.map(e=>metrics(e.shotPoint,e.shotStartPoint)),avg=k=>ms.length?(ms.reduce((a,m)=>a+m[k],0)/ms.length).toFixed(1):'—';
 side.append(el('p','','Átlagos távolság: '+avg('distance')+(ms.length?' m':'')),el('p','','Átlagos oldalirányú szög: '+avg('angle')+(ms.length?'°':'')),el('p','','Átlagos kapunyílás: '+avg('goalOpening')+(ms.length?'°':'')));
 function group(title,labels,key){side.append(el('h4','',title));for(const label of labels){const list=all.filter(e=>key(e)===label),g=list.filter(e=>e.result==='Gól').length;const row=el(list.length&&play?'button':'div','ks-precise-statline',label+' · '+g+'/'+list.length+(list.length?' ('+Math.round(100*g/list.length)+'%)':''));if(list.length&&play){row.type='button';row.onclick=()=>play(list,title+' · '+label);}side.append(row);}}
 group('Lövési távolság',['6 m alatt','6–9 m','9–11 m','11 m felett','Nincs megadva'],e=>{const d=metrics(e.shotPoint,e.shotStartPoint)?.distance;return d==null?'Nincs megadva':d<6?'6 m alatt':d<9?'6–9 m':d<=11?'9–11 m':'11 m felett';});
 group('Technika',[...techniques,'Nincs megadva'],e=>techniques.includes(e.shotTechnique)?e.shotTechnique:'Nincs megadva');
 group('Mozgásirány',['Befelé','Kifelé','Középen át','Egyenes','Oldalirányú','Helyben','Nincs megadva'],e=>metrics(e.shotPoint,e.shotStartPoint)?.direction||'Nincs megadva');
 layout.append(svg,side);panel.append(layout,el('small','ks-precise-muted','Zöld pont: gól · piros pont: egyéb lövés. A hőtérkép csak a pontosított lövéseket tartalmazza.'));host.append(panel);
}
function career(team,key,gk){
 const events=[],links=new Map();for(const m of db.matches||[]){const side=careerTeamSide(m,team);if(!side)continue;const p=key?careerMatchPlayer(m,side,key):null;if(key&&!p)continue;
 for(const e of m.events||[]){if(e.group!=='shot')continue;if(gk){if(e.team!==side&&String(e.defendingGk||'')===String(p.num)&&['Gól','Védés'].includes(e.result)){events.push(e);links.set(e,{m,p,side});}}else if(e.team===side&&(!key||careerNorm(e.playerName)===key||(!e.playerName&&String(e.playerNum)===String(p.num)))){events.push(e);links.set(e,{m,p,side});}}
 }statPanel($('career-stat-content'),events,(selected,label)=>{const grouped=new Map();for(const e of selected){const l=links.get(e);if(!l)continue;const x=grouped.get(l.m.id)||{...l,events:[]};x.events.push(e);grouped.set(l.m.id,x);}window.KSStatVideo?.openEventMatches([...grouped.values()],label);});
}
function matchStats(side){const selected=filterPlayerNum,roster=side==='home'?activeMatch.homeRoster:activeMatch.awayRoster,gk=selected!=null&&roster.some(p=>String(p.num)===String(selected)&&p.isGk);
 const events=globalEvents.filter(e=>e.group==='shot'&&eventMatchesStatStrength(e,side)&&(gk?e.team!==side&&String(e.defendingGk)===String(selected)&&['Gól','Védés'].includes(e.result):e.team===side&&(selected==null||String(e.playerNum)===String(selected))));
 const host=$('shot-zone-summary')?.parentElement;statPanel(host,events,(list,label)=>openVideoRoom(activeMatch.id||null,{kind:'player-stat',label,eventIds:list.map(e=>e.id),preRoll:5,side},true));
}
window.KSPreciseShot={reset,clearPoint,payload:()=>payload(state),openReview,closeReview,career,matchStats,metrics,zone};init();
})();