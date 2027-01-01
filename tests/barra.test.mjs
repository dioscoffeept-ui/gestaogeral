// Parte 4 (01/01/2027): barra de baixo personalizável. Por defeito Início, Fichas, Ingredientes, Equipa + Menu;
// a pessoa escolhe 2 a 4 funções e a ordem (arrastar ou setas). Aparência igual, sem vidro. Uso: node tests/barra.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
async function abrir(w, h, opt = {}) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(opt => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = opt.plano || 'pro'; dsAcesso.balcao = opt.balcao !== false; dsAcesso.pos = false;
        const ontem = isoD(new Date(Date.now() - 864e5)), hoje = isoD(new Date()), antes = isoD(new Date(Date.now() - 10 * 864e5));
        appState.inventory = [
            { id: 'i_cafe', name: 'Café em grão', unit: 'g', stock: 300, minStock: 1000, price: 18, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Mercearia' },
            { id: 'i_leite', name: 'Leite', unit: 'ml', stock: 20000, minStock: 5000, price: 0.8, priceQty: 1000, priceHasIva: false, iva: 6, category: 'Laticínios' }];
        appState.recipes = [{ id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [{ name: 'Café em grão', quantity: 8, unit: 'g' }, { name: 'Leite', quantity: 150, unit: 'ml' }] }];
        appState.barCategories = ['Cafés'];
        appState.salesHistory = [{ id: 'sh1', reportDate: ontem, appliedAt: ontem + 'T22:00:00', items: [{ name: 'Cappuccino', qty: 10, target: 'rec:r_cap' }] }];
        appState.purchases = [{ id: 'p1', number: 'FT 1', date: antes, due: antes, total: 120, paid: false, lines: [] }, { id: 'p2', number: 'FT 2', date: hoje, total: 30.5, paid: false, lines: [] }, { id: 'p3', number: 'FT 3', date: antes, total: 99, paid: true, lines: [] }];
        appState.reservas = [{ id: 'rv1', nome: 'Marta', pessoas: 4, data: hoje, hora: '13:00', estado: 'confirmada' }, { id: 'rv2', nome: 'Rui', pessoas: 2, data: hoje, hora: '20:30', estado: 'pendente' }];
        try { balcaoAplicar(); } catch (_) {}
        switchTab('home');
    }, opt);
    await page.waitForTimeout(500);
    return page;
}
const visivel = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }, sel);
const aba = page => page.evaluate(() => { const v = [...document.querySelectorAll('.tab-content')].find(el => !el.classList.contains('hidden')); return v ? v.id : ''; });

import fs from 'node:fs'; fs.mkdirSync('/tmp/p4', { recursive: true });

