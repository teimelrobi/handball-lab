'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function load(ctx,name){
  vm.runInNewContext(fs.readFileSync(require.resolve('../playbook-'+name+'.js'),'utf8'),ctx);
}
function engine(ctx={}){
  ctx.window=ctx;
  load(ctx,'motion');load(ctx,'kit');
  return ctx;
}
function play(kind='curve-run'){
  const runner={id:'a3',label:'IR',side:'a',x:300,y:310},ball={id:'ball',label:'',side:'b',x:310,y:303};
  const players=[runner,{id:'a2',side:'a',label:'BÁ',x:152,y:278},ball];
  const pass=kind!=='curve-run';
  const arrow={kind,playerId:pass?'ball':'a3',points:[{x:310,y:303},{x:270,y:216},{x:159,y:270}]};
  const frames=[
    {stepId:'one',players,arrows:[arrow],timings:[{playerId:arrow.playerId,start:.25,end:.75}],duration:2},
    {stepId:'two',players:structuredClone(players),arrows:[],note:'Vége'}
  ];
  if(!pass)Object.assign(frames[1].players[0],{x:193,y:205});
  Object.assign(frames[1].players[2],kind==='shot'?{x:267,y:10}:pass?{x:159,y:270}:{x:203,y:198});
  return {frames,duration:2};
}
test('kit uses adjusted editor curves, exact timing and the original ball owner',()=>{
  const {PBMotion:M,PBKit:K}=engine(),s=play(),before=JSON.stringify(s);
  const scene=t=>K.scene(s,M.reviewFrame(s,t),'a3');
  assert.equal(scene(.2).routes[0].progress,0);
  const {routes,actors,orb}=scene(1);
  assert.equal(routes.length,1);
  assert.equal(routes[0].progress,.5);
  const player=actors.find(a=>a.p.id==='a3');
  assert.ok(player.holding);
  assert.ok(M.distance(M.along(routes[0].points,.5),player.p)<1e-8);
  assert.ok(M.distance(player.ground,orb)<110);
  assert.ok(M.distance(routes[0].points.at(-1),s.frames[1].players[0])<1e-8);
  assert.equal(scene(1.7).routes[0].progress,1);
  assert.equal(scene(2).routes[0].progress,1);
  assert.equal(JSON.stringify(s),before);
});

test('pass and shot tips track the ball between release and reception',()=>{
  const {PBMotion:M,PBKit:K}=engine();
  for(const kind of ['shot','curve-pass','pass']){
    const s=play(kind);
    s.frames[0].coachingMarks=[{kind:'jump',playerId:'a3'}];
    const scene=t=>K.scene(s,M.reviewFrame(s,t));
    assert.ok(scene(.4).actors.some(a=>a.p.id==='a3'&&a.holding&&a.jump>0));
    assert.ok(M.distance(scene(.5).orb,scene(.500001).orb)<.01);
    for(const t of [.6,1,1.4]){
      const {routes,orb,actors}=scene(t);
      assert.equal(routes[0].kind,kind);
      assert.ok(M.distance(routes[0].air.traveled.at(-1),orb)<.001);
      assert.ok(!actors.some(a=>a.holding));
    }
    const last=scene(2);
    assert.ok(M.distance(scene(1.499999).orb,scene(1.5).orb)<.01);
    assert.equal(last.actors.some(a=>a.holding&&a.p.id==='a2'),kind!=='shot');
  }
});

test('static sketches, unbound arrows, dribbling and manually moved players',()=>{
  const {PBMotion:M,PBKit:K}=engine(),s=play();
  s.frames[0].arrows[0].playerId=null;
  s.frames[0].coachingMarks=[{kind:'dribble',playerId:'a3'}];
  const middle=K.scene(s,M.reviewFrame(s,1));
  assert.equal(middle.routes.length,2);
  assert.equal(middle.routes[1].progress,null);
  assert.ok(middle.actors.some(a=>a.dribble&&a.holding));
  const still={frames:s.frames.slice(0,1),duration:0};
  assert.equal(K.scene(still,M.reviewFrame(still,0)).routes.length,1);
});

