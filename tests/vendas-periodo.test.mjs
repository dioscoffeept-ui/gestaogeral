// Testes das "Vendas do período" (SAF-T de vários meses), 18/12/2026. Sem rede; SAF-T de teste gerado aqui.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

// SAF-T de teste: [n, data, tipo, estado, [[produto, qtd, preço s/IVA, iva]]]
function saft(inicio, fim, docs) {
    let credit = 0, debit = 0, n = 0;
    const inv = docs.map(([no, data, tipo, est, linhas]) => {
        let net = 0, tax = 0;
        const ls = linhas.map(([p, q, pr, iva], i) => { const v = Math.round(q * pr * 100) / 100; net += v; tax += v * iva / 100; const campo = tipo === 'NC' ? 'DebitAmount' : 'CreditAmount';
            if (est !== 'A') { if (tipo === 'NC') debit += v; else credit += v; }
            return `<Line><LineNumber>${i + 1}</LineNumber><ProductDescription>${p}</ProductDescription><Quantity>${q}</Quantity><UnitPrice>${pr}</UnitPrice><${campo}>${v.toFixed(2)}</${campo}><Tax><TaxPercentage>${iva}</TaxPercentage></Tax></Line>`; }).join('');
        n++;
        return `<Invoice><InvoiceNo>${no}</InvoiceNo><DocumentStatus><InvoiceStatus>${est}</InvoiceStatus></DocumentStatus><InvoiceDate>${data}</InvoiceDate><InvoiceType>${tipo}</InvoiceType>${ls}<DocumentTotals><TaxPayable>${tax.toFixed(2)}</TaxPayable><NetTotal>${net.toFixed(2)}</NetTotal><GrossTotal>${(net + tax).toFixed(2)}</GrossTotal></DocumentTotals></Invoice>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><AuditFile xmlns="urn:OECD:StandardAuditFile-Tax:PT_1.04_01"><Header><TaxRegistrationNumber>519380479</TaxRegistrationNumber><CompanyName>TESTE</CompanyName><StartDate>${inicio}</StartDate><EndDate>${fim}</EndDate><ProductID>TESTE/POS</ProductID></Header><SourceDocuments><SalesInvoices><NumberOfEntries>${n}</NumberOfEntries><TotalDebit>${debit.toFixed(2)}</TotalDebit><TotalCredit>${credit.toFixed(2)}</TotalCredit>${inv}</SalesInvoices></SourceDocuments></AuditFile>`;
}
const OUT = saft('2026-10-01', '2026-10-31', [
    ['FS A/1', '2026-10-05', 'FS', 'N', [['Avocado Toast', 2, 8.5, 13], ['Latte', 2, 3, 23]]],
    ['FS A/2', '2026-10-05', 'FS', 'N', [['Latte', 1, 3, 23]]],
    ['FS A/3', '2026-10-06', 'FS', 'A', [['Latte', 5, 3, 23]]],               // anulado: não conta
    ['FS A/4', '2026-10-20', 'FS', 'N', [['Croissant Simples', 3, 2.2, 13]]],
]);
const NOV = saft('2026-11-01', '2026-11-30', [
    ['FS A/5', '2026-11-02', 'FS', 'N', [['Avocado Toast', 1, 8.5, 13], ['Produto Desconhecido', 1, 4, 23]]],
    ['NC A/1', '2026-11-03', 'NC', 'N', [['Latte', 1, 3, 23]]],
]);

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
const r = await page.evaluate(async ({ OUT, NOV }) => {
    document.getElementById('auth-screen').style.display = 'none';
    currentPlan = 'pro'; window.alert = () => {}; window.dsToast = () => {};
    const cat = (appState.inventoryCategories || ['Geral'])[0];
    appState.inventory = [
        { id: 'v_pao', name: 'Pão T', unit: 'un', stock: 50, price: 4, priceQty: 10, iva: 6, category: cat },
        { id: 'v_aba', name: 'Abacate T', unit: 'g', stock: 1000, price: 5, priceQty: 1000, iva: 6, category: cat },
        { id: 'v_cafe', name: 'Café T', unit: 'g', stock: 1000, price: 20, priceQty: 1000, iva: 6, category: cat },
        { id: 'v_leite', name: 'Leite T', unit: 'ml', stock: 5000, price: 1, priceQty: 1000, iva: 6, category: cat },
    ];
    appState.recipes = [
        { id: 'r_avo', name: 'Avocado Toast', type: 'KITCHEN', pvp: 9.6, ingredients: [{ name: 'Pão T', unit: 'un', quantity: 1 }, { name: 'Abacate T', unit: 'g', quantity: 80 }] },
        { id: 'r_latte', name: 'Latte', type: 'BAR', pvp: 3.69, ingredients: [{ name: 'Café T', unit: 'g', quantity: 18 }, { name: 'Leite T', unit: 'ml', quantity: 200 }] },
    ];
    appState.purchases = [{ id: 'c1', date: '2026-10-02', net: 30, total: 31.8, lines: [{ itemId: 'v_aba', qty: 1000, net: 5 }, { itemId: 'v_pao', qty: 10, net: 4 }] }];
    appState.salesHistory = []; appState.salesAliases = {}; delete appState.vendasPeriodo;
    const stock0 = appState.inventory.map(i => i.stock).join(',');
    const f = (t, n) => new File([t], n, { type: 'text/xml' });
    const a = await dsVpFicheiros([f(OUT, 'saft-2026-10.xml'), f(NOV, 'saft-2026-11.xml')]);
    const b = await dsVpFicheiros([f(OUT, 'saft-2026-10-outra-vez.xml')]);       // o mesmo mês outra vez
    const V = appState.vendasPeriodo;
    const A = dsVpAnalisar('', '');
    const croissantLigar = (() => { dsVpLigar('Croissant Simples', '__ignore__'); return dsVpAnalisar('', '').linhas.filter(l => !l.lig).map(l => l.nome); })();
    return { a, b, dias: Object.keys(V.dias).sort(), liquido: A.P.liquido, docs: A.P.docs, porMes: A.P.porMes,
        consumo: A.consumo.moves, cruzAba: A.cruz.find(x => x.id === 'v_aba'), stock1: appState.inventory.map(i => i.stock).join(','), stock0, porLigar: croissantLigar,
        caixa: !!document.getElementById('vp-box') && document.getElementById('vp-box').innerText.includes('Conferência com a fonte') };
}, { OUT, NOV });
testar('lê os 2 meses e cada ficheiro bate com os totais do próprio SAF-T', r.a.length === 2 && r.a.every(x => x.bate), r.a);
testar('o anulado não conta (out: 3 documentos válidos)', r.a[0].novos === 3 && r.a[0].anulados === 1, r.a[0]);
testar('o mesmo ficheiro outra vez não duplica nada', r.b[0].novos === 0 && r.b[0].repetidos === 3, r.b[0]);
testar('vendas por dia: 5/10, 20/10, 2/11 e 3/11', JSON.stringify(r.dias) === JSON.stringify(['2026-10-05', '2026-10-20', '2026-11-02', '2026-11-03']), r.dias);
// out: 17+6+3+6,6 = 32,6 ; nov: 8,5+4−3 = 9,5 → 42,1
testar('total sem IVA do período (42,10 €) com a nota de crédito a abater', r.liquido === 42.1 && r.docs === 5, { l: r.liquido, d: r.docs });
testar('reconciliação por mês', r.porMes['2026-10'] && r.porMes['2026-10'].liquido === 32.6 && r.porMes['2026-11'].liquido === 9.5, r.porMes);
testar('consumo teórico pelas fichas (3 avocado toasts = 240 g de abacate; 2 lattes = 36 g de café)', Math.abs(r.consumo.v_aba - 240) < 1e-6 && Math.abs(r.consumo.v_cafe - 36) < 1e-6, r.consumo);
testar('compras × consumo: abacate comprado 1000 g, gasto 240 g', r.cruzAba && r.cruzAba.comprado === 1000 && Math.abs(r.cruzAba.dif - 760) < 1e-6, r.cruzAba);
testar('não mexe no stock', r.stock0 === r.stock1, r);
testar('produtos por ligar aparecem e a ligação fica guardada', JSON.stringify(r.porLigar) === JSON.stringify(['Produto Desconhecido']), r.porLigar);
testar('a caixa mostra a conferência com a fonte', r.caixa);
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
