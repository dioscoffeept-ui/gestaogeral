// Navegação em vidro (30/12/2026): barra de baixo flutuante (telemóvel), menu lateral (computador) e menu do topo
// dos sites. Cápsula café desliza até ao ativo, clique não espera pela animação, reduzir movimento desliga.
// Uso: node tests/vidro.test.mjs   (VIDEO=1 grava um vídeo curto em $CAPTURAS)
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const tipos = { '.jpg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const CAPS = process.env.CAPTURAS || '/tmp'; fs.mkdirSync(CAPS, { recursive: true });
const browser = await chromium.launch();

const SERVIDOR = () => {
    const S = window.__srv = { log: [], falha: null, atraso: 0 };
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    const tabela = nome => { const q = { _op: null, _v: null,
        update(v) { q._op = 'update'; q._v = v; return q; }, select() { return q; }, eq() { return q; }, in() { return q; }, not() { return q; }, gte() { return q; }, order() { return q; }, limit() { return q; }, maybeSingle() { return q; },
        then(ok, ko) { return (async () => { await esperar(S.atraso); S.log.push([nome, q._op, q._v]); if (q._op && S.falha) return { error: { message: S.falha, code: S.codigo || '' } }; return { data: nome === 'membros' ? [] : null, error: null }; })().then(ok, ko); } }; return q; };
    sb = {
        rpc: async (fn, a) => { await esperar(S.atraso); S.log.push(['rpc', fn, a]); if (fn === 'site_horario_ler') return { data: { horario: { dias: { 1: { aberto: true, abre: '09:00', fecha: '18:00', cozinha: '17:00' } } } } }; if (S.falha) return { error: { message: S.falha } }; return { data: null }; },
        from: tabela,
        auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }
    };
};
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, reducedMotion: (abrir.rm ? 'reduce' : 'no-preference'), ...(abrir.video ? { recordVideo: { dir: CAPS + '/video', size: { width: w, height: h } } } : {}) });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); } catch (_) {} });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js|exemplo\.pt/, r => r.abort());
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(SERVIDOR);
    await page.evaluate(() => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Pastelaria São João';
        dataOwnerId = 'dono-1'; currentUser = { id: 'dono-1', email: 'dono@loja.pt' };
        const F = ['bolo-banana', 'coldbrew-mar', 'coracao-bolo', 'cb-figos', 'carta', 'pack-praia', 'carrinho-dio', 'hist-praia-muro'];
        appState.recipes = ['Latte', 'Nitro Cold Brew', 'Bolo de Banana', 'Cappuccino', 'Flat White', 'Iced Latte', 'Americano', 'Iced Matcha'].map((n, i) => ({ id: 'r' + i, type: 'BAR', name: n, category: 'Cafés', pvp: 2 + i * .3, ingredients: [], image: 'conhecer/img/demo/' + F[i] + '.jpg' }));
        try { balcaoAplicar(); } catch (_) {}
        
    });
    await page.waitForTimeout(600);
    return page;
}

const caixa = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, b: innerHeight - r.bottom }; }, sel);
const alinhada = async (page, nav, sel) => { const c = await caixa(page, nav + ' > .ds-cap'), a = await caixa(page, sel); return c && a && Math.abs(c.x - a.x) < 2 && Math.abs(c.y - a.y) < 2 && Math.abs(c.w - a.w) < 2 ? true : { c, a }; };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

