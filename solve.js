// diff-speed-01: a faster drop-in for makefun-diff 1.0.0, written from scratch.
// Same answers on every case: common prefix, then common suffix, then Myers's
// greedy search (furthest into the old text per diagonal, deletion wins ties,
// no edge pruning, snakes follow equal lines as far as they go), then the
// patch format of the reference (3 lines of context, runs at most 6 kept lines
// apart share a hunk, deletions before insertions, "%" after a bare last line).
//
// Speed comes from the representation, not a different algorithm:
//  - lines are interned to small integer ids once (Map<string, id>), so every
//    comparison in the search is an integer compare, never a string compare;
//  - the search runs on two Int32Array V-vectors (no per-step objects), with
//    one compact Int32Array snapshot per d for the backtrack;
//  - the backtrack recomputes each step's deletion/insertion choice from the
//    stored V values with the reference's own tie-break and end conditions,
//    so the script it rebuilds is the reference's script;
//  - the patch is rendered into an array of strings joined once.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const NEG = -2000000000;

function tokenize(text) {
  const parts = text.split('\n');
  const lines = new Array(parts.length);
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines[i] = parts[i] + '\n';
  if (parts[last] !== '') lines[last] = parts[last];
  else lines.length = last;
  return lines;
}

// The middle edit runs of the (already prefix/suffix-trimmed) id arrays A, B:
// [{kind: '=' | '-' | '+', count}] in order.
function middleRuns(A, B) {
  const n = A.length;
  const m = B.length;
  if (n === 0 && m === 0) return [];
  const maxD = n + m;
  const off = maxD + 1;
  const width = 2 * maxD + 3;
  let Vp = new Int32Array(width).fill(NEG);
  let Vc = new Int32Array(width).fill(NEG);
  // One compact snapshot per d (V_d's diagonals -d..d); the backtrack reads
  // V_{d-1} from them. Measured faster than a single flat pool on the
  // practice set (the pool's big zero-fill and set() cost more than slices).
  const snaps = new Array(maxD + 1);
  // d = 0: the initial snake from (0, 0).
  let x = 0;
  while (x < n && x < m && A[x] === B[x]) x++;
  Vp[off] = x - 1;
  snaps[0] = new Int32Array(1);
  snaps[0][0] = x - 1;
  let D = -1;
  if (x >= n && x >= m) {
    D = 0;
  } else {
    outer: for (let d = 1; d <= maxD; d++) {
      let j = off - d;
      for (let k = -d; k <= d; k += 2, j += 2) {
        const rm = Vp[j - 1];
        const ad = Vp[j + 1];
        const canRm = rm !== NEG && rm + 1 < n;
        const canAd = ad !== NEG && ad - k < m;
        if (!canRm && !canAd) {
          Vc[j] = NEG;
          continue;
        }
        // Deletion's oldPos after the step is rm+1, insertion's is ad;
        // deletion wins the tie, exactly as the reference.
        const byDel = canRm ? rm + 1 : -2;
        const byIns = canAd ? ad : -2;
        let cx = (byDel >= byIns ? byDel : byIns) + 1;
        let cy = cx - k;
        while (cx < n && cy < m && A[cx] === B[cy]) {
          cx++;
          cy++;
        }
        Vc[j] = cx - 1;
        if (cx >= n && cy >= m) {
          D = d;
          snaps[d] = Vc.slice(off - d, off + d + 1);
          break outer;
        }
      }
      snaps[d] = Vc.slice(off - d, off + d + 1);
      const t = Vp;
      Vp = Vc;
      Vc = t;
    }
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  if (D === 0) return x > 0 ? [{ kind: '=', count: x }] : [];

  // Backtrack from (n, m) on diagonal k = n - m, recomputing each step's
  // choice from the stored V values.
  const ops = [];
  let k = n - m;
  let px = n;
  let py = m;
  for (let d = D; d >= 1; d--) {
    const snap = snaps[d - 1]; // snap[j] is V_{d-1} on diagonal j - (d - 1)
    const jRm = k + d - 2;
    const jAd = k + d;
    const rm = jRm >= 0 && jRm < snap.length ? snap[jRm] : NEG;
    const ad = jAd >= 0 && jAd < snap.length ? snap[jAd] : NEG;
    const canRm = rm !== NEG && rm + 1 < n;
    const canAd = ad !== NEG && ad - k < m;
    const byDel = canRm ? rm + 1 : -2;
    const byIns = canAd ? ad : -2;
    const del = byDel >= byIns;
    const x0 = (del ? byDel : byIns) + 1;
    const y0 = x0 - k;
    const snake = px - x0;
    if (snake > 0) ops.push({ kind: '=', count: snake });
    ops.push(del ? { kind: '-', count: 1 } : { kind: '+', count: 1 });
    if (del) {
      px = x0 - 1;
      py = y0;
      k = k - 1;
    } else {
      px = x0;
      py = y0 - 1;
      k = k + 1;
    }
  }
  if (px > 0) ops.push({ kind: '=', count: px });
  ops.reverse();
  // Merge adjacent runs of one kind.
  const runs = [];
  for (const op of ops) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === op.kind) last.count += op.count;
    else runs.push({ kind: op.kind, count: op.count });
  }
  return runs;
}

function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = tokenize(input.old);
  const b = tokenize(input.new);
  const n = a.length;
  const m = b.length;

  // Intern every distinct line to an id (shared map, so equal lines share ids).
  const ids = new Map();
  const ai = new Int32Array(n);
  const bi = new Int32Array(m);
  let nextId = 0;
  for (let i = 0; i < n; i++) {
    let v = ids.get(a[i]);
    if (v === undefined) {
      v = nextId++;
      ids.set(a[i], v);
    }
    ai[i] = v;
  }
  for (let i = 0; i < m; i++) {
    let v = ids.get(b[i]);
    if (v === undefined) {
      v = nextId++;
      ids.set(b[i], v);
    }
    bi[i] = v;
  }

  // Common prefix, then common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && ai[prefix] === bi[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && ai[n - 1 - suffix] === bi[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: '=', count: prefix });
  runs.push(...middleRuns(ai.subarray(prefix, n - suffix), bi.subarray(prefix, m - suffix)));
  if (suffix > 0) runs.push({ kind: '=', count: suffix });

  // Change runs: consecutive deletions/insertions between kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === '=') {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === '-') {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // Hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', a[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', a[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', b[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', a[at]));
  }
  return out.join('');
}
