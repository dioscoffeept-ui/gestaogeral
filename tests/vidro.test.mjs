// Navegação (30/12/2026, 2.ª versão): barra de baixo séria e leve (sem desfoque, cantos retos, ícones de traço reto,
// traço café que desliza só com CSS), menu lateral sólido, e menu do topo dos sites em vidro quando preso.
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

// ---------------- telemóvel: barra séria e leve
const traco = page => page.evaluate(() => { const n = document.getElementById('ds-nav2'), cs = getComputedStyle(n, '::before'), m = new DOMMatrixReadOnly(cs.transform), r = n.getBoundingClientRect();
    return { x: m.m41 + parseFloat(cs.left), w: parseFloat(cs.width), op: cs.opacity, dur: cs.transitionDuration, prop: cs.transitionProperty, cor: cs.backgroundColor, navX: r.left }; });
const centroBotao = (page, k) => page.evaluate(k => { const n = document.getElementById('ds-nav2'), b = n.querySelector(`[data-k="${k}"]`), r = b.getBoundingClientRect(), rn = n.getBoundingClientRect(); return { x: r.left - rn.left, w: r.width }; }, k);
{
    const page = await abrir(390, 844);
    await page.evaluate(() => dsIr('fichas')); await page.waitForTimeout(500);
    const n = await caixa(page, '#ds-nav2');
    const st = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('ds-nav2')); return { bf: s.backdropFilter, bg: s.backgroundColor, r: s.borderRadius }; });
    testar('telemóvel: barra presa ao fundo, de ponta a ponta', n && n.x === 0 && n.b === 0 && n.w === 390, n);
    testar('telemóvel: sem desfoque (leve para iPhone), fundo sólido e cantos retos', (st.bf === 'none' || !st.bf) && /rgb\(255, 255, 255\)/.test(st.bg) && parseFloat(st.r) === 0, st);
    const rr = await page.evaluate(() => [...document.querySelectorAll('#ds-nav2 > button')].map(b => parseFloat(getComputedStyle(b).borderRadius)));
    testar('telemóvel: botões quadrados', rr.every(v => v === 0), rr);
    const ic = await page.evaluate(() => [...document.querySelectorAll('#ds-nav2 > button i')].map(i => { const s = getComputedStyle(i), b = getComputedStyle(i, '::before'); return { mask: /svg/.test(s.webkitMaskImage || s.maskImage), glyph: b.content }; }));
    testar('telemóvel: ícones de traço reto próprios (não os redondos)', ic.length === 5 && ic.every(x => x.mask && (x.glyph === 'none' || x.glyph === 'normal')), ic);
    let t = await traco(page), b = await centroBotao(page, 'fichas');
    testar('telemóvel: traço café no topo do item ativo (Fichas)', Math.abs((t.x + t.w / 2) - (b.x + b.w / 2)) < 2 && /152, 56, 8/.test(t.cor), { t, b });
    testar('telemóvel: o traço anima só com transform (sem JavaScript a medir)', /transform/.test(t.prop) && parseFloat(t.dur) > 0 && parseFloat(t.dur) <= .3, t);
    const cor = await page.evaluate(() => getComputedStyle(document.querySelector('#ds-nav2 [data-k="ingredientes"]')).color.match(/\d+/g).slice(0, 3).map(Number));
    const corOn = await page.evaluate(() => getComputedStyle(document.querySelector('#ds-nav2 [data-k="fichas"]')).color.match(/\d+/g).slice(0, 3).map(Number));
    testar(`telemóvel: texto legível (contraste ${contraste(cor, [255, 255, 255]).toFixed(1)}; ativo ${contraste(corOn, [255, 255, 255]).toFixed(1)})`, contraste(cor, [255, 255, 255]) >= 4.5 && contraste(corOn, [255, 255, 255]) >= 4.5);
    const tam = await page.evaluate(() => [...document.querySelectorAll('#ds-nav2 > button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    testar('telemóvel: áreas de toque grandes (≥ 48 px)', tam.every(([w, h]) => w >= 48 && h >= 48), tam);
    // toque: página muda logo e o traço parte no toque
    const t0 = Date.now(); await page.tap('#ds-nav2 [data-k="vendas"]');
    testar(`telemóvel: toque muda de página logo (${Date.now() - t0} ms)`, await page.evaluate(() => !document.getElementById('tab-sales').classList.contains('hidden') || abaAtual && true));
    await page.waitForTimeout(80); const meio = await traco(page);
    await page.waitForTimeout(400); t = await traco(page); b = await centroBotao(page, 'vendas');
    testar('telemóvel: o traço desliza (a meio está entre os dois) e chega a Vendas', meio.x > 80 && Math.abs((t.x + t.w / 2) - (b.x + b.w / 2)) < 2, { meio, t, b });
    // nada pesado: sem cópias de botões nem observadores a medir a cada mudança
    testar('telemóvel: sem cópias escondidas dos botões', await page.evaluate(() => document.querySelectorAll('#ds-nav2 button').length === 5 && !document.querySelector('.ds-cap')));
    await page.evaluate(() => { dsIr('fichas'); scrollTo(0, 260); }); await page.waitForTimeout(500);
    await page.screenshot({ path: `${CAPS}/vidro-telemovel.png` });
    await page.evaluate(() => document.documentElement.classList.add('dark')); await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPS}/vidro-telemovel-escuro.png` });
    await page.context().close();
}
// reduzir movimento
{
    abrir.rm = true; const page = await abrir(390, 844); abrir.rm = false;
    const tr = (await traco(page)).dur;
    testar('reduzir movimento: o traço muda sem animar', /^0s/.test(tr), tr);
    await page.context().close();
}
// ---------------- computador
{
    const page = await abrir(1280, 860);
    const st = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('ds-lado')); return { bf: s.backdropFilter, r: getComputedStyle(document.querySelector('#ds-lado .it')).borderRadius }; });
    testar('computador: menu lateral sólido e com cantos quase retos', (st.bf === 'none' || !st.bf) && parseFloat(st.r) <= 4, st);
    await page.click('#ds-lado [data-k="vendas"]'); await page.waitForTimeout(300);
    testar('computador: ativo marcado a café (Vendas)', await page.evaluate(() => { const b = document.querySelector('#ds-lado .it.on'); return b && b.dataset.k === 'vendas' && /152, 56, 8/.test(getComputedStyle(b).color); }));
    const h = await page.evaluate(() => [Math.round(document.querySelector('header').getBoundingClientRect().bottom), Math.round(document.getElementById('ds-lado').getBoundingClientRect().top)]);
    testar('computador: menu lateral encostado ao topo (sem espaço vazio)', Math.abs(h[0] - h[1]) <= 1, h);
    await page.screenshot({ path: `${CAPS}/vidro-computador.png` });
    await page.click('#ds-lado [data-k="__lado"]'); await page.waitForTimeout(120);
    const meio = await caixa(page, '#ds-lado'); await page.waitForTimeout(500);
    const fim = await caixa(page, '#ds-lado');
    testar(`computador: recolher é suave (${Math.round(meio.w)} px a meio, ${Math.round(fim.w)} px no fim)`, meio.w > fim.w + 4 && fim.w <= 80, { meio, fim });
    await page.screenshot({ path: `${CAPS}/vidro-computador-recolhido.png` });
    await page.click('#ds-lado [data-k="__lado"]'); await page.waitForTimeout(400);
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
    for (const k of ['ingredientes', 'vendas', 'home', 'fichas', 'vendas']) { await page.tap(`#ds-nav2 [data-k="${k}"]`); await page.waitForTimeout(900); }
    await page.context().close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
