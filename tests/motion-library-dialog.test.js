'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const D=require('../motion-library-core');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const src=fs.readFileSync(require.resolve('../motion-library'),'utf8');
const team='Budai Farkasok';
const game={id:'locked',date:'2026-10-12',homeName:team,awayName:'Érd',locked:true,homeAgeGroup:'U18',events:[
  {id:1,period:1,seconds:40,videoTime:90,group:'shot',result:'Gól',team:'home'},
  {id:2,period:1,seconds:85,videoTime:140,group:'shot',result:'Védés',team:'home'},
  {id:3,period:2,seconds:5,videoTime:2500,group:'error',result:'Lépéshiba',team:'away'}]};
const project={id:'project',title:'Kézi vágások',match:game,clips:[
  {id:'seed',start:123,end:132,analysisTeam:team,category:'Támadás',movementName:'Kereszt',motionOutcome:'Gól'},
  {id:'review',start:234,end:244,analysisTeam:team,category:'Támadás',movementName:'Kereszt'}]};

function setup(storage=new Map(),session=null) {
  const elements=new Map(),released=[];
  function el(tag) {
    return {tag,children:[],style:{},_value:'',className:'',hidden:false,readyState:0,
      set value(v){this._value=String(v);},
      get value(){return this.tag==='select'&&this.selectedIndex<0?'':this._value;},
      set selectedIndex(n){this._value=this.children[n]?.value||'';},
      get selectedIndex(){return this.children.findIndex(x=>x.value===this._value);},
      get selectedOptions(){return this.children.filter(x=>x.value===this._value);},
      set innerHTML(markup){
        for (const [,tag,id] of markup.matchAll(/<(\w+)[^>]*? id="(ml-[^"]+)"/g)) elements.set(id,el(tag));
      },
      append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},
      setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
      addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
      play(){this.played=this.currentTime;return Promise.resolve();},pause(){this.paused=true;},load(){
        this.readyState=this.src?2:0;if(this.src)this.onloadedmetadata?.();
      },focus(){}
    };
  }
  const db=JSON.parse(storage.get('handball_db')||JSON.stringify({matches:[game]}));
  const ctx={document:{createElement:el,body:el('body'),getElementById:id=>elements.get(id)},
    KSMotionData:D,db,cloudUser:session,cloudClient:null,
    isBudaiFarkasokTeam:t=>t?.includes(team),careerInferMatchAgeGroup:()=>'',officialVideoTimeAtGame:()=>null,
    clipLocalProjects:()=>[project],kezistatLinkedMatches:()=>new Map(),clipGetStoredVideo:async()=>null,roomVideoId:()=>1,
    localStorage:{getItem:k=>storage.get(k)},saveDB:()=>storage.set('handball_db',JSON.stringify(db)),
    KSFigure:{attackPlays:async()=>[{id:'f',name:'Kereszt'}],variants:()=>[{id:'base',name:'Alapváltozat'}]},
    KSAnalysisDrive:{reviewStream:async(m,p)=>({url:p?.id||m.id,release:()=>released.push(p?.id||m.id)})},
    clipDownload:b=>{ctx.csv=b;},Blob};
  ctx.window=ctx;
  vm.runInNewContext(html.slice(html.indexOf('function eventAbsoluteSeconds('),
    html.indexOf('function possessionMatchesStatStrength(')),ctx);
  vm.runInNewContext(src,ctx);
  const ui=id=>elements.get('ml-'+id);
  ui('before').append({value:'15'});ui('before').value=15;
  const click=id=>ui(id).onclick();
  const select=(id,v)=>{ui(id).value=v;ui(id).onchange();};
  const link=()=>ui('results').children[0].children[1].children[0].children[0].children[0];
  const metrics=i=>ui('metrics').children[i].children[1].textContent;
  const form=i=>{
    const f=ui('marks').children[i].children;
    return {name:f[1].children[0],out:f[3].children[0].children[0],clock:f[3].children[1].children[0]};
  };
  return {ctx,open:ctx.KSMotionLibrary.open,ui,click,select,link,metrics,form,released};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('archive tagging, save and auto-seek, drill-down, reload, correction, CSV and reset',async()=>{
  const storage=new Map();
  const {ctx,ui,click,select,open,metrics,link,form,released}=setup(storage);
  await open();
  assert.equal(ui('notice').textContent,'');
  assert.equal(ui('team').value,'@own');
  assert.equal(metrics(0),0);
  ui('coverage').children[1].children.at(-1).onclick();
  await tick();
  assert.equal(ui('jump').children.length,2);
  assert.equal(ui('video').played,75);
  assert.equal(form(0).out.value,'Gól');
  form(0).name.value='Kereszt';
  click('advance');
  assert.equal(ui('video').played,125);
  assert.equal(ui('jump').value,'1');
  form(0).name.value='Kereszt';
  form(0).out.value='Fault';
  click('advance');
  assert.deepEqual(released,['locked']);
  assert.deepEqual(ctx.db.matches,[game]);
  assert.deepEqual([0,1,2,3].map(metrics),[2,1,'50%','100%']);
  assert.equal(link().textContent,'Kereszt');
  link().onclick();
  assert.equal(ui('focus').value,'kereszt');
  select('period','p2');
  assert.equal(metrics(0),0);
  select('team','');
  assert.equal(ui('coverage').children[0].children[0].textContent,'0 / 1 feldolgozva');
  click('close');
  const other=setup(storage);
  await other.open();
  assert.equal(other.metrics(0),2);
  other.ui('metrics').children[1].onclick();
  assert.equal(other.ui('jump').children.length,1);
  other.form(0).out.value='Nincs helyzet';
  other.click('advance');
  assert.equal(other.metrics(1),0);
  assert.equal(other.metrics(3),'—');
  other.click('csv');
  assert.match(await other.ctx.csv.text(),/Nincs helyzet/);
  other.ui('bars').children[0].onclick();
  other.click('restore');
  other.click('return');
  assert.equal(other.metrics(0),1);
  assert.deepEqual(other.ctx.db.matches,[game]);
});

