// "Comprar já" (18/12/2026; plano único 28/12/2026): do site à janela de pagamento, sem passar pelo teste grátis e sem voltar a perguntar o plano.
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

// 1. página comercial: um plano só, com "Comprar já" e "Experimentar"
await page.goto('file://' + path.join(raiz, 'conhecer/index.html')); await page.waitForTimeout(500);
const site = await page.evaluate(() => {
    const planos = [...document.querySelectorAll('.planos .pl')].map(pl => ({ n: pl.querySelector('h3').textContent, comprar: (pl.querySelector('a[data-comprar]') || {}).getAttribute?.('href'), trial: !!pl.querySelector('a[href="../#criar-conta"]') }));
    const hero = [...document.querySelectorAll('.hero .ctas a')].map(a => a.textContent.trim());
    return { planos, hero, toggle: !!document.querySelector('.toggle button[data-p="ano"]') };
});
testar('um plano só com "Comprar já" e "Experimentar 14 dias grátis" (o outro cartão é o arranque)', site.planos.length === 2 && site.planos[0].comprar === '../#comprar=unico' && site.planos[0].trial && /Arranque/.test(site.planos[1].n), site.planos);
testar('sem escolha mensal/anual', !site.toggle);
testar('topo da página: Experimentar e Comprar já', site.hero.includes('Experimentar 14 dias grátis') && site.hero.includes('Comprar já'), site.hero);

// 2. app: a compra fica guardada e o registo diz o que vai pagar
await page.goto('file://' + path.join(raiz, 'index.html') + '#comprar=unico'); await page.waitForTimeout(1500);
const app = await page.evaluate(() => ({ hash: location.hash, guardado: dsComprarIntencao(), aviso: (document.getElementById('ds-comprar-aviso') || {}).textContent || '', registo: !document.getElementById('auth-form-first').classList.contains('hidden') }));
testar('a compra fica guardada (plano único, mensal)', app.guardado && app.guardado.p === 'unico' && app.guardado.per === 'mes' && app.hash === '', app);
testar('abre logo o criar conta e mostra 120 € no 1.º pagamento e 20 € depois', app.registo && /120 € \(100 € de arranque \+ 20 € do mês\), depois 20 € por mês/.test(app.aviso), app);
await page.reload(); await page.waitForTimeout(1200);
testar('depois de recarregar a escolha continua', await page.evaluate(() => { const x = dsComprarIntencao(); return !!x && x.p === 'unico' && /120 €/.test((document.getElementById('ds-comprar-aviso') || {}).textContent || ''); }));
// links antigos do site (#comprar=cafe-ano) também levam ao plano único
await page.goto('file://' + path.join(raiz, 'index.html') + '#comprar=cafe-ano'); await page.waitForTimeout(1200);
testar('link antigo (#comprar=cafe-ano) leva ao plano único, sem preço antigo', await page.evaluate(() => { const x = dsComprarIntencao(); const t = (document.getElementById('ds-comprar-aviso') || {}).textContent || ''; return !!x && x.p === 'unico' && !/149|Café/.test(t); }));

// 3. depois de entrar: cai na janela de pagamento do plano escolhido, sem perguntar outra vez
const pag = await page.evaluate(async () => {
    window.__pedidos = [];
    window.pagEscolher = async (p, per) => { __pedidos.push(p + '-' + per); dsModal('pag-modal', '<p>Pagamento de teste</p>'); };
    currentUser = { id: 'teste', email: 'teste@exemplo.invalid' };
    await dsComprarAbrir();
    return { pedidos: __pedidos, depois: dsComprarIntencao() };
});
testar('após entrar abre o pagamento do plano único (1 vez)', JSON.stringify(pag.pedidos) === JSON.stringify(['unico-mes']), pag);
testar('a escolha é apagada depois de a janela de pagamento abrir', pag.depois === null, pag);

// 4. "Prefiro experimentar" limpa a compra e fica o registo normal (14 dias com tudo)
await page.goto('file://' + path.join(raiz, 'index.html') + '#comprar=unico'); await page.waitForTimeout(1200);
const tr = await page.evaluate(() => { dsComprarCancelar(); return { x: dsComprarIntencao(), aviso: !!document.getElementById('ds-comprar-aviso') }; });
testar('"Prefiro experimentar 14 dias grátis" volta ao registo normal', tr.x === null && !tr.aviso, tr);
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`);
process.exit(falhas ? 1 : 0);
