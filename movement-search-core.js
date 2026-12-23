/* KéziStat • local, example-based motion retrieval. No frames leave the browser.
   Small spatial descriptors are sampled on a common time grid. This matches
   visible movement, not the tactical intent, the score, or a player's identity. */
((root, factory) => {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KSMotionCore = api;
})(globalThis, () => {
  'use strict';
  const width = 128, height = 80, hz = 3;
  const cols = 8, rows = 5, cells = cols * rows, bands = 5, size = bands * cells;
  const weights = [0.46, 0.14, 0.13, 0.13, 0.14];
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const tick = t => Math.max(0, Math.round(t * hz));
  const flip = Int32Array.from({length: size}, (_, i) =>
    i - i % cols + cols - 1 - i % cols);

  function luminance(rgba) {
    const gray = new Uint8Array(width * height);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4)
      gray[i] = (rgba[j] * 2 + rgba[j + 1] * 5 + rgba[j + 2]) >> 3;
    return gray;
  }

  // Compensate a modest camera pan before differencing adjacent frames.
  function pan(gray, prev) {
    let best = Infinity, offset = 0;
    for (let y = -2; y <= 2; y++) for (let x = -6; x <= 6; x++) {
      const d = y * width + x;
      let error = 14 * (Math.abs(x) + Math.abs(y));
      for (let i = 5; i < height - 4; i += 5) {
        const end = (i + 1) * width - 6;
        for (let j = i * width + 6; j < end; j += 5)
          error += Math.min(34, Math.abs(gray[j] - prev[j + d]));
      }
      if (error < best) { best = error; offset = d; }
    }
    return offset;
  }

  function describe(rgba, gray, prev) {
    const d = pan(gray, prev), v = new Float32Array(size);
    let activity = 0;
    for (let y = 3; y < height - 3; y++) {
      for (let x = 7; x < width - 7; x++) {
        const i = y * width + x, k = (y >> 4) * cols + (x >> 4);
        const delta = gray[i] - prev[i + d];
        const diff = Math.max(0, Math.abs(delta) - 13);
        const gx = gray[i + 1] - gray[i - 1], gy = gray[i + width] - gray[i - width];
        const edge = Math.max(0, Math.abs(gx) + Math.abs(gy) - 24);
        // Position of moving edges, signed horizontal/vertical flow proxies,
        // colour contrast on moving shapes and coarse court occupancy.
        if (diff) {
          const motion = Math.min(100, diff);
          activity += motion;
          v[k] += motion;
          v[cells + k] -= clamp(gx * delta / 60, -motion, motion);
          v[2 * cells + k] -= clamp(gy * delta / 60, -motion, motion);
          v[3 * cells + k] += motion * (rgba[4*i] - rgba[4*i+2]);
        }
        v[4 * cells + k] += Math.min(edge, 140);
      }
    }
    const data = new Int8Array(size);
    for (let b = 0; b < bands; b++) {
      let norm = 0;
      for (let k = b*cells; k < (b+1)*cells; k++) norm += v[k]*v[k];
      const factor = norm ? Math.sqrt(weights[b] / norm) * 124 : 0;
      for (let k = b*cells; k < (b+1)*cells; k++) data[k] = Math.round(v[k] * factor);
    }
    return {data, activity: activity / (width * height)};
  }

  function similarity(a, b, mirror) {
    if (!a || !b || a.activity < .035 || b.activity < .035) return 0;
    const x = a.data, y = b.data;
    let dot = 0, nx = 0, ny = 0;
    for (let i = 0; i < size; i++) {
      const left = x[i], right = mirror ? y[flip[i]] : y[i];
      dot += mirror && i >= cells && i < cells*2 ? -left * right : left * right;
      nx += left * left;
      ny += right * right;
    }
    const ratio = Math.min(a.activity,b.activity) / Math.max(a.activity,b.activity);
    return Math.max(0, dot / (Math.sqrt(nx * ny) || 1)) * (.72 + .28 * Math.sqrt(ratio));
  }

  // The leading descriptor of a clip must never include a frame outside it.
  function vector(frames, range) {
    const start = tick(range.start), length = tick(range.end) - start;
    if (length < 3) return null;
    const v = [];
    let active = 0;
    for (let i = 1; i <= 12; i++) {
      const f = frames[start + Math.max(1, Math.round(i * length / 12))];
      if (!f) return null;
      if (f.activity >= .035) active++;
      v.push(f);
    }
    return active >= 3 ? v : null;
  }

  // Compare how motion moves across the court in four successive phases.
  // Removing each cell's average suppresses recurring background movement.
  // This uses the motion band only, not the static edge map.
  function signature(frames, range) {
    const samples = vector(frames,range);
    if (!samples) return null;
    const changes = new Float32Array(4*cells);
    let total = 0, variance = 0;
    for (let t=0; t<samples.length; t++) {
      if (samples[t].activity < .035) continue;
      const offset = Math.floor(t/3)*cells;
      for (let k=0; k<cells; k++) changes[offset+k] += samples[t].data[k];
    }
    for (let k=0; k<cells; k++) {
      const avg = (changes[k]+changes[k+cells]+changes[k+2*cells]+changes[k+3*cells])/4;
      for (let i=k; i<changes.length; i+=cells) {
        total += changes[i]*changes[i];
        changes[i] -= avg;
        variance += changes[i]*changes[i];
      }
    }
    const norm = Math.sqrt(variance);
    if (norm) for (let i=0; i<changes.length; i++) changes[i] /= norm;
    // Keep the frame score for a reference with little change across phases.
    const weight = .35 * Math.min(1,variance / (.1*total || 1));
    return {samples,changes,weight};
  }

  function compare(a, b, mirror) {
    let sum = 0, count = 0;
    for (let i = 0; i < a.samples.length; i++) {
      if (a.samples[i].activity < .035) continue;
      sum += similarity(a.samples[i], b.samples[i], mirror);
      count++;
    }
    const base = sum / (count || 1);
    if (!a.weight) return base;
    let alignment = 0;
    for (let i=0; i<a.changes.length; i++)
      alignment += a.changes[i]*b.changes[mirror ? flip[i] : i];
    return (1-a.weight)*base + a.weight*clamp(alignment,0,1);
  }
  function overlap(a, b) {
    const intersection = Math.min(a.end,b.end) - Math.max(a.start,b.start);
    return intersection <= 0 ? 0 : intersection / Math.min(a.end - a.start, b.end - b.start);
  }
  const scoreOf = (a,b,mirror) => {
    const direct = compare(a,b,false), reverse = mirror ? compare(a,b,true) : 0;
    return {score: Math.max(direct, reverse), mirrored: reverse > direct};
  };

  function search({frames, reference, decisions = [], ranges, start = 0, end, mirror = true}) {
    const ref = signature(frames, reference);
    if (!ref) throw Error('A mintában kevés a látható mozgás. Válassz folyamatos játékot mutató jelenetet.');
    const ignored = [reference, ...decisions];
    const candidates = [];
    function consider(range) {
      if (range.start < start - .001 || range.end > end + .001 ||
          overlap(reference, range) > 0) return;
      const v = signature(frames, range);
      if (!v) return;
      const result = scoreOf(ref, v, mirror);
      if (result.score >= .18) candidates.push({...range, ...result});
    }
    if (ranges) {
      for (const range of ranges) consider(range);
    } else {
      const duration = tick(reference.end) - tick(reference.start);
      const lengths = new Set([duration, Math.round(duration * .8), Math.round(duration * 1.2)]);
      for (let i = tick(start); i < tick(end); i++)
        for (const n of lengths) if (i+n <= tick(end)) consider({start:i/hz, end:(i+n)/hz});
    }

    // Temporal non-maximum suppression leaves one suggestion per passage.
    // Nearest confirmed and rejected examples then re-rank the shortlist.
    candidates.sort((a,b) => b.score - a.score || a.start - b.start);
    const kept = [], occupied = new Set();
    function occupy(range) {
      for (let i=tick(range.start); i<tick(range.end); i++) occupied.add(i);
    }
    ignored.forEach(occupy);
    const examples = yes => decisions.filter(x => x.accepted === yes).slice(-8)
      .map(x => signature(frames,x)).filter(Boolean);
    const positive = examples(true), negative = examples(false);
    for (const c of candidates) {
      const a = tick(c.start), b = tick(c.end);
      let duplicates = 0;
      for (let i=a; i<b; i++) if (occupied.has(i)) duplicates++;
      if (duplicates > (b-a)*.22 || ignored.some(r => overlap(c,r) > .35)) continue;
      occupy(c);
      if (positive.length || negative.length) {
        const v = signature(frames,c);
        const best = list => list.reduce((max,ex) => Math.max(max,scoreOf(ex,v,mirror).score),0);
        const good = best(positive), bad = best(negative);
        c.score += .35 * Math.max(0, good - c.score) - .45 * Math.max(0, bad - c.score + .08);
      }
      if (c.score >= .18) kept.push(c);
    }
    // Keep small, meaningful score differences until the order is decided.
    kept.sort((a,b) => b.score-a.score || a.start-b.start);
    for (const c of kept) c.score = clamp(Math.round(100*c.score),0,100);
    return kept;
  }

  // Only partition the current search. A previous hit can never supply a
  // candidate, score or mirror flag for another reference.
  function groupMatches(ranked, seen = []) {
    const queue = [], more = [], previous = [];
    for (const hit of ranked) {
      // Separating an earlier match must not promote a much weaker hit.
      if (seen.some(r => overlap(hit,r) >= .35)) {
        previous.push(hit);
      } else if (ranked[0].score - hit.score >= 18 || queue.length >= 12) {
        more.push(hit);
      } else {
        queue.push(hit);
      }
    }
    return {queue, more, previous};
  }

  // Merge near-adjacent ranges. Reuse descriptors that are already in memory.
  function missing(frames, ranges) {
    const tasks = [];
    const sorted = ranges.map(x => [tick(x.start), tick(x.end)]).sort((a,b)=>a[0]-b[0]);
    let prev = -1;
    for (const [a,b] of sorted) {
      for (let i = Math.max(a+1,prev+1); i <= b; i++) {
        if (frames[i]) continue;
        const last = tasks.at(-1);
        if (last && last[1] === i-1) last[1] = i;
        else tasks.push([i-1,i]);
      }
      prev = Math.max(prev,b);
    }
    return tasks;
  }
  return {width,height,hz,tick,luminance,describe,overlap,search,groupMatches,missing,vector};
});
