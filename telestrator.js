/* KéziStat Telestrator. Coordinates are normalized to the actual video picture. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const video=$('clip-video'),canvas=$('ks-teles-canvas'),wrap=$('ks-teles-wrap'),panel=$('ks-teles-panel');
const arr=x=>Array.isArray(x)?x.filter(Boolean):[];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const modes={arrow:'Nyíl',line:'Vonal',pen:'Szabadkézi',circle:'Karika',highlight:'Kiemelés',area:'Terület',text:'Szöveg'};
const cleanColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#ffdc51';
function validShape(s){return s&&Object.hasOwn(modes,s.mode)&&Array.isArray(s.points)&&s.points.length>0&&s.points.every(p=>p&&finite(p.x)&&finite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);}
function sanitize(s){return {mode:s.mode,color:cleanColor(s.color),points:s.points.slice(0,400).map(p=>({x:p.x,y:p.y})),text:String(s.text||'').slice(0,100)};}
function moments(clip){return arr(clip?.telestrationV1).filter(m=>finite(m.time)&&finite(m.duration)&&m.duration>0&&arr(m.shapes).some(validShape)).slice(0,20).map(m=>({id:String(m.id||''),time:m.time,duration:m.duration,aspect:finite(m.aspect)?clamp(m.aspect,.35,4):16/9,shapes:arr(m.shapes).filter(validShape).slice(0,40).map(sanitize)})).sort((a,b)=>a.time-b.time);}
function intervals(clip){return moments(clip).map(m=>({...m,from:Math.max(0,m.time-clip.start),to:Math.min(clip.end-clip.start,m.time+m.duration-clip.start)})).filter(m=>m.to>m.from);}
function draw(ctx,shape,w,h){
 if(!validShape(shape))return;
 const pts=shape.points.map(p=>({x:p.x*w,y:p.y*h})),a=pts[0],b=pts[pts.length-1],unit=Math.min(w,h);
 const color=cleanColor(shape.color),lw=Math.max(2,unit*.006);
 ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=lw;ctx.lineJoin='round';ctx.lineCap='round';
 if(shape.mode==='text'){
  const size=Math.max(14,unit*.042);ctx.font='bold '+size+'px Arial,sans-serif';ctx.textBaseline='top';const text=String(shape.text||'').slice(0,100),maxW=Math.max(10,w-a.x-6);
  if(text){ctx.fillStyle='rgba(12,27,42,.82)';ctx.fillRect(a.x-4,a.y-4,Math.min(ctx.measureText(text).width,maxW)+8,size*1.25);ctx.fillStyle=color;ctx.fillText(text,a.x,a.y,maxW);}
 }else{
  ctx.beginPath();
  if(shape.mode==='circle'||shape.mode==='highlight'){ctx.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.max(1,Math.abs(b.x-a.x)/2),Math.max(1,Math.abs(b.y-a.y)/2),0,0,Math.PI*2);if(shape.mode==='highlight'){ctx.globalAlpha=.25;ctx.fill();ctx.globalAlpha=1;}}
  else if(shape.mode==='area'){ctx.rect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(b.x-a.x),Math.abs(b.y-a.y));ctx.globalAlpha=.19;ctx.fill();ctx.globalAlpha=1;}
  else{ctx.moveTo(a.x,a.y);pts.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));}
  ctx.stroke();
  if(shape.mode==='arrow'&&pts.length>1){const ang=Math.atan2(b.y-a.y,b.x-a.x),len=Math.min(unit*.043,Math.hypot(b.x-a.x,b.y-a.y)*.45);ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(ang-.53),b.y-len*Math.sin(ang-.53));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(ang+.53),b.y-len*Math.sin(ang+.53));ctx.stroke();}
 }ctx.restore();
}
let sceneId=null,projectId=null,mode='',draft=[],current=null,anchor=null,editingId=null,pointer=null;
const scene=()=>projectId===clipProjectId?clipClips.find(c=>String(c.id)===sceneId):null;
const status=x=>{$('ks-teles-status').textContent=x;};
function layout(){
 if(!video.videoWidth||!video.videoHeight){canvas.style.visibility='hidden';return false;}
 const vr=video.getBoundingClientRect(),wr=wrap.getBoundingClientRect();if(!vr.width||!vr.height)return false;
 const scale=Math.min(vr.width/video.videoWidth,vr.height/video.videoHeight),w=video.videoWidth*scale,h=video.videoHeight*scale;
 canvas.style.visibility='visible';canvas.style.left=(vr.left-wr.left+(vr.width-w)/2)+'px';canvas.style.top=(vr.top-wr.top+(vr.height-h)/2)+'px';canvas.style.width=w+'px';canvas.style.height=h+'px';const dpr=Math.min(2,window.devicePixelRatio||1),cw=Math.max(1,Math.round(w*dpr)),ch=Math.max(1,Math.round(h*dpr));
 if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}return true;
}
function render(){
 if(!layout())return;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);const c=scene();if(!c)return;
 const time=video.currentTime;
 if($('ks-teles-preview').checked&&time>=c.start&&time<c.end)for(const m of moments(c)){if(m.id!==editingId&&time>=m.time&&time<m.time+m.duration)for(const s of m.shapes)draw(ctx,s,canvas.width,canvas.height);}
 if(anchor!==null&&Math.abs(time-anchor)<.25){for(const s of draft)draw(ctx,s,canvas.width,canvas.height);if(current)draw(ctx,current,canvas.width,canvas.height);}
}
function setMode(m){
 const c=scene();if(m&&(!c||!video.videoWidth||c.sharedDriveId||clipExportBusy)){status(c?.sharedDriveId?'A megosztott jelenet rajzai csak a videólink visszavonása után szerkeszthetők.':'Először nyisd meg a jelenetet és töltsd be a videót.');return;}
 mode=m;canvas.style.pointerEvents=mode?'auto':'none';if(mode)video.pause();
 for(const b of panel.querySelectorAll('[data-teles-mode]'))b.setAttribute('aria-pressed',String(b.dataset.telesMode===mode));
 status(mode?'Rajzolás: '+modes[mode]+' · a videó megállítva.':'Lejátszási mód');render();
}
function resetDraft(){draft=[];current=null;anchor=null;editingId=null;pointer=null;render();}
function reset(){sceneId=null;projectId=null;setMode('');resetDraft();panel.hidden=true;render();}
function confirmDraft(){return !draft.length||confirm('A még nem mentett rajz elvész. Folytatod?');}
function choose(c,edit=false,seek=false){
 if(!c||!confirmDraft())return false;
 sceneId=String(c.id);projectId=clipProjectId;resetDraft();panel.hidden=false;
 $('ks-teles-title').textContent=(c.category||'Jelenet')+' · '+formatTime(c.start)+'–'+formatTime(c.end);
 $('ks-teles-duration').value='3';setMode('');
 if(seek&&video.videoWidth){video.pause();video.currentTime=c.start;}
 if(edit){if(!video.videoWidth)status('Előbb töltsd be a mérkőzés videóját.');else if(c.sharedDriveId)status('A szerkesztéshez előbb vond vissza a meglévő videólinket.');else setMode('arrow');wrap.scrollIntoView({block:'start',behavior:'smooth'});}
 renderList();render();return true;
}
function point(e){const r=canvas.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};}
function down(e){
 const c=scene();if(!mode||!c||c.sharedDriveId||clipExportBusy||!video.videoWidth||pointer!==null)return;
 if(video.currentTime<c.start-.05||video.currentTime>=c.end){status('A jeleneten belüli időpontra állj.');return;}
 if(anchor!==null&&Math.abs(video.currentTime-anchor)>=.25){status('A vázlat másik időponthoz tartozik. Mentsd vagy töröld, mielőtt új rajzot kezdesz.');return;}
 if(draft.length>=40){status('Egy taktikai pillanatban legfeljebb 40 jelölés lehet.');return;}
 e.preventDefault();video.pause();if(anchor===null)anchor=Math.max(c.start,video.currentTime);
 const p=point(e),text=$('ks-teles-text').value.trim();
 if(mode==='text'&&!text){status('Írd be a feliratot a szövegmezőbe, majd kattints a videóra.');if(!draft.length)anchor=null;return;}
 current={mode,color:$('ks-teles-color').value,points:[p,p],text};
 if(mode==='text'){draft.push(current);current=null;render();return;}
 pointer=e.pointerId;canvas.setPointerCapture(pointer);render();
}
function move(e){if(pointer!==e.pointerId||!current)return;e.preventDefault();const p=point(e);if(current.mode==='pen'){if(current.points.length<400)current.points.push(p);}else current.points[1]=p;render();}
function up(e,cancel=false){if(pointer!==e.pointerId)return;if(current&&!cancel)draft.push(current);current=null;pointer=null;if(!draft.length)anchor=null;render();}
canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',e=>up(e));canvas.addEventListener('pointercancel',e=>up(e,true));canvas.addEventListener('lostpointercapture',e=>up(e,true));
function persist(c,items){if(!c||c.sharedDriveId||clipExportBusy)return false;c.telestrationV1=items;clipSave();clipProjectCache=clipMergeCurrentLocalProject(clipProjectCache);clipRenderList();renderList();return true;}
function save(){
 const c=scene();if(!c||!draft.length||anchor===null)return status('Előbb készíts egy jelölést.');
 const duration=Math.min(15,Number($('ks-teles-duration').value),c.end-anchor);
 if(!finite(duration)||duration<.05)return status('A megjelenítési idő nem lehet nulla.');if(c.sharedDriveId||clipExportBusy)return status('Most nem módosítható a jelenet.');
 const items=moments(c).filter(m=>m.id!==editingId);if(items.length>=20)return status('Jelenetenként legfeljebb 20 taktikai pillanat menthető.');
 items.push({id:editingId||('t_'+Date.now()+'_'+Math.random().toString(36).slice(2,8)),time:anchor,duration,aspect:video.videoWidth/video.videoHeight,shapes:draft.map(sanitize)});
 if(persist(c,items.sort((a,b)=>a.time-b.time))){resetDraft();setMode('');status('Taktikai pillanat elmentve. Lejátszáskor és MP4-exportban megjelenik.');render();}
}
function b(label,fn){const x=document.createElement('button');x.type='button';x.className='ks-teles-btn';x.textContent=label;x.onclick=fn;return x;}
function renderList(){
 const host=$('ks-teles-moments');host.replaceChildren();const c=scene();if(!c)return;
 for(const m of moments(c)){
  const row=document.createElement('div');row.className='ks-teles-moment';const text=document.createElement('span');text.textContent=formatTime(m.time)+' · '+m.duration.toFixed(1)+' mp · '+m.shapes.length+' jelölés';row.append(text);
  row.append(b('Megnézés',()=>{if(!confirmDraft())return;resetDraft();setMode('');video.pause();video.currentTime=m.time;$('ks-teles-preview').checked=true;render();}),
  b('Szerkesztés',()=>{if(c.sharedDriveId||clipExportBusy)return status('A jelenet most nem szerkeszthető.');if(!video.videoWidth||!confirmDraft())return;video.pause();const time=clamp(m.time,c.start,Math.max(c.start,c.end-.01));video.currentTime=time;resetDraft();anchor=time;draft=m.shapes.map(sanitize);editingId=m.id;$('ks-teles-duration').value=String(m.duration);setMode('arrow');render();}),
  b('Törlés',()=>{if(c.sharedDriveId||clipExportBusy)return status('A jelenet most nem szerkeszthető.');if(confirm('Törlöd ezt a taktikai pillanatot?')){if(editingId===m.id)resetDraft();persist(c,moments(c).filter(x=>x.id!==m.id));render();}}));host.append(row);
 }
 if(!host.children.length){const p=document.createElement('p');p.textContent='Még nincs mentett taktikai pillanat.';host.append(p);}
}
function saveFrame(){
 if(!video.videoWidth)return status('Először tölts be videót.');
 video.pause();const out=document.createElement('canvas');out.width=video.videoWidth;out.height=video.videoHeight;const ctx=out.getContext('2d');try{ctx.drawImage(video,0,0);render();ctx.drawImage(canvas,0,0,out.width,out.height);out.toBlob(blob=>{if(blob)clipDownload(blob,'kezistat-taktika-'+Math.round(video.currentTime*10)/10+'s.png');else status('Nem sikerült a képet elkészíteni.');},'image/png');}catch(e){status('Állóképmentési hiba: '+e.message);}
}
panel.querySelectorAll('[data-teles-mode]').forEach(x=>x.onclick=()=>setMode(mode===x.dataset.telesMode?'':x.dataset.telesMode));
$('ks-teles-play-mode').onclick=()=>setMode('');$('ks-teles-save').onclick=save;$('ks-teles-undo').onclick=()=>{draft.pop();if(!draft.length&&!editingId)anchor=null;render();};$('ks-teles-clear').onclick=()=>{resetDraft();status('Vázlat törölve. A mentett pillanatok megmaradtak.');};$('ks-teles-preview').onchange=render;$('ks-teles-frame').onclick=saveFrame;
video.addEventListener('timeupdate',render);video.addEventListener('seeked',render);video.addEventListener('loadedmetadata',render);video.addEventListener('emptied',render);video.addEventListener('play',()=>{if(mode)setMode('');});
if(window.ResizeObserver)new ResizeObserver(render).observe(wrap);window.addEventListener('resize',render);
async function writePng(ff,m,name){
 const c=document.createElement('canvas');c.width=1280;c.height=Math.max(320,Math.round(1280/m.aspect));if(c.height>1920){c.height=1920;c.width=Math.round(c.height*m.aspect);}
 const ctx=c.getContext('2d');for(const s of m.shapes)draw(ctx,s,c.width,c.height);
 const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('A taktikai rajz nem renderelhető.')),'image/png'));await ff.writeFile(name,new Uint8Array(await blob.arrayBuffer()));
}
function graphFor(items,firstIndex=1,startLabel='0:v:0'){
 const graph=[];let last=startLabel;items.forEach((m,i)=>{
 const n=firstIndex+i;graph.push('['+n+':v:0]format=rgba[ksol'+i+']','[ksol'+i+']['+last+']scale2ref=w=iw:h=ih[kss'+i+'][ksb'+i+']',"[ksb"+i+"][kss"+i+"]overlay=0:0:enable='gte(t,"+m.from.toFixed(4)+")*lt(t,"+m.to.toFixed(4)+")':format=auto[ksv"+i+"]");last='ksv'+i;});return {graph,last};
}
window.kezistatTelestrator={choose,reset,intervals,writePng,graphFor,hasDraft:()=>draft.length>0,count:c=>moments(c).length,active:()=>!!mode,confirmDraft};
})();