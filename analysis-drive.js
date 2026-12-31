/* Drive source references for analysis and archived video room. No durable video cache. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),dialog=$('analysis-drive-dialog'),host=$('analysis-drive-list'),status=$('analysis-drive-status');
let seq=0,mode='live',trail=[],files=[],liveUrl='',busy=false;
const user=()=>cloudUser?.id||'local';
const match=k=>k==='live'?activeMatch:currentVideoMatch;
const screen=k=>k==='live'?'view-main-app':'view-video-room';
const valid=(k,m,u)=>!!m&&match(k)===m&&user()===u&&$(screen(k)).classList.contains('active');
const output=k=>$(k==='live'?'analysis-drive-live-status':'room-video-save-status');
const ref=k=>match(k)?.analysisDriveVideo||null;
const key=m=>m?.id!=null?'match:'+String(m.id):m?.projectId?'project:'+String(m.projectId):null;
async function saveLink(m,source,k){
 const uid=cloudUser?.id, id=key(m);if(!uid||!cloudClient||!id)throw Error('A tartós mentéshez KéziStat-felhőkapcsolat és mérkőzésazonosító szükséges.');
 const {error}=await cloudClient.from('handball_analysis_video_links').upsert({user_id:uid,match_key:id,drive_id:source.id,file_name:source.name,updated_at:new Date().toISOString()},{onConflict:'user_id,match_key'});
 if(error)throw error;
 if(cloudUser?.id!==uid)throw Error('A bejelentkezett fiók megváltozott.');
 m.analysisDriveVideo=source;
 if(k==='live'||(k==='room'&&videoRoomIsLive))saveLiveState();else localStorage.setItem('handball_db',JSON.stringify(db));
}
async function lookup(m){
 const uid=cloudUser?.id,id=key(m);if(!uid||!cloudClient||!id)return m?.analysisDriveVideo||null;
 const {data,error}=await cloudClient.from('handball_analysis_video_links').select('drive_id,file_name').eq('user_id',uid).eq('match_key',id).maybeSingle();
 if(error)throw error;if(cloudUser?.id!==uid)throw Error('A fiók megváltozott.');
 return data?{id:data.drive_id,name:data.file_name}:m.analysisDriveVideo||null;
}
async function archiveLink(m,archived){
 const source=await lookup(m);if(!source?.id)return;
 await saveLink(archived,source,'archive');
}

// A random per-page media URL, mapped to an authenticated Drive file only in memory.
const streams=new Map(), slots=new Map();let registrationPromise,refreshPromise;
function forget(k){const url=slots.get(k);slots.delete(k);if(url&&!Array.from(slots.values()).includes(url))streams.delete(url.split('/').pop());}
function bindSlot(k,url){if(slots.get(k)===url)return;forget(k);slots.set(k,url);}
function streamSource(url){const id=String(url||'').split('/').pop(),d=streams.get(id);return d&&d.user===user()?d.source:null;}
async function registerStream(){
 if(!navigator.serviceWorker||!window.isSecureContext)throw Error('Az online lejátszás HTTPS-t és támogatott böngészőt igényel.');
 if(!registrationPromise)registrationPromise=(async()=>{
  const script=new URL('./drive-stream-sw.js',location.href);
  const reg=await navigator.serviceWorker.register(script,{scope:'./',updateViaCache:'none'});
  if(navigator.serviceWorker.controller?.scriptURL!==script.href){
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',check);reject(Error('A lejátszó aktiválásához frissítsd az oldalt.'));},15000);
    function check(){if(navigator.serviceWorker.controller?.scriptURL===script.href){clearTimeout(timeout);navigator.serviceWorker.removeEventListener('controllerchange',check);resolve();}}
    navigator.serviceWorker.addEventListener('controllerchange',check);check();});
  }return reg;
 })().catch(e=>{registrationPromise=null;throw e;});
 return registrationPromise;
}
navigator.serviceWorker?.addEventListener('message',async event=>{
 if(event.data?.type!=='KS_DRIVE_STREAM_AUTH'||!event.ports?.[0]||event.source?.scriptURL!==navigator.serviceWorker.controller?.scriptURL)return;
 const port=event.ports[0],d=streams.get(event.data.id);
 try{
  if(!d||d.user!==user()||!cloudUser)throw Error('No source');
  if(event.data.refresh&&isDriveAuthorized()){if(!refreshPromise){driveAccessToken=null;driveTokenExpiresAt=0;}}
  if(!isDriveAuthorized()){if(!refreshPromise)refreshPromise=clipEnsureDriveAccess().finally(()=>refreshPromise=null);if(!await refreshPromise)throw Error('Drive sign-in required');}
  if(d.user!==user()||!cloudUser||streams.get(event.data.id)!==d)throw Error('Source changed');
  port.postMessage({token:driveAccessToken,expires:driveTokenExpiresAt,fileId:d.source.id,size:d.size,mime:d.mime});
 }catch(e){port.postMessage(null);}finally{port.close();}
});
async function streamURL(source){
 const reg=await registerStream(),uid=user();
 const meta=await driveFetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(source.id)+'?fields=id,name,size,mimeType,capabilities(canDownload)&supportsAllDrives=true');
 const size=Number(meta.size);if(!Number.isSafeInteger(size)||size<=0||meta.capabilities?.canDownload===false)throw Error('A fájl nem játszható le közvetlenül.');
 if(uid!==user())throw Error('A fiók megváltozott.');
 const id=crypto.randomUUID(),url=new URL('__ks_drive_media__/'+id,reg.scope).href;
 streams.set(id,{source,user:uid,size,mime:meta.mimeType||'video/mp4'});
 try{const response=await fetch(url,{headers:{Range:'bytes=0-0'},cache:'no-store'});if(response.status!==206||(await response.arrayBuffer()).byteLength!==1)throw Error('A részleges Drive-letöltés nem indult el ('+response.status+').');return url;}
 catch(e){streams.delete(id);throw e;}
}
function setMedia(k,url,source){
 const v=$(k==='live'?'live-video-player':'match-video');
 v.pause();v.onerror=null;
 if(k==='live'){loadLiveVideo({target:{files:[]}},source,url);}
 else{if(roomVideoObjectUrl)URL.revokeObjectURL(roomVideoObjectUrl);roomVideoObjectUrl=null;roomVideoFile=null;v.onloadedmetadata=()=>{initializeVideoSliders(v);seekTimelineFilterStart(v,true);if(!currentVideoFilter?.careerPlaylist&&currentVideoFilter?.eventIds?.length){const first=videoEventList()[0];if(first){try{playVideoEventById(first.id);}catch(e){console.warn('Jelenetugrás',e);}}}};v.src=url;v.load();}
 bindSlot(k,url);
 v.onerror=()=>{if(v.src!==url)return;output(k).textContent='Online lejátszási hiba ('+(v.error?.code||'?')+'). Próbáld a Mentett Drive-videó gombot, vagy a Teljes letöltést.';};
}
async function downloadSource(url,out){const source=streamSource(url);if(!source)return null;return clipDownloadDriveFileById(source.id,source.name,out);}
function carryRoom(url){if(streamSource(url))bindSlot('room',url);}
function clearStreams(){for(const k of ['live','room']){const v=$(k==='live'?'live-video-player':'match-video');if(v&&slots.has(k)){v.pause();v.removeAttribute('src');v.load();}}streams.clear();slots.clear();}

const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn-arch-action';b.textContent=text;b.onclick=fn;return b;};
function releaseLive(){forget('live');if(liveUrl?.startsWith('blob:'))URL.revokeObjectURL(liveUrl);liveUrl='';}
function clearLive(){seq++;releaseLive();const v=$('live-video-player');v.pause();v.removeAttribute('src');v.load();v.style.display='none';$('live-video-label').style.display='';output('live').textContent='';updateAnalysisVideoProgress();}
function render(){host.replaceChildren();$('analysis-drive-path').textContent=trail.map(x=>x.name).join(' / ');$('analysis-drive-back').disabled=trail.length<=1||busy;const q=$('analysis-drive-search').value.toLocaleLowerCase('hu');for(const f of files.filter(x=>x.name.toLocaleLowerCase('hu').includes(q))){const folder=f.mimeType==='application/vnd.google-apps.folder';const b=button((folder?'📁 ':'▶ ')+f.name,()=>{if(busy)return;if(folder){trail.push(f);$('analysis-drive-search').value='';browse();}else attach(mode,{id:f.id,name:f.name},true);});b.disabled=busy;host.append(b);}if(!host.children.length)host.textContent='Nincs találat ebben a mappában.';}
async function browse(){const n=++seq;status.textContent='Mappa betöltése…';host.replaceChildren();try{const folder=trail.at(-1);const q="'"+driveEscapeQueryValue(folder.id)+"' in parents and trashed=false";const all=await clipDriveList(q,'nextPageToken,files(id,name,mimeType,size)');if(n!==seq||!dialog.open)return;files=all.filter(f=>f.mimeType==='application/vnd.google-apps.folder'||f.mimeType?.startsWith('video/')||/\.(mp4|mov|mkv|avi|webm|m4v)$/i.test(f.name)).sort((a,b)=>(b.mimeType==='application/vnd.google-apps.folder')-(a.mimeType==='application/vnd.google-apps.folder')||a.name.localeCompare(b.name,'hu'));status.textContent='';render();}catch(e){if(n===seq)status.textContent=e.message;}}
async function open(k){if(busy)return;mode=k;const m=match(k),u=user(),n=++seq;trail=[];files=[];host.replaceChildren();$('analysis-drive-search').value='';status.textContent='Drive kapcsolat…';if(!dialog.open)dialog.showModal();try{if(!isDriveAuthorized())await requestDriveAccessToken();if(n!==seq||!valid(k,m,u)||!dialog.open)return;const root=await clipEnsureNamedFolder(CLIP_DRIVE_ROOT);if(n!==seq||!valid(k,m,u)||!dialog.open)return;trail=[{id:root,name:CLIP_DRIVE_ROOT}];await browse();}catch(e){if(n===seq)status.textContent='Drive-hiba: '+e.message;}}
async function attach(k,source,manual,full=false){if(busy)return;const m=match(k),u=user(),n=++seq,out=output(k);if(!valid(k,m,u))return;busy=true;if(k==='room')++roomVideoRestoreToken;if(dialog.open)render();const progress=dialog.open?status:out;try{if(!isDriveAuthorized()){if(manual)await requestDriveAccessToken();else if(!await clipEnsureDriveAccess()){out.textContent='Mentett Drive-videó: '+source.name+' · kattints a Mentett Drive-videó gombra.';if(k==='room'&&currentVideoFilter?.careerPlaylist)window.KSStatVideo?.queueFail('Drive-engedély szükséges');return;}}if(n!==seq||!valid(k,m,u))return;if(manual){progress.textContent='Videóhivatkozás mentése a felhőbe…';try{await saveLink(m,source,k);}catch(e){throw Error('Felhőmentési hiba: '+e.message);}if(n!==seq||!valid(k,m,u))return;}
if(full){const file=await clipDownloadDriveFileById(source.id,source.name,progress);if(n!==seq||!valid(k,m,u))return;forget(k);if(k==='live'){loadLiveVideo({target:{files:[file]}},source);saveLiveState();}else roomAttachVideo(file);}
else{progress.textContent='Online lejátszó kapcsolódik…';const url=await streamURL(source);if(n!==seq||!valid(k,m,u)){streams.delete(url.split('/').pop());return;}setMedia(k,url,source);}
if(n!==seq||!valid(k,m,u))return;out.textContent=(full?'Drive-videó betöltve: ':'Online Drive-videó: ')+source.name+(manual?' · felhőben mentve':' · mentett hivatkozás');if(dialog.open)dialog.close();}catch(e){if(n===seq&&valid(k,m,u)){progress.textContent='Videóbetöltési hiba: '+e.message;out.textContent='Videóbetöltési hiba: '+e.message;if(k==='room'&&currentVideoFilter?.careerPlaylist)window.KSStatVideo?.queueFail(e.message);}}finally{busy=false;if(dialog.open)render();}}
async function restore(k,manual=false,full=false){const m=match(k),u=user(),n=++seq;if(!m)return;const out=output(k);out.textContent='Mentett videó keresése a felhőben…';try{const source=await lookup(m);if(n!==seq||!valid(k,m,u))return;if(!source?.id){if(k==='room'&&!manual){if(currentVideoFilter?.careerPlaylist){out.textContent='Nincs mentett Drive-hivatkozás. Válassz videót a Drive-ból.';window.KSStatVideo?.queueFail('Nincs hozzárendelt Drive-videó');return;}roomRestoreVideo(m);return;}out.textContent='Nincs mentett Drive-hivatkozás. Válassz videót a Drive-ból.';return;}return attach(k,source,manual,full);}catch(e){if(n===seq&&valid(k,m,u)){out.textContent='Videókapcsolat betöltési hiba: '+e.message;if(k==='room'&&currentVideoFilter?.careerPlaylist)window.KSStatVideo?.queueFail(e.message);}}}
$('analysis-drive-search').oninput=render;$('analysis-drive-back').onclick=()=>{if(!busy&&trail.length>1){trail.pop();browse();}};$('analysis-drive-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{seq++;});
// Review has its own video element. It never replaces the live/room stream or stores a token.
async function reviewStream(match,project) {
 const uid=user();
 if(!isDriveAuthorized()&&!await clipEnsureDriveAccess())return null;
 if(user()!==uid)return null;
 const source=project?.driveFileId?{id:project.driveFileId,name:project.videoName}:
   project?await clipDriveFind(project.id):await lookup(match)||await clipDriveFind(roomVideoId(match));
 if(!source?.id||user()!==uid)return null;
 const url=await streamURL(source);
 return {url,release(){streams.delete(url.split('/').pop());}};
}
window.KSAnalysisDrive={open,restore,reviewStream,archiveLink,downloadSource,streamSource,carryRoom,forget,clearStreams,reference:ref,releaseLive,trackLive:url=>{liveUrl=url;},clearLive,invalidate:()=>{seq++;}};
})();
