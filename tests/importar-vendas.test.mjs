// Importar vendas (24/12/2026): CSV e XLSX estilo SumUp, XLS (tabela), SAF-T, ficheiro repetido, reembolso,
// gorjeta, produto sem ficha (ficha rápida), produto ligado, colunas estranhas (mapeamento guardado), só análise.
// Ficheiros de teste em tests/fixtures (CÓPIA DE TESTE). Uso: node tests/importar-vendas.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const INV = [
    { id: 'i_cafe', name: 'Café em grão', unit: 'g', stock: 1000, price: 18, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia' },
    { id: 'i_leite', name: 'Leite', unit: 'ml', stock: 10000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' },
    { id: 'i_aveia', name: 'Bebida de aveia', unit: 'ml', stock: 5000, price: 2, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' }
];
const REC = [
    { id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 150, unit: 'ml' }] },
    { id: 'r_lat', type: 'BAR', name: 'Latte Aveia', category: 'Cafés', pvp: 3.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Bebida de aveia', quantity: 200, unit: 'ml' }] }
];
async function abrir(w, h, extra) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"sales":1,"bar":1,"inventory":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([inv, rec, extra]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.barCategories = ['Cafés']; appState.inventory = JSON.parse(JSON.stringify(inv)); appState.recipes = JSON.parse(JSON.stringify(rec));
        appState.salesHistory = extra && extra.hist || []; appState.salesAliases = {}; appState.vendasImport = undefined; appState.vendasPeriodo = undefined; appState.vendasModelos = {};
        switchTab('sales');
    }, [INV, REC, extra]);
    await page.waitForTimeout(400);
    return page;
}
const stock = page => page.evaluate(() => Object.fromEntries(appState.inventory.map(i => [i.id, i.stock])));
const previa = page => page.evaluate(() => ({ res: [...document.querySelectorAll('#iv-b .iv-res b')].map(b => b.textContent), txt: document.getElementById('iv-b').innerText, ok: document.getElementById('iv-ok') ? !document.getElementById('iv-ok').disabled : null, prods: [...document.querySelectorAll('#iv-b .iv-p')].map(p => p.querySelector('b').textContent + '=' + p.querySelector('select').value) }));

