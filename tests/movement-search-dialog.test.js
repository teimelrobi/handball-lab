'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../movement-search-core');

// Use the real dialog handlers and scoring path with a warm, in-memory index.
// Only the DOM, media playback and persistence are stand-ins.
function editor() {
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
    AbortController, setTimeout, performance, formatTime:String,
    cloudUser:null,clipProjectId:'game',clipOriginalFile:{},clipClips:clips,clipMatch:null,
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
  return {clips,clip,index,ui,click,open};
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
