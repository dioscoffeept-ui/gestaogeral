// Cópia de segurança: exportar → estragar → importar pelo menu → confirmar no cartão → os dados voltam iguais. Sem rede. 18/12/2026.
import { chromium } from 'playwright'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true }); const p = await ctx.newPage();
p.on('pageerror', e => { if (!/Failed to fetch/.test(e.message)) { falhas++; console.log('✗ erro na página:', e.message); } });
await p.addInitScript(() => localStorage.setItem('ds_lang', 'pt'));
await p.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
// servido por http (com file:// o Chromium às vezes começa a página recarregada com o armazenamento vazio)
const http = await import('node:http');
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const porta = srv.address().port;
await p.route(new RegExp('^http://127\\.0\\.0\\.1:' + porta + '/sw\\.js'), r => r.abort());
await p.goto(`http://127.0.0.1:${porta}/index.html?t=1`); await p.waitForTimeout(1500);
const ref = await p.evaluate(() => {
    appState.inventory = Array.from({ length: 300 }, (_, k) => ({ id: 'i' + k, name: 'Insumo ' + k, unit: 'g', stock: k, price: 1 + k / 100, priceQty: 1000 }));
    appState.recipes = Array.from({ length: 60 }, (_, k) => ({ id: 'r' + k, name: 'Ficha ' + k, type: 'KITCHEN', category: 'Pratos', pvp: 5 + k, ingredients: [{ name: 'Insumo ' + k, quantity: 100, unit: 'g' }] }));
    appState.purchases = Array.from({ length: 40 }, (_, k) => ({ id: 'p' + k, number: 'FT ' + k, date: '2026-11-01', total: 10 + k, supplier: { name: 'F' }, lines: [] }));
    saveStorage(); return JSON.stringify({ r: appState.recipes, i: appState.inventory, p: appState.purchases });
});
const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportBackup())]);
const fich = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'copia-')), dl.suggestedFilename()); await dl.saveAs(fich);
testar('exportar descarrega o ficheiro', /^backup-.*\.json$/.test(path.basename(fich)) && fs.statSync(fich).size > 10000, path.basename(fich));
await p.evaluate(() => { appState.recipes = []; appState.inventory = []; appState.purchases = []; saveStorage(); currentUser = { id: 'teste-local' }; pushCloud = async () => { sessionStorage.setItem('nuvem', JSON.stringify(appState)); }; });
await p.setInputFiles('input[type=file][onchange*="importBackup"]', fich);
await p.waitForSelector('#dlg-ov .ok', { timeout: 5000 });
const pergunta = (await p.locator('#dlg-card').innerText()).replace(/\s+/g, ' ');
testar('pergunta antes de substituir e diz o que vem no ficheiro', /60 fichas, 300 insumos, 40 faturas/.test(pergunta), pergunta);
await p.click('#dlg-ov .ok'); await p.waitForTimeout(2500); await p.waitForLoadState('load');
// a página recarrega depois de repor: espera (até 15 s) que os dados estejam lá, em vez de um tempo fixo
await p.waitForFunction(() => { try { return (JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').inventory || []).length === 300; } catch (_) { return false; } }, null, { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(300);
const r = await p.evaluate(() => { const n = JSON.parse(sessionStorage.getItem('nuvem') || '{}'), a = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); return { n: JSON.stringify({ r: n.recipes, i: n.inventory, p: n.purchases }), a: JSON.stringify({ r: a.recipes, i: a.inventory, p: a.purchases }) }; });
testar('depois de confirmar, os dados voltam iguais (nuvem)', r.n === ref, r.n.slice(0, 80));
testar('depois de confirmar, os dados voltam iguais (aparelho)', r.a === ref, r.a.slice(0, 80));
srv.close(); await b.close(); console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
