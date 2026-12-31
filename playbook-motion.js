/* One interpolation and court renderer for the editor, exports and student view. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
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
function routePoints(a,p,q){
 const route=activePath(a,p);if(!route||distance(p,q)<.1)return [p,q];
 const pts=pathPoints(route),first=pts[0],last=pts.at(-1);
 // Match the exact authored starting and ending player positions while retaining the curve.
 return pts.map((v,i)=>{const t=i/(pts.length-1);return {x:v.x+(p.x-first.x)*(1-t)+(q.x-last.x)*t,y:v.y+(p.y-first.y)*(1-t)+(q.y-last.y)*t};});
}
function routePosition(a,b,p,q,u){
 const pts=routePoints(a,p,q),t=timedProgress(a,p.id,u);
 return pts.length===2?mix(p,q,t):along(pts,t);
}
function feintDirection(f,id){return (f.feints||[]).find(m=>m&&m.playerId===id)?.direction;}
const markTypes={dribble:'Labdavezetés',jump:'Felugrás',gap:'Területnyitás',switch:'Védőváltás',fake:'Lövőcsel',facing:'Testirány'};
function timedProgress(f,id,u){const t=(f.timings||[]).find(x=>x.playerId===id);return t?clamp((u-t.start)/(t.end-t.start),0,1):u;}
function animationFrame(a,b,u){return {arrows:a.arrows,feints:a.feints||[],screens:a.screens||[],coachingMarks:a.coachingMarks||[],phase:u,players:a.players.map(p=>{const q=b.players.find(x=>x.id===p.id)||p;return {...p,...animatedPosition(a,b,p,q,u)};})};}
function markGeometry(f,m){
 const p=f.players.find(p=>p.id===m.playerId),q=f.players.find(p=>p.id===m.otherId);if(!p)return null;
 const x=p.x,y=p.y,phase=f.phase??0,a=(m.angle||0)*Math.PI/180;
 if((m.kind==='gap'||m.kind==='switch')&&q)return {x:(x+q.x)/2,y:(y+q.y)/2,points:[p,q],label:m.kind==='gap'?'RÉS':'VÁLTÁS',color:m.kind==='gap'?'#65efb0':'#b4e1ff'};
 return {x:x+Math.sin(a)*31,y:y-Math.cos(a)*31,label:({dribble:'LABDA',jump:'UGRÁS',fake:'CSEL',facing:'↑'})[m.kind]||markTypes[m.kind],color:m.kind==='fake'?'#ff8b79':'#ffe078',p,a,phase};
}
function reviewFrame(s,t){
 let remain=clamp(t,0,s.duration),i=0;
 while(i<s.frames.length-1&&remain+1e-8>=Math.max(.5,s.frames[i].duration||2)){remain-=Math.max(.5,s.frames[i].duration||2);i++;}
 const a=s.frames[i],b=s.frames[i+1];return {frame:b?animationFrame(a,b,clamp(remain/Math.max(.5,a.duration||2),0,1)):a,index:i,note:a.note||''};
}
function renderExport(f,title,variantName,elapsed,total,cv=$('pb-export-canvas'),focus=null){
 const c=cv.getContext('2d');const W=cv.width,H=cv.height;c.textAlign='left';c.textBaseline='alphabetic';
 if(focus===null){
 c.fillStyle='#101b24';c.fillRect(0,0,W,H);c.fillStyle='#5be5a8';c.font='700 28px system-ui';c.fillText('KÉZISTAT  /  PLAYBOOK',52,48);
 c.font='800 44px system-ui';c.fillStyle='#f5f7f8';c.fillText(title||'Mozgás',52,105,1430);c.font='500 24px system-ui';c.fillStyle='#a5bdbd';c.fillText(variantName||'Alapváltozat',52,142,1430);
 }
 c.save();const scale=focus!==null?W/600:Math.min((W-170)/600,(H-245)/360);c.translate((W-600*scale)/2,focus!==null?0:166);c.scale(scale,scale);
 const line=(pts,color,width=2,dash=[])=>{if(pts.length<2)return;c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))c.lineTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.lineJoin='round';c.lineCap='round';c.stroke();c.setLineDash([]);};
 const circle=(x,y,r,fill,stroke='#fff',w=1.6)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
 const text=(v,x,y,size,color='#fff')=>{c.font='700 '+size+'px system-ui';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(v,x,y);};
 c.fillStyle='#bd9869';c.fillRect(0,0,600,360);c.fillStyle='#b99467';c.fillRect(10,12,580,337);c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(10,12,580,337);
 const six=new Path2D('M82.5 12 A174 174 0 0 0 256.5 186 H343.5 A174 174 0 0 0 517.5 12');c.fillStyle='#527e87';c.fill(six);c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke(six);
 const nine=new Path2D('M10 97.8 A261 261 0 0 0 256.5 273 H343.5 A261 261 0 0 0 590 97.8');c.setLineDash([9,7]);c.stroke(nine);c.setLineDash([]);
 line([{x:256.5,y:12},{x:256.5,y:3},{x:343.5,y:3},{x:343.5,y:12}],'#fff',5);line([{x:256.5,y:3},{x:343.5,y:3}],'#b84242',4,[11,11]);line([{x:285,y:215},{x:315,y:215}],'#fff',2.5);line([{x:290,y:128},{x:310,y:128}],'#fff',2.5);
 for(const a of f.arrows||[]){const pts=pathPoints(a),color=a.kind==='shot'?'#f45151':isPass(a)?'#f7d15e':'#f5f8fb';line(pts,color,a.kind==='shot'?5:3,isPass(a)?[8,6]:[]);const last=pts.at(-1),prev=pts.at(-2),ang=Math.atan2(last.y-prev.y,last.x-prev.x),l=10;c.beginPath();c.moveTo(last.x,last.y);c.lineTo(last.x-l*Math.cos(ang-.5),last.y-l*Math.sin(ang-.5));c.lineTo(last.x-l*Math.cos(ang+.5),last.y-l*Math.sin(ang+.5));c.closePath();c.fillStyle=color;c.fill();}
 for(const p of [...f.players].sort((a,b)=>Number(a.side==='b')-Number(b.side==='b'))){const col={a:'#176cb5',d:'#c64445',g:'#27a16d',b:'#f9ba3a'}[p.side]||'#fff';if(p.id===focus){circle(p.x,p.y,23,'#0b221c','#75ffbb',3);}
  circle(p.x,p.y,p.side==='b'?7:17,col);if(p.label)text(p.label,p.x,p.y,focus===null?11:(p.label.length>2?13:16));
  const direction=feintDirection(f,p.id);if(direction){const k=direction==='left'?-1:1;line([{x:p.x+k*19,y:p.y+11},{x:p.x+k*26,y:p.y+3},{x:p.x+k*21,y:p.y-3},{x:p.x+k*36,y:p.y-13}],'#ffd15c',3);}
  const m=(f.screens||[]).find(m=>m.playerId===p.id);if(m){c.save();c.translate(p.x,p.y);c.rotate(m.angle*Math.PI/180);line([{x:0,y:-18},{x:0,y:-33}],'#7ef2cf',3.5);line([{x:-13,y:-33},{x:13,y:-33}],'#7ef2cf',3.5);c.restore();}
 }
 for(const m of f.coachingMarks||[]){const g=markGeometry(f,m);if(!g)continue;if(g.points)line(g.points,g.color,m.kind==='gap'?9:3,m.kind==='switch'?[7,5]:[]);if(m.kind==='facing'){line([g.p,{x:g.x,y:g.y}],g.color,3);continue;}if(m.kind==='dribble')circle(g.x,g.y,4+3*Math.abs(Math.sin(g.phase*6*Math.PI)),g.color,null);c.fillStyle='#15232c';c.fillRect(g.x-23,g.y-9,46,18);text(g.label,g.x,g.y,9,g.color);}
 c.restore();if(focus!==null)return;c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle='#a5bdbd';c.font='500 24px system-ui';c.fillText(elapsed.toFixed(1)+' / '+total.toFixed(1)+' mp',52,H-32);c.fillStyle='#32454d';c.fillRect(300,H-48,W-355,12);c.fillStyle='#5be5a8';c.fillRect(300,H-48,(W-355)*clamp(elapsed/Math.max(.01,total),0,1),12);
}

window.PBMotion={clamp,distance,mix,pointsOf,smooth,pathPoints,pathD,setPoints,isPass,isBallPath,boundPlayer,bindArrow,activePath,ballOwner,carryBall,animatedPosition,along,routePoints,routePosition,feintDirection,markTypes,timedProgress,animationFrame,markGeometry,reviewFrame,renderExport};
})();
