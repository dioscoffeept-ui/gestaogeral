// "Reler PDF e corrigir linhas desta fatura" (18/12/2026). App real num navegador, sem rede, com PDFs de teste gerados aqui
// no formato de um fornecedor (Original + Duplicado, coluna Imposto "IVA13", desconto 100%, códigos com letras).
// Uso: node tests/reler.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const eur = v => v.toFixed(2).replace('.', ',');
const css = `body{font-family:Arial;font-size:9px;margin:24px} table{border-collapse:collapse;width:100%;margin-top:8px} th,td{padding:2px 4px;text-align:left;vertical-align:top} td.n,th.n{text-align:right} .pg{page-break-after:always}`;
// [código, lote, designação, iva, qtd, preço, desc%]
const L = [
    ['6676206', '', 'Vinhos Teste - Cuvee Extra Dry', 23, 6, 4.05, 5],
    ['6275006', '', 'Vinhos Teste - Prosecco Brut Millesimato DOC - 75cl', 23, 6, 6.15, 100],
    ['LATRBB306', '', 'Cantina Teste - Charisma Trebbiano DOP 0.75L', 13, 6, 7.25, 5],
    ['LAPATB306', '', 'Cantina Teste - Civitas Pecorino IGP 0.75L', 13, 6, 7.25, 5],
    ['LAGRLB306', '', 'Cantina Teste - Mbettata Grillo DOP 0.75L', 13, 6, 7.25, 5],
    ['LAMNTB306', '', 'Cantina Teste - Coste di Moro Montepulciano DOP 0.75L', 13, 6, 7.25, 5],
    ['LANRDB306', '', 'Cantina Teste - Bedda Nero Avola DOP 0.75L', 13, 6, 7.15, 5],
    ['BT100PB01', '21-10-2026', 'Laticinios Teste - Burrata Vaccina 1x100g bicchiere', 6, 10, 1.35, 10],
    ['7001002', '30-08-2027', 'Peroni Nastro Azzurro 33cl', 23, 24, 1.00, 6],
    ['403410', '30-05-2027', 'Peroni Nastro Azzurro ZERO 33cl', 23, 12, 1.15, 10],
    ['101.04.004', '03-04-2027', 'Queijaria Teste - Gran Moravia 1/8 4 kg', 6, 4.28, 16.45, 15],
    ['726', '25-10-2026', 'Laticinios Teste - Mozzarisella 500gr', 6, 1, 7.75, 100],
];
const tl = l => Math.round(l[4] * l[5] * (1 - l[6] / 100) * 100) / 100;
const NET = Math.round(L.reduce((a, l) => a + tl(l), 0) * 100) / 100;
const IVA = Math.round([6, 13, 23].reduce((a, k) => a + Math.round(L.filter(l => l[3] === k).reduce((s, l) => s + tl(l), 0) * k) / 100, 0) * 100) / 100;
const TOT = Math.round((NET + IVA) * 100) / 100;
function via(nome) {
    const rows = L.map(l => `<tr><td>${l[0]}</td><td>${l[1]}</td><td>${l[2]}<br>Produto de Stock</td><td>IVA${l[3]}</td><td class="n">${eur(l[4])}</td><td class="n">${eur(l[5])} €</td><td class="n">${l[6].toFixed(2)}</td><td class="n">${eur(tl(l))} €</td></tr>`).join('');
    return `<div class="pg"><p><b>CÓPIA DE TESTE</b></p><h3>Fatura FT 2026/90001 - ${nome}</h3><p>Distribuidora Teste, Lda. · NIF: PT514000009</p>
    <table><tr><th>Data Emissão</th><th>Data Vencimento</th></tr><tr><td>30-09-2026</td><td>30-10-2026</td></tr></table>
    <table><tr><th>Código</th><th>Lotes/Séries</th><th>Designação</th><th>Imposto</th><th class="n">Qtd.</th><th class="n">Preço Unit.</th><th class="n">Desc.(%)</th><th class="n">Preço Total</th></tr>${rows}</table>
    <table style="width:40%;margin-left:60%"><tr><td>Subtotal</td><td class="n">${eur(NET)} €</td></tr><tr><td>Impostos</td><td class="n">${eur(IVA)} €</td></tr><tr><td>Total</td><td class="n">${eur(TOT)} €</td></tr></table></div>`;
}
const HTML = `<style>${css}</style>${via('Original')}${via('Duplicado')}`;

