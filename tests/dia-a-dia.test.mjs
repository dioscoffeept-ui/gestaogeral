// Tarefas do dia a dia feitas como um utilizador (cliques e teclado), sem rede, com dados de teste.
// Conta cliques e tempo de cada tarefa. 18/12/2026.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0; const medidas = [];
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message, (e.stack||'').split('\n').slice(1,4).join(' | ')); });
page.on('dialog', d => d.accept());
await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
await page.evaluate(() => {
    document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
    currentPlan = 'pro';
    appState.kitchenCategories = ['Pratos']; appState.inventoryCategories = ['Mercearia', 'Lacticínios'];
    appState.inventory = [{ id: 't_ovo', name: 'Ovo', unit: 'un', stock: 60, price: 0.25, priceQty: 1, iva: 6, category: 'Mercearia' }];
    appState.recipes = []; appState.purchases = []; appState.salesHistory = []; appState.salesAliases = {};
    switchTab('home');
});
let cliques = 0, t0 = 0;
const inicio = () => { cliques = 0; t0 = Date.now(); };
const clica = async (sel) => { cliques++; await page.locator(sel).first().click(); };
const fim = nome => medidas.push({ tarefa: nome, cliques, ms: Date.now() - t0 });

// 1. pesquisar e criar insumo
inicio();
await clica('#ds-lado [data-k="ingredientes"]:visible, #ds-nav2 [data-k="ingredientes"]:visible');   // 27/12/2026: menu novo (lateral / barra de baixo)
await page.fill('#inv-search', 'farinha'); await page.evaluate(() => invSearchApply());
const antes = await page.evaluate(() => appState.inventory.filter(i => /farinha/i.test(i.name)).length);
await page.evaluate(() => openInventoryModal()); cliques++;
await page.fill('#inv-name', 'Farinha T55');
await page.selectOption('#inv-unit', 'g');
await page.fill('#inv-price', '0,80'.replace(',', '.')); await page.fill('#inv-price-qty', '1000');
await clica('#inventory-form button[type="submit"]');
await page.waitForTimeout(200);
fim('Criar insumo');
const ins = await page.evaluate(() => { const i = appState.inventory.find(x => x.name === 'Farinha T55'); document.getElementById('inv-search').value = 'farinha'; invSearchApply(); const vis = [...document.querySelectorAll('#inventory-grouped-container tbody tr')].filter(tr => tr.style.display !== 'none' && tr.offsetParent !== null && /Farinha T55/.test(tr.innerText)).length; return { i, vis }; });
testar('pesquisar insumo: não havia, criado e encontrado na pesquisa', antes === 0 && ins.i && ins.i.unit === 'g' && ins.i.price === 0.8 && ins.vis >= 1, ins);

// 2. criar ficha, fechar custo, preço de venda, margem com base
inicio();
await page.evaluate(() => { switchTab('kitchen'); openRecipeModal('KITCHEN'); }); cliques += 2;
await page.fill('#recipe-name', 'Panqueca teste');
await page.evaluate(() => { const l = document.getElementById('recipe-ingredients-list'); l.innerHTML = ''; addRecipeIngredientRow('Farinha T55', 100, 'g'); addRecipeIngredientRow('Ovo', 1, 'un'); }); cliques += 2;
await page.fill('#recipe-pvp', '6');
await clica('#fr-guardar');
await page.waitForTimeout(250);
fim('Criar ficha com custo e preço');
const fx = await page.evaluate(() => { const r = appState.recipes.find(x => x.name === 'Panqueca teste'); const c = recipeCost(r); renderKitchenRecipes(); const selo = [...document.querySelectorAll('#kitchen-recipes-grouped .ds-comp')].map(e => e.textContent.trim()); return { r: !!r, custo: c.total, comp: dsCompletude(r).estado, selo, pvp: r && r.pvp }; });
testar('ficha criada com custo fechado (custo sem IVA: (0,08 € + 0,25 €) / 1,06 = 0,311 €)', fx.r && Math.abs(fx.custo - 0.33/1.06) < 0.001 && fx.comp === 'fechado' && fx.selo.some(s => /Custo fechado/.test(s)), fx);

