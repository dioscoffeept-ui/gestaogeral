// Etapa 4 (27/12/2026): "Ingredientes e custos" (o stock ao serviço das fichas), edição rápida, quantidade teórica,
// títulos das janelas sem texto a passar por cima, unidade "fatia" ligada à mise sem dupla divisão, Site arrumado.
// Dados só no navegador. Uso: node tests/ingredientes.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/index.html?t=1`;
const browser = await chromium.launch();
const INV = [
    { id: 'i_cafe', name: 'Café em grão', unit: 'g', stock: 300, minStock: 1000, price: 18, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia', supplierId: 's1', priceDate: '2026-12-20' },
    { id: 'i_leite', name: 'Leite', unit: 'ml', stock: 20000, minStock: 5000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios', priceDate: '2026-11-01' },
    { id: 'i_banana', name: 'Banana', unit: 'g', stock: 2000, price: 1.74, priceQty: 1000, priceHasIva: true, category: 'Fruta' },
    { id: 'i_acucar', iva: 23, name: 'Açúcar', unit: 'g', price: 1.1, stock: 0, category: 'Mercearia', priceQty: 1000, priceHasIva: true }];
const MISE = { id: 'mep_bolo', area: 'KITCHEN', name: 'Bolo de Banana Mise', ingPor: 'receita', yieldQty: 12, yieldUnit: 'porções', ingredients: [{ name: 'Banana', unit: 'g', quantity: 1200 }, { name: 'Açúcar', unit: 'g', quantity: 240 }] };
const REC = [
    { id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 150, unit: 'ml' }] },
    { id: 'r_gal', type: 'BAR', name: 'Galão', category: 'Cafés', pvp: 1.8, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 200, unit: 'ml' }] },
    { id: 'r_fatia', type: 'KITCHEN', name: 'Fatia de bolo', category: 'Bolos', pvp: 2, ivaVenda: 0, rende: 12, rendeUn: 'fatias', ingredients: [{ name: 'Bolo de Banana Mise', quantity: 1, unit: 'fatias' }] }];
const PUR = [{ id: 'p1', number: 'FT 2026/77', date: '2026-12-20', total: 19.08, paid: true, supplierId: 's1', lines: [{ itemId: 'i_cafe', name: 'Café em grão', qty: 1000, total: 19.08 }] }];
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|gstatic|\/sw\.js/, r => r.abort());
    await page.goto(URL0); await page.waitForTimeout(1500);
    await page.evaluate(([inv, mise, rec, pur]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.inventory = JSON.parse(JSON.stringify(inv)); appState.meps = [JSON.parse(JSON.stringify(mise))]; appState.recipes = JSON.parse(JSON.stringify(rec));
        appState.purchases = JSON.parse(JSON.stringify(pur)); appState.suppliers = [{ id: 's1', name: 'Roastberry' }]; appState.barCategories = ['Cafés']; appState.kitchenCategories = ['Bolos'];
        appState.uiGuias = { local: { inventory: 1, bar: 1, kitchen: 1, sales: 1 } }; appState.reservas = [];
        try { balcaoAplicar(); } catch (_) {}
        switchTab('home');
    }, [INV, MISE, REC, PUR]);
    await page.waitForTimeout(300);
    return { page, ctx };
}