for (const [w, h, nome, fich] of [[390, 844, 'telemóvel', 'sumup-teste.csv'], [1366, 900, 'computador', 'sumup-teste.xlsx']]) {
    const page = await abrir(w, h);
    const t0 = Date.now(); let cliques = 0;
    await page.click('#vd-dash .imp'); cliques++;
    await page.setInputFiles('#iv-inp', FX(fich)); cliques++;
    await page.waitForTimeout(500);
    let p = await previa(page);
    // 22/12: Cappuccino 2+1 (7,50), Brownie 1 (3,00), gorjeta fora; 23/12: Latte Aveia 3 − 1 reembolso (7,00) → 17,50 €
    testar(`${nome} (${fich}): prévia com período, total, linhas e produtos`, p.res[0] === '22/12/2026 a 23/12/2026 (2 dias)' && /17,50/.test(p.res[1]) && p.res[2] === '5' && p.res[3] === '3', p.res);
    testar(`${nome}: gorjeta não é produto e o reembolso desconta`, /gorjetas ou taxas \(1,00/.test(p.txt) && /1 reembolso/.test(p.txt) && !p.prods.some(x => /Gorjeta/.test(x)), p.txt.slice(0, 600));
    testar(`${nome}: produtos ligados às fichas sozinhos e produto sem ficha à vista`, p.prods.includes('Cappuccino=rec:r_cap') && p.prods.includes('Latte Aveia=rec:r_lat') && p.prods.includes('Brownie=') && /2 ligados a fichas · 1 sem ficha/.test(p.txt), p.prods);
    testar(`${nome}: margem dos produtos com custo fechado na prévia`, /Margem dos produtos com custo fechado \(2\)/.test(p.txt), p.txt.slice(-500));
    // produto sem ficha → ficha rápida com nome e preço
    await page.selectOption('#iv-b .iv-p[data-k="brownie"] select', '__nova'); cliques++;
    await page.waitForTimeout(300);
    const fr = await page.evaluate(() => [document.getElementById('recipe-name').value, document.getElementById('recipe-pvp').value, !document.getElementById('recipe-modal').classList.contains('hidden')]);
    testar(`${nome}: "Criar ficha rápida" abre a ficha com o nome e o preço do produto`, fr[0] === 'Brownie' && fr[1] === '3' && fr[2], fr);
    await page.click('#fr-guardar'); cliques++; await page.waitForTimeout(400);
    p = await previa(page);
    const brow = await page.evaluate(() => (appState.recipes.find(r => r.name === 'Brownie') || {}).id);
    testar(`${nome}: volta à prévia com o Brownie ligado à ficha nova`, brow && p.prods.includes('Brownie=rec:' + brow), p.prods);
    const s0 = await stock(page);
    await page.click('#iv-ok'); cliques++; await page.waitForTimeout(400);
    const seg = (Date.now() - t0) / 1000;
    const s1 = await stock(page);
    const H = await page.evaluate(() => appState.salesHistory.map(h => ({ d: h.reportDate, src: h.source, imp: !!h.importId, it: h.items.map(i => i.name + ':' + i.qty).join(',') })));
    // café: 3 cappuccinos ×8 + 2 lattes ×8 = 40 g; leite 3×150 = 450 ml; aveia 2×200 = 400 ml
    testar(`${nome}: stock descontado pelas fichas (café −40 g, leite −450 ml, aveia −400 ml)`, s0.i_cafe - s1.i_cafe === 40 && s0.i_leite - s1.i_leite === 450 && s0.i_aveia - s1.i_aveia === 400, { s0, s1 });
    testar(`${nome}: um registo por dia nas vendas aplicadas (com Desfazer)`, H.length === 2 && H.some(x => x.d === '2026-12-22' && /Cappuccino:3/.test(x.it) && /Brownie:1/.test(x.it)) && H.some(x => x.d === '2026-12-23' && x.it === 'Latte Aveia:2') && H.every(x => x.imp), H);
    testar(`${nome}: resultado mostra antes e depois`, await page.evaluate(() => /Antes/.test(document.getElementById('iv-b').innerText) && /Depois/.test(document.getElementById('iv-b').innerText)));
    console.log(`  ${nome}: ${cliques} ações, ${seg.toFixed(1)} s (robô, com a ficha rápida do Brownie)`);
    // o mesmo ficheiro outra vez → recusado
    await page.click('#iv-f .iv-bt2'); await page.waitForTimeout(200);
    await page.setInputFiles('#iv-inp', FX(fich)); await page.waitForTimeout(500);
    p = await previa(page);
    testar(`${nome}: o mesmo ficheiro outra vez é recusado (aviso e botão desligado)`, /Este ficheiro já foi importado/.test(p.txt) && /nada novo para importar/.test(p.txt) && p.ok === false, p.txt.slice(0, 300));
    // o mesmo relatório no outro formato também é reconhecido
    await page.setInputFiles('#iv-inp', FX(fich.endsWith('csv') ? 'sumup-teste.xlsx' : 'sumup-teste.csv')); await page.waitForTimeout(500);
    p = await previa(page);
    testar(`${nome}: o mesmo relatório noutro formato (CSV/XLSX) também não desconta duas vezes`, /5 linhas já importadas/.test(p.txt) && p.ok === false, p.txt.slice(0, 300));
    testar(`${nome}: o stock não mudou com as tentativas repetidas`, JSON.stringify(await stock(page)) === JSON.stringify(s1));
    // segunda importação com as ligações feitas: um dia novo, em menos de 1 minuto
    if (w < 500) {
        await page.evaluate(() => dsImpFechar());
        const t1 = Date.now();
        await page.click('#vd-dash .imp'); await page.setInputFiles('#iv-inp', FX('vendas-teste.xls')); await page.waitForTimeout(400);
        p = await previa(page);
        testar('XLS (tabela) lido: 24/12, Cappuccino 4 e Latte 1', p.res[0] === '24/12/2026' && p.res[2] === '2', p);
        await page.selectOption('#iv-b .iv-p[data-k="latte"] select', 'rec:r_lat');
        await page.click('#iv-ok'); await page.waitForTimeout(300);
        const s2 = await stock(page);
        testar('importar um dia já com as ligações feitas leva menos de 1 minuto', (Date.now() - t1) / 1000 < 60 && s1.i_cafe - s2.i_cafe === 40, { s: (Date.now() - t1) / 1000, cafe: s1.i_cafe - s2.i_cafe });
        testar('a ligação escolhida fica guardada para a próxima', await page.evaluate(() => appState.salesAliases['latte'] && appState.salesAliases['latte'].target === 'rec:r_lat' && appState.salesAliases['brownie']));
    }
    await page.close();
}

// colunas com nomes estranhos: escolha manual, fica guardado
{
    const page = await abrir(390, 844);
    await page.click('#vd-dash .imp'); await page.setInputFiles('#iv-inp', FX('estranho-teste.csv')); await page.waitForTimeout(400);
    let p = await previa(page);
    testar('colunas desconhecidas: diz em linguagem simples o que falta e não deixa importar', /Não encontrei a coluna do produto/.test(p.txt) && p.ok === false, p.txt.slice(0, 300));
    await page.selectOption('select[data-campo="nome"]', '1'); await page.waitForTimeout(150);
    await page.selectOption('select[data-campo="data"]', '0'); await page.waitForTimeout(150);
    await page.selectOption('select[data-campo="qtd"]', '2'); await page.waitForTimeout(150);
    await page.selectOption('select[data-campo="liquido"]', '3'); await page.waitForTimeout(150);
    p = await previa(page);
    testar('depois de escolher as colunas: 25/12, 2 linhas, 8,50 €', p.res[0] === '25/12/2026' && p.res[2] === '2' && /8,50/.test(p.res[1]) && p.ok === true, p.res);
    await page.evaluate(() => dsImpFechar());
    await page.click('#vd-dash .imp'); await page.setInputFiles('#iv-inp', FX('estranho-teste.csv')); await page.waitForTimeout(400);
    p = await previa(page);
    testar('o modelo de colunas fica guardado para a próxima vez', /modelo guardado/.test(p.txt) && p.ok === true, p.txt.slice(0, 200));
    await page.close();
}
// SAF-T pelo mesmo caminho, repetido recusado
{
    const page = await abrir(1366, 900);
    await page.click('#vd-dash .imp'); await page.setInputFiles('#iv-inp', FX('saft-teste.xml')); await page.waitForTimeout(400);
    let p = await previa(page);
    testar('SAF-T: prévia de 20/12 com Cappuccino ligado', p.res[0] === '20/12/2026' && p.prods.includes('Cappuccino=rec:r_cap'), p);
    const s0 = await stock(page); await page.click('#iv-ok'); await page.waitForTimeout(300); const s1 = await stock(page);
    testar('SAF-T: desconta o stock (2 cappuccinos = 16 g de café)', s0.i_cafe - s1.i_cafe === 16, { s0, s1 });
    await page.click('#iv-f .iv-bt2'); await page.waitForTimeout(150); await page.setInputFiles('#iv-inp', FX('saft-teste.xml')); await page.waitForTimeout(400);
    p = await previa(page);
    testar('SAF-T repetido é recusado', p.ok === false && /já foi importado/.test(p.txt));
    await page.close();
}
// dia já aplicado por outro caminho (foto): avisa antes de repetir; só análise não mexe no stock
{
    const page = await abrir(1366, 900, { hist: [{ id: 'sale_x', appliedAt: '2026-12-22T20:00:00Z', reportDate: '2026-12-22', source: 'foto', items: [], moves: [] }] });
    await page.click('#vd-dash .imp'); await page.setInputFiles('#iv-inp', FX('sumup-teste.csv')); await page.waitForTimeout(400);
    let p = await previa(page);
    testar('dia que já tem vendas por foto: avisa que desconta outra vez', /22\/12\/2026 já tem vendas aplicadas por outro caminho/.test(p.txt), p.txt.slice(0, 500));
    const s0 = await stock(page);
    await page.click('#iv-ok'); await page.waitForTimeout(300);
    testar('sem confirmar, não importa', JSON.stringify(await stock(page)) === JSON.stringify(s0) && await page.evaluate(() => appState.salesHistory.length === 1));
    await page.uncheck('#iv-desc'); await page.waitForTimeout(200);
    await page.click('#iv-ok'); await page.waitForTimeout(300);
    const V = await page.evaluate(() => Object.keys((appState.vendasPeriodo || {}).dias || {}).sort().join());
    testar('"Descontar o stock" desligado: só entra nas vendas do período, o stock não mexe', JSON.stringify(await stock(page)) === JSON.stringify(s0) && V === '2026-12-22,2026-12-23', V);
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
