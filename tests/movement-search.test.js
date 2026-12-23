'use strict';
// Run with node --test tests/movement-search.test.js. No footage or dependencies.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const core = require('../movement-search-core');
const {width,height,hz} = core;

function frame(t,mirror=false) {
  const rgba = new Uint8ClampedArray(width*height*4);
  function rect(x,y,w,h,r,g,b) {
    for(let i=y; i<y+h; i++) for(let j=x; j<x+w; j++) {
      const k = 4*(i*width+(mirror?width-1-j:j));
      rgba[k] = r; rgba[k+1] = g; rgba[k+2] = b; rgba[k+3] = 255;
    }
  }
  rect(0,0,width,height,178,180,190);
  for(let n=0;n<5;n++)rect(96+n%2*4,7+n*14,5,9,37,77,165);
  rect(15+4*t,20+2*t,5,8,157,31,42);
  rect(25+3*t,60-3*t,6,9,175,38,55);
  return {rgba,gray:core.luminance(rgba)};
}
function example(start,mirror=false,frozen=false) {
  const frames = [];
  let prev;
  for(let i=0; i<=4*hz; i++) {
    const current = frame(frozen ? 0 : i,mirror);
    if(i>0)frames[start*hz+i]=core.describe(current.rgba,current.gray,prev);
    prev=current.gray;
  }
  return frames;
}
const reference = {start:0,end:4};
const direct = {start:8,end:12};
const mirrored = {start:14,end:18};
const frames = Object.assign([], example(0), example(8), example(14,true), example(20,false,true));
const find = (overrides={}) => core.search({frames,reference,end:24,...overrides});

test('one example finds an independent repeat and its reflection, with no self or static hit',()=>{
  const results=find();
  assert.equal(results.length,2);
  assert.equal(results[0].start,8);
  assert.equal(results[0].score,100);
  assert.equal(results[0].mirrored,false);
  assert.equal(results[1].start,14);
  assert.equal(results[1].mirrored,true);
  assert.ok(results[1].score>90);
  assert.ok(find({mirror:false}).every(x=>!x.mirrored));
});

test('bounds, saved clips and suppression of overlapping windows',()=>{
  const saved=find({ranges:[reference, {...direct,clipId:'keep'}, {...direct,start:8.4}, mirrored]});
  assert.equal(saved.length,2);
  assert.equal(saved[0].clipId,'keep');
  assert.deepEqual(find({start:13,end:19}).map(r=>r.start),[14]);
  assert.deepEqual(find({start:0,end:7}),[]);
  assert.deepEqual(find({ranges:[]}),[]);
});

test('confirmed and rejected examples both leave the queue',()=>{
  assert.equal(find({decisions:[{...direct,accepted:true}]}).length,1);
  assert.deepEqual(find({decisions:[{...mirrored,accepted:false},{...direct,accepted:true}]}),[]);
});
test('a static or incomplete source does not produce fabricated recommendations',()=>{
  assert.throws(()=>find({reference:{start:20,end:24}}),/kevés/);
  assert.throws(()=>find({reference:{start:5,end:7}}),/kevés/);
});
test('a resumed scan visits only missing intervals and retains one preceding frame',()=>{
  assert.deepEqual(core.missing(frames,[mirrored,direct,reference]),[]);
  const partial=frames.slice(); delete partial[28]; delete partial[29]; delete partial[35];
  assert.deepEqual(core.missing(partial,[direct,reference,direct]),[[27,29],[34,35]]);
  assert.deepEqual(core.missing([], [{start:1,end:3},{start:2,end:6}]),[[3,18]]);
});

test('only freshly scored matches can appear, including in the previous group',()=>{
  const known = [direct];
  const suggested = [{...mirrored,score:75}, {start:40,end:44,score:92}];
  const current = [
    {start:8.3,end:12.3,score:85},
    {...mirrored,score:82},
    {start:40.3,end:44,score:79,mirrored:true},
    {start:50,end:54,score:55}
  ];
  assert.deepEqual(core.groupMatches(current,known,suggested),{
    queue:[current[1]], more:[current[3]], previous:[current[0],current[2]]
  });
  assert.deepEqual(core.groupMatches([],known,suggested),{queue:[], more:[], previous:[]});
  assert.deepEqual(core.groupMatches([current[0],current[3]],known),{
    queue:[], more:[current[3]], previous:[current[0]]
  });
});

test('highlights still stop at 12 and every current candidate is accessible once',()=>{
  const ranked = Array.from({length:16},(_,i)=>({start:4*i,end:4*i+4,score:80-i}));
  const {queue,more,previous}=core.groupMatches(ranked);
  assert.equal(queue.length,12);
  assert.deepEqual([...queue,...more,...previous],ranked);
});
