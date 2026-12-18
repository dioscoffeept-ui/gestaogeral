// Testes do "Adicionar fatura" rápido (18/12/2026). Correm a app real num navegador, sem rede.
// As faturas são cópias de teste geradas aqui (com o formato dos fornecedores), marcadas "CÓPIA DE TESTE".
// Uso: node tests/fatura-rapida.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

// ---------- documentos de teste
const eur = v => v.toFixed(2).replace('.', ',');
const css = `body{font-family:Arial;font-size:10px;margin:28px} table{border-collapse:collapse;width:100%;margin-top:10px} th,td{padding:3px 5px;text-align:left} th{white-space:nowrap} td.n,th.n{text-align:right}`;
function emporio({ numero, data, venc, linhas, tipo = 'Fatura', titulo = '', extra = '', totalDoc }) {
    let net = 0; const ivas = {};
    const tr = linhas.map(([cod, d, q, p, dp, iva]) => { const t = Math.round(q * p * (1 - dp / 100) * 100) / 100; net += t; ivas[iva] = (ivas[iva] || 0) + t; return `<tr><td>${cod}</td><td>${d}</td><td class="n">${q}</td><td>UN</td><td class="n">${eur(p)}</td><td class="n">${dp}%</td><td class="n">${iva}%</td><td class="n">${eur(t)}</td></tr>`; }).join('');
    const iva = Object.entries(ivas).reduce((a, [k, b]) => a + Math.round(b * k) / 100, 0);
    const tot = totalDoc ?? Math.round((net + iva) * 100) / 100;
    return { tot, html: `<style>${css}</style><p><b>CÓPIA DE TESTE</b></p><h3>Emporio Teste, Lda.</h3><p>NIF: 514000001</p><h3>${tipo} ${numero} ${titulo}</h3>${extra}
    <table><tr><th>Data</th><th>Data de Vencimento</th></tr><tr><td>${data.split('-').reverse().join('/')}</td><td>${venc ? venc.split('-').reverse().join('/') : ''}</td></tr></table>
    <table><tr><th>Artigo</th><th>Descrição</th><th class="n">Qtd.</th><th>Un.</th><th class="n">Preço Unitário</th><th class="n">Desc.</th><th class="n">IVA</th><th class="n">Total</th></tr>${tr}</table>
    <table style="width:40%;margin-left:60%"><tr><td>Total s/IVA</td><td class="n">${eur(net)} €</td></tr><tr><td>IVA</td><td class="n">${eur(iva)} €</td></tr><tr><td>Total</td><td class="n">${eur(tot)} €</td></tr></table>` };
}
function padaria({ numero, data, linhas, entrega, fr }) {
    let tot = 0; const rows = [];
    linhas.forEach(([d, q, p]) => { const t = Math.round(q * p * 100) / 100; tot += t; rows.push(`<tr><td>${d}</td><td class="n">${q}</td><td class="n">${eur(p)}</td><td class="n">6%</td><td class="n">${eur(t)}</td></tr>`); });
    if (entrega) { tot += entrega; rows.push(`<tr><td>Custo de entrega</td><td class="n">1</td><td class="n">${eur(entrega)}</td><td class="n">23%</td><td class="n">${eur(entrega)}</td></tr>`); }
    tot = Math.round(tot * 100) / 100;
    return { tot, html: `<style>${css}</style><p><b>CÓPIA DE TESTE</b></p><h3>Padaria Teste, Lda</h3><p>NIF: 515000002</p><h3>${fr ? 'Fatura-Recibo' : 'Fatura'} ${numero}</h3><p>Data de emissão: ${data.split('-').reverse().join('-')}</p>
    <table><tr><th>Descrição</th><th class="n">Quantidade</th><th class="n">Preço Unit. c/IVA</th><th class="n">Taxa IVA</th><th class="n">Total c/IVA</th></tr>${rows.join('')}</table>
    <table style="width:40%;margin-left:60%"><tr><td>Total a pagar</td><td class="n">${eur(tot)} €</td></tr></table>` };
}
const recibo = { html: `<style>${css}</style><p><b>CÓPIA DE TESTE</b></p><h3>Emporio Teste, Lda.</h3><p>NIF: 514000001</p><h3>RECIBO REC 2026/901</h3><p>Emitido em 2026-12-20</p>
    <table><tr><th>Tipo Documento</th><th>Número</th><th>Total Original</th><th>Foi Liquidado</th></tr><tr><td>Fatura</td><td>FT 2026/13442</td><td>226,38 EUR</td><td>226,38 EUR</td></tr></table><p>TOTAL DO RECIBO (EUR) 226,38 EUR</p><p>Este documento não serve de fatura.</p>` };
