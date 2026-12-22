// XSS (22/12/2026): nomes de empresa, utilizador, ficha, insumo, fornecedor, cliente, reserva, mesa, colaborador e fatura
// com código HTML/JS. Percorre todos os ecrãs e os modais principais: o código tem de aparecer como texto e nunca correr.
// App real num navegador, sem rede. Uso: node tests/xss.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };

// cada carga marca window.__xss se correr
const C = [
    `<img src=x onerror="window.__xss=(window.__xss||0)+1">`,
    `"><svg onload="window.__xss=(window.__xss||0)+1">`,
    `'><script>window.__xss=(window.__xss||0)+1</script>`,
    `javascript:window.__xss=(window.__xss||0)+1`,
    `</textarea><iframe srcdoc="<script>parent.__xss=(parent.__xss||0)+1</script>">`,
];
const nome = (k, base) => base + ' ' + C[k % C.length];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const erros = [];
page.on('pageerror', e => { if (!/Failed to fetch/.test(e.message)) erros.push(e.message.slice(0, 160)); });
page.on('dialog', d => d.dismiss());
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);

const r = await page.evaluate(async ([C]) => {
    const n = (k, base) => base + ' ' + C[k % C.length];
    document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
    currentPlan = 'pro'; saveStorage = () => {}; window.alert = () => {};
    try { currentEmpresa = n(0, 'Empresa'); } catch (_) {}
    try { currentUser = { id: 'u-teste', email: 'dono@teste.pt', user_metadata: { nome: n(1, 'Dono') } }; } catch (_) {}
    appState.kitchenCategories = [n(2, 'Pratos')]; appState.barCategories = [n(3, 'Cafés')]; appState.inventoryCategories = [n(4, 'Mercearia')];
    appState.suppliers = [{ id: 's1', name: n(0, 'Fornecedor'), nif: '500000000', email: 'a@b.pt', website: C[3] }];
    appState.inventory = Array.from({ length: 8 }, (_, k) => ({ id: 'i' + k, name: n(k, 'Insumo'), unit: 'g', stock: 100, minStock: 500, price: 1, priceQty: 1000, category: appState.inventoryCategories[0], supplierId: 's1' }));
    appState.recipes = Array.from({ length: 6 }, (_, k) => ({ id: 'r' + k, name: n(k, 'Ficha'), type: k % 2 ? 'BAR' : 'KITCHEN', category: k % 2 ? appState.barCategories[0] : appState.kitchenCategories[0], pvp: 5, notes: C[k % C.length], ingredients: [{ name: appState.inventory[k].name, quantity: 10, unit: 'g' }] }));
    appState.purchases = [{ id: 'p1', number: n(1, 'FT 1'), date: '2026-12-01', due: '2026-12-02', total: 10, net: 9.43, iva: 0.57, paid: false, supplierId: 's1', supplier: { name: n(2, 'Forn'), nif: '500000000' }, lines: [{ desc: n(3, 'Linha'), name: appState.inventory[0].name, qty: 1, net: 9.43, gross: 10, iva: 6, itemId: 'i0' }] }];
    appState.clientes = [{ id: 'c1', nome: n(0, 'Cliente'), tel: '912000000', nota: C[1] }];
    appState.reservas = [{ id: 'rv1', nome: n(1, 'Reserva'), tel: '912', pessoas: 2, data: new Date().toISOString().slice(0, 10), hora: '13:00', nota: C[2], estado: 'pendente', mesaIds: [] }];
    appState.mesas = [{ id: 'm1', nome: n(2, 'Mesa'), zona: 'sala', itens: [] }];
    appState.equipa = { staff: [{ id: 'st1', nome: n(3, 'Ana'), area: 'Sala' }], docs: [{ id: 'd1', nome: n(4, 'Doc'), texto: C[0] }] };
    appState.salesHistory = [{ id: 'v1', appliedAt: '2026-12-01T10:00:00Z', reportDate: '2026-12-01', source: 'manual', items: [{ name: n(0, 'Venda'), qty: 1, target: 'r0' }], moves: [], prepMoves: [] }];
    const out = { ecras: {}, modais: {} };
    for (const t of ['home', 'inventory', 'kitchen', 'bar', 'mep', 'sales', 'balcao', 'fidelidade', 'equipa', 'suppliers', 'production']) {
        try { switchTab(t); await new Promise(o => setTimeout(o, 250)); out.ecras[t] = 'ok'; } catch (e) { out.ecras[t] = 'erro: ' + e.message.slice(0, 80); }
    }
    const tenta = async (k, f) => { try { await f(); await new Promise(o => setTimeout(o, 250)); out.modais[k] = 'ok'; } catch (e) { out.modais[k] = 'erro: ' + e.message.slice(0, 80); } };
    await tenta('ver ficha', () => { switchTab('kitchen'); openRecipeViewModal ? openRecipeViewModal('r0') : null; });
    await tenta('editar ficha', () => openRecipeModal('KITCHEN', 'r0'));
    await tenta('editar insumo', () => { switchTab('inventory'); editInventoryItem('i0'); });
    await tenta('fatura', () => { switchTab('suppliers'); dsFatEditar && dsFatEditar('p1'); });
    await tenta('clientes', () => { switchTab('balcao'); cliOpen(); });
    await tenta('reserva', () => rvForm('rv1'));
    await tenta('equipa escala', () => { switchTab('equipa'); eqVer('escala'); });
    await tenta('equipa docs', () => eqVer('docs'));
    // texto visível tem a carga como texto
    out.comoTexto = document.body.innerText.includes('<img src=x onerror=') || document.body.innerHTML.includes('&lt;img src=x onerror=');
    out.xss = window.__xss || 0;
    out.iframes = [...document.querySelectorAll('iframe[srcdoc]')].length;
    out.scriptsInjetados = [...document.querySelectorAll('script')].filter(s => /__xss/.test(s.textContent)).length;
    out.onerrorAttr = [...document.querySelectorAll('[onerror],[onload]')].filter(e => /__xss/.test(e.getAttribute('onerror') || e.getAttribute('onload') || '')).length;
    return out;
}, [C]);
await page.waitForTimeout(800);
const xssFinal = await page.evaluate(() => window.__xss || 0);

testar('nenhuma carga correu em 11 ecrãs e 8 modais', xssFinal === 0 && r.xss === 0, { xss: xssFinal, r });
testar('nenhum elemento com onerror/onload, <script> ou <iframe srcdoc> vindo dos dados', r.onerrorAttr === 0 && r.scriptsInjetados === 0 && r.iframes === 0, r);
testar('o código aparece como texto', r.comoTexto, r.comoTexto);
testar('ecrãs abrem sem erro com estes nomes', Object.values(r.ecras).every(v => v === 'ok'), r.ecras);
if (erros.length) console.log('  avisos da página:', erros.slice(0, 5));
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
