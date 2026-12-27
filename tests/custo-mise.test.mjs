// Correção 27/12/2026: dupla divisão mise en place → ficha de venda; custo por ingrediente e por porção; ml ↔ g;
// vendas com uma só entrada (ficheiro, PDF, foto, à mão) sem duplicar o desconto; ticket médio sem reembolsos.
// O bolo de banana é uma CÓPIA DE TESTE dos números da Dio's Coffee (nada da conta real muda). Uso: node tests/custo-mise.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/index.html?t=1`;
const browser = await chromium.launch();
const INV = [
    { id: 'inv_banana', name: 'Banana', unit: 'g', price: 1.74, stock: 1638, category: 'Sem categoria', priceQty: 1000, priceHasIva: true },
    { id: 'inv_choc', iva: 23, name: 'Chocolate METRO Chef 64%', unit: 'g', price: 15.31, stock: 0, category: 'Farinha | Fermento', priceQty: 1000, priceHasIva: true },
    { id: 'inv_farinha', iva: 6, name: 'Farinha de trigo', unit: 'g', price: 0.9, stock: 0, category: 'Farinha | Fermento', priceQty: 1000, priceHasIva: true },
    { id: 'inv_oleo', iva: 23, name: 'Óleo vegetal', unit: 'g', price: 2.15, stock: 0, category: 'Farinha | Fermento', priceQty: 1000, priceHasIva: true },
    { id: 'inv_acucar', iva: 23, name: 'Açúcar', unit: 'g', price: 1.1, stock: 0, category: 'Farinha | Fermento', priceQty: 1000, priceHasIva: true },
    { id: 'inv_fermento', iva: 23, name: 'Fermento + bicarbonato + sal/canela (por bolo)', unit: 'un', price: 0.29, stock: 0, category: 'Farinha | Fermento', priceQty: 1, priceHasIva: true },
    { id: 'inv_indiretos', iva: 23, name: 'Custos indiretos do bolo (energia/embalagem)', unit: 'un', price: 0.45, stock: 0, category: 'Farinha | Fermento', priceQty: 1, priceHasIva: true },
    { id: 'inv_azeite', iva: 23, name: 'Azeite', unit: 'kg', price: 9.2, stock: 5, category: 'Mercearia', priceQty: 1, priceHasIva: false },
    { id: 'inv_xarope', iva: 23, name: 'Xarope de baunilha', unit: 'kg', price: 10, stock: 2, category: 'Mercearia', priceQty: 1, priceHasIva: false },
    { id: 'inv_cafe', name: 'Café em grão', unit: 'g', stock: 1000, price: 18, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia' },
    { id: 'inv_leite', name: 'Leite', unit: 'ml', stock: 10000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' }];
const MISE = { id: 'mep_bolo', area: 'KITCHEN', name: 'Bolo de Banana Mise', ingPor: 'receita', yieldQty: 12, yieldUnit: 'porções', ingredients: [
    { name: 'Banana', unit: 'g', quantity: 700 }, { name: 'Chocolate METRO Chef 64%', unit: 'g', quantity: 70 }, { name: 'Farinha de trigo', unit: 'g', quantity: 150 }, { name: 'Óleo vegetal', unit: 'g', quantity: 60 },
    { name: 'Açúcar', unit: 'g', quantity: 80 }, { name: 'Fermento + bicarbonato + sal/canela (por bolo)', unit: 'un', quantity: 1 }, { name: 'Custos indiretos do bolo (energia/embalagem)', unit: 'un', quantity: 1 }] };
const REC = [
    { id: 'r_bolo', name: 'Bolo de Banana', type: 'KITCHEN', category: 'Bolos', pvp: 2, iva: 0, ivaVenda: 0, rende: 10, rendeUn: 'fatias', size: '1 fatia (1/12 do bolo)', ingredients: [{ name: 'Bolo de Banana Mise', unit: 'pedaços', quantity: 1 }] },
    { id: 'r_bolo12', name: 'Bolo de Banana (rende 12)', type: 'KITCHEN', category: 'Bolos', pvp: 2, ivaVenda: 0, rende: 12, rendeUn: 'fatias', ingredients: [{ name: 'Bolo de Banana Mise', unit: 'porções', quantity: 1 }] },
    { id: 'r_fatia', name: 'Fatia sem rende', type: 'KITCHEN', category: 'Bolos', pvp: 2, ivaVenda: 0, ingredients: [{ name: 'Bolo de Banana Mise', unit: 'porções', quantity: 1 }] },
    { id: 'r_inteiro', name: 'Bolo inteiro à fatia', type: 'KITCHEN', category: 'Bolos', pvp: 2, ivaVenda: 0, rende: 12, rendeUn: 'fatias', ingredients: MISE.ingredients.map(g => Object.assign({}, g)) },
    { id: 'r_misto', name: 'Fatia com natas', type: 'KITCHEN', category: 'Bolos', pvp: 3, ivaVenda: 0, rende: 12, rendeUn: 'fatias', ingredients: [{ name: 'Bolo de Banana Mise', unit: 'porções', quantity: 1 }, { name: 'Açúcar', unit: 'g', quantity: 120 }] },
    { id: 'r_azeite', name: 'Tosta com azeite', type: 'KITCHEN', category: 'Bolos', pvp: 3, ivaVenda: 0, ingredients: [{ name: 'Azeite', unit: 'ml', quantity: 10 }] },
    { id: 'r_xarope', name: 'Latte baunilha', type: 'BAR', category: 'Cafés', pvp: 3.5, ivaVenda: 0, ingredients: [{ name: 'Xarope de baunilha', unit: 'ml', quantity: 20 }] },
    { id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 150, unit: 'ml' }] }];
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"bar":1,"kitchen":1,"sales":1,"inventory":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|gstatic|\/sw\.js/, r => r.abort());
    await page.goto(URL0); await page.waitForTimeout(1500);
    await page.evaluate(([inv, mise, rec]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.inventory = JSON.parse(JSON.stringify(inv)); appState.meps = [JSON.parse(JSON.stringify(mise))]; appState.recipes = JSON.parse(JSON.stringify(rec));
        appState.kitchenCategories = ['Bolos']; appState.barCategories = ['Cafés']; appState.prepStock = {}; appState.salesHistory = []; appState.salesAliases = {}; appState.vendasPeriodo = undefined; appState.vendasImport = undefined;
        appState.uiGuias = { local: { bar: 1, kitchen: 1, sales: 1, inventory: 1 } };
        try { balcaoAplicar(); } catch (_) {}
        switchTab('home');
    }, [INV, MISE, REC]);
    await page.waitForTimeout(300);
    return { page, ctx };
}
const custo = (page, id) => page.evaluate(id => { const r = appState.recipes.find(x => x.id === id), c = recipeCost(r), m = recipeMargin(r); return { total: Math.round(c.total * 10000) / 10000, lote: c.totalLote != null ? Math.round(c.totalLote * 100) / 100 : null, missing: c.missing, pct: m ? Math.round(m.pct * 10) / 10 : null, lucro: m ? Math.round(m.lucro * 100) / 100 : null, ja: !!c.jaPorPorcao }; }, id);

