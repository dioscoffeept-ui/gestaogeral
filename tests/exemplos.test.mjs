// Parte 2 (02/01/2027): café de exemplo sem conta (?exemplo=cafe) e a secção "Veja antes de decidir" na página comercial.
// O exemplo abre sem sessão, tem fichas de café e brunch com o custo fechado, equipa/escala/tips/reservas/vendas
// inventadas à volta de hoje, e nada vai para o servidor. Uso: node tests/exemplos.test.mjs  (CAPTURAS=pasta)
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();

// ---- o ficheiro do exemplo
const base = JSON.parse(fs.readFileSync(path.join(raiz, 'exemplo/cafe.json'), 'utf8'));
testar('exemplo/cafe.json: 17 fichas de café, bebidas frias, pastelaria e brunch; nenhuma pizza nem prato da Beach Pizza', base.recipes.length === 17 && base.recipes.every(r => ['Cafés', 'Bebidas frias', 'Pastelaria', 'Brunch'].includes(r.category)) && !/pizza|beach/i.test(JSON.stringify(base)), base.recipes.map(r => r.category));
testar('exemplo/cafe.json: só fornecedores de exemplo (sem NIF nem moradas)', base.suppliers.every(s => /exemplo/.test(s.name) && !s.nif && !s.address));

async function abrir(w, h, url) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, serviceWorkers: 'block' });
    const page = await ctx.newPage(), pedidos = [];
    page.on('pageerror', e => { if (/Failed to fetch|Service worker/i.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    page.on('request', r => { if (/supabase\.co|diostock\.pt/.test(r.url())) pedidos.push(r.method() + ' ' + r.url()); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); } catch (_) {} });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|plausible/, r => r.abort());
    await page.goto(BASE + url); await page.waitForTimeout(3000);
    return { ctx, page, pedidos };
}

