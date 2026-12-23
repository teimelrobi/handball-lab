'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../movement-search-core');

// Use the real dialog handlers and scoring path with a warm, in-memory index.
// Only the DOM, media playback and persistence are stand-ins.
function editor(storage=new Map(),project='game') {
  const elements = new Map();
  const node = () => ({
    children:[], readyState:2, src:'', value:'', classList:{toggle(){},contains:()=>true},
    append(...items){this.children.push(...items)},
    replaceChildren(...items){this.children=items;this.value=items[0]?.value || ''},
    setAttribute(k,v){this[k]=v}, removeAttribute(k){this[k]=''},
    showModal(){this.open=true}, close(){this.open=false},
    addEventListener(){}, pause(){}, load(){}, async play(){}
  });
  function get(id) {
    if (!elements.has(id)) elements.set(id,node());
    return elements.get(id);
  }
  Object.assign(get('clip-video'),{duration:30,src:'blob:test'});
  const frames = [];
  for (const start of [0,8,14,26]) {
    const data = new Int8Array(200);
    data[0] = start<14 ? 100 : 40;
    data[9] = start<14 ? 0 : 92;
    for (let i=1;i<=4*core.hz;i++) frames[core.tick(start)+i]={data,activity:1};
  }
  const index = {videoKey:async()=>'video', get:async()=>frames, scan:async()=>true};
  const clip = start => ({id:'clip'+start,start,end:start+4,analysisTeam:'Team',movementName:'Same name',category:'Támadás'});
  const clips = [clip(0)];
  const ctx = {
    document:{body:node(),createElement:node,getElementById:get},
    Option:class {constructor(text,value){this.textContent=text;this.value=value}},
    AbortController, setTimeout, performance, formatTime:String, Blob,
    sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    cloudUser:null,clipProjectId:project,clipOriginalFile:{},clipClips:clips,clipMatch:null,
    clipProjectCache:[],clipLocalProjects:()=>[],clipSave(){},clipRenderList(){},clipMergeCurrentLocalProject:x=>x,
    KSMotionCore:core,KSMotionIndex:index,KSFigure:{attackPlays:async()=>[]}
  };
  ctx.window=ctx;
  vm.runInNewContext(fs.readFileSync(require.resolve('../movement-search'),'utf8'),ctx);
  const ui = id=>get('ksm-'+id);
  const click = id=>ui(id).onclick();
  const open = async i=>{
    if (i===undefined) ctx.KSMovement.open();
    else ctx.KSMovement.button(clips[i]).onclick();
    await Promise.resolve();
    assert.equal(ui('start').disabled,false);
  };
  return {clips,clip,index,ui,click,open,ctx};
}

test('a new cut, an explicit row and the selector each use the right sample and history',async()=>{
  const {clips,clip,ui,click,open}=editor();
  await open(0);
  await click('start');
  assert.equal(ui('hit-video').currentTime,8);
  await click('no');
  await click('close');
  clips.push(clip(14));
  await open();
  assert.equal(ui('sample-video').currentTime,14);
  await open(1);
  assert.equal(ui('queue').children.length,0);
  assert.equal(ui('history').hidden,true);
  await click('start');
  assert.equal(ui('hit-video').currentTime,26);
  assert.match(ui('label').textContent,/14 – 18/);
  assert.equal(clips[1].motionStudy.decisions.length,0);
  assert.equal(ui('previous').hidden,false);
  await click('previous');
  assert.equal(ui('hit-video').currentTime,0);
  assert.match(ui('score').textContent,/40\/100/);
  await click('previous');
  assert.equal(ui('hit-video').currentTime,26);
  await click('back');
  ui('seed').value='0';
  await ui('seed').onchange();
  assert.equal(ui('previous').hidden,true);
  assert.equal(ui('sample-video').currentTime,0);
  assert.equal(clips[0].motionStudy.decisions.length,1);
  await click('start');
  assert.equal(ui('compare').hidden,true);
});

test('a cancelled request cannot overwrite a new search in the same dialog',async()=>{
  const {clips,clip,index,ui,click,open}=editor();
  clips.push(clip(14));
  await open(0);
  const get = index.get;
  let rejectOld;
  index.get=()=>new Promise((resolve,reject)=>{rejectOld=reject});
  const old=click('start');
  await click('cancel');
  ui('seed').value='1';
  await ui('seed').onchange();
  index.get=get;
  const current=click('start');
  rejectOld(Error('late failure'));
  await Promise.all([old,current]);
  assert.equal(ui('message').textContent,'');
  assert.equal(ui('review').hidden,false);
  assert.equal(ui('hit-video').currentTime,26);
});

test('outcomes survive save, review, correction, export and reopening without lowering the goal rate',async()=>{
  const {clips,clip,ui,click,open,ctx}=editor();
  clips.push(clip(8));
  await open(0);
  const options = select=>select.children.map(o=>o.value);
  const correction = ()=>ui('decisions').children[1].children[2];
  assert.ok(options(ui('outcome')).includes('Fault'));
  assert.ok(options(ui('outcome')).includes('Nincs helyzet'));
  ui('outcome').value='Fault';
  await click('save');
  await open(0);
  assert.equal(ui('outcome').value,'Fault');
  await click('start');
  assert.deepEqual(options(ui('hit-result')),options(ui('outcome')));
  ui('hit-result').value='Nincs helyzet';
  await click('yes');
  assert.equal(correction().value,'Nincs helyzet');
  assert.deepEqual(options(correction()),options(ui('outcome')));
  assert.match(ui('totals').textContent,/0 lezárt jelenet · Fault \(1\) · Nincs helyzet \(1\)/);
  ctx.clipProjectCache=[{id:'game',clips}];
  const report=ctx.document.createElement('div');
  ctx.KSMovement.report(report,{});
  assert.match(report.children[0].children[2].children[1].textContent,/Fault \(1\) · Nincs helyzet \(1\)/);
  let download;
  ctx.clipDownload=blob=>{download=blob};
  await click('export');
  const {study}=JSON.parse(await download.text());
  assert.equal(study.outcome,'Fault');
  assert.equal(study.decisions[0].outcome,'Nincs helyzet');
  correction().value='Gól';
  await correction().onchange();
  assert.match(ui('totals').textContent,/1 gól \/ 1 lezárt jelenet · 100% · Fault \(1\)/);
  await open(0);
  ui('outcome').value='Nincs helyzet';
  await click('save');
  await open(0);
  assert.equal(ui('outcome').value,'Nincs helyzet');
  assert.match(ui('totals').textContent,/100% · Nincs helyzet \(1\)/);
  assert.equal(ctx.KSMovement.outcomeFor(clips[0]),'Nincs helyzet');
});

test('even a higher scoring hit from the expanded list stays separate after reopening the project',async()=>{
  const storage=new Map(), first=editor(storage);
  await first.open(0);
  await first.click('start');
  await first.click('more');
  assert.equal(first.ui('queue').children.length,4);
  await first.click('close');
  for (const project of ['game','other']) {
    const next=editor(storage,project);
    next.clips[0]=JSON.parse(JSON.stringify(first.clips[0]));
    next.clips.push(next.clip(14));
    await next.open(1);
    await next.click('start');
    assert.equal(next.ui('compare').hidden,project==='game');
    if (project==='game') {
      assert.equal(next.ui('previous').hidden,false);
      await next.click('previous');
    }
    assert.equal(next.ui('hit-video').currentTime,26);
    assert.match(next.ui('score').textContent,/100\/100/);
  }
});