// ---------------- telemóvel
{
    const page = await abrir(390, 844);
    await page.evaluate(() => dsIr('fichas')); await page.waitForTimeout(500);
    const n = await caixa(page, '#ds-nav2');
    testar('telemóvel: barra flutua (afastada das margens e do fundo)', n && n.x >= 8 && n.b >= 8 && n.w <= 380, n);
    const st = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('ds-nav2')); return { bf: s.backdropFilter || s.webkitBackdropFilter, bg: s.backgroundColor, r: s.borderRadius, sh: s.boxShadow }; });
    testar('telemóvel: vidro (fundo translúcido + desfoque leve + borda e sombra)', /blur\((\d+)px\)/.test(st.bf) && +/blur\((\d+)px\)/.exec(st.bf)[1] <= 12 && /rgba\(255, 255, 255, 0\.7/.test(st.bg) && parseFloat(st.r) >= 20 && st.sh !== 'none', st);
    testar('telemóvel: cápsula café no item ativo (Fichas)', (await alinhada(page, '#ds-nav2', '#ds-nav2 [data-k="fichas"]')) === true, await alinhada(page, '#ds-nav2', '#ds-nav2 [data-k="fichas"]'));
    // legibilidade: pior caso = vidro por cima de foto preta
    const cor = await page.evaluate(() => { const b = document.querySelector('#ds-nav2 [data-k="ingredientes"]'); return getComputedStyle(b).color.match(/\d+/g).slice(0, 3).map(Number); });
    const sobrePreto = [255 * .78, 255 * .78, 255 * .78], sobreBranco = [255, 255, 255];
    testar(`telemóvel: texto legível sobre foto escura e clara (contraste ${contraste(cor, sobrePreto).toFixed(1)} e ${contraste(cor, sobreBranco).toFixed(1)})`, contraste(cor, sobrePreto) >= 4.5 && contraste(cor, sobreBranco) >= 4.5);
    const tam = await page.evaluate(() => [...document.querySelectorAll('#ds-nav2 > button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    testar('telemóvel: áreas de toque grandes (≥ 48 px)', tam.every(([w, h]) => w >= 48 && h >= 48), tam);
    // o toque muda logo de página; a cápsula só acompanha
    const t0 = Date.now(); await page.tap('#ds-nav2 [data-k="ingredientes"]');
    const mudou = await page.evaluate(() => !document.getElementById('tab-inventory').classList.contains('hidden'));
    testar(`telemóvel: toque muda de página logo (${Date.now() - t0} ms, sem esperar animação)`, mudou);
    const meio = await caixa(page, '#ds-nav2 > .ds-cap'), alvo = await caixa(page, '#ds-nav2 [data-k="ingredientes"]');
    await page.waitForTimeout(500);
    testar('telemóvel: cápsula desliza e chega ao novo ativo', (await alinhada(page, '#ds-nav2', '#ds-nav2 [data-k="ingredientes"]')) === true && meio && alvo && Math.abs(meio.x - alvo.x) > 1, { meio, alvo });
    // fluidez e ligação: só transform, começa no toque, retoma de onde está, letras mudam de cor com a cápsula
    await page.evaluate(() => dsIr('home')); await page.waitForTimeout(700);
    const f = await page.evaluate(async () => {
        const nav = document.getElementById('ds-nav2'), cap = nav.querySelector(':scope > .ds-cap'), inn = cap.querySelector('.ds-cap-in');
        const pos = () => new DOMMatrixReadOnly(getComputedStyle(cap).transform).m41, posIn = () => new DOMMatrixReadOnly(getComputedStyle(inn).transform).m41;
        const x0 = pos();
        nav.querySelector('[data-k="vendas"]').click();                       // página muda já; cápsula parte no mesmo toque
        await Promise.resolve();                                              // (o menu redesenha-se no toque; a cápsula volta logo a seguir)
        const anim = cap.getAnimations().length > 0, props = cap.getAnimations().flatMap(a => a.effect.getKeyframes().flatMap(k => Object.keys(k).filter(p => !['offset', 'easing', 'composite', 'computedOffset'].includes(p))));
        await new Promise(r => setTimeout(r, 170));
        const meio = pos();
        // a cópia anda (e estica) ao contrário: cada letra branca fica exatamente por cima da letra de baixo
        const base = [...nav.querySelectorAll(':scope > button i')].map(x => x.getBoundingClientRect()), copia = [...inn.querySelectorAll('i')].map(x => x.getBoundingClientRect());
        const ligado = base.length === copia.length && base.every((r, k) => Math.abs(r.left - copia[k].left) < 1.5 && Math.abs(r.top - copia[k].top) < 1.5 && Math.abs(r.width - copia[k].width) < 1.5);
        const estica = new DOMMatrixReadOnly(getComputedStyle(cap).transform).a;
        const mesmo = nav.querySelector(':scope > .ds-cap') === cap;          // o menu redesenhou-se e a cápsula é a mesma (não reinicia)
        const branco = getComputedStyle(inn.firstElementChild).color;
        const antesToque = pos();
        nav.querySelector('[data-k="ingredientes"]').click();                // toque a meio: retoma de onde está
        await Promise.resolve(); const logo = pos();
        await new Promise(r => setTimeout(r, 700));
        return { dif: base.map((r, k) => copia[k] ? [Math.round(r.left - copia[k].left), Math.round(r.top - copia[k].top), Math.round(r.width - copia[k].width)] : null), x0, meio, estica, antesToque, logo, anim, props: [...new Set(props)], ligado, mesmo, branco, fim: pos() };
    });
    testar('ligação: a cápsula parte no próprio toque', f.anim, f);
    testar('fluidez: anima só a posição (transform, no compositor)', f.props.length === 1 && f.props[0] === 'transform', f.props);
    testar('fluidez: a meio vai entre os dois botões (não salta)', f.meio > f.x0 + 5, f);
    testar('ligação: a meio a cápsula estica na direção do movimento (como uma gota) e volta ao tamanho', f.estica > 1.02, f.estica);
    testar('ligação: a mesma cápsula continua quando o menu se redesenha', f.mesmo, f);
    testar('ligação: letras dentro da cápsula em branco e alinhadas com as de baixo (mudam de cor ao passar)', f.ligado && /255, 255, 255/.test(f.branco), f);
    testar('fluidez: tocar a meio retoma de onde está (sem voltar atrás nem saltar)', Math.abs(f.logo - f.antesToque) < 12, f);
    testar('fluidez: chega ao último botão tocado', (await alinhada(page, '#ds-nav2', '#ds-nav2 [data-k="ingredientes"]')) === true);
    await page.evaluate(() => { dsIr('fichas'); scrollTo(0, 260); }); await page.waitForTimeout(600);
    await page.screenshot({ path: `${CAPS}/vidro-telemovel.png` });
    await page.evaluate(() => document.documentElement.classList.add('dark')); await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPS}/vidro-telemovel-escuro.png` });
    await page.context().close();
}
// reduzir movimento
{
    abrir.rm = true; const page = await abrir(390, 844); abrir.rm = false;
    const tr = await page.evaluate(() => getComputedStyle(document.querySelector('#ds-nav2 > .ds-cap')).transitionDuration);
    testar('reduzir movimento: a cápsula salta sem animar', /^0s|^0\.0/.test(tr), tr);
    await page.context().close();
}
// ---------------- computador
{
    const page = await abrir(1280, 860);
    const st = await page.evaluate(() => getComputedStyle(document.getElementById('ds-lado')).backdropFilter);
    testar('computador: menu lateral em vidro discreto', /blur/.test(st), st);
    testar('computador: cápsula no ativo (Início)', (await alinhada(page, '#ds-lado', '#ds-lado .it.on')) === true, await alinhada(page, '#ds-lado', '#ds-lado .it.on'));
    await page.click('#ds-lado [data-k="vendas"]'); await page.waitForTimeout(500);
    testar('computador: cápsula vai para Vendas', (await alinhada(page, '#ds-lado', '#ds-lado [data-k="vendas"]')) === true);
    await page.screenshot({ path: `${CAPS}/vidro-computador.png` });
    await page.click('#ds-lado [data-k="__lado"]'); await page.waitForTimeout(150);
    const meio = await caixa(page, '#ds-lado'); await page.waitForTimeout(600);
    const fim = await caixa(page, '#ds-lado');
    testar(`computador: recolher é suave (${Math.round(meio.w)} px a meio, ${Math.round(fim.w)} px no fim)`, meio.w > fim.w + 4 && fim.w <= 80, { meio, fim });
    testar('computador: cápsula acompanha o menu recolhido', (await alinhada(page, '#ds-lado', '#ds-lado [data-k="vendas"]')) === true, await alinhada(page, '#ds-lado', '#ds-lado [data-k="vendas"]'));
    await page.screenshot({ path: `${CAPS}/vidro-computador-recolhido.png` });
    await page.click('#ds-lado [data-k="__lado"]'); await page.waitForTimeout(600);
    await page.context().close();
}
// ---------------- sites por modelo
for (const [w, h, nome] of [[1280, 800, 'computador'], [390, 844, 'telemovel']]) for (const modelo of ['cafe', 'restaurante']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1 }); const page = await ctx.newPage();
    await page.route(/supabase\.co|googleapis|jsdelivr|gstatic/, r => r.abort());
    await page.goto(BASE + 'conhecer/index.html'); await page.addScriptTag({ url: BASE + 's/site.js' });
    const html = await page.evaluate(m => { const c = DSSite.novo(m); c.nome = 'Café da Praça'; c.fotos.capa = location.origin + '/conhecer/img/demo/coldbrew-mar.jpg'; c.fotos.galeria = ['bolo-banana', 'coracao-bolo', 'cb-figos', 'carta'].map(f => location.origin + '/conhecer/img/demo/' + f + '.jpg');
        c.menu.itens = ['Latte', 'Cappuccino', 'Bolo de Banana'].map((n, i) => ({ n, p: 3 + i * .5, c: 'Cafés' })); c.textos.sobre = 'Café de especialidade, todos os dias.'.repeat(8); c.tema.menuFixo = true; const sr = c.seccoes.find(x => x.k === 'reservas'); if (sr) sr.on = true;
        return DSSite.doc(c, { reservas: 'tok' }, { pagina: 'menu', link: k => '#' + k }); }, modelo);
    await page.setContent(html, { waitUntil: 'load' }); await page.waitForTimeout(300);
    const antes = await page.evaluate(() => document.querySelector('.top').classList.contains('preso'));
    await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const t = document.querySelector('.top'), s = getComputedStyle(t), b = t.querySelector('.btn'), a = t.querySelector('nav a[aria-current=page]');
        return { preso: t.classList.contains('preso'), top: Math.round(t.getBoundingClientRect().top), bf: s.backdropFilter, btn: b && b.textContent.trim(), btnH: b && b.getBoundingClientRect().height, ativo: a && getComputedStyle(a).backgroundColor }; });
    testar(`site ${modelo} ${nome}: menu do topo fica em vidro só quando preso`, !antes && r.preso && r.top === 0 && /blur/.test(r.bf), r);
    testar(`site ${modelo} ${nome}: botão Reservar em destaque e com toque grande`, /Reservar/.test(r.btn || '') && r.btnH >= 40, r);
    if (w > 500) testar(`site ${modelo} ${nome}: página ativa marcada com cápsula suave`, r.ativo && r.ativo !== 'rgba(0, 0, 0, 0)', r);
    await page.screenshot({ path: `${CAPS}/vidro-site-${modelo}-${nome}.png` });
    await ctx.close();
}
// ---------------- vídeo curto (opcional)
if (process.env.VIDEO) {
    abrir.video = true; const page = await abrir(390, 844); abrir.video = false;
    await page.evaluate(() => { dsIr('fichas'); scrollTo(0, 200); }); await page.waitForTimeout(800);
    for (const k of ['ingredientes', 'vendas', 'home', 'fichas', '__menu']) { await page.tap(`#ds-nav2 [data-k="${k}"]`); await page.waitForTimeout(900); }
    await page.evaluate(() => dsMenuFechar()); await page.waitForTimeout(600);
    await page.context().close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
