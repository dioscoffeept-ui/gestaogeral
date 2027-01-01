// Página de acesso nova e abertura (30/12/2026). Sem rede: o Supabase fica bloqueado.
// Uso: node tests/acesso.test.mjs
import { chromium, devices } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
await new Promise(r => srv.once('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const pt = () => { try { localStorage.setItem('ds_lang', 'pt'); } catch (_) {} };
async function abrir(opts = {}, init) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'pt-PT', ...opts });
    const page = await ctx.newPage(); const erros = []; page.on('pageerror', e => erros.push(e.message));
    await page.addInitScript(pt); if (init) await page.addInitScript(init);
    const rede = []; await page.route(/supabase\.co/, r => { rede.push(r.request().url()); r.abort(); });
    await page.route(/fonts\.g/, r => r.abort());
    return { ctx, page, erros, rede };
}

// ---------------------------------------------------------------- abertura
{
    // 01/01/2027: abertura de cerca de 2 s (o teste liga o tempo real; noutros testes fecha logo)
    const { ctx, page, erros } = await abrir({}, () => { window.__dsAbreReal = true; });
    await page.goto(BASE, { waitUntil: 'commit' });
    await page.waitForSelector('#ds-abre .ab-ic', { timeout: 3000 });
    const el = await page.evaluate(() => { const d = document.getElementById('ds-abre'); return { vapor: !!d.querySelector('.ab-vapor, [class*="vapor"]'), anel: getComputedStyle(d.querySelector('.ab-anel')).animationName, linha: getComputedStyle(d.querySelector('.ab-linha i')).animationName, barra: getComputedStyle(d.querySelector('.nm-b')).animationName, ic: getComputedStyle(d.querySelector('.ab-ic')).animationName, logo: d.querySelector('.ab-ic path').getAttribute('d').slice(0, 24) }; });
    testar('abertura: sem fumo/vapor no D', !el.vapor, el);
    testar('abertura: D assenta, anel, nome, apóstrofo e linha animados', el.ic === 'abIc' && el.anel === 'abAnel' && el.linha === 'abLinha' && el.barra === 'abBarra', el);
    testar('abertura: logótipo igual ao da marca (mesmo desenho do D)', el.logo === 'M285.94,221.79h-71.81v14', el.logo);
    await page.waitForTimeout(700);
    testar('abertura: a meio (0,7 s) a marca está à vista', await page.evaluate(() => { const d = document.getElementById('ds-abre'); return !!d && !d.classList.contains('sai') && +getComputedStyle(d.querySelector('.ab-ic')).opacity > .9; }));
    await page.waitForFunction(() => !document.getElementById('ds-abre'), null, { timeout: 6000 });
    const ms = await page.evaluate(() => { const a = performance.getEntriesByName('ds-abre')[0], b = performance.getEntriesByName('ds-abre-sai')[0]; return a && b ? Math.round(b.startTime - a.startTime) : -1; });
    testar(`abertura: fica ${(ms / 1000).toFixed(2)} s e desaparece em 0,3 s (total entre 1,8 e 2,2 s)`, ms + 300 >= 1800 && ms + 300 <= 2200, ms);
    testar('abertura: a decisão de entrar já estava tomada', await page.evaluate(() => window.__dsAuthPronto === true));
    await page.reload(); await page.waitForTimeout(300);
    testar('abertura: recarregar na mesma sessão não repete', await page.evaluate(() => !document.getElementById('ds-abre')));
    testar('abertura: sem erros', erros.length === 0, erros);
    await ctx.close();
}
{
    const { ctx, page } = await abrir({}, () => { window.__dsAbreReal = true; localStorage.setItem('diostock-tema', 'escuro'); });
    await page.goto(BASE, { waitUntil: 'commit' }); await page.waitForSelector('#ds-abre .ab-ic', { timeout: 3000 });
    testar('abertura: tema escuro logo desde o início (sem clarão claro)', await page.evaluate(() => document.documentElement.classList.contains('dark') && getComputedStyle(document.getElementById('ds-abre')).backgroundColor !== 'rgb(246, 243, 240)'));
    await ctx.close();
}
{
    const { ctx, page } = await abrir({}, () => { window.__dsAbreReal = true; });
    await page.goto(BASE, { waitUntil: 'commit' });
    await page.waitForSelector('#ds-abre', { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.mouse.click(50, 50).catch(() => {});
    await page.waitForTimeout(400);
    testar('abertura: toque salta (mesmo com a animação de 2 s a meio)', await page.evaluate(() => !document.getElementById('ds-abre')));
    await ctx.close();
}
{
    // sem internet simulado no navegador (o servidor de teste é local)
    const { ctx, page } = await abrir({}, () => { window.__off = true; Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => !window.__off }); });
    await page.goto(BASE).catch(() => {}); await page.waitForTimeout(1600);
    testar('sem internet: fica a identidade com aviso e "Tentar outra vez"', await page.evaluate(() => { const d = document.querySelector('#ds-abre.off'); return !!d && /Sem internet/.test(d.textContent) && !!d.querySelector('.ab-tentar'); }));
    await page.click('.ab-tentar'); await page.waitForTimeout(200);
    testar('sem internet: tentar sem ligação avisa e continua', await page.evaluate(() => /Ainda sem internet/.test(document.querySelector('#ds-abre').textContent)));
    await page.evaluate(() => { window.__off = false; window.dispatchEvent(new Event('online')); }); await page.waitForTimeout(1000);
    testar('internet de volta: entra sozinho', await page.evaluate(() => !document.getElementById('ds-abre')));
    await ctx.close();
}
{
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' }); const page = await ctx.newPage();
    await page.addInitScript(pt); await page.route(/supabase\.co|fonts\.g/, r => r.abort());
    await page.addInitScript(() => { let v; Object.defineProperty(window, 'dsAbre', { configurable: true, get() { return v; }, set(x) { x.pronto = () => {}; v = x; } }); });
    await page.goto(BASE, { waitUntil: 'commit' }); await page.waitForSelector('#ds-abre .ab-nome', { timeout: 3000 }).catch(() => {});
    const r = await page.evaluate(() => { const d = document.getElementById('ds-abre'); return d ? getComputedStyle(d.querySelector('.ab-nome')).animationName + '|' + getComputedStyle(d.querySelector('.ab-anel')).display + '|' + getComputedStyle(d.querySelector('.ab-linha')).display : 'saiu'; });
    testar('reduzir movimento: imagem parada (sem anel, linha nem animação)', r === 'saiu' || r === 'none|none|none', r);
    await ctx.close();
}

