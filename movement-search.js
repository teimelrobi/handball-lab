/* Coach-reviewed examples live in their own clip project. Archived match events
   are never invented or changed by a visual similarity search. */
(() => {
  'use strict';
  const core = window.KSMotionCore, index = window.KSMotionIndex;
  const $ = id => document.getElementById(id);
  const el = (type,cls,text) => {
    const node = document.createElement(type);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const makeButton = (text,fn,cls='') => {
    const b = el('button',cls,text);
    b.type = 'button'; b.onclick = fn;
    return b;
  };
  const owner = () => String(cloudUser?.id || 'local');
  const times = v => formatTime(v.start) + ' – ' + formatTime(v.end);
  const valid = (r,duration) => r && Number.isFinite(r.start) && Number.isFinite(r.end) &&
    r.start >= 0 && r.end <= duration+.001 && r.end - r.start >= 1.99 && r.end-r.start <= 45.01;
  const sameRange = (x,y) => Math.abs(x.start-y.start)<.002 && Math.abs(x.end-y.end)<.002;
  const norm = n => String(n || '').trim().toLocaleLowerCase('hu-HU');
  const finished = ['Gól', 'Védés', 'Kapufa', 'Mellé / fölé', 'Sánc', 'Labdavesztés'];
  const otherOutcomes = ['Fault', 'Nincs helyzet'];
  const outcomes = ['', ...finished, 'Kiharcolt 7 m', ...otherOutcomes, 'Folytatás'];
  const percentNote = 'A gólok arányát csak a lövéssel vagy labdavesztéssel lezárt jelenetekből számoljuk.';
  function outcomeFor(clip) {
    const study = clip?.motionStudy;
    if (study?.user === owner() && sameRange(clip,study)) return study.outcome ?? '';
    return clip?.motionOutcome ?? '';
  }
  const dlg = el('dialog','ksm');
  dlg.id = 'ksm-dialog';
  dlg.setAttribute('aria-labelledby','ksm-heading');
  dlg.innerHTML = `
    <header><div><h2 id="ksm-heading">Mozgáskereső</h2><p id="ksm-project"></p></div>
      <button id="ksm-close" type="button" aria-label="Bezárás">Bezárás</button></header>
    <div class="ksm-body">
      <div id="ksm-message" role="status" aria-live="polite"></div>
      <div id="ksm-setup" class="ksm-split">
        <section>
          <label>Mintajelenet<select id="ksm-seed"></select></label>
          <video id="ksm-sample-video" muted playsinline controls preload="metadata"></video>
          <button type="button" id="ksm-replay">↻ Minta újra</button>
          <p>Az előkészítő mozgástól a befejezésig tartó, jól látható 5–12 másodperc a legjobb kiindulás.</p>
        </section>
        <section>
          <div class="ksm-pair">
            <label>Mozgás neve<input id="ksm-name" autocomplete="off" maxlength="100" placeholder="pl. 25-ös bal"></label>
            <label>Támadó csapat<input id="ksm-team" list="ksm-teams" maxlength="120" placeholder="Csapatnév"><datalist id="ksm-teams"></datalist></label>
          </div>
          <div class="ksm-pair">
            <label>Playbook (opcionális)<select id="ksm-play"></select></label>
            <label>Változat<select id="ksm-variant"></select></label>
          </div>
          <p id="ksm-pb-note" hidden></p>
          <div class="ksm-pair">
            <label>Minta eredménye<select id="ksm-outcome"></select></label>
            <label>Keresés helye<select id="ksm-mode"><option value="all">Teljes videó</option><option value="saved">Mentett támadások</option><option value="range">Időszakasz</option></select></label>
          </div>
          <div class="ksm-pair" id="ksm-range" hidden>
            <label>Eleje (perc:mp)<input id="ksm-from" value="00:00"></label>
            <label>Vége (perc:mp)<input id="ksm-to"></label>
          </div>
          <label class="ksm-check"><input id="ksm-mirror" type="checkbox" checked> Tükrözve is keresse</label>
          <p id="ksm-hint"></p>
          <div class="ksm-line"><button id="ksm-start" class="ksm-primary">Minta mentése és keresés</button><button id="ksm-save">Csak mentés</button></div>
        </section>
      </div>
      <section id="ksm-busy" hidden>
        <h3 id="ksm-phase">A videó átvizsgálása</h3>
        <p id="ksm-reference"></p>
        <progress id="ksm-bar" max="1" value="0"></progress>
        <p id="ksm-progress" role="status"></p>
        <p>Tartsd nyitva ezt a lapot. Az ellenőrzött példákat már mentettük. A képeket a böngésződ dolgozza fel.</p>
        <div class="ksm-line"><button id="ksm-part" disabled>Eddigi találatok</button><button id="ksm-cancel">Leállítás</button></div>
      </section>
      <section id="ksm-review" hidden>
        <div class="ksm-line"><button id="ksm-back">← Beállítások</button><strong id="ksm-label"></strong></div>
        <p id="ksm-note"></p>
        <button id="ksm-more" hidden></button>
        <button id="ksm-previous" hidden></button>
        <div class="ksm-split" id="ksm-compare">
          <div>
            <div class="ksm-line"><button id="ksm-view-hit">Találat</button><button id="ksm-view-seed">Minta</button><span id="ksm-view-time"></span></div>
            <video id="ksm-hit-video" playsinline muted controls preload="metadata"></video>
            <details id="ksm-trimming"><summary>Időhatárok pontosítása</summary>
            <div class="ksm-line ksm-trim">
              <button id="ksm-earlier" title="Egy másodperccel korábbra">−1 mp</button><button id="ksm-later" title="Egy másodperccel későbbre">+1 mp</button>
              <button id="ksm-set-a">Innen</button><button id="ksm-set-b">Eddig</button>
              <button id="ksm-reset">Alaphelyzet</button>
            </div>
            <p>A videónál beállíthatod a pontos kezdést és befejezést az Innen és Eddig gombbal.</p></details>
          </div>
          <div>
            <h3 id="ksm-position"></h3>
            <p id="ksm-score"></p>
            <p id="ksm-match-note"></p>
            <label>Befejezés<select id="ksm-hit-result"></select></label>
            <div class="ksm-line ksm-choices">
              <button id="ksm-yes" class="ksm-primary">✓ Elfogadom</button>
              <button id="ksm-no" class="ksm-no">Más mozgás</button>
              <button id="ksm-next">Kihagyás</button>
            </div>
            <p>Csak akkor fogadd el, ha a megadott csapat hajtotta végre ezt a figurát. A pontszám a képi hasonlóságot méri.</p>
            <div id="ksm-queue" aria-label="Javasolt jelenetek"></div>
          </div>
        </div>
      </section>
      <section id="ksm-history" hidden>
        <div class="ksm-line"><strong id="ksm-totals"></strong><button id="ksm-export">Példák mentése JSON-ba</button></div>
        <details id="ksm-history-details"><summary>Ellenőrzött jelenetek</summary><video hidden id="ksm-history-video" muted controls playsinline></video><div id="ksm-decisions"></div></details>
      </section>
    </div>`;
  document.body.append(dlg);
  const ui = key => $('ksm-' + key);
  const choices = (select,items) => select.replaceChildren(...items.map(([v,t]) => new Option(t,String(v))));
  function results(select,value) {
    choices(select,outcomes.map(v => [v,v || 'Nincs megadva']));
    select.value = outcomes.includes(value) ? value : '';
  }
  let state = null;
  // Keep the intervals actually listed in this tab, not candidates or scores.
  // Clip objects are recreated when a saved project is opened or edited.
  const shownBySeed = new Map();
  function shownFor(s,clip) {
    const key = 'ks-motion-shown:' + JSON.stringify([s.key,clip.id,clip.start,clip.end]);
    if (!shownBySeed.has(key)) {
      let ranges = [];
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
        ranges = saved.filter(r=>valid(r,s.duration));
      } catch {} // The in-memory list also works without session storage.
      shownBySeed.set(key,{key,ranges});
    }
    return shownBySeed.get(key);
  }
  function rememberShown(s,rows) {
    const {key,ranges} = shownFor(s,s.seed);
    const before = ranges.length;
    for (const {start,end} of rows) {
      if (!ranges.some(r=>r.start===start && r.end===end)) ranges.push({start,end});
    }
    if (ranges.length !== before) {
      try { sessionStorage.setItem(key,JSON.stringify(ranges)); } catch {}
    }
  }

  function message(text,error=false) {
    ui('message').textContent = text;
    ui('message').classList.toggle('ksm-error',error);
  }
  function release(v) {
    v.pause(); v.ontimeupdate = v.onloadedmetadata = null;
    v.removeAttribute('src'); v.load();
  }
  function close() {
    if (!state) return;
    state.controller?.abort();
    state = null;
    release(ui('sample-video')); release(ui('hit-video')); release(ui('history-video'));
    if (dlg.open) dlg.close();
  }
  function resetResults(s) {
    s.controller?.abort();
    s.controller = null;
    s.queue = []; s.more = []; s.previous = []; s.hit = null;
    s.complete = false; s.showPrevious = false; s.stop = false;
    ui('queue').replaceChildren();
    ui('compare').hidden = ui('more').hidden = ui('previous').hidden = true;
    for (const id of ['label','note','position','score','match-note','view-time']) ui(id).textContent = '';
    if (ui('hit-video').src) release(ui('hit-video'));
  }
  function current(s) {
    return !!s && state === s && s.user === owner() && s.project === clipProjectId &&
      s.source === $('clip-video').src && s.file === clipOriginalFile &&
      clipClips.includes(s.seed) && $('view-clip-editor').classList.contains('active');
  }
  function check(s) {
    if (!current(s)) throw Error('A projekt, a videó vagy a fiók megváltozott. Nyisd meg újra a keresőt.');
  }
  function protect(fn) {
    return async () => {
      const s = state;
      try { check(s); await fn(s); }
      catch (e) {
        if (state !== s || e.name === 'AbortError') return;
        if (s?.controller) { s.controller = null; show('setup'); }
        message(e.message || 'A művelet nem sikerült.',true);
      }
    };
  }
  function show(view) {
    for (const id of ['setup','busy','review']) ui(id).hidden = view !== id;
    for (const k of ['sample-video','hit-video','history-video']) ui(k).pause();
    ui('history-video').hidden = true;
    ui('history').hidden = view === 'busy' || !state.set;
    dlg.scrollTop = 0;
  }
  function playRange(v,range,autoplay=true) {
    const s = state;
    for (const k of ['sample-video','hit-video','history-video']) ui(k).pause();
    const jump = () => {
      if (!current(s)) return;
      v.currentTime = range.start;
      v.ontimeupdate = () => {
        if (!v.paused && v.currentTime >= range.end) v.pause();
      };
      if (autoplay) v.play().catch(e => {
        if (state === s && e.name !== 'AbortError') message('Indítsd el a jelenetet a videó lejátszás gombjával.');
      });
    };
    if (v.src !== s.source) v.src = s.source;
    v.onloadedmetadata = null;
    if (v.readyState >= 1) jump(); else v.onloadedmetadata = jump;
  }

  function button(c) {
    const count = c.motionStudy?.decisions?.filter(x => x.accepted).length || 0;
    const b = makeButton('Hasonlók' + (count ? ' · ' + count : ''),() => open(c),'btn-arch-action ksm-trigger');
    b.title = 'Hasonló mozgások keresése ebből a jelenetből';
    return b;
  }
  function open(clip) {
    const video = $('clip-video');
    if (!clipOriginalFile || !video.src || !Number.isFinite(video.duration))
      return alert('Várd meg a videó betöltését, vagy válassz videót a gépedről vagy a Drive-ból.');
    const seeds = clipClips.filter(c => valid(c,video.duration));
    if (!seeds.length || (clip && !seeds.includes(clip)))
      return alert('Ments el egy legalább 2 és legfeljebb 45 másodperces jelenetet a videóból. A meglévő jelenet időhatárait a Szerkesztés gombbal módosíthatod.');
    close(); video.pause();
    // The toolbar follows the latest manual cut, even after an earlier study
    // added clips of its own. A row button always wins, including for those clips.
    const seed = clip || [...seeds].reverse().find(c=>!c.motionOrigin &&
      (!c.motionStudy?.user || c.motionStudy.user===owner())) || seeds.at(-1);
    const s = state = {project:clipProjectId, user:owner(), source:video.src, file:clipOriginalFile,
      duration:video.duration, seed, seeds, plays:[], ready:false,
      stamp:storedStamp()};
    ui('project').textContent = $('clip-project-title').value + ' · ' + formatTime(s.duration);
    choices(ui('seed'), seeds.map((c,i) => [i,times(c)+' · '+(c.movementName || c.category || 'Jelenet')]));
    ui('seed').value = String(seeds.indexOf(s.seed));
    ui('teams').replaceChildren(...[clipMatch?.homeName,clipMatch?.awayName].filter(Boolean).map(n=>new Option(n,n)));
    ui('mirror').checked = true; ui('mode').value = 'all';
    ui('from').value = '00:00'; ui('to').value = formatTime(Math.ceil(s.duration));
    ui('pb-note').hidden = true; ui('history-details').open = false;
    ui('start').disabled = ui('save').disabled = true;
    select(s); if (!current(s)) return; dlg.showModal();
    index.videoKey(s.file,s.duration).then(key => {
      if (!current(s)) return;
      s.video = key; s.key = JSON.stringify(['v1',s.user,s.project,key]);
      s.ready = true;
      validateStudy(s); history(s);
    }).catch(e => { if (state===s) message(e.message,true); });
    window.KSFigure.attackPlays().then(plays => {
      if (!current(s)) return;
      s.plays = plays; playbook(s);
    }).catch(() => {
      if (current(s)) {
        ui('pb-note').hidden = false;
        ui('pb-note').textContent = 'A Playbook nem érhető el. A mozgás saját néven menthető.';
      }
    });
  }
  function select(s) {
    resetResults(s);
    ui('history-details').open = false;
    if (ui('history-video').src) release(ui('history-video'));
    ui('decisions').replaceChildren();
    ui('totals').textContent = '';
    s.seed = s.seeds[Number(ui('seed').value)];
    s.set = s.seed.motionStudy || null;
    if (s.set?.user && s.set.user !== s.user) {
      close();
      return alert('A minta másik fiókhoz tartozik. Nyisd meg a saját videóprojektedet.');
    }
    ui('name').value = s.set?.name || s.seed.movementName || '';
    ui('team').value = s.set?.team || s.seed.analysisTeam || '';
    results(ui('outcome'),outcomeFor(s.seed));
    playbook(s);
    show('setup'); history(s); hint(s);
    validateStudy(s);
    playRange(ui('sample-video'),s.seed,false);
  }
  function validateStudy(s) {
    const changed = s.set && s.ready && (s.set.video !== s.video || !sameRange(s.set,s.seed));
    ui('start').disabled = ui('save').disabled = !s.ready || !!changed;
    if (changed) message('Ehhez a mintához másik videó vagy időhatár tartozik. Állítsd vissza az eredetit, vagy ments új mintát.',true);
    else message(s.set?.decisions.length ? 'A következő keresés a korábbi döntéseidet is figyelembe veszi.' : '');
  }
  function playbook(s) {
    const old = s.set?.figure || (!s.set ? s.seed.playbookFigure : null);
    const plays = s.plays.map(p=>[p.id,p.name]);
    if (old && !plays.some(([id])=>String(id)===old.id)) plays.push([old.id,old.name]);
    choices(ui('play'),[['','Saját név'],...plays]);
    ui('play').value = old?.id || '';
    variants(s,old);
    const fixed = !!s.set?.decisions.length;
    for (const id of ['name','team','play']) ui(id).disabled = fixed;
    if (fixed) ui('variant').disabled = true;
  }
  function variants(s,old) {
    const p = s.plays.find(p=>String(p.id) === ui('play').value);
    const items = p ? KSFigure.variants(p).map(v=>[v.id,v.name]) : [];
    if (old && !items.some(([id])=>id===old.variantId)) items.push([old.variantId,old.variantName]);
    choices(ui('variant'),items.length ? items : [['','—']]);
    ui('variant').disabled = !items.length;
    if (old) ui('variant').value = old.variantId;
  }
  function savedRanges(s,team) {
    return clipClips.filter(c => c !== s.seed && valid(c,s.duration) &&
      (c.category === 'Támadás' || c.tacticalCategory === 'Figurális játékok') &&
      (!team || !c.analysisTeam || norm(team) === norm(c.analysisTeam)) &&
      !core.overlap(s.seed,c)).map(c=>({start:c.start,end:c.end,clipId:c.id}));
  }
  function hint(s) {
    const mode = ui('mode').value;
    ui('range').hidden = mode !== 'range';
    ui('hint').textContent = mode === 'saved' ?
      savedRanges(s,ui('team').value).length + ' másik mentett támadás a kiválasztott vagy jelöletlen csapattal.' :
      'A keresés helyben fut, és mindkét csapatot látja. A teljes videó első feldolgozása hosszabb időt vehet igénybe.';
  }

  function storedStamp() {
    return clipLocalProjects().find(p => p.id === clipProjectId)?.updatedAt || '';
  }
  function persist(s,next,clips) {
    check(s);
    if (storedStamp() !== s.stamp) throw Error('A mentett projekt közben megváltozott. Nyisd meg újra a projektet.');
    const before = clipClips, old = s.seed.motionStudy;
    if (next.video !== s.video || !sameRange(next,s.seed) || next.user!==s.user)
      throw Error('A mintajelenet adatai megváltoztak.');
    s.seed.motionStudy = next;
    clipClips = clips;
    try {
      clipSave(true);
    } catch (e) {
      clipClips = before;
      if (old) s.seed.motionStudy = old; else delete s.seed.motionStudy;
      throw Error('A projektet nem sikerült menteni. Ellenőrizd a böngésző tárhelyét. ' + e.message);
    }
    s.stamp = storedStamp();
    s.set = next;
    s.seeds = clipClips.filter(c => valid(c,s.duration));
    choices(ui('seed'),s.seeds.map((c,i)=>[i,times(c)+' · '+(c.movementName || c.category || 'Jelenet')]));
    ui('seed').value = String(s.seeds.indexOf(s.seed));
    clipProjectCache = clipMergeCurrentLocalProject(clipProjectCache);
    clipRenderList(); history(s);
  }

  function saveSeed(s) {
    const name = ui('name').value.trim(), team = ui('team').value.trim();
    if (!name) throw Error('Adj nevet a mozgásnak, vagy válassz egyet a Playbookból.');
    if (!team) throw Error('Add meg a támadó csapat nevét.');
    if (!s.ready || s.set && (s.set.video!==s.video || !sameRange(s.set,s.seed)))
      throw Error('Megváltozott a minta vagy a videó. Nyisd meg újra a keresőt.');
    const figure = ui('play').value ? {id:ui('play').value, name:ui('play').selectedOptions[0].textContent,
      variantId:ui('variant').value, variantName:ui('variant').selectedOptions[0].textContent} : null;
    const set = {version:1, user:s.user, video:s.video, start:s.seed.start, end:s.seed.end, name, team,
      figure, outcome:ui('outcome').value, decisions:s.set?.decisions || []};
    if (JSON.stringify(set) !== JSON.stringify(s.set)) persist(s,set,clipClips);
    message('Minta mentve a videóprojekthez.');
  }

  function parseTime(text) {
    const parts = text.trim().split(':');
    if (parts.length > 3 || parts.some((v,i)=>!/^\d+$/.test(v) || (i>0 && +v>=60))) return NaN;
    return parts.reduce((t,v)=>t*60+Number(v),0);
  }
  function groupResults(s,ranked) {
    const seen = [];
    const ids = new Set(clipClips.map(c=>c.id));
    for (const clip of clipClips) {
      const study = clip.motionStudy;
      if (clip === s.seed || study?.version !== 1 || study.user !== s.user || study.video !== s.video ||
          !Array.isArray(study.decisions) || !sameRange(study,clip) || sameRange(clip,s.seed)) continue;
      seen.push(clip,...shownFor(s,clip).ranges);
      // Other studies' decisions affect visibility only. A rejection for A
      // remains reviewable with B's own score in the previous matches view.
      for (const d of study.decisions) if (!d.accepted || ids.has(d.clipId)) seen.push(d);
    }
    return core.groupMatches(ranked,seen);
  }
  async function run(s) {
    let start = 0, end = s.duration, ranges;
    if (ui('mode').value === 'range') {
      start = parseTime(ui('from').value); end = parseTime(ui('to').value);
      if (end === Math.ceil(s.duration)) end = s.duration;
      if (!(start >= 0 && end <= s.duration && end - start >= 2))
        throw Error('Az időszakasz legyen a videón belül, például 02:10 és 04:00 között.');
    }
    if (ui('mode').value === 'saved') {
      ranges = savedRanges(s,ui('team').value);
      if (!ranges.length) throw Error('Nincs másik megfelelő mentett támadás. Válaszd a teljes videót vagy egy időszakaszt.');
    }
    saveSeed(s);
    resetResults(s);
    const controller = s.controller = new AbortController();
    const seed = s.seed, reference = {start:seed.start,end:seed.end};
    const mirror = ui('mirror').checked;
    const decisions = s.set.decisions.filter(d => !d.accepted || clipClips.some(c=>c.id===d.clipId));
    const active = () => {
      if (controller.signal.aborted || s.controller !== controller) return false;
      check(s);
      if (s.seed !== seed || !sameRange(reference,seed)) throw Error('A mintajelenet megváltozott. Indíts új keresést.');
      return true;
    };
    try {
      await findMatches(s,{controller,active,reference,decisions,ranges,start,end,mirror});
    } catch (e) {
      if (!controller.signal.aborted && s.controller === controller) throw e;
    }
  }
  async function findMatches(s,{controller,active,reference,decisions,ranges,start,end,mirror}) {
    const signal = controller.signal;
    show('busy'); message('');
    ui('bar').value = 0; ui('part').disabled = true;
    const label = s.set.team+' · '+s.set.name+' · Minta '+times(reference);
    ui('reference').textContent = label;
    ui('phase').textContent = 'A minta előkészítése';
    ui('progress').textContent = 'A helyi mozgásadatok betöltése…';
    const frames = await index.get(s.key);
    if (!active()) return;
    let sampled = false;
    const scan = (items,canStop) => {
      const t0 = performance.now();
      return index.scan({key:s.key,source:s.source,frames,ranges:items,signal,
        stop:() => canStop && s.stop,
        progress:(count,total,time) => {
          if (!active()) return;
          sampled = true;
          ui('bar').value = count/total;
          const eta = (performance.now()-t0)/1000 * (total-count)/count;
          ui('progress').textContent = Math.floor(100*count/total) + '% · Videó ' + formatTime(time) +
            (count>12 && eta>2 ? ' · Hátralévő idő kb. ' + formatTime(eta) : '');
          ui('part').disabled = !canStop || count < 10;
        }});
    };
    await scan([reference,...decisions.filter(x=>valid(x,s.duration)).slice(-16)],false);
    if (!active()) return;
    if (!core.vector(frames,reference)) throw Error('Kevés a látható mozgás a mintában. Válassz másik jelenetet.');
    ui('phase').textContent = 'Hasonló mozgások keresése';
    ui('bar').value = 0;
    const complete = await scan(ranges || [{start,end}],true);
    if (!active()) return;
    ui('progress').textContent = 'Jelenetek összehasonlítása…';
    await new Promise(resolve=>setTimeout(resolve,10));
    if (!active()) return;
    const ranked = core.search({frames,reference,decisions,ranges,start,end,mirror});
    Object.assign(s,groupResults(s,ranked));
    s.complete = complete;
    s.cached = !sampled;
    show('review');
    ui('label').textContent = label;
    review(s);
    s.controller = null;
  }

  function preview(s,seed) {
    s.previewSeed = seed;
    let range = seed ? s.seed : s.hit;
    ui('view-seed').setAttribute('aria-pressed',String(seed));
    ui('view-hit').setAttribute('aria-pressed',String(!seed));
    for (const id of ['earlier','later','set-a','set-b','reset']) ui(id).disabled = seed;
    ui('view-time').textContent = times(range);
    playRange(ui('hit-video'),range);
  }
  function review(s) {
    ui('compare').hidden = !s.queue.length;
    ui('more').hidden = s.showPrevious || !s.more.length;
    ui('more').textContent = 'További javaslatok (' + s.more.length + ')';
    ui('previous').hidden = !s.showPrevious && !s.previous.length;
    ui('previous').textContent = s.showPrevious ? '← Vissza az új találatokhoz' :
      'Korábbi egyezések (' + s.previous.length + ')';
    const progress = !s.complete ? 'Részleges keresés · a beállításoknál folytatható' :
      s.cached ? 'Új összehasonlítás a már feldolgozott videón' : 'Keresés kész';
    ui('note').textContent = progress + ' · ' + (s.showPrevious ?
      (s.queue.length ? 'Más mintáknál is látott jelenetek a mostani minta pontszámaival.' : 'Nincs több korábbi egyezés.') :
      s.queue.length ? 'A legjobb egyezések elöl.' :
      s.more.length ? 'Nincs több kiemelt javaslat.' :
      s.previous.length ? 'Csak más mintáknál is előforduló találatok maradtak.' :
        'Nincs több javaslat. Próbálhatsz másik mintát vagy hosszabb időszakaszt.');
    if (!s.queue.length) {
      s.hit = null;
      ui('queue').replaceChildren();
      ui('hit-video').pause();
      return;
    }
    s.hit = {...s.queue[0]};
    const hit = s.hit;
    ui('position').textContent = times(hit);
    ui('score').textContent = 'Képi hasonlóság ' + hit.score + '/100' + (hit.mirrored ? ' · tükrözött' : '');
    const existing = nearby(hit);
    ui('trimming').open = window.innerWidth>780;
    ui('match-note').textContent = existing ? 'Már mentett jelenet · ' + (existing.movementName || existing.category) +
      '. Az eredeti címkék megmaradnak.' : 'Elfogadáskor a jelenet a Videóvágóba is bekerül.';
    results(ui('hit-result'),outcomeFor(existing));
    renderQueue(s);
    preview(s,false);
    if (window.innerWidth<=780) dlg.scrollTop = 0;
  }
  function renderQueue(s) {
    const q = ui('queue'); q.replaceChildren();
    q.append(el('strong','',s.queue.length+' hátralévő javaslat'));
    const listed = s.queue.slice(0,30);
    if (!s.showPrevious) rememberShown(s,listed);
    for (const row of listed) {
      const b = makeButton(times(row)+' · '+row.score+' pont'+(row.mirrored?' · tükör':''),protect(st=>{
        const i = st.queue.indexOf(row);
        if (i<0) return;
        st.queue.unshift(...st.queue.splice(i,1)); review(st);
      }));
      b.setAttribute('aria-pressed',String(row===s.queue[0]));
      q.append(b);
    }
    q.scrollTop = 0;
  }
  function trim(s,kind) {
    const r = {...s.hit}, t = ui('hit-video').currentTime;
    if (kind==='reset') Object.assign(r,s.queue[0]);
    else if (kind==='set-a') r.start = t;
    else if (kind==='set-b') r.end = t;
    else {
      const dt = Math.min(s.duration-r.end, Math.max(-r.start,kind==='earlier' ? -1 : 1));
      r.start += dt; r.end += dt;
    }
    if (!valid(r,s.duration) || core.overlap(r,s.seed)>0)
      throw Error('A jelenet 2–45 másodperc legyen, a mintán kívül.');
    s.hit = r;
    ui('position').textContent = times(r);
    ui('match-note').textContent = nearby(r) ? 'Korábbi jelenethez kapcsoljuk. Az eredeti címkék megmaradnak.' : 'Új jelenetként mentjük.';
    message(''); preview(s,false);
  }
  function nearby(range) {
    const compatible = c => (!c.analysisTeam || norm(c.analysisTeam)===norm(state.set.team)) &&
      (c.category === 'Támadás' || c.tacticalCategory === 'Figurális játékok');
    const iou = c => (Math.min(c.end,range.end)-Math.max(c.start,range.start)) /
      (Math.max(c.end,range.end)-Math.min(c.start,range.start));
    const match = clipClips.find(c=>c.id === range.clipId && compatible(c) && iou(c)>.62);
    return match || clipClips.filter(c=>compatible(c) && iou(c)>.62).sort((a,b)=>iou(b)-iou(a))[0];
  }
  function createdClip(set,d,seedId) {
    return {id:d.clipId,start:d.start,end:d.end,category:'Támadás',attackSubtype:'Figurális játék',
      tacticalCategory:'Figurális játékok',movementName:set.name,analysisTeam:set.team,
      attackPlayers:[],player:null,note:'',motionOrigin:seedId,motionOutcome:d.outcome,
      ...(set.figure ? {playbookFigure:set.figure} : {})};
  }
  function decide(s,accepted) {
    if (!s.queue.length) return;
    const r = s.hit;
    if (s.set.decisions.some(d=>core.overlap(d,r)>.35 && (!d.accepted || clipClips.some(c=>c.id===d.clipId))))
      throw Error('Ez a részlet már szerepel a döntéseid között.');
    const existing = nearby(r);
    const d = {start:r.start,end:r.end,score:r.score,mirrored:r.mirrored,accepted};
    let clips = clipClips;
    if (accepted) {
      d.outcome = ui('hit-result').value;
      d.clipId = existing?.id || crypto.randomUUID();
      d.created = !existing;
      if (!existing) clips = [...clipClips,createdClip(s.set,d,s.seed.id)];
    }
    persist(s,{...s.set,decisions:[...s.set.decisions,d]},clips);
    message(accepted ? 'Elfogadva és mentve a videóprojektben.' : 'Elutasítás mentve. Ez a részlet legközelebb kimarad.');
    s.queue.shift();
    s.queue = s.queue.filter(c=>core.overlap(c,r)<=.35);
    s.more = s.more.filter(c=>core.overlap(c,r)<=.35);
    s.previous = s.previous.filter(c=>core.overlap(c,r)<=.35);
    review(s);
  }

  function undo(s,d) {
    const clip = d.created && clipClips.find(c=>c.id===d.clipId);
    // Remove only a pristine, auto-created clip. Preserve any subsequent edits,
    // QR links, drawings, manual clips and references used by other studies.
    const expected = clip && createdClip(s.set,d,s.seed.id);
    const pristine = clip && Object.keys(clip).length===Object.keys(expected).length &&
      Object.keys(expected).every(k=>JSON.stringify(clip[k])===JSON.stringify(expected[k])) &&
      !clipClips.some(c=>c!==s.seed && c.motionStudy?.decisions.some(v=>v.clipId===d.clipId));
    if (pristine && !confirm('Visszavonod az elfogadást és eltávolítod a hozzá létrehozott, változatlan jelenetet?')) return;
    const clips = pristine ? clipClips.filter(c=>c!==clip) : clipClips;
    persist(s,{...s.set,decisions:s.set.decisions.filter(x=>x!==d)},clips);
    if (!ui('review').hidden) {
      s.queue.push({start:d.start,end:d.end,score:d.score,mirrored:d.mirrored});
      if (s.queue.length===1) review(s); else renderQueue(s);
    }
    if (!s.set.decisions.length) playbook(s);
    message('Döntés visszavonva.' + (d.accepted && !pristine ? ' Az eredeti vagy szerkesztett jelenet megmaradt.' : ''));
  }
  function correctOutcome(s,d,value) {
    const updated = {...d,outcome:value};
    const clips = clipClips.map(c => d.created && c.id === d.clipId && c.motionOrigin===s.seed.id ?
      {...c,motionOutcome:value} : c);
    persist(s,{...s.set,decisions:s.set.decisions.map(x=>x===d ? updated : x)},clips);
    message('Befejezés mentve.');
  }
  function totals(entries) {
    const ended = entries.filter(d=>finished.includes(d.outcome));
    const goals = ended.filter(d=>d.outcome==='Gól').length;
    const parts = [goals+' gól / '+ended.length+' lezárt jelenet'];
    if (ended.length) parts.push((100*goals/ended.length).toLocaleString('hu-HU',{maximumFractionDigits:1})+'%');
    let remaining = entries.length-ended.length;
    for (const outcome of otherOutcomes) {
      const count = entries.filter(d=>d.outcome===outcome).length;
      if (count) parts.push(outcome+' ('+count+')');
      remaining -= count;
    }
    if (remaining) parts.push(remaining+' további példa');
    return parts.join(' · ');
  }
  function history(s) {
    const section = ui('history');
    section.hidden = !s.set || !ui('busy').hidden;
    if (!s.set) return;
    const mismatch = !s.ready || s.set.video!==s.video || !sameRange(s.set,s.seed);
    ui('export').disabled = !!mismatch;
    const set = s.set, rows = ui('decisions');
    const examples = set.decisions.filter(d=>d.accepted && clipClips.some(c=>c.id===d.clipId));
    ui('totals').textContent = 'Mintával együtt · ' + totals([set,...examples]) +
      ' · '+set.decisions.filter(d=>!d.accepted).length+' elutasítva';
    rows.replaceChildren();
    rows.append(el('p','',percentNote));
    for (const d of [...set.decisions].reverse()) {
      const row = el('div','ksm-line');
      const watch = makeButton('▶ '+times(d),protect(st=>{
        if (st.set.video !== st.video) throw Error('A minta másik videóhoz tartozik.');
        const player = ui('history-video');
        player.hidden = false;
        playRange(player,d);
        player.scrollIntoView({block:'nearest'});
      }));
      watch.disabled = !!mismatch;
      row.append(watch,el('span','',!d.accepted ? 'Elutasítva' :
        (examples.includes(d) ? 'Elfogadva' : 'Jelenet törölve')));
      if (examples.includes(d)) {
        const select = el('select');
        select.setAttribute('aria-label','Befejezés '+times(d));
        results(select,d.outcome); select.disabled = !!mismatch;
        select.onchange = protect(st=>correctOutcome(st,d,select.value));
        row.append(select);
      }
      const restore = makeButton('Visszavonás',protect(st=>undo(st,d)));
      restore.disabled = !!mismatch;
      row.append(restore);
      rows.append(row);
    }
    if (!set.decisions.length) rows.append(el('p','','A mintán kívül még nincs döntés.'));
  }

  // This is a separate, clip-level breakdown. Never add these to STAT possessions.
  function report(host,filter) {
    if (filter.defense || filter.strength || filter.period) return;
    const groups = new Map();
    for (const p of clipMergeCurrentLocalProject(clipProjectCache)) {
      if (!Array.isArray(p.clips)) continue;
      const ids = new Set(p.clips.map(c=>c.id));
      for (const c of p.clips) {
        const study = c.motionStudy;
        if (study?.version !== 1 || study.user !== owner() || !sameRange(c,study) || !Array.isArray(study.decisions) ||
          (filter.team && norm(filter.team)!==norm(study.team))) continue;
        const variant = filter.variant ? study.figure?.variantName : '';
        const name = study.figure?.name || study.name;
        const key = JSON.stringify([norm(study.team),study.figure?.id || norm(name),variant]);
        if (!groups.has(key)) groups.set(key,{title:[study.team,name,variant].filter(Boolean).join(' · '),records:new Map()});
        const g = groups.get(key);
        for (const d of [{...study,clipId:c.id,accepted:true},...study.decisions]) {
          if (!d.accepted || !ids.has(d.clipId)) continue;
          const id = JSON.stringify([p.id,study.video,d.clipId]);
          if (!g.records.get(id)?.outcome) g.records.set(id,d);
        }
      }
    }
    if (!groups.size) return;
    const details = el('details','ksm-report');
    details.append(el('summary','','Mozgáskereső · ellenőrzött videójelenetek ('+groups.size+')'));
    details.append(el('p','','Az ezen az eszközön elérhető videóprojektek példái a mintával együtt. A mérkőzésstatisztika külön számol. '+percentNote));
    for (const g of groups.values()) {
      const row = el('div','');
      row.append(el('strong','',g.title),el('span','',totals([...g.records.values()])));
      details.append(row);
    }
    host.append(details);
  }

  ui('history-details').ontoggle = () => {
    if (!ui('history-details').open) ui('history-video').pause();
  };
  ui('close').onclick = close;
  dlg.addEventListener('cancel',e=>{ e.preventDefault(); close(); });
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  ui('seed').onchange = protect(select);
  ui('play').onchange = protect(s=>{
    variants(s);
    if (ui('play').value) ui('name').value = ui('play').selectedOptions[0].textContent;
  });
  ui('team').oninput = ui('mode').onchange = protect(hint);
  ui('replay').onclick = protect(s=>playRange(ui('sample-video'),s.seed));
  ui('save').onclick = protect(saveSeed);
  ui('start').onclick = protect(run);
  ui('part').onclick = protect(s=>{ s.stop = true; });
  ui('cancel').onclick = protect(s=>{
    s.controller?.abort(); s.controller = null;
    show('setup'); message('Keresés leállítva. Ugyanezzel a mintával folytathatod.');
  });
  ui('back').onclick = protect(s=>{
    resetResults(s);
    playbook(s); show('setup'); hint(s); message('');
    playRange(ui('sample-video'),s.seed,false);
  });
  ui('previous').onclick = protect(s=>{
    [s.queue,s.previous] = [s.previous,s.queue];
    s.showPrevious = !s.showPrevious;
    message(''); review(s);
  });
  ui('more').onclick = protect(s=>{
    const empty = !s.queue.length;
    s.queue.push(...s.more); s.more = [];
    if (empty) review(s);
    else { ui('more').hidden=true; renderQueue(s); }
  });
  ui('view-hit').onclick = protect(s=>preview(s,false));
  ui('view-seed').onclick = protect(s=>preview(s,true));
  for (const id of ['earlier','later','set-a','set-b','reset']) ui(id).onclick = protect(s=>trim(s,id));
  ui('yes').onclick = protect(s=>decide(s,true));
  ui('no').onclick = protect(s=>decide(s,false));
  ui('next').onclick = protect(s=>{ s.queue.shift(); message('Ez a jelenet kimaradt. Új kereséskor ismét megjelenhet.'); review(s); });
  ui('export').onclick = protect(s=>{
    const {user,...study} = s.set;
    study.decisions = study.decisions.filter(d=>!d.accepted || clipClips.some(c=>c.id===d.clipId));
    const data = {format:'kezistat-motion-examples',version:1,projectId:s.project,videoName:s.file.name,
      referenceId:s.seed.id,study};
    clipDownload(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'kezistat-mozgaspeldak.json');
  });
  function authChanged() {
    if (state && state.user !== owner()) close();
  }
  window.KSMovement = {button,open,close,report,authChanged,outcomeFor};
})();