test('clips retain video offsets, accept game time and extra movements, and stay separate',async()=>{
  const {open,click,ui,select,metrics,form}=setup();
  await open('clips');
  assert.equal(metrics(0),2);
  assert.equal(ui('unknown').children[0].textContent,'Játékidő nélkül (2)');
  ui('coverage').children[1].children[0].onclick();
  await tick();
  assert.equal(ui('video').played,234);
  form(0).clock.value='36:12';
  form(0).out.value='Nincs helyzet';
  click('add');
  form(1).name.value='Befutás';
  form(1).clock.value='36:15';
  form(1).out.value='Gól';
  click('advance');
  assert.equal(metrics(0),3);
  assert.equal(metrics(1),2);
  select('period','7');
  assert.equal(metrics(0),2);
  assert.equal(metrics(1),1);
  await click('archive');
  assert.equal(metrics(0),0);
  await click('clips');
  assert.equal(metrics(0),3);
  assert.equal(project.clips[1].motionOutcome,undefined);
});

test('validation, storage failure, and account change leave the source untouched',async()=>{
  const {ctx,open,ui,click,form}=setup();
  await open();
  ui('coverage').children[1].children.at(-1).onclick();
  click('advance');
  assert.match(ui('saved').textContent,/Válassz/);
  form(0).name.value='Mozgás';
  form(0).clock.value='61:10';
  click('advance');
  assert.match(ui('saved').textContent,/meccsidő/);
  form(0).clock.value='01:45';
  ctx.saveDB=()=>{throw Error('quota');};
  click('advance');
  assert.match(ui('saved').textContent,/Sikertelen/);
  assert.equal(ui('jump').value,'0');
  assert.equal(ctx.db.motionLibrary,undefined);
  ctx.cloudUser={id:'new'};
  ctx.KSMotionLibrary.authChanged();
  await tick();
  assert.equal(ctx.document.body.children[0].open,false);
  assert.equal(ui('video').src,undefined);
  assert.deepEqual(ctx.db.matches,[game]);
});

test('a late response from video projects cannot overwrite a newer archive view',async()=>{
  const {ctx,ui,open,metrics}=setup(new Map(),{id:'me'});
  let resolve;
  const query={from(){return this;},select(){return this;},eq(){return this;},order(){return this;},
    range(){return new Promise(done=>{resolve=done;});}};
  ctx.cloudClient=query;
  const first=open('clips');
  await open('archive');
  resolve({data:[]});
  await first;
  assert.equal(ui('archive')['aria-pressed'],'true');
  assert.equal(metrics(0),0);
});