// ===================================================================== 1. A DUPLA DIVISÃO
{
    const { page, ctx } = await abrir(1280, 900);
    const mise = await page.evaluate(() => { const u = mepUnitCost(appState.meps[0], 0); return { lote: Math.round(u.batchNet * 100) / 100, porcao: Math.round(u.net * 1000) / 1000 }; });
    testar('mise "Bolo de Banana Mise": receita 2,93 € sem IVA, 12 porções a 0,244 €', mise.lote === 2.93 && mise.porcao === 0.244, mise);
    const b = await custo(page, 'r_bolo');
    testar('ficha "Bolo de Banana" (1 pedaço, diz rende 10): custo ≈ 0,24 € por fatia (antes 0,02 €)', b.total > 0.24 && b.total < 0.25, b);
    testar('lucro ≈ 1,75 € e margem ≈ 87,5% (antes 1,97 € e 98,3%)', b.lucro >= 1.74 && b.lucro <= 1.76 && b.pct >= 87 && b.pct <= 88, b);
    const b12 = await custo(page, 'r_bolo12'), f = await custo(page, 'r_fatia');
    testar('mise 12 porções, venda 1 porção com "rende 12": não divide outra vez (igual à ficha sem rende)', Math.abs(b12.total - f.total) < 1e-6 && Math.abs(f.total - 0.2438) < 0.001 && b12.ja, { b12, f });
    const inteiro = await custo(page, 'r_inteiro');
    testar('ficha com os ingredientes do bolo inteiro e "rende 12": continua a dividir por 12 (receita 2,93 €)', Math.abs(inteiro.total - f.total) < 1e-6 && inteiro.lote === 2.93 && !inteiro.ja, inteiro);
    const misto = await custo(page, 'r_misto');
    const acucar = await page.evaluate(() => 120 * itemUnitCost(appState.inventory.find(i => i.id === 'inv_acucar')) / 12);
    testar('ficha mista (1 porção da mise + 120 g de açúcar, rende 12): a porção conta inteira, o açúcar ÷ 12', Math.abs(misto.total - (f.total + acucar)) < 2e-4, { misto, esperado: f.total + acucar });
    // stock: vender 1 fatia tira 1 porção da mise (não 1/10)
    const st = await page.evaluate(() => { appState.prepStock = { mep_bolo: { tenho: 12, meta: 12, lotes: [{ q: 12, d: '2026-12-27' }] } }; salesRows = [{ name: 'Bolo de Banana', qty: 3, target: 'rec:r_bolo', perSale: 1 }]; const c = computeConsumption(); salesRows = []; return c.prepMoves; });
    testar('vender 3 fatias tira 3 porções da mise do bolo (não 0,3)', Math.abs((st.mep_bolo || 0) - 3) < 1e-9, st);
    const st2 = await page.evaluate(() => { appState.prepStock = {}; salesRows = [{ name: 'Bolo inteiro à fatia', qty: 12, target: 'rec:r_inteiro', perSale: 1 }]; const c = computeConsumption(); salesRows = []; return c.moves; });
    testar('vender 12 fatias da ficha do bolo inteiro (rende 12) gasta 1 bolo: 700 g de banana', Math.abs((st2.inv_banana || 0) - 700) < 1e-6, st2);

    // ================================================================= 2. CUSTO POR INGREDIENTE E POR PORÇÃO
    await page.evaluate(() => { switchTab('kitchen'); openRecipeViewModal('r_bolo'); }); await page.waitForTimeout(400);
    const v = await page.evaluate(() => ({ t: document.getElementById('view-recipe-ingredients').innerText, lote: /\blote\b/i.test(document.getElementById('recipe-view-modal').innerText) }));
    testar('ficha do bolo: custo por ingrediente e por fatia (0,24 €), com a origem na mise (receita 2,93 €)', /Custo por fatia/.test(v.t) && /0,24 €/.test(v.t) && /1 de 12 porções de Bolo de Banana Mise \(receita inteira 2,93 € sem IVA\)/.test(v.t), v.t);
    testar('avisa que "rende 10" não divide outra vez', /diz que rende 10 fatias, mas usa 1 porção de uma mise en place/.test(v.t), v.t);
    testar('sem a palavra "lote" na ficha', !v.lote);
    await page.screenshot({ path: '/tmp/work/bolo-corrigido-computador.png' });
    await page.evaluate(() => { try { closeRecipeViewModal(); } catch (_) {} document.getElementById('recipe-view-modal').classList.add('hidden'); openRecipeViewModal('r_inteiro'); }); await page.waitForTimeout(300);
    const v2 = await page.evaluate(() => document.getElementById('view-recipe-ingredients').innerText);
    testar('ficha do bolo inteiro: cada ingrediente por fatia ("Receita inteira … ÷ 12") e a receita inteira 2,93 €', /Receita inteira [\d,]+ € ÷ 12 fatias/.test(v2) && /Receita inteira \(rende 12 fatias\)\s*2,93 €/.test(v2), v2.slice(0, 400));
    const badge = await page.evaluate(() => recipeCostBadge(appState.recipes.find(r => r.id === 'r_inteiro')));
    testar('o resumo nos cartões diz "por fatia · receita inteira", não "lote"', /por fatia · receita inteira 2,93 €/.test(badge) && !/lote/.test(badge), badge);
    await page.evaluate(() => { document.getElementById('recipe-view-modal').classList.add('hidden'); });

    // ================================================================= 3. ml ↔ g/kg
    const az = await custo(page, 'r_azeite');
    testar('azeite 10 ml na ficha, kg no stock: converte com 0,92 g/ml (≈ 0,0846 €)', Math.abs(az.total - 10 * 0.92 / 1000 * 9.2) < 1e-4 && !az.missing, az);
    await page.evaluate(() => openRecipeViewModal('r_azeite')); await page.waitForTimeout(250);
    testar('e diz que converteu (1 ml = 0,92 g)', /1 ml = 0,92 g/.test(await page.evaluate(() => document.getElementById('view-recipe-ingredients').innerText)));
    await page.evaluate(() => { document.getElementById('recipe-view-modal').classList.add('hidden'); });
    const xa = await custo(page, 'r_xarope');
    testar('xarope em ml na ficha e kg no stock, sem densidade: não iguala (fica sem custo)', xa.missing === 1 && xa.total === 0, xa);
    await page.evaluate(() => openRecipeViewModal('r_xarope')); await page.waitForTimeout(250);
    testar('e avisa: "Unidade diferente: ml na ficha, kg no stock"', /Unidade diferente: ml na ficha, kg no stock/.test(await page.evaluate(() => document.getElementById('view-recipe-ingredients').innerText)));
    await page.evaluate(() => { document.getElementById('recipe-view-modal').classList.add('hidden'); appState.inventory.find(i => i.id === 'inv_xarope').dens = 1.3; });
    const xa2 = await custo(page, 'r_xarope');
    testar('com a densidade escrita no produto (1,3 g/ml), converte', Math.abs(xa2.total - 20 * 1.3 / 1000 * 10) < 1e-4 && !xa2.missing, xa2);
    await ctx.close();
}