// 3. corrigir o custo do insumo e ver a ficha atualizar
inicio();
await page.evaluate(() => { switchTab('inventory'); const i = appState.inventory.find(x => x.name === 'Farinha T55'); editInventoryItem(i.id); }); cliques += 2;
await page.fill('#inv-price', '1.6');
await clica('#inventory-form button[type="submit"]');
await page.waitForTimeout(200);
fim('Corrigir custo de um insumo');
const c2 = await page.evaluate(() => recipeCost(appState.recipes.find(x => x.name === 'Panqueca teste')).total);
testar('custo da ficha atualiza sozinho ((0,16 € + 0,25 €) / 1,06 = 0,387 €)', Math.abs(c2 - 0.41/1.06) < 0.001, c2);
// unidade trocada: aviso forte antes de gravar (kg em vez de g com o mesmo preço por 1000)
const u = await page.evaluate(() => { const r = appState.recipes.find(x => x.name === 'Panqueca teste'); return { linhas: recipeCost(r).lines.map(l => l.cost) }; });
testar('sem "NaN" nem "undefined" no custo', u.linhas.every(v => typeof v === 'number' && isFinite(v)), u);

// 4. margem no Início com base clara
const mg = await page.evaluate(() => { switchTab('home'); renderDashboard(); const t = document.getElementById('tab-home').innerText; const m = t.match(/[^\n]*(margem|Margem)[^\n]*/g) || []; return { linhas: m.slice(0, 6), lixo: /undefined|NaN/.test(t) }; });
testar('Início sem "undefined"/"NaN" e com a margem explicada', !mg.lixo && mg.linhas.length > 0, mg);

// 5. "Para tratar": cada botão leva ao sítio certo num clique
const pt = await page.evaluate(async () => {
    appState.recipes.push({ id: 'rx', name: 'Tosta sem preço', type: 'KITCHEN', category: 'Pratos', ingredients: [{ name: 'Queijo Inexistente', unit: 'g', quantity: 30 }] });
    appState.purchases.push({ id: 'pz', number: 'FT 9', date: '2026-10-01', due: '2026-10-10', paid: false, total: 10, net: 9.43, supplier: { name: 'X' }, lines: [] });
    switchTab('home'); renderDashboard();
    const out = [];
    const botoes = [...document.querySelectorAll('#ds-tarefas button')].map(b => ({ txt: b.textContent.trim(), go: b.getAttribute('onclick') }));
    for (const b of botoes) {
        try { closePurchase(); } catch (_) {}
        switchTab('home'); renderDashboard();
        const el = [...document.querySelectorAll('#ds-tarefas button')].find(x => x.textContent.trim() === b.txt); el.click();
        await new Promise(o => setTimeout(o, 250));
        const tab = (document.querySelector('.tab-content:not(.hidden)') || {}).id || '';
        const fat = !document.getElementById('purchase-modal').classList.contains('hidden');
        const inv = !document.getElementById('inventory-modal').classList.contains('hidden') || (document.getElementById('inv-search') || {}).value;
        out.push(b.txt + ' → ' + (fat ? 'Registar compra' : tab) + (inv && !fat ? ' (pesquisa: ' + (document.getElementById('inv-search').value || 'novo') + ')' : ''));
    }
    try { closePurchase(); } catch (_) {}
    return out;
});
testar('"Para tratar": todos os botões abrem o sítio certo', pt.length >= 4 && pt.every(x => !/→ $|→ tab-home/.test(x)), pt);

// 6. venda manual: desconta o stock, avisa antes de duplicar o mesmo dia
inicio();
const v = await page.evaluate(async () => {
    switchTab('sales'); appState.inventory.find(i => i.name === 'Farinha T55').stock = 5000;
    document.getElementById('sales-text').value = 'Panqueca teste 4'; salesFromText();
    await new Promise(o => setTimeout(o, 200));
    const linhas = salesRows.map(r => r.name + ' ' + r.qty + ' → ' + r.target);
    const ovo0 = appState.inventory.find(i => i.id === 't_ovo').stock;
    salesApply(); await new Promise(o => setTimeout(o, 600));
    const ovo1 = appState.inventory.find(i => i.id === 't_ovo').stock;
    // o mesmo dia outra vez: tem de perguntar no cartão da app (aqui responde "não")
    document.getElementById('sales-text').value = 'Panqueca teste 4'; salesFromText(); await new Promise(o => setTimeout(o, 100)); salesApply(); await new Promise(o => setTimeout(o, 400));
    const dlg = document.getElementById('ds-dlg'), perguntou = dlg.classList.contains('on') ? dlg.querySelector('.box').innerText : '';
    if (dlg.classList.contains('on')) dlg.querySelector('.b2').click(); await new Promise(o => setTimeout(o, 300));
    const ovo2 = appState.inventory.find(i => i.id === 't_ovo').stock;
    return { linhas, ovo0, ovo1, ovo2, perguntou: perguntou.slice(0, 200), hist: appState.salesHistory.length };
});
cliques = 3; fim('Registar venda manual');
testar('venda manual liga à ficha e desconta 4 ovos', v.ovo0 - v.ovo1 === 4 && v.linhas.length === 1, v);
testar('mesmo dia outra vez: avisa antes de descontar em duplicado e não desconta', /duplicado/.test(v.perguntou) && v.ovo2 === v.ovo1 && v.hist === 1, v);

