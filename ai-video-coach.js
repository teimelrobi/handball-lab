/* KéziStat – AI Video Coach pilot. Browser speech recognition; no LLM. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const KEY = 'kezistat_voice_observations_v1:';
  let project = null, notes = [], attached = [], recognition = null, wanted = false;
  let generation = 0, speechStart = null, retry = null, failures = 0, storageOK = true;
  let seekEpoch=0, speechEpoch=0, speechAnchor=null, lastStableTime=0, inSeek=false, seekDuringSpeech=false, hadInterim=false;
  const video = () => $('clip-video');
  const ready = () => !!(video()?.getAttribute('src') && video().readyState >= 1);
  const time = () => Math.max(0, Number(video()?.currentTime) || 0);
  const stamp = t => { const s = Math.floor(t); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); };
  const id = () => window.crypto?.randomUUID?.() || Date.now()+'-'+Math.random().toString(36).slice(2);
  const active = () => $('view-clip-editor')?.classList.contains('active');
  function status(message){ $('vc-status').textContent = message; }
  function persist(){
    if(!project)return;
    try{localStorage.setItem(KEY+project,JSON.stringify(notes));storageOK=true;}
    catch(e){storageOK=false;status('A helyi mentés nem sikerült. Exportáld a megfigyeléseket!');}
  }
  function sync(){
    if(project===clipProjectId)return;
    stop();
    project=clipProjectId; notes=[]; attached=[]; storageOK=true;
    try{const x=JSON.parse(localStorage.getItem(KEY+project)||'[]');if(Array.isArray(x))notes=x;}
    catch(e){storageOK=false;status('A korábbi helyi napló nem olvasható.');}
    render();
  }
  function normalize(s){return s.trim().toLocaleLowerCase('hu-HU').replace(/[.!?,;:]+$/,'').trim();}
  function classify(text){
    const s=normalize(text);
    if(/^(jelenet indul|jelenet eleje|a jelenet eleje|vágás indul|vágás kezdete)$/.test(s))return 'start';
    if(/^(jelenet vége|a jelenet vége|vágás vége|jelenet lezárása)$/.test(s))return 'end';
    if(/^(ezt vágjuk ki|ezt mentsük el|vágd ki ezt|jelenet javaslat)$/.test(s))return 'propose';
    if(/^(ezt emeljük ki|ezt mindenképpen emeljük ki|kiemelés|ezt jelöld meg)$/.test(s))return 'highlight';
    return 'note';
  }
  function suggested(text){
    const s=normalize(text);
    if(/\bvisszarendeződés/.test(s))return 'Visszarendeződés';
    if(/lerohanás|gyors közép|indításból/.test(s))return 'Lerohanás';
    if(/védekezés|túlsegít|besegít|levédekez/.test(s))return 'Védekezés';
    if(/emberelőny|létszámfölény/.test(s))return 'Létszámfölény';
    if(/emberhátrány|létszámhátrány/.test(s))return 'Létszámhátrány';
    if(/kereszt|befut|szélső fut|beálló|figura|csurgó|25-ös|támadás/.test(s))return 'Támadás';
    return '';
  }
  function pending(){return $('clip-category-dialog').style.display==='block';}
  function add(text,source,start,end,kind='note',uncertain=false){
    if(!project)return null;
    const n={id:id(),projectId:project,videoName:clipOriginalFile?.name||clipProjectVideoName||'',text,source,kind,videoStart:start,videoEnd:end,createdAt:new Date().toISOString(),category:suggested(text)};
    if(uncertain)n.timingUncertain=true;
    notes.push(n);persist();render();return n;
  }
  function command(kind,start,end){
    if(!ready()){status('Előbb tölts be egy videót.');return;}
    if(kind==='highlight'){
      add('Kiemelés','command',start,end,'highlight');status('Kiemelés rögzítve: '+stamp(end));return;
    }
    if(pending()){status('Előbb mentsd vagy zárd be a nyitott jelenetet.');return;}
    if(kind==='start'){
      if(clipStart!==null){status('Már van jelenetkezdet. Zárd le a jelenetet a V gombbal.');return;}
      clipSetStart();status('Jelenet kezdete: '+stamp(time()));return;
    }
    if(kind==='end'){
      if(clipStart===null||time()<=clipStart){status('Nincs érvényes jelenetkezdet.');return;}
      clipSetEnd();appendRecent();status('Jelenet előkészítve. Ellenőrizd a kategóriát, majd mentsd.');return;
    }
    if(kind==='propose'){
      if(clipStart!==null){status('Már van jelenetkezdet; használd a jelenet vége parancsot.');return;}
      propose(start,end);return;
    }
  }
  function propose(start,end){
    if(!ready()||pending()||clipStart!==null){status('Előbb zárd le a meglévő kijelölést.');return;}
    // Existing clipSetEnd reads the actual player position; no seek side effects.
    const now=time();
    if(now<=0){status('Nincs még kivágható videórészlet.');return;}
    clipStart=Math.max(0,now-12);
    if(now<=clipStart){clipStart=null;return;}
    clipSetEnd();appendRecent();
    status('Javasolt jelenet: '+stamp(clipStart)+'–'+stamp(now)+'. Ellenőrizd és mentsd.');
  }
  function appendRecent(){
    const a=notes.filter(n=>!n.clipId&&!n.timingUncertain&&n.kind==='note'&&n.videoEnd>=clipStart-2&&n.videoStart<=clipEnd+2&&n.videoName===(clipOriginalFile?.name||clipProjectVideoName||''));
    for(const n of a.slice(-5))attach(n);
  }
  function attach(n){
    if(n.timingUncertain){status('Előbb ellenőrizd az időpontot, majd nyomd meg az Időpont = most gombot.');return;}
    if(!pending()){status('Először jelöld ki a jelenet elejét és végét.');return;}
    const field=$('clip-scene-note');const line='['+stamp(n.videoStart)+'] '+n.text;
    if(field.value.includes(line))return;
    const next=[field.value,line].filter(Boolean).join('\n');
    if(next.length>field.maxLength){status('A jelenet megjegyzése megtelt.');return;}
    field.value=next;attached.push({id:n.id,line});
    status('Megfigyelés a jelenet megjegyzéséhez csatolva. Mentés szükséges.');
  }
  function ingest(text,source,start,end,uncertain=false){
    sync();if(!active()||!project||!ready()){status('Nyiss meg egy videóprojektet és tölts be videót.');return;}
    const value=text.trim();if(!value)return;
    if(uncertain){
      add(value,source,start,end,'note',true);
      if(storageOK)status('Diktálás aktív · tekerés közbeni megfigyelés mentve, időpont ellenőrzendő.');
      return;
    }
    const kind=classify(value);
    if(kind!=='note'){command(kind,start,end);return;}
    // A hosszabb mondat végére illesztett, egyértelmű parancs is működik.
    const tail=value.match(/(?:^|[s,.!?;:])((?:ezt vágjuk ki|ezt mentsük el|ezt mindenképpen emeljük ki|ezt emeljük ki))[.!?,;:]*$/i);
    if(tail && tail.index>0){
      const body=value.slice(0,tail.index).trim().replace(/[,.!?;:]+$/,'').trim();
      if(body)add(body,source,start,end);
      command(classify(tail[1]),end,end);
      return;
    }
    add(value,source,start,end);
    if(storageOK)status((wanted?'Diktálás aktív · ':'')+'Megfigyelés rögzítve: '+stamp(end));
  }
  function render(){
    const list=$('vc-list');list.replaceChildren();
    $('vc-count').textContent=notes.length+' megfigyelés';
    for(const n of notes.slice(-30).reverse()){
      const row=document.createElement('div');row.className='vc-note';
      const meta=document.createElement('small');meta.textContent=stamp(n.videoStart)+'–'+stamp(n.videoEnd)+(n.category?' · Javaslat: '+n.category:'')+(n.kind==='highlight'?' · KIEMELT':'')+(n.clipId?' · Jelenethez mentve':'')+(n.timingUncertain?' · ⚠ Tekerés közben – időpont ellenőrzendő':'');
      const body=document.createElement('div');body.textContent=n.text;row.append(meta,body);
      const actions=document.createElement('div');actions.className='vc-actions';
      const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn-arch-action';b.textContent=label;b.onclick=fn;actions.append(b);};
      button('Ugrás',()=>{if(!ready()||n.videoName!==(clipOriginalFile?.name||clipProjectVideoName||'')){status('A megfigyeléshez tartozó videót töltsd be.');return;}video().currentTime=Math.min(video().duration,n.videoStart);});
      button('Csatolás',()=>attach(n));
      if(n.timingUncertain)button('Időpont = most',()=>{if(!ready()||n.videoName!==(clipOriginalFile?.name||clipProjectVideoName||'')){status('Töltsd be a megfelelő videót.');return;}n.videoStart=n.videoEnd=time();delete n.timingUncertain;persist();render();});
      if(n.category)button('Kategória: '+n.category,()=>{if(!pending()){status('Előbb jelölj ki jelenetet.');return;}clipChooseCategory(n.category);});
      button('Kiemelés',()=>{n.kind=n.kind==='highlight'?'note':'highlight';persist();render();});
      row.append(actions);list.append(row);
    }
  }
  function stop(){
    wanted=false;generation++;clearTimeout(retry);retry=null;
    const r=recognition;recognition=null;
    speechStart=null;speechAnchor=null;seekDuringSpeech=false;hadInterim=false;
    if(r)try{r.abort();}catch(e){}
    $('vc-start').disabled=!Speech;$('vc-stop').disabled=true;$('vc-interim').textContent='';
    if(active())status('Diktálás áll.');
  }
  function start(){
    sync();if(!Speech){status('Ez a böngésző nem támogatja a diktálást. Használd a szöveges mezőt.');return;}
    if(!ready()||!project){status('Előbb tölts be egy videót.');return;}
    if(wanted)return;
    wanted=true;failures=0;generation++;$('vc-start').disabled=true;$('vc-stop').disabled=false;
    listen(generation);
  }
  function listen(token){
    if(!wanted||!active()||token!==generation)return;
    const r=new Speech();recognition=r;r.lang='hu-HU';r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
    speechStart=null;speechAnchor=null;speechEpoch=seekEpoch;seekDuringSpeech=false;hadInterim=false;lastStableTime=time();
    const startedAt=Date.now();
    r.onstart=()=>{if(token===generation)status('Diktálás aktív · magyar');};
    r.onspeechstart=()=>{if(token===generation&&speechStart===null){speechStart=inSeek?lastStableTime:time();speechAnchor=speechStart;speechEpoch=seekEpoch;seekDuringSpeech=inSeek;}};
    r.onresult=e=>{
      if(token!==generation||project!==clipProjectId||!active())return;
      let partial='';
      for(let i=e.resultIndex;i<e.results.length;i++){
        const result=e.results[i],s=result[0].transcript;
        if(result.isFinal){
          const uncertain=seekDuringSpeech||inSeek||speechEpoch!==seekEpoch;
          const end=uncertain?(speechAnchor??lastStableTime):time();
          const begin=uncertain?end:(speechStart===null?end:Math.min(speechStart,end));
          ingest(s,'speech',begin,end,uncertain);
          speechStart=null;speechAnchor=null;speechEpoch=seekEpoch;seekDuringSpeech=false;hadInterim=false;failures=0;
        }else{
          if(speechStart===null){speechStart=inSeek?lastStableTime:time();speechAnchor=speechStart;speechEpoch=seekEpoch;seekDuringSpeech=seekDuringSpeech||inSeek;}
          hadInterim=true;partial+=s+' ';
        }
      }
      $('vc-interim').textContent=partial;
    };
    r.onerror=e=>{
      if(token!==generation)return;
      if(['not-allowed','service-not-allowed','audio-capture','language-not-supported','network'].includes(e.error)){
        stop();status('Diktálási hiba: '+e.error+'. Ellenőrizd a mikrofont / internetet; indítsd újra.');
      }else if(e.error!=='aborted'&&e.error!=='no-speech'){failures++;status('Beszédfelismerési hiba: '+e.error);}
    };
    r.onend=()=>{
      if(token!==generation)return;
      recognition=null;$('vc-interim').textContent='';
      if(wanted&&active()&&project===clipProjectId){
        if(Date.now()-startedAt>5000)failures=0;else failures++;
        if(failures>8){stop();status('A diktálás többször megszakadt. Indítsd újra.');return;}
        status('Diktálás újracsatlakozik…');retry=setTimeout(()=>listen(token),500);
      }
    };
    try{r.start();}catch(e){stop();status('Nem sikerült elindítani: '+e.message);}
  }
  function exportNotes(){
    sync();const blob=new Blob([JSON.stringify({version:1,projectId:project,projectTitle:$('clip-project-title').value,observations:notes},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kezistat-hangnaplo-'+(project||'projekt')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  // Existing save path remains authoritative. This callback runs before clipSave().
  window.kezistatVoiceBeforeClipSave = clip => {
    if(project!==clipProjectId)return;
    const ids=attached.filter(x=>String(clip.note||'').includes(x.line)).map(x=>x.id);
    if(ids.length){clip.voiceObservationIds=[...new Set(ids)];for(const n of notes)if(ids.includes(n.id))n.clipId=clip.id;persist();render();}
    attached=[];
  };
  $('vc-start').onclick=start;$('vc-stop').onclick=stop;
  $('vc-add').onclick=()=>{const f=$('vc-input');if(f.value.trim()&&ready()){ingest(f.value,'typed',time(),time());f.value='';}else status('Tölts be videót és írj megfigyelést.');};
  $('vc-highlight').onclick=()=>{sync();command('highlight',time(),time());};
  $('vc-propose').onclick=()=>{sync();command('propose',time(),time());};
  $('vc-export').onclick=exportNotes;
  $('vc-start').disabled=!Speech;
  if(!Speech)status('A böngészőben nincs beszédfelismerés; a szöveges bevitel használható.');
  const observer=new MutationObserver(()=>{if(!active()){if(wanted)stop();}else sync();});
  observer.observe($('view-clip-editor'),{attributes:true,attributeFilter:['class']});
  video().addEventListener('emptied',()=>{if(wanted)stop();sync();});
  video().addEventListener('timeupdate',()=>{if(!inSeek&&!video().seeking)lastStableTime=time();});
  video().addEventListener('seeking',()=>{
    if(!inSeek){inSeek=true;seekEpoch++;}
    if(speechStart!==null||hadInterim){seekDuringSpeech=true;if(speechAnchor===null)speechAnchor=lastStableTime;}
    else if(!seekDuringSpeech){speechEpoch=seekEpoch;}
    if(wanted)status('Diktálás aktív · videó tekerése…');
  });
  video().addEventListener('seeked',()=>{
    inSeek=false;lastStableTime=time();
    if(wanted)status('Diktálás aktív · új videópozíció: '+stamp(time()));
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&wanted)stop();});
  window.addEventListener('pagehide',stop);
})();