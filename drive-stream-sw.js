/* Private on-demand Drive media; no persistent cache or credentials. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const prefix=new URL('__ks_drive_media__/',self.registration.scope).pathname;
function rangeOf(raw,size){
 if(!raw)return {start:0,end:size-1,status:200};
 const m=/^bytes=(\d*)-(\d*)$/.exec(raw.trim());if(!m||(!m[1]&&!m[2]))return null;
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||(!m[1]&&Number(m[2])===0))return null;
 return {start,end,status:206};
}
function credentials(client,id,refresh=false){return new Promise((resolve,reject)=>{
 const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('Drive authorization unavailable'));},20000);
 channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();const d=e.data;if(d?.token&&d?.fileId&&Number.isSafeInteger(d.size)&&d.size>0)resolve(d);else reject(Error('Drive authorization unavailable'));};
 client.postMessage({type:'KS_DRIVE_STREAM_AUTH',id,refresh},[channel.port2]);
});}
async function media(event,id){
 const client=event.clientId&&await self.clients.get(event.clientId);if(!client)return new Response('No authorized client',{status:403});
 let info;try{info=await credentials(client,id);}catch(e){return new Response('Drive authorization unavailable',{status:403});}
 const range=rangeOf(event.request.headers.get('range'),info.size);
 if(!range)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+info.size,'Cache-Control':'no-store'}});
 const headers=new Headers({'Content-Type':info.mime||'video/mp4','Content-Length':String(range.end-range.start+1),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
 if(range.status===206)headers.set('Content-Range','bytes '+range.start+'-'+range.end+'/'+info.size);
 if(event.request.method==='HEAD')return new Response(null,{status:range.status,headers});
 let pos=range.start,cancelled=false;const abort=new AbortController();
 const stop=()=>{cancelled=true;abort.abort();};
 event.request.signal?.addEventListener('abort',stop,{once:true});
 const sourceId=info.fileId,sourceSize=info.size;
 const read=async(start,end)=>{
  for(let attempt=0;attempt<3;attempt++){
   if(cancelled)throw Error('Cancelled');
   try{
    if(info.expires<=Date.now()+10000){info=await credentials(client,id,true);if(info.fileId!==sourceId||info.size!==sourceSize)throw Error('Source changed');}
    const res=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(sourceId)+'?alt=media&supportsAllDrives=true',{headers:{Authorization:'Bearer '+info.token,Range:'bytes='+start+'-'+end},cache:'no-store',signal:abort.signal});
    if(res.status===401){await res.body?.cancel();info=await credentials(client,id,true);if(info.fileId!==sourceId||info.size!==sourceSize)throw Error('Source changed');continue;}
    if(res.status!==206){await res.body?.cancel();throw Error('Drive range HTTP '+res.status);}
    const cr=res.headers.get('content-range');if(cr&&cr!=='bytes '+start+'-'+end+'/'+sourceSize){await res.body?.cancel();throw Error('Unexpected range');}
    const buf=await res.arrayBuffer();if(buf.byteLength!==end-start+1)throw Error('Incomplete range');
    return new Uint8Array(buf);
   }catch(e){if(cancelled||attempt===2)throw e;await new Promise(r=>setTimeout(r,300*(attempt+1)));}
  }throw Error('Drive authorization expired');
 };
 const stream=new ReadableStream({async pull(controller){
  if(cancelled)return;try{const end=Math.min(range.end,pos+(pos===range.start?512*1024:2*1024*1024)-1);const bytes=await read(pos,end);if(cancelled)return;controller.enqueue(bytes);pos=end+1;if(pos>range.end)controller.close();}catch(e){if(!cancelled)controller.error(e);}
 },cancel(){stop();}});
 return new Response(stream,{status:range.status,headers});
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(url.origin!==self.location.origin||!url.pathname.startsWith(prefix))return;
 const id=url.pathname.slice(prefix.length);
 if(!/^[a-f0-9-]{36}$/.test(id)||!['GET','HEAD'].includes(event.request.method)){event.respondWith(new Response(null,{status:404}));return;}
 event.respondWith(media(event,id));
});