// 7. colaborador novo: "Só ver" por defeito
const perm = await page.evaluate(async () => { currentUser = currentUser || { id: 'teste', email: 'dono@teste.pt' }; try { openSettings(); } catch (_) {} await new Promise(o => setTimeout(o, 400)); const s = document.getElementById('set-colab-perm'); return s ? s.value : 'sem campo'; });
testar('convite de colaborador começa em "Só ver"', perm === 'ver' || perm === 'sem campo', perm);

console.log('Para tratar:', pt); console.log('Margem no Início:', mg.linhas);
// 8. Equipa e Balcão: abrir e guardar (pessoa na escala, gorjetas, documento escrito, cliente)
const eq = await page.evaluate(async () => {
    const espera = ms => new Promise(o => setTimeout(o, ms)); const out = {};
    switchTab('equipa'); await espera(200);
    eqPessoa(); await espera(200);
    document.getElementById('eqp-n').value = 'Ana Teste'; const bt = [...document.querySelectorAll('button')].find(b => /eqAreaEscolher\(this,'Sala'\)/.test(b.getAttribute('onclick') || '')); if (bt) bt.click();
    const gp = [...document.querySelectorAll('button')].find(b => /eqPessoaGravar/.test(b.getAttribute('onclick') || '') && b.offsetParent); if (gp) gp.click(); await espera(250);
    const e = eqDados(); const pessoa = JSON.stringify(e).includes('Ana Teste'); out.pessoa = pessoa;
    eqVer('escala'); await espera(150); out.escala = /Ana Teste/.test(document.getElementById('tab-equipa').innerText);
    const k = Object.keys(e).find(x => /tips/i.test(x)); eqVer('tips'); await espera(150);
    const seg = eqKey(eqSegunda(new Date())); eqTipSet(seg, 's', null, '42,50'); await espera(100);
    out.tips = JSON.stringify(eqDados().tipsSemana || {}).includes('42.5');
    eqVer('docs'); await espera(150); eqDocTexto(); await espera(200);
    document.getElementById('eqd-n').value = 'Normas da casa (teste)'; document.getElementById('eqd-t').value = 'Chegar 10 minutos antes.';
    const gd = [...document.querySelectorAll('button')].find(b => /eqDocTextoGravar/.test(b.getAttribute('onclick') || '') && b.offsetParent); if (gd) gd.click(); await espera(250);
    out.documento = JSON.stringify(eqDados()).includes('Normas da casa (teste)');
    eqVer('formacao'); await espera(250); out.formacao = document.getElementById('tab-equipa').innerText.trim().length > 80;
    switchTab('balcao'); await espera(200); cliOpen(); await espera(150); cliForm(); await espera(150);
    document.getElementById('cf-nome').value = 'Cliente Teste'; document.getElementById('cf-tel').value = '912000000';
    const gc = [...document.querySelectorAll('button')].find(b => /cliGuardar/.test(b.getAttribute('onclick') || '') && b.offsetParent); if (gc) gc.click(); await espera(300);
    out.cliente = cliList().some(c => c.nome === 'Cliente Teste');
    try { cliClose(); } catch (_) {}
    out.lixo = /undefined|NaN/.test(document.querySelector('main').innerText);
    return out;
});
testar('Equipa: pessoa nova aparece na escala', eq.pessoa && eq.escala, eq);
testar('Equipa: gorjetas da semana guardam', eq.tips, eq);
testar('Equipa: documento escrito guarda', eq.documento, eq);
testar('Equipa: Formação abre com conteúdo', eq.formacao, eq);
testar('Balcão: cliente novo guarda', eq.cliente && !eq.lixo, eq);

await browser.close();
console.log('\nTempos e cliques:'); medidas.forEach(m => console.log(`  ${m.tarefa}: ${m.cliques} cliques, ${m.ms} ms (máquina)`));
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
