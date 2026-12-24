// Relatório de vendas da SumUp em CSV (24/12/2026): a SumUp não dá SAF-T.
// Ficheiro de teste feito aqui (CÓPIA DE TESTE) com as colunas do relatório da SumUp em português.
// Uso: node tests/sumup-csv.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

const CAB = ['Data', 'Hora', 'ID da transação', 'Descrição', 'Variante', 'Quantidade', 'Modo de pagamento', 'Categoria', 'SKU', 'Moeda', 'Preço antes do desconto', 'Desconto', 'Preço líquido', 'IVA', 'Taxa de IVA', 'Conta', 'Motivo do reembolso'];
const L = [
    ['22/12/2026', '09:10', 'TX1', 'Cappuccino', '', '2', 'Cartão', 'Cafés', 'CAP', 'EUR', '5,00', '0,00', '5,00', '0,58', '13%', 'Ana', ''],
    ['22/12/2026', '09:10', 'TX1', 'Tosta mista', '', '1', 'Cartão', 'Comida', 'TOS', 'EUR', '4,50', '0,50', '4,00', '0,46', '13%', 'Ana', ''],
    ['22/12/2026', '10:00', 'TX2', 'Cappuccino', '', '1', 'Dinheiro', 'Cafés', 'CAP', 'EUR', '2,50', '0,00', '2,50', '0,29', '13%', 'Rui', ''],
    ['23/12/2026', '11:00', 'TX3', 'Latte', 'Aveia', '3', 'Cartão', 'Cafés', 'LAT', 'EUR', '10,50', '0,00', '10,50', '1,21', '13%', 'Ana', ''],
    ['23/12/2026', '11:30', 'TX3', 'Latte', 'Aveia', '-1', 'Cartão', 'Cafés', 'LAT', 'EUR', '-3,50', '0,00', '-3,50', '-0,40', '13%', 'Ana', 'Bebida errada'],
    ['23/12/2026', '12:00', 'TX4', 'Água "Luso"; 33cl', '', '1', 'Cartão', 'Bebidas', 'AGU', 'EUR', '1,50', '0,00', '1,50', '0,28', '23%', 'Rui', '']
];
const q = v => /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
const CSV = '\uFEFF' + [CAB, ...L].map(r => r.map(q).join(';')).join('\r\n');
const SO_PAG = 'Data;ID da transação;Modo de pagamento;Valor\n22/12/2026;TX1;Cartão;9,00\n';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
await page.evaluate(() => {
    document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
    currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
    appState.recipes = [{ id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', ingredients: [] }, { id: 'r_lat', type: 'BAR', name: 'Latte', category: 'Cafés', ingredients: [] }];
    appState.salesHistory = []; appState.vendasPeriodo = undefined; appState.uiGuias = { local: { sales: 1 } };
    try { localStorage.setItem('ds_guias_local_local', '{"sales":1}'); } catch (_) {}
    switchTab('sales');
});
await page.waitForTimeout(400);

// leitura
const R = await page.evaluate(csv => { const r = dsSumupLer(csv, 'teste.csv'); return r.linhas.map(l => [l.data, l.tx, l.nome, l.qtd, l.bruto, l.liquido, l.reemb]); }, CSV);
testar('lê o CSV da SumUp (; e aspas, BOM, datas dd/mm/aaaa, variante)', R.length === 6 && R[0][0] === '2026-12-22' && R[3][2] === 'Latte Aveia' && R[5][2] === 'Água "Luso"; 33cl', R);
testar('reembolso fica negativo', R[4][3] === -1 && R[4][4] === -3.5 && R[4][6] === true, R[4]);
testar('valor sem IVA = preço líquido − IVA', R[0][5] === 4.42 && R[1][5] === 3.54, [R[0], R[1]]);
const so = await page.evaluate(t => { try { dsSumupLer(t, 'pag.csv'); return 'leu'; } catch (e) { return e.message; } }, SO_PAG);
testar('relatório só com pagamentos explica que faltam os produtos', /só os pagamentos/.test(so), so);

// Vendas do dia: botão aparece e escolhe o dia
testar('botão "SumUp (CSV)" nas Vendas do dia', await page.evaluate(() => !!document.querySelector('#su-csv-bt input[onchange="dsSumupDia(this)"]')));
await page.setInputFiles('#su-csv-bt input', { name: 'sumup-vendas.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
await page.waitForTimeout(400);
const dias = await page.evaluate(() => [...document.querySelectorAll('#su-csv-dia button[data-d]')].map(b => b.dataset.d));
testar('com vários dias, pergunta qual (sem janela do navegador)', dias.join() === '2026-12-23,2026-12-22', dias);
await page.click('#su-csv-dia button[data-d="2026-12-22"]'); await page.waitForTimeout(400);
const rev = await page.evaluate(() => ({ data: document.getElementById('sales-date').value, rows: salesRows.map(r => r.name + ':' + r.qty + ':' + r.target), src: salesSource }));
testar('dia 22: Cappuccino 3 (ligado à ficha) e Tosta mista 1, origem SumUp', rev.data === '2026-12-22' && rev.src === 'sumup' && rev.rows.includes('Cappuccino:3:rec:r_cap') && rev.rows.some(r => /^Tosta mista:1:/.test(r)) && rev.rows.length === 2, rev);
await page.setInputFiles('#su-csv-bt input', { name: 'sumup-vendas.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
await page.waitForTimeout(300); await page.click('#su-csv-dia button[data-d="2026-12-23"]'); await page.waitForTimeout(300);
const perg = await page.evaluate(() => /dias diferentes não se juntam/.test(document.body.innerText));
testar('dia diferente com vendas por aplicar: pergunta antes de trocar (não junta dias)', perg);
await page.click('text=Trocar pela SumUp de 23/12/2026'); await page.waitForTimeout(300);
const rev2 = await page.evaluate(() => salesRows.map(r => r.name + ':' + r.qty));
testar('dia 23: o reembolso desconta (Latte 3 − 1 = 2) e só tem o dia 23', rev2.length === 2 && rev2.includes('Latte Aveia:2') && rev2.includes('Água "Luso"; 33cl:1'), rev2);
// XLS: explica que é preciso CSV
await page.setInputFiles('#su-csv-bt input', { name: 'vendas.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('xx') });
await page.waitForTimeout(300);
testar('XLS: pede para escolher CSV na SumUp', await page.evaluate(() => /Escolha CSV na SumUp/.test(document.body.innerText)));

// Vendas do período (análise)
testar('botão "Relatório SumUp (CSV)" nas Vendas do período', await page.evaluate(() => !!document.querySelector('#su-csv-vp input')));
await page.setInputFiles('#su-csv-vp input', { name: 'sumup-vendas.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
await page.waitForTimeout(500);
const V = await page.evaluate(() => { const V = appState.vendasPeriodo; return { dias: Object.keys(V.dias).sort(), d22: V.dias['2026-12-22'], d23: V.dias['2026-12-23'], fonte: V.fontes[0] }; });
// 22: 4,42 + 3,54 + 2,21 = 10,17 sem IVA; 23: 9,29 − 3,10 + 1,22 = 7,41
testar('período: dias e valores sem IVA, com reembolso a descontar', V.dias.join() === '2026-12-22,2026-12-23' && Math.abs(V.d22.liquido - 10.17) < 0.011 && Math.abs(V.d23.liquido - 7.41) < 0.011 && V.d23.itens['Latte Aveia'][0] === 2 && V.fonte.bate, V);
await page.setInputFiles('#su-csv-vp input', { name: 'sumup-vendas.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf8') });
await page.waitForTimeout(400);
testar('o mesmo ficheiro outra vez não duplica', await page.evaluate(() => Math.abs(appState.vendasPeriodo.dias['2026-12-22'].liquido - 10.17) < 0.011 && appState.vendasPeriodo.fontes[1].novos === 0));
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
