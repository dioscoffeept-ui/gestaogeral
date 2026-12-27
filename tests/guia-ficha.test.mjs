// Etapa 3 (27/12/2026): ficha nova em menos de 60 s (do Início, pelo menu novo, com 4 ingredientes que já existem),
// e o guia de 3 passos na primeira vez de cada aba, com seta no botão certo, "Não mostrar outra vez" por utilizador,
// rever pelo menu (sem "?"), e ecrãs vazios com a ação principal. Dados só no navegador. Uso: node tests/guia-ficha.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const srv = http.createServer((q, r) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const URL0 = `http://127.0.0.1:${srv.address().port}/index.html?t=1`;
const browser = await chromium.launch();
const INV = [
    { id: 't_leite', name: 'Leite', unit: 'ml', stock: 6000, price: 0.79, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Laticínios' },
    { id: 't_cafe', name: 'Café em grão', unit: 'kg', stock: 3, price: 18, priceQty: 1, iva: 6, priceHasIva: true, category: 'Mercearia' },
    { id: 't_mor', name: 'Morango', unit: 'g', stock: 1000, price: 3.99, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Fruta' },
    { id: 't_ban', name: 'Banana', unit: 'g', stock: 1000, price: 1.29, priceQty: 1000, iva: 6, priceHasIva: true, category: 'Fruta' },
    { id: 't_lim', name: 'Limão', unit: 'un', stock: 20, price: 0.25, priceQty: 1, iva: 6, priceHasIva: true, category: 'Fruta' }];
async function abrir(ctx, opt = {}) {
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => localStorage.setItem('ds_lang', 'pt'));
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|\/sw\.js/, r => r.abort());
    await page.goto(URL0); await page.waitForTimeout(1500);
    await page.evaluate(([inv, opt]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentUser = { id: opt.user || 'u_ana' };
        appState.barCategories = ['Cafés', 'Smoothies']; appState.kitchenCategories = ['Pratos'];
        appState.inventory = opt.vazio ? [] : JSON.parse(JSON.stringify(inv)); appState.recipes = []; appState.purchases = []; appState.salesHistory = []; appState.reservas = []; appState.equipa = undefined; appState.vendasPeriodo = undefined;
        if (opt.semGuias) { appState.uiGuias = { [currentUser.id]: { bar: 1, kitchen: 1, inventory: 1, sales: 1, fidelidade: 1, balcao: 1, equipa: 1, faturas: 1 } }; }
        try { balcaoAplicar(); } catch (_) {}
        switchTab('home');
    }, [INV, opt]);
    await page.waitForTimeout(300);
    return page;
}