// ===================================================================== 4. VENDAS: UMA SÓ ENTRADA
for (const [w, h, nome] of [[1280, 900, 'computador'], [390, 844, 'telemóvel']]) {
    const { page, ctx } = await abrir(w, h);
    await page.evaluate(() => switchTab('sales')); await page.waitForTimeout(400);
    const vis = await page.evaluate(() => {
        const v = el => !!el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
        return { imp: [...document.querySelectorAll('#tab-sales button')].filter(b => v(b) && /Importar vendas/.test(b.textContent)).length, velha: v(document.querySelector('#tab-sales input[onchange="salesFromImage(this)"]')?.closest('.grid')), zona: v(document.getElementById('iv-zona')), balcao: v(document.getElementById('balcao-vendas-card')), entrada: v(document.getElementById('sales-entrada')) };
    });
    testar(`${nome}: uma só entrada "Importar vendas"; sem os botões antigos, sem "Pedidos do balcão" (POS desligado)`, vis.imp >= 1 && !vis.velha && !vis.zona && !vis.balcao && !vis.entrada, vis);
    await page.evaluate(() => dsImpVendas()); await page.waitForTimeout(200);
    const op = await page.evaluate(() => ({ txt: document.getElementById('iv-b').innerText, accept: document.getElementById('iv-inp').accept }));
    testar(`${nome}: a entrada aceita SumUp CSV/XLSX, SAF-T, PDF e foto, e tem "Escrever à mão"`, /PDF ou foto/.test(op.txt) && /Tirar foto/.test(op.txt) && /Escrever à mão/.test(op.txt) && /\.pdf/.test(op.accept) && /image/.test(op.accept), op);
    if (w > 500) await page.screenshot({ path: '/tmp/work/vendas-entrada-computador.png' }); else await page.screenshot({ path: '/tmp/work/vendas-entrada-telemovel.png' });
    // à mão
    await page.click('#iv-b .iv-op:has-text("Escrever à mão")'); await page.waitForTimeout(250);
    testar(`${nome}: "Escrever à mão" abre a caixa de texto com o cursor lá`, await page.evaluate(() => !document.getElementById('sales-text-box').classList.contains('hidden') && document.activeElement.id === 'sales-text' && document.getElementById('sales-entrada').offsetParent !== null));
    await page.evaluate(() => { salesToggleText(); dsVendasArrumar(); });
    // PDF
    await page.evaluate(() => dsImpVendas()); await page.waitForTimeout(150);
    await page.setInputFiles('#iv-inp', FX('vendas-teste.pdf')); await page.waitForTimeout(2500);
    const pdf = await page.evaluate(() => ({ rev: !document.getElementById('sales-review').classList.contains('hidden'), rows: (typeof salesRows !== 'undefined' ? salesRows : []).map(r => r.name + ':' + r.qty), ov: document.getElementById('iv-ov').classList.contains('on') }));
    testar(`${nome}: PDF do relatório: lê os produtos e abre a revisão antes de descontar`, pdf.rev && !pdf.ov && pdf.rows.includes('Cappuccino:3') && pdf.rows.includes('Brownie:1'), pdf);
    if (w > 500) {
        await page.evaluate(() => { document.getElementById('sales-date').value = '2026-12-22'; salesRows.forEach(r => { if (/cappuccino/i.test(r.name)) r.target = 'rec:r_cap'; }); });
        await page.evaluate(() => { salesApply(); }); await page.waitForTimeout(300);
        // 2 produtos do PDF ficam sem ficha: a app pergunta no cartão dela e segue
        for (let i = 0; i < 4; i++) { if (await page.evaluate(() => document.getElementById('ds-dlg').classList.contains('on'))) { await page.click('#ds-dlg .b1'); await page.waitForTimeout(250); } }
        await page.waitForTimeout(300);
        if (await page.evaluate(() => { const o = document.getElementById('dlg-ov'); return !!o && getComputedStyle(o).display !== 'none' && o.getBoundingClientRect().width > 0; })) { await page.click('#dlg-ov .ok'); await page.waitForTimeout(200); }
        const s1 = await page.evaluate(() => ({ cafe: appState.inventory.find(i => i.id === 'inv_cafe').stock, h: appState.salesHistory.length }));
        testar('PDF aplicado: 3 Cappuccino descontam 24 g de café', s1.cafe === 976 && s1.h === 1, s1);
        // o ficheiro do mesmo dia avisa antes de descontar outra vez
        await page.evaluate(() => dsImpVendas()); await page.waitForTimeout(150);
        await page.setInputFiles('#iv-inp', FX('sumup-teste.xlsx')); await page.waitForTimeout(800);
        await page.evaluate(() => dsImpIgnorarResto()); await page.waitForTimeout(150);
        await page.click('#iv-ok'); await page.waitForTimeout(300);
        const p = await page.evaluate(() => ({ av: !!document.getElementById('iv-rep-ok'), cafe: appState.inventory.find(i => i.id === 'inv_cafe').stock, h: appState.salesHistory.length, toast: document.getElementById('ds-toast2').textContent }));
        testar('Excel (XLSX) do mesmo dia: avisa que o dia já tem vendas e não desconta sem confirmar', p.av && p.cafe === 976 && p.h === 1 && /Confirme primeiro/.test(p.toast), p);
        await page.evaluate(() => dsImpFechar());
        // à mão do mesmo dia: pergunta no cartão da app (não do navegador)
        await page.evaluate(() => { startReview({ items: [{ name: 'Cappuccino', qty: 2 }] }); document.getElementById('sales-date').value = '2026-12-22'; salesRows.forEach(r => r.target = 'rec:r_cap'); salesApply(); }); await page.waitForTimeout(300);
        const d = await page.evaluate(() => ({ card: document.getElementById('ds-dlg').classList.contains('on'), txt: document.querySelector('#ds-dlg .box').innerText || '' }));
        testar('à mão no mesmo dia: avisa "Já há vendas de 22/12" num cartão da app', d.card && /Já há vendas de 22\/12/.test(d.txt) && /duplicado/.test(d.txt), d);
        await page.click('#ds-dlg .b2'); await page.waitForTimeout(200);
        testar('cancelar não desconta nada', await page.evaluate(() => appState.inventory.find(i => i.id === 'inv_cafe').stock === 976 && appState.salesHistory.length === 1));
    }
    await ctx.close();
}
// ===================================================================== 5. TICKET MÉDIO SEM REEMBOLSOS
{
    const { page, ctx } = await abrir(1280, 900);
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
    await page.evaluate(() => { window.dsVpJuntar({ fonte: { ficheiro: 't.csv', nif: 'sumup', inicio: '2026-12-23', fim: '2026-12-23', programa: 'SumUp', nDocs: 3, totalCredit: 20, totalDebit: 5 }, docs: [
        { n: 'A', data: '2026-12-23', tipo: 'FR', estado: 'N', liquido: 10, bruto: 10, linhas: [{ nome: 'X', qtd: 1, liquido: 10 }] },
        { n: 'B', data: '2026-12-23', tipo: 'FR', estado: 'N', liquido: 10, bruto: 10, linhas: [{ nome: 'X', qtd: 1, liquido: 10 }] },
        { n: 'C', data: '2026-12-23', tipo: 'NC', estado: 'N', liquido: -5, bruto: -5, linhas: [{ nome: 'X', qtd: -1, liquido: -5 }] }] }); dsVdPer('ontem'); switchTab('sales'); });
    await page.waitForTimeout(300);
    const t = await page.evaluate(() => document.querySelector('#vd-dash [data-k="ticket"]').innerText.replace(/\s+/g, ' '));
    testar('ticket médio: 15,00 € ÷ 2 vendas = 7,50 € (o reembolso não conta como venda)', /7,50 € 2 vendas · 1 reembolso/.test(t), t);
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