// ---------------------------------------------------------------- página de acesso
{
    const { ctx, page, erros, rede } = await abrir();
    await page.goto(BASE); await page.waitForFunction(() => !document.getElementById('ds-abre'), null, { timeout: 6000 });
    testar('acesso: cartão de vidro e título "Entrar"', await page.evaluate(() => !!document.querySelector('#auth-screen.ac .ac-cartao') && document.getElementById('ac-titulo').textContent === 'Entrar'));
    testar('acesso: separadores com papel de separador', await page.evaluate(() => document.getElementById('auth-tab-login').getAttribute('aria-selected') === 'true' && document.querySelector('.ac-tabs').getAttribute('role') === 'tablist'));
    testar('acesso: campos grandes (≥ 48 px, letra 16 px para o iPhone não aumentar)', await page.evaluate(() => { const i = document.getElementById('login-id'), s = getComputedStyle(i); return i.offsetHeight >= 48 && parseFloat(s.fontSize) >= 16; }));
    testar('acesso: olho da palavra-passe chega-se pelo teclado', await page.evaluate(() => { const b = document.querySelector('#auth-form-login .pw-eye'); return b && b.tabIndex === 0; }));
    const antes = rede.length;
    await page.fill('#login-id', 'ana@cafe'); await page.click('#auth-form-login .auth-submit'); await page.waitForTimeout(250);
    const v = await page.evaluate(() => ({ id: document.getElementById('login-id').getAttribute('aria-invalid'), pw: document.getElementById('login-password').getAttribute('aria-invalid'), m: [...document.querySelectorAll('.ac-erro')].map(x => x.textContent), foco: document.activeElement.id }));
    testar('validação: e-mail incompleto e palavra-passe vazia marcados no próprio campo', v.id === 'true' && v.pw === 'true' && v.m.length === 2, v);
    testar('validação: foca o 1.º campo errado e não envia nada', v.foco === 'login-id' && rede.length === antes, { foco: v.foco, pedidos: rede.length - antes });
    await page.fill('#login-id', 'ana@cafe.pt'); await page.waitForTimeout(80);
    testar('validação: corrige na hora ao escrever', await page.evaluate(() => !document.getElementById('login-id').hasAttribute('aria-invalid')));
    // botão com estado "A entrar…" (o servidor não responde)
    await page.unroute(/supabase\.co/); await page.route(/supabase\.co/, () => {});
    await page.fill('#login-password', 'qualquercoisa'); await page.click('#auth-form-login .auth-submit'); await page.waitForTimeout(250);
    testar('botão: "A entrar…" e bloqueado enquanto espera', await page.evaluate(() => { const b = document.querySelector('#auth-form-login .auth-submit'); return /A entrar/.test(b.textContent) && b.disabled && b.getAttribute('aria-busy') === 'true'; }));
    await page.evaluate(() => authBusy(false));
    testar('botão: volta ao texto normal', await page.evaluate(() => /Entrar/.test(document.querySelector('#auth-form-login .auth-submit').textContent) && !document.querySelector('#auth-form-login .ac-roda')));
    // modos no mesmo desenho
    await page.click('#auth-tab-first'); await page.waitForTimeout(350);
    testar('criar conta: título, experimentar 14 dias escolhido e preço claro', await page.evaluate(() => document.getElementById('ac-titulo').textContent === 'Criar conta'
        && document.querySelector('#ac-plano-box [data-p="teste"]').getAttribute('aria-pressed') === 'true'
        && /20 € por mês/.test(document.querySelector('.ac-preco').textContent) && /100 € de arranque/.test(document.querySelector('.ac-preco').textContent)));
    await page.click('#ac-plano-box [data-p="comprar"]'); await page.waitForTimeout(150);
    testar('comprar já: guarda a intenção (pagamento abre depois de criar a conta) e mostra 120 €', await page.evaluate(() => !!dsComprarIntencao() && /120 €/.test(document.querySelector('.ac-preco').textContent)));
    await page.click('#ac-plano-box [data-p="teste"]'); await page.waitForTimeout(150);
    testar('experimentar: cancela a compra', await page.evaluate(() => !dsComprarIntencao()));
    await page.evaluate(() => authShow('reset')); await page.waitForTimeout(350);
    testar('recuperar: mesmo cartão, título próprio e botão voltar', await page.evaluate(() => document.getElementById('ac-titulo').textContent === 'Recuperar acesso' && getComputedStyle(document.querySelector('.ac-voltar')).display !== 'none'));
    await page.click('.ac-voltar'); await page.waitForTimeout(300);
    testar('voltar: regressa a Entrar', await page.evaluate(() => document.getElementById('ac-titulo').textContent === 'Entrar'));
    await page.click('#auth-tab-colab'); await page.waitForTimeout(300);
    testar('colaborador/convite: mesmo cartão', await page.evaluate(() => document.getElementById('ac-titulo').textContent === 'Colaborador' && document.getElementById('auth-tab-colab').getAttribute('aria-selected') === 'true'));
    testar('acesso: sem Google inventado', await page.evaluate(() => !/google/i.test(document.querySelector('.ac-cartao').innerText.replace(/gmail/gi, ''))));
    testar('acesso: sem erros', erros.length === 0, erros);
    await ctx.close();
}
{
    const { ctx, page } = await abrir({}, () => { try { localStorage.setItem('ds_ja_entrou', '1'); localStorage.setItem('diostock-remember', '1'); localStorage.setItem('diostock-last-login', JSON.stringify({ id: 'ana@cafe.pt' })); } catch (_) {} });
    await page.goto(BASE); await page.waitForTimeout(1800);
    testar('sessão terminou: volta à entrada com aviso simples', await page.evaluate(() => /sessão terminou/.test((document.getElementById('ac-aviso-sessao') || {}).textContent || '') && document.getElementById('ac-titulo').textContent === 'Entrar'));
    await ctx.close();
}
{
    const { ctx, page } = await abrir({}, () => { try { localStorage.setItem('ds_ja_entrou', '1'); localStorage.setItem('diostock-remember', '1'); localStorage.setItem('diostock-last-login', JSON.stringify({ id: 'ana@cafe.pt' })); localStorage.setItem('diostock-saiu', '1'); } catch (_) {} });
    await page.goto(BASE); await page.waitForTimeout(1800);
    testar('depois de "Sair": sem aviso de sessão terminada', await page.evaluate(() => !document.getElementById('ac-aviso-sessao')));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
