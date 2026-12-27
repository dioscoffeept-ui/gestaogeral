// Usabilidade (24/12/2026): guia de 3 passos em cada aba principal, botão "?", "Não mostrar outra vez" por utilizador,
// ecrãs vazios com ação, checklist "Primeiro custo fechado" com progresso, painel e filtros do Stock, preço rápido.
// POS desligado, Balcão ligado. Dados de teste locais, sem rede. Uso: node tests/usabilidade.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const amanha = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

async function abrir(w, h, dados) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(d => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; try { acessoAplicar(); } catch (_) {}
        appState.barCategories = ['Cafés']; appState.kitchenCategories = ['Pratos']; appState.inventoryCategories = ['Laticínios', 'Mercearia', 'Fruta'];
        appState.suppliers = [{ id: 's_a', name: 'Lacticínios Lda' }, { id: 's_b', name: 'Frutaria' }];
        appState.inventory = d.inv; appState.recipes = d.rec; appState.purchases = []; appState.salesHistory = []; appState.validades = d.val || []; appState.uiGuias = {};
        try { sessionStorage.clear(); } catch (_) {}
        switchTab('home');
    }, dados);
    await page.waitForTimeout(300);
    return page;
}
const INV = [
    { id: 'i1', name: 'Leite', unit: 'ml', stock: 2000, minStock: 6000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios', supplierId: 's_a' },
    { id: 'i2', name: 'Natas', unit: 'ml', stock: 1000, minStock: 500, price: 2, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios', supplierId: 's_a' },
    { id: 'i3', name: 'Morango', unit: 'g', stock: 500, minStock: 200, category: 'Fruta', supplierId: 's_b' },
    { id: 'i4', name: 'Açúcar', unit: 'g', stock: 0, minStock: 0, price: 1, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia' },
    { id: 'i5', name: 'Banana', unit: 'g', stock: 1000, minStock: 100, price: 1.5, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Fruta', supplierId: 's_b' }
];

for (const [w, h, nome] of [[390, 844, 'telemóvel'], [1366, 900, 'computador']]) {
    // ---------- guias em todas as abas principais, com conta vazia
    let page = await abrir(w, h, { inv: [], rec: [] });
    for (const [aba, k] of [['bar', 'bar'], ['inventory', 'inventory'], ['sales', 'sales'], ['fidelidade', 'fidelidade'], ['balcao', 'balcao'], ['equipa', 'equipa']]) {
        await page.evaluate(a => switchTab(a), aba); await page.waitForTimeout(350);
        const g = await page.evaluate(k => {
            const c = document.querySelector('#tab-' + k + ' .dsg'); if (!c) return null;
            const passos = [...c.querySelectorAll('.dsg-p button')];
            return { n: passos.length, mini: c.classList.contains('mini'), nao: /Não mostrar outra vez/.test(c.textContent), topo: c.getBoundingClientRect().top };
        }, k);
        testar(`${nome}: guia de 3 passos na primeira vez em "${aba}"`, g && g.n === 3 && !g.mini && g.nao && g.topo < h, g);
        // cada passo com alvo aponta para um botão visível
        const alvos = await page.evaluate(k => [...document.querySelectorAll('#tab-' + k + ' .dsg-p button')].map((b, i) => { b.click(); const a = document.querySelector('.dsg-alvo'); const r = a ? (a.id || a.innerText.trim().slice(0, 25)) : null; document.querySelectorAll('.dsg-alvo').forEach(x => x.classList.remove('dsg-alvo')); return r; }), k);
        testar(`${nome}: o 1.º passo de "${aba}" aponta para o botão certo`, !!alvos[0], alvos);
    }
    // faturas: guia dentro da janela de registar compra
    await page.evaluate(() => openPurchase()); await page.waitForTimeout(400);
    testar(`${nome}: guia das faturas ao abrir "Registar compra"`, await page.evaluate(() => document.querySelectorAll('#purchase-modal .dsg-p button').length === 3));
    await page.evaluate(() => closePurchase && closePurchase()).catch(() => {});
    await page.evaluate(() => { const m = document.getElementById('purchase-modal'); m.classList.add('hidden'); m.classList.remove('flex'); });
    // "Não mostrar outra vez" fica guardado para este utilizador; "?" volta a mostrar
    await page.evaluate(() => switchTab('fidelidade')); await page.waitForTimeout(300);
    await page.click('#tab-fidelidade .dsg [data-a="nao"]'); await page.waitForTimeout(150);
    await page.evaluate(() => switchTab('home')); await page.evaluate(() => switchTab('fidelidade')); await page.waitForTimeout(300);
    const nao = await page.evaluate(() => ({ some: !document.querySelector('#tab-fidelidade .dsg'), guardado: Object.values(appState.uiGuias || {}).some(v => v.fidelidade) }));
    testar(`${nome}: "Não mostrar outra vez" esconde o guia e fica guardado na conta, por utilizador`, nao.some && nao.guardado, nao);
    // 27/12/2026 (etapa 2): o "?" do topo saiu; o guia ainda se pode rever por dsGuia() até à etapa 3
    testar(`${nome}: já não há o botão "?" no topo`, await page.evaluate(() => !document.getElementById('ds-ajuda')));
    await page.evaluate(() => dsGuia()); await page.waitForTimeout(200);
    testar(`${nome}: o guia da página ainda se pode rever (dsGuia)`, await page.evaluate(() => document.querySelectorAll('#tab-fidelidade .dsg-p button').length === 3));
    // ecrãs vazios ensinam a ação
    await page.evaluate(() => switchTab('bar')); await page.waitForTimeout(300);
    const vz = await page.evaluate(() => { const v = document.querySelector('#bar-recipes-grouped .us-vazio'); return v && { txt: v.innerText, b: [...v.querySelectorAll('button')].map(b => b.innerText.trim()) }; });
    testar(`${nome}: Fichas vazias mostram a ação (criar a primeira ficha)`, vz && /Criar a primeira ficha/.test(vz.b.join('|')), vz);
    await page.click('#bar-recipes-grouped .us-vazio .us-b1'); await page.waitForTimeout(250);
    testar(`${nome}: o botão do ecrã vazio abre a ficha nova com o cursor no nome`, await page.evaluate(() => !document.getElementById('recipe-modal').classList.contains('hidden') && document.activeElement.id === 'recipe-name'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    await page.evaluate(() => switchTab('inventory')); await page.waitForTimeout(300);
    const vs = await page.evaluate(() => { const v = document.querySelector('#stk-flat .us-vazio'); return v && [...v.querySelectorAll('button')].map(b => b.innerText.trim()); });
    testar(`${nome}: Stock vazio mostra "Registar fatura" e "Novo ingrediente"`, vs && /Registar fatura/.test(vs.join()) && /Novo ingrediente/.test(vs.join()), vs);
    await page.evaluate(() => { switchTab('balcao'); try { balView('reservas'); } catch (_) {} }); await page.waitForTimeout(300);
    testar(`${nome}: dia sem reservas tem o botão para marcar uma`, await page.evaluate(() => [...document.querySelectorAll('#tab-balcao button')].some(b => b.offsetParent && /Marcar uma reserva/.test(b.textContent))));
    await page.close();

    // ---------- conta que já usa: guia numa só linha, não atrapalha
    page = await abrir(w, h, { inv: INV, rec: [], val: [{ id: 'v1', invId: 'i5', data: amanha }] });
    await page.evaluate(() => switchTab('inventory')); await page.waitForTimeout(400);
    testar(`${nome}: quem já usa o Stock vê o guia numa linha (não bloqueia)`, await page.evaluate(() => !!document.querySelector('#tab-inventory .dsg.mini')));
    // painel do stock
    const d = await page.evaluate(() => [...document.querySelectorAll('#stk-dash button')].map(b => b.innerText.replace(/\s+/g, ' ').trim()));
    // valor: leite 2000×0,8/1000=1,60 + natas 1000×2/1000=2,00 + banana 1000×1,5/1000=1,50 = 5,10 € (morango sem preço)
    testar(`${nome}: painel do stock com valor, abaixo do mínimo, a expirar e por encomendar`, /5,10/.test(d[0]) && /1 sem preço/.test(d[0]) && /Abaixo do mínimo 1/.test(d[1]) && /A expirar \(3 dias\) 1/.test(d[2]) && /≈ 3,20/.test(d[3]), d);
    await page.click('#stk-dash button[data-f="baixo"]'); await page.waitForTimeout(250);
    const f1 = await page.evaluate(() => ({ linhas: [...document.querySelectorAll('#stk-flat tbody tr')].map(r => r.querySelector('b').textContent), lista: !document.getElementById('stk-flat').classList.contains('hidden') }));
    testar(`${nome}: tocar em "Abaixo do mínimo" filtra a lista`, f1.lista && f1.linhas.join() === 'Leite', f1);
    await page.click('#stk-dash button[data-f="exp"]'); await page.waitForTimeout(250);
    testar(`${nome}: tocar em "A expirar" filtra a lista`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr b')].map(b => b.textContent).join() === 'Banana'));
    await page.click('#stk-lim'); await page.waitForTimeout(200);
    await page.selectOption('#stk-sup', 's_b'); await page.selectOption('#stk-ord', 'nome'); await page.waitForTimeout(200);
    testar(`${nome}: filtro por fornecedor e ordenação por nome`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr b')].map(b => b.textContent).join() === 'Banana,Morango'));
    await page.selectOption('#stk-sup', ''); await page.selectOption('#stk-est', 'preco'); await page.waitForTimeout(200);
    testar(`${nome}: filtro "Sem preço"`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr b')].map(b => b.textContent).join() === 'Morango'));
    await page.selectOption('#stk-est', ''); await page.selectOption('#stk-ord', 'valor'); await page.waitForTimeout(200);
    testar(`${nome}: ordenar por maior valor`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr b')].map(b => b.textContent).slice(0, 3).join() === 'Natas,Leite,Banana'));
    await page.fill('#inv-search', 'lei'); await page.waitForTimeout(250);
    testar(`${nome}: pesquisa funciona com filtros ligados`, await page.evaluate(() => [...document.querySelectorAll('#stk-flat tbody tr b')].map(b => b.textContent).join() === 'Leite'));
    await page.fill('#inv-search', ''); await page.click('#stk-lim'); await page.waitForTimeout(200);
    testar(`${nome}: limpar filtros volta à lista por categorias (a lista nunca some)`, await page.evaluate(() => !document.getElementById('inventory-grouped-container').classList.contains('hidden') && document.querySelectorAll('#inventory-grouped-container tr[data-dsx], #inventory-grouped-container tbody tr').length >= 5));
    // preço rápido sem abrir a ficha longa
    await page.selectOption('#stk-est', 'preco'); await page.waitForTimeout(200);
    await page.click('#stk-flat button.cp'); await page.waitForTimeout(200);
    await page.fill('#stk-p', '4.99'); await page.fill('#stk-pq', '1000'); await page.click('#stk-p-ok'); await page.waitForTimeout(200);
    const mo = await page.evaluate(() => { const i = appState.inventory.find(x => x.id === 'i3'); return { price: i.price, q: i.priceQty, d: !!i.priceDate, longa: !document.getElementById('inventory-modal').classList.contains('hidden') }; });
    testar(`${nome}: mudar o custo num toque (sem abrir a ficha do insumo)`, mo.price === 4.99 && mo.q === 1000 && mo.d && !mo.longa, mo);
    await page.click('#stk-lim'); await page.waitForTimeout(150);
    testar(`${nome}: na lista por categorias o custo também se muda num toque`, await page.evaluate(() => document.querySelectorAll('#inventory-grouped-container [onclick^="stkPreco("]').length >= 5));
    testar(`${nome}: a quantidade muda-se sem abrir a ficha (acertar o stock)`, await page.evaluate(() => document.querySelectorAll('#inventory-grouped-container [onclick^="invQuickCount("]').length >= 5));
    // checklist do início
    await page.evaluate(() => switchTab('home')); await page.waitForTimeout(300);
    const ck = await page.evaluate(() => { const p = document.querySelector('#ds-tarefas .us-prog'); const b = p && p.parentElement.querySelector('.us-b1'); return p && { n: p.getAttribute('aria-valuenow'), b: b && b.textContent }; });
    // 5 insumos com preço (o morango acabou de ganhar preço) = passo 1 feito; o seguinte é criar a ficha
    testar(`${nome}: checklist "Primeiro custo fechado" com progresso real e passo seguinte`, ck && ck.n === '1' && /Passo seguinte: Criar ficha/.test(ck.b || ''), ck);
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
