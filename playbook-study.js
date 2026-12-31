/* Read-only player and coach preview. Results leave this view only through submit(). */
(()=>{
'use strict';
const positions={a1:'Balszélső',a2:'Balátlövő',a3:'Irányító',a4:'Jobbátlövő',a5:'Jobbszélső',a6:'Beálló',gk:'Kapus',
  d1:'Bal 1-es védő',d2:'Bal 2-es védő',d3:'Bal 3-as védő',d4:'Jobb 3-as védő',d5:'Jobb 2-es védő',d6:'Jobb 1-es védő'};
const $=id=>document.getElementById(id);
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function btn(label,fn,cls=''){
  const b=el('button',label,'pb-button '+cls);
  b.type='button'; b.onclick=fn; return b;
}
function select(items,value,label){
  const s=el('select');s.setAttribute('aria-label',label);
  for(const [id,name] of items)s.add(new Option(name,id));
  if(value!==undefined)s.value=value;
  return s;
}
function field(name,input){
  const f=el('label',name,'pb-field');f.append(input);return f;
}
async function rpc(client,op,args={}){
  const {data,error}=await client.rpc('playbook_classroom',{op,args});
  if(error)throw Error(error.code==='P0001'?error.message:'A művelet nem sikerült. Ellenőrizd a kapcsolatot és frissítsd a listát.');
  return data;
}
const fmt=ts=>new Date(ts).toLocaleString('hu-HU',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const dialog=el('dialog',undefined,'class-dialog study-dialog');
dialog.id='pb-study';dialog.setAttribute('aria-labelledby','study-title');
dialog.innerHTML=`
 <div class="class-wrap">
 <div class="class-top"><div><p class="class-tag" id="study-tag"></p><h2 id="study-title"></h2></div>
 <button type="button" class="pb-button" id="study-close">Bezárás ✕</button></div>
 <div id="study-tools" class="class-toolbar"></div>
 <div class="study-stage">
  <canvas id="study-canvas" width="1200" height="720" aria-label="Taktikai animáció"></canvas>
  <div id="study-kit-tools" hidden>
   <label><input id="study-arrows" type="checkbox" checked> Nyilak</label>
   <span id="study-legend"><span>Futás</span><span>Passz</span><span>Lövés</span></span>
  </div>
  <div class="class-top"><span id="study-step"></span><span id="study-pos"></span></div>
  <input type="range" min="0" max="1000" value="0" id="study-seek" aria-label="Lejátszás időpontja">
  <div id="study-controls" class="class-toolbar">
   <button id="study-prev" class="pb-button" aria-label="Előző lépés">❮</button>
   <button id="study-play" class="pb-button pb-primary">▶︎ Lejátszás</button>
   <button id="study-next" class="pb-button" aria-label="Következő lépés">❯</button>
   <select id="study-speed" aria-label="Lejátszási sebesség"><option value="1">1×</option><option value=".5">0,5×</option><option value=".25">0,25×</option></select>
   <button class="pb-button" id="study-3d">3D a posztomról</button>
  </div>
 </div>
 <div id="study-quiz" class="study-quiz" aria-live="polite"></div>
 <div id="study-guide"><p id="study-note"></p><div id="study-notes"></div></div>
 </div>`;
document.body.append(dialog);
let current=null,raf=0,t=0,last=null,index=0,mode='learn',answers=[],limit=0;
const view=select([['board','Taktikai rajz'],['kit','Mezes animáció']],'board','Nézet');
function settings(){
  return {view:view.value,arrows:$('study-arrows').checked,speed:$('study-speed').value};
}
function setLayout(){
  const kit=mode==='learn'&&view.value==='kit';
  dialog.classList.toggle('study-kit',kit);
  $('study-kit-tools').hidden=!kit;
  $('study-legend').hidden=!$('study-arrows').checked;
  $('study-canvas').setAttribute('aria-label',kit?'Animáció mezes kézilabdázókkal':'Taktikai animáció');
}
view.onchange=$('study-arrows').onchange=()=>{setLayout();draw();};
function stop(){
  cancelAnimationFrame(raf);raf=0;last=null;
  $('study-play').textContent='▶︎ Lejátszás';
}
function close(){
  stop();
  if(!current)return;
  const callback=current.onClose;
  current=null;answers=[];mode='learn';
  window.kezistatPlayerView?.close();
  if(dialog.open)dialog.close();
  for(const id of ['study-tools','study-quiz','study-notes','study-title','study-step','study-pos','study-note'])$(id).replaceChildren();
  $('study-canvas').getContext('2d').clearRect(0,0,1200,720);
  callback?.();
}
function draw(){
  const s=current;
  const r=PBMotion.reviewFrame(s,t);
  index=r.index;
  const frame=mode==='quiz'&&t>=limit?{players:r.frame.players,arrows:[]}:r.frame;
  if(mode==='learn'&&view.value==='kit'){
    PBKit.render($('study-canvas'),s,r,{focus:s.position,arrows:$('study-arrows').checked});
  }else PBMotion.renderExport(frame,'','',t,s.duration,$('study-canvas'),s.position);
  $('study-pos').textContent=positions[s.position]||'';
  $('study-step').textContent=(index+1)+' / '+s.frames.length+' lépés';
  const hint=s.animationOnly&&!s.duration?'A lejátszáshoz adj hozzá még egy lépést a szerkesztőben.':'';
  $('study-note').textContent=mode==='learn'?[r.note,hint].filter(Boolean).join(' · '):'';
  $('study-seek').value=s.duration?t*1000/s.duration:0;
  $('study-prev').disabled=t<=0;
  $('study-next').disabled=index>=s.frames.length-1;
}
function tick(now){
  if(!current)return;
  if(last===null)last=now;
  t=Math.min(limit,t+(now-last)*Number($('study-speed').value)/1000);
  last=now;draw();
  if(t>=limit){
    stop();
    if(mode==='quiz')showQuestion();
  }else raf=requestAnimationFrame(tick);
}
function play(){
  if(raf){stop();return;}
  if(t>=limit)t=0;
  $('study-play').textContent='Ⅱ Szünet';
  raf=requestAnimationFrame(tick);
}
function learn(){
  stop();mode='learn';answers=[];setLayout();
  const s=current;limit=s.duration;t=0;
  for(const id of ['study-tools','study-controls','study-guide','study-seek'])$(id).hidden=false;
  const host=$('study-quiz');host.replaceChildren();
  if(s.questions.length){
    host.append(btn('Taktikai teszt · '+s.questions.length+' kérdés',()=>{answers=[];ask();},'pb-primary'));
  }
  $('study-seek').disabled=$('study-play').disabled=!s.duration;
  draw();
}
function ask(replay=false){
  stop();mode='quiz';setLayout();
  for(const id of ['study-tools','study-controls','study-guide','study-seek'])$(id).hidden=true;
  const q=current.questions[answers.length];
  limit=current.times[q.step];
  t=replay||!answers.length?0:current.times[current.questions[answers.length-1].step];
  const host=$('study-quiz');
  host.replaceChildren(el('p','Figyeld a helyzetet! A döntésnél megáll az animáció.','pb-muted'),
    btn('Ugrás a kérdésre',()=>{stop();t=limit;draw();showQuestion();}),btn('Kilépés a tesztből',learn));
  draw();
  if(t<limit)play();else showQuestion();
  dialog.scrollTop=0;
}
function showQuestion(){
  const s=current,q=s.questions[answers.length],host=$('study-quiz');
  host.replaceChildren(el('p','Kérdés '+(answers.length+1)+' / '+s.questions.length,'class-tag'),el('h3',q.text));
  const options=el('div',undefined,'study-options');
  q.options.forEach((value,i)=>{
    const b=btn(String.fromCharCode(65+i)+'  ·  '+value,()=>{
      if(current!==s||host.querySelector('.study-options')!==options)return;
      answers.push(i);
      if(answers.length===s.questions.length)finish();else ask();
    });
    options.append(b);
  });
  host.append(options);
  if(limit>0)host.append(btn('Helyzet újra',()=>ask(true)));
  host.append(btn('Kilépés a tesztből',learn));
}
async function finish(){
  const s=current,host=$('study-quiz');
  mode='grade';
  host.replaceChildren(el('p','Kiértékelés…'));
  try{
    const out=await s.submit([...answers]);
    if(current!==s)return;
    const percent=Math.round(100*out.score/out.total);
    host.replaceChildren(el('p',s.preview?'PRÓBATESZT · NINCS MENTÉS':'TESZTEREDMÉNY','class-tag'),
      el('h2',out.score+' / '+out.total+' helyes · '+percent+'%'));
    s.questions.forEach((q,i)=>{
      const d=out.details[i],ok=answers[i]===d.correct;
      const card=el('div',undefined,'study-result '+(ok?'good':'wrong'));
      card.append(el('strong',(ok?'✓ ':'✕ ')+q.text),el('p','Válaszod — '+q.options[answers[i]]));
      if(!ok)card.append(el('p','Helyes döntés — '+q.options[d.correct]));
      if(d.explanation)card.append(el('p',d.explanation,'pb-muted'));
      card.append(btn('Vissza a helyzethez',()=>{learn();t=s.times[q.step];draw();dialog.scrollTop=0;}));
      host.append(card);
    });
    host.append(btn('Új próbálkozás',()=>{answers=[];ask();},'pb-primary'),btn('Animáció',learn));
    host.scrollIntoView({block:'start'});
  }catch(e){
    if(current===s)host.replaceChildren(el('p',e.message,'class-msg'),btn('Újraküldés',finish),btn('Vissza',learn));
  }
}
function open(s){
  close();
  if(!s.frames?.length)throw Error('Ehhez a változathoz még nincs animáció.');
  s.times=[0];
  s.frames.slice(0,-1).forEach(f=>s.times.push(s.times.at(-1)+Math.max(.5,f.duration||2)));
  s.duration=s.times.at(-1);current=s;
  $('study-tag').textContent=s.animationOnly?'PLAYBOOK · ANIMÁCIÓ':s.preview?'JÁTÉKOSELŐNÉZET · NINCS MENTÉS':'SAJÁT PLAYBOOK';
  $('study-title').textContent=s.title+' · '+s.name;
  const tools=$('study-tools');
  view.value=s.settings?.view||(s.animationOnly?'kit':'board');
  $('study-arrows').checked=s.settings?.arrows??true;
  tools.append(field('Nézet',view));
  if(s.switcher)tools.append(field('Változat',s.switcher));
  const options=s.frames[0].players.filter(p=>positions[p.id]).map(p=>[p.id,positions[p.id]]);
  if(!options.some(([id])=>id===s.position))s.position=options[0]?.[0]||'';
  const position=select(options,s.position,'Poszt');
  position.onchange=()=>{s.position=position.value;draw();};
  tools.append(field('Kiemelt poszt',position));
  const guide=$('study-notes');
  for(const [label,text] of Object.entries(s.guide||{})){
    if(!text)continue;
    const item=el('div');item.append(el('strong',label),el('p',text));guide.append(item);
  }
  $('study-speed').value=s.settings?.speed||'1';learn();dialog.showModal();dialog.scrollTop=0;
  if(s.animationOnly&&s.duration)play();
}
$('study-close').onclick=close;
dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
$('study-play').onclick=play;
$('study-prev').onclick=()=>{stop();t=current.times[Math.max(0,index-(t>current.times[index]+.001?0:1))];draw();};
$('study-next').onclick=()=>{stop();t=current.times[Math.min(index+1,current.frames.length-1)];draw();};
$('study-seek').oninput=e=>{stop();t=Number(e.target.value)*current.duration/1000;draw();};
$('study-3d').onclick=()=>{
  stop();
  window.kezistatPlayerView.open({frames:current.frames,title:current.title+' · '+current.name,position:current.position,
    interpolate:PBMotion.animatedPosition,pathPoints:PBMotion.pathPoints});
};
window.addEventListener('pagehide',()=>{if(current)current.onClose=null;close();});
window.PBStudy={open,close,positions,el,btn,select,field,rpc,fmt,settings};
})();
