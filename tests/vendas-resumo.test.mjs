// Ajuste da etapa 2 (27/12/2026): menu lateral recolhível e o resumo das Vendas (vendido do ficheiro × lucro
// estimado pelas fichas × stock teórico opcional). Dados só no navegador. Uso: node tests/vendas-resumo.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
// servido por http: com file:// o Chromium às vezes abre a página seguinte com o armazenamento vazio
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/index.html?t=1`;
const browser = await chromium.launch();
const INV = [
    { id: 'i_cafe', name: 'Café em grão', unit: 'g', stock: 1000, price: 18, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia' },
    { id: 'i_leite', name: 'Leite', unit: 'ml', stock: 10000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' },
    { id: 'i_aveia', name: 'Bebida de aveia', unit: 'ml', stock: 5000, price: 2, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' }];
const REC = [
    { id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 150, unit: 'ml' }] },
    { id: 'r_lat', type: 'BAR', name: 'Latte Aveia', category: 'Cafés', pvp: 3.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Bebida de aveia', quantity: 200, unit: 'ml' }] },
    { id: 'r_bro', type: 'BAR', name: 'Brownie', category: 'Cafés', pvp: 3, ingredients: [{ name: 'Chocolate negro', quantity: 40, unit: 'g' }] }];
const DOCS = [
    { n: 'T1', data: '2026-12-22', hora: 9, tipo: 'FR', estado: 'N', liquido: 7.07, bruto: 8, linhas: [{ nome: 'Cappuccino', qtd: 2, liquido: 4.42 }, { nome: 'Brownie', qtd: 1, liquido: 2.65 }] },
    { n: 'T2', data: '2026-12-22', hora: 10, tipo: 'FR', estado: 'N', liquido: 2.21, bruto: 2.5, linhas: [{ nome: 'Cappuccino', qtd: 1, liquido: 2.21 }] },
    { n: 'T3', data: '2026-12-23', hora: 11, tipo: 'FR', estado: 'N', liquido: 9.29, bruto: 10.5, linhas: [{ nome: 'Latte Aveia', qtd: 3, liquido: 9.29 }] },
    { n: 'R3', data: '2026-12-23', hora: 11, tipo: 'NC', estado: 'N', liquido: -3.1, bruto: -3.5, linhas: [{ nome: 'Latte Aveia', qtd: -1, liquido: -3.1 }] }];
async function abrir(w, h, opt = {}) {
    const ctx = opt.ctx || await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"sales":1,"bar":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|\/sw\.js/, r => r.abort());
    await page.goto(URL0); await page.waitForTimeout(1500);
    await page.evaluate(([inv, rec, docs, opt]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; if (opt.user) currentUser = { id: opt.user };
        appState.inventory = JSON.parse(JSON.stringify(inv)); appState.recipes = JSON.parse(JSON.stringify(rec)); appState.barCategories = ['Cafés'];
        appState.salesHistory = []; appState.salesAliases = {}; appState.vendasPeriodo = undefined; appState.vendasImport = undefined;
        if (opt.docs !== false) window.dsVpJuntar({ fonte: { ficheiro: 'sumup-teste.csv', nif: 'sumup', inicio: '2026-12-22', fim: '2026-12-23', programa: 'SumUp', nDocs: 4, totalCredit: 18.57, totalDebit: 3.1 }, docs: JSON.parse(JSON.stringify(docs)) });
        switchTab(opt.aba || 'sales');
    }, [INV, REC, DOCS, Object.assign({}, opt, { ctx: undefined })]);
    await page.waitForTimeout(400);
    return page;
}
const kk = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#vd-dash .k')].map(k => [k.dataset.k, k.innerText.replace(/\s+/g, ' ')])));

// ===================================================================== RESUMO DAS VENDAS
{
    const page = await abrir(1280, 860);
    let k = await kk(page), t = await page.evaluate(() => document.getElementById('vd-dash').innerText);
    testar('Vendas abre com o resumo: 7 dias (18–24/12), 2 dias com vendas', /Últimos 7 dias/.test(t) && /18\/12–24\/12 · 2 dias com vendas/.test(t), t.slice(0, 200));
    testar('vendido do ficheiro: 17,50 € com IVA, 15,47 € sem IVA', /Vendido com IVA 17,50 € 15,47 € sem IVA/.test(k.vendido || ''), k.vendido);
    testar('ticket médio 5,83 € (3 vendas; o reembolso não conta como venda) e 6 produtos', /Ticket médio 5,83 € 3 vendas · 1 reembolso \(não contam\)/.test(k.ticket || '') && /Produtos vendidos 6/.test(k.qtd || ''), [k.ticket, k.qtd]);
    testar('o valor vendido diz de onde vem (Do ficheiro + nome do ficheiro)', /Do ficheiro/.test(t) && /Provado por: sumup-teste\.csv \(22\/12–23\/12\)/.test(t));
    testar('o lucro está marcado como estimativa (Estimativa, ≈) e nunca como facto', /Estimativa/.test(t) && /Lucro estimado ≈ 10,94 €/.test(k.lucro || '') && /Não é o lucro da contabilidade/.test(t), k.lucro);
    testar('margem estimada ≈ 85,3% sobre 82,9% do vendido (só fichas com custo fechado)', /Margem estimada ≈ 85,3%/.test(k.margem || '') && /Calculado sobre 82,9% 12,82 € de 15,47 €/.test(k.cobre || ''), [k.margem, k.cobre]);
    testar('cartão "Fichas vendidas sem custo: 1" (Brownie) com botão', /Fichas vendidas sem custo 1 ficam fora do lucro Fechar o custo/.test(k.semcusto || ''), k.semcusto);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#vd-dash tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim()).join(' | ')));
    testar('mais vendidos por valor: Cappuccino, Latte Aveia, Brownie', rows.length === 3 && /^Cappuccino \| 3 \| 6,63 € \| ≈ 0,79 € \| ≈ 5,84 € \| ≈ 88,1% \| Ver ficha$/.test(rows[0]) && /^Latte Aveia \| 2 \| 6,19 € \| ≈ 1,09 € \| ≈ 5,10 € \| ≈ 82,4% \| Ver ficha$/.test(rows[1]) && /^Brownie \| 1 \| 2,65 € \| sem custo \| — \| — \| Fechar custo$/.test(rows[2]), rows);
    testar('melhores horas (9h, 10h, 11h) do ficheiro; sem "melhores dias" com só 2 dias', await page.evaluate(() => { const b = [...document.querySelectorAll('#vd-dash .barras .b')].map(x => x.textContent); return b.join() === '9h,10h,11h' && !/Melhores dias/.test(document.getElementById('vd-dash').innerText); }));
    testar('stock teórico aparece à parte, como opcional', /Opcional\s*Stock teórico/.test(t) && /o stock não mexe/.test(t));
    await page.screenshot({ path: '/tmp/work/vd-computador.png' });
    // períodos
    await page.click('#vd-dash .per button:has-text("Ontem")'); await page.waitForTimeout(200);
    k = await kk(page);
    testar('Ontem (23/12): 7,00 € com IVA', /Vendido com IVA 7,00 € 6,19 € sem IVA/.test(k.vendido || ''), k.vendido);
    await page.click('#vd-dash .per button:has-text("Este mês")'); await page.waitForTimeout(200);
    t = await page.evaluate(() => document.getElementById('vd-dash').innerText);
    testar('Este mês: 01/12–24/12, 17,50 €, e o período fica lembrado', /01\/12–24\/12/.test(t) && /17,50 €/.test(t) && await page.evaluate(() => localStorage.getItem('ds_vd_per') === 'mes'));
    // cartões clicáveis
    await page.click('#vd-dash tbody tr:has-text("Brownie") .ac'); await page.waitForTimeout(300);
    testar('"Fechar custo" abre a ficha do Brownie', await page.evaluate(() => { const m = document.getElementById('recipe-view-modal'); return !!m && !m.classList.contains('hidden') && /Brownie/.test(m.innerText); }));
    await page.evaluate(() => { try { closeRecipeViewModal(); } catch (_) { document.getElementById('recipe-view-modal').classList.add('hidden'); } });
    await page.click('#vd-dash [data-k="semcusto"]'); await page.waitForTimeout(300);
    testar('"Fichas vendidas sem custo" leva às fichas para tratar', await page.evaluate(() => !document.getElementById('tab-kitchen').classList.contains('hidden') || !document.getElementById('tab-bar').classList.contains('hidden')));
    await page.evaluate(() => switchTab('sales')); await page.waitForTimeout(200);
    await page.click('#vd-dash .imp'); await page.waitForTimeout(250);
    testar('"Importar vendas" abre o importador', await page.evaluate(() => document.getElementById('iv-ov').classList.contains('on')));
    await page.evaluate(() => dsImpFechar());
    testar('ver o resumo não mexe no stock nem nas fichas', await page.evaluate(() => appState.inventory.map(i => i.stock).join() === '1000,10000,5000' && appState.recipes.length === 3 && (appState.salesHistory || []).length === 0));
    await page.close();
}
// sem vendas importadas
{
    const page = await abrir(390, 844, { docs: false });
    const t = await page.evaluate(() => document.getElementById('vd-dash').innerText);
    testar('sem ficheiros: explica e oferece "Importar vendas"', /Ainda sem vendas importadas/.test(t) && /O valor vendido vem do ficheiro; o lucro é estimado pelas fichas/.test(t));
    await page.close();
}
// a hora fica guardada ao importar a SumUp (para "melhores horas")
{
    const page = await abrir(1280, 860, { docs: false });
    await page.evaluate(() => dsImpVendas(false)); await page.waitForTimeout(150);
    await page.setInputFiles('#iv-inp', FX('sumup-teste.csv')); await page.waitForTimeout(600);
    await page.evaluate(() => dsImpIgnorarResto()); await page.waitForTimeout(150);
    await page.click('#iv-ok'); await page.waitForTimeout(500);
    const h = await page.evaluate(() => JSON.stringify(appState.vendasPeriodo.dias['2026-12-22'].horas || null) + ' ' + JSON.stringify(appState.vendasPeriodo.dias['2026-12-23'].horas || null));
    testar('importar a SumUp guarda as vendas por hora (9h, 10h, 11h; a gorjeta não conta)', h === '{"9":8,"10":2.5} {"11":7}', h);
    await page.evaluate(() => dsImpFechar()); await page.waitForTimeout(200);
    testar('depois de importar, o resumo mostra 17,50 €', await page.evaluate(() => /17,50 €/.test(document.getElementById('vd-dash').innerText)));
    await page.close();
}

// ===================================================================== MENU LATERAL RECOLHÍVEL
{
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    let page = await abrir(1280, 860, { ctx, user: 'u_ana', aba: 'home' });
    testar('menu aberto por defeito, com o botão "Recolher"', await page.evaluate(() => !document.body.classList.contains('ds-lado-min') && document.getElementById('ds-lado').getBoundingClientRect().width === 232 && !!document.querySelector('#ds-lado .tg')));
    await page.screenshot({ path: '/tmp/work/lado-aberto.png' });
    await page.click('#ds-lado .tg'); await page.waitForTimeout(350);
    const r = await page.evaluate(() => ({ w: document.getElementById('ds-lado').getBoundingClientRect().width, lb: [...document.querySelectorAll('#ds-lado .lb')].some(e => e.offsetParent), main: Math.round(document.querySelector('main').getBoundingClientRect().left), tit: document.querySelector('#ds-lado [data-k="fichas"]').title, aria: document.querySelector('#ds-lado .tg').getAttribute('aria-expanded') }));
    testar('recolhido: só ícones (72 px), o conteúdo ganha o espaço, nome no tooltip', r.w === 72 && !r.lb && r.main <= 80 && r.tit === 'Fichas' && r.aria === 'false', r);
    await page.click('#ds-lado [data-k="vendas"]'); await page.waitForTimeout(250);
    testar('recolhido continua a navegar (Vendas ativo)', await page.evaluate(() => document.querySelector('#ds-lado .it.on').dataset.k === 'vendas' && !document.getElementById('tab-sales').classList.contains('hidden')));
    await page.screenshot({ path: '/tmp/work/lado-fechado.png' });
    await page.close();
    page = await abrir(1280, 860, { ctx, user: 'u_ana', aba: 'home' });
    testar('a preferência fica guardada para o mesmo utilizador', await page.evaluate(() => document.body.classList.contains('ds-lado-min')));
    await page.close();
    page = await abrir(1280, 860, { ctx, user: 'u_rui', aba: 'home' });
    testar('outro utilizador no mesmo aparelho vê o menu aberto', await page.evaluate(() => !document.body.classList.contains('ds-lado-min')));
    await page.close();
    await page.context().close().catch(() => {});
    const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    page = await abrir(390, 844, { ctx: ctxM, user: 'u_ana', aba: 'home' });
    await page.evaluate(() => localStorage.setItem('ds_lado_min_u_ana', '1')); await page.evaluate(() => switchTab('home')); await page.waitForTimeout(200);
    const m = await page.evaluate(() => ({ lado: getComputedStyle(document.getElementById('ds-lado')).display, bar: document.querySelectorAll('#ds-nav2 button').length, main: Math.round(document.querySelector('main').getBoundingClientRect().left), lbl: document.querySelector('#ds-nav2 [data-k="fichas"]').innerText.trim() }));
    testar('telemóvel não muda com o menu recolhido (barra de baixo igual, sem margem)', m.lado === 'none' && m.bar === 5 && m.main === 0 && m.lbl === 'Fichas', m);
    await page.evaluate(() => switchTab('sales')); await page.waitForTimeout(300);
    await page.screenshot({ path: '/tmp/work/vd-telemovel.png', fullPage: false });
    await page.evaluate(() => document.querySelector('#vd-dash .bloco.est').scrollIntoView({ block: 'start' })); await page.waitForTimeout(150);
    await page.screenshot({ path: '/tmp/work/vd-telemovel-2.png' });
    await ctxM.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
