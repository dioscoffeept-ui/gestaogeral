// Ficha rápida (24/12/2026): criar uma ficha só com o teclado, no telemóvel (390 px) e no computador.
// Nome, PVP e categoria no topo; ingredientes logo abaixo (pesquisa + Enter); custo/margem/lucro sempre à vista;
// rascunho guardado sozinho (Esc fecha sem perder); insumo novo sem sair; copiar ficha; editar não estraga dados.
// Dados de teste locais, sem rede. Uso: node tests/ficha-rapida.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();

const INV = [
    { id: 't_leite', name: 'Leite', unit: 'ml', stock: 6000, price: 0.79, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Laticínios' },
    { id: 't_leitec', name: 'Leite de Coco', unit: 'ml', stock: 0, iva: 6, category: 'Laticínios' },
    { id: 't_cafe', name: 'Café em grão', unit: 'kg', stock: 3, price: 18, priceQty: 1, iva: 6, priceHasIva: true, category: 'Mercearia' },
    { id: 't_mor', name: 'Morango', unit: 'g', stock: 1000, price: 3.99, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Fruta' },
    { id: 't_ban', name: 'Banana', unit: 'g', stock: 1000, price: 1.29, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Fruta' },
    { id: 't_lim', name: 'Limão', unit: 'un', stock: 20, price: 0.25, priceQty: 1, iva: 6, priceHasIva: true, category: 'Fruta' }
];
const ORIG = { id: 'rec_orig', type: 'BAR', name: 'Galão', category: 'Cafés', icon: '☕', size: '250 ml', pvp: 1.8, ingredients: [{ name: 'Leite', quantity: 200, unit: 'ml' }, { name: 'Café em grão', quantity: 8, unit: 'g' }], steps: ['Tirar o café', 'Juntar o leite'] };

async function abrir(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([inv, orig]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro';
        appState.barCategories = ['Cafés', 'Smoothies']; appState.kitchenCategories = ['Pratos']; appState.inventoryCategories = ['Laticínios', 'Mercearia', 'Fruta'];
        appState.inventory = JSON.parse(JSON.stringify(inv)); appState.recipes = [JSON.parse(JSON.stringify(orig))];
        appState.purchases = []; appState.salesHistory = [];
        try { localStorage.removeItem('ds_ficha_rasc_' + ((typeof dataOwnerId !== 'undefined' && dataOwnerId) || 'local')); } catch (_) {}
        switchTab('bar');
    }, [INV, ORIG]);
    return page;
}
const tecla = async (page, k) => { await page.keyboard.press(k); await page.waitForTimeout(60); };
const escreve = async (page, s) => { await page.keyboard.type(s, { delay: 15 }); };

for (const [w, h, nome] of [[390, 844, 'telemóvel'], [1366, 900, 'computador']]) {
    const page = await abrir(w, h);
    const t0 = Date.now(); let cliques = 0, teclas = 0;
    await page.evaluate(() => openRecipeModal('BAR')); cliques++;
    await page.waitForTimeout(150);
    const ini = await page.evaluate(() => {
        const f = document.getElementById('recipe-form'), r = id => document.getElementById(id).getBoundingClientRect();
        return { foco: document.activeElement.id, nome: r('recipe-name').top, pvp: r('recipe-pvp').top, cat: r('recipe-category').top, q: r('fr-q').top, barra: r('fr-barra').top, vh: innerHeight, scroll: f.scrollTop };
    });
    testar(`${nome}: abre com o cursor no nome, sem rolar`, ini.foco === 'recipe-name' && ini.scroll === 0, ini);
    testar(`${nome}: nome, PVP, categoria e pesquisa de ingredientes visíveis ao abrir`, [ini.nome, ini.pvp, ini.cat, ini.q].every(y => y > 0 && y < ini.barra), ini);
    testar(`${nome}: barra de custo fixa no fundo do ecrã`, ini.barra > ini.vh * 0.6 && ini.barra < ini.vh, ini);
    // nome → Enter → PVP → Enter → 4 ingredientes (pesquisa, Enter, quantidade, Enter)
    await escreve(page, 'Latte de morango'); await tecla(page, 'Enter'); await escreve(page, '4.5'); await tecla(page, 'Enter'); teclas += 16 + 3 + 2;
    for (const [q, qt] of [['leite', '200'], ['morango', '60'], ['banana', '50'], ['limao', '1']]) {
        await escreve(page, q); await page.waitForTimeout(80); await tecla(page, 'Enter'); await escreve(page, qt); await tecla(page, 'Enter'); teclas += q.length + qt.length + 2;
    }
    const meio = await page.evaluate(() => ({
        foco: document.activeElement.id, scroll: document.getElementById('recipe-form').scrollTop,
        linhas: [...document.querySelectorAll('#recipe-ingredients-list .ingredient-row')].map(r => r.querySelector('.ing-name').value + ':' + r.querySelector('.ing-qty').value + r.querySelector('.ing-unit').value),
        custo: document.getElementById('fr-custo').textContent, margem: document.getElementById('fr-margem').textContent, lucro: document.getElementById('fr-lucro').textContent,
        chips: document.getElementById('fr-chips').textContent, aberta: !document.getElementById('recipe-modal').classList.contains('hidden')
    }));
    testar(`${nome}: Enter adiciona cada ingrediente e volta à pesquisa (não guarda sem querer)`, meio.aberta && meio.foco === 'fr-q' && meio.linhas.join(',') === 'Leite:200ml,Morango:60g,Banana:50g,Limão:1un', meio);
    testar(`${nome}: custo, margem e lucro calculados enquanto preenche`, /€/.test(meio.custo) && /%/.test(meio.margem) && /€/.test(meio.lucro) && /Custo fechado/.test(meio.chips), meio);
    await page.click('#fr-guardar'); cliques++; await page.waitForTimeout(250);
    const seg = (Date.now() - t0) / 1000;
    const fim = await page.evaluate(() => { const r = appState.recipes.find(x => x.name === 'Latte de morango'); return { r, aberta: !document.getElementById('recipe-modal').classList.contains('hidden'), rasc: localStorage.getItem('ds_ficha_rasc_' + ((typeof dataOwnerId !== 'undefined' && dataOwnerId) || 'local')) }; });
    testar(`${nome}: ficha guardada com PVP, categoria e 4 ingredientes; rascunho apagado`, fim.r && fim.r.pvp === 4.5 && fim.r.category === 'Cafés' && fim.r.ingredients.length === 4 && !fim.aberta && !fim.rasc, fim);
    console.log(`  ${nome}: ${cliques} cliques, ${teclas} teclas, ${seg.toFixed(1)} s (robô)`);
    testar(`${nome}: ficha com 4 ingredientes em 2 cliques, sem rolar para cima`, cliques === 2 && meio.scroll === 0, { cliques, scroll: meio.scroll });

    if (w < 500) {
        // rascunho: Esc fecha sem perguntar e sem perder; ao abrir de novo, continua
        await page.evaluate(() => openRecipeModal('BAR')); await page.waitForTimeout(150);
        await escreve(page, 'Chá gelado'); await tecla(page, 'Enter'); await escreve(page, '3'); await tecla(page, 'Enter');
        await escreve(page, 'lim'); await page.waitForTimeout(80); await tecla(page, 'Enter'); await tecla(page, 'Enter'); await page.waitForTimeout(500);
        await tecla(page, 'Escape'); await page.waitForTimeout(200);
        const esc = await page.evaluate(() => ({ fechou: document.getElementById('recipe-modal').classList.contains('hidden'), pergunta: !!document.querySelector('#ds-dlg.on') }));
        testar('Esc fecha a ficha sem perguntar e guarda o rascunho', esc.fechou && !esc.pergunta, esc);
        await page.evaluate(() => openRecipeModal('BAR')); await page.waitForTimeout(150);
        const of = await page.evaluate(() => document.getElementById('fr-rasc-w').textContent);
        await page.click('#fr-rasc-ok'); await page.waitForTimeout(150);
        const ret = await page.evaluate(() => [document.getElementById('recipe-name').value, document.getElementById('recipe-pvp').value, [...document.querySelectorAll('#recipe-ingredients-list .ing-name')].map(i => i.value).join(',')]);
        testar('ao abrir de novo oferece o rascunho e continua de onde estava', /Chá gelado/.test(of) && ret[0] === 'Chá gelado' && ret[1] === '3' && ret[2] === 'Limão', { of, ret });
        // insumo novo sem sair da ficha
        await page.click('#fr-q'); await escreve(page, 'Xarope de lavanda'); await page.waitForTimeout(100);
        const sug = await page.evaluate(() => document.getElementById('fr-sug').textContent);
        await tecla(page, 'Enter'); await escreve(page, '12.9'); await tecla(page, 'Tab'); await escreve(page, '700'); await tecla(page, 'Enter');
        await escreve(page, '20'); await tecla(page, 'Enter'); await page.waitForTimeout(200);
        const nv = await page.evaluate(() => ({ i: appState.inventory.find(x => x.name === 'Xarope de lavanda'), n: document.querySelectorAll('#recipe-ingredients-list .ingredient-row').length, chips: document.getElementById('fr-chips').textContent }));
        testar('cria insumo novo sem sair da ficha (preço e unidade) e adiciona-o', /Criar insumo/.test(sug) && nv.i && nv.i.unit === 'ml' && nv.i.price === 12.9 && nv.i.priceQty === 700 && nv.n === 2 && /Custo fechado/.test(nv.chips), { sug, nv });
        // o que falta não bloqueia o rascunho
        await page.fill('#recipe-pvp', ''); await page.waitForTimeout(600);
        const falta = await page.evaluate(() => ({ chips: document.getElementById('fr-chips').textContent, rasc: JSON.parse(localStorage.getItem('ds_ficha_rasc_' + ((typeof dataOwnerId !== 'undefined' && dataOwnerId) || 'local')) || 'null') }));
        testar('"Falta PVP" aparece e o rascunho continua guardado', /Falta PVP/.test(falta.chips) && falta.rasc && falta.rasc.name === 'Chá gelado', falta);
        await page.evaluate(() => { document.getElementById('recipe-modal').dataset.dsSujo = ''; });
        await tecla(page, 'Escape');
        // copiar uma ficha existente
        await page.evaluate(() => openRecipeModal('BAR')); await page.waitForTimeout(150);
        await page.click('#fr-rasc-x').catch(() => {});
        await page.click('#fr-dup'); await page.waitForTimeout(100); await escreve(page, 'galão'); await tecla(page, 'Enter'); await page.waitForTimeout(200);
        const cp = await page.evaluate(() => [document.getElementById('recipe-id').value, document.getElementById('recipe-name').value, document.getElementById('recipe-pvp').value, document.querySelectorAll('#recipe-ingredients-list .ingredient-row').length]);
        await page.click('#fr-guardar'); await page.waitForTimeout(200);
        const cps = await page.evaluate(() => ({ orig: appState.recipes.find(x => x.id === 'rec_orig'), copia: appState.recipes.find(x => x.name === 'Galão (cópia)') }));
        testar('copiar ficha cria uma nova com os mesmos ingredientes e preço; a original não muda', cp[0] === '' && cp[1] === 'Galão (cópia)' && cps.copia && cps.copia.id !== 'rec_orig' && cps.copia.ingredients.length === 2 && cps.copia.pvp === 1.8 && JSON.stringify(cps.orig.ingredients) === JSON.stringify([{ name: 'Leite', quantity: 200, unit: 'ml' }, { name: 'Café em grão', quantity: 8, unit: 'g' }]) && cps.orig.name === 'Galão', { cp, cps });
        // editar e guardar sem mudar nada: ingredientes, preço, nome e passos ficam iguais
        await page.evaluate(() => editRecipe('rec_orig')); await page.waitForTimeout(200);
        const ed = await page.evaluate(() => ({ nomeTopo: document.getElementById('recipe-name').getBoundingClientRect().top, barra: document.getElementById('fr-margem').textContent }));
        await page.click('#fr-guardar'); await page.waitForTimeout(200);
        const de = await page.evaluate(() => appState.recipes.find(x => x.id === 'rec_orig'));
        testar('editar e guardar sem mudanças mantém os dados da ficha', de.name === 'Galão' && de.pvp === 1.8 && de.category === 'Cafés' && de.size === '250 ml' && JSON.stringify(de.ingredients) === JSON.stringify(ORIG.ingredients) && JSON.stringify(de.steps) === JSON.stringify(ORIG.steps) && /%/.test(ed.barra), { de, ed });
        // novo insumo começa pelo nome
        await page.evaluate(() => openInventoryModal()); await page.waitForTimeout(200);
        testar('novo insumo abre com o cursor no nome', await page.evaluate(() => document.activeElement.id === 'inv-name'));
    }
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
