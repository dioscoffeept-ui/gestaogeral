// Testes da confiança dos números (11/12/2026). Correm a app real num navegador.
// Uso: node tests/confianca.test.mjs   (precisa de: npm i --no-save playwright && npx playwright install chromium)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = 'file://' + path.join(raiz, 'index.html');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs/, r => r.abort());
await page.goto(url); await page.waitForTimeout(1500);

// prepara uma conta de teste
await page.evaluate(() => {
    document.getElementById('auth-screen').style.display = 'none';
    window.currentPlan = 'pro';
    window.__conf = [];
    window.dsConfirmar = async () => true;                 // responde "sim" às confirmações
    window.dsPerguntar = async () => 'CONFIRMO';
    const cat = (appState.inventoryCategories || ['Geral'])[0];
    appState.inventory = [
        { id: 't_mor', name: 'Morango T', unit: 'g', stock: 15001, minStock: 300, price: 3.09, priceQty: 1000, priceHasIva: false, iva: 6, category: cat, priceDate: '2026-10-05' },
        { id: 't_cafe', name: 'Café T', unit: 'g', stock: 1000, minStock: 0, price: 20, priceQty: 1000, priceHasIva: false, iva: 6, category: cat },
        { id: 't_leite', name: 'Leite T', unit: 'ml', stock: 5000, minStock: 0, price: 1, priceQty: 1000, priceHasIva: false, iva: 6, category: cat },
        { id: 't_copo', name: 'Copo T', unit: 'un', stock: 100, minStock: 0, price: 5, priceQty: 100, priceHasIva: false, iva: 23, category: cat },
        { id: 't_farinha', name: 'Farinha T', unit: 'kg', stock: 10, minStock: 0, price: 1, priceQty: 1, priceHasIva: false, iva: 6, category: cat },
        { id: 't_gelo', name: 'Gelo T', unit: 'g', stock: 1000, minStock: 0, iva: 6, category: cat },
    ];
    appState.recipes = [
        { id: 'r_latte', name: 'Latte T', type: 'BAR', pvp: 4, ingredients: [{ name: 'Café T', unit: 'g', quantity: 18 }, { name: 'Leite T', unit: 'ml', quantity: 200 }, { name: 'Copo T', unit: 'un', quantity: 1 }] },
        { id: 'r_pao', name: 'Pão T', type: 'KITCHEN', pvp: 3, ingredients: [{ name: 'Farinha T', unit: 'g', quantity: 200 }] },
        { id: 'r_bolo', name: 'Bolo T', type: 'KITCHEN', pvp: 2, ivaVenda: 0, steps: ['Bolo inteiro (12 fatias)'], ingredients: [{ name: 'Farinha T', unit: 'g', quantity: 2370 }] },
        { id: 'r_gelado', name: 'Gelado T', type: 'BAR', pvp: 4, ingredients: [{ name: 'Café T', unit: 'g', quantity: 18 }, { name: 'Gelo T', unit: 'g', quantity: 100 }] },
        { id: 'r_semficha', name: 'Sem ficha T', type: 'BAR', pvp: 2, ingredients: [] },
    ];
    appState.salesHistory = []; appState.orders = [];
});

// 1. g → kg: o valor não muda
const r1 = await page.evaluate(async () => {
    switchTab('inventory'); editInventoryItem('t_mor');
    const sel = document.getElementById('inv-unit'); sel.value = 'kg'; sel.dispatchEvent(new Event('change'));
    await saveInventoryItem({ preventDefault() {} });
    const it = appState.inventory.find(i => i.id === 't_mor');
    return { stock: it.stock, min: it.minStock, pq: it.priceQty, unit: it.unit, valor: it.stock * it.price / it.priceQty, data: it.priceDate, aud: (appState.auditoria || []).length };
});
testar('15.001 g convertido para kg dá 15,001 kg', r1.unit === 'kg' && Math.abs(r1.stock - 15.001) < 1e-9, r1);
testar('o valor total do item fica igual (46,35 €)', Math.abs(r1.valor - 15001 * 3.09 / 1000) < 0.01, r1);
testar('mínimo e preço convertidos juntos', Math.abs(r1.min - 0.3) < 1e-9 && Math.abs(r1.pq - 1) < 1e-9, r1);
testar('converter a unidade não muda a data do preço', r1.data === '2026-10-05', r1);
testar('a alteração fica na auditoria', r1.aud >= 1, r1);