const barra = page => page.evaluate(() => [...document.querySelectorAll('#ds-nav2 > button')].map(b => b.dataset.k));
{
    const page = await abrir(390, 844);
    testar('por defeito: Início, Fichas, Ingredientes, Equipa e Menu', JSON.stringify(await barra(page)) === '["home","fichas","ingredientes","equipa","__menu"]', await barra(page));
    const st = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('ds-nav2')); return { bf: s.backdropFilter, bg: s.backgroundColor, r: s.borderRadius, cols: s.gridTemplateColumns.split(' ').length }; });
    testar('aparência atual: fundo sólido, sem vidro, cantos retos, 5 colunas', (!st.bf || st.bf === 'none') && /rgb\(255, 255, 255\)/.test(st.bg) && parseFloat(st.r) === 0 && st.cols === 5, st);
    await page.tap('#ds-nav2 [data-k="__menu"]'); await page.waitForTimeout(250);
    testar('Vendas continua no Menu', await page.evaluate(() => !!document.querySelector('#ds-menu2 .it[data-k="vendas"]')));
    testar('o Menu tem "Personalizar a barra"', await visivel(page, '#ds-menu2 [data-k="__barra"]'));
    await page.tap('#ds-menu2 [data-k="__barra"]'); await page.waitForTimeout(250);
    testar('abre o editor (cartão da app, não janela do navegador)', await visivel(page, '#ds-barra-ed') && !(await visivel(page, '#ds-menu2')));
    const ed = page => page.evaluate(() => ({ na: [...document.querySelectorAll('#ds-barra-ed .dbp-na li')].map(l => l.dataset.k), fora: [...document.querySelectorAll('#ds-barra-ed .dbp-fora li')].map(l => l.dataset.k), prev: document.querySelectorAll('#ds-barra-ed .dbp-prev span').length }));
    let e = await ed(page);
    testar('editor: mostra as 4 na barra e as outras para juntar', e.na.join() === 'home,fichas,ingredientes,equipa' && e.fora.includes('vendas') && e.prev === 5, e);
    testar('editor: com 4 não deixa juntar mais', await page.evaluate(() => [...document.querySelectorAll('#ds-barra-ed .poe')].every(b => b.disabled)));
    // trocar Ingredientes por Vendas
    await page.tap('#ds-barra-ed .tira[data-k="ingredientes"]'); await page.waitForTimeout(80);
    await page.tap('#ds-barra-ed .poe[data-k="vendas"]'); await page.waitForTimeout(80);
    e = await ed(page);
    testar('tirar Ingredientes e pôr Vendas', e.na.join() === 'home,fichas,equipa,vendas' && e.fora.includes('ingredientes'), e);
    // subir Vendas com as setas
    await page.tap('#ds-barra-ed li[data-k="vendas"] .sobe'); await page.waitForTimeout(80);
    e = await ed(page);
    testar('seta para cima muda a ordem', e.na.join() === 'home,fichas,vendas,equipa', e);
    // arrastar Início para o fim pela pega
    const pg = await page.locator('#ds-barra-ed li[data-k="home"] .pega').boundingBox();
    const alt = (await page.locator('#ds-barra-ed li[data-k="fichas"]').boundingBox()).height + 6;
    await page.mouse.move(pg.x + pg.width / 2, pg.y + pg.height / 2); await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(pg.x + pg.width / 2, pg.y + pg.height / 2 + alt * 3 * i / 6); await page.waitForTimeout(20); }
    const durante = await page.evaluate(() => document.querySelector('#ds-barra-ed li[data-k="home"]').classList.contains('arr'));
    await page.mouse.up(); await page.waitForTimeout(120);
    e = await ed(page);
    testar('arrastar pela pega (a linha segue o dedo) põe Início no fim', durante && e.na.join() === 'fichas,vendas,equipa,home', { durante, e });
    // mínimo 2
    await page.tap('#ds-barra-ed .tira[data-k="vendas"]'); await page.tap('#ds-barra-ed .tira[data-k="equipa"]'); await page.waitForTimeout(80);
    e = await ed(page);
    testar('mínimo de 2: não deixa tirar mais e avisa', e.na.length === 2 && await page.evaluate(() => [...document.querySelectorAll('#ds-barra-ed .tira')].every(b => b.disabled) && /pelo menos 2/.test(document.getElementById('ds-barra-ed').textContent)), e);
    await page.tap('#ds-barra-ed .poe[data-k="vendas"]'); await page.tap('#ds-barra-ed .poe[data-k="equipa"]'); await page.waitForTimeout(80);
    await page.tap('#ds-barra-ed [data-a="guardar"]'); await page.waitForTimeout(250);
    testar('guardar: a barra muda logo e o Menu fica no fim', JSON.stringify(await barra(page)) === '["fichas","home","vendas","equipa","__menu"]', await barra(page));
    testar('guardar: aviso curto a confirmar', await page.evaluate(() => /Barra guardada/.test(document.body.textContent)));
    await page.tap('#ds-nav2 [data-k="vendas"]'); await page.waitForTimeout(300);
    testar('tocar em Vendas na barra abre as vendas e fica ativo', (await aba(page)) === 'tab-sales' && await page.evaluate(() => document.querySelector('#ds-nav2 [data-k="vendas"]').classList.contains('on')));
    // traço do ativo acompanha a posição
    const tr = await page.evaluate(() => { const n = document.getElementById('ds-nav2'), cs = getComputedStyle(n, '::before'), m = new DOMMatrixReadOnly(cs.transform), b = n.querySelector('[data-k="vendas"]').getBoundingClientRect(), r = n.getBoundingClientRect(); return { c: m.m41 + parseFloat(cs.left) + parseFloat(cs.width) / 2, b: b.left - r.left + b.width / 2 }; });
    testar('o traço café fica por cima do botão ativo', Math.abs(tr.c - tr.b) < 2, tr);
    // 3 funções: barra com 4 colunas
    await page.evaluate(() => { localStorage.setItem(dsBarraTeste.chave(), '["home","equipa","balcao"]'); dsNavPintar(); }); await page.waitForTimeout(150);
    const c3 = await page.evaluate(() => ({ k: [...document.querySelectorAll('#ds-nav2 > button')].map(b => b.dataset.k), cols: getComputedStyle(document.getElementById('ds-nav2')).gridTemplateColumns.split(' ').length, w: [...document.querySelectorAll('#ds-nav2 > button')].map(b => Math.round(b.getBoundingClientRect().width)) }));
    testar('com 3 funções: 4 botões largos a ocupar a barra', c3.k.join() === 'home,equipa,balcao,__menu' && c3.cols === 4 && c3.w.every(w => w >= 90), c3);
    // repor
    await page.evaluate(() => dsBarraEditar()); await page.waitForTimeout(150);
    await page.tap('#ds-barra-ed [data-a="repor"]'); await page.tap('#ds-barra-ed [data-a="guardar"]'); await page.waitForTimeout(200);
    testar('repor o habitual volta a Início, Fichas, Ingredientes, Equipa', JSON.stringify(await barra(page)) === '["home","fichas","ingredientes","equipa","__menu"]', await barra(page));
    await page.evaluate(() => { localStorage.setItem(dsBarraTeste.chave(), '["home","fichas","vendas","equipa"]'); dsNavPintar(); dsBarraEditar(); }); await page.waitForTimeout(200);
    await page.waitForTimeout(400); await page.screenshot({ path: '/tmp/p4/editor-tel.png' });
    await page.evaluate(() => dsModalFechar('ds-barra-ed')); await page.waitForTimeout(100);
    await page.screenshot({ path: '/tmp/p4/barra-tel.png' });
    await page.evaluate(() => document.documentElement.classList.add('dark')); await page.evaluate(() => dsBarraEditar()); await page.waitForTimeout(200);
    await page.screenshot({ path: '/tmp/p4/editor-tel-escuro.png' });
    await page.close();
}
// Balcão desligado: escolhido mas não existe -> sai da barra sem partir nada; Equipa inexistente -> Vendas
{
    const page = await abrir(390, 844, { balcao: false });
    await page.evaluate(() => { localStorage.setItem(dsBarraTeste.chave(), '["home","balcao"]'); dsNavPintar(); }); await page.waitForTimeout(150);
    const k = await barra(page);
    testar('função escolhida que esta conta não tem (Balcão desligado) sai e a barra completa até 2', !k.includes('balcao') && k.length === 3 && k[0] === 'home', k);
    await page.evaluate(() => { localStorage.removeItem(dsBarraTeste.chave()); const n = document.getElementById('nav-equipa'); if (n) n.remove(); dsNavPintar(); }); await page.waitForTimeout(150);
    testar('sem Equipa na conta: por defeito fica Vendas no lugar', JSON.stringify(await barra(page)) === '["home","fichas","ingredientes","vendas","__menu"]', await barra(page));
    await page.close();
}
// cada pessoa tem a sua barra
{
    const page = await abrir(390, 844);
    const r = await page.evaluate(() => { localStorage.setItem(dsBarraTeste.chave(), '["home","site"]'); const a = dsBarraKeys().join(); currentUser = { id: 'outra-pessoa' }; const b = dsBarraKeys().join(); currentUser = null; return { a, b }; });
    testar('a escolha é de cada pessoa (outra pessoa vê o habitual)', r.a === 'home,site' && r.b === 'home,fichas,ingredientes,equipa', r);
    await page.close();
}
// teclado e menos movimento
{
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); currentPlan = 'pro'; switchTab('home'); dsBarraEditar(); }); await page.waitForTimeout(200);
    testar('teclado: o foco começa na primeira pega', await page.evaluate(() => document.activeElement.classList.contains('pega')));
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(80);
    testar('teclado: seta para baixo na pega muda a ordem', await page.evaluate(() => dsBarraTeste.sel().join() === 'fichas,home,ingredientes,equipa' && document.activeElement.closest('li').dataset.k === 'home'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    testar('Esc fecha o editor sem guardar', !(await page.evaluate(() => document.getElementById('ds-barra-ed').classList.contains('on'))) && JSON.stringify(await barra(page)) === '["home","fichas","ingredientes","equipa","__menu"]');
    await page.evaluate(() => dsBarraEditar()); await page.waitForTimeout(100);
    testar('editor abre no topo (título e pré-visualização à vista) com botão de fechar', await page.evaluate(() => { const d = document.querySelector('#ds-barra-ed > div'); return d.scrollTop === 0 && !!d.querySelector('.x[data-a="fechar"]'); }));
    await page.click('#ds-barra-ed .x'); await page.waitForTimeout(80);
    testar('o botão fechar fecha', !(await page.evaluate(() => document.getElementById('ds-barra-ed').classList.contains('on'))));
    const tr = await page.evaluate(() => getComputedStyle(document.getElementById('ds-nav2'), '::before').transitionDuration);
    testar('menos movimento: o traço da barra não anima', /^0s/.test(tr), tr);
    await page.close();
}
// computador: menu lateral igual (a barra de baixo não aparece)
{
    const page = await abrir(1280, 860);
    testar('computador: menu lateral como estava, sem barra de baixo', await visivel(page, '#ds-lado') && !(await visivel(page, '#ds-nav2')));
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