const browser = await chromium.launch();
const g = await browser.newPage(); await g.setContent(HTML); const PDF = (await g.pdf({ format: 'A4' })).toString('base64'); await g.close();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_fatura_ia', '0'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
await page.evaluate(b64 => {
    document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); currentPlan = 'pro';
    window.dsConfirmar = async () => true; window.alert = () => {};
    window.__file = (nome = 'FT 2026-90001.pdf') => { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new File([u8], nome, { type: 'application/pdf' }); };
    appState.suppliers = [{ id: 'sup_t', name: 'Distribuidora Teste, Lda.', nif: '514000009' }];
    appState.inventory = [
        { id: 'i_cuvee', name: 'Vinhos Teste Cuvee Extra Dry Distribuidora', unit: 'un', stock: 3, supplierId: 'sup_t', price: 3.85, priceQty: 1, priceDate: '2026-09-01' },
        { id: 'i_char', name: 'Cantina Teste Charisma Trebbiano DOP 0.75L Distribuidora', unit: 'un', stock: 2, supplierId: 'sup_t' },
        { id: 'i_peroni', name: 'Peroni Nastro Azzurro 33cl Distribuidora', unit: 'un', stock: 10, supplierId: 'sup_t' },
        { id: 'i_errado', name: 'Bellavista Alma Grande Cuvee 75cl', unit: 'un', stock: 0, supplierId: 'sup_t' },
        { id: 'i_amora', name: 'MC AMORA I 125g', unit: 'un', stock: 1, supplierId: 'outro' },
    ];
    appState.purchases = [{ id: 'cmp_t', number: 'FT 2026/90001', date: '2026-09-30', due: '2026-10-30', total: 0, net: 0, iva: 0, paid: true, pagoProva: '', pagoInferido: true, addStock: false, supplierId: 'sup_t', supplier: { name: 'Distribuidora Teste, Lda.', nif: 'PT514000009' },
        lines: [{ desc: 'Bellavista Alma Grande Cuvee 75cl', qty: 2, net: 51.87, gross: 63.8, iva: 23, itemId: 'i_errado', stocked: false }, { desc: 'Bolla (total)', qty: 1, net: 20, gross: 24.6, iva: 23, itemId: '', stocked: false }] }];
    appState.purchaseAliases = {}; appState.purchaseCodes = {};
}, PDF);
await page.evaluate(([n, t]) => { const p = appState.purchases[0]; p.net = n; p.total = t; p.iva = Math.round((t - n) * 100) / 100; }, [NET, TOT]);

// 1. leitura do PDF: só a via Original, IVA por linha, ofertas e códigos
const l1 = await page.evaluate(async () => { const f = dsMontarFatura(await dsLerPdfRapido(__file())); return { n: f.linhas.length, soma: Math.round(f.linhas.reduce((a, x) => a + x.total_linha, 0) * 100) / 100, ivas: f.linhas.map(x => x.iva_pct), ofertas: f.linhas.filter(x => x._oferta).length, cod: f.linhas.map(x => x.codigo), net: f.totais.sem_iva, total: f.totais.total, desc: f.linhas.map(x => x.descricao) }; });
testar('PDF com Original e Duplicado: lê só uma via (' + L.length + ' linhas)', l1.n === L.length, l1.n);
testar('linhas somam o "Subtotal" do documento (sem IVA)', Math.abs(l1.soma - NET) < 0.01 && Math.abs(l1.net - NET) < 0.01 && Math.abs(l1.total - TOT) < 0.01, [l1.soma, NET, l1.net]);
testar('IVA de cada linha lido da coluna "IVA13"/"IVA6"', JSON.stringify(l1.ivas) === JSON.stringify(L.map(l => l[3])), l1.ivas);
testar('linhas com desconto 100% ficam (oferta), com o código', l1.ofertas === 2 && l1.cod.includes('LATRBB306') && l1.cod.includes('101.04.004'), [l1.ofertas, l1.cod]);
testar('"Produto de Stock" e o lote não entram no nome', l1.desc.every(d => !/Produto de Stock|^\d{2}-\d{2}-\d{4}/.test(d)), l1.desc);

