// Minimal Chrome DevTools Protocol client + page fetcher (Node >= 22, built-in WebSocket).
import fs from 'node:fs';
import zlib from 'node:zlib';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function newTarget(port = 9334) {
  const r = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  if (!r.ok) throw new Error('cannot create target: ' + r.status);
  return r.json();
}

export async function closeTarget(port, id) {
  try { await fetch(`http://127.0.0.1:${port}/json/close/${id}`); } catch {}
}

export async function connectTarget(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = (e) => rej(new Error('ws error')); });
  let seq = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message + ' ' + (msg.error.data || '')));
      else p.resolve(msg.result);
    } else {
      events.push(msg);
      if (events.length > 200) events.shift();
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return { ws, send, evaluate, events };
}

const CHALLENGE_RE = /Just a moment|请稍候|Attention Required|Performing security verification|安全验证|正在进行安全验证|Access denied|Checking your browser/i;

// Heavy stuff that cannot affect the server-rendered DOM we parse.
const BLOCKED_URLS = [
  '*.png', '*.jpg', '*.jpeg', '*.webp', '*.gif', '*.svg', '*.ico', '*.woff', '*.woff2', '*.mp4', '*.webm', '*.css',
  '*://www.2kratings.com/wp-content/*', '*://www.2kratings.com/wp-includes/*',
  '*://unpkg.com/*', '*://*.btloader.com/*', '*://*.cdn-vitals.com/*', '*://fonts.googleapis.com/*', '*://fonts.gstatic.com/*',
  '*://*.googletagmanager.com/*', '*://*.googlesyndication.com/*', '*://*.google-analytics.com/*',
  '*://*.doubleclick.net/*', '*://*.freestar.*/*', '*://*.pub.network/*', '*://*.prebid.org/*',
  '*://*.adnxs.com/*', '*://*.amazon-adsystem.com/*', '*://*.criteo.*/*', '*://*.facebook.net/*',
  '*://*.cloudflareinsights.com/*', '*://*.ad-delivery.net/*', '*://*.confiant-integrations.net/*',
  '*://*.gstatic.com/*', '*://*.google.com/ads/*', '*://*.tcf/*', '*://*.cxense.com/*',
];

/**
 * Create a tab worker with a fresh CDP session.
 */
export async function createWorker(port, workerId) {
  const target = await newTarget(port);
  const c = await connectTarget(target.webSocketDebuggerUrl);
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Network.enable');
  try { await c.send('Network.setBlockedURLs', { urls: BLOCKED_URLS }); } catch {}
  try { await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch {}
  try { await c.send('Page.bringToFront'); } catch {}

  async function fetchPage(url, { waitMs = 45000, pollMs = 220 } = {}) {
    const t0 = Date.now();
    const res = await c.send('Page.navigate', { url });
    if (res.errorText) throw new Error('navigate error: ' + res.errorText);
    let last = null;
    let lastErr = '';
    while (Date.now() - t0 < waitMs) {
      await sleep(pollMs);
      let st;
      try {
        st = await c.evaluate(`(()=>{const h=document.querySelector('h1');return {href:location.href,t:document.title,rs:document.readyState,h1:!!h,len:document.body?document.body.innerText.length:0}})()`);
      } catch (e) { lastErr = String(e.message || e).slice(0, 80); continue; }
      last = st;
      const norm = (s) => s.replace(/\/+$/, '');
      if (norm(st.href) !== norm(url)) {
        // tolerate canonical redirects once something is rendered for a while
        if (Date.now() - t0 < 6000 || !st.h1 || st.len < 200 || CHALLENGE_RE.test(st.t)) continue;
      }
      if (CHALLENGE_RE.test(st.t)) continue;
      if (st.rs === 'loading') continue;
      if (!st.h1 || st.len < 200) {
        // "Page not found" still has h1; keep polling until timeout for truly empty pages
        continue;
      }
      const html = await c.evaluate('document.documentElement.outerHTML');
      if (!html || html.length < 2000) continue;
      return { html, title: st.t, finalUrl: st.href, ms: Date.now() - t0 };
    }
    throw new Error(`timeout(${waitMs}ms) last=${JSON.stringify(last)} err=${lastErr}`);
  }

  return { id: workerId, targetId: target.id, c, fetchPage };
}

export function sanitizeHtml(html) {
  // Keep full DOM/markup, drop only embedded base64 image payloads (huge, not data).
  return html.replace(/data:image\/[^"'\s>]+/g, 'data:image/omitted');
}

export function saveGz(path, text) {
  fs.writeFileSync(path, zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 6 }));
}