// ===================================================================== app de exemplo no computador
{
    const { ctx, page, pedidos } = await abrir(1280, 900, '?exemplo=cafe');
    const e = await page.evaluate(() => ({ auth: !document.getElementById('auth-screen') || document.getElementById('auth-screen').classList.contains('hidden'), emp: currentEmpresa, n: appState.recipes.length, barra: (document.getElementById('ex-barra') || {}).textContent || '', entrou: document.body.classList.contains('ds-entrou') }));
    testar('abre sem sessão: sem ecrã de entrada, "Café de exemplo", barra "Mexa à vontade: nada é guardado"', e.auth && e.entrou && e.emp === 'Café de exemplo' && e.n === 17 && /nada é guardado/.test(e.barra) && /Criar a minha conta/.test(e.barra), e);
    const custos = await page.evaluate(() => appState.recipes.map(r => { const c = recipeCost(r); return [r.name, !!(c && c.known && !(c.missing && c.missing.length)), c && Math.round(c.total * 100) / 100]; }));
    testar('todas as 17 fichas com o custo fechado', custos.every(c => c[1] && c[2] > 0), custos.filter(c => !c[1]));
    const avo = custos.find(c => c[0] === 'Avocado Toast com Ovo');
    testar('ex.: Avocado Toast com Ovo custa 1,60 € por porção', avo && avo[2] === 1.6, avo);
    // as outras partes têm dados à volta de hoje
    const d = await page.evaluate(() => { const hoje = new Date(), k = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0'); const e = appState.equipa; return { staff: e.staff.length, esc: Object.keys(e.escala[k] || {}).length, pub: eqEstadoSemana(eqKey(eqSegunda(hoje))).k, tips: Object.keys(e.tips).length, res: appState.reservas.filter(r => r.data >= k).length, vend: Object.keys(appState.vendasPeriodo.dias).length }; });
    testar('equipa de 5 com escala de hoje publicada, tips, reservas a seguir a hoje e 70 dias de vendas', d.staff === 5 && d.esc === 5 && d.pub === 'pub' && d.tips > 20 && d.res > 5 && d.vend === 70, d);
    await page.evaluate(() => switchTab('sales')); await page.waitForTimeout(500);
    testar('Vendas: o painel mostra números do exemplo', await page.evaluate(() => !!document.querySelector('#vpn-painel .kp')));
    await page.evaluate(() => { eqVista = 'tips'; switchTab('equipa'); eqTipsPainel(true); }); await page.waitForTimeout(500);
    testar('Equipa → Tips → Painel: funciona no exemplo', await page.evaluate(() => !!document.querySelector('#eq-corpo .tp-kp')));
    await page.evaluate(() => eqTipsPainel(false));
    // mexer e guardar: nada vai para o servidor
    const antes = pedidos.length;
    await page.evaluate(() => { appState.recipes[0].pvp = 2.5; saveStorage(); }); await page.waitForTimeout(2500);
    testar('guardar no exemplo não faz nenhum pedido ao servidor', pedidos.length === antes && pedidos.length === 0, pedidos.slice(0, 4));
    testar('o estado diz "Exemplo: não é guardado"', /Exemplo: não é guardado/.test(await page.evaluate(() => (document.getElementById('save-status') || {}).textContent || '')));
    if (CAPS) { await page.evaluate(() => { switchTab('kitchen'); openRecipeViewModal('rec_demo_brunch_2'); }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(CAPS, 'exemplo-app-computador.png') }); }
    // sair: nada fica no aparelho
    await page.goto(BASE + 'conhecer/'); await page.waitForTimeout(800);
    testar('ao sair do exemplo não fica nada guardado neste aparelho', await page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('ds_exemplo_cafe'))));
    await ctx.close();
}
// ===================================================================== telemóvel
{
    const { ctx, page } = await abrir(390, 844, '?exemplo=cafe');
    testar('telemóvel: o exemplo abre e a barra cabe no ecrã', await page.evaluate(() => { const b = document.getElementById('ex-barra').getBoundingClientRect(); return currentEmpresa === 'Café de exemplo' && b.left >= 0 && b.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth + 1; }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'exemplo-app-telemovel.png') });
    await ctx.close();
}
// ===================================================================== a app normal continua igual
{
    const { ctx, page } = await abrir(1280, 900, '');
    testar('sem ?exemplo: a app pede para entrar, como sempre', await page.evaluate(() => !window.DS_EXEMPLO && !document.body.classList.contains('ds-exemplo') && !document.getElementById('ex-barra') && currentEmpresa === ''));
    await ctx.close();
}
// ===================================================================== página comercial
{
    const { ctx, page } = await abrir(1280, 900, 'conhecer/');
    const s = await page.evaluate(() => { const x = document.getElementById('exemplos'); return x ? { t: x.textContent.replace(/\s+/g, ' '), links: [...x.querySelectorAll('a')].map(a => a.getAttribute('href')), imgs: [...x.querySelectorAll('img')].map(i => [i.getAttribute('src'), i.naturalWidth]) } : null; });
    testar('página comercial: secção "Veja antes de decidir" com o café de exemplo e o restaurante de exemplo (BBrunch)', !!s && /Café de exemplo/.test(s.t) && /Restaurante de exemplo: BBrunch/.test(s.t), s && s.t.slice(0, 200));
    testar('links: app de exemplo sem conta, site do café de exemplo e site do restaurante de exemplo', !!s && s.links.includes('../?exemplo=cafe') && s.links.includes('https://diostock.pt/s/dio-stock/') && s.links.includes('restaurante/'), s && s.links);
    testar('capturas reais carregam (ficha, site do café de exemplo, site do restaurante de exemplo)', !!s && s.imgs.length === 3 && s.imgs.every(([, w]) => w > 0), s && s.imgs);
    testar('preço: 20 € por mês + 100 € de arranque', !!s && /20 € por mês, tudo incluído, mais 100 € de arranque/.test(s.t));
    testar('menu do topo com "Exemplos" e link no início para a app de exemplo', await page.evaluate(() => !![...document.querySelectorAll('.top nav a')].find(a => a.getAttribute('href') === '#exemplos') && !!document.querySelector('.hero a[href="../?exemplo=cafe"]')));
    if (CAPS) { await page.evaluate(() => document.getElementById('exemplos').scrollIntoView()); await page.waitForTimeout(400); await page.screenshot({ path: path.join(CAPS, 'conhecer-exemplos-computador.png') }); }
    await ctx.close();
    const t = await abrir(390, 844, 'conhecer/');
    await t.page.evaluate(() => document.getElementById('exemplos').scrollIntoView()); await t.page.waitForTimeout(400);
    testar('telemóvel: a secção cabe no ecrã', await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (CAPS) await t.page.screenshot({ path: path.join(CAPS, 'conhecer-exemplos-telemovel.png'), fullPage: false });
    await t.ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
