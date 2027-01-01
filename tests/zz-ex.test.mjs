import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path'; import http from 'node:http'; import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const B = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }); const page = await ctx.newPage();
const reqs = []; page.on('request', r => { if (/supabase|diostock\.pt/.test(r.url())) reqs.push(r.url()); });
page.on('pageerror', e => console.log('ERRO', e.message));
await page.route(/googleapis|jsdelivr|unpkg|cdnjs|gstatic|supabase\.co|diostock\.pt/, r => r.abort());
await page.addInitScript(() => localStorage.setItem('ds_lang','pt')); await page.goto(B + '?exemplo=cafe'); await page.waitForTimeout(3000);
for (const t of ['home', 'bar', 'kitchen', 'inventory', 'equipa', 'balcao', 'sales', 'site']) { await page.evaluate(t => switchTab(t), t).catch(e => console.log('tab', t, e.message)); await page.waitForTimeout(700); await page.screenshot({ path: '/tmp/ex/t-' + t + '.png' }); }
console.log(await page.evaluate(() => ({ e: currentEmpresa, rec: appState.recipes.length, barra: !!document.getElementById('ex-barra') })), reqs.length, reqs.slice(0, 5));
await browser.close(); srv.close();