// ===================================================================== FICHA NOVA: DO INÍCIO À FICHA GUARDADA
// ritmo de uma pessoa: 0,2 s por tecla, 1,5 s por clique ou toque (procurar o botão) e 1 s para pensar em cada campo
for (const [w, h, nome] of [[1280, 860, 'computador'], [390, 844, 'telemóvel']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    const page = await abrir(ctx, { semGuias: true });
    let cliques = 0, teclas = 0, campos = 0; const t0 = Date.now();
    const clica = async sel => { cliques++; if (w < 500) await page.tap(sel); else await page.click(sel); await page.waitForTimeout(150); };
    const escreve = async s => { teclas += s.length; await page.keyboard.type(s, { delay: 10 }); };
    const enter = async () => { teclas++; await page.keyboard.press('Enter'); await page.waitForTimeout(60); };
    await clica(w < 500 ? '#ds-nav2 [data-k="fichas"]' : '#ds-lado [data-k="fichas"]');
    await clica('#bar-recipes-grouped .us-vazio .us-b1, button:has-text("Nova Receita do Bar")');
    const foco = await page.evaluate(() => document.activeElement.id);
    campos++; await escreve('Latte de morango'); await enter();
    campos++; await escreve('4,5'); await enter();
    for (const [q, qt] of [['leite', '200'], ['morango', '60'], ['banana', '50'], ['limao', '1']]) { campos += 2; await escreve(q); await page.waitForTimeout(80); await enter(); await escreve(qt); await enter(); }
    const meio = await page.evaluate(() => ({ custo: document.getElementById('fr-custo').textContent, margem: document.getElementById('fr-margem').textContent, lucro: document.getElementById('fr-lucro').textContent, chips: document.getElementById('fr-chips').textContent, barra: (() => { const r = document.getElementById('fr-barra').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; })() }));
    await clica('#fr-guardar'); await page.waitForTimeout(200);
    const robo = (Date.now() - t0) / 1000, pessoa = teclas * 0.2 + cliques * 1.5 + campos * 1;
    const r = await page.evaluate(() => appState.recipes.find(x => x.name === 'Latte de morango'));
    console.log(`  ${nome}: ${cliques} cliques, ${teclas} teclas → ritmo de pessoa ≈ ${pessoa.toFixed(0)} s (robô ${robo.toFixed(1)} s)`);
    testar(`${nome}: abre a ficha nova com o cursor no nome`, foco === 'recipe-name', foco);
    testar(`${nome}: custo, margem, lucro e completude à vista enquanto preenche`, /€/.test(meio.custo) && /%/.test(meio.margem) && /€/.test(meio.lucro) && /Custo fechado/.test(meio.chips) && meio.barra, meio);
    testar(`${nome}: guardada com PVP 4,50 € e 4 ingredientes`, r && r.pvp === 4.5 && r.ingredients.length === 4, r);
    testar(`${nome}: do Início à ficha guardada em 3 cliques e < 60 s ao ritmo de uma pessoa`, cliques === 3 && pessoa < 60, { cliques, pessoa });
    await ctx.close();
}

// ===================================================================== GUIA NA PRIMEIRA VEZ DE CADA ABA
{
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await abrir(ctx, { vazio: true });
    const ABAS = [['fichas', 'bar', /Nova Receita|Criar a primeira ficha/], ['ingredientes', 'inventory', /^$|inv-search/], ['vendas', 'sales', /Importar vendas/], ['balcao', 'balcao', /Nova reserva/], ['equipa', 'equipa', /^Pessoa$/]];
    for (const [k, aba, rx] of ABAS) {
        await page.click(`#ds-lado [data-k="${k}"]`); await page.waitForTimeout(800);
        const g = await page.evaluate(aba => { const c = document.querySelector('#tab-' + aba + ' .dsg'); const a = document.querySelector('.dsg-alvo'); const s = document.querySelector('.dsg-seta');
            return { card: !!c && !c.classList.contains('mini'), passos: c ? c.querySelectorAll('.dsg-p button').length : 0, seta: s && s.innerText.trim(), alvo: a ? (a.innerText || '').trim() || a.id : null }; }, aba);
        testar(`${k}: primeira vez mostra o guia de 3 passos com a seta "Comece aqui" no botão certo`, g.card && g.passos === 3 && g.seta === 'Comece aqui' && rx.test(g.alvo || ''), g);
    }
    await page.click('#ds-lado [data-k="home"]'); await page.waitForTimeout(200);
    await page.evaluate(() => switchTab('fidelidade')); await page.waitForTimeout(800);
    testar('fidelidade: guia com seta em "Criar o primeiro cartão"', await page.evaluate(() => !!document.querySelector('#tab-fidelidade .dsg') && /Criar/.test((document.querySelector('.dsg-alvo') || {}).innerText || '')));
    await page.click('#ds-lado [data-k="faturas"]'); await page.waitForTimeout(300);
    testar('faturas sem nenhuma: frase curta e "Registar a primeira fatura"', await page.evaluate(() => /Ainda sem faturas/.test(document.getElementById('allinv-modal').innerText) && !!document.querySelector('#allinv-vazio button')));
    await page.click('#allinv-vazio button'); await page.waitForTimeout(600);
    testar('faturas: o guia aparece dentro de "Registar compra" com a seta', await page.evaluate(() => !!document.querySelector('#purchase-modal .dsg') && !!document.querySelector('.dsg-seta')));
    await page.evaluate(() => { try { closePurchase(); } catch (_) {} const m = document.getElementById('purchase-modal'); m.classList.add('hidden'); m.classList.remove('flex'); });
    // tocar num passo aponta o botão desse passo
    await page.click('#ds-lado [data-k="vendas"]'); await page.waitForTimeout(500);
    await page.click('#tab-sales .dsg .dsg-p button[data-k="2"]'); await page.waitForTimeout(600);
    testar('passo sem botão no ecrã (ainda sem vendas): explica numa frase em vez de apontar', await page.evaluate(() => /Feche o custo das fichas/.test(document.getElementById('ds-toast2').textContent)));
    await page.click('#tab-sales .dsg .dsg-p button[data-k="0"]'); await page.waitForTimeout(700);
    testar('tocar no passo 1 aponta "Importar vendas", com o nome do passo na seta', await page.evaluate(() => document.querySelector('.dsg-alvo') && /Importar vendas/.test(document.querySelector('.dsg-alvo').innerText) && /Importe as vendas/.test(document.querySelector('.dsg-seta').innerText)));
    await page.screenshot({ path: '/tmp/work/e3-guia-computador.png' });
    // não mostrar outra vez (por utilizador)
    await page.click('#tab-sales .dsg [data-a="nao"]'); await page.waitForTimeout(200);
    testar('"Não mostrar outra vez" fecha e diz onde rever', await page.evaluate(() => !document.querySelector('#tab-sales .dsg') && /Rever o guia desta página/.test(document.getElementById('ds-toast2').textContent)));
    await page.click('#ds-lado [data-k="home"]'); await page.click('#ds-lado [data-k="vendas"]'); await page.waitForTimeout(500);
    testar('ao voltar às Vendas o guia já não aparece', await page.evaluate(() => !document.querySelector('#tab-sales .dsg')));
    testar('fica guardado na conta para este utilizador', await page.evaluate(() => !!(appState.uiGuias && appState.uiGuias.u_ana && appState.uiGuias.u_ana.sales)));
    await page.evaluate(() => { currentUser = { id: 'u_rui' }; switchTab('home'); switchTab('sales'); }); await page.waitForTimeout(500);
    testar('outra pessoa da equipa ainda vê o guia', await page.evaluate(() => !!document.querySelector('#tab-sales .dsg')));
    await page.evaluate(() => { document.querySelector('#tab-sales .dsg [data-a="nao"]').click(); currentUser = { id: 'u_ana' }; switchTab('home'); switchTab('sales'); }); await page.waitForTimeout(400);
    // rever: discreto, no fim do menu; sem "?" no topo
    testar('sem botão "?" no topo', await page.evaluate(() => !document.getElementById('ds-ajuda')));
    await page.click('#ds-lado [data-k="__guia"]'); await page.waitForTimeout(400);
    testar('"Rever o guia desta página" no menu volta a mostrar o guia', await page.evaluate(() => document.querySelectorAll('#tab-sales .dsg .dsg-p button').length === 3));
    await page.click('#ds-lado [data-k="site"]'); await page.waitForTimeout(300);
    testar('páginas sem guia (Site) não mostram o "Rever o guia"', await page.evaluate(() => !document.querySelector('#ds-lado [data-k="__guia"]')));
    await ctx.close();
}
// ===================================================================== TELEMÓVEL: rever pelo menu, estados vazios
{
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await abrir(ctx, { vazio: true, semGuias: true });
    await page.tap('#ds-nav2 [data-k="ingredientes"]'); await page.waitForTimeout(500);
    testar('telemóvel: guia já visto não aparece', await page.evaluate(() => !document.querySelector('#tab-inventory .dsg')));
    const vz = await page.evaluate(() => { const v = document.querySelector('#tab-inventory .us-vazio'); return v && v.offsetParent && [...v.querySelectorAll('button')].map(b => b.innerText.trim()); });
    testar('telemóvel: ingredientes vazios com frase curta e ação principal', vz && /Registar fatura/.test(vz.join()) && /Novo ingrediente/.test(vz.join()), vz);
    await page.tap('#ds-nav2 [data-k="__menu"]'); await page.waitForTimeout(250);
    testar('telemóvel: "Rever o guia desta página" no fim do menu', await page.evaluate(() => !!document.querySelector('#ds-menu2 [data-k="__guia"]')));
    await page.tap('#ds-menu2 [data-k="__guia"]'); await page.waitForTimeout(500);
    testar('telemóvel: rever fecha o menu e mostra o guia dos Ingredientes', await page.evaluate(() => !document.getElementById('ds-menu2').classList.contains('on') && !!document.querySelector('#tab-inventory .dsg')));
    await page.screenshot({ path: '/tmp/work/e3-guia-telemovel.png' });
    await page.evaluate(() => { document.querySelector('#tab-inventory .dsg').remove(); switchTab('bar'); }); await page.waitForTimeout(300);
    await page.tap('#bar-recipes-grouped .us-vazio .us-b1'); await page.waitForTimeout(300);
    await page.keyboard.type('Galão'); await page.keyboard.press('Enter'); await page.keyboard.type('1,8'); await page.keyboard.press('Enter'); await page.keyboard.type('leite'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.keyboard.type('200');
    await page.screenshot({ path: '/tmp/work/e3-ficha-telemovel.png' });
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