const EMP = [['MB125', 'Mozzarella Bufala DOP 125g', 24, 1.90, 8, 6], ['GP1K', 'Queijo Grana Padano 1Kg', 2, 18.00, 15, 6], ['PEN500', 'Penne Rigate 500g', 12, 3.10, 10, 6], ['PC100', 'Prosciutto Crudo 100g', 3, 4.05, 5, 23], ['LUSO', 'Agua Luso PET 33cl 24un', 1, 6.24, 0, 13]];
const DOCS = {
    emporio: emporio({ numero: 'FT 2026/13442', data: '2026-12-07', venc: '2027-01-06', linhas: EMP }),
    segundaVia: emporio({ numero: 'FT 2026/13442', data: '2026-12-07', venc: '2027-01-06', linhas: EMP, titulo: '(2.ª via)' }),
    antiga: emporio({ numero: 'FT 2026/10857', data: '2026-10-01', venc: '2026-10-31', linhas: [['BAGC', 'Espumante Cuvee 75cl', 6, 35.00, 0, 13]] }),
    arred: emporio({ numero: 'FT 2026/11000', data: '2026-12-10', venc: '2027-01-09', linhas: [['MB125', 'Mozzarella Bufala DOP 125g', 7, 1.93, 0, 6], ['PC100', 'Prosciutto Crudo 100g', 3, 4.05, 5, 23]], totalDoc: 28.52 }),
    nc: emporio({ numero: 'NC 2026/55', data: '2026-12-09', venc: '', linhas: [['MB125', 'Mozzarella Bufala DOP 125g', 4, 1.90, 8, 6]], tipo: 'Nota de Crédito', extra: '<p>Anulação da factura: FT 2026/13442</p>' }),
    padaria: padaria({ numero: 'FA 2R0TA261/7257', data: '2026-12-16', linhas: [['Pão Trigão 1000 gr', 1, 4.35], ['Brioche Forma (FATIADO)', 1, 4.89], ['Croissant', 12, 1.80]], entrega: 4.92 }),
    fr: padaria({ numero: 'FR 2R0TA261/9999', data: '2026-12-15', linhas: [['Croissant', 10, 1.80], ['Bagel', 10, 0.80]], fr: true }),
    recibo,
};

const browser = await chromium.launch();
const gerador = await browser.newPage();
const pdfs = {};
for (const [k, d] of Object.entries(DOCS)) { await gerador.setContent(d.html); pdfs[k] = (await gerador.pdf({ format: 'A4' })).toString('base64'); }
await gerador.close();