for (const [w, h, nome] of [[1280, 860, 'computador'], [390, 844, 'telemóvel']]) {
    const { page, ctx } = await abrir(w, h);
    const custos0 = await page.evaluate(() => appState.recipes.map(r => Math.round(recipeCost(r).total * 10000)));
    await page.click(w < 500 ? '#ds-nav2 [data-k="ingredientes"]' : '#ds-lado [data-k="ingredientes"]'); await page.waitForTimeout(600);
    const t = await page.evaluate(() => ({ h2: [...document.querySelectorAll('#tab-inventory h2')].map(x => x.textContent.trim()), onde: document.getElementById('ds-onde').textContent, seg: [...document.querySelectorAll('#tab-inventory [data-grupo] button, #tab-inventory .ds-seg2 button')].map(b => b.textContent.trim()), lado: (document.querySelector('#ds-lado [data-k="ingredientes"] .lb') || {}).textContent, bar: (document.querySelector('#ds-nav2 [data-k="ingredientes"] span') || {}).textContent }));
    testar(`${nome}: nome visível "Ingredientes e custos" (título, topo e menu)`, t.h2.includes('Ingredientes e custos') && t.onde === 'Ingredientes e custos' && t.lado === 'Ingredientes e custos' && t.bar === 'Ingredientes', t);
    testar(`${nome}: as fichas continuam ligadas (custos iguais)`, JSON.stringify(custos0) === JSON.stringify(await page.evaluate(() => appState.recipes.map(r => Math.round(recipeCost(r).total * 10000)))) && custos0.every(c => c > 0), custos0);
    const linha = await page.evaluate(() => { const tr = document.querySelector('#inventory-grouped-container tr[data-ing="i_cafe"]'); return tr ? tr.innerText.replace(/\s+/g, ' ') : ''; });
    testar(`${nome}: cada ingrediente diz em quantas fichas entra e de que fatura vem o preço`, /em 2 fichas/.test(linha) && /preço da fatura FT 2026\/77 de 20\/12\/2026/.test(linha) && (w < 500 || /Roastberry/.test(linha)), linha);
    testar(`${nome}: banana entra na mise do bolo (conta como ficha)`, await page.evaluate(() => /em 1 ficha/.test(document.querySelector('#inventory-grouped-container tr[data-ing="i_banana"]').innerText)));
    testar(`${nome}: a quantidade é "teórica" e diz-se uma vez`, await page.evaluate(w => (w < 500 || /Qtd\. teórica/.test(document.getElementById('tab-inventory').innerText)) && /A quantidade é teórica/.test(document.getElementById('stk-teor').innerText), w));
    const sr = await page.evaluate(() => { const s = document.getElementById('inv-search'), r = s.getBoundingClientRect(); return { h: r.height, f: getComputedStyle(s).fontSize, ph: s.placeholder }; });
    testar(`${nome}: pesquisa grande (≥ 48 px, letra 16 px)`, sr.h >= 47 && sr.f === '16px' && /ingrediente/.test(sr.ph), sr);
    // painel: os cartões filtram
    await page.click('#stk-dash button[data-f="baixo"]'); await page.waitForTimeout(250);
    testar(`${nome}: cartão "Abaixo do mínimo" filtra a lista (Café em grão)`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr')].map(r => r.querySelector('td[data-label="Insumo"] b').textContent).join() === 'Café em grão'));
    // editar rápido
    await page.click('#stk-flat tr[data-id="i_cafe"] .ing-rap'); await page.waitForTimeout(250);
    await page.fill('#sr-p', '19,5'); await page.fill('#sr-pq', '1000'); await page.fill('#sr-q', '1500'); await page.fill('#sr-m', '800');
    const ori = await page.evaluate(() => document.querySelector('#stk-rap-m .orig').innerText);
    await page.click('#sr-ok'); await page.waitForTimeout(300);
    const c = await page.evaluate(() => { const i = appState.inventory.find(x => x.id === 'i_cafe'); return { p: i.price, q: i.priceQty, st: i.stock, mi: i.minStock, aud: (appState.auditoria || []).some(a => /Editado rápido/.test(a.motivo || '')) }; });
    testar(`${nome}: editar rápido muda custo, quantidade e mínimo num só passo (e fica na auditoria)`, c.p === 19.5 && c.q === 1000 && c.st === 1500 && c.mi === 800 && c.aud && /FT 2026\/77/.test(ori), { c, ori });
    testar(`${nome}: a ficha recalcula com o custo novo`, await page.evaluate(() => Math.abs(recipeCost(appState.recipes[0]).total - (8 * 0.0195 + 150 * 0.0008)) < 1e-6));
    if (w > 500) await page.screenshot({ path: '/tmp/work/e4-ingredientes-computador.png' }); else { await page.evaluate(() => { document.getElementById('stk-lim').click(); window.scrollTo(0, 0); }); await page.waitForTimeout(300); await page.screenshot({ path: '/tmp/work/e4-ingredientes-telemovel.png' }); }
    // ficha: unidade "fatias" ligada à mise, sem dupla divisão
    const ft = await page.evaluate(() => { const c = recipeCost(appState.recipes.find(r => r.id === 'r_fatia')); const m = mepUnitCost(appState.meps[0], 0); return { c: c.total, m: m.net, ja: c.jaPorPorcao }; });
    testar(`${nome}: "1 fatia" da mise de 12, com "rende 12": custo = 1/12 da mise (não 1/144)`, Math.abs(ft.c - ft.m) < 1e-9 && ft.ja, ft);
    const un = await page.evaluate(() => { openRecipeModal('KITCHEN'); addRecipeIngredientRow('Teste', 1, 'fatias'); const sel = document.querySelector('#recipe-ingredients-list .ing-unit'); const o = sel ? [...sel.options].map(x => x.value) : []; closeRecipeModal(); return o; });
    testar(`${nome}: a ficha tem a unidade "fatias"`, un.includes('fatias') && un.includes('porções') && un.includes('pedaços'), un);
    await page.evaluate(() => { const m = document.getElementById('recipe-modal'); m.classList.add('hidden'); });
    // site
    await page.evaluate(() => switchTab('site')); await page.waitForTimeout(300);
    const st = await page.evaluate(() => ({ t: document.getElementById('tab-site').innerText, soltos: document.querySelectorAll('#tab-site > .ds-pag > .ds-tr').length, sec: [...document.querySelectorAll('#site-rv .rv-c')].map(s => s.id) }));
    testar(`${nome}: Site: reservas e horário num sítio só ("Reservas pelo site", ligado ao Balcão), sem cartões soltos`, st.soltos === 0 && st.sec.includes('rv-horario') && st.sec.includes('rv-lotacao') && /Reservas pelo site/.test(st.t) && /Balcão → Reservas/.test(st.t) && /monta-se e edita-se aqui/.test(st.t), st);
    if (w > 500) await page.screenshot({ path: '/tmp/work/e4-site-computador.png' }); else await page.screenshot({ path: '/tmp/work/e4-site-telemovel.png' });
    // títulos das janelas: fundo cheio, o texto passa por baixo limpo
    await page.evaluate(() => { const m = document.getElementById('lig-modal'); m.classList.remove('hidden'); m.classList.add('flex'); document.getElementById('lig-body').innerHTML = Array.from({ length: 40 }, (_, i) => '<p class="text-sm">Linha de texto ' + i + ' para ler com calma.</p>').join(''); m.scrollTop = 600; });
    await page.waitForTimeout(200);
    const lg = await page.evaluate(() => { const hd = document.querySelector('#lig-modal > div > div:first-child'), r = hd.getBoundingClientRect(), cs = getComputedStyle(hd); const debaixo = document.elementFromPoint(r.left + 40, r.top + r.height / 2); return { pos: cs.position, bg: cs.backgroundColor, topo: Math.round(r.top), tapa: hd.contains(debaixo) }; });
    testar(`${nome}: "Ligações": o título fica no topo com fundo cheio e o texto passa por baixo dele, sem se misturar`, lg.pos === 'sticky' && lg.bg === 'rgb(255, 255, 255)' && lg.topo <= 30 && lg.tapa, lg);
    if (w > 500) await page.screenshot({ path: '/tmp/work/e4-ligacoes-computador.png' }); else await page.screenshot({ path: '/tmp/work/e4-ligacoes-telemovel.png' });
    await page.evaluate(() => { const m = document.getElementById('lig-modal'); m.classList.add('hidden'); m.classList.remove('flex'); });
    // nenhum outro título de janela transparente
    const transp = await page.evaluate(() => [...document.querySelectorAll('.fixed.inset-0[id$="-modal"] > div > div:first-child:not(form)')].filter(hd => getComputedStyle(hd).position === 'sticky' && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(hd).backgroundColor) && getComputedStyle(hd).backgroundImage === 'none').map(hd => hd.closest('[id$="-modal"]').id));
    testar(`${nome}: nenhuma janela tem o título fixo transparente`, transp.length === 0, transp);
    if (w > 500) {
        await page.evaluate(() => { switchTab('inventory'); }); await page.waitForTimeout(300);
        await page.evaluate(() => window.scrollTo(0, 1200)); await page.waitForTimeout(300);
        const ld = await page.evaluate(() => { const h = document.querySelector('header').getBoundingClientRect().bottom, l = document.getElementById('ds-lado').getBoundingClientRect().top; return { h: Math.round(Math.max(0, h)), l: Math.round(l) }; });
        testar('menu lateral acompanha o cabeçalho (sem buraco por cima ao rolar)', Math.abs(ld.h - ld.l) <= 1, ld);
    }
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
