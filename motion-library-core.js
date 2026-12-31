/* Coach's movement log. Inputs are never changed, including locked matches. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KSMotionData = api;
})(globalThis, function () {
  'use strict';
  const list = a => Array.isArray(a) ? a.filter(Boolean) : [];
  const clean = s => String(s ?? '').normalize('NFC').trim().replace(/\s+/g,' ');
  const norm = s => clean(s).toLocaleLowerCase('hu-HU');
  const number = n => n != null && n !== '' && Number.isFinite(+n) && +n >= 0 ? +n : null;
  const finished = ['Gól','Védés','Kapufa','Mellé / fölé','Sánc','Labdavesztés'];
  const outcomes = [...finished,'Kiharcolt 7 m','Fault','Nincs helyzet','Folytatás',''];
  const outcome = s => {
    const n = norm(s);
    if (['mellé','fölé','mellé/fölé'].includes(n)) return 'Mellé / fölé';
    if (n === 'kiharcolt 7m') return 'Kiharcolt 7 m';
    return outcomes.find(o => norm(o) === n) || '';
  };
  const time = sec => number(sec) == null ? '—' :
    [Math.floor(sec/60),Math.floor(sec%60)].map(n=>String(n).padStart(2,'0')).join(':');
  function parseTime(value) {
    const parts = clean(value).match(/^(\d{1,3}):([0-5]\d)$/);
    return parts ? +parts[1]*60 + +parts[2] : null;
  }
  function gameClock(e) {
    const p = Number(e.period) || 1;
    let s = number(e.seconds) ?? parseTime(e.time);
    if (s == null || ![1,2].includes(p)) return null;
    // The app resets seconds at half time. Some older imports use absolute minutes.
    if (p === 2 && s > 1800) s -= 1800;
    return s <= 1800 ? {period:p,abs:(p-1)*1800+s} : null;
  }
  // 30:00 at the first half buzzer still belongs in the last bin of that half.
  const bucket = c => c ? (c.period-1)*6 + Math.min(5,Math.floor((c.abs-(c.period-1)*1800)/300)) : -1;
  function date(value) {
    const parts = clean(value).match(/(\d{4})[.\/-]\s*(\d{1,2})[.\/-]\s*(\d{1,2})/);
    return parts ? [parts[1],...parts.slice(2).map(p=>p.padStart(2,'0'))].join('-') : '';
  }
  function age(value) {
    const a=norm(value);
    const m=a.match(/(?:^|[^a-z0-9])f?u?\s*(1[2468]|20)(?:\D|$)/);
    return m ? 'FU'+m[1] : a.includes('felnőtt') ? 'Felnőtt' : '';
  }
  const sides=['home','away'];
  const sideOf=(m,team)=>sides.find(side=>norm(m?.[side+'Name'])===norm(team) && norm(team));
  function fixture(source,id,m,title,env,project) {
    const teams = sides.map(side=>clean(m[side+'Name']));
    const label = teams.every(Boolean) ? teams.join(' – ') : clean(m.matchName||title)||'Névtelen mérkőzés';
    const ages = sides.map((side,i)=>age(m[side+'AgeGroup']) || age(m.ageGroup) ||
      age(teams[i]) || age(m.league) || age(project?.ageGroup) || age(env.age?.(m,side)));
    return {source,id:String(id),key:source+'/'+id,match:m,project,teams,ages,date:date(m.date),label,
      title:clean(title),age:age(m.ageGroup)||age(m.league)||age(project?.ageGroup)};
  }
  const figure = (f,name='') => ({name:clean(f?.name||name),id:clean(f?.id),
    variantId:clean(f?.variantId),variant:clean(f?.variantName)});
  function archive(matches, env) {
    const rows=[], games=[], seen=new Set();
    for (const m of list(matches)) {
      if (m.id==null || seen.has(String(m.id))) continue;
      seen.add(String(m.id));
      const game = fixture('archive',m.id,m,m.matchName,env);
      games.push(game);
      const periods = new Map();
      for (const [i,e] of list(m.events).entries()) {
        const period=Number(e.period)||1, clock=gameClock(e);
        if (!periods.has(period)) periods.set(period,[]);
        periods.get(period).push({...e,period,seconds:clock?clock.abs-(period-1)*1800:e.seconds,
          _clock:clock,_key:e.id??('event-'+i)});
      }
      // A missed shot at the buzzer cannot rebound into the next half.
      for (const [period,events] of [...periods].sort(([a],[b])=>a-b)) {
        const carried=(periods.get(period-1)||[]).filter(e=>e.group==='penalty'&&e.result==='2 perc'&&e.seconds>1680);
        const possessions = env.derive([...carried,...events]);
        const marks = new Map();
        for (const e of events) {
          if (!e.possessionId || e.team!==e.possessionTeam || !e.playbookFigure?.name) continue;
          if (!marks.has(e.possessionId)) marks.set(e.possessionId,new Map());
          const f=figure(e.playbookFigure);
          marks.get(e.possessionId).set(JSON.stringify([f.id||norm(f.name),f.variantId||'base']),f);
        }
        for (const p of possessions) {
          if (!sides.includes(p.team)) continue;
          const e=p.endEvent, clock=e._clock;
          const choices=Array.from(marks.get(p.id)?.values()||[]);
          const video=number(e.videoTime) ?? (clock ? number(env.videoAt?.(clock.abs,clock.period,m)) : null);
          rows.push({key:JSON.stringify(['a',game.id,p.team,e._key]),game,team:game.teams[sides.indexOf(p.team)],
            clock,video,figure:choices.length===1?choices[0]:figure(),choices,
            outcome:p.endType==='Lövés'?outcome(e.result):'Labdavesztés',
            detail:[p.outcome,e.team===p.team && e.playerNum?'#'+e.playerNum+' '+(e.playerName||''):''].filter(Boolean).join(' · '),
            defense:p.defenseSystem,attack:p.attackType,strength:p.strengthCode,strengthLabel:p.strengthLabel});
        }
      }
    }
    return {rows,games};
  }
  // One project snapshot per id. A local file reference is valid only for the same recording.
  function projects(local,remote,user) {
    const byId=new Map();
    for (const p of list(local)) {
      if (p.id!=null && (!p.owner || p.owner===user)) byId.set(String(p.id),p);
    }
    for (const r of list(remote)) {
      if (r.id==null || r.user_id && r.user_id!==user) continue;
      const prev=byId.get(String(r.id)), m=r.match_data||{};
      if (prev && (Date.parse(prev.updatedAt)||0)>=(Date.parse(r.updated_at)||0)) continue;
      byId.set(String(r.id), {id:r.id,title:r.title,clips:r.clips,match:m,updatedAt:r.updated_at,
        videoName:r.video_name,selectedSides:m._clipSelectedSides,ageGroup:m._clipAgeGroup||prev?.ageGroup,
        driveFileId:'_clipDriveFileId' in m ? m._clipDriveFileId :
          (prev?.videoName===r.video_name?prev?.driveFileId:'')});
    }
    return [...byId.values()];
  }
  const rangeMatches = (a,b) => Math.abs(a.start-b.start)<.002 && Math.abs(a.end-b.end)<.002;
  function clips(projects,env) {
    const rows=[],games=[];
    for (const project of list(projects)) {
      const match=env.link?.(project);
      const m=match||project.match||{};
      const game=fixture('clips',project.id,m,project.title,env,project);
      games.push(game);
      const all=new Map(list(project.clips).filter(c=>c.id!=null).map(c=>[String(c.id),c]));
      const accepted=new Map(), seeds=new Map();
      for (const [id,c] of all) {
        const s=c.motionStudy;
        if (s?.version!==1 || s.user!==env.user || !rangeMatches(s,c)) continue;
        seeds.set(id,s);
        for (const d of list(s.decisions)) {
          const key=String(d.clipId), target=all.get(key);
          if (!d.accepted || !target || target.motionStudy?.user && target.motionStudy.user!==env.user) continue;
          if (d.created && !rangeMatches(target,d)) continue;
          if (!accepted.has(key) || !accepted.get(key).outcome)
            accepted.set(key,{...s,outcome:d.outcome});
        }
      }
      const selected=sides.filter(side=>project.selectedSides?.[side]);
      for (const [id,c] of all) {
        const s=seeds.get(id)||accepted.get(id);
        if (!s && (c.motionOrigin || c.motionStudy?.user && c.motionStudy.user!==env.user)) continue;
        const f=figure(s?.figure||(!s && c.playbookFigure),s?.name||c.movementName||c.figurativeFolder||c.folderName);
        if (!s && !f.name && c.category!=='Támadás' && c.tacticalCategory!=='Figurális játékok') continue;
        // analysisTeam was originally the opposition dossier, often defaulting
        // to the opponent. Explicit attackers are better evidence of possession.
        const players=[...new Set(list(c.attackPlayers).map(p=>p.side).filter(x=>sides.includes(x)))];
        const attackingTeam=players.length===1?(project.match||m)[players[0]+'Name']:'';
        const team=clean(s?.team||attackingTeam||c.analysisTeam||(selected.length===1?m[selected[0]+'Name']:''));
        const video=number(c.start),end=number(c.end);
        // A clip offset includes breaks and pre-match footage. Require a verified clock mapping.
        const clock=gameClock({period:c.period,seconds:c.gameSeconds}) ||
          (end!=null && project.driveFileId && project.driveFileId===match?.analysisDriveVideo?.id ?
            env.clockAt?.(end,match)||null : null);
        rows.push({key:JSON.stringify(['c',game.id,id]),game,team,video,end,clock,figure:f,choices:[],
          outcome:outcome(s?s.outcome:c.motionOutcome),detail:clean(c.note),
          defense:c.defenseSystem||'',attack:c.attackType||c.attackSubtype||'',strength:c.strengthCode||''});
      }
    }
    return {rows,games};
  }
  function mergeLog(user,...logs) {
    const items=Object.create(null);
    for (const log of logs) {
      if (!user || log?.user!==user) continue;
      for (const [key,item] of Object.entries(log.items||{})) {
        if (Number.isFinite(item?.at) && (!items[key] || items[key].at<item.at)) items[key]=item;
      }
    }
    return Object.keys(items).length?{user,items}:undefined;
  }
  function annotate(raw,log,user) {
    const entry=log?.user===user ? log.items?.[raw.key] : null;
    const patch=entry?.data;
    const team=patch?.team??raw.team, game=raw.game,side=sideOf(game.match,team);
    const index=sides.indexOf(side);
    const main={figure:patch?.figure||raw.figure,outcome:patch?.outcome??raw.outcome,
      clock:patch?.clock===undefined?raw.clock:patch.clock};
    const marks=patch?.skip?[]:[main,...list(patch?.extra)].filter(x=>x.figure?.name);
    return {...raw,raw,team,marks,main,entry,skip:!!patch?.skip,
      age:game.ages[index]||game.age,opponent:index===-1?'':game.teams[1-index],
      conflict:!patch?.skip&&!main.figure.name&&raw.choices.length>1};
  }
  const expand = rows => rows.flatMap(row=>row.marks.map(mark=>({...mark,row})));
  function totals(items) {
    const counts=new Map(outcomes.map(o=>[o,0]));
    for (const item of items) {
      const o=outcome(item.outcome);
      counts.set(o,counts.get(o)+1);
    }
    const n=items.length, goals=counts.get('Gól'), closed=finished.reduce((a,k)=>a+counts.get(k),0);
    return {items,n,goals,closed,counts,rate:closed?goals/closed:null,share:n?goals/n:null};
  }
  const label = (f,variants) => [f.name,variants?f.variant:''].filter(Boolean).join(' · ');
  function groups(items,variants) {
    const map=new Map();
    for (const item of items) {
      const title=label(item.figure,variants),key=norm(title);
      if (!map.has(key)) map.set(key,{key,title,items:[]});
      map.get(key).items.push(item);
    }
    return [...map.values()].map(g=>({...g,...totals(g.items)}))
      .sort((a,b)=>b.n-a.n||a.title.localeCompare(b.title,'hu'));
  }
  function csv(rows) {
    return '\uFEFF'+rows.map(row=>row.map(cell=>{
      const s=String(cell??'');
      return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"';
    }).join(';')).join('\r\n');
  }
  return {clean,norm,time,parseTime,gameClock,bucket,outcomes,finished,archive,projects,clips,mergeLog,
    annotate,expand,totals,label,groups,csv};
});
