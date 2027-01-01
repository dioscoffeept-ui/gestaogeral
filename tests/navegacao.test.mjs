// Etapa 2 (27/12/2026): menu lateral no computador, barra curta + menu completo no telemóvel, Início com os números
// do dia, "Para tratar" e "Site". Dados só no navegador (cópia de teste). Uso: node tests/navegacao.test.mjs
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

// ===================================================================== COMPUTADOR
{
    const page = await abrir(1280, 860);
    const nav = await page.evaluate(() => [...document.querySelectorAll('#ds-lado > .it')].map(b => b.querySelector('span').textContent));
    testar('menu lateral fixo com Início, Fichas, Ingredientes, Vendas, Faturas, Balcão, Equipa, Site, Para tratar', JSON.stringify(nav) === JSON.stringify(['Início', 'Fichas', 'Ingredientes e custos', 'Vendas', 'Faturas', 'Balcão', 'Equipa', 'Site', 'Para tratar']), nav);
    testar('o menu de cima saiu no computador e a barra de baixo não aparece', !(await visivel(page, '#main-nav')) && !(await visivel(page, '#ds-nav2')) && await visivel(page, '#ds-lado'));
    testar('o botão "?" do topo saiu', await page.evaluate(() => !document.getElementById('ds-ajuda')));
    testar('Início ativo e marcado (aria-current)', await page.evaluate(() => { const b = document.querySelector('#ds-lado .it.on'); return b && b.dataset.k === 'home' && b.getAttribute('aria-current') === 'page'; }));
    for (const [k, tab] of [['fichas', 'tab-bar'], ['ingredientes', 'tab-inventory'], ['vendas', 'tab-sales'], ['balcao', 'tab-balcao'], ['equipa', 'tab-equipa'], ['site', 'tab-site'], ['tratar', 'tab-tratar'], ['home', 'tab-home']]) {
        await page.click(`#ds-lado [data-k="${k}"]`); await page.waitForTimeout(250);
        const a = await aba(page), on = await page.evaluate(() => [...document.querySelectorAll('#ds-lado .it.on')].map(b => b.dataset.k));
        testar(`1 clique em "${k}" abre a página e só ela fica ativa`, (a === tab || (k === 'fichas' && /tab-(bar|kitchen)/.test(a))) && on.length === 1 && on[0] === k, { a, on });
    }
    await page.click('#ds-lado [data-k="faturas"]'); await page.waitForTimeout(250);
    testar('Faturas abre a lista de faturas (pagas e por pagar)', await page.evaluate(() => !document.getElementById('allinv-modal').classList.contains('hidden')));
    await page.evaluate(() => closeAllInvoices());
    // números do dia
    const h = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ds-hoje .k')].map(k => [k.dataset.k, k.innerText.replace(/\s+/g, ' ')])));
    testar('Início: ontem 25,00 € e 10 produtos vendidos', /25,00 €/.test(h.ontem || '') && /10 produtos vendidos/.test(h.ontem || ''), h.ontem);
    const mg = await page.evaluate(() => { const r = appState.recipes[0], m = recipeMargin(r); return m && Math.round(m.pct); });
    testar('Início: margem de ontem pelas fichas vendidas', new RegExp('Margem de ontem ' + mg + '%').test(h.margem || ''), { h: h.margem, mg });
    testar('Início: por pagar 150,50 €, 2 faturas, 1 em atraso (120,00 €)', /150,50 €/.test(h.pagar || '') && /2 faturas · 1 em atraso \(120,00 €\)/.test(h.pagar || ''), h.pagar);
    testar('Início: reservas de hoje 2, 6 pessoas, 1 por confirmar', /Reservas hoje 2 6 pessoas · 1 por confirmar/.test(h.reservas || ''), h.reservas);
    testar('Início: stock baixo 1 (Café em grão)', /Stock baixo 1 Café em grão/.test(h.stock || ''), h.stock);
    const tr = await page.evaluate(() => [...document.querySelectorAll('#ds-hoje .ds-tr')].map(d => d.querySelector('.tx').innerText.split('\n')[0] + ' → ' + d.querySelector('button').textContent));
    testar('Início: "Para tratar" com botão direto (stock e reserva incluídos)', tr.some(t => /abaixo do mínimo → Ver e encomendar/.test(t)) && tr.some(t => /reserva por confirmar → Confirmar/.test(t)), tr);
    testar('a contagem "Para tratar" do menu bate com a lista', await page.evaluate(() => +(document.querySelector('#ds-lado [data-k="tratar"] .ds-n') || {}).textContent === dsPorTratar().length));
    testar('a lista antiga "Para tratar" não aparece repetida', await page.evaluate(() => ![...document.querySelectorAll('#ds-tarefas .border-slate-200')].some(e => e.offsetParent)));
    // botões diretos
    await page.click('#ds-hoje .ds-tr:has-text("reserva por confirmar") button'); await page.waitForTimeout(350);
    testar('"Confirmar" abre o Balcão nas reservas', (await aba(page)) === 'tab-balcao' && await page.evaluate(() => [...document.querySelectorAll('#balcao-reservas button')].some(b => b.offsetParent && /Confirmar/.test(b.textContent))));
    await page.click('#ds-lado [data-k="home"]'); await page.waitForTimeout(250);
    await page.click('#ds-hoje .k[data-k="stock"]'); await page.waitForTimeout(400);
    testar('"Stock baixo" abre os ingredientes já filtrados abaixo do mínimo', (await aba(page)) === 'tab-inventory' && await page.evaluate(() => document.querySelector('#stk-dash [data-f="baixo"]').classList.contains('on')));
    // não perder o que está a fazer ao trocar de página
    await page.fill('#inv-search', 'Leite'); await page.waitForTimeout(150);
    await page.click('#ds-lado [data-k="fichas"]'); await page.waitForTimeout(200);
    await page.click('#ds-lado [data-k="ingredientes"]'); await page.waitForTimeout(250);
    testar('trocar de página e voltar: a pesquisa dos ingredientes continua lá', await page.evaluate(() => document.getElementById('inv-search').value === 'Leite'));
    await page.click('#ds-lado [data-k="equipa"]'); await page.waitForTimeout(250);
    await page.evaluate(() => { try { eqVer('tips'); } catch (_) {} }); await page.click('#ds-lado [data-k="home"]'); await page.waitForTimeout(150); await page.click('#ds-lado [data-k="equipa"]'); await page.waitForTimeout(250);
    testar('Equipa volta ao separador onde estava (Tips)', await page.evaluate(() => eqVista === 'tips'));
    testar('trocar de página não muda os dados', await page.evaluate(() => appState.inventory.length === 2 && appState.recipes.length === 1 && appState.purchases.length === 3 && appState.reservas.length === 2));
    // Site
    await page.click('#ds-lado [data-k="site"]'); await page.waitForTimeout(250);
    testar('Site: reservas e horário ligados ao Balcão, com botões, abaixo de "O seu site"', await page.evaluate(() => { const t = document.getElementById('tab-site').innerText, meu = document.getElementById('site-meu'), rv = document.getElementById('site-rv'); return /O seu site/.test(t) && /Reservas pelo site/.test(t) && /Horário das reservas/.test(t) && !!(meu && rv && meu.compareDocumentPosition(rv) & 4) && rv.querySelectorAll('button').length >= 2; }));
    testar('o título do topo acompanha a página (Site)', await page.evaluate(() => document.getElementById('ds-onde').textContent === 'Site'));
    await page.click('#ds-lado [data-k="home"]'); await page.waitForTimeout(300);
    await page.screenshot({ path: '/tmp/work/e2-computador.png' });
    await page.close();
}
// sem Balcão e num plano mais pequeno
{
    const page = await abrir(1280, 860, { balcao: false, plano: 'expresso' });
    const r = await page.evaluate(() => ({ nav: [...document.querySelectorAll('#ds-lado .it')].map(b => b.dataset.k), lock: [...document.querySelectorAll('#ds-lado .it .fa-lock')].map(i => i.closest('.it').dataset.k), k: [...document.querySelectorAll('#ds-hoje .k')].map(k => k.dataset.k) }));
    testar('Balcão desligado: sai do menu e o Início não mostra reservas', !r.nav.includes('balcao') && !r.k.includes('reservas'), r);
    testar('plano sem stock nem vendas: o menu mostra o cadeado e o Início não mostra esses números', r.lock.includes('ingredientes') && r.lock.includes('vendas') && !r.k.includes('stock') && !r.k.includes('ontem'), r);
    await page.close();
}
// ===================================================================== TELEMÓVEL
{
    const page = await abrir(390, 844);
    const bar = await page.evaluate(() => [...document.querySelectorAll('#ds-nav2 button')].map(b => b.dataset.k));
    testar('telemóvel: barra curta Início, Fichas, Ingredientes, Equipa, Menu (01/01/2027: Equipa no lugar de Vendas)', JSON.stringify(bar) === JSON.stringify(['home', 'fichas', 'ingredientes', 'equipa', '__menu']), bar);
    testar('telemóvel: sem menu lateral nem menu de cima', !(await visivel(page, '#ds-lado')) && !(await visivel(page, '#main-nav')));
    testar('telemóvel: o "Menu" mostra quantos há para tratar', await page.evaluate(() => +document.querySelector('#ds-nav2 [data-k="__menu"] .ds-n').textContent === dsPorTratar().length));
    await page.tap('#ds-nav2 [data-k="__menu"]'); await page.waitForTimeout(250);
    const m = await page.evaluate(() => [...document.querySelectorAll('#ds-menu2 .it')].map(b => b.dataset.k));
    testar('o menu completo tem tudo (as 9 + Fidelidade e Fornecedores)', ['home', 'fichas', 'ingredientes', 'vendas', 'faturas', 'balcao', 'equipa', 'site', 'tratar', 'fidelidade', 'fornecedores'].every(k => m.includes(k)), m);
    await page.screenshot({ path: '/tmp/work/e2-telemovel-menu.png' });
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    testar('Esc fecha o menu', !(await visivel(page, '#ds-menu2')));
    await page.tap('#ds-nav2 [data-k="__menu"]'); await page.waitForTimeout(200);
    await page.tap('#ds-menu2 [data-k="vendas"]'); await page.waitForTimeout(300);
    testar('escolher no menu: fecha e abre a página (Vendas), e o botão Menu fica ativo', (await aba(page)) === 'tab-sales' && !(await visivel(page, '#ds-menu2')) && await page.evaluate(() => document.querySelector('#ds-nav2 [data-k="__menu"]').classList.contains('on')));
    await page.tap('#ds-nav2 [data-k="equipa"]'); await page.waitForTimeout(300);
    testar('1 toque em Equipa abre a equipa e fica ativo', (await aba(page)) === 'tab-equipa' && await page.evaluate(() => document.querySelector('#ds-nav2 [data-k="equipa"]').classList.contains('on')));
    await page.tap('#ds-nav2 [data-k="home"]'); await page.waitForTimeout(300);
    const cobre = await page.evaluate(() => { const b = document.getElementById('ds-nav2').getBoundingClientRect(); const l = [...document.querySelectorAll('#ds-hoje button, #tab-home button')].filter(x => x.offsetParent); window.scrollTo(0, document.body.scrollHeight); const u = l[l.length - 1].getBoundingClientRect(); return u.bottom <= b.top + 1; });
    testar('telemóvel: a barra de baixo não tapa o último botão do Início', cobre);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100);
    await page.screenshot({ path: '/tmp/work/e2-telemovel.png' });
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