// 2. editar fatura → reler: mostra só exceções, não cria outra fatura
const r2 = await page.evaluate(async () => {
    dsFatEditar('cmp_t'); await new Promise(o => setTimeout(o, 100));
    const botao = !!document.querySelector('[data-rl-btn]');
    await dsReler('cmp_t', __file()); await new Promise(o => setTimeout(o, 200));
    const resumo = [...document.querySelectorAll('#rl-body > div:first-child p')].map(p => p.innerText.trim());
    const exc = [...document.querySelectorAll('#rl-body select[data-rl]')].map(s => s.closest('div.grid').querySelector('div').innerText.replace(/\s+/g, ' ') + ' → ' + s.options[s.selectedIndex].text);
    return { botao, resumo, exc };
});
testar('"Editar fatura" tem o botão "Reler PDF e corrigir linhas desta fatura"', r2.botao);
testar('resumo: mesma fatura, soma = documento, total e pagamento não mudam', /Mesma fatura/.test(r2.resumo.join('|')) && /= documento/.test(r2.resumo.join('|')) && /não mudam/.test(r2.resumo.join('|')), r2.resumo);
testar('só as exceções aparecem para rever (não as ' + L.length + ' linhas)', r2.exc.length > 0 && r2.exc.length < L.length, r2.exc.length);
testar('Peroni ZERO não liga à Peroni normal', r2.exc.some(x => /ZERO/.test(x) && /Criar insumo/.test(x)), r2.exc.filter(x => /ZERO/.test(x)));
testar('"Ramoro"/"Amora": nomes parecidos de outro fornecedor não ligam sozinhos', !r2.exc.some(x => /MC AMORA/.test(x)), r2.exc);

// 3. aplicar: linhas substituídas, insumos criados e pesquisáveis, stock e total intactos, histórico
const r3 = await page.evaluate(async () => {
    const stock0 = JSON.stringify(appState.inventory.map(i => [i.id, i.stock])), n0 = appState.purchases.length;
    dsRelerAplicar(); await new Promise(o => setTimeout(o, 200));
    const p = appState.purchases[0];
    const stock1 = JSON.stringify(appState.inventory.filter(i => stock0.includes('"' + i.id + '"')).map(i => [i.id, i.stock]));
    switchTab('inventory'); const nao = [];
    for (const l of p.lines) { const it = appState.inventory.find(i => i.id === l.itemId); if (!it) { nao.push(l.desc); continue; } document.getElementById('inv-search').value = it.name.split(' ').slice(0, 3).join(' '); invSearchApply(); if (![...document.querySelectorAll('#inventory-grouped-container tbody tr')].some(tr => tr.style.display !== 'none' && tr.innerText.includes(it.name))) nao.push(it.name); }
    const h = p.hist[p.hist.length - 1];
    return { n: p.lines.length, compras: appState.purchases.length - n0, stockIgual: stock0 === stock1, total: p.total, paid: p.paid, inf: p.pagoInferido, prova: p.pagoProva, nao, hist: h.acao, antes: h.antes.lines.length, cuvee: p.lines[0].itemId, novos: appState.inventory.filter(i => i.stock === 0 && !['i_errado'].includes(i.id)).length, peroni: appState.inventory.find(i => i.id === 'i_peroni').price };
});
testar('linhas substituídas pelas do PDF, sem criar outra fatura', r3.n === L.length && r3.compras === 0, r3);
testar('stock não mexe (nem nos insumos ligados)', r3.stockIgual, r3);
testar('total e pagamento ficam iguais (paga, por confirmar)', Math.abs(r3.total - TOT) < 0.001 && r3.paid && r3.inf && !r3.prova, r3);
testar('cada linha tem insumo e aparece na pesquisa do Stock', r3.nao.length === 0, r3.nao);
testar('histórico guarda as linhas antigas', r3.hist === 'relida do PDF' && r3.antes === 2, r3);
testar('liga ao insumo já existente do fornecedor', r3.cuvee === 'i_cuvee', r3.cuvee);

// 4. PDF de outra fatura: recusa
const r4 = await page.evaluate(async () => { appState.purchases[0].number = 'FT 2026/90002'; await dsReler('cmp_t', __file()); await new Promise(o => setTimeout(o, 200)); const t = document.getElementById('rl-body').innerText; dsRelerFechar(); appState.purchases[0].number = 'FT 2026/90001'; return t; });
testar('PDF com outro número: não substitui nada', /não substituí nada/i.test(r4), r4.slice(0, 120));

// 5. "Registar compra" com o mesmo PDF: avisa que já existe e oferece corrigir a registada
const r5 = await page.evaluate(async () => {
    openPurchase(); await purchaseFromPdf({ files: [__file()], value: '' });
    for (let i = 0; i < 30 && !document.getElementById('rl-dup'); i++) await new Promise(o => setTimeout(o, 50));
    const t = (document.getElementById('rl-dup') || {}).innerText || ''; closePurchase(); return t;
});
testar('"Registar compra" com uma fatura já registada oferece corrigir a existente', /já está registada/.test(r5) && /Corrigir as linhas/.test(r5), r5.slice(0, 140));

await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