// Drive the production dialog, playback loop and coach controls. Only browser
// elements, the clock and the drawing primitives are faked.
function ui(){
  const nodes=new Map(),loop=new Map(),calls=[];
  let seq=0;
  const canvas=new Proxy({},{
    get(target,key){
      if(key in target)return target[key];
      if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
      return (...args)=>{
        if(key==='drawImage'||key==='fillText')calls.push([key,...args]);
        if(args.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Non-finite '+key);
      };
    }
  });
  const node=()=>({
    children:[],value:'',width:1200,height:720,style:{},textContent:'',classList:{add(){},toggle(){},contains(){return false;}},
    addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
    set id(id){nodes.set(id,this);},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
    getContext(){return canvas;},append(...a){this.children.push(...a);},
    replaceChildren(...a){this.children=a;},add(o){this.children.push(o);},
    get options(){return this.children;},select(){},focus(){},load(){},pause(){},
    querySelector(sel){
      return this.children.flatMap(n=>n.children||[]).find(n=>sel.includes('='+n['aria-label']+']'));
    }
  });
  const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const ctx=engine({
    document:{body:node(),createElement:node,createElementNS:node,getElementById:get},
    Option:class{constructor(text,value){this.textContent=text;this.value=String(value);}},
    Path2D:class{},showScreen(){},localStorage:{getItem(){return null;}},
    requestAnimationFrame(fn){const id=++seq;loop.set(id,fn);return id;},
    cancelAnimationFrame(id){loop.delete(id);},addEventListener(){},alert(msg){throw Error(msg);}
  });
  load(ctx,'study');load(ctx,'classroom');
  const step=now=>{const entries=[...loop];loop.clear();for(const [,fn] of entries)fn(now);};
  const select=name=>get('study-tools').querySelector('select[aria-label='+name+']');
  return {ctx,get,select,step,loop,calls};
}
test('the editor opens the chosen variant and retains view, speed, arrows and position across branches',()=>{
  const {ctx,get,select,step,loop,calls}=ui();
  const draft={...play(),name:'Kereszt',baseVariant:{name:'Alap'},variants:[
    {id:'shot',number:2,parentId:'base',forkId:'one',name:'Lövés',frames:play('shot').frames}
  ]};
  const before=JSON.stringify(draft);
  ctx.PBClassroom.init({stop(){},collect(){},current:()=>({draft,variantId:'shot'})});
  get('pb-kit-open').onclick();
  assert.ok(get('pb-study').open);
  assert.equal(select('Nézet').value,'kit');
  assert.match(get('study-title').textContent,/V2 · Lövés/);
  assert.ok(calls.some(([type,t])=>type==='fillText'&&t==='IR'));
  get('study-speed').value='.5';step(20);step(1020);
  assert.equal(get('study-seek').value,250);
  get('study-next').onclick();
  assert.equal(get('study-note').textContent,'Vége');
  assert.equal(loop.size,0);
  select('Poszt').value='a2';select('Poszt').onchange();
  get('study-arrows').checked=false;get('study-arrows').onchange();
  select('Változat').value='0';select('Változat').onchange();
  assert.equal(select('Poszt').value,'a2');
  assert.equal(select('Nézet').value,'kit');
  assert.equal(get('study-speed').value,'.5');
  assert.equal(get('study-arrows').checked,false);
  assert.match(get('study-title').textContent,/V1 · Alap/);
  assert.equal(loop.size,1);
  get('study-close').onclick();
  assert.equal(loop.size,0);
  assert.equal(JSON.stringify(draft),before);
});
test('student view can switch at the same instant, quizzes still hide the upcoming routes',()=>{
  const {ctx,get,select,step,calls}=ui();
  ctx.PBStudy.open({...play(),position:'a3',name:'V1',questions:[{step:1,text:'Kinek?',options:['A','B']}]});
  assert.equal(select('Nézet').value,'board');
  get('study-seek').oninput({target:{value:'450'}});
  select('Nézet').value='kit';select('Nézet').onchange();
  assert.equal(get('study-seek').value,450);
  assert.ok(calls.some(([type])=>type==='drawImage'));
  calls.length=0;
  get('study-quiz').children[0].onclick();step(10);step(2020);
  assert.equal(get('study-kit-tools').hidden,true);
  assert.ok(!calls.some(([type])=>type==='drawImage'));
  assert.equal(get('study-quiz').children[1].textContent,'Kinek?');
});
test('full editor supports one-step drafts and both export previews',()=>{
  const {ctx,get,calls}=ui();
  vm.runInNewContext(fs.readFileSync(require.resolve('../playbook.js'),'utf8'),ctx);
  get('pb-new').onclick();get('pb-kit-open').onclick();
  assert.ok(get('study-play').disabled);
  assert.match(get('study-note').textContent,/még egy lépést/);
  get('study-close').onclick();
  get('pb-add-frame').onclick();
  get('pb-export-view').value='board';
  get('pb-video-export').onclick();
  assert.ok(get('pb-export-dialog').open);
  assert.ok(calls.some(([op,label])=>op==='fillText'&&label==='KÉZISTAT  /  PLAYBOOK'));
  calls.length=0;
  get('pb-export-view').value='kit';get('pb-export-view').onchange();
  assert.ok(calls.some(([op])=>op==='drawImage'));
  assert.ok(calls.some(([op,label])=>op==='fillText'&&label==='BSZ'));
  get('pb-export-close').onclick();
  assert.equal(get('pb-export-dialog').open,false);
});
