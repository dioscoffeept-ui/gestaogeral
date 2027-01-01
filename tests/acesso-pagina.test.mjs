// Parte 3 (01/01/2027): entrar/criar/recuperar/convite com o mesmo desenho, olho em todas as palavras-passe,
// validação na hora, Experimentar/Comprar já claros e menos movimento. Sem rede.
// Uso: node tests/acesso-pagina.test.mjs
import { chromium, devices } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
await new Promise(r => srv.once('listening', r));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const pt = () => { try { localStorage.setItem('ds_lang', 'pt'); sessionStorage.setItem('ds-abriu', '1'); } catch (_) {} };
async function abrir(opts = {}) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'pt-PT', ...opts });
    const page = await ctx.newPage(); const erros = []; page.on('pageerror', e => erros.push(e.message));
    await page.addInitScript(pt);
    await page.route(/supabase\.co|fonts\.g/, r => r.abort());
    return { ctx, page, erros };
}

// ---------------------------------------------------------------- app: entrar, criar, recuperar, nova palavra-passe
{
    const { ctx, page, erros } = await abrir();
    await page.goto(BASE); await page.waitForSelector('#auth-form-login:not(.hidden)', { timeout: 8000 });
    await page.waitForTimeout(300);
    // Entrar: quem não tem conta vê as duas formas de começar
    testar('entrar: "Ainda sem conta?" com Experimentar e Comprar já', await page.evaluate(() => { const b = document.getElementById('ac-sem-conta'); return !!b && b.offsetParent !== null && /Experimentar 14 dias/.test(b.textContent) && /Comprar já/.test(b.textContent); }));
    testar('entrar: campos com pelo menos 48 px e letra 16 px', await page.evaluate(() => ['login-id', 'login-password'].every(id => { const e = document.getElementById(id); const s = getComputedStyle(e); return e.getBoundingClientRect().height >= 48 && parseFloat(s.fontSize) >= 16; })));
    // validação na hora
    await page.fill('#login-id', 'ana@cafe'); await page.locator('#login-id').blur(); await page.waitForTimeout(100);
    testar('entrar: e-mail incompleto avisa por baixo ao sair do campo', await page.evaluate(() => document.getElementById('login-id').getAttribute('aria-invalid') === 'true' && /incompleto/.test((document.getElementById('ac-e-login-id') || {}).textContent || '')));
    await page.fill('#login-id', 'ana@cafe.pt'); await page.waitForTimeout(100);
    testar('entrar: ao corrigir, o aviso sai enquanto escreve', await page.evaluate(() => !document.getElementById('ac-e-login-id') && !document.getElementById('login-id').hasAttribute('aria-invalid')));
    // Comprar já a partir de Entrar
    await page.click('#ac-sem-conta button[data-p="comprar"]'); await page.waitForTimeout(200);
    const c = await page.evaluate(() => ({ modo: document.getElementById('auth-screen').dataset.acModo, bt: document.querySelector('#auth-form-first .auth-submit').textContent.trim(), pressed: (document.querySelector('#ac-plano-box [data-p="comprar"]') || {}).getAttribute?.('aria-pressed'), preco: (document.querySelector('#ac-plano-box .ac-preco') || {}).textContent || '' }));
    testar('Comprar já: abre Criar conta com a opção marcada', c.modo === 'first' && c.pressed === 'true', c);
    testar('Comprar já: o botão diz o que acontece', /Comprar já: enviar código/.test(c.bt), c.bt);
    testar('Comprar já: preço claro (120 € no 1.º pagamento, depois 20 €)', /120 €/.test(c.preco) && /20 € por mês/.test(c.preco), c.preco);
    await page.click('#ac-plano-box [data-p="teste"]'); await page.waitForTimeout(150);
    const t = await page.evaluate(() => ({ bt: document.querySelector('#auth-form-first .auth-submit').textContent.trim(), preco: document.querySelector('#ac-plano-box .ac-preco').textContent, ls: localStorage.getItem('ds_comprar') }));
    testar('Experimentar: botão "Começar os 14 dias" e preço depois do teste', /Começar os 14 dias/.test(t.bt) && /Depois dos 14 dias/.test(t.preco), t);
    testar('Experimentar: a intenção de compra é apagada', !t.ls, t.ls);
    // criar: validação
    await page.fill('#first-email', 'x'); await page.locator('#first-email').blur(); await page.waitForTimeout(100);
    testar('criar: e-mail inválido avisa na hora', await page.evaluate(() => document.getElementById('first-email').getAttribute('aria-invalid') === 'true'));
    // recuperar
    await page.evaluate(() => authShow('reset')); await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({ t: document.getElementById('ac-titulo').textContent, plano: !!document.getElementById('ac-plano-box') && !document.getElementById('ac-plano-box').hidden, campos: [...document.querySelectorAll('#auth-form-first input')].filter(e => e.offsetParent).map(e => e.id) }));
    await page.fill('#first-email', 'ana@'); await page.locator('#first-email').blur(); await page.waitForTimeout(600);
    testar('recuperar: e-mail incompleto mostra um só aviso (sem aviso a dobrar)', await page.evaluate(() => document.querySelectorAll('#auth-screen .ac-erro, #auth-screen .ds-fe').length === 1));
    await page.fill('#first-email', '');
    testar('recuperar: mesmo cartão, só pede o e-mail, sem escolha de plano', r.t === 'Recuperar acesso' && !r.plano && r.campos.join() === 'first-email', r);
    // nova palavra-passe: olho nos dois campos e validação
    await page.evaluate(() => { ['auth-form-login','auth-form-colab','auth-form-first','auth-form-code'].forEach(id => document.getElementById(id).classList.add('hidden')); document.getElementById('auth-form-password').classList.remove('hidden'); }); await page.waitForTimeout(200);
    const olhos = await page.evaluate(() => ['new-password', 'new-password2'].map(id => { const e = document.getElementById(id); const b = e && e.parentElement.querySelector('.pw-eye'); return !!b && b.offsetParent !== null; }));
    testar('nova palavra-passe: olho nos dois campos', olhos.every(Boolean), olhos);
    await page.fill('#new-password', 'abc'); await page.locator('#new-password').blur(); await page.waitForTimeout(100);
    testar('nova palavra-passe: menos de 8 avisa', await page.evaluate(() => /8 caracteres/.test((document.getElementById('ac-e-new-password') || {}).textContent || '')));
    await page.fill('#new-password', 'abcdefgh'); await page.fill('#new-password2', 'abcdefgX'); await page.locator('#new-password2').blur(); await page.waitForTimeout(100);
    testar('nova palavra-passe: diferentes avisa', await page.evaluate(() => /iguais/.test((document.getElementById('ac-e-new-password2') || {}).textContent || '')));
    await page.locator('#new-password').locator('xpath=..').locator('.pw-eye').click(); await page.waitForTimeout(50);
    testar('olho: mostra a palavra-passe e fica marcado', await page.evaluate(() => document.getElementById('new-password').type === 'text'));
    testar('sem erros na página', erros.length === 0, erros);
    await ctx.close();
}
// ---------------------------------------------------------------- menos movimento
{
    const { ctx, page } = await abrir({ reducedMotion: 'reduce' });
    await page.goto(BASE); await page.waitForSelector('#auth-form-login:not(.hidden)', { timeout: 8000 });
    const a = await page.evaluate(() => getComputedStyle(document.querySelector('#auth-screen .ac-cartao')).animationName);
    testar('menos movimento: o cartão não anima', a === 'none', a);
    await ctx.close();
}
// ---------------------------------------------------------------- convite: mesmo desenho
for (const [nome, vp] of [['tel', devices['iPhone 13']], ['pc', { viewport: { width: 1280, height: 800 } }]]) {
    const ctx = await browser.newContext({ ...vp, locale: 'pt-PT' }); const page = await ctx.newPage(); const erros = []; page.on('pageerror', e => erros.push(e.message));
    await page.route(/supabase\.co/, r => { const u = r.request().url(); if (/convite_info/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ empresa: 'Café Aurora', nome: '' }) }); if (/pedir_acesso/.test(u)) return new Promise(res => setTimeout(() => res(r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })), 400)); r.abort(); });
    await page.goto(BASE + 'convite.html?t=abc'); await page.waitForTimeout(300);
    const d = await page.evaluate(() => ({ fundo: getComputedStyle(document.body).backgroundColor, cartao: !!document.querySelector('.cartao'), tit: document.getElementById('tit').textContent, h: document.getElementById('email').getBoundingClientRect().height, fs: getComputedStyle(document.getElementById('email')).fontSize }));
    testar(`convite (${nome}): fundo café e cartão como a entrada`, d.fundo === 'rgb(31, 19, 14)' && d.cartao, d);
    testar(`convite (${nome}): nome da empresa no título`, d.tit === 'Junte-se à equipa de Café Aurora', d.tit);
    testar(`convite (${nome}): campos grandes`, d.h >= 50 && d.fs === '16px', d);
    if (nome === 'tel') {
        await page.fill('#email', 'ana@'); await page.locator('#email').blur(); await page.waitForTimeout(80);
        testar('convite: e-mail inválido avisa na hora', await page.evaluate(() => document.getElementById('email').getAttribute('aria-invalid') === 'true' && !!document.getElementById('e-email')));
        await page.click('#bt'); await page.waitForTimeout(80);
        testar('convite: enviar sem nome foca o nome e não envia', await page.evaluate(() => document.activeElement.id === 'nome' && !!document.getElementById('e-nome')));
        await page.fill('#nome', 'Ana'); await page.fill('#email', 'ana@cafe.pt'); await page.click('#bt'); await page.waitForTimeout(100);
        testar('convite: botão com estado "A enviar…"', await page.evaluate(() => document.getElementById('bt')?.getAttribute('aria-busy') === 'true' && /A enviar/.test(document.getElementById('bt').textContent)));
        await page.waitForTimeout(600);
        testar('convite: pedido enviado, texto com palavra-passe', await page.evaluate(() => /Pedido enviado/.test(document.body.textContent) && !/senha/i.test(document.body.textContent)));
    }
    testar(`convite (${nome}): sem erros`, erros.length === 0, erros);
    await ctx.close();
}
{
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' }); const page = await ctx.newPage();
    await page.route(/supabase\.co/, r => r.abort());
    await page.goto(BASE + 'convite.html?t=abc'); await page.waitForTimeout(200);
    testar('convite: menos movimento sem animação do cartão', await page.evaluate(() => getComputedStyle(document.querySelector('.cartao')).animationName === 'none'));
    const og = fs.readFileSync(path.join(raiz, 'convite.html'), 'utf8');
    testar('convite: etiquetas og completas mantidas', ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card', 'og:image:width'].every(k => og.includes(k)));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
