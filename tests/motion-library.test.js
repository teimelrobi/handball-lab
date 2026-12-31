'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const D=require('../motion-library-core');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const env={user:'coach'};
vm.runInNewContext(html.slice(html.indexOf('function eventAbsoluteSeconds('),
  html.indexOf('function possessionMatchesStatStrength(')),env);
env.derive=env.recalculateDerivedEventData;

const a={id:'a',name:'Kereszt',variantId:'left',variantName:'Bal'};
const b={...a,variantId:'right',variantName:'Jobb'};
const match={id:1,homeName:'Budai Farkasok',awayName:'Érd',league:'FU18 I. osztály',date:'2026.12.20.',locked:true};
const event=(id,team,group,result,playbookFigure,period=1,seconds=10*id)=>(
  {id,team,group,result,playbookFigure,period,seconds});
const items=(rows,log)=>D.expand(rows.map(r=>D.annotate(r,log,'coach')));
test('uses actual possessions, separates halves and does not change locked records',()=>{
  const games=[{...match,events:[
    event(1,'home','attack','Kulcspassz',a),
    event(2,'home','shot','Gól',a),
    event(3,'away','attack','Kulcspassz'),
    event(4,'home','defense','Labdaszerzés'),
    event(5,'home','shot','Védés',b,1,1799),
    event(6,'home','shot','Gól',a,2,40),
  ].reverse()},{...match,id:2,awayName:match.homeName,homeName:'Szeged',events:[
    event(1,'away','error','Lépéshiba',a),event(2,'home','shot','Mellé')]}];
  const before=JSON.stringify(games);
  const {rows}=D.archive([...games,games[0]],env);
  assert.equal(JSON.stringify(games),before);
  assert.equal(rows.length,6);
  assert.equal(rows[1].team,'Érd');
  assert.equal(rows[1].outcome,'Labdavesztés');
  assert.equal(rows[5].outcome,'Mellé / fölé');
  const own=rows.filter(r=>r.team===match.homeName);
  const list=items(own);
  assert.deepEqual(list.map(i=>D.bucket(i.clock)),[0,5,6,0]);
  assert.equal(list[2].clock.abs,1840);
  assert.equal(list[3].row.age,'FU18');
  assert.equal(list[3].row.opponent,'Szeged');
  assert.equal(D.groups(list,true).length,2);
  assert.equal(D.groups(list,false)[0].n,4);
  assert.equal(D.totals(list).rate,0.5);
  assert.equal(list[0].row.game.date,'2026-12-20');
});
test('rebound, conflicting marks, advantage, two movements and no double credit for one possession',()=>{
  const {rows}=D.archive([{...match,events:[
    event(1,'away','penalty','2 perc'),
    event(2,'home','shot','Kapufa',a),
    event(3,'home','shot','Gól',b)]}],env);
  assert.equal(rows.length,1);
  assert.equal(rows[0].strength,'advantage');
  assert.ok(D.annotate(rows[0],null,'coach').conflict);
  assert.equal(items(rows).length,0);
  const patch={figure:rows[0].choices[0],outcome:'Fault',
    extra:[{figure:rows[0].choices[1],outcome:'Gól',clock:{period:1,abs:30}}]};
  const data={user:'coach',items:{[rows[0].key]:{data:patch,at:1}}};
  const t=D.totals(items(rows,data));
  assert.deepEqual([t.n,t.closed,t.goals,t.share,t.rate],[2,1,1,0.5,1]);
  assert.equal(items(rows,{...data,user:'other'}).length,0);
});
test('time bins use game time only, including half-time and end of match',()=>{
  assert.equal(D.gameClock({videoTime:99,seconds:null}),null);
  assert.equal(D.parseTime('37:69'),null);
  assert.equal(D.parseTime(' 37:09 '),2229);
  for(const [p,sec,bin] of [[1,0,0],[1,300,1],[1,1800,5],[2,0,6],[2,1800,11],[2,2120,7]]) {
    assert.equal(D.bucket(D.gameClock({period:p,seconds:sec})),bin);
  }
  const {rows}=D.archive([{...match,events:[
    {...event(1,'home','shot','Gól',a),videoTime:null},
    {...event(2,'home','shot','Gól',a),videoTime:0}]}],{...env,videoAt:t=>t+100});
  assert.deepEqual(rows.map(r=>r.video),[110,0]);
});
test('manual cuts and valid studies count once, with rejected, deleted and foreign examples excluded',()=>{
  const clip=(id,start)=>({id,start,end:start+6,analysisTeam:match.homeName,category:'Támadás'});
  const study={version:1,user:'coach',name:'Kereszt',start:10,end:16,team:match.homeName,outcome:'Fault',
    decisions:[
      {clipId:'yes',accepted:true,outcome:'Gól',created:true,start:20,end:26},
      {clipId:'manual',accepted:true,outcome:'Nincs helyzet',created:false,start:31,end:36},
      {clipId:'gone',accepted:true,outcome:'Gól'},{accepted:false}
    ]};
  const {rows}=D.clips([{id:'p',match,clips:[
    {...clip('seed',10),motionStudy:study},
    {...clip('yes',20),motionOrigin:'seed',motionOutcome:'Gól'},
    {...clip('manual',30),movementName:'Kereszt'},
    {...clip('old',40),movementName:'  KERESZT ',motionOutcome:'Védés'},
    {...clip('dupe',50),motionOrigin:'other'},
    {...clip('other',10),motionStudy:{...study,user:'someone else'}},
    {...clip('def',70),category:'Védekezés'},
    clip('blank',80)
  ]}],env);
  assert.equal(rows.length,5);
  assert.ok(rows.every(r=>r.clock==null));
  const groups=D.groups(items(rows),false);
  assert.equal(groups.length,1);
  const t=groups[0];
  assert.deepEqual([t.n,t.goals,t.rate,t.share],[4,1,.5,.25]);
  assert.equal(t.counts.get('Fault'),1);
  assert.equal(t.counts.get('Nincs helyzet'),1);
  assert.equal(t.counts.get('Védés'),1);
});
test('newest video snapshot wins, only a linked identical recording can supply match time',()=>{
  const p={id:'game',owner:'coach',videoName:'a.mp4',updatedAt:'2026-11-12',driveFileId:'A'};
  const remote={id:p.id,video_name:'a.mp4',updated_at:'2026-11-15',match_data:{_clipAgeGroup:'U16'},
    clips:[{id:1,category:'Támadás',start:201,end:210}]};
  const project=D.projects([p,{...p,id:'hidden',owner:'other'}],[remote],'coach');
  assert.equal(project.length,1);
  assert.equal(project[0].driveFileId,'A');
  const linked=id=>D.clips(project,{...env,link:()=>({...match,analysisDriveVideo:{id}}),
    clockAt:end=>({abs:end-40,period:1})}).rows[0];
  assert.equal(linked('B').clock,null);
  assert.equal(linked('A').clock.abs,170);
  assert.equal(D.projects([p],[{...remote,video_name:'b.mp4'}],'coach')[0].driveFileId,'');
  assert.equal(D.projects([p],[{...remote,updated_at:'2026-10-12'}],'coach')[0],p);
});
test('no recorded endings is not zero percent, unmarked outcomes stay separate',()=>{
  const t=D.totals(['Fault','Nincs helyzet','Kiharcolt 7 m','Folytatás',''].map(outcome=>({outcome})));
  assert.equal(t.closed,0);
  assert.equal(t.rate,null);
  assert.equal(t.share,0);
  assert.equal(t.counts.get(''),1);
  assert.equal(D.totals([]).share,null);
});
test('annotations merge by user and latest individual change including a reset',()=>{
  const a={user:'coach',items:{a:{at:50,data:{skip:true}},b:{at:150,data:{skip:true}}}};
  const b={user:'coach',items:{a:{at:100,data:null},b:{at:100,data:null}}};
  const other={user:'other',items:{c:{at:200,data:{}}}};
  const log=D.mergeLog('coach',b,other,a);
  assert.equal(log.items.a.data,null);
  assert.equal(log.items.b.data.skip,true);
  assert.equal(log.items.c,undefined);
  assert.equal(D.mergeLog('other',log),undefined);
  assert.equal(a.items.a.data.skip,true);
});
test('export quotes cells, escapes formula prefixes and preserves Hungarian text',()=>{
  const csv=D.csv([['=bad',' +1','Helyzet; "jó"',42]]);
  assert.equal(csv,'\uFEFF"\'=bad";"\' +1";"Helyzet; ""jó""";"42"');
});

test('suspensions carry across a half even though possessions cannot',()=>{
  const {rows}=D.archive([{...match,events:[
    event(1,'home','penalty','2 perc',null,1,1790),
    event(2,'home','shot','Gól',a,2,20),
    event(3,'home','shot','Gól',b,2,140)]}],env);
  assert.deepEqual(rows.map(r=>r.strength),['disadvantage','even']);
});
test('identified attackers take priority over the opponent folder and the logged override wins',()=>{
  const p={id:'p',match,clips:[{id:'cut',category:'Támadás',attackPlayers:[{side:'home'}],
    movementName:'Kereszt',analysisTeam:match.awayName}]};
  const {rows}=D.clips([p],env);
  assert.equal(rows[0].team,match.homeName);
  const log={user:'coach',items:{[rows[0].key]:{data:{team:match.awayName},at:1}}};
  assert.equal(D.annotate(rows[0],log,'coach').team,match.awayName);
});