const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_fatura_ia', '0'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
await page.evaluate(pdfs => {
    document.getElementById('auth-screen').style.display = 'none';
    currentPlan = 'pro';
    window.__perg = []; window.__resp = true;
    window.dsConfirmar = async m => { window.__perg.push(String(m)); return window.__resp; };
    window.alert = m => { window.__perg.push('ALERTA ' + String(m)); };
    window.__pdfs = pdfs;
    window.__file = k => { const bin = atob(pdfs[k]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new File([u8], k + '.pdf', { type: 'application/pdf' }); };
    window.__ler = async k => { window.__perg = []; openPurchase(); await purchaseFromPdf({ files: [__file(k)], value: '' }); for (let i = 0; i < 20 && !purchaseRows.length; i++) await new Promise(o => setTimeout(o, 50)); };
    window.__guardar = async () => { const n0 = appState.purchases.length; document.getElementById('purchase-save-btn').click(); for (let i = 0; i < 40 && appState.purchases.length === n0; i++) await new Promise(o => setTimeout(o, 50)); await new Promise(o => setTimeout(o, 120)); return appState.purchases.length > n0 ? appState.purchases[0] : null; };
    appState.inventory = []; appState.suppliers = []; appState.purchases = [];
}, pdfs);

// 1. fatura conhecida: lida pelas colunas e guardada com 1 clique, sem perguntas
const r1 = await page.evaluate(async () => {
    await __ler('emporio');
    const g = id => document.getElementById(id).value;
    const cab = { forn: g('ps-name'), n: g('purchase-number'), d: g('purchase-date'), v: g('purchase-due'), ex: dsFatExcecoes() };
    const p = await __guardar();
    return { cab, perg: __perg, p: p && { total: p.total, linhas: p.lines.length, ligadas: p.lines.filter(l => l.itemId).length, paid: p.paid, tempo: !!p.tempo } };
});
testar('lê fornecedor, número, data e vencimento do PDF', r1.cab.forn.includes('Emporio') && r1.cab.n === 'FT 2026/13442' && r1.cab.d === '2026-12-07' && r1.cab.v === '2027-01-06', r1.cab);
testar('fatura certa: nada para rever', r1.cab.ex.length === 0, r1.cab.ex);
testar('guarda com 1 clique, sem perguntas nem alertas', r1.p && r1.perg.length === 0, r1.perg);
testar('total guardado igual ao documento (' + DOCS.emporio.tot + ' €)', r1.p && r1.p.total === DOCS.emporio.tot, r1.p);
testar('todas as linhas ficam ligadas a insumos (sem pedir categoria)', r1.p && r1.p.ligadas === r1.p.linhas && r1.p.linhas === 5, r1.p);
testar('fica "Por pagar" sem prova e com o tempo medido', r1.p && r1.p.paid === false && r1.p.tempo, r1.p);

// 2. 2.ª via da mesma fatura: aviso de duplicado antes de somar ao stock
const r2 = await page.evaluate(async () => {
    window.__resp = false;
    await __ler('segundaVia');
    const ex = dsFatExcecoes();
    const p = await __guardar();
    window.__resp = true;
    return { ex, guardou: !!p, perg: __perg.filter(m => /mesma fatura|duplicad/i.test(m)).length, compras: appState.purchases.length };
});
testar('2.ª via: aparece "duplicado provável" na revisão', r2.ex.includes('dup'), r2);
testar('2.ª via: pergunta antes de guardar e não guarda se disser que não', r2.perg === 1 && !r2.guardou && r2.compras === 1, r2);
await page.evaluate(() => closePurchase());

// 3. padaria com custo de entrega e preços com IVA
const r3 = await page.evaluate(async () => {
    await __ler('padaria');
    const entrega = purchaseRows.find(r => /entrega/i.test(r.desc));
    const p = await __guardar();
    return { entrega: entrega && { portes: !!entrega.portes, item: entrega.itemId }, p: p && { total: p.total, linhas: p.lines.length, entrega: p.lines.some(l => /entrega/i.test(l.desc) && !l.itemId) } };
});
testar('linha de entrega não se perde e não vira insumo', r3.entrega && r3.entrega.portes && !r3.entrega.item && r3.p && r3.p.entrega, r3);
testar('padaria: total com entrega igual ao documento (' + DOCS.padaria.tot + ' €)', r3.p && r3.p.total === DOCS.padaria.tot && r3.p.linhas === 4, r3.p);

// 4. fatura-recibo = paga com prova
const r4 = await page.evaluate(async () => { await __ler('fr'); const est = document.getElementById('purchase-paid').value; const p = await __guardar(); return { est, paid: p && p.paid, prova: p && p.pagoProva, estado: p && dsEstadoPag(p) }; });
testar('fatura-recibo fica "Paga, com prova: fatura-recibo"', r4.est === 'prova' && r4.paid && r4.prova === 'fatura-recibo' && r4.estado === 'prova', r4);

// 5. fatura antiga: cria o insumo com custo, sem somar ao stock de hoje
const r5 = await page.evaluate(async () => {
    await __ler('antiga');
    const soma = document.getElementById('purchase-addstock').checked;
    const p = await __guardar();
    const it = p && appState.inventory.find(i => i.id === p.lines[0].itemId);
    return { soma, antiga: p && p.antiga, it: it && { nome: it.name, stock: it.stock, unit: it.unit, price: it.price } };
});
testar('fatura antiga: não soma ao stock atual', r5.soma === false && r5.antiga, r5);
testar('fatura antiga: o insumo fica criado com unidade e custo (stock 0)', r5.it && r5.it.stock === 0 && r5.it.unit && r5.it.price > 0, r5.it);

// 6. arredondamento: o documento manda (sem perguntar por 1 cêntimo)
const r6 = await page.evaluate(async () => { await __ler('arred'); const t = purchaseTotals(); const p = await __guardar(); return { linhas: Math.round(t.gross * 100) / 100, total: p && p.total, arr: p && p.arredondamento, perg: __perg.length }; });
testar('diferença de cêntimos: guarda o total do documento e regista a diferença', r6.total === 28.52 && Math.abs(r6.linhas - 28.52) > 0 && Math.abs(r6.linhas - 28.52) <= 0.05 && r6.arr && r6.perg === 0, r6);

// 7. nota de crédito ligada à fatura
const r7 = await page.evaluate(async () => { await __ler('nc'); const p = await __guardar(); return { total: p && p.total, credito: p && p.credito, anula: p && p.anula }; });
testar('nota de crédito: valor negativo e ligada à fatura que anula', r7.total < 0 && r7.credito && r7.anula === 'FT 2026/13442', r7);

// 8. recibo: marca a fatura como paga com prova, não cria compra
const r8 = await page.evaluate(async () => {
    const n0 = appState.purchases.length;
    await __ler('recibo');
    await new Promise(o => setTimeout(o, 200));
    const f = appState.purchases.find(p => p.number === 'FT 2026/13442');
    return { novas: appState.purchases.length - n0, paid: f.paid, prova: f.pagoProva, hist: (f.hist || []).map(h => h.acao) };
});
testar('recibo: não cria compra nova', r8.novas === 0, r8);
testar('recibo: a fatura fica "Paga, com prova: recibo" com histórico', r8.paid && r8.prova === 'recibo' && r8.hist.includes('pagamento'), r8);

// 9. editar a fatura sem apagar: vencimento e estado, com histórico
const r9 = await page.evaluate(async () => {
    const p = appState.purchases.find(x => x.number === 'FA 2R0TA261/7257');
    dsFatEditar(p.id);
    document.getElementById('fe-venc').value = '2026-12-26';
    document.getElementById('fe-est').value = 'inferida';
    dsFatGuardar(p.id);
    return { due: p.due, paid: p.paid, est: dsEstadoPag(p), hist: p.hist.length, campos: p.hist[p.hist.length - 1].campos, total: p.total };
});
testar('editar fatura: muda vencimento e estado sem apagar', r9.due === '2026-12-26' && r9.est === 'inferida' && r9.total === DOCS.padaria.tot, r9);
testar('editar fatura: a correção fica no histórico', r9.hist === 2 && r9.campos.includes('due'), r9);

// 10. lote: vários PDFs de uma vez, guardar abre a próxima
const r10 = await page.evaluate(async () => {
    appState.purchases = appState.purchases.filter(p => !['FT 2026/10857', 'FT 2026/11000'].includes(p.number));
    openPurchase();
    await dsLoteJuntar([__file('antiga'), __file('arred')]);
    const n1 = purchaseRows.length, num1 = document.getElementById('purchase-number').value;
    await __guardar(); await new Promise(o => setTimeout(o, 200));
    const num2 = document.getElementById('purchase-number').value, aberto = !document.getElementById('purchase-modal').classList.contains('hidden');
    await __guardar();
    return { n1, num1, num2, aberto, lote: document.getElementById('fr-lote') ? document.getElementById('fr-lote').innerText.replace(/\s+/g, ' ').slice(0, 120) : '' };
});
testar('lote: abre a 1.ª fatura lida', r10.n1 > 0 && /FT 2026\/1(0857|1000)/.test(r10.num1), r10);
testar('lote: ao guardar abre logo a seguinte', r10.aberto && r10.num2 !== r10.num1 && /FT 2026\/1(0857|1000)/.test(r10.num2), r10);
testar('lote: mostra o progresso (2 de 2 lidas, 2 guardadas)', /2 de 2 lidas · 2 guardadas/.test(r10.lote), r10.lote);

// 10b. duplicado mesmo com o NIF da ficha do fornecedor errado (caso real da Makro, 18/12)
const r10b = await page.evaluate(() => {
    const p = appState.purchases.find(x => x.number === 'FT 2026/13442');
    const d = dsDuplicadoProvavel({ nif: '999999990', nome: p.supplier.name, numero: 'FT 2026/13442', total: 1, data: '' });
    const d2 = dsDuplicadoProvavel({ nif: '999999990', nome: 'Outro', numero: 'FAC 09053202601/022260', total: 1, data: '' });
    appState.purchases.push({ id: 'mk', number: 'FAC 09053202601/022260', date: '2026-12-16', total: 378.75, supplier: { name: 'Makro', nif: '502030712' }, lines: [] });
    const d3 = dsDuplicadoProvavel({ nif: '500145415', nome: 'Makro', numero: 'FAC 09053202601/022260', total: 378.75, data: '2026-12-16' });
    appState.purchases = appState.purchases.filter(x => x.id !== 'mk');
    return { d: !!d, d3: !!d3 };
});
testar('duplicado apanhado mesmo com NIF diferente na ficha do fornecedor', r10b.d && r10b.d3, r10b);

// 11. avisos fortes de unidade (milho a 3.533 €/kg, 0,5 g)
const r11 = await page.evaluate(() => {
    const it = { id: 'x_milho', name: 'Milho T', unit: 'kg', stock: 0, category: 'Outros' }; appState.inventory.push(it);
    const a = dsAvisoLinha({ desc: 'MILHO ESPIGA 900G', itemId: 'x_milho', sure: true, qty: 0.001, total: 3.53, iva: 6 });
    const it2 = { id: 'x_sal', name: 'Sal T', unit: 'g', stock: 0, category: 'Outros' }; appState.inventory.push(it2);
    const b = dsAvisoLinha({ desc: 'SAL', itemId: 'x_sal', sure: true, qty: 0.5, total: 1, iva: 6 });
    return { a, b };
});
testar('aviso forte: custo absurdo por kg', /€\/kg/.test(r11.a), r11);
testar('aviso forte: quantidade de 0,5 g', /quase nada/.test(r11.b), r11);

// 12. pesquisa no Stock encontra os insumos das faturas, com unidade e custo
const r12 = await page.evaluate(() => {
    switchTab('inventory'); renderInventory();
    const out = {};
    for (const q of ['croissant', 'pão', 'brioche', 'mozzarella', 'queijo', 'água luso']) {
        const el = document.getElementById('inv-search'); el.value = q; invSearchApply();
        const vis = [...document.querySelectorAll('#inventory-grouped-container tbody tr')].filter(tr => tr.style.display !== 'none' && tr.querySelector('button[onclick^="editInventoryItem"]'));
        const ids = vis.map(tr => (tr.querySelector('button[onclick^="editInventoryItem"]').getAttribute('onclick').match(/'([^']+)'/) || [])[1]);
        const its = ids.map(id => appState.inventory.find(i => i.id === id)).filter(Boolean);
        out[q] = its.length && its.every(i => i.unit) && its.some(i => i.price > 0) ? its.length : 0;
    }
    return out;
});
testar('pesquisa no Stock: croissant, pão, brioche, mozzarella, queijo e Água Luso têm insumo com unidade e custo', Object.values(r12).every(n => n > 0), r12);

await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
