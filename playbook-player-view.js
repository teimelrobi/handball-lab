/* Playbook 3D preview — read-only perspective renderer, no network or storage. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d);};
// The 2D board has 29 SVG units per metre on BOTH axes (6 m = 174 units).
// Never reposition authored frames: convert their exact existing board coordinates.
const world=p=>[(p.x-300)/29,(p.y-12)/29,0];
let data=null,position=0,playing=false,raf=0,last=0,yaw=0,pitch=0,zoom=1,drag=null,mode='player',selected='a3',total=0;
const duration=f=>clamp(Number(f.duration)||2,.5,15);
function at(t){
 const frames=data.frames;let i=0,rem=t;
 while(i<frames.length-1&&rem>=duration(frames[i])){rem-=duration(frames[i]);i++;}
 const a=frames[i],b=frames[i+1],u=b?clamp(rem/duration(a),0,1):0;
 const players=a.players.map(p=>{
 const q=b?.players.find(v=>v.id===p.id)||p;
 return {...p,...(b?data.interpolate(a,b,p,q,u):{x:p.x,y:p.y})};
 });
 const moving=new Set(b?a.players.filter(p=>{const q=b.players.find(v=>v.id===p.id)||p,timing=(a.timings||[]).find(x=>x.playerId===p.id);return (!timing||u>=timing.start&&u<timing.end)&&Math.hypot(q.x-p.x,q.y-p.y)>.5;}).map(p=>p.id):[]);
 return {players,moving,arrows:a.arrows||[],feints:a.feints||[],screens:a.screens||[],marks:a.coachingMarks||[],note:a.note||'',index:i,u};
}
function stop(){playing=false;if(raf)cancelAnimationFrame(raf);raf=0;last=0;$('pb3-play').textContent='▶ Lejátszás';}
function close(){stop();data=null;drag=null;const d=$('pb3-dialog');if(d.open)d.close();for(const id of ['pb3-title','pb3-note','pb3-info','pb3-player'])$(id).replaceChildren();$('pb3-canvas').getContext('2d').clearRect(0,0,$('pb3-canvas').width,$('pb3-canvas').height);}
function resetCamera(){yaw=0;pitch=0;zoom=1;draw();}
function draw(){
 if(!data)return;
 const cv=$('pb3-canvas'),ctx=cv.getContext('2d'),W=cv.width,H=cv.height;
 const f=at(position),own=f.players.find(p=>p.id===selected)||f.players.find(p=>p.side==='a');
 const p=own?world(own):[0,12,0],ball=f.players.find(v=>v.side==='b');let eye,forward;
 const heading=v=>{const m=f.marks.find(m=>m.kind==='facing'&&m.playerId===v?.id);return m?m.angle*Math.PI/180:(v?.side==='d'||v?.side==='g'?Math.PI:0);};
 const jump=v=>f.marks.some(m=>m.kind==='jump'&&m.playerId===v?.id)?Math.sin(Math.PI*f.u)*.42:0;
 if(mode==='player'||mode==='shoulder'){
  let base=heading(own);if($('pb3-ball-follow').checked&&ball&&Math.hypot(ball.x-own.x,ball.y-own.y)>17){base=Math.atan2(ball.x-own.x,own.y-ball.y);}
  const a=base+yaw,el=clamp(pitch,-.85,.85),height=Number($('pb3-eye').value)||1.68;
  eye=mode==='shoulder'?[p[0]-Math.sin(a)*2.6,p[1]+Math.cos(a)*2.6,height+1.05+jump(own)]:[p[0],p[1],height+jump(own)];
  forward=[Math.sin(a)*Math.cos(el),-Math.cos(a)*Math.cos(el),Math.sin(el)];
 }else{
  const a=.48+yaw,e=clamp(.65+pitch,.25,1.35),r=26/zoom;
  eye=[Math.sin(a)*r*Math.cos(e),8+Math.cos(a)*r*Math.cos(e),r*Math.sin(e)];
  forward=unit(sub([0,8,0],eye));
 }
 const right=unit(cross([0,0,1],forward)),up=cross(forward,right);
 // world x increases toward the attacker's right; near-plane clipping before perspective.
 const camera=v=>{const d=sub(v,eye);return [dot(d,right),dot(d,up),dot(d,forward)];};
 const near=.12, focal=H*(mode!=='overview'?.78*zoom:.91),proj=v=>[W/2+v[0]*focal/v[2],H*.51-v[1]*focal/v[2]];
 const intersect=(a,b)=>{const u=(near-a[2])/(b[2]-a[2]);return a.map((v,i)=>lerp(v,b[i],u));};
 function clipPoly(pts){const out=[];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],ia=a[2]>=near,ib=b[2]>=near;if(ia)out.push(a);if(ia!==ib)out.push(intersect(a,b));}return out;}
 function poly(points,fill,stroke=null,width=1){const vs=clipPoly(points.map(camera));if(vs.length<3)return;ctx.beginPath();vs.forEach((v,i)=>{const q=proj(v);i?ctx.lineTo(...q):ctx.moveTo(...q);});ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
 function line(a,b,color,width=1){let x=camera(a),y=camera(b);if(x[2]<near&&y[2]<near)return;if(x[2]<near)x=intersect(x,y);if(y[2]<near)y=intersect(y,x);ctx.beginPath();ctx.moveTo(...proj(x));ctx.lineTo(...proj(y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();}
 function path(pts,color,width=1,dash=[]){ctx.setLineDash(dash);for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],color,width);ctx.setLineDash([]);}
 function sphere(v,r,color,outline=null){const c=camera(v);if(c[2]<near)return;const q=proj(c),rr=clamp(r*focal/c[2],1,H*1.3);ctx.beginPath();ctx.arc(q[0],q[1],rr,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();if(outline){ctx.strokeStyle=outline;ctx.lineWidth=Math.max(1,rr*.1);ctx.stroke();}}
 function limb(a,b,r,color){const z=camera(a)[2],q=camera(b)[2];if(z<near&&q<near)return;line(a,b,color,clamp(r*2*focal/Math.max(near,(z+q)/2),1,H));sphere(b,r,color);}
 function arc(r,z=.012){const out=[],edge=r>8.5?Math.acos(8.5/r):0;for(let i=0;i<=36;i++){const a=Math.PI-edge-(Math.PI/2-edge)*i/36;out.push([-1.5+r*Math.cos(a),r*Math.sin(a),z]);}out.push([1.5,r,z]);for(let i=1;i<=36;i++){const a=Math.PI/2-(Math.PI/2-edge)*i/36;out.push([1.5+r*Math.cos(a),r*Math.sin(a),z]);}return out;}
 const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#1c3445');bg.addColorStop(.55,'#354e59');bg.addColorStop(1,'#111c24');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 // Arena, court and regulation floor markings.
 poly([[-13,-3,0],[13,-3,0],[13,24,0],[-13,24,0]],'#202c32');
 const walls=[[[ -13,-3,0],[13,-3,0],[13,-3,7],[-13,-3,7]],[[13,-3,0],[13,24,0],[13,24,7],[13,-3,7]],[[13,24,0],[-13,24,0],[-13,24,7],[13,24,7]],[[-13,24,0],[-13,-3,0],[-13,-3,7],[-13,24,7]]];
 for(const wall of walls){poly(wall,'#34434c','#52646b');const a=wall[0],b=wall[1];for(let z=1.5;z<7;z+=1.4)line([a[0],a[1],z],[b[0],b[1],z],'#465760',1);}
 poly([[-10,0,0],[10,0,0],[10,20,0],[-10,20,0]],'#b78b56');
 for(let i=0;i<40;i++){const x=-10+i*.5;poly([[x,0,.002],[x+.48,0,.002],[x+.48,20,.002],[x,20,.002]],i%3===0?'#b98d5c':'#ad8050');}
 poly([...arc(6),[7.5,0,.012],[-7.5,0,.012]],'#416d77');
 path([[-10,0,.02],[10,0,.02],[10,20,.02],[-10,20,.02],[-10,0,.02]],'#fff4dc',2);
 path(arc(6,.024),'#fff4dc',2);path(arc(9,.024),'#fff4dc',2,[7,7]);
 line([-.5,7,.025],[.5,7,.025],'#fff4dc',3);line([-.08,4,.025],[.08,4,.025],'#fff4dc',2);
 // Net and goalposts.
 for(let x=-1.5;x<=1.51;x+=.15)path([[x,-1,0],[x,-.65,2],[x,0,2]],'#a7bdc0',1);
 for(let z=0;z<=2.01;z+=.15)line([-1.5,-1+.35*z/2,z],[1.5,-1+.35*z/2,z],'#a7bdc0',1);
 const goal=[[-1.5,0,0],[-1.5,0,2],[1.5,0,2],[1.5,0,0]];
 for(let i=1;i<goal.length;i++){const a=goal[i-1],b=goal[i];for(let j=0;j<12;j++){const v=t=>a.map((x,k)=>lerp(x,b[k],t));limb(v(j/12),v((j+1)/12),.045,j%2?'#f7f1df':'#cc4e4b');}}
 const colors={a:'#2378c4',d:'#d34c50',g:'#30a776'};
 const skin='#d6ac87',shorts='#142530';
 function athlete(v){
  const [x,y]=world(v),z=0,depth=camera([x,y,.9])[2];if(depth<.18)return;
  const c=colors[v.side]||'#8399a2',facing=v.side==='a'?-1:1;
  const stride=playing&&f.moving.has(v.id)?Math.sin(position*9+v.x)*.15:0;
  const defensive=v.side==='d',keeper=v.side==='g',stance=defensive||keeper?.25:.18;
  const angle=heading(v)-(v.side==='a'?0:Math.PI),lift=jump(v),center=(dx,dy,h)=>[x+dx*Math.cos(angle)-dy*Math.sin(angle),y+dx*Math.sin(angle)+dy*Math.cos(angle),h+lift];
  poly([center(-.32,-.18,.03),center(.32,-.18,.03),center(.32,.23,.03),center(-.32,.23,.03)],'#775d43');
  for(const k of [-1,1]){const hip=center(k*.13,0,.92),knee=center(k*stance,k*stride+(defensive?.12:0),.49),ankle=center(k*stance,k*stride*1.3,.12);limb(hip,knee,.09,shorts);limb(knee,ankle,.065,skin);limb(ankle,center(k*stance,k*stride*1.3+facing*.16,.07),.085,'#e1e9e9');}
  const chest=center(0,0,1.34);limb(center(0,0,.94),chest,.22,c);
  for(const k of [-1,1]){const shoulder=center(k*.24,0,1.37),elbow=center(k*(defensive||keeper?.43:.37),facing*.16,defensive||keeper?1.38:1.12),hand=center(k*(keeper?.60:defensive?.48:.32),facing*.35,keeper?1.85:defensive?1.64:1.22);limb(shoulder,elbow,.075,c);limb(elbow,hand,.055,skin);}
  limb(center(0,0,1.43),center(0,0,1.55),.07,skin);sphere(center(0,0,1.68),.115,skin,'#b88868');
  const label=camera(center(0,0,1.96));if(label[2]>.3&&$('pb3-labels').checked){const q=proj(label);ctx.font='700 '+clamp(280/label[2],13,26)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';const text=v.label||v.id;const w=ctx.measureText(text).width+14;ctx.fillStyle='#102331de';ctx.fillRect(q[0]-w/2,q[1]-13,w,26);ctx.fillStyle='#fff';ctx.fillText(text,q[0],q[1]);}
  const screen=f.screens.find(m=>m.playerId===v.id);
  if(screen&&$('pb3-labels').checked){const a=screen.angle*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a),base=center(dx*.42,dy*.42,1.35),end=center(dx*.64,dy*.64,1.35);line(base,end,'#7ef2cf',3);line([end[0]-.24*dy,end[1]+.24*dx,end[2]],[end[0]+.24*dy,end[1]-.24*dx,end[2]],'#7ef2cf',4);}
  const feint=f.feints.find(m=>m.playerId===v.id);if(feint&&$('pb3-labels').checked){const k=feint.direction==='left'?-1:1;path([center(k*.28,0,1.2),center(k*.46,.12,1.25),center(k*.36,-.09,1.3),center(k*.65,-.25,1.35)],'#ffd15c',3);}
 }
 // Optional tactical paths on the floor; same positions as the 2D board.
 if($('pb3-paths').checked)for(const a of f.arrows){const pts=data.pathPoints(a).map(v=>{const q=world(v);q[2]=a.kind==='shot'?1.5:.04;return q;});path(pts,a.kind==='shot'?'#ff6464':a.kind.includes('pass')?'#ffd15c':'#f5f8fb',2,a.kind.includes('pass')?[7,6]:[]);}
 const items=f.players.filter(v=>v.side!=='b'&&!(mode==='player'&&v.id===own?.id)).map(v=>({v,depth:camera([...world(v).slice(0,2),1])[2]}));
 if(ball){items.push({v:ball,depth:camera([...world(ball).slice(0,2),1])[2]});}
 items.sort((a,b)=>b.depth-a.depth);for(const {v} of items){if(v.side==='b'){const q=world(v);const owner=f.players.find(p=>p.side!=='b'&&Math.hypot(p.x-v.x,p.y-v.y)<=17);q[2]=owner&&f.marks.some(m=>m.kind==='dribble'&&m.playerId===owner.id)?.2+1.05*Math.abs(Math.cos(f.u*Math.PI*4)):1.25;if(mode==='player'&&own&&Math.hypot(v.x-own.x,v.y-own.y)<=17){const look=heading(own)+yaw;q[0]=p[0]+Math.cos(look)*.28+Math.sin(look)*.42;q[1]=p[1]-Math.cos(look)*.42+Math.sin(look)*.28;if(!f.marks.some(m=>m.kind==='dribble'&&m.playerId===own.id))q[2]=1.22;}sphere(q,.095,'#ffcb51','#fef0c1');}else athlete(v);}
 $('pb3-time').value=String(Math.round(total?position/total*1000:0));
 $('pb3-info').textContent=(mode==='player'?(own?.label||'Játékos')+' szemszöge':mode==='shoulder'?(own?.label||'Játékos')+' mögötti nézet':'3D edzői nézet')+' · '+(f.index+1)+' / '+data.frames.length+' lépés · '+position.toFixed(1)+' mp';
 $('pb3-note').textContent=f.note;
}
function tick(t){if(!playing||!data)return;if(!last)last=t;position=Math.min(total,position+(t-last)/1000*(Number($('pb3-speed').value)||1));last=t;draw();if(position>=total){stop();return;}raf=requestAnimationFrame(tick);}
function open(snapshot){
 close();data=snapshot;position=0;total=data.frames.slice(0,-1).reduce((s,f)=>s+duration(f),0);mode='player';selected=snapshot.position||'a3';yaw=0;pitch=0;zoom=1;
 const select=$('pb3-player');select.replaceChildren();for(const p of data.frames[0].players.filter(p=>p.side!=='b')){const opt=document.createElement('option');opt.value=p.id;opt.textContent=(p.side==='d'?'Védő ':p.side==='g'?'Kapus ':'')+(p.label||p.id);select.append(opt);}
 if(!data.frames[0].players.some(p=>p.id===selected))selected=data.frames[0].players.find(p=>p.side!=='b')?.id||'';
 select.value=selected;$('pb3-mode').value=mode;$('pb3-title').textContent=data.title;$('pb3-play').disabled=total<=0;$('pb3-time').disabled=total<=0;$('pb3-dialog').showModal();draw();
}
function bind(){
 const cv=$('pb3-canvas');$('pb3-close').onclick=close;$('pb3-dialog').addEventListener('cancel',e=>{e.preventDefault();close();});
 $('pb3-mode').onchange=()=>{mode=$('pb3-mode').value;resetCamera();};$('pb3-player').onchange=()=>{selected=$('pb3-player').value;mode='player';$('pb3-mode').value=mode;resetCamera();};
 $('pb3-play').onclick=()=>{if(!data||total<=0)return;if(playing){stop();return;}if(position>=total)position=0;playing=true;last=0;$('pb3-play').textContent='Ⅱ Szünet';raf=requestAnimationFrame(tick);};
 $('pb3-time').oninput=()=>{stop();position=Number($('pb3-time').value)/1000*total;draw();};$('pb3-reset').onclick=()=>{stop();position=0;resetCamera();};$('pb3-camera-reset').onclick=resetCamera;$('pb3-labels').onchange=$('pb3-paths').onchange=$('pb3-ball-follow').onchange=$('pb3-eye').onchange=draw;
 function step(delta){if(!data)return;stop();const times=[0];for(const f of data.frames.slice(0,-1))times.push(times.at(-1)+duration(f));const i=at(position).index;position=times[clamp(i+delta,0,times.length-1)];draw();}
 $('pb3-prev').onclick=()=>step(-1);$('pb3-next').onclick=()=>step(1);
 function look(dx,dy){yaw=((yaw-dx*.006+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;pitch=clamp(pitch+dy*.004,-.85,.85);draw();}
 cv.addEventListener('pointerdown',e=>{if(drag||e.button>0)return;e.preventDefault();cv.focus();cv.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};});
 cv.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null;});
 cv.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),.7,1.5);draw();},{passive:false});
 cv.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home')resetCamera();else look(e.key==='ArrowLeft'?25:e.key==='ArrowRight'?-25:0,e.key==='ArrowUp'?25:e.key==='ArrowDown'?-25:0);});
}
window.kezistatPlayerView={open,close};bind();window.addEventListener('pagehide',close);
})();