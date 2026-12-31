/* Mozgástár — the same review and breakdown for two separate sources. */
(() => {
  'use strict';
  const D=window.KSMotionData;
  const uid=()=>String(cloudUser?.id||'local');
  const dialog=document.createElement('dialog');
  dialog.id='ml-dialog';
  dialog.setAttribute('aria-labelledby','ml-heading');
  dialog.innerHTML=`
  <div class="ml-top">
    <div><small>KÉZISTAT &nbsp; / &nbsp; EDZŐI ESZKÖZÖK</small><h2 id="ml-heading">Mozgástár</h2></div>
    <div class="ml-tabs" id="ml-tabs" role="group" aria-label="Adatforrás">
      <button id="ml-archive">Archívum · támadások</button>
      <button id="ml-clips">Videóvágó · jelenetek</button>
    </div>
    <button id="ml-return" hidden>← Összesítő</button>
    <button id="ml-close" aria-label="Mozgástár bezárása">Bezárás</button>
  </div>
  <div class="ml-scroll" id="ml-scroll">
    <div id="ml-notice" role="status"></div>
    <div id="ml-dashboard">
      <div class="ml-tools">
        <p id="ml-about"></p>
        <div class="ml-actions">
          <button id="ml-classic">Playbook STAT</button>
          <button id="ml-refresh">Frissítés</button>
          <button id="ml-csv">CSV mentése</button>
        </div>
      </div>
      <section class="ml-box">
        <div class="ml-filters" id="ml-filters">
          <label>Csapat<select id="ml-team"></select></label>
          <label>Korosztály<select id="ml-age"></select></label>
          <label>Mérkőzés / projekt<select id="ml-game"></select></label>
          <label>Mozgás<select id="ml-focus"></select></label>
          <label>Időszak<select id="ml-period"></select></label>
        </div>
        <div class="ml-tools">
          <button id="ml-more" aria-expanded="false" aria-controls="ml-extra">További szűrők</button>
          <label class="ml-check"><input id="ml-variants" type="checkbox"> Változatok külön</label>
          <button id="ml-reset">Szűrők törlése</button>
        </div>
        <div class="ml-filters" id="ml-extra" hidden>
          <label>Ellenfél<select id="ml-opponent"></select></label>
          <label>Kezdőnap<input type="date" id="ml-from"></label>
          <label>Zárónap<input type="date" id="ml-to"></label>
          <label>Védelem<select id="ml-defense"></select></label>
          <label>Létszám<select id="ml-strength"></select></label>
          <label>Támadástípus<select id="ml-attack"></select></label>
        </div>
      </section>
      <div id="ml-coverage"></div>
      <div class="ml-metrics" id="ml-metrics"></div>
      <section class="ml-box">
        <div class="ml-title"><h3>Mozgások és kimenetelek</h3><span id="ml-summary"></span></div>
        <p>A névre kattintva az egész nézetet a mozgásra szűrheted. A darabszámok megnyitják a jeleneteket.</p>
        <div class="ml-table" id="ml-results"></div>
        <p class="ml-hint">A lezárt mozgások lövéssel vagy labdavesztéssel értek véget. A fault, a kiharcolt hetes, a helyzet nélküli és a folytatódó játék, valamint a hiányzó kimenetel csak az összes indításba számít bele.</p>
      </section>
      <div class="ml-charts">
        <section class="ml-box"><div class="ml-title"><h3>Mikor játszottuk?</h3><span id="ml-time-label"></span></div>
          <p>Ötperces bontás a befejezés ideje szerint. A zöld rész a gólokat mutatja.</p>
          <div class="ml-bars" id="ml-bars"></div><div id="ml-unknown"></div>
        </section>
        <section class="ml-box"><div class="ml-title"><h3>Mi lett belőle?</h3><span id="ml-out-label"></span></div>
          <div id="ml-outcomes"></div>
        </section>
      </div>
      <section class="ml-box"><div class="ml-title"><h3 id="ml-game-heading">Mérkőzésenként</h3><span id="ml-count"></span></div>
        <div class="ml-table" id="ml-games"></div>
      </section>
    </div>
    <section id="ml-review" hidden>
      <div class="ml-tools">
        <div><h3 id="ml-context"></h3><p id="ml-position"></p></div>
        <div class="ml-actions">
          <button id="ml-prev" aria-label="Előző jelenet">← Előző</button>
          <button id="ml-next">Következő →</button>
        </div>
      </div>
      <div class="ml-review-grid">
        <div class="ml-box">
          <h3 id="ml-game-name"></h3><p id="ml-scene"></p>
          <video id="ml-video" controls playsinline preload="metadata"></video>
          <div id="ml-video-status" role="status"></div>
          <div class="ml-actions">
            <button id="ml-replay" class="ml-main">▶ Újra</button>
            <label id="ml-before-label">Előzmény<select id="ml-before"><option>8</option><option selected>15</option><option>20</option><option>30</option><option>45</option></select></label>
            <button id="ml-drive">Drive-kapcsolat</button>
            <button id="ml-browse">Videó a gépről</button>
            <input id="ml-file" type="file" accept="video/*" hidden>
          </div>
          <label class="ml-jump">Ugrás a jelenethez<select id="ml-jump"></select></label>
        </div>
        <div class="ml-box">
          <h3>Mozgás jelölése</h3><p id="ml-original"></p>
          <label id="ml-side-label">Támadó csapat<input id="ml-side" list="ml-teams" maxlength="100"><datalist id="ml-teams"></datalist></label>
          <div id="ml-marks"></div>
          <datalist id="ml-names"></datalist>
          <div class="ml-actions"><button id="ml-add">+ Még egy mozgás</button>
            <button id="ml-skip">Nem figurális</button></div>
          <div class="ml-save">
            <button class="ml-main" id="ml-advance">Mentés és következő</button>
            <button id="ml-save">Mentés</button>
            <button id="ml-restore">Eredeti adatok visszaállítása</button>
          </div>
          <div id="ml-saved" role="status"></div>
          <p>A jelölés a Mozgástárban marad. Az eredeti jegyzőkönyv és a kivágott jelenet változatlan. Az időt a mérkőzés elejétől add meg, például a második félidő 6. percénél 36:00-t.</p>
        </div>
      </div>
    </section>
  </div>`;
  document.body.append(dialog);
  const $=id=>document.getElementById('ml-'+id);
  const element=(tag,cls='',text)=>{
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    return el;
  };
  function button(text,fn,cls='') {
    const b=element('button',cls,text);
    b.type='button'; b.onclick=fn;
    return b;
  }
  function options(select,items,value='') {
    select.replaceChildren();
    for (const [k,v] of items) {
      const o=element('option','',v);
      o.value=k;
      select.append(o);
    }
    select.value=value;
    if (select.selectedIndex<0) select.selectedIndex=0;
  }
  const unique=a=>[...new Set(a.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'hu'));
  const pct=n=>n==null?'—':(100*n).toLocaleString('hu-HU',{maximumFractionDigits:1})+'%';
  const result=s=>s||'Nincs megadva';
  const join=a=>a.filter(Boolean).join(' · ');
  const gameTitle=g=>join([g.date,g.label,g.project&&g.title!==g.label?g.title:'']);
  const strength={even:'Azonos létszám',advantage:'Emberelőny',disadvantage:'Emberhátrány'};
  const binLabel=i=>(5*i)+'–'+(5*i+5)+'′';
  const own=team=>isBudaiFarkasokTeam(team);
  let state=null,review=null;
  const current=s=>!!s&&state===s&&s.user===uid()&&dialog.open;
  const note=text=>{$('notice').textContent=text;};
  function authChanged() {
    if (state && state.user!==uid()) close(true);
  }
  function close(force=false) {
    if (!force && !canLeave()) return;
    state=null; review=null; release(); dialog.close();
    for (const key of ['results','games','marks','jump','names','teams','coverage','metrics','outcomes','bars','unknown',
      'context','scene','game-name','original','position','team','age','game','focus','opponent','defense','attack']) $(key).replaceChildren();
    $('side').value='';
  }
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('cancel',e=>{ e.preventDefault(); if(review)back();else close(); });
  $('close').onclick=()=>close();
  $('return').onclick=()=>back();
  $('classic').onclick=()=>{close();window.KSFigure.report(false);};
  $('archive').onclick=()=>open('archive');
  $('clips').onclick=()=>open('clips');
  $('refresh').onclick=()=>open(state.source);
  $('more').onclick=()=>{
    $('extra').hidden=!$('extra').hidden;
    $('more').setAttribute('aria-expanded',String(!$('extra').hidden));
  };
  function clockAt(sec,m) {
    const first=officialClockAnchors(m,1), second=officialClockAnchors(m,2);
    if (!first.length || !second.length || sec<first[0].videoTime) return null;
    const period=sec>=second[0].videoTime?2:1, t=officialGameTimeAtVideo(sec,period,m);
    if (!t || t.estimated && (t.abs===period*1800 || t.abs===(period-1)*1800)) return null;
    return {period,abs:Math.floor(t.abs),estimated:t.estimated};
  }
  async function loadProjects(s) {
    const remote=[];
    if (cloudClient && cloudUser) {
      try {
        for (let i=0;;i+=100) {
          const {data,error}=await cloudClient.from('video_clip_projects')
            .select('id,title,match_data,clips,video_name,updated_at').eq('user_id',s.user)
            .order('updated_at',{ascending:false}).order('id').range(i,i+99);
          if (!current(s)) return [];
          if (error) throw error;
          remote.push(...(data||[]));
          if (!data || data.length<100) break;
        }
      } catch {
        s.warnings.push('A felhőből nem sikerült minden videóprojektet betölteni. A kimutatás hiányos lehet.');
      }
    }
    return D.projects(clipLocalProjects(),remote,s.user);
  }
  async function open(source='archive') {
    if (!canLeave()) return;
    const s=state={user:uid(),source,warnings:[],catalog:[]};
    if (!dialog.open) dialog.showModal();
    $('review').hidden=$('return').hidden=$('dashboard').hidden=true;
    $('tabs').hidden=false;
    $('scroll').scrollTop=0;
    for (const key of ['clips','archive']) $(key).setAttribute('aria-pressed',String(key===source));
    note('Mérkőzések és mozgások betöltése…');
    try {
      const disk=JSON.parse(localStorage.getItem('handball_db')||'null');
      const latest=D.mergeLog(s.user,db.motionLibrary,disk?.motionLibrary);
      if (latest) db.motionLibrary=latest;
      const env={user:s.user,derive:recalculateDerivedEventData,videoAt:officialVideoTimeAtGame,
        age:careerInferMatchAgeGroup,clockAt};
      // Allow the dashboard to open even if the Playbook service is slow.
      window.KSFigure.attackPlays(s.user).then(plays=>{
        if (!current(s)) return;
        s.catalog=plays;
        if (review) fillNames();
      }).catch(()=>{
        if (!current(s)) return;
        s.warnings.push('A Playbook nem érhető el. A mozgás nevét kézzel is beírhatod.');
        note(join(s.warnings));
      });
      if (source==='archive') s.data=D.archive(db.matches,env);
      else {
        const projects=await loadProjects(s);
        if (!current(s)) return;
        const links=window.kezistatLinkedMatches(projects);
        s.data=D.clips(projects,{...env,link:p=>links.get(p.id)});
      }
      if (!current(s)) return;
      s.data.games.sort((a,b)=>b.date.localeCompare(a.date)||a.label.localeCompare(b.label,'hu'));
      const order=new Map(s.data.games.map((g,i)=>[g.key,i]));
      s.data.rows.sort((a,b)=>order.get(a.game.key)-order.get(b.game.key)||
        (a.clock?.abs??a.video??Infinity)-(b.clock?.abs??b.video??Infinity));
      $('about').textContent=source==='archive'?
        'A lezárt támadások és a hozzájuk jelölt figurák. A videóvágó jelenetei külön láthatók.':
        'Kézi vágások, minták és elfogadott találatok. Ha hiányzik egy régi klip, válaszd az összes csapatot és ellenőrizd, ki támadott.';
      $('game-heading').textContent=source==='archive'?'Mérkőzésenként':'Videóprojektenként';
      $('dashboard').hidden=false;
      note(join(s.warnings));
      reset();
    } catch (e) {
      if (current(s)) note('Betöltési hiba. '+e.message);
    }
  }
  function reset() {
    for(const id of ['from','to','game','focus','age','attack','opponent','defense','strength']) $(id).value='';
    $('variants').checked=false;
    options($('period'),[['','Teljes mérkőzés'],['p1','1. félidő'],['p2','2. félidő'],
      ...Array.from({length:12},(_,i)=>[String(i),binLabel(i)]),['-1','Nincs játékidő']]);
    render(true);
  }
  $('reset').onclick=reset;
  for (const id of ['team','age','game','period','focus','variants','opponent','defense','strength','attack','from','to']) {
    $(id).onchange=()=>{
      if (id==='team') for (const other of ['age','game','opponent']) $(other).value='';
      if (['age','opponent','from','to'].includes(id)) $('game').value='';
      if (id==='variants') $('focus').value='';
      render();
    };
  }
  function filterOptions(id,items,title,format=v=>v) {
    options($(id),[['',title],...unique(items).map(v=>[v,format(v)])],$(id).value);
  }
  const inPeriod=clock=>{
    const f=$('period').value;
    return !f || (f.startsWith('p')?f==='p'+clock?.period:f===String(D.bucket(clock)));
  };
  function render(initial=false) {
    const s=state,all=s.data.rows.map(r=>D.annotate(r,db.motionLibrary,s.user));
    const teams=unique([...s.data.games.flatMap(g=>g.teams),...all.map(r=>r.team)]);
    const budai=teams.some(own);
    options($('team'),[['','Összes csapat'],...(budai?[['@own','Budai Farkasok · minden név']]:[]),
      ...teams.map(t=>[t,t]),...(!all.some(r=>!r.team)?[]:[['@none','Nincs csapat']])],
      initial?(budai?'@own':''):$('team').value);
    const team=$('team').value,matchTeam=t=>!team||(team==='@own'?own(t):team==='@none'?!t:t===team);
    const byTeam=all.filter(r=>matchTeam(r.team));
    filterOptions('age',byTeam.map(r=>r.age||'Ismeretlen'),'Mindegyik');
    const age=$('age').value,ageFits=a=>!age || (a||'Ismeretlen')===age;
    const byAge=byTeam.filter(r=>ageFits(r.age));
    filterOptions('opponent',byAge.map(r=>r.opponent),'Összes ellenfél');
    const opp=$('opponent').value,from=$('from').value,to=$('to').value;
    const inDate=g=>(!from||g.date>=from)&&(!to||g.date&&g.date<=to);
    const byDate=byAge.filter(r=>inDate(r.game)&&(!opp||opp===r.opponent));
    const included=new Set(byDate.map(r=>r.game));
    const fixtures=s.data.games.filter(g=>included.has(g)||inDate(g)&&
      g.teams.some((t,i)=>matchTeam(t)&&ageFits(g.ages[i])&&(!opp||opp===g.teams[1-i])));
    options($('game'),[['',s.source==='archive'?'Összes mérkőzés':'Összes projekt'],
      ...fixtures.map(g=>[g.key,gameTitle(g)])],$('game').value);
    const game=$('game').value;
    const games=fixtures.filter(g=>!game||g.key===game);
    const base=byDate.filter(r=>!game||game===r.game.key);
    for(const id of ['defense','strength','attack']) {
      filterOptions(id,base.map(r=>r[id]),'Mindegyik',v=>id==='strength'?strength[v]||v:v);
      $(id).disabled=!base.some(r=>r[id]);
    }
    const rows=base.filter(r=>['defense','strength','attack'].every(id=>!$(id).value||$(id).value===r[id])&&
      (r.marks.length?r.marks.some(m=>inPeriod(m.clock)):inPeriod(r.main.clock)));
    const variants=$('variants').checked;
    const allItems=D.expand(rows).filter(x=>inPeriod(x.clock));
    const groups=D.groups(allItems,variants);
    options($('focus'),[['','Összes mozgás'],...groups.map(g=>[g.key,g.title+' ('+g.n+')'])],$('focus').value);
    const focus=groups.find(g=>g.key===$('focus').value);
    const items=focus?focus.items:allItems;
    const total=D.totals(items);
    const scope=focus?.title||'Összes mozgás';
    s.report={rows,items,groups:focus?[focus]:groups,games,scope};
    coverage(rows,base,all,focus);
    metrics(total,s.report.groups.length,scope);
    table(s.report.groups,total);
    charts(items,scope,total);
    matchList(s.report);
    $('csv').disabled=!items.length;
  }
  const change=(id,key)=>{$(id).value=$(id).value===key?'':key;render();$('scroll').scrollTop=0;};
  const pending=r=>!r.skip&&!r.marks.length;
  const missing=r=>r.marks.some(m=>!m.outcome);
  function coverage(rows,base,all,focus) {
    const host=$('coverage'),remaining=rows.filter(pending),unknown=rows.filter(missing);
    const n=rows.length-remaining.length;
    const lead=element('div');
    lead.append(element('strong','',n+' / '+rows.length+' feldolgozva'+(focus?' · minden mozgás együtt':'')),
      element('p','',rows.length?join([rows.filter(r=>r.marks.length).length+' megjelölve',
        rows.filter(r=>r.skip).length+' nem figurális',rows.some(r=>r.conflict)?'Eltérő jelölések ellenőrzésre várnak':'']):
        all.length?(base.length?'Nincs jelenet ebben az időszakban vagy szűrésben.':'Nincs ilyen jelenet. Ellenőrizd a csapatot és a szűrőket.'):
          (state.source==='archive'?'Az Archívumban még nincs lezárt támadás.':'Még nincs mentett támadás vagy elnevezett mozgás a Videóvágóban.')));
    host.replaceChildren(lead);
    const actions=element('div','ml-actions');
    if (!rows.length&&all.length) actions.append(button('Összes jelenet',()=>{
      reset();$('team').value='';render();
    }));
    if (unknown.length) actions.append(button('Kimenetel hiányzik ('+unknown.length+')',()=>start(unknown,'Hiányzó kimenetelek')));
    if (rows.length) actions.append(button('Mind átnézem',()=>start(rows,'Minden jelenet'),remaining.length?'':'ml-main'));
    if (remaining.length) actions.append(button('Jelölés indítása ('+remaining.length+')',()=>start(remaining,'Jelöletlen jelenetek'),'ml-main'));
    host.append(actions);
  }
  function drill(items,title) {
    start([...new Set(items.map(x=>x.row))],title);
  }
  function metrics(t,n,scope) {
    const host=$('metrics');
    host.replaceChildren();
    for (const [title,value,sub,items] of [
      ['Indítás',t.n,n+' mozgás',t.items],
      ['Gól',t.goals,t.closed+' lezárt mozgás',t.items.filter(i=>i.outcome==='Gól')],
      ['Gól / indítás',pct(t.share),t.goals+' / '+t.n,t.items],
      ['Gól / lezárt',pct(t.rate),t.goals+' / '+t.closed,t.items.filter(i=>D.finished.includes(i.outcome))]
    ]) {
      const b=button('',()=>drill(items,join([scope,title])));
      b.append(element('span','',title),element('strong','',value),element('small','',sub));
      b.disabled=!items.length;
      host.append(b);
    }
  }
  function grid(host,headings) {
    const table=element('table'),thead=element('thead'),head=element('tr'),body=element('tbody');
    for (const header of headings) head.append(element('th','',header));
    thead.append(head); table.append(thead,body); host.replaceChildren(table);
    return cells=>{
      const row=element('tr');
      for (const c of cells) {
        const td=element('td');
        if (typeof c==='object') td.append(c); else td.textContent=c;
        row.append(td);
      }
      body.append(row);
    };
  }
  function count(items,title,cls='') {
    if (!items.length) return '—';
    const b=button(items.length,()=>drill(items,title),'ml-num '+cls);
    b.title=title+' · jelenetek';
    b.setAttribute('aria-label',title+' · '+items.length);
    return b;
  }
  function table(groups,total) {
    const host=$('results');
    $('summary').textContent=groups.length+' mozgás · '+total.n+' indítás';
    if (!groups.length) {
      host.replaceChildren(element('div','ml-empty','Még nincs megjelölt mozgás ebben a körben. A jelöléshez nyisd meg a fenti jeleneteket.'));
      return;
    }
    const outcomes=D.outcomes.filter(o=>total.counts.get(o)||['Gól','Labdavesztés','Fault','Nincs helyzet'].includes(o));
    const add=grid(host,['Mozgás','Indítás','Gól / indítás','Gól / lezárt',...outcomes.map(result)]);
    for (const g of groups) {
      add([button(g.title,()=>change('focus',g.key),'ml-link'),count(g.items,g.title),
        pct(g.share),pct(g.rate),...outcomes.map(o=>count(g.items.filter(i=>i.outcome===o),join([g.title,result(o)]),o==='Gól'?'ml-goal':''))]);
    }
  }
  function charts(items,scope,total) {
    $('time-label').textContent=$('out-label').textContent=scope;
    const bins=Array.from({length:12},(_,i)=>items.filter(x=>D.bucket(x.clock)===i));
    const max=Math.max(1,...bins.map(a=>a.length)),bars=$('bars');
    bars.replaceChildren();
    for (const [i,group] of bins.entries()) {
      const t=D.totals(group);
      const b=button('',()=>drill(group,join([scope,binLabel(i)])));
      const bar=element('span','ml-bar'),goals=element('span');
      bar.style.height=(t.n/max*91)+'px';
      goals.style.height=(100*(t.share||0))+'%'; bar.append(goals);
      b.disabled=!t.n;
      b.title=binLabel(i)+' · '+t.n+' indítás · '+t.goals+' gól';
      b.setAttribute('aria-label',b.title);
      b.append(element('b','',t.n||'·'),bar,element('small','',binLabel(i)));
      bars.append(b);
    }
    const unknown=items.filter(x=>!x.clock),extra=$('unknown');
    extra.replaceChildren();
    if (unknown.length) extra.append(button('Játékidő nélkül ('+unknown.length+')',()=>drill(unknown,join([scope,'Játékidő nélkül'])),'ml-link'));
    if (items.some(x=>x.clock?.estimated)) extra.append(element('p','','A ~ jelű időpontokat a videó és a meccsóra szinkronjából becsültük.'));
    const outcomes=$('outcomes');
    outcomes.replaceChildren();
    for (const [o,n] of total.counts) {
      if (!n) continue;
      const b=button('',()=>drill(items.filter(x=>x.outcome===o),join([scope,result(o)])));
      const line=element('span','ml-line'),bar=element('span',o==='Gól'?'ml-scored':'');
      bar.style.width=(100*n/total.n)+'%';
      line.append(bar);
      b.append(element('span','',result(o)),line,element('b','',n),element('small','',pct(n/total.n)));
      outcomes.append(b);
    }
    if (!items.length) outcomes.append(element('p','','Még nincs adat.'));
  }
  const clockText=c=>c?(c.estimated?'~':'')+D.time(c.abs):'—';
  function matchList({rows,items,games,scope}) {
    $('count').textContent=games.length+' · '+scope;
    const add=grid($('games'),['Dátum · mérkőzés','Feldolgozva','Indítás','Gól','Gól / indítás','Gól / lezárt','Jelölés']);
    const entries=new Map(games.map(g=>[g,{rows:[],items:[]}]));
    for (const r of rows) entries.get(r.game).rows.push(r);
    for (const x of items) entries.get(x.row.game).items.push(x);
    for (const [g,data] of entries) {
      const t=D.totals(data.items),todo=data.rows.filter(pending);
      const title=gameTitle(g);
      add([button(title,()=>change('game',g.key),'ml-link'),
        (data.rows.length-todo.length)+' / '+data.rows.length,
        count(t.items,join([title,scope])),count(t.items.filter(x=>x.outcome==='Gól'),join([title,scope,'Gól']),'ml-goal'),
        pct(t.share),pct(t.rate),data.rows.length?button(todo.length?'Jelölés ('+todo.length+')':'Átnézés',
          ()=>start(todo.length?todo:data.rows,title)):'Nincs jelenet']);
    }
  }
  $('csv').onclick=()=>{
    const {items,groups}=state.report;
    const data=[['Forrás',state.source==='archive'?'Archívum':'Videóvágó'],[],
      ['Mozgás','Indítás','Gól / indítás','Gól / lezárt',...D.outcomes.map(result)]];
    for(const g of groups) data.push([g.title,g.n,pct(g.share),pct(g.rate),...D.outcomes.map(o=>g.counts.get(o))]);
    data.push([],['Dátum','Mérkőzés','Projekt','Csapat','Korosztály','Ellenfél','Mozgás','Változat','Kimenetel',
      'Félidő','Meccsidő','Videóidő','Védelem','Létszám','Támadás','Eredeti leírás']);
    for (const {row:r,figure:f,outcome:o,clock:c} of items) {
      data.push([r.game.date,r.game.label,r.game.project?.title,r.team,r.age,r.opponent,f.name,f.variant,
        result(o),c?.period,clockText(c),D.time(r.video),r.defense,r.strengthLabel||strength[r.strength],r.attack,r.detail]);
    }
    clipDownload(new Blob([D.csv(data)],{type:'text/csv;charset=utf-8'}),'mozgasok-'+state.source+'.csv');
  };

  function canLeave() {
    return !review?.dirty || confirm('Elveted a jelenet mentetlen módosításait?');
  }
  function back(force=false) {
    if (!force && !canLeave()) return;
    const top=review.top;
    release(); review=null;
    $('review').hidden=$('return').hidden=true;
    $('tabs').hidden=$('dashboard').hidden=false;
    render();
    $('scroll').scrollTop=top;
  }
  const read=r=>D.annotate(r,db.motionLibrary,state.user);
  const sceneName=r=>join([r.team,r.main.clock?clockText(r.main.clock):r.video!=null?'Videó '+D.time(r.video):'',
    r.skip?'Nem figurális':r.marks.map(m=>join([m.figure.name,m.outcome])).join(' + ')||r.main.outcome]);
  function start(rows,title) {
    if (!rows.length) return;
    review={rows:rows.map(r=>r.raw),title,top:$('scroll').scrollTop,index:-1,dirty:false};
    $('context').textContent=title;
    $('dashboard').hidden=$('tabs').hidden=true;
    $('return').hidden=$('review').hidden=false;
    options($('jump'),rows.map((r,i)=>[String(i),(i+1)+'. '+join([r.game.date,r.game.label,sceneName(r)])]),'0');
    options($('teams'),unique(state.data.games.flatMap(g=>g.teams)).map(t=>[t,t]));
    fillNames();
    show(0);
  }
  function fillNames() {
    const saved=state.data.rows.flatMap(r=>read(r).marks.map(m=>m.figure.name));
    const names=unique([...state.catalog.map(p=>p.name),...saved]);
    const choices=names.map(n=>[n,n]);
    options($('names'),choices);
    if (review) {
      for (const form of review.forms||[]) form.updateChoices();
    }
  }
  function show(i,force=false) {
    if (!force && !canLeave()) { $('jump').value=String(review.index); return; }
    const r=read(review.rows[i]);
    review.index=i; review.row=r; review.forms=[];
    $('position').textContent=(i+1)+' / '+review.rows.length+' jelenet';
    $('jump').value=String(i);
    $('game-name').textContent=gameTitle(r.game);
    $('scene').textContent=join([sceneName(r),r.strengthLabel,r.defense,r.attack]);
    $('prev').disabled=i===0;
    $('next').disabled=i===review.rows.length-1;
    $('advance').textContent=$('next').disabled?'Mentés és befejezés':'Mentés és következő';
    $('before-label').hidden=state.source==='clips';
    $('side-label').hidden=state.source!=='clips';
    $('side').value=r.team;
    $('original').textContent=join([r.skip?'Nem figurális':r.conflict?'Eltérő jelölések, válassz vagy add meg külön a mozgásokat':'',
      r.raw.choices.length>1?r.raw.choices.map(f=>D.label(f,true)).join(' / '):D.label(r.raw.figure,true),
      r.raw.outcome,r.detail,r.entry?.data?'Saját jelölés':'']);
    $('marks').replaceChildren();
    addMark(r.main);
    for (const m of r.marks.slice(1)) addMark(m);
    $('restore').hidden=!r.entry?.data;
    $('saved').textContent='';
    $('scroll').scrollTop=0; review.dirty=false;
    play(r);
  }
  function field(text,control) {
    const label=element('label','',text);
    label.append(control);
    return label;
  }
  function addMark(mark) {
    const panel=element('div','ml-mark');
    const name=element('input'),variant=element('select'),out=element('select'),time=element('input');
    const fill=element('select');
    const initial=mark?.figure;
    name.maxLength=100; name.setAttribute('list','ml-names'); name.placeholder='Pl. Kereszt';
    name.value=initial?.name||'';
    const variantLabel=field('Változat',variant);
    const findPlay=()=>state.catalog.find(p=>String(p.id)===initial?.id && D.norm(name.value)===D.norm(initial.name))||
      state.catalog.find(p=>D.norm(p.name)===D.norm(name.value));
    function setVariants() {
      const p=findPlay(),same=initial&&D.norm(name.value)===D.norm(initial.name);
      const choices=p?window.KSFigure.variants(p).map(v=>[String(v.id),v.name]):[];
      if (same&&initial.variant && !choices.some(([id])=>id===initial.variantId)) choices.push([initial.variantId,initial.variant]);
      options(variant,choices,same?initial.variantId:'base');
      variantLabel.hidden=!choices.length;
    }
    function updateChoices() {
      options(fill,[['','Korábbi mozgás vagy Playbook…'],...Array.from($('names').children,o=>[o.value,o.value])]);
      if (variantLabel.hidden) setVariants();
    }
    name.oninput=setVariants;
    fill.onchange=()=>{ if (fill.value) {name.value=fill.value;setVariants();fill.value='';} };
    updateChoices(); setVariants();
    options(out,D.outcomes.map(o=>[o,result(o)]),mark?.outcome||'');
    time.placeholder='pp:mm';
    time.value=mark?.clock?D.time(mark.clock.abs):'';
    panel.append(field('Gyorsválasztás',fill),field('Mozgás neve',name),variantLabel);
    const line=element('div','ml-pair');
    line.append(field('Kimenetel',out),field('Meccsidő',time));
    panel.append(line);
    const form={updateChoices,read(){
      if (!D.clean(name.value)) {name.focus();throw Error('Válassz mozgást vagy írj be egy nevet.');}
      const p=findPlay(),same=D.norm(initial?.name)===D.norm(name.value);
      const abs=D.parseTime(time.value);
      if (time.value.trim() && (abs==null || abs>3600)) {
        time.focus();throw Error('A meccsidő 00:00 és 60:00 közé essen.');
      }
      const clock=mark?.clock?.abs===abs?mark.clock:abs!=null?{period:abs<1800?1:2,abs}:null;
      return {figure:{name:D.clean(name.value),id:String(p?.id||(same&&initial?.id)||''),
          variantId:variant.value||'',variant:variant.selectedOptions[0]?.textContent||''},
        outcome:out.value,clock};
    }};
    if (review.forms.length) panel.append(button('Mozgás kivétele',()=>{
      review.forms=review.forms.filter(x=>x!==form); panel.remove(); review.dirty=true;
    }));
    $('marks').append(panel);
    review.forms.push(form);
  }
  $('add').onclick=()=>{addMark();review.dirty=true;};
  $('marks').addEventListener('input',()=>{review.dirty=true;});
  $('marks').addEventListener('change',()=>{review.dirty=true;});
  $('side').oninput=()=>{review.dirty=true;};
  $('prev').onclick=()=>show(review.index-1);
  $('next').onclick=()=>show(review.index+1);
  $('jump').onchange=()=>show(Number($('jump').value));
  function changes(r) {
    const [main,...extra]=review.forms.map(form=>form.read());
    if ([main,...extra].filter(m=>m.outcome==='Gól').length>1)
      throw Error('Egy támadáson belül csak egy gól adható meg.');
    const data={};
    for (const key of ['figure','outcome','clock']) {
      if (JSON.stringify(r.raw[key])!==JSON.stringify(main[key])) data[key]=main[key];
    }
    const team=D.clean($('side').value);
    if (state.source==='clips' && team!==r.raw.team) data.team=team;
    if (extra.length) data.extra=extra;
    return Object.keys(data).length?data:null;
  }
  function persist(r,data) {
    if (!current(state)) throw Error('A fiók megváltozott.');
    const user=state.user,prev=db.motionLibrary;
    const disk=JSON.parse(localStorage.getItem('handball_db')||'null');
    const log=D.mergeLog(user,prev,disk?.motionLibrary) || {user,items:Object.create(null)};
    if ((log.items[r.key]?.at||0)!==(r.entry?.at||0))
      throw Error('Ezt a jelölést közben módosították. Nyisd meg újra a Mozgástárat.');
    if (!data && !r.entry?.data) return;
    log.items[r.key]={at:Math.max(Date.now(),(r.entry?.at||0)+1),data};
    db.motionLibrary=log;
    try {
      saveDB();
    } catch {
      db.motionLibrary=prev;
      throw Error('Sikertelen mentés. Ellenőrizd a böngésző szabad tárhelyét.');
    }
  }
  function save(action,next) {
    const {index,row,rows}=review;
    try {
      const data=action==='restore'?null:action==='skip'?{skip:true}:changes(row);
      persist(row,data);
    } catch (e) {
      $('saved').textContent=e.message;
      return;
    }
    review.dirty=false;
    const changed=read(row.raw);
    $('jump').children[index].textContent=(index+1)+'. '+join([row.game.date,row.game.label,sceneName(changed)]);
    fillNames();
    if (next && index+1>=rows.length) {
      back(true);
      note(join([...state.warnings,'A kijelölt sor végére értél. A kimutatás frissült.']));
    } else if (next) show(index+1,true);
    else {
      show(index,true);
      $('saved').textContent=action==='restore'?'Az eredeti adatok láthatók.':'Jelölés mentve a Mozgástárban.';
    }
  }
  $('advance').onclick=()=>save('save',true);
  $('save').onclick=()=>save('save',false);
  $('skip').onclick=()=>save('skip',true);
  $('restore').onclick=()=>save('restore',false);

  const video=$('video');
  let stream=null,seq=0,stopAt=null;
  const status=text=>{$('video-status').textContent=text;};
  function release() {
    seq++; stopAt=null;
    video.onloadedmetadata=video.onerror=null;
    video.pause();video.removeAttribute('src');video.load();
    stream?.release();stream=null;
    $('file').value='';
  }
  function seek(row) {
    const token=seq;
    video.pause();stopAt=null;
    if (row.video==null) {
      status('Nincs videóidő ehhez az eseményhez. A lejátszóban kézzel kereshetsz.');
      return;
    }
    const clip=state.source==='clips';
    const start=clip?row.video:Math.max(0,row.video-Number($('before').value));
    if (Number.isFinite(video.duration) && row.video>=video.duration) {
      status('A jelenet ideje túlmutat a videón. Ellenőrizd a kiválasztott felvételt.');
      return;
    }
    const end=clip&&row.end>start?row.end:row.video+3;
    stopAt=end;
    status('Videó · '+D.time(start)+' – '+D.time(end));
    video.currentTime=start;
    video.play()?.catch(()=>{if(token===seq)status('Az indításhoz nyomd meg a lejátszás gombot.');});
  }
  video.ontimeupdate=()=>{
    if (stopAt!=null && video.currentTime>=stopAt) {
      video.pause(); stopAt=null;
    }
  };
  async function play(row,file=null,connect=false) {
    video.pause();
    const game=row.game;
    if (!file&&!connect&&stream?.game===game.key&&video.readyState>=1&&!video.error) {
      ++seq;seek(row);return;
    }
    release();
    const token=seq,valid=()=>token===seq && review?.row===row && current(state);
    status('Videó keresése…');$('replay').disabled=true;
    try {
      const id=game.project?.id??roomVideoId(game.match);
      if (connect) await requestDriveAccessToken(false);
      if (!file&&!connect) file=await clipGetStoredVideo(id).catch(()=>null);
      if (!valid()) return;
      let src;
      if (file) {
        const url=URL.createObjectURL(file);
        src={url,release:()=>URL.revokeObjectURL(url)};
      } else src=await window.KSAnalysisDrive.reviewStream(game.match,game.project);
      if (!valid()) { src?.release(); return; }
      if (!src) {
        status('Nincs elérhető videó. Csatlakozz a Drive-hoz vagy válassz fájlt. A jelölés videó nélkül is menthető.');
        return;
      }
      stream={...src,game:game.key};
      video.onloadedmetadata=()=>{
        if (!valid()) return;
        $('replay').disabled=false;
        seek(row);
      };
      video.onerror=()=>{
        if (stream?.url===src.url) status('A videó nem játszható le. Ellenőrizd a Drive-kapcsolatot vagy válassz fájlt.');
      };
      video.src=src.url;video.load();
    } catch (e) {
      if (valid()) status('A betöltés nem sikerült. '+e.message+' Választhatsz helyi videót is.');
    }
  }
  $('replay').onclick=()=>seek(review.row);
  $('before').onchange=()=>{if(stream&&video.readyState>=1)seek(review.row);};
  $('drive').onclick=()=>play(review.row,null,true);
  $('browse').onclick=()=>$('file').click();
  $('file').onchange=()=>{
    const file=$('file').files[0];
    if (file&&review) play(review.row,file);
  };
  window.KSMotionLibrary={open,authChanged};
})();
