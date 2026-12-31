/* Coach-only controls. A publication is an explicit, immutable copy of a saved revision. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const {positions,el,btn,select,field,rpc,fmt}=PBStudy;
const presets={own:['Felnőtt','U18','U16'],opponent:['Veszprém','Szeged','Tatabánya','Gyöngyös']};
const tidy=x=>String(x||'').trim().replace(/\s+/g,' ');
const fold=x=>tidy(x).toLocaleLowerCase('hu');
const copy=x=>JSON.parse(JSON.stringify(x));
let app,books=[],state={members:[],lessons:[]},custom=[],team='U18',tab='members',selected='',generation=0;
function names(kind){
  const n=[...presets[kind]];
  if(kind==='own')n.push(...custom,...state.members.map(x=>x.team),...state.lessons.map(x=>x.team));
  for(const p of books)if(p.book?.kind===kind&&p.book.name)n.push(p.book.name);
  return [...new Map(n.map(x=>[fold(x),tidy(x)]).reverse()).values()].reverse();
}
function key(p){
  const b=p.book;
  return b?.name&&['own','opponent'].includes(b.kind)?b.kind+'|'+fold(b.name):'unassigned';
}
function label(p){
  return key(p)==='unassigned'?'Besorolatlan':(p.book.kind==='own'?'Saját · ':'Ellenfél · ')+p.book.name;
}
function list(library){
  books=library;
  const filter=$('pb-book-filter'),old=filter.value;
  filter.replaceChildren(new Option('Minden csapat ('+books.length+')',''),new Option('Besorolatlan ('+books.filter(x=>key(x)==='unassigned').length+')','unassigned'));
  for(const kind of ['own','opponent']){
    const group=el('optgroup');group.label=kind==='own'?'Saját csapatok':'Ellenfelek';
    for(const n of names(kind)){
      const id=kind+'|'+fold(n);
      group.append(new Option(n+' ('+books.filter(x=>key(x)===id).length+')',id));
    }
    filter.append(group);
  }
  filter.value=[...filter.options].some(o=>o.value===old)?old:'';
}
function matches(p){const v=$('pb-book-filter').value;return !v||key(p)===v;}
function suggestNames(){
  const kind=$('pb-book-kind').value;
  $('pb-book-name').disabled=!kind;
  $('pb-team-options').replaceChildren(...(kind?names(kind):[]).map(n=>new Option(n,n)));
}
function edit(p,lib,fresh){
  books=lib;
  let kind=p.book?.kind||'',name=p.book?.name||'';
  if(fresh){
    const val=$('pb-book-filter').value;
    if(val.includes('|')){
      kind=val.split('|')[0];name=names(kind).find(n=>kind+'|'+fold(n)===val)||'';
    }
  }
  $('pb-book-kind').value=kind;suggestNames();$('pb-book-name').value=name;
}
function collect(p){
  const kind=$('pb-book-kind').value,n=tidy($('pb-book-name').value);
  if(!kind)delete p.book;
  else p.book={kind,name:names(kind).find(x=>fold(x)===fold(n))||n};
}
function validQuestion(q){
  return q===undefined||!!q&&typeof q.text==='string'&&q.text.trim()&&Array.isArray(q.options)&&
    q.options.length>=2&&q.options.length<=4&&q.options.every(a=>typeof a==='string'&&a.trim())&&
    new Set(q.options.map(fold)).size===q.options.length&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length&&
    (q.explanation===undefined||typeof q.explanation==='string');
}
function validate(p){
  if(p.book&&(!p.book.name||!['own','opponent'].includes(p.book.kind)))throw Error('Írd be a csapat nevét, vagy válaszd a Besorolatlan lehetőséget.');
  for(const [name,frames] of [[p.baseVariant?.name||'Alapváltozat',p.frames],...(p.variants||[]).map(v=>[v.name,v.frames])]){
    const i=frames.findIndex(f=>!validQuestion(f.quiz));
    if(i>=0)throw Error(name+' · '+(i+1)+'. saját lépés – a kérdéshez adj meg legalább két különböző választ és jelöld ki a helyeset.');
  }
}
function question(f,i,shared){
  const q=f.quiz;
  $('pb-question-label').textContent='Taktikai kérdés · '+(i+1)+'. lépés'+(q?(validQuestion(q)?'  ✓':' · hiányos'):'');
  $('pb-question-fields').disabled=shared;
  $('pb-question-tip').textContent=shared?'A közös lépés kérdését a szülőváltozatban szerkesztheted.':
    'A teszt itt megáll, és elrejti a következő nyilakat. A kérdést a figura mentésével rögzíted.';
  $('pb-q-text').value=q?.text||'';
  for(let j=0;j<4;j++)$('pb-q-'+j).value=q?.options[j]||'';
  $('pb-q-key').value=q?.correct??'';
  $('pb-q-why').value=q?.explanation||'';
  hint(q);
}
function hint(q){
  $('pb-q-hint').textContent=!q?'Kérdés nélkül ez a lépés csak az animációban szerepel.':
    validQuestion(q)?'A kérdés készen áll. Mentsd el a figurát.':'Töltsd ki sorban a válaszokat, és jelöld meg a helyes döntést.';
}
function readQuestion(){
  const f=app.frame(),text=$('pb-q-text').value.trim(),explanation=$('pb-q-why').value.trim();
  const options=[0,1,2,3].map(j=>$('pb-q-'+j).value.trim());
  while(options.length&&!options.at(-1))options.pop();
  const correct=$('pb-q-key').value;
  if(!text&&!options.length&&correct===''&&!explanation)delete f.quiz;
  else f.quiz={text,options,correct:correct===''?-1:Number(correct),explanation};
  app.dirty();hint(f.quiz);
  const i=app.current().frameIndex;
  $('pb-question-label').textContent='Taktikai kérdés · '+(i+1)+'. lépés'+(f.quiz?(validQuestion(f.quiz)?'  ✓':' · hiányos'):'');
  const current=$('pb-frames').children[i];
  if(current)current.textContent=String(i+1)+(f.quiz?' ?':'');
}
function suggest(){
  app.stop();app.collect();
  const frames=app.activeFrames(),{frameIndex:i}=app.current(),f=frames[i],next=frames[i+1];
  if(f.quiz&&!confirm('Lecseréled az itt megadott kérdést?'))return;
  const owner=PBMotion.ballOwner(f),target=next&&PBMotion.ballOwner(next);
  const shot=f.arrows.find(a=>a.kind==='shot');
  let right,opts,text,explanation;
  if(shot){
    text='Mivel fejezzük be ezt az akciót?';right='Kapura lövéssel';opts=['Visszapasszal','Keresztmozgással',right];
    explanation='A rajzolt lövésnyíl a kapu felé mutat.';
  }else if(target&&owner&&target.id!==owner.id&&positions[target.id]){
    text='Kihez kerül a labda a következő lépésben?';right=positions[target.id];
    opts=[right,...f.players.filter(p=>p.side==='a'&&p.id!==target.id&&p.id!==owner.id).slice(0,2).map(p=>positions[p.id])];
    explanation='A következő labdabirtokos a kijelölt poszton fogadja az átadást.';
  }else if(next&&f.players.some(p=>p.side==='a'&&next.players.some(x=>x.id===p.id&&Math.abs(x.x-p.x)>25))){
    const p=f.players.find(p=>p.side==='a'&&next.players.some(x=>x.id===p.id&&Math.abs(x.x-p.x)>25));
    const dx=next.players.find(x=>x.id===p.id).x-p.x;
    text=(positions[p.id]||p.label)+' – merre mozdul a táblán a következő lépés végére?';
    opts=['Balra','Jobbra','Ugyanazon a vonalon marad'];right=opts[dx<0?0:1];
    explanation='A tábla két egymást követő helyzetét hasonlítsd össze.';
  }else if(owner&&positions[owner.id]){
    text='Kinél van most a labda?';right=positions[owner.id];
    opts=[right,...f.players.filter(p=>p.side==='a'&&p.id!==owner.id).slice(0,2).map(p=>positions[p.id])];
    explanation='A labda helyét a sárga pont mutatja.';
  }else{$('pb-q-hint').textContent='Ehhez a helyzethez írj saját kérdést.';return;}
  for(let j=opts.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[opts[j],opts[k]]=[opts[k],opts[j]];}
  f.quiz={text,options:opts,correct:opts.indexOf(right),explanation};app.dirty();app.render();
  $('pb-q-hint').textContent='Javaslat a rajz alapján. Ellenőrizd a döntést, majd mentsd a figurát.';
}
// Resolve the same nested decision points as the editor, on a private copy.
// Whitelist lesson fields. No raw play record, video link or draft is sent.
function lessons(play,animationOnly=false){
  const p=copy(play);
  if(!animationOnly)validate(p);
  const list=[{...p.baseVariant,id:'base',number:1,frames:p.frames},...(p.variants||[])];
  const byId=new Map(list.map(v=>[v.id,v]));
  function path(v){
    if(v.id==='base')return v.frames;
    const parent=path(byId.get(v.parentId)),i=parent.findIndex(f=>f.stepId===v.forkId);
    if(i<0)throw Error('Hiányzó döntési pont.');
    v.frames[0].players=copy(parent[i].players);
    return [...parent.slice(0,i),...v.frames];
  }
  return list.map(v=>{
    const questions=[];
    const frames=path(v).map((f,step)=>{
      if(f.quiz&&!animationOnly)questions.push({...f.quiz,step});
      return {players:f.players,arrows:f.arrows,feints:f.feints,screens:f.screens,timings:f.timings,
        coachingMarks:f.coachingMarks,note:f.note||'',duration:PBMotion.clamp(Number(f.duration)||2,.5,15)};
    });
    const guide={'A figura célja':p.description,'Mikor alkalmazzuk?':v.condition,'Döntéshozó':v.decisionMaker,
      'Kulcsfeladat':v.keyTask,'Mire figyelj?':v.watch,'Gyakori hiba':v.mistake};
    return {name:'V'+v.number+' · '+(v.name||'Alapváltozat'),guide,frames,questions};
  });
}
function preview(p,id='base',animationOnly=false){
  try{
    const variants=lessons(p,animationOnly);
    function show(i,position,settings){
      const v=variants[i],switcher=select(variants.map((x,j)=>[j,x.name]),i,'Változat');
      switcher.onchange=()=>show(Number(switcher.value),$('study-tools').querySelector('select[aria-label=Poszt]')?.value,PBStudy.settings());
      PBStudy.open({...v,title:p.name||'Új mozgás',switcher,position:position||'a3',preview:true,animationOnly,settings,
        submit:async answers=>({score:v.questions.filter((q,j)=>q.correct===answers[j]).length,total:v.questions.length,details:v.questions})});
    }
    show(id==='base'?0:1+p.variants.findIndex(v=>v.id===id));
  }catch(e){if($('pb-class').open)msg(e.message);else alert(e.message);}
}
function msg(text){$('class-message').textContent=text;}
function reset(){
  generation++;state={members:[],lessons:[]};custom=[];books=[];selected='';team='U18';tab='members';
  if($('pb-class').open)$('pb-class').close();
  PBStudy.close();
  for(const id of ['pb-book-filter','pb-team-options','class-panel','class-team'])$(id).replaceChildren();
  for(const id of ['pb-search','pb-book-name','pb-filter','pb-book-kind','pb-q-text','pb-q-why','pb-q-key','pb-q-0','pb-q-1','pb-q-2','pb-q-3'])$(id).value='';
  msg('');$('pb-class').querySelector('.class-wrap').inert=false;
}
async function request(op,args,success='',refresh=false){
  const gen=generation,wrap=$('pb-class').querySelector('.class-wrap');
  if(wrap.inert)return;
  try{
    app.ensureScope();const c=app.context();
    if(!c)throw Error('A meghívókhoz és a kiadáshoz jelentkezz be a KéziStatba.');
    wrap.inert=true;msg('Betöltés…');
    if(refresh){
      await app.refresh();app.ensureScope();
      if(gen!==generation)return;
      books=app.read();
      if($('view-playbook-list').classList.contains('active'))app.renderList();
    }
    if(op){
      await rpc(c.client,op,args);app.ensureScope();
      if(gen!==generation)return;
    }
    const next=await rpc(c.client,'coach');app.ensureScope();
    if(gen!==generation)return;
    state=next;render();msg(success);
  }catch(e){if(gen===generation)msg(e.message);}
  finally{if(gen===generation)wrap.inert=false;}
}
function coach(p){
  try{
    app.ensureScope();books=app.read();
    tab=p?'lessons':'members';selected=p?.id||'';
    if(p?.book?.kind==='own')team=p.book.name;
    $('class-panel').replaceChildren();$('pb-class').showModal();request();
  }catch(e){alert(e.message);}
}
const members=()=>state.members.filter(m=>m.team===team);
const issued=()=>state.lessons.filter(l=>l.team===team);
const panel=()=>$('class-panel');
function render(){
  const groups=names('own');
  if(!groups.includes(team))team=groups[0];
  $('class-team').replaceChildren(...groups.map(x=>new Option(x,x)));
  $('class-team').value=team;
  for(const b of $('class-tabs').children){
    b.classList.toggle('pb-selected',b.dataset.tab===tab);b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  }
  panel().replaceChildren();msg('');
  if(tab==='members')renderMembers();
  else if(tab==='lessons')renderLessons();
  else renderReports();
}
function renderMembers(){
  const form=el('form',undefined,'class-toolbar'),name=el('input');
  name.required=true;name.maxLength=60;name.placeholder='Név vagy becenév';name.id='class-name';
  const position=select(Object.entries(positions),'a3','Poszt');position.id='class-position';
  const add=el('button','Meghívó készítése','pb-button pb-primary');add.id='class-invite';
  form.append(field('Játékos',name),field('Saját poszt',position),add);
  form.onsubmit=e=>{
    e.preventDefault();if(!tidy(name.value))return msg('Adj meg nevet.');
    request('invite',{team,nickname:tidy(name.value),position:position.value},'Meghívó elkészült. Másold ki a személyes linket.');
  };
  panel().append(form,el('p','A személyes link 7 napig érvényes, egyszer használható. Csak az adott játékosnak küldd el. A csatlakozás után a csapat minden kiadott figuráját látja.','pb-muted'));
  const all=members().sort((a,b)=>Number(a.joined)-Number(b.joined));
  if(!all.length)panel().append(el('p','Ebben a csapatban még nincs meghívott játékos.','class-empty'));
  for(const m of all){
    const item=el('article',undefined,'pb-item'),row=el('div',undefined,'class-toolbar');
    const expired=new Date(m.expires)<new Date();
    item.append(el('h3',m.nickname),el('p',m.joined?'Csatlakozott':expired?'Lejárt meghívó':'Csatlakozásra vár · '+fmt(m.expires)+'-ig'));
    const pos=select(Object.entries(positions),m.position,'Poszt');
    row.append(field('Poszt',pos),btn('Poszt mentése',()=>request('position',{member:m.id,position:pos.value},'Poszt mentve.')));
    if(!m.joined){
      if(!expired){
        const url=new URL('./jatekos.html',location.href);url.hash='meghivo='+m.code;
        const link=el('input');link.readOnly=true;link.value=url.href;link.onfocus=()=>link.select();
        item.append(field('Személyes link',link));
        row.append(btn('Link másolása',async()=>{
          try{await navigator.clipboard.writeText(url.href);msg('Személyes link kimásolva.');}
          catch{link.focus();link.select();msg('Másold ki a kijelölt linket.');}
        },'pb-primary'));
      }
      row.append(btn('Új link',()=>{if(confirm('Érvényteleníted az előző meghívót?'))request('renew',{member:m.id},'Új link készült.');}));
    }
    row.append(btn('Visszavonás',()=>{
      if(confirm(m.nickname+' hozzáférése és a csapatban elért eredményei is törlődnek. Folytatod?'))request('revoke',{member:m.id},'Hozzáférés visszavonva.');
    },'class-danger'));
    item.append(row);panel().append(item);
  }
}
function renderLessons(){
  const available=books.filter(p=>p.frames?.length);
  if(!available.length){panel().append(el('p','Először hozz létre és ments el egy táblás mozgást.','class-empty'));return;}
  const active=issued().filter(l=>l.active);
  panel().append(el('p','A játékosok a mentett figura összes változatát, lépésleírását, szakmai útmutatóját és tesztjét kapják meg. A videólinkek privátak maradnak. A későbbi módosításokat külön adhatod ki.','pb-muted'));
  const chosen=available.find(p=>p.id===selected)||available.find(p=>key(p)==='own|'+fold(team))||available[0];
  const picker=select(available.map(p=>[p.id,p.name+' · '+label(p)]),chosen.id,'Figura');
  picker.id='class-play';picker.onchange=()=>{selected=picker.value;render();};
  const source=el('div',undefined,'pb-item');
  source.append(field('Mentett figura',picker));
  const previous=active.find(l=>l.play===chosen.id),revision=app.revision(chosen);
  const action=el('div',undefined,'class-toolbar');
  action.append(btn('Játékoselőnézet',()=>preview(chosen)));
  if(revision&&previous?.revision===revision)action.append(el('strong','Már kiadva','class-tag'));
  else{
    const publish=btn(previous?'Új verzió kiadása':team+' · Kiadás',()=>{
      if(!confirm('Kiadod a(z) „'+chosen.name+'” összes változatát a(z) '+team+' csapatnak?'+(previous?' A korábbi eredmények az előzményekben maradnak.':'')))return;
      try{request('publish',{team,play:chosen.id,revision,replace:previous?.id||null,variants:lessons(chosen)},'Kiadva a csapatnak.');}
      catch(e){msg(e.message);}
    },'pb-primary');
    publish.id='class-publish';publish.disabled=!revision;action.append(publish);
  }
  source.append(action);panel().append(source,el('h3',team+' · '+active.length+' aktív figura'));
  for(const l of active){
    const c=el('article',undefined,'pb-item');
    c.append(el('h3',l.title),el('p',l.variants.length+' változat · '+fmt(l.published)),btn('Kiadás visszavonása',()=>{
      if(confirm('A játékosok többé nem nyithatják meg ezt a kiadást. Az eredmények megmaradnak. Folytatod?'))request('withdraw',{lesson:l.id},'Kiadás visszavonva.');
    }));panel().append(c);
  }
}
function renderReports(){
  const all=issued(),players=members();
  if(!all.length){panel().append(el('p','Az első figura kiadása után itt követheted, ki nyitotta meg és mennyi pontot ért el.','class-empty'));return;}
  const picker=select(all.map(l=>[l.id,(l.active?'':'Korábbi · ')+l.title+' · '+fmt(l.published)]),all[0].id,'Kiadott figura');
  const box=el('div');panel().append(field('Kiadás',picker),box);
  function show(){
    const l=all.find(x=>x.id===picker.value);
    box.replaceChildren();
    l.variants.forEach((v,index)=>{
      const section=el('article',undefined,'pb-item');
      const rows=l.progress.filter(x=>x.variant===index);
      const scores=rows.filter(x=>x.attempts>0);
      section.append(el('h3',v.name),el('p',rows.length+' / '+players.length+' megnyitotta · '+
        (v.count?scores.length+' tesztelő'+(scores.length?' · utolsó eredmények átlaga '+Math.round(100*scores.reduce((s,x)=>s+x.last_score,0)/(scores.length*v.count))+'%':''):'Nincs teszt')));
      for(const player of players){
        const p=rows.find(x=>x.member===player.id);
        const row=el('div',undefined,'class-report');
        row.append(el('strong',player.nickname+' · '+positions[player.position]),el('span',p?p.views+' megnyitás · '+fmt(p.opened):player.joined?'Még nem nyitotta meg':'Meghívva'));
        if(v.count)row.append(el('span',p?.attempts?'Utolsó '+p.last_score+'/'+v.count+' · legjobb '+p.best+'/'+v.count+' · '+p.attempts+' próbálkozás'+(p.answered?' · '+fmt(p.answered):''):'Még nincs eredmény'));
        section.append(row);
      }
      box.append(section);
    });
  }
  picker.onchange=show;show();
}
function init(api){
  app=api;
  $('pb-list-new').onclick=app.openNew;
  $('pb-book-filter').onchange=app.renderList;
  $('pb-book-kind').onchange=()=>{$('pb-book-name').value='';suggestNames();app.dirty();};
  $('pb-book-name').oninput=app.dirty;
  $('pb-question-fields').oninput=readQuestion;
  $('pb-q-key').onchange=readQuestion;
  $('pb-q-suggest').onclick=suggest;
  $('pb-q-clear').onclick=()=>{
    if(!app.frame().quiz||!confirm('Törlöd ennek a lépésnek a kérdését?'))return;
    app.stop();app.collect();delete app.frame().quiz;app.dirty();app.render();
  };
  $('pb-study-preview').onclick=()=>{app.stop();app.collect();const {draft,variantId}=app.current();preview(draft,variantId);};
  $('pb-kit-open').onclick=()=>{app.stop();app.collect();const {draft,variantId}=app.current();preview(draft,variantId,true);};
  $('pb-coach').onclick=()=>coach();
  $('class-close').onclick=()=>$('pb-class').close();
  $('class-team').onchange=e=>{team=e.target.value;selected='';render();};
  $('class-new').onclick=()=>{
    const n=tidy(prompt('Saját csapat neve (a meghívóval vagy kiadással kerül mentésre)'));
    if(!n)return;
    if(n.length>80)return msg('A csapatnév legfeljebb 80 karakter lehet.');
    team=names('own').find(x=>fold(x)===fold(n))||n;custom.push(team);selected='';render();
  };
  $('class-refresh').onclick=()=>request(null,{},'Frissítve.',true);
  for(const b of $('class-tabs').children)b.onclick=()=>{tab=b.dataset.tab;render();};
}
window.PBClassroom={init,reset,edit,collect,validate,validQuestion,question,preview,coach,list,label,matches};
})();
