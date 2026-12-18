// "Comprar já" (18/12/2026): do site à janela de pagamento, sem passar pelo teste grátis e sem voltar a perguntar o plano.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'pt-PT' });
const page = await ctx.newPage();
page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|googletagmanager/, r => r.abort());

// 1. página comercial: duas escolhas em cada plano; o anual muda o link
await page.goto('file://' + path.join(raiz, 'conhecer/index.html')); await page.waitForTimeout(500);
const site = await page.evaluate(() => {
    const planos = [...document.querySelectorAll('.planos .pl')].map(pl => ({ n: pl.querySelector('h3').textContent, comprar: (pl.querySelector('a[data-comprar]') || {}).getAttribute?.('href'), trial: !!pl.querySelector('a[href="../#criar-conta"]') }));
    document.querySelector('.toggle button[data-p="ano"]').click();
    const anual = [...document.querySelectorAll('a[data-comprar]')].map(a => a.getAttribute('href'));
    const hero = [...document.querySelectorAll('.hero .ctas a')].map(a => a.textContent.trim());
    return { planos, anual, hero };
});
testar('cada plano tem "Comprar já" e "Experimentar 14 dias grátis"', site.planos.length === 3 && site.planos.every(p => p.comprar && p.trial), site.planos);
testar('mensal por defeito: Expresso, Café e PRO', JSON.stringify(site.planos.map(p => p.comprar)) === JSON.stringify(['../#comprar=gratis-mes', '../#comprar=cafe-mes', '../#comprar=pro-mes']), site.planos);
testar('ao escolher "Anual" o Comprar já leva o anual', JSON.stringify(site.anual) === JSON.stringify(['../#comprar=gratis-ano', '../#comprar=cafe-ano', '../#comprar=pro-ano']), site.anual);
testar('topo da página: Experimentar e Comprar já', site.hero.includes('Experimentar 14 dias grátis') && site.hero.includes('Comprar já'), site.hero);

// 2. app: o plano fica guardado e o registo diz o que vai comprar
await page.goto('file://' + path.join(raiz, 'index.html') + '#comprar=cafe-ano'); await page.waitForTimeout(1500);
const app = await page.evaluate(() => ({ hash: location.hash, guardado: dsComprarIntencao(), aviso: (document.getElementById('ds-comprar-aviso') || {}).textContent || '', registo: !document.getElementById('auth-form-first').classList.contains('hidden') }));
testar('o plano escolhido fica guardado (Café anual)', app.guardado && app.guardado.p === 'cafe' && app.guardado.per === 'ano' && app.hash === '', app);
testar('abre logo o criar conta e mostra "Vai comprar: plano Café · anual · 149 €"', app.registo && /Café · anual · 149 €/.test(app.aviso), app);
// recarregar (ex.: voltou do e-mail do código) não perde a escolha
await page.reload(); await page.waitForTimeout(1200);
testar('depois de recarregar a escolha continua', await page.evaluate(() => { const x = dsComprarIntencao(); return !!x && x.p === 'cafe' && /149 €/.test((document.getElementById('ds-comprar-aviso') || {}).textContent || ''); }));

// 3. depois de entrar: cai na janela de pagamento do plano escolhido, sem perguntar outra vez
const pag = await page.evaluate(async () => {
    window.__pedidos = [];
    window.pagEscolher = async (p, per) => { __pedidos.push(p + '-' + per); dsModal('pag-modal', '<p>Pagamento de teste</p>'); };
    currentUser = { id: 'teste', email: 'teste@exemplo.invalid' };
    await dsComprarAbrir();
    return { pedidos: __pedidos, depois: dsComprarIntencao() };
});
testar('após entrar abre o pagamento do Café anual (1 vez)', JSON.stringify(pag.pedidos) === JSON.stringify(['cafe-ano']), pag);
testar('a escolha é apagada depois de a janela de pagamento abrir', pag.depois === null, pag);

// 4. "Prefiro experimentar" limpa a compra e fica o registo normal (14 dias PRO)
await page.goto('file://' + path.join(raiz, 'index.html') + '#comprar=pro-mes'); await page.waitForTimeout(1200);
const tr = await page.evaluate(() => { dsComprarCancelar(); return { x: dsComprarIntencao(), aviso: !!document.getElementById('ds-comprar-aviso') }; });
testar('"Prefiro experimentar 14 dias grátis" volta ao registo normal', tr.x === null && !tr.aviso, tr);
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
