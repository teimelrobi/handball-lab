/* This entry point has its own auth session and never boots match sync or the editor. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const {el,btn,rpc,positions}=PBStudy;
const codePattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
let client,user=null,token=0,library=null,opening=false;
function status(text){$('student-msg').textContent=text;}
function error(err){status(err.message||'Nem sikerült kapcsolódni.');}
function reset(){
  token++;library=null;opening=false;user=null;
  PBStudy.close();
  $('student-content').hidden=$('student-logout').hidden=true;$('student-auth').hidden=false;
  $('student-lessons').replaceChildren();$('student-team').replaceChildren();
  $('student-password').value='';$('student-account').textContent='';
}
async function setUser(next){
  if(next?.id===user?.id&&next)return;
  reset();user=next;
  if(!user){status('');return;}
  $('student-logout').hidden=$('student-content').hidden=false;$('student-auth').hidden=true;
  $('student-account').textContent=user.email;
  $('student-join').open=!!$('student-code').value;
  await reload();
}
async function reload(){
  if(!user)return;
  const session=++token;
  status('Figurák betöltése…');
  try{
    const result=await rpc(client,'student');
    if(session!==token)return;
    library=result;
    const teams=$('student-team'),previous=teams.value;
    teams.replaceChildren(...library.members.map(m=>new Option(m.team+' · '+m.nickname+' · '+positions[m.position],m.id)));
    if(library.members.some(m=>m.id===previous))teams.value=previous;
    if(!library.members.length)$('student-join').open=true;
    status('');render();
  }catch(e){if(session===token){library=null;$('student-lessons').replaceChildren();error(e);}}
}
function render(){
  const member=$('student-team').value,container=$('student-lessons');
  container.replaceChildren();
  if(!library)return;
  for(const l of library.lessons.filter(x=>x.member===member)){
    const card=el('article',undefined,'pb-item');
    card.append(el('h3',l.title));
    l.variants.forEach((v,i)=>{
      const progress=l.progress.find(p=>p.variant===i);
      const b=btn('',()=>show(l,i,b),'student-variant');
      const info=[progress?'Megnyitva':'Új',v.count?v.count+' kérdés':'Animáció'];
      if(progress?.attempts)info.push('Utolsó '+progress.last_score+'/'+v.count+' · legjobb '+progress.best+'/'+v.count);
      b.append(el('strong','▶  '+v.name),el('span',info.join(' · ')));
      card.append(b);
    });
    container.append(card);
  }
  if(!container.children.length)container.append(el('p',member?'Edződ még nem adott ki figurát ennek a csapatnak.':'Az első csatlakozáshoz nyisd meg az edződtől kapott személyes linket.','class-empty'));
}
async function show(l,i,b){
  if(opening)return;
  opening=true;b.disabled=true;
  const session=token,args={lesson:l.id,variant:i};
  status('Megnyitás…');
  try{
    const item=await rpc(client,'open',args);
    if(session!==token)return;
    status('');
    PBStudy.open({...item,title:l.title,
      submit:answers=>{
        if(session!==token)throw Error('Lépj be újra.');
        return rpc(client,'submit',{...args,answers});
      },
      onClose:()=>{if(session===token)reload();}
    });
  }catch(e){if(session===token)error(e);}
  finally{opening=false;b.disabled=false;}
}
$('student-invite').onsubmit=async e=>{
  e.preventDefault();
  const raw=$('student-code').value.trim(),code=raw.includes('#')?new URLSearchParams(raw.split('#')[1]).get('meghivo'):raw;
  if(!codePattern.test(code))return status('Másold be a teljes meghívólinket vagy a meghívókódot.');
  const session=token;
  e.target.inert=true;
  try{
    const prior=new Set(library?.members.map(m=>m.id)||[]);
    const joined=await rpc(client,'join',{code});
    if(session!==token)return;
    $('student-code').value='';$('student-join').open=false;
    await reload();
    const m=library?.members.find(x=>x.team===joined.team&&!prior.has(x.id));
    if(m){$('student-team').value=m.id;render();status('Csatlakoztál a csapathoz.');}
  }catch(err){if(session===token)error(err);}
  finally{e.target.inert=false;}
};
$('student-auth').onsubmit=async e=>{
  e.preventDefault();
  const signup=e.submitter?.id==='student-register';
  const email=$('student-email').value.trim(),password=$('student-password').value;
  status(signup?'Regisztráció…':'Belépés…');e.target.inert=true;
  try{
    const result=signup?await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):
      await client.auth.signInWithPassword({email,password});
    if(result.error){
      status(signup?'Sikertelen regisztráció. Ellenőrizd az e-mail-címet és válassz erősebb jelszót.':'Nem sikerült belépni. Ellenőrizd az e-mail-címet, a jelszót és a megerősítő levelet.');
      return;
    }
    $('student-password').value='';
    if(!result.data.session)status('Erősítsd meg a regisztrációt az e-mailben kapott linken, majd térj vissza ide és jelentkezz be.');
    else await setUser(result.data.session.user);
  }catch(err){error(err);}
  finally{e.target.inert=false;}
};
$('student-logout').onclick=async()=>{
  $('student-code').value='';$('student-email').value='';
  reset();const result=await client.auth.signOut({scope:'local'});
  status(result.error?'Nem sikerült kijelentkezni. Ellenőrizd az internetkapcsolatot.':'');
};
$('student-team').onchange=render;
$('student-refresh').onclick=reload;
window.addEventListener('DOMContentLoaded',async()=>{
  if(incomingCode&&codePattern.test(incomingCode)){
    $('student-code').value=incomingCode;
    $('student-intro').textContent='Meghívót kaptál. Lépj be vagy regisztrálj a saját e-mail-címeddel, majd koppints a Csatlakozás gombra.';
  }
  if(!window.supabase?.createClient)return status('Nem érhető el a bejelentkezés. Ellenőrizd az internetkapcsolatot, majd frissíts.');
  try{
    client=window.supabase.createClient(playerConfig.url,playerConfig.key,{auth:{storageKey:'kezistat_student_session_v1'}});
    client.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT')reset();
      else if(session?.user&&session.user.id!==user?.id)setTimeout(()=>setUser(session.user),0);
    });
    const {data,error:err}=await client.auth.getSession();
    if(err)throw err;
    await setUser(data.session?.user||null);
  }catch(err){error(err);}
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
})();
