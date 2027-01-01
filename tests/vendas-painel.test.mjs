// Parte 4 (01/01/2027): painel de vendas. Vendido = SAF-T importado (provado); lucro/margem = estimativa das fichas, à parte.
// Dia/semana/mês/ano, melhores e piores dias e turnos, ticket médio, produtos, equipa nesse dia/turno, comparação com o
// período anterior, vazio claro sem zeros. Sem rede; SAF-T e equipa de teste gerados aqui. Uso: node tests/vendas-painel.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

// SAF-T de teste com hora: [n, data, hora, tipo, estado, [[produto, qtd, preço s/IVA, iva]]]
function saft(inicio, fim, docs) {
    let credit = 0, debit = 0;
    const inv = docs.map(([no, data, hora, tipo, est, linhas]) => {
        let net = 0, tax = 0;
        const ls = linhas.map(([p, q, pr, iva], i) => { const v = Math.round(q * pr * 100) / 100; net += v; tax += v * iva / 100; const campo = tipo === 'NC' ? 'DebitAmount' : 'CreditAmount';
            if (est !== 'A') { if (tipo === 'NC') debit += v; else credit += v; }
            return `<Line><LineNumber>${i + 1}</LineNumber><ProductDescription>${p}</ProductDescription><Quantity>${q}</Quantity><UnitPrice>${pr}</UnitPrice><${campo}>${v.toFixed(2)}</${campo}><Tax><TaxPercentage>${iva}</TaxPercentage></Tax></Line>`; }).join('');
        return `<Invoice><InvoiceNo>${no}</InvoiceNo><DocumentStatus><InvoiceStatus>${est}</InvoiceStatus></DocumentStatus><InvoiceDate>${data}</InvoiceDate><InvoiceType>${tipo}</InvoiceType><SystemEntryDate>${data}T${hora}:10:00</SystemEntryDate>${ls}<DocumentTotals><TaxPayable>${tax.toFixed(2)}</TaxPayable><NetTotal>${net.toFixed(2)}</NetTotal><GrossTotal>${(net + tax).toFixed(2)}</GrossTotal></DocumentTotals></Invoice>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8"?><AuditFile xmlns="urn:OECD:StandardAuditFile-Tax:PT_1.04_01"><Header><TaxRegistrationNumber>519380479</TaxRegistrationNumber><CompanyName>TESTE</CompanyName><StartDate>${inicio}</StartDate><EndDate>${fim}</EndDate><ProductID>Teste</ProductID></Header><SourceDocuments><SalesInvoices><NumberOfEntries>${docs.length}</NumberOfEntries><TotalDebit>${debit.toFixed(2)}</TotalDebit><TotalCredit>${credit.toFixed(2)}</TotalCredit>${inv}</SalesInvoices></SourceDocuments></AuditFile>`;
}
const OUT = saft('2026-10-01', '2026-10-31', [
    ['FS A/1', '2026-10-09', '13', 'FS', 'N', [['Avocado Toast', 4, 8.5, 13], ['Latte', 4, 3, 23]]],
    ['FS A/2', '2026-10-10', '20', 'FS', 'N', [['Latte', 2, 3, 23]]],
]);
const NOV = saft('2026-11-01', '2026-11-30', [
    ['FS B/1', '2026-11-06', '13', 'FS', 'N', [['Avocado Toast', 2, 8.5, 13], ['Latte', 2, 3, 23]]],
    ['FS B/2', '2026-11-06', '20', 'FS', 'N', [['Avocado Toast', 4, 8.5, 13], ['Latte', 4, 3, 23]]],     // sexta ao jantar: o melhor turno
    ['FS B/3', '2026-11-07', '13', 'FS', 'N', [['Latte', 3, 3, 23]]],
    ['FS B/4', '2026-11-09', '20', 'FS', 'N', [['Avocado Toast', 1, 8.5, 13], ['Bolo de Cenoura', 2, 3.5, 13]]],
    ['FS B/5', '2026-11-10', '13', 'FS', 'N', [['Latte', 1, 3, 23]]],
    ['FS B/6', '2026-11-11', '14', 'FS', 'A', [['Latte', 9, 3, 23]]],       // anulado
    ['NC B/1', '2026-11-10', '15', 'NC', 'N', [['Latte', 1, 3, 23]]],
]);

const browser = await chromium.launch();
async function abrir(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(() => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        const cat = (appState.inventoryCategories || ['Geral'])[0];
        appState.inventory = [{ id: 'v_pao', name: 'Pão T', unit: 'un', stock: 50, price: 4, priceQty: 10, iva: 6, category: cat }, { id: 'v_aba', name: 'Abacate T', unit: 'g', stock: 1000, price: 5, priceQty: 1000, iva: 6, category: cat },
            { id: 'v_cafe', name: 'Café T', unit: 'g', stock: 1000, price: 20, priceQty: 1000, iva: 6, category: cat }, { id: 'v_leite', name: 'Leite T', unit: 'ml', stock: 5000, price: 1, priceQty: 1000, iva: 6, category: cat }];
        appState.recipes = [{ id: 'r_avo', name: 'Avocado Toast', type: 'KITCHEN', pvp: 9.6, ingredients: [{ name: 'Pão T', unit: 'un', quantity: 1 }, { name: 'Abacate T', unit: 'g', quantity: 80 }] },
            { id: 'r_latte', name: 'Latte', type: 'BAR', pvp: 3.69, ingredients: [{ name: 'Café T', unit: 'g', quantity: 18 }, { name: 'Leite T', unit: 'ml', quantity: 200 }] }];
        appState.purchases = []; appState.salesHistory = []; appState.salesAliases = {}; delete appState.vendasPeriodo;
        // equipa: Ana e Bruno almoço, Carla jantar; domingo folga
        const staff = [['a', 'Ana Silva'], ['b', 'Bruno Costa'], ['c', 'Carla Dias']].map(([id, nome]) => ({ id, nome, area: 'Sala', cor: '#983808', tipsModo: 'trabalha' }));
        const escala = {};
        for (let d = new Date(2026, 9, 1, 12); d <= new Date(2026, 10, 30, 12); d.setDate(d.getDate() + 1)) { const k = d.toISOString().slice(0, 10); escala[k] = {}; staff.forEach((s, i) => escala[k][s.id] = d.getDay() === 0 ? { folga: true } : { t: [i < 2 ? 'alm' : 'jan'] }); }
        appState.equipa = { staff, turnos: [{ id: 'alm', nome: 'Almoço', ini: '12:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '19:00', fim: '23:00' }], escala, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] };
        switchTab('sales');
    });
    await page.waitForTimeout(400);
    return page;
}

{
    const page = await abrir(1280, 900);
    testar('sem vendas importadas: vazio claro com botão para importar, sem números', await page.evaluate(() => { const b = document.getElementById('vpn-painel'); return !!b && !!b.querySelector('.vz') && !b.querySelector('.kp') && /Ainda sem vendas importadas/.test(b.textContent) && /Importar vendas/.test(b.textContent); }));
    // importar outubro e novembro
    await page.evaluate(async ({ OUT, NOV }) => { window.dsToast = () => {}; const f = (t, n) => new File([t], n, { type: 'text/xml' }); await dsVpFicheiros([f(OUT, 'saft-2026-10.xml'), f(NOV, 'saft-2026-11.xml')]); }, { OUT, NOV });
    await page.waitForTimeout(400);
    const antes = await page.evaluate(() => JSON.stringify({ v: appState.vendasPeriodo, st: appState.inventory.map(i => i.stock), e: appState.equipa }));
    testar('depois de importar, o painel aparece sozinho no mês da última venda (novembro 2026)', /Novembro 2026/.test(await page.textContent('#vpn-painel .nav b')) && await page.evaluate(() => !!document.querySelector('#vpn-painel .kp')));
    const esp = await page.evaluate(() => { const D = appState.vendasPeriodo.dias; let l = 0, b = 0, d = 0, nc = 0, lo = 0; Object.entries(D).forEach(([k, x]) => { if (k.startsWith('2026-11')) { l += x.liquido; b += x.bruto; d += x.docs; nc += x.nc || 0; } if (k.startsWith('2026-10')) lo += x.liquido; }); return { l: Math.round(l * 100) / 100, b: Math.round(b * 100) / 100, t: d - nc, lo }; });
    const A = await page.evaluate(() => vpnTeste.juntar(0));
    testar('Vendido = soma dos documentos do SAF-T de novembro (sem o anulado, com a nota de crédito)', Math.abs(A.liquido - esp.l) < 0.005 && esp.l === 93.5, [A.liquido, esp]);
    const kp = await page.evaluate(() => [...document.querySelectorAll('#vpn-painel .kp')][0].textContent.replace(/\s+/g, ' '));
    testar('KPIs: sem IVA, com IVA, ticket médio, por dia, comparação com outubro', /Vendas sem IVA/.test(kp) && /Com IVA/.test(kp) && /Ticket médio/.test(kp) && /vs mês passado/.test(kp), kp);
    const tk = esp.b / esp.t;
    testar('ticket médio = com IVA ÷ documentos (sem contar a nota de crédito)', kp.includes((Math.round(tk * 100) / 100).toLocaleString('pt-PT', { minimumFractionDigits: 2 })), [kp, tk]);
    testar('"Vendido" marcado como provado pelo SAF-T', /Do ficheiro importado/.test(await page.textContent('#vpn-painel')));
    const txt = await page.textContent('#vpn-painel');
    testar('melhor dia = sexta 6 nov, com quem estava na equipa', await page.evaluate(() => { const it = document.querySelector('#vpn-painel .duas .lst .it'); return /Sex 6 nov/.test(it.textContent) && /3 na equipa: Ana, Bruno, Carla/.test(it.textContent); }));
    testar('piores dias', /Piores dias/.test(txt));
    testar('turnos pela hora dos documentos (Almoço e Jantar da Equipa); melhor turno = sexta ao jantar, com a Carla', await page.evaluate(() => { const b = [...document.querySelectorAll('#vpn-painel .bloco')].find(x => /^Turnos/.test(x.querySelector('h3').textContent)); const l = b.querySelectorAll('.lst'); const m = l[1].querySelector('.it').textContent; return /Jantar|Almoço/.test(l[0].textContent) && /Sex 6 nov · Jantar/.test(m) && /1 na equipa: Carla/.test(m); }));
    const prod = await page.evaluate(() => [...document.querySelectorAll('#vpn-painel table.pr tbody tr')].map(t => t.textContent.replace(/\s+/g, ' ').trim()));
    testar('produtos ordenados por vendas, com comparação (Bolo de Cenoura é novo)', /^Avocado Toast/.test(prod[0]) && prod.some(p => /Bolo de Cenoura.*novo/.test(p)), prod);
    testar('lucro e margem à parte, marcado "Estimado", com a base da estimativa', await page.evaluate(() => { const e = document.querySelector('#vpn-painel .est'); return !!e && /Estimado/.test(e.textContent) && /Margem estimada/.test(e.textContent) && /Não é o lucro real/.test(e.textContent); }));
    const marg = await page.evaluate(() => { const A = dsVpAnalisar('2026-11-01', '2026-11-30'); return (A.vendasComCusto - A.custo) / A.vendasComCusto * 100; });
    testar('margem estimada = a mesma conta de "Vendas do período"', (await page.textContent('#vpn-painel .est')).includes(marg.toLocaleString('pt-PT', { maximumFractionDigits: 1 }) + '%'), marg);
    testar('aviso de dias com equipa e sem vendas importadas', /dias sem vendas importadas com equipa escalada/.test(txt));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'vendas-painel-computador.png'), fullPage: false, clip: await page.evaluate(() => { const r = document.getElementById('vpn-painel').getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, width: r.width, height: r.height }; }) }).catch(async () => page.screenshot({ path: path.join(CAPS, 'vendas-painel-computador.png'), fullPage: true }));
    // semana e ano
    await page.click('#vpn-painel .seg button:nth-child(2)'); await page.waitForTimeout(200);
    testar('Semana: 7 barras', await page.evaluate(() => document.querySelectorAll('#vpn-painel .graf .col').length === 7));
    await page.click('#vpn-painel .seg button:nth-child(4)'); await page.waitForTimeout(200);
    const ano = await page.evaluate(() => vpnTeste.juntar(0));
    testar('Ano 2026: 12 meses e soma de outubro + novembro', await page.evaluate(() => document.querySelectorAll('#vpn-painel .graf .col').length === 12) && Math.abs(ano.liquido - (esp.l + esp.lo)) < 0.005, [ano.liquido, esp]);
    // dia: por hora, comparado com o mesmo dia da semana passada
    await page.click('#vpn-painel .seg button:nth-child(1)'); await page.waitForTimeout(200);
    await page.evaluate(() => { for (let i = 0; i < 60 && !/Sex 6 nov/.test(document.querySelector('#vpn-painel .nav b').textContent); i++) dsVpnNav(-1); }); await page.waitForTimeout(200);
    const dia = await page.evaluate(() => ({ t: document.querySelector('#vpn-painel .nav b').textContent, h: document.querySelector('#vpn-painel .bloco h3 + .graf') ? [...document.querySelectorAll('#vpn-painel h3')].map(x => x.textContent).join('|') : '', liq: vpnTeste.juntar(0).liquido, kp: document.querySelector('#vpn-painel .kp').textContent }));
    testar('Dia (sexta 6 nov): vendas por hora, 69 € sem IVA, comparado com o mesmo dia da semana passada', /Sex 6 nov 2026/.test(dia.t) && /por hora/.test(dia.h) && dia.liq === 69 && /mesmo dia da semana passada/.test(dia.kp), dia);
    await page.click('#vpn-painel .seg button:nth-child(3)'); await page.waitForTimeout(200);
    await page.evaluate(() => dsVpnNav(0)); await page.waitForTimeout(100);
    await page.evaluate(() => { for (let i = 0; i < 3 && !/Novembro 2026/.test(document.querySelector('#vpn-painel .nav b').textContent); i++) dsVpnNav(-1); }); await page.waitForTimeout(200);
    // período sem vendas
    await page.click('#vpn-painel [aria-label="Mês seguinte"]'); await page.waitForTimeout(200);
    testar('dezembro sem SAF-T: vazio claro, sem zeros nem estimativas', await page.evaluate(() => /Sem vendas importadas em dezembro 2026/.test(document.getElementById('vpn-painel').textContent) && !document.querySelector('#vpn-painel .kp')));
    // importar o mesmo outra vez não duplica
    await page.evaluate(async ({ NOV }) => { await dsVpFicheiros([new File([NOV], 'saft-2026-11-outra-vez.xml', { type: 'text/xml' })]); }, { NOV }); await page.waitForTimeout(300);
    await page.click('#vpn-painel [aria-label="Mês anterior"]'); await page.waitForTimeout(200);
    testar('importar novembro outra vez não muda o painel', Math.abs((await page.evaluate(() => vpnTeste.juntar(0))).liquido - esp.l) < 0.005);
    testar('não estraga o "Resumo das vendas" nem a fatura de teste (nomes próprios: dsVpn…)', await page.evaluate(() => typeof window.dsVdPer === 'function' && typeof vdTeste === 'function' && /Resumo das vendas/.test((document.getElementById('vd-dash') || {}).textContent || 'Resumo das vendas')));
    testar('ver o painel não mexe no stock, nas vendas nem na equipa', await page.evaluate(a => { const x = JSON.parse(a); return JSON.stringify(x.st) === JSON.stringify(appState.inventory.map(i => i.stock)) && JSON.stringify(x.e) === JSON.stringify(appState.equipa) && Object.keys(x.v.docs).length === Object.keys(appState.vendasPeriodo.docs).length; }, antes));
    await page.close();
}
{
    const page = await abrir(390, 844);
    await page.evaluate(async ({ OUT, NOV }) => { window.dsToast = () => {}; const f = (t, n) => new File([t], n, { type: 'text/xml' }); await dsVpFicheiros([f(OUT, 'a.xml'), f(NOV, 'b.xml')]); }, { OUT, NOV }); await page.waitForTimeout(400);
    testar('telemóvel: cabe no ecrã', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && !!document.querySelector('#vpn-painel .kp')));
    if (CAPS) { await page.evaluate(() => document.getElementById('vpn-painel').scrollIntoView()); await page.screenshot({ path: path.join(CAPS, 'vendas-painel-telemovel.png'), fullPage: true }); }
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
