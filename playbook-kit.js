/* Animated shirt view. Coordinates, curved routes and clocks come from PBMotion. */
(()=>{
'use strict';
const M=window.PBMotion;
const {clamp,distance,along,routePoints,timedProgress,activePath,ballOwner}=M;
const PI=Math.PI, ink='#111926', gold='#ffc34e', ice='#f4fbff', coral='#ff766e', pass='#78e8ff';
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const length=pts=>pts.slice(1).reduce((sum,p,i)=>sum+distance(pts[i],p),0);

// One camera for the markings, players' feet and trails. The keeper stands on
// the same 29-units-per-metre board as the outfield players.
function project(p){
  const k=1/(1-(p.y-12)*.00057);
  return {x:600+(p.x-300)*1.57*k,y:124+(p.y-12)*1.305*k,k};
}
function ellipse(c,x,y,rx,ry,fill,edge,width=1.5){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*PI);
  paint(c,fill,edge,width);
}
function paint(c,fill,edge,width){
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
}
function path(c,coords,fill,edge,width=1.7){
  c.beginPath();c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  if(fill)c.closePath();paint(c,fill,edge,width);
}
function gradient(c,x1,y1,x2,y2,colors){
  const g=c.createLinearGradient(x1,y1,x2,y2);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  return g;
}
function court(c){
  c.lineCap=c.lineJoin='round';
  c.fillStyle=gradient(c,0,0,0,720,['#0c1423','#182536','#0f1929']);c.fillRect(0,0,1200,720);
  const pts=points=>points.flatMap(([x,y])=>{const p=project({x,y});return [p.x,p.y];});
  const rect=(l,t,r,b)=>pts([[l,t],[r,t],[r,b],[l,b]]);
  const line=(coords,w=2)=>path(c,pts(coords),null,'#f3f6ffd4',w);
  const zone=r=>{
    const a=Math.asin(Math.min(1,246.5/r));
    const quarter=Array.from({length:51},(_,i)=>[256.5-r*Math.sin(a*i/50),12+r*Math.cos(a*i/50)]);
    return [...quarter.slice().reverse(),...quarter.map(([x,y])=>[600-x,y])];
  };
  path(c,rect(-9,-16,609,392),'#233044');
  const g=c.createRadialGradient(590,380,55,600,432,650);
  g.addColorStop(0,'#46546b');g.addColorStop(.83,'#2b374d');g.addColorStop(1,'#243043');
  path(c,rect(10,12,590,349),g);
  for(let i=0;i<580;i+=40)path(c,rect(10+i,12,30+i,349),'#ffffff03');
  path(c,pts(zone(174)),gradient(c,0,120,0,380,['#756c5b','#5b584f']));
  line(zone(174),3);c.setLineDash([14,11]);line(zone(261),2.6);c.setLineDash([]);
  line([[285.5,215],[314.5,215]],3);line([[297.8,128],[302.2,128]],3.5);
  path(c,rect(10,12,590,349),null,'#f4f8ffdb',3);
  const L=project({x:256.5,y:12}).x,R=1200-L;
  path(c,[L-14,124,L,88,R+7,88,R+26,124],'#0a14284f');
  path(c,[L,124,L,39,L+6,21,R-6,21,R,39,R,124],'#0a1525');
  for(let i=0;i<=18;i++){
    const x=mix(L+6,R-6,i/18),dx=mix(L,R,i/18);
    path(c,[dx,39,x,22,x,93,dx,124],null,'#8796aa92',1);
  }
  for(let j=0;j<=10;j++)path(c,[L+6,22+j*7.1,R-6,22+j*7.1],null,'#8796aa92',1);
  for(const x of [L,R])for(let i=0;i<8;i++)
    path(c,[x,39+10.5*i,x+(x===L?6:-6),22+9*i],null,'#8796aa92',1);
  const posts=[L,124,L,39,R,39,R,124];
  path(c,posts,null,ink,12);path(c,posts,null,'#fcfcff',9);
  c.save();c.lineCap='butt';c.setLineDash([17,17]);c.lineDashOffset=5;
  path(c,posts,null,'#e54444',9);c.restore();
  path(c,[L-2,122,L-2,36,R+2,36],null,'#ffffff72',1.8);
}
let surface;
function background(c){
  if(!surface){
    surface=document.createElement('canvas');surface.width=1800;surface.height=1080;
    const ctx=surface.getContext('2d');ctx.scale(1.5,1.5);court(ctx);
  }
  c.drawImage(surface,0,0,1200,720);
}

// Keep only the length already travelled, with space for the highlight ring.
function prefix(pts,n){
  const line=[pts[0]];
  for(let i=1;i<pts.length&&n>0;i++){
    const d=distance(pts[i-1],pts[i]);
    if(d>0)line.push(d<=n?pts[i]:M.mix(pts[i-1],pts[i],n/d));
    n-=d;
  }
  return line;
}
function arrow(c,pts,color,kind,opacity=1){
  if(pts.length<2||length(pts)<11)return;
  const tip=pts.at(-1),prev=pts.at(-2),angle=Math.atan2(tip.y-prev.y,tip.x-prev.x);
  const dashed=M.isPass({kind}),w=dashed?4:kind==='shot'?7:5.5;
  const head=clamp(length(pts)*.34,8,dashed?16:21);
  const line=prefix(pts,length(pts)-head*.68).flatMap(p=>[p.x,p.y]);
  c.save();c.globalAlpha*=opacity;
  if(dashed)c.setLineDash([13,11]);
  path(c,line,null,'#08101da6',w+5);path(c,line,null,color+'39',w+10);
  path(c,line,null,color,w);c.setLineDash([]);
  c.translate(tip.x,tip.y);c.rotate(angle);
  path(c,[0,0,-head,head*.57,-head*.79,0,-head,-head*.57],color,ink+'55',1);
  c.restore();
}
function routeColor(kind,player,focus){
  if(kind==='shot')return coral;
  if(M.isPass({kind}))return pass;
  if(player?.side==='d'||player?.side==='g')return coral;
  return !focus||player?.id===focus?gold:ice;
}
function trail(c,r){
  const pts=r.air?.line||r.points.map(project),d=length(pts);
  if(d<11)return;
  if(r.progress===null||r.progress===0){
    arrow(c,pts,r.color,r.kind,r.progress===null?1:.86);
    return;
  }
  // Projective distance is not linear in the camera's depth. Split the
  // ground path first so the tip stays attached to the runner on bends.
  const part=r.air?.traveled||prefix(r.points,length(r.points)*r.progress).map(project);
  if(part.length<2)return;
  const n=length(part),gap=M.isBallPath(r)?14:Math.min(31*part.at(-1).k,n*.32);
  if(r.progress<1&&d-n>22)arrow(c,pts,r.color,r.kind,.23+.63*Math.max(0,1-r.progress*7));
  arrow(c,prefix(part,n-gap),r.color,r.kind);
}

const kits={
  a:{light:'#ffe28c',base:'#ffbd39',shade:'#c97914',trim:'#182238',print:'#172033',shorts:'#182437'},
  d:{light:'#ffffff',base:'#e4edf9',shade:'#90a5c1',trim:'#365072',print:'#15243c',shorts:'#273f61'},
  g:{light:'#ff9579',base:'#e84843',shade:'#9c262e',trim:'#fff0df',print:'#ffffff',shorts:'#1b263b'}
};
const complexions=[
  ['#f3c396','#d39164','#593429'],['#be7a4b','#935436','#251b22'],
  ['#f2ba86','#cf8052','#30222b'],['#905434','#653322','#191820'],
  ['#f6c391','#d68b5c','#b26835'],['#ebb07c','#c17b55','#23222a']
];
function limb(c,xy,w,base,border=1.8){
  path(c,xy,null,ink,w+border*2);path(c,xy,null,base,w);
}
function leg(c,pose,sign){
  const {swing,pace,defense,keeper,skin,shade,kit,side}=pose;
  const stride=sign*swing,kneeLift=pace*Math.max(0,sign*pose.lift);
  const hip=sign*6.4,spread=(keeper?17:defense?15:10)*(1-.65*pace*Math.abs(side));
  const foot=sign*spread+side*(stride*20-kneeLift*8+2);
  const sole=-4-kneeLift*14-Math.max(0,-stride)*9;
  const knee=mix(hip,foot,.47)+side*(3+kneeLift*9)+sign*(defense?3:1.6);
  const ky=-23-kneeLift*8,dx=side*7+sign*(1-Math.abs(side))*3.9;
  limb(c,[knee,ky,foot,sole-1],8.3,keeper?kit.shorts:skin);
  if(!keeper){
    path(c,[knee,ky+1,mix(knee,foot,.35),mix(ky,sole,.35)],null,shade,7);
    const sx=mix(knee,foot,.52),sy=mix(ky,sole,.52);
    path(c,[sx,sy,foot,sole-1],null,ice,8);
    path(c,[sx-3.4,sy+.3,sx+3.4,sy-.3],null,kit.trim,1.8);
  }
  limb(c,[hip,-40,knee,ky-4],12.6,kit.shorts);
  path(c,[hip+sign*4.4,-39,knee+sign*4.5,ky-5],null,kit.base,2);
  limb(c,[foot-dx*.36,sole,foot+dx,sole+1],8,ice);
  path(c,[foot-dx*.36,sole+2.6,foot+dx,sole+3.6],null,'#7494ac',2.2);
  path(c,[foot-.8,sole-2,foot+dx*.42,sole],null,kit.shorts,1.7);
}
function arm(c,pose,sign){
  const {keeper,defense,swing,pace,holding,raised,turn,side,skin,shade,kit}=pose;
  const shoulder=turn+sign*(13.4-2*Math.abs(side)),pump=-sign*swing;
  let ex=turn+sign*(19+pace)+side*pump*10,ey=-54+5*pump;
  let hx=turn+sign*(17+3*pace)+side*(pump*14+6),hy=-43-18*pace-10*pump;
  if(defense||keeper){
    ex=turn+sign*(keeper?28:27);ey=keeper?-74:-64-2*pump;
    hx=turn+sign*(keeper?35:39);hy=keeper?-88:-72-5*pump;
  }
  if(holding&&sign===1){ex=turn+23;ey=-54;hx=turn+28;hy=-64;}
  if(raised&&sign===1){ex=turn+26;ey=-68;hx=turn+28;hy=-86;}
  limb(c,[ex,ey,hx,hy],7.3,keeper?kit.base:skin);
  if(!keeper)path(c,[ex,ey,mix(ex,hx,.26),mix(ey,hy,.26)],null,shade,6.6);
  ellipse(c,hx,hy,4.7,5.1,skin,ink);
  if(defense||keeper||holding)ellipse(c,hx-sign*3.1,hy+1.6,1.6,2.1,skin);
  const sx=mix(shoulder,ex,.66),sy=mix(-66,ey,.66);
  limb(c,[shoulder,-66,ex,ey],8.7,keeper?kit.base:skin);
  limb(c,[shoulder,-66,sx,sy],11,kit.base);
  path(c,[shoulder,-67,sx,sy-1],null,kit.light,3);
  const angle=Math.atan2(ey+66,ex-shoulder);
  c.save();c.translate(sx,sy);c.rotate(angle);
  path(c,[2,-4.6,2,4.6],null,kit.trim,2.4);c.restore();
}
function head(c,pose){
  const {skin,shade,hair,front,side,seed,turn}=pose;
  c.save();c.translate(turn+side*2,-85);c.rotate(side*.09);
  for(const s of [-1,1])ellipse(c,s*10,.4,2.7,3.8,shade,ink,1.4);
  ellipse(c,0,-.8,10.9,12.4,skin,ink,2.1);
  if(front||Math.abs(side)>.54){
    const shift=side*6;
    for(const s of [-1,1]){
      const x=shift+s*(4-Math.abs(side)*1.3);
      if(Math.abs(x)>8.7)continue;
      ellipse(c,x,1,1.15,1.7,ink);
      path(c,[x-1.6,-2-s*.5,x+1.6,-2+s*.5],null,hair,1.3);
    }
    path(c,[shift-2,6,shift+1.7,6],null,'#683a30',1.25);
  }
  c.save();if(side<0)c.scale(-1,1);
  const profile=Math.abs(side)>.54;
  c.beginPath();c.moveTo(-10.8,2);
  c.quadraticCurveTo(-15,-11,-6,-13);
  c.quadraticCurveTo(1,-17,8,-11);
  c.quadraticCurveTo(13,-9,10.6,-2);
  if(profile){c.lineTo(7,-5);c.lineTo(1,-4);c.lineTo(-1,2);c.lineTo(-4,2);c.lineTo(-5,8);}
  else if(front){c.lineTo(8,-5);c.lineTo(5,-6);c.quadraticCurveTo(0,-2,-7,-5);c.lineTo(-9,2);}
  else{c.lineTo(8,6);c.quadraticCurveTo(1,11,-8,6);}
  c.closePath();paint(c,hair,ink,1.6);
  if(seed%3===0){
    for(let i=0;i<5;i++)ellipse(c,4.1*i-8,-10.7+Math.abs(i-2)*1.3,3.4,3.6,hair);
  }
  path(c,[-8,-7,-4,-10,1,-11],null,'#ffffff30',2.8);
  c.restore();c.restore();
}
function shirt(c,pose){
  const {turn:x,kit,skin,side,p}=pose;
  c.save();c.translate(x,-56);c.scale(1-Math.abs(side)*.11,1);
  const fabric=gradient(c,-16,0,16,0,[kit.shade,kit.base,kit.light,kit.base,kit.shade]);
  path(c,[-16,-12,-6,-18,6,-18,16,-12,13,5,14,14,8,16,-8,16,-14,14,-13,4],fabric,ink,2);
  path(c,[-14,12,0,14,13,12],null,kit.trim,2.2);
  path(c,[-15,-10,-6,-15,6,-15,15,-10],null,kit.trim,2.6);
  path(c,[-5,-18,-5,-14,0,-11,5,-14,5,-18],skin,kit.trim,2);
  path(c,[-13,4,-10,8,-13,11],null,kit.shade,1.4);
  const label=String(p.label||p.id).slice(0,6);
  c.fillStyle=kit.print;c.font='900 16px Inter, Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(label,0,1.9,23);c.restore();
}
function athlete(c,a){
  const {ground,turn,jump,bob,side}=a;
  c.save();c.translate(ground.x,ground.y);c.scale(ground.k,ground.k);
  c.translate(0,-jump);
  const far=side>=0?-1:1;
  leg(c,a,far);leg(c,a,-far);
  c.translate(0,bob);
  ellipse(c,turn*.44,-41,13.3,6.2,a.kit.shorts,ink);
  arm(c,a,far);arm(c,a,-far);
  shirt(c,a);
  head(c,a);
  c.restore();
}
function handball(c,v){
  const {x,y,k}=v;
  c.save();c.translate(x,y);c.scale(k,k);c.rotate(v.spin);
  const g=c.createRadialGradient(-3.2,-4,1,0,0,10);
  g.addColorStop(0,'#fff2ab');g.addColorStop(.52,'#ffa331');g.addColorStop(1,'#e05a1d');
  ellipse(c,0,0,9.3,9.3,g,ink,2.1);
  path(c,[0,-3,3.8,-1,2.7,3,-2.6,3,-3.6,-1],'#992e20');
  for(let i=0;i<5;i++){
    c.rotate(PI*.4);path(c,[0,-3,2,-6,1,-8.7],null,'#9b401fee',1.25);
  }
  ellipse(c,-4,-4.6,1.9,1.4,'#ffffffaa');c.restore();
}

// Resolve the same step the editor uses, including delayed starts and stops.
// Gait is based on distance travelled rather than the browser's frame rate.
function pose(p,route,t,marks,holding,raised){
  const keeper=p.side==='g',defense=p.side==='d';
  const facing=marks.find(m=>m.kind==='facing'&&m.playerId===p.id);
  const a=along(route,Math.max(0,t-.05)),b=along(route,Math.min(1,t+.05));
  const len=length(route),travel=len*t;
  const pace=ease(clamp(Math.min(travel,len-travel)/9,0,1));
  const stride=travel*2*PI/51,turnAngle=(facing?.angle||0)*PI/180;
  const rest=clamp((300-p.x)/385,-.64,.64);
  const heading=(b.x-a.x)/(distance(a,b)||1);
  const side=facing?Math.sin(turnAngle):mix(rest,heading,pace*(defense?.38:.93));
  const front=facing?Math.cos(turnAngle)<0:defense||keeper||pace>.72&&(b.y-a.y)>.62*distance(a,b);
  const seed=[...p.id].reduce((s,v)=>s+v.charCodeAt(0),0);
  const [skin,shade,hair]=complexions[seed%complexions.length];
  const mark=kind=>marks.some(m=>m.playerId===p.id&&m.kind===kind);
  const lift=Math.sin(t*PI),jump=mark('jump')?23*lift:0;
  const bob=pace*2*Math.cos(stride*2);
  return {p,ground:project(p),seed,keeper,defense,skin,shade,hair,front,side,pace,
    turn:side*(2+pace*3),swing:pace*Math.sin(stride),lift:Math.cos(stride),
    kit:kits[p.side]||kits.a,holding,raised:raised||mark('fake')||jump>3,
    dribble:mark('dribble'),jump,bob};
}
function palm(o){
  return {x:o.ground.x+(o.turn+31)*o.ground.k,
          y:o.ground.y+(o.bob-o.jump-(o.raised?91:71))*o.ground.k};
}
// Lift the authored floor route into an arc from hand to hand. The same
// samples draw the dashed trail, with the current ball as its exact tip.
function flight(route,src,dst){
  const {points,progress,kind}=route;
  const timing=src.timings?.find(v=>v.playerId===route.playerId);
  const handOffset=(frame,p,raised,phase)=>{
    const owner=ballOwner(frame),ground=project(p);
    if(!owner)return {x:0,y:-61*ground.k};
    // For a delayed throw the passer may already have run or jumped.
    const a=src.players.find(v=>v.id===owner.id)||owner,b=dst.players.find(v=>v.id===owner.id)||owner;
    const now={...owner,...M.animatedPosition(src,dst,a,b,phase)};
    const hand=palm(pose(now,routePoints(src,a,b),timedProgress(src,owner.id,phase),src.coachingMarks||[],true,raised));
    return {x:hand.x-ground.x,y:hand.y-ground.y};
  };
  const start=handOffset(src,points[0],true,timing?.start??0),end=handOffset(dst,points.at(-1),false,timing?.end??1);
  const at=t=>{
    const p=project(along(points,t));
    return {x:p.x+mix(start.x,end.x,t),
      y:p.y+mix(start.y,end.y,t)-Math.sin(PI*t)*(kind==='shot'?30:19)*p.k};
  };
  const line=Array.from({length:25},(_,i)=>at(i/24));
  const current=at(progress);
  const traveled=line.slice(0,Math.ceil(progress*24));
  traveled.push(current);
  return {line,traveled,current};
}
function scene(s,r,focus){
  const {frame:f,index}=r,a=s.frames[index],b=s.frames[index+1],u=f.phase||0;
  const start=ballOwner(a),end=b?ballOwner(b):start;
  const ball=f.players.find(p=>p.side==='b');
  const ballPath=ball&&activePath(a,ball),bt=ball?timedProgress(a,ball.id,u):0;
  const carry=start&&start.id===end?.id&&!ballPath;
  const holder=carry||!b||bt===0?start:bt===1?end:null;
  const actors=[],routes=[];
  let air;
  // A paused final frame keeps the completed trails unless it defines new ones.
  const final=!b&&index>0&&!a.arrows?.length;
  const src=final?s.frames[index-1]:a,dst=final?a:b;
  let key=focus;
  if(!key&&dst){
    let longest=2;
    for(const p of src.players){
      if(p.side!=='a')continue;
      const q=dst.players.find(v=>v.id===p.id);
      if(q&&distance(p,q)>longest){key=p.id;longest=distance(p,q);}
    }
  }
  key||=holder?.id||end?.id;
  for(const p of f.players){
    const from=src.players.find(q=>q.id===p.id)||p,to=dst?.players.find(q=>q.id===p.id)||from;
    const points=routePoints(src,from,to),progress=final?1:timedProgress(a,p.id,u);
    const arrow=activePath(src,p),moved=dst&&distance(from,to)>.5;
    const color=routeColor(arrow?.kind,p,key);
    if(p.side!=='b'){
      const hand=holder?.id===p.id;
      const windup=p.id===start?.id&&bt<.45&&!!ballPath&&!!b;
      const actor=pose(p,final?[p,p]:points,final?0:progress,f.coachingMarks||[],hand,windup);
      actor.ring=p.id===key?gold:hand?pass:moved||arrow?color:null;
      actors.push(actor);
      if(moved)routes.push({points,kind:arrow?.kind||'run',progress,color});
    }else if(moved&&(arrow||!ballOwner(src)||ballOwner(src).id!==ballOwner(dst)?.id)){
      const kind=arrow?.kind||'pass',route={points,kind,progress,color:routeColor(kind),playerId:p.id};
      air=route.air=flight(route,src,dst);
      routes.push(route);
    }
  }
  for(const arrow of src.arrows||[]){
    const p=src.players.find(p=>p.id===arrow.playerId);
    const q=dst?.players.find(q=>q.id===arrow.playerId);
    if(p&&q&&activePath(src,p)===arrow&&distance(p,q)>.5)continue;
    routes.push({points:M.pathPoints(arrow),kind:arrow.kind,progress:null,color:routeColor(arrow.kind,p,key)});
  }
  actors.sort((x,y)=>x.ground.y-y.ground.y);
  let orb;
  if(ball){
    const ground=project(ball),owner=actors.find(x=>x.p.id===holder?.id);
    const k=ground.k;
    let x=ground.x,y=ground.y-61*k;
    if(owner){
      ({x,y}=palm(owner));
      if(owner.dribble)y=owner.ground.y-k*(9+62*Math.abs(Math.cos(u*PI*4)));
    }else if(air)({x,y}=air.current);
    orb={x,y,k,ground,spin:owner?0:bt*PI*2};
  }
  return {actors,routes,orb};
}

function markings(c,f,actors){
  for(const m of f.coachingMarks||[]){
    if(m.kind!=='gap'&&m.kind!=='switch')continue;
    const [a,b]=[m.playerId,m.otherId].map(id=>actors.find(v=>v.p.id===id)?.ground);
    if(!a||!b)continue;
    c.save();if(m.kind==='switch')c.setLineDash([12,10]);
    path(c,[a.x,a.y,b.x,b.y],null,m.kind==='gap'?'#75f5bfa6':'#85d5ff',m.kind==='gap'?15:5);
    c.restore();
  }
  for(const a of actors){
    const {x,y,k}=a.ground;
    const screen=f.screens?.find(m=>m.playerId===a.p.id);
    const feint=M.feintDirection(f,a.p.id);
    if(!screen&&!feint)continue;
    c.save();c.translate(x,y);c.scale(k,k*.85);
    if(feint){
      const d=feint==='left'?-1:1;
      arrow(c,[{x:d*25,y:8},{x:d*43,y:1},{x:d*34,y:-9},{x:d*60,y:-30}],gold,'run');
    }
    if(screen){
      c.rotate(screen.angle*PI/180);
      path(c,[0,-24,0,-45,-20,-45,20,-45],null,'#7bf8c6',6);
    }
    c.restore();
  }
}
function draw(c,s,r,options){
  const {actors,routes,orb}=scene(s,r,options.focus);
  c.lineCap=c.lineJoin='round';
  background(c);
  if(options.arrows!==false){
    for(const route of routes)trail(c,route);
    markings(c,r.frame,actors);
  }
  for(const a of actors){
    const {x,y,k}=a.ground;
    ellipse(c,x+3*k,y,25*k,8*k,'#0c111d4a');
    ellipse(c,x,y,18*k,5*k,'#0c111d50');
    if(a.ring)ellipse(c,x,y,31*k,15*k,a.ring+'27',a.ring,2.7*k);
  }
  if(orb)ellipse(c,orb.ground.x,orb.ground.y,8*orb.k,4*orb.k,'#0f162d4d');
  for(const a of actors)athlete(c,a);
  if(orb)handball(c,orb);
}
function render(canvas,s,r,options={}){
  const c=canvas.getContext('2d'),scale=Math.min(canvas.width/1200,canvas.height/720);
  c.save();
  try{
    c.translate((canvas.width-1200*scale)/2,(canvas.height-720*scale)/2);
    c.scale(scale,scale);draw(c,s,r,options);
  }finally{c.restore();}
}
function recording(canvas,s,r,t){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  c.save();
  try{
    c.fillStyle='#0c1423';c.fillRect(0,0,w,h);
    const scale=Math.min(w/1200,(h-148)/720),left=(w-scale*1200)/2;
    c.save();c.translate(left,78);c.scale(scale,scale);draw(c,s,r,{});c.restore();
    c.font='800 39px Inter, system-ui, sans-serif';c.fillStyle=ice;c.textAlign='left';c.textBaseline='middle';
    c.fillText(s.title||'Mozgás',left,42,w*.45);
    c.font='700 28px Inter, system-ui, sans-serif';c.fillStyle=gold;c.textAlign='right';
    c.fillText(s.variantName||'Alapváltozat',w-left,42,w*.29);
    c.textAlign='left';c.font='600 25px Inter, system-ui, sans-serif';c.fillStyle=ice;
    c.fillText((r.index+1)+'. lépés'+(r.note?'   ·   '+r.note:''),left,h-39,w-2*left-240);
    c.textAlign='right';c.fillText((t.toFixed(1)+' / '+s.duration.toFixed(1)+' mp').replaceAll('.',','),w-left,h-39);
    c.fillStyle=gold;c.fillRect(left,h-9,(w-left*2)*clamp(t/Math.max(.01,s.duration),0,1),6);
  }finally{c.restore();}
}
window.PBKit={render,recording,scene};
})();
