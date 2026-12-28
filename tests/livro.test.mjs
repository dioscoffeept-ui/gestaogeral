// Etapa 7, parte D (28/12/2026): Livro de Reclamações nos sites por modelo — link oficial sempre no rodapé (não se tira),
// link da página da empresa só se for do livroreclamacoes.pt, aviso no editor e na aba Site enquanto o registo não está confirmado.
// Sem rede. Uso: node tests/livro.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const CAPS = process.env.CAPTURAS || '/tmp';
const S = createRequire(import.meta.url)(path.join(raiz, 's/site.js'));
const OFICIAL = 'https://www.livroreclamacoes.pt/Inicio/';
const href = h => { const m = h.match(/<a class="lr" id="livro-reclamacoes" href="([^"]*)"/); return m && m[1]; };

// ---------------------------------------------------------------- 1. desenho do site
for (const m of ['cafe', 'restaurante', 'brunch']) {
    const c = S.novo(m, 'Casa'); c.seccoes.forEach(x => { x.on = false; });
    const h = S.doc(c, {}, {});
    testar(`${m}: com todas as secções desligadas, o rodapé tem o Livro de Reclamações (página oficial)`, href(h) === OFICIAL && />Livro de Reclamações<\/a>/.test(h));
}
{
    const c = S.novo('cafe', 'Casa');
    c.legal.lre = 'https://www.livroreclamacoes.pt/Pedido/Reclamacao?o=123'; testar('link da página da empresa no livroreclamacoes.pt é usado', href(S.doc(c, {}, {})) === 'https://www.livroreclamacoes.pt/Pedido/Reclamacao?o=123');
    for (const mau of ['https://livroreclamacoes.pt.falso.com/x', 'http://www.livroreclamacoes.pt/', 'javascript:alert(1)', 'https://exemplo.pt/livro', '"><script>x</script>', '123456789']) {
        c.legal.lre = mau; const h = S.doc(c, {}, {});
        testar(`link que não é do livroreclamacoes.pt (${mau.slice(0, 28)}) é ignorado: fica a página oficial`, href(h) === OFICIAL && !h.includes('<script>x'));
    }
    c.legal.lre = '';
    testar('sem link: página oficial', href(S.doc(c, {}, {})) === OFICIAL);
    const velho = S.doc({ modelo: 'restaurante', legal: { nome: 'X' } }, {}, {});
    testar('sites já publicados (sem estes campos) mostram o Livro de Reclamações', href(velho) === OFICIAL);
    const prev = S.doc(c, {}, { previa: true }), pub = S.doc(c, {}, {});
    testar('na prévia, sem registo confirmado, aparece o aviso (o público não o vê)', /Falta confirmar no editor que a empresa está registada/.test(prev) && !/Falta confirmar no editor/.test(pub), [prev.includes('Falta confirmar'), pub.includes('Falta confirmar')]);
    c.legal.lre_ok = true;
    testar('com o registo confirmado, o aviso sai da prévia', !/Falta confirmar no editor/.test(S.doc(c, {}, { previa: true })));
    testar('o botão é destacado (borda e ícone) e tem altura para o dedo', /\.lr\{[^}]*border:2px solid[^}]*min-height:44px/.test(S.doc(c, {}, {})) && /class="lr"[^>]*><svg/.test(S.doc(c, {}, {})));
}