// 2. a proteção apanha unidade mudada sem converter (o erro de 03/12)
const r2 = await page.evaluate(async () => {
    appState.inventory.push({ id: 't_tom', name: 'Tomate T', unit: 'g', stock: 8800, minStock: 250, price: 7.96, priceQty: 1000, priceHasIva: false, iva: 6, category: appState.inventoryCategories[0] });
    editInventoryItem('t_tom');
    const sel = document.getElementById('inv-unit'); sel.value = 'kg';          // muda sem o evento: os números ficam iguais
    await saveInventoryItem({ preventDefault() {} });
    const it = appState.inventory.find(i => i.id === 't_tom');
    return { stock: it.stock, unit: it.unit };
});
testar('unidade mudada sem converter: a app converte (8.800 g → 8,8 kg)', r2.unit === 'kg' && Math.abs(r2.stock - 8.8) < 1e-9, r2);

// 3. valores absurdos pedem confirmação escrita
const r3 = await page.evaluate(async () => {
    let pediu = false; window.dsPerguntar = async () => { pediu = true; return ''; };
    editInventoryItem('t_cafe'); document.getElementById('inv-stock').value = '1000000';
    await saveInventoryItem({ preventDefault() {} });
    window.dsPerguntar = async () => 'CONFIRMO';
    return { pediu, stock: appState.inventory.find(i => i.id === 't_cafe').stock };
});
testar('stock 1000× maior pede confirmação escrita e não grava sem ela', r3.pediu && r3.stock === 1000, r3);

// 4. formato português
const r4 = await page.evaluate(() => { const t = stkExtrair('Morango 15,001 kg'); return { q: t.q, u: t.u, conv: stkConverter(t.q, t.u, 'g') }; });
testar('"15,001 kg" escrito à portuguesa é 15,001 e não 15001', Math.abs(r4.q - 15.001) < 1e-9 && Math.abs(r4.conv - 15001) < 1e-6, r4);

// 5. receita em gramas abate item em kg
const r5 = await page.evaluate(() => {
    const keep = salesRows; salesRows = [{ name: 'Pão T', qty: 1, target: 'rec:r_pao', state: 'manual' }];
    let c; try { c = computeConsumption(); } finally { salesRows = keep; }
    return c.moves;
});
testar('receita de 200 g abate 0,2 kg do item em kg', Math.abs((r5.t_farinha || 0) - 0.2) < 1e-9, r5);

// 6. vender um latte abate café, leite e copo; não abate duas vezes
const r6 = await page.evaluate(() => {
    posCart = [{ recId: 'r_latte', name: 'Latte T', qty: 1, price: 4 }];
    posCheckout(); try { ppFechar(); } catch (_) {}
    const g = id => appState.inventory.find(i => i.id === id).stock;
    const depois1 = [g('t_cafe'), g('t_leite'), g('t_copo')];
    const dia = appState.salesHistory[0];
    return { depois1, moves: dia.moves.length };
});
testar('vender um latte abate café, leite e copo', r6.depois1[0] === 982 && r6.depois1[1] === 4800 && r6.depois1[2] === 99, r6);
const r6b = await page.evaluate(async () => {
    const h = appState.salesHistory[0]; const antes = appState.inventory.find(i => i.id === 't_cafe').stock;
    await cfReconcAplicar(h.id);
    return { antes, depois: appState.inventory.find(i => i.id === 't_cafe').stock };
});
testar('reaplicar o abate do mesmo dia não desconta duas vezes', r6b.antes === r6b.depois, r6b);

// 7. produto sem ficha: avisa e regista, não finge que abateu
const r7 = await page.evaluate(() => {
    posCart = [{ recId: 'r_semficha', name: 'Sem ficha T', qty: 1, price: 2 }];
    posCheckout(); try { ppFechar(); } catch (_) {}
    const o = appState.orders[0]; return { semAbate: o.semAbate || null };
});
testar('produto sem ficha fica registado como venda sem abate', Array.isArray(r7.semAbate) && r7.semAbate.includes('Sem ficha T'), r7);

// 8. dia com vendas e zero abate aparece no painel
const r8 = await page.evaluate(() => {
    appState.salesHistory.unshift({ id: 'sale_ped_2026-12-05', reportDate: '2026-12-05', source: 'pedidos', items: [{ qty: 5, name: 'Latte T', price: 4, target: 'rec:r_latte' }], moves: [], prepMoves: [] });
    return cfAnalise().semAbate.map(h => h.id);
});
testar('dia com vendas e zero abate é detetado', r8.includes('sale_ped_2026-12-05'), r8);

