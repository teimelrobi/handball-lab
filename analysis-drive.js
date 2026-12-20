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

const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn-arch-action';b.textContent=text;b.onclick=fn;return b;};
function releaseLive(){if(liveUrl)URL.revokeObjectURL(liveUrl);liveUrl='';}
function clearLive(){seq++;releaseLive();const v=$('live-video-player');v.pause();v.removeAttribute('src');v.load();v.style.display='none';$('live-video-label').style.display='';output('live').textContent='';updateAnalysisVideoProgress();}
function render(){host.replaceChildren();$('analysis-drive-path').textContent=trail.map(x=>x.name).join(' / ');$('analysis-drive-back').disabled=trail.length<=1||busy;const q=$('analysis-drive-search').value.toLocaleLowerCase('hu');for(const f of files.filter(x=>x.name.toLocaleLowerCase('hu').includes(q))){const folder=f.mimeType==='application/vnd.google-apps.folder';const b=button((folder?'📁 ':'▶ ')+f.name,()=>{if(busy)return;if(folder){trail.push(f);$('analysis-drive-search').value='';browse();}else attach(mode,{id:f.id,name:f.name},true);});b.disabled=busy;host.append(b);}if(!host.children.length)host.textContent='Nincs találat ebben a mappában.';}
async function browse(){const n=++seq;status.textContent='Mappa betöltése…';host.replaceChildren();try{const folder=trail.at(-1);const q="'"+driveEscapeQueryValue(folder.id)+"' in parents and trashed=false";const all=await clipDriveList(q,'nextPageToken,files(id,name,mimeType,size)');if(n!==seq||!dialog.open)return;files=all.filter(f=>f.mimeType==='application/vnd.google-apps.folder'||f.mimeType?.startsWith('video/')||/\.(mp4|mov|mkv|avi|webm|m4v)$/i.test(f.name)).sort((a,b)=>(b.mimeType==='application/vnd.google-apps.folder')-(a.mimeType==='application/vnd.google-apps.folder')||a.name.localeCompare(b.name,'hu'));status.textContent='';render();}catch(e){if(n===seq)status.textContent=e.message;}}
async function open(k){if(busy)return;mode=k;const m=match(k),u=user(),n=++seq;trail=[];files=[];host.replaceChildren();$('analysis-drive-search').value='';status.textContent='Drive kapcsolat…';if(!dialog.open)dialog.showModal();try{if(!isDriveAuthorized())await requestDriveAccessToken();if(n!==seq||!valid(k,m,u)||!dialog.open)return;const root=await clipEnsureNamedFolder(CLIP_DRIVE_ROOT);if(n!==seq||!valid(k,m,u)||!dialog.open)return;trail=[{id:root,name:CLIP_DRIVE_ROOT}];await browse();}catch(e){if(n===seq)status.textContent='Drive-hiba: '+e.message;}}
async function attach(k,source,manual){if(busy)return;const m=match(k),u=user(),n=++seq,out=output(k);if(!valid(k,m,u))return;busy=true;if(k==='room')++roomVideoRestoreToken;if(dialog.open)render();const progress=dialog.open?status:out;try{if(!isDriveAuthorized()){if(manual)await requestDriveAccessToken();else if(!await clipEnsureDriveAccess()){out.textContent='Mentett Drive-videó: '+source.name+' · kattints a Mentett Drive-videó gombra.';return;}}if(n!==seq||!valid(k,m,u))return;if(manual){progress.textContent='Videóhivatkozás mentése a felhőbe…';try{await saveLink(m,source,k);}catch(e){throw Error('Felhőmentési hiba: '+e.message);}if(n!==seq||!valid(k,m,u))return;}
const file=await clipDownloadDriveFileById(source.id,source.name,progress);if(n!==seq||!valid(k,m,u))return;if(k==='live'){loadLiveVideo({target:{files:[file]}},source);saveLiveState();}else{roomAttachVideo(file);}if(n!==seq||!valid(k,m,u))return;out.textContent='Drive-videó betöltve: '+source.name+(manual?' · felhőben mentve':' · mentett hivatkozás');if(dialog.open)dialog.close();}catch(e){if(n===seq&&valid(k,m,u)){progress.textContent='Videóbetöltési hiba: '+e.message;out.textContent='Videóbetöltési hiba: '+e.message;}}finally{busy=false;if(dialog.open)render();}}
async function restore(k,manual=false){const m=match(k),u=user(),n=++seq;if(!m)return;const out=output(k);out.textContent='Mentett videó keresése a felhőben…';try{const source=await lookup(m);if(n!==seq||!valid(k,m,u))return;if(!source?.id){if(k==='room'&&!manual){roomRestoreVideo(m);return;}out.textContent='Nincs mentett Drive-hivatkozás. Válassz videót a Drive-ból.';return;}return attach(k,source,manual);}catch(e){if(n===seq&&valid(k,m,u))out.textContent='Videókapcsolat betöltési hiba: '+e.message;}}
$('analysis-drive-search').oninput=render;$('analysis-drive-back').onclick=()=>{if(!busy&&trail.length>1){trail.pop();browse();}};$('analysis-drive-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{seq++;});
window.KSAnalysisDrive={open,restore,archiveLink,reference:ref,releaseLive,trackLive:url=>{liveUrl=url;},clearLive,invalidate:()=>{seq++;}};
})();