// ---------------------------------------------------------------- 2. editor e aba Site
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await ctx.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js|livroreclamacoes/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); } catch (_) {} });
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(() => {
        const linha = { slug: 'pastelaria', rascunho: null, publicado: null };
        sb = { rpc: async fn => fn === 'site_slug_livre' ? { data: true } : fn === 'site_modelo_guardar' ? { data: { ok: true, atualizado_em: new Date().toISOString() } } : fn === 'site_vivo' ? { data: { nome: 'Pastelaria', reservas: null, reservas_link: false } } : { data: null },
            from: () => { const q = { select() { return q; }, eq() { return q; }, order() { return q; }, limit: async () => ({ data: [] }), maybeSingle: async () => ({ data: linha.rascunho ? linha : null }) }; return q; },
            auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
        window.__linha = linha;
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Pastelaria São João';
        dataOwnerId = 'dono-1'; currentUser = { id: 'dono-1', email: 'dono@loja.pt' };
        switchTab('site');
    });
    await page.waitForTimeout(700);
    return { page, ctx };
}
const prev = page => page.evaluate(() => document.getElementById('se-if').srcdoc);
{
    const { page, ctx } = await abrir(1280, 860);
    await page.click('#site-meu [data-modelo="restaurante"]'); await page.waitForTimeout(800);
    await page.evaluate(() => dsSiteGrupo('contactos', 1)); await page.waitForTimeout(300);
    const b = await page.evaluate(() => { const x = document.getElementById('se-lre'); return x && { t: x.innerText, entrar: !!x.querySelector('a[href="https://www.livroreclamacoes.pt/entrar"]') }; });
    testar('editor: bloco "Livro de Reclamações eletrónico" com "Falta confirmar" e aviso', b && /Falta confirmar/.test(b.t) && /Ainda não confirmou o registo/.test(b.t) && /não pode ser tirado/.test(b.t), b && b.t.slice(0, 300));
    await page.click('#se-lre summary'); await page.waitForTimeout(150);
    const g = await page.evaluate(() => document.querySelector('#se-lre details').innerText);
    testar('editor: guia curto — entrar, ASAE, NIF da empresa, credenciais por e-mail, papel continua', b.entrar && /ASAE/.test(g) && /NIF da empresa/.test(g) && /credenciais/.test(g) && /papel continua obrigatório/.test(g), g);
    testar('editor: não há forma de tirar o botão do rodapé (nenhum campo ou interruptor para isso)', await page.evaluate(() => ![...document.querySelectorAll('#se-lado input[type=checkbox]')].some(i => /tirar|esconder|mostrar o livro/i.test(i.getAttribute('aria-label') || ''))));
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteEditor.ED.cfg.seccoes.forEach(s => dsSiteLigar(s.k, false)); }); await page.waitForTimeout(400);
    let h = await prev(page);
    testar('prévia: secções todas desligadas e o Livro de Reclamações continua no rodapé, com o aviso', href(h) === OFICIAL && /Falta confirmar no editor/.test(h));
    await page.evaluate(() => dsSiteGrupo('contactos', 1)); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7d-editor-livro-computador.png' });
    // link inválido e válido
    await page.fill('#se-f-legal-lre', 'https://exemplo.pt/reclamar'); await page.waitForTimeout(300);
    testar('link de outro site: aviso a vermelho e o rodapé fica com a página oficial', /não é do livroreclamacoes\.pt/.test(await page.textContent('#se-lre-h')) && href(await prev(page)) === OFICIAL);
    await page.fill('#se-f-legal-lre', 'https://www.livroreclamacoes.pt/Pedido/Reclamacao?o=999'); await page.waitForTimeout(300);
    testar('link do livroreclamacoes.pt: aceite e usado no rodapé', /Link aceite/.test(await page.textContent('#se-lre-h')) && href(await prev(page)) === 'https://www.livroreclamacoes.pt/Pedido/Reclamacao?o=999');
    // publicar sem registo: o aviso entra na confirmação
    await page.evaluate(() => { window.online = () => true; }); 
    await page.click('#se-publicar'); await page.waitForTimeout(400);
    const dlg = await page.evaluate(() => (document.querySelector('#ds-dlg.on .box') || {}).innerText || '');
    testar('publicar sem confirmar o registo: a confirmação diz o que falta', /confirmar o registo no Livro de Reclamações/.test(dlg) || /internet/.test(await page.evaluate(() => (document.getElementById('ds-toast2') || {}).innerText || '')), dlg);
    if (dlg) await page.click('#ds-dlg .b2'); await page.waitForTimeout(200);
    // confirmar registo
    await page.click('#se-lre .se-sw input'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('ligar "já está registada": etiqueta "Registado", aviso sai da prévia e o link continua', /Registado/.test(await page.textContent('#se-lre')) && !/Falta confirmar no editor/.test(h) && href(h) === 'https://www.livroreclamacoes.pt/Pedido/Reclamacao?o=999' && await page.evaluate(() => dsSiteEditor.ED.cfg.legal.lre_ok === true));
    await page.evaluate(() => document.getElementById('se-lre').scrollIntoView({ block: 'center' })); await page.waitForTimeout(150);
    await page.screenshot({ path: CAPS + '/e7d-editor-registado-computador.png' });
    // prévia do rodapé
    for (const [w, n] of [[1280, 'computador'], [390, 'telemovel']]) {
        const p2 = await ctx.newPage(); await p2.setViewportSize({ width: w, height: 700 });
        await p2.setContent(await page.evaluate(() => DSSite.doc(dsSiteEditor.ED.cfg, {}, {})), { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(300);
        await p2.locator('footer').screenshot({ path: CAPS + '/e7d-rodape-' + n + '.png' }); await p2.close();
    }
    await ctx.close();
}
{
    // aba Site: aviso com "Resolver" enquanto não está confirmado
    const { page, ctx } = await abrir(390, 844);
    await page.evaluate(async () => { const c = DSSite.novo('cafe', 'Pastelaria'); Object.assign(window.__linha, { rascunho: c, atualizado_em: new Date().toISOString() }); dsSiteEditor.reset(); switchTab('home'); switchTab('site'); });
    await page.waitForTimeout(900);
    const t = await page.evaluate(() => (document.querySelector('#site-meu .sm-lre') || {}).innerText || '');
    testar('aba Site: aviso "Livro de Reclamações: falta confirmar" com botão Resolver', /falta confirmar que a empresa está registada/.test(t) && /Resolver/.test(t), t);
    await page.evaluate(() => document.getElementById('site-meu').scrollIntoView({ block: 'start' })); await page.waitForTimeout(150);
    await page.screenshot({ path: CAPS + '/e7d-aba-site-telemovel.png' });
    await page.click('#site-meu .sm-lre button'); await page.waitForTimeout(1200);
    testar('"Resolver" abre o editor no bloco do Livro de Reclamações, com o guia aberto', await page.evaluate(() => { const b = document.getElementById('se-lre'); if (!b) return false; const r = b.getBoundingClientRect(); return document.getElementById('se-ov').classList.contains('on') && b.querySelector('details').open && r.bottom > 0 && r.top < innerHeight; }));
    await page.screenshot({ path: CAPS + '/e7d-editor-livro-telemovel.png' });
    const peq = await page.evaluate(() => [...document.querySelectorAll('#se-lre input:not([type=checkbox]), #se-lre summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 30).length);
    testar('telemóvel: campo e guia com altura para o dedo', peq === 0, peq);
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
