// Resumable CDP crawler.
// Usage: node crawl/crawl.mjs --manifest .state/team_queue.jsonl --status .state/team_status.jsonl --workers 3
import fs from 'node:fs';
import path from 'node:path';
import { createWorker, closeTarget, sanitizeHtml, saveGz, sleep } from './lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[++i];
}
const PORT = Number(args.port || 9334);
const MANIFEST = path.resolve(ROOT, args.manifest);
const STATUS = path.resolve(ROOT, args.status);
const OUT_DIR = path.resolve(ROOT, args.outdir || 'raw/html');
const WORKERS = Number(args.workers || 3);
const WAIT = Number(args.wait || 45000);
const LIMIT = Number(args.limit || 0);
const RETRY_FAILED = args['retry-failed'] === 'true';

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(STATUS), { recursive: true });

const tasks = fs.readFileSync(MANIFEST, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
// Resolve latest status per key; skip successes whose file exists.
const statusByKey = new Map();
if (fs.existsSync(STATUS)) {
  for (const line of fs.readFileSync(STATUS, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const r = JSON.parse(line); statusByKey.set(r.key, r); } catch {}
  }
}
let queue = tasks.filter((t) => {
  const st = statusByKey.get(t.key);
  const exists = fs.existsSync(path.join(OUT_DIR, t.key + '.html.gz'));
  if (st && st.status === 'ok' && exists) return false;
  if (st && st.status === 'failed' && !RETRY_FAILED) return false;
  return true;
});
if (LIMIT) queue = queue.slice(0, LIMIT);
console.log(`[crawl] manifest=${tasks.length} remaining=${queue.length} workers=${WORKERS} out=${OUT_DIR}`);
if (!queue.length) process.exit(0);

const appendStatus = (rec) => fs.appendFileSync(STATUS, JSON.stringify(rec) + '\n');
const t0 = Date.now();
let done = 0, ok = 0, failed = 0, idx = 0;
const failedItems = [];

async function runWorker(wid) {
  let w;
  for (let attempt = 0; attempt < 3 && !w; attempt++) {
    try { w = await createWorker(PORT, wid); } catch (e) { console.log(`[w${wid}] connect fail ${e.message}`); await sleep(1500 * (attempt + 1)); }
  }
  if (!w) throw new Error(`worker ${wid} could not connect`);
  try {
    while (true) {
      const i = idx++;
      if (i >= queue.length) break;
      const task = queue[i];
      const started = Date.now();
      try {
        const r = await w.fetchPage(task.url, { waitMs: WAIT });
        const clean = sanitizeHtml(r.html);
        saveGz(path.join(OUT_DIR, task.key + '.html.gz'), clean);
        appendStatus({ key: task.key, url: task.url, finalUrl: r.finalUrl, title: r.title, status: 'ok', bytes: Buffer.byteLength(clean), rawBytes: Buffer.byteLength(r.html), ms: r.ms, w: wid, at: new Date().toISOString() });
        ok++;
      } catch (e) {
        failed++;
        const msg = String(e.message || e).slice(0, 400);
        failedItems.push({ key: task.key, url: task.url, error: msg });
        appendStatus({ key: task.key, url: task.url, status: 'failed', error: msg, w: wid, at: new Date().toISOString() });
        console.log(`[w${wid}] FAIL ${task.key} ${msg.slice(0, 140)}`);
      }
      done++;
      if (done % 25 === 0 || done === queue.length) {
        const el = (Date.now() - t0) / 1000;
        console.log(`[progress] ${done}/${queue.length} ok=${ok} failed=${failed} ${(done / el).toFixed(2)} p/s elapsed=${(el / 60).toFixed(1)}m eta=${((queue.length - done) / Math.max(done / el, 1e-6) / 60).toFixed(1)}m`);
      }
      if (args.delay) await sleep(Number(args.delay));
    }
  } finally {
    try { w.c.close(); } catch {}
    await closeTarget(PORT, w.targetId);
  }
}

const workers = [];
for (let i = 0; i < WORKERS; i++) workers.push(runWorker(i));
const settled = await Promise.allSettled(workers);
for (const s of settled) if (s.status === 'rejected') console.log('worker error:', String(s.reason));
fs.writeFileSync(path.resolve(ROOT, '.state', path.basename(STATUS, '.jsonl') + '_last_run.json'), JSON.stringify({ total: queue.length, ok, failed, ms: Date.now() - t0, failedItems }, null, 2));
console.log(`[crawl] done ok=${ok} failed=${failed} elapsed=${((Date.now() - t0) / 60000).toFixed(1)}m`);