// 8b. abate automático: dia lançado por fora é descontado uma vez, sem os produtos excluídos
const r8b = await page.evaluate(() => {
    cloudOK = true; lastCloudStamp = 'x';
    const h = appState.salesHistory.find(x => x.id === 'sale_ped_2026-12-05');
    h.items.push({ qty: 2, name: 'Pão T', price: 3, target: 'rec:r_pao' }); h.abateExcluir = ['rec:r_pao'];
    const g = id => appState.inventory.find(i => i.id === id).stock;
    const cafe0 = g('t_cafe'), far0 = g('t_farinha');
    const n1 = cfAbateAuto(), cafe1 = g('t_cafe'), n2 = cfAbateAuto(), cafe2 = g('t_cafe');
    cloudOK = false;
    return { n1, n2, desceu: Math.round((cafe0 - cafe1) * 1000) / 1000, repetiu: cafe1 !== cafe2, farinhaIgual: g('t_farinha') === far0 };
});
testar('dia sem abate é descontado automaticamente (5 lattes = 90 g de café)', r8b.n1 === 1 && r8b.desceu === 90, r8b);
testar('o abate automático não se repete', r8b.n2 === 0 && !r8b.repetiu, r8b);
testar('produtos excluídos (acertados à mão) ficam de fora', r8b.farinhaIgual, r8b);

// 9. faltou stock: fica registado
const r9 = await page.evaluate(() => {
    appState.inventory.find(i => i.id === 't_copo').stock = 0;
    posCart = [{ recId: 'r_latte', name: 'Latte T', qty: 2, price: 4 }];
    posCheckout(); try { ppFechar(); } catch (_) {}
    const o = appState.orders[0]; return (o.moves || []).find(m => m.invId === 't_copo') || null;
});
testar('venda com stock insuficiente regista a falta', r9 && r9.falta === 2, r9);

// 10. rendimento: bolo de lote vs fatia
const r10 = await page.evaluate(() => {
    const r = appState.recipes.find(x => x.id === 'r_bolo');
    const antes = recipeCost(r).total, suspeito = !!cfLotePossivel(r);
    r.rende = 12;
    const c = recipeCost(r), m = recipeMargin(r);
    const keep = salesRows; salesRows = [{ name: 'Bolo T', qty: 12, target: 'rec:r_bolo', state: 'manual' }];
    let cons; try { cons = computeConsumption(); } finally { salesRows = keep; }
    r.rende = 10; const c10 = recipeCost(r).total;
    r.vendeLote = true; const lote = recipeCost(r).total; delete r.vendeLote; r.rende = 12;
    return { antes, suspeito, fatia: c.total, lote: c.totalLote, pct: m && m.pct, abate12: cons.moves.t_farinha, c10, loteInteiro: lote };
});
testar('bolo de 2,37 € é assinalado como possível lote', Math.abs(r10.antes - 2.37) < 0.01 && r10.suspeito, r10);
testar('rende 12: cerca de 0,20 € por fatia', Math.abs(r10.fatia - 0.1975) < 0.001, r10);
testar('margem positiva a 2,00 € por fatia', r10.pct > 85, r10);
testar('vender 12 fatias abate exatamente um bolo', Math.abs(r10.abate12 - 2.37) < 1e-9, r10);
testar('mudar o rendimento para 10 recalcula o custo', Math.abs(r10.c10 - 0.237) < 0.001, r10);
testar('vendido o lote inteiro: custo do bolo todo', Math.abs(r10.loteInteiro - 2.37) < 0.01, r10);

// 11. ingrediente sem preço não conta como zero
const r11 = await page.evaluate(() => { const r = appState.recipes.find(x => x.id === 'r_gelado'); const c = recipeCost(r); return { missing: c.missing, margem: recipeMargin(r), motivos: cfFichaMotivos(r).map(m => m[0]) }; });
testar('ingrediente sem preço deixa a margem de fora (não conta como zero)', r11.missing === 1 && r11.margem === null, r11);
testar('a ficha diz exatamente o que falta', r11.motivos.includes('sem preço: Gelo T'), r11);

// 12. escala em rascunho: nada muda
const r12 = await page.evaluate(() => {
    const e = eqDados(); e.staff = [{ id: 's1', nome: 'Anisha' }, { id: 's2', nome: 'Franck' }];
    switchTab('equipa'); eqVer('escala'); eqPintar();   // primeira abertura prepara a estrutura
    const turnos = x => JSON.stringify({ staff: x.staff, escala: x.escala, semanas: x.semanas, celulas: x.cel, horas: x.horas });
    const antes = turnos(eqDados()), chaves = JSON.stringify(Object.keys(eqDados()).sort());
    eqPintar(); eqVer('tips'); eqVer('escala');
    return { igual: turnos(eqDados()) === antes && JSON.stringify(Object.keys(eqDados()).sort()) === chaves, estado: eqEstadoSem(), semEstadoGravado: !eqDados().estadoSemana || !Object.keys(eqDados().estadoSemana).length };
});
testar('escala em rascunho: abrir e pintar não altera nenhum turno', r12.igual && r12.estado === 'rascunho' && r12.semEstadoGravado, r12);

await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
