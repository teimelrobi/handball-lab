/* Local frame sampling for the clip editor. Reuse its original File/Drive blob.
   Keep one compact motion index per browser profile, without persisting frames. */
(() => {
  'use strict';
  const core = window.KSMotionCore;
  const abort = () => new DOMException('Megszakítva', 'AbortError');
  let memory;
  async function videoKey(file, duration) {
    if (!file || !file.size || !crypto.subtle) throw Error('Ehhez a kereséshez tölts be egy videófájlt a Videóvágóba.');
    const n = 16384, bytes = [];
    for (const fraction of [0, .25, .5, .75, 1]) {
      const start = Math.floor(Math.max(0,file.size - n)*fraction);
      bytes.push(file.slice(start,start+n));
    }
    const digest = await crypto.subtle.digest('SHA-256',await new Blob(bytes).arrayBuffer());
    const sample = [...new Uint8Array(digest,0,16)].map(b => b.toString(16).padStart(2,'0')).join('');
    return [file.size,Math.round(duration*100),sample].join('-');
  }
  async function cache(value) {
    const db = await new Promise((resolve,reject) => {
      const r = indexedDB.open('ks-motion-cache',1);
      r.onupgradeneeded = () => r.result.createObjectStore('latest');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      return await new Promise((resolve,reject) => {
        const tx = db.transaction('latest',value ? 'readwrite' : 'readonly');
        const store = tx.objectStore('latest');
        const request = value ? store.put(value,'index') : store.get('index');
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  async function get(key) {
    if (memory?.key === key) return memory.frames;
    // Storage limits or disabled IndexedDB should never prevent a search.
    const stored = await cache().catch(() => null);
    if (memory?.key !== key) {
      memory = {key, frames:stored?.key === key && Array.isArray(stored.frames) ? stored.frames : []};
    }
    return memory.frames;
  }
  function wait(video,event,signal,change) {
    if (signal.aborted) return Promise.reject(abort());
    return new Promise((resolve,reject) => {
      const timer = setTimeout(() => finish(Error('A videó olvasása elakadt. Folytasd a keresést, vagy töltsd be újra a videót.')),18000);
      const ready = () => finish();
      const failed = () => finish(Error('A böngésző nem tudja olvasni a videót. Próbálj lejátszható MP4-et.'));
      const cancelled = () => finish(abort());
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener(event,ready);
        video.removeEventListener('error',failed);
        signal.removeEventListener('abort',cancelled);
        if (error) reject(error); else resolve();
      }
      video.addEventListener(event,ready);
      video.addEventListener('error',failed);
      signal.addEventListener('abort',cancelled);
      try { change(); } catch (e) { finish(e); }
    });
  }
  async function scan({key, source, frames, ranges, signal, progress, stop}) {
    const todo = core.missing(frames,ranges);
    const total = todo.reduce((n,[a,b]) => n+b-a,0);
    if (!total) return true;
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const {width,height,hz} = core;
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    if (!ctx) throw Error('A böngészőben nem érhető el a képelemzés.');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    let count = 0, last = 0;
    try {
      await wait(video,'loadedmetadata',signal,() => { video.src = source; });
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h || !Number.isFinite(video.duration)) throw Error('A videó időtartama vagy mérete nem elérhető.');
      for (const [a,b] of todo) {
        let prev;
        for (let i=a; i<=b; i++) {
          if (signal.aborted) throw abort();
          if (stop()) return false;
          const time = Math.max(0, Math.min(i/hz,video.duration-.045));
          if (video.readyState < 2 || video.seeking || Math.abs(time-video.currentTime) > .001)
            await wait(video,'seeked',signal,() => { video.currentTime = time; });
          // Exclude the score overlay and much of the audience.
          ctx.drawImage(video,0,h*.105,w,h*.825,0,0,width,height);
          const pixels = ctx.getImageData(0,0,width,height).data;
          const gray = core.luminance(pixels);
          if (prev) {
            frames[i] = core.describe(pixels,gray,prev);
            count++;
            if (performance.now()-last > 220 || count === total) {
              progress(count,total,time);
              last = performance.now();
            }
          }
          prev = gray;
        }
      }
      return true;
    } finally {
      video.pause(); video.removeAttribute('src'); video.load();
      if (count && memory?.key === key && memory.frames === frames) {
        cache({key,frames}).catch(() => {}); // optional, local acceleration only
      }
    }
  }
  window.KSMotionIndex = {videoKey,get,scan};
})();
