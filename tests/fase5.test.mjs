// Fase 5 (18/12/2026): completude por ficha, primeiro custo fechado, tarefas no início, ecrã sem POS,
// e telemóvel/tablet sem deslocar para o lado. Sem rede.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();

async function abrir(vp) {
    const page = await browser.newPage({ viewport: vp, isMobile: vp.width < 800, hasTouch: vp.width < 800 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(() => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; window.alert = () => {};
        appState.kitchenCategories = ['Pratos']; appState.barCategories = appState.barCategories && appState.barCategories.length ? appState.barCategories : ['Bebidas'];
        const cat = (appState.inventoryCategories || ['Geral'])[0];
        appState.inventory = [
            { id: 'f_pao', name: 'Pão F', unit: 'un', stock: 10, price: 4, priceQty: 10, iva: 6, category: cat },
            { id: 'f_aba', name: 'Abacate F', unit: 'g', stock: 1000, price: 5, priceQty: 1000, iva: 6, category: cat },
            { id: 'f_ovo', name: 'Ovo F', unit: 'un', stock: 30, iva: 6, category: cat },
        ];
        appState.recipes = [
            { id: 'r1', name: 'Tosta Abacate F', type: 'KITCHEN', category: 'Pratos', pvp: 9, ingredients: [{ name: 'Pão F', unit: 'un', quantity: 1 }, { name: 'Abacate F', unit: 'g', quantity: 80 }] },
            { id: 'r2', name: 'Ovos Mexidos F', type: 'KITCHEN', category: 'Pratos', ingredients: [{ name: 'Ovo F', unit: 'un', quantity: 3 }, { name: 'Pão F', unit: 'un', quantity: 1 }] },
            { id: 'r3', name: 'Panqueca F', type: 'KITCHEN', category: 'Pratos', ingredients: [{ name: 'Farinha Inexistente F', unit: 'g', quantity: 100 }] },
        ];
        appState.purchases = [{ id: 'p1', date: '2026-10-01', due: '2026-10-10', total: 50, net: 47, paid: false, number: 'FT 1', supplier: { name: 'X' }, lines: [] },
            { id: 'p2', date: '2026-10-01', total: 20, net: 19, paid: true, pagoInferido: true, number: 'FT 2', supplier: { name: 'X' }, lines: [] }];
    });
    return page;
}

// 1. completude, tarefas, primeiro custo fechado
{
    const page = await abrir({ width: 1366, height: 900 });
    const r = await page.evaluate(() => {
        const c = Object.fromEntries(appState.recipes.map(x => [x.name, dsCompletude(x).estado]));
        switchTab('kitchen'); renderKitchenRecipes();
        const selos = [...document.querySelectorAll('#kitchen-recipes-grouped .ds-comp')].map(e => e.textContent.trim());
        const barra = (document.getElementById('kitchen-recipes-grouped-comp') || {}).textContent || '';
        switchTab('home'); renderDashboard();
        const ini = (document.getElementById('ds-tarefas') || {}).textContent || '';
        const T = dsTarefas();
        return { c, selos, barra, ini, nT: T.t.length, txts: T.t.map(x => x.txt) };
    });
    testar('completude: custo fechado / falta preço / falta insumo', r.c['Tosta Abacate F'] === 'fechado' && r.c['Ovos Mexidos F'] === 'preco' && r.c['Panqueca F'] === 'insumo', r.c);
    testar('cada ficha mostra o selo sem a abrir', r.selos.length === 3 && r.selos.some(s => /Custo fechado/.test(s)) && r.selos.some(s => /Falta preço/.test(s)) && r.selos.some(s => /Falta insumo/.test(s)), r.selos);
    testar('resumo das fichas com filtros', /Custo fechado · 1/.test(r.barra) && /Falta preço · 1/.test(r.barra) && /Falta insumo · 1/.test(r.barra), r.barra);
    testar('início: primeiro custo fechado em 3 passos', /Primeiro custo fechado/.test(r.ini) && /Fichas com custo fechado: 1 de 3/.test(r.ini), r.ini.slice(0, 300));
    testar('início: tarefas acionáveis (falta preço, insumo, atraso, por confirmar)', r.txts.some(t => /a um preço/.test(t)) && r.txts.some(t => /não estão no stock/.test(t)) && r.txts.some(t => /atraso/.test(t)) && r.txts.some(t => /sem prova/.test(t)), r.txts);
    const r2 = await page.evaluate(async () => { dsTarefaIr('fichas', 'insumo'); await new Promise(o => setTimeout(o, 200)); return [...document.querySelectorAll('#kitchen-recipes-grouped [onclick^="openRecipeViewModal("]')].filter(e => e.style.display !== 'none').length; });
    testar('tarefa "Ver quais" filtra as fichas a corrigir', r2 === 1, r2);
    const r3 = await page.evaluate(() => { dsAcesso.pos = false; dsAcesso.balcao = false; dsMenuHonesto(); const b = document.querySelector('button[onclick="estAbrir()"]'); let abriu = false; const m = document.getElementById('est-modal'); location.hash = '#ecra=Cozinha'; estAbrir('Cozinha'); const m2 = [...document.querySelectorAll('[id^="est"]')].filter(e => e.offsetParent && /ecr|estac|pedido/i.test(e.id)); return { escondido: !b || b.style.display === 'none', abertos: m2.length, hash: location.hash }; });
    testar('POS desligado: "Ecrã do bar / cozinha" fora do menu e #ecra não abre', r3.escondido && r3.abertos === 0 && r3.hash === '', r3);
    await page.close();
}

// 2. telemóvel e tablet: nada desloca para o lado
for (const [nome, vp] of [['telemóvel', { width: 390, height: 844 }], ['tablet', { width: 768, height: 1024 }]]) {
    const page = await abrir(vp);
    const r = await page.evaluate(async () => {
        const out = {};
        const larg = () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth;
        for (const t of ['home', 'kitchen', 'bar', 'inventory', 'sales', 'balcao', 'fidelidade', 'suppliers', 'production']) {
            try { switchTab(t); await new Promise(o => setTimeout(o, 350)); out[t] = larg(); } catch (e) { out[t] = 'erro ' + e.message; }
        }
        try { openPurchase(); await new Promise(o => setTimeout(o, 300)); out['registar compra'] = larg(); closePurchase(); } catch (e) { out['registar compra'] = 'erro'; }
        return out;
    });
    const mal = Object.entries(r).filter(([, v]) => typeof v !== 'number' || v > 2);
    testar(`${nome}: nenhum ecrã principal desloca para o lado`, !mal.length, r);
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
