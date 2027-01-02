// Etapa 7, parte E (28/12/2026): sites mais bonitos e com páginas — Início, Menu/Carta, Sobre, Galeria, Reservas, Contactos,
// Eventos, Encomendar; ordem e nomes no menu, ligar/desligar, prévia por página; opções de desenho (espaço, formas, botões,
// animações, letras, menu fixo, botão do menu, menu no telemóvel); endereços públicos e gerador. Sem rede.
// Uso: node tests/paginas.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '').slice(0, 400)); } };
const CAPS = process.env.CAPTURAS || '/tmp';
const FOTO = process.env.FOTO_TESTE || path.join(raiz, 'tests/fixtures/foto-teste.jpg');
const S = createRequire(import.meta.url)(path.join(raiz, 's/site.js'));
const H = { dias: { 0: { aberto: true, abre: '12:00', fecha: '23:00' }, 1: { aberto: false }, 2: { aberto: true, abre: '12:00', fecha: '23:00' }, 3: { aberto: true, abre: '12:00', fecha: '23:00' }, 4: { aberto: true, abre: '12:00', fecha: '23:00' }, 5: { aberto: true, abre: '12:00', fecha: '23:00' }, 6: { aberto: true, abre: '12:00', fecha: '23:00' } } };
const VIVO = { horario: H, reservas: 'tokR', fidelidade: 'AbC123', pedir: 'p1', nome: 'Casa' };
function cheio(m, nome) {
    const c = S.novo(m, nome || 'Casa do Mar', 'classico');   // páginas do desenho Clássico (os desenhos novos: tests/desenhos.test.mjs)
    c.textos.sobre = 'Abrimos em 1998, à beira-mar. Peixe do dia, forno a lenha e uma esplanada para o pôr do sol.';
    c.menu.itens = [{ n: 'Bacalhau à Brás', p: 13.5, c: 'Pratos', f: 'https://exemplo.pt/prato.jpg' }, { n: 'Polvo à lagareiro', p: 18, c: 'Pratos' }, { n: 'Pastel de nata', p: 1.6, c: 'Sobremesas' }];
    c.fotos.capa = 'https://exemplo.pt/capa.jpg'; c.fotos.galeria = ['https://exemplo.pt/g1.jpg', 'https://exemplo.pt/g2.jpg', 'https://exemplo.pt/g3.jpg'];
    c.contactos = { tel: '+351 912 345 678', email: 'ola@casadomar.pt', morada: 'Avenida Marginal 10, Cascais', instagram: 'casadomar', whatsapp: '912345678' };
    c.eventos = [{ data: '2099-06-20', titulo: 'Noite de fado', texto: 'Jantar e fado ao vivo.' }];
    c.legal = { nome: 'Casa do Mar, Lda.', nif: '500000000', morada: '', lre: '', lre_ok: true };
    c.seccoes.find(s => s.k === 'fidelidade').on = true;
    return c;
}
const navDe = h => [...(h.match(/<header class="top">[\s\S]*?<\/header>/) || [''])[0].matchAll(/<nav aria-label="(?:Páginas|Secções)">([\s\S]*?)<\/nav>/g)][0]?.[1] || '';
const textos = h => [...h.matchAll(/>([^<>]+)<\/a>/g)].map(m => m[1]);

// ---------------------------------------------------------------- 1. desenho: páginas
{
    testar('conjuntos de letras: os 6 de antes (com Editorial e Suave) e as 3 dos desenhos novos (com Vila)', Object.keys(S.FONTES).length === 9 && S.FONTES.editorial && S.FONTES.suave && S.FONTES.balcao && S.FONTES.esplanada && S.FONTES.vila);
    for (const m of ['cafe', 'restaurante', 'brunch']) {
        const c = cheio(m), L = S.paginasComConteudo(c, VIVO).map(p => p.k);
        testar(`${m}: site novo já vem em várias páginas`, c.paginas.modo === 'varias' && L[0] === 'inicio' && L.includes('menu') && L.includes('contactos'), L);
    }
    testar('páginas por modelo: restaurante com Reservas, brunch com Encomendar e Eventos', S.paginasComConteudo(cheio('restaurante'), VIVO).some(p => p.k === 'reservas') && ['loja', 'eventos'].every(k => S.paginasComConteudo(cheio('brunch'), VIVO).some(p => p.k === k)));
    const c = cheio('restaurante'), link = k => '/s/casa-do-mar/' + (k === 'inicio' ? '' : k + '/');
    const i = S.render(c, VIVO, { link }), mn = S.render(c, VIVO, { pagina: 'menu', link }), co = S.render(c, VIVO, { pagina: 'contactos', link });
    testar('Início: capa + "Descubra a casa" com um cartão por página (com endereço)', /class="capa"/.test(i.html) && /Descubra a casa/.test(i.html) && i.html.includes('href="/s/casa-do-mar/menu/"') && i.html.includes('href="/s/casa-do-mar/galeria/"'));
    testar('Início não repete o menu nem a galeria (estão nas páginas deles)', !i.html.includes('Polvo à lagareiro') && !/class="gal"/.test(i.html));
    testar('Início mantém o cartão de fidelidade (não tem página própria)', i.html.includes('/n/AbC123/'));
    testar('página Carta: migalhas, a carta e sem capa; título "Carta · Casa do Mar"', /class="migalhas"/.test(mn.html) && mn.html.includes('Polvo à lagareiro') && !/class="capa"/.test(mn.html) && mn.titulo === 'Carta · Casa do Mar' && mn.pagina === 'menu');
    testar('página Contactos junta contactos e horário', co.html.includes('Avenida Marginal 10') && /Horário/.test(co.html));
    testar('cada página tem "Continue a ver" com as outras', /Continue a ver/.test(mn.html) && mn.html.includes('href="/s/casa-do-mar/sobre/"'));
    testar('menu do topo: páginas por ordem, a atual marcada', JSON.stringify(textos(navDe(mn.html))) === JSON.stringify(['Início', 'Carta', 'Sobre', 'Reservas', 'Galeria', 'Contactos']) && /aria-current="page">Carta</.test(navDe(mn.html)), textos(navDe(mn.html)));
    testar('menu no telemóvel: botão "Menu" com as mesmas páginas', /<details class="mnav"><summary aria-label="Abrir o menu">/.test(mn.html) && (mn.html.match(/<details class="mnav">[\s\S]*?<\/details>/)[0].match(/data-pag=/g) || []).length === 6);
    testar('página que não existe ou está desligada → Início', S.render(c, VIVO, { pagina: 'xpto', link }).pagina === 'inicio' && S.render(c, VIVO, { pagina: 'loja', link }).pagina === 'inicio');
    // ordem, nomes e desligar
    const c2 = cheio('restaurante'); const L = c2.paginas.lista; const iS = L.findIndex(p => p.k === 'sobre'); const [x] = L.splice(iS, 1); L.splice(1, 0, x);
    L.find(p => p.k === 'menu').t = 'A nossa carta'; L.find(p => p.k === 'galeria').on = false; L.find(p => p.k === 'sobre').t = '<b>Nós</b>';
    const r2 = S.render(c2, VIVO, { link }), r2m = S.render(c2, VIVO, { pagina: 'menu', link });
    testar('ordem e nome no menu: "Sobre" sobe, "A nossa carta" em vez de Carta (sem virar código)', JSON.stringify(textos(navDe(r2.html))) === JSON.stringify(['Início', '&lt;b&gt;Nós&lt;/b&gt;', 'A nossa carta', 'Reservas', 'Contactos']) && r2m.titulo === 'A nossa carta · Casa do Mar', textos(navDe(r2.html)));
    testar('página desligada sai do menu e o conteúdo dela passa para a Início', !navDe(r2.html).includes('Galeria') && /class="gal"/.test(r2.html));
    // sem conteúdo: só aparece na prévia
    const sem = cheio('restaurante'); const vivoSem = Object.assign({}, VIVO, { reservas: null });
    testar('página sem conteúdo (reservas desligadas) não entra no menu público, mas aparece na prévia', !navDe(S.render(sem, vivoSem, { link }).html).includes('Reservas') && navDe(S.render(sem, vivoSem, { previa: true, link }).html).includes('Reservas'));
    // uma página
    const u = cheio('cafe'); u.paginas.modo = 'uma'; u.paginas.lista.find(p => p.k === 'menu').t = 'Ementa';
    const ru = S.render(u, VIVO, {});
    testar('"Uma página": tudo seguido e o menu salta para cada parte, com os nomes escolhidos', ru.html.includes('Pastel de nata') && /class="gal"/.test(ru.html) && navDe(ru.html).includes('href="#menu">Ementa<') && !/Descubra a casa/.test(ru.html));
    // sites já publicados
    const velho = { modelo: 'cafe', nome: 'Velho', menu: { itens: [{ n: 'Bica', p: 1 }] }, seccoes: [{ k: 'capa', on: true }, { k: 'menu', on: true }, { k: 'contactos', on: true }], contactos: { tel: '1' } };
    const rv = S.render(velho, {}, {});
    testar('sites já publicados (sem páginas nem opções) ficam como estavam: uma página, mesmo menu, sem animações nem formas novas', rv.pagina === 'inicio' && rv.html.includes('Bica') && navDe(rv.html) === '<a href="#menu">Menu</a><a href="#contactos">Contactos</a>' && !rv.anim && !/\.btn\{border-radius:var\(--rb\)\}/.test(rv.css) && /--sp:72px/.test(rv.css), navDe(rv.html));
}
// ---------------------------------------------------------------- 2. desenho: opções
{
    const c = cheio('cafe'), css = t => S.render(Object.assign(cheio('cafe'), { tema: Object.assign(cheio('cafe').tema, t) }), VIVO, {}).css;
    testar('espaço: compacto 48 px, normal 72, amplo 108', /--sp:48px/.test(css({ espaco: 'compacto' })) && /--sp:72px/.test(css({ espaco: 'normal' })) && /--sp:108px/.test(css({ espaco: 'amplo' })));
    testar('formas retas: botões e cartões com cantos de 4 px', /--rb:4px/.test(css({ forma: 'reta' })) && /\.btn\{border-radius:var\(--rb\)\}/.test(css({ forma: 'reta' })) && /--r:4px/.test(css({ forma: 'reta' })));
    testar('formas suaves: 12 px nos botões, 16 nos cartões', /--rb:12px/.test(css({ forma: 'suave' })) && /--r:16px/.test(css({ forma: 'suave' })));
    testar('botões só com contorno', /\.btn:not\(\.sec\)\{background:transparent;color:var\(--ac\);box-shadow:inset 0 0 0 2px var\(--c\)\}/.test(css({ botao: 'contorno' })));
    testar('menu que não fica preso ao deslizar', /\.top\{position:relative\}/.test(css({ menuFixo: false })) && !/\.top\{position:relative\}/.test(css({ menuFixo: true })));
    const an = S.render(c, VIVO, {}), d = S.doc(c, VIVO, {});
    testar('animações leves: partes com a classe rv e o script que as mostra ao deslizar (respeita "reduzir movimento")', an.anim && /<section class="rv" id="/.test(an.html) && d.includes('IntersectionObserver') && /prefers-reduced-motion:reduce/.test(an.css));
    const sem = S.render(Object.assign(cheio('cafe'), { tema: Object.assign(cheio('cafe').tema, { anim: 'nenhuma' }) }), VIVO, {});
    testar('sem animação: nada escondido', !sem.anim && !/class="rv"/.test(sem.html));
    const topo = (m, cta) => { const x = cheio(m); x.tema.cta = cta; x.seccoes.forEach(s => { s.on = true; }); return (S.render(x, VIVO, {}).html.match(/<header class="top">[\s\S]*?<\/header>/) || [''])[0]; };
    testar('botão do menu: automático (restaurante Reservar, brunch Encomendar), escolhido ou nenhum', />Reservar</.test(topo('restaurante', 'auto')) && />Encomendar</.test(topo('brunch', 'auto')) && />Encomendar</.test(topo('restaurante', 'encomendar')) && !/class="btn"/.test(topo('restaurante', 'nenhum')));
    const lx = cheio('cafe'); lx.tema.espaco = 'xpto'; lx.tema.forma = '<x>'; lx.paginas = { modo: 'varias', lista: [{ k: 'hack', on: true }, { k: 'menu', on: true, t: 'x'.repeat(80) }] };
    const cx = S.completar(lx);
    testar('valores estranhos são corrigidos (espaço, forma, páginas desconhecidas, nomes longos)', cx.tema.espaco === 'normal' && cx.tema.forma === 'redonda' && !cx.paginas.lista.some(p => p.k === 'hack') && cx.paginas.lista[0].k === 'inicio' && cx.paginas.lista.find(p => p.k === 'menu').t.length === 24);
    const tr = S.trocarModelo(Object.assign(cheio('cafe'), {}), 'brunch');
    testar('trocar de modelo mantém o modo de páginas e as opções escolhidas', tr.paginas.modo === 'varias' && tr.paginas.lista.some(p => p.k === 'loja' && p.on) && tr.tema.anim === 'suave');
}
// ---------------------------------------------------------------- 3. gerador (endereços e pré-visualização de cada página)
{
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-'));
    fs.mkdirSync(path.join(tmp, 's'), { recursive: true }); fs.cpSync(path.join(raiz, 's/site.js'), path.join(tmp, 's/site.js')); fs.cpSync(path.join(raiz, 'scripts'), path.join(tmp, 'scripts'), { recursive: true });
    const c = cheio('restaurante', 'Casa do Mar'); c.fotos.capa = ''; c.fotos.galeria = [];
    const pub = Object.assign({ ok: true, slug: 'casa-do-mar', site: c }, VIVO);
    fs.writeFileSync(path.join(tmp, 'j.json'), JSON.stringify({ lista: [{ slug: 'casa-do-mar', nome: 'Casa do Mar', titulo: 'A sua mesa', descricao: '', imagem: '' }], publicos: { 'casa-do-mar': pub } }));
    fs.mkdirSync(path.join(tmp, 's/casa-do-mar/eventos'), { recursive: true }); fs.writeFileSync(path.join(tmp, 's/casa-do-mar/eventos/index.html'), '<script>window.DS_PAGINA="eventos";</script>');
    fs.mkdirSync(path.join(tmp, 's/casa-do-mar/manual'), { recursive: true }); fs.writeFileSync(path.join(tmp, 's/casa-do-mar/manual/index.html'), 'feito à mão');
    try { const nm = (process.env.NODE_PATH || '').split(path.delimiter).find(d => d && fs.existsSync(path.join(d, 'sharp'))) || path.join(raiz, 'node_modules'); fs.symlinkSync(nm, path.join(tmp, 'node_modules')); } catch (_) {}
    let out = '';
    try { out = execFileSync(process.execPath, [path.join(tmp, 'scripts/sites.mjs')], { cwd: tmp, env: Object.assign({}, process.env, { SITES_JSON: path.join(tmp, 'j.json') }), encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || e.message); }
    const f = p => path.join(tmp, 's/casa-do-mar', p, 'index.html');
    const fe = p => fs.existsSync(f(p));
    testar('gerador: uma página por página com conteúdo (menu, sobre, reservas, contactos)', ['', 'menu', 'sobre', 'reservas', 'contactos'].every(fe) && !fe('galeria') && !fe('loja'), out.slice(-300));
    const m = fe('menu') ? fs.readFileSync(f('menu'), 'utf8') : '';
    testar('gerador: a página Carta tem título, og:url e imagem 1200×630 próprios', /<title>Carta · Casa do Mar<\/title>/.test(m) && m.includes('og:url" content="https://diostock.pt/s/casa-do-mar/menu/"') && /og:image:width" content="1200"/.test(m) && /og:image:height" content="630"/.test(m) && /twitter:card" content="summary_large_image"/.test(m) && /og:title" content="Carta · Casa do Mar"/.test(m) && m.includes('window.DS_PAGINA="menu"'));
    testar('gerador: páginas que deixaram de existir saem; pastas feitas à mão ficam', !fe('eventos') && fe('manual') || (fe('eventos') ? false : fe('manual')), out.slice(-200));
    fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------- 4. no navegador: página pública, endereços, telemóvel
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const foto = fs.readFileSync(FOTO), tipoFoto = /\.webp$/.test(FOTO) ? 'image/webp' : 'image/jpeg';
const PUB = Object.assign({ ok: true, slug: 'casa-do-mar', site: cheio('restaurante'), publicado_em: '2026-12-28T20:00:00Z' }, VIVO);
async function ctxPub(w, h, site) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await ctx.route(/exemplo\.pt\/.*\.jpg/, r => r.fulfill({ status: 200, contentType: tipoFoto, body: foto }));
    await ctx.route(/googleapis|gstatic|jsdelivr/, r => r.abort());
    await ctx.route(/diostock\.pt\/(fontes|s\/fontes)\//, r => { const p = new URL(r.request().url()).pathname; const fi = path.join(raiz, p); fs.existsSync(fi) ? r.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(fi) }) : r.abort(); });
    await ctx.route(/supabase\.co\/rest\/v1\/rpc\/site_modelo_publico/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({}, PUB, site ? { site } : {})) }));
    return ctx;
}
const pag = (html, slug, pagina) => `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>x</title></head><body><script>window.DS_SLUG=${JSON.stringify(slug)};${pagina ? `window.DS_PAGINA=${JSON.stringify(pagina)};` : ''}window.DS_SITE_JSON=null;</script><script src="/s/site.js"></script><script src="/s/pagina.js"></script></body></html>`;
{
    const ctx = await ctxPub(1280, 900);
    // página gerada s/<endereço>/menu/
    await ctx.route(/\/s\/casa-do-mar\/(menu\/)?$/, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pag('', 'casa-do-mar', /menu\/$/.test(r.request().url()) ? 'menu' : '') }));
    const page = await ctx.newPage();
    page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
    await page.goto(BASE + 's/casa-do-mar/menu/'); await page.waitForTimeout(1200);
    const t = await page.evaluate(() => ({ titulo: document.title, carta: !!document.querySelector('.carta'), links: [...document.querySelectorAll('.top > .w > nav a')].map(a => a.getAttribute('href')), atual: (document.querySelector('.top > .w > nav a[aria-current=page]') || {}).textContent }));
    testar('público: s/casa-do-mar/menu/ mostra a Carta, com o título da página', t.titulo === 'Carta · Casa do Mar' && t.carta && t.atual === 'Carta', t);
    testar('público: o menu leva a s/casa-do-mar/<página>/', JSON.stringify(t.links) === JSON.stringify(['/s/casa-do-mar/', '/s/casa-do-mar/menu/', '/s/casa-do-mar/sobre/', '/s/casa-do-mar/reservas/', '/s/casa-do-mar/galeria/', '/s/casa-do-mar/contactos/']), t.links);
    await page.screenshot({ path: CAPS + '/e7e-restaurante-carta-computador.png' });
    await page.click('.top > .w > nav a[href="/s/casa-do-mar/"]'); await page.waitForTimeout(1300);
    testar('público: clicar em Início abre a Início (capa e "Descubra a casa")', await page.evaluate(() => !!document.querySelector('.capa') && /Descubra a casa/.test(document.body.innerText)));
    testar('público: animações leves ligadas (classe anim) e a capa visível', await page.evaluate(() => document.documentElement.classList.contains('anim') && getComputedStyle(document.querySelector('.capa h1')).opacity !== '0'));
    await page.waitForTimeout(800);
    await page.screenshot({ path: CAPS + '/e7e-restaurante-inicio-computador.png' });
    await page.evaluate(() => document.getElementById('explorar').scrollIntoView()); await page.waitForTimeout(1000);
    testar('público: ao deslizar, a parte "Descubra a casa" aparece (animação leve)', await page.evaluate(() => document.getElementById('explorar').classList.contains('vis')));
    await page.screenshot({ path: CAPS + '/e7e-restaurante-descubra-computador.png' });
    // ainda sem página gerada: 404 → /s/?n=&p=
    const p404 = fs.readFileSync(path.join(raiz, '404.html'), 'utf8');
    await ctx.route(/\/s\/casa-do-mar\/galeria\/$/, r => r.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: p404 }));
    await page.goto(BASE + 's/casa-do-mar/galeria/'); await page.waitForTimeout(1500);
    testar('público: página ainda não gerada → /s/?n=casa-do-mar&p=galeria, que mostra a Galeria', /\/s\/\?n=casa-do-mar&p=galeria/.test(page.url()) && await page.evaluate(() => !!document.querySelector('.gal') && document.title === 'Galeria · Casa do Mar'), page.url());
    testar('público: em /s/?n= os links usam &p=', await page.evaluate(() => [...document.querySelectorAll('.top > .w > nav a')].map(a => a.getAttribute('href')).includes('/s/?n=casa-do-mar&p=menu')));
    // domínio próprio: /menu/ na raiz
    await ctx.route(/127\.0\.0\.1:\d+\/menu\/$/, r => r.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: pag('', 'casa-do-mar', '') }));
    await page.goto(BASE + 'menu/'); await page.waitForTimeout(1300);
    testar('domínio próprio: casadomar.pt/menu/ mostra a Carta e os links ficam /sobre/, /contactos/…', await page.evaluate(() => !!document.querySelector('.carta') && [...document.querySelectorAll('.top > .w > nav a')].map(a => a.getAttribute('href')).join(' ') === '/ /menu/ /sobre/ /reservas/ /galeria/ /contactos/'));
    await ctx.close();
}
{
    // telemóvel: botão "Menu"
    const ctx = await ctxPub(390, 844);
    await ctx.route(/\/s\/casa-do-mar\/$/, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pag('', 'casa-do-mar', '') }));
    const page = await ctx.newPage();
    await page.goto(BASE + 's/casa-do-mar/'); await page.waitForTimeout(1300);
    testar('telemóvel: o menu do topo vira um botão "Menu" (o de computador esconde-se)', await page.evaluate(() => getComputedStyle(document.querySelector('.top > .w > nav')).display === 'none' && getComputedStyle(document.querySelector('.mnav')).display !== 'none'));
    testar('telemóvel: nada sai do ecrã na horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= 391));
    await page.screenshot({ path: CAPS + '/e7e-restaurante-inicio-telemovel.png' });
    await page.click('.mnav summary'); await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const n = document.querySelector('.mnav nav'), r = n.getBoundingClientRect(); return { vis: r.width > 150 && r.right <= 391, n: n.querySelectorAll('a').length, alt: [...n.querySelectorAll('a')].every(a => a.getBoundingClientRect().height >= 40) }; });
    testar('telemóvel: "Menu" abre a lista das páginas, com altura para o dedo', m.vis && m.n === 6 && m.alt, m);
    await page.screenshot({ path: CAPS + '/e7e-menu-telemovel.png' });
    await page.click('.mnav nav a[href="/s/casa-do-mar/contactos/"]').catch(() => {});
    await ctx.close();
    for (const mod of ['cafe', 'brunch']) {
        const c2 = await ctxPub(1280, 900, cheio(mod, mod === 'cafe' ? 'Café da Praça' : 'Brunch & Co'));
        await c2.route(/\/s\/casa-do-mar\/(menu\/)?$/, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pag('', 'casa-do-mar', /menu\/$/.test(r.request().url()) ? 'menu' : '') }));
        const p2 = await c2.newPage(); await p2.goto(BASE + 's/casa-do-mar/'); await p2.waitForTimeout(1500);
        await p2.screenshot({ path: CAPS + `/e7e-${mod}-inicio-computador.png` });
        await p2.goto(BASE + 's/casa-do-mar/menu/'); await p2.waitForTimeout(1300); await p2.screenshot({ path: CAPS + `/e7e-${mod}-menu-computador.png` });
        await p2.setViewportSize({ width: 390, height: 844 }); await p2.goto(BASE + 's/casa-do-mar/'); await p2.waitForTimeout(1300); await p2.screenshot({ path: CAPS + `/e7e-${mod}-inicio-telemovel.png` });
        await c2.close();
    }
}

// ---------------------------------------------------------------- 5. editor
async function abrirEditor(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await ctx.route(/exemplo\.pt\/.*\.jpg/, r => r.fulfill({ status: 200, contentType: tipoFoto, body: foto }));
    await ctx.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js/, r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); } catch (_) {} });
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); currentPlan = 'pro'; currentEmpresa = 'Casa do Mar'; window.__dsSiteVivo = { reservas: 'tokR', fidelidade: 'AbC123' }; switchTab('site'); });
    await page.waitForTimeout(500);
    await page.click('#site-meu [data-modelo="restaurante"]'); await page.waitForTimeout(700);
    await page.evaluate(c => { const ED = dsSiteEditor.ED; Object.assign(ED.cfg, { textos: Object.assign(ED.cfg.textos, c.textos), menu: c.menu, fotos: Object.assign(ED.cfg.fotos, c.fotos), contactos: c.contactos, eventos: c.eventos, legal: c.legal }); dsSiteSet('nome', 'Casa do Mar'); }, cheio('restaurante'));
    await page.waitForTimeout(300);
    return { page, ctx };
}
const prev = page => page.evaluate(() => document.getElementById('se-if').srcdoc);
{
    const { page, ctx } = await abrirEditor(1280, 860);
    await page.evaluate(() => dsSiteGrupo('paginas', 1)); await page.waitForTimeout(250);
    const g = await page.evaluate(() => ({ modo: document.querySelector('.se-modo [aria-checked=true]').innerText, linhas: [...document.querySelectorAll('.se-pg')].map(x => x.dataset.pg), url: (document.querySelector('.se-pg[data-pg="menu"] .url') || {}).textContent }));
    testar('editor: grupo "Páginas e menu" com "Várias páginas" escolhido e uma linha por página', /Várias páginas/.test(g.modo) && g.linhas.join(',') === 'inicio,menu,sobre,reservas,galeria,contactos,eventos,loja' && /\/s\/.*\/menu\/$/.test(g.url || ''), g);
    const pb = await page.evaluate(() => [...document.querySelectorAll('#se-pbar button')].map(b => b.textContent).join(','));
    testar('editor: por cima da prévia, um botão por página ligada', pb === 'Início,Carta,Sobre,Reservas,Galeria,Contactos', pb);
    await page.screenshot({ path: CAPS + '/e7e-editor-paginas-computador.png' });
    await page.click('#se-pbar button:has-text("Carta")'); await page.waitForTimeout(500);
    let h = await prev(page);
    testar('editor: "Carta" mostra a página Carta na prévia', h.includes('class="migalhas"') && h.includes('Polvo à lagareiro') && /aria-current="page">Carta</.test(h));
    await page.frameLocator('#se-if').locator('.top > .w > nav a[data-pag="sobre"]').click(); await page.waitForTimeout(500);
    testar('editor: clicar no menu dentro da prévia muda de página (Sobre)', /aria-current="page">Sobre</.test(await prev(page)) && await page.evaluate(() => document.querySelector('#se-pbar button.on').textContent === 'Sobre'));
    // renomear, desligar e mudar a ordem
    await page.fill('.se-pg[data-pg="menu"] [data-pgnome]', 'A nossa carta'); await page.waitForTimeout(400);
    testar('editor: mudar o nome no menu muda a prévia', (await prev(page)).includes('>A nossa carta</a>'));
    await page.click('.se-pg[data-pg="galeria"] .se-sw input'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('editor: desligar a Galeria tira-a do menu', !navDe(h).includes('Galeria') && await page.evaluate(() => !dsSiteEditor.ED.cfg.paginas.lista.find(p => p.k === 'galeria').on));
    await page.click('.se-pg[data-pg="contactos"] [aria-label^="Subir"]'); await page.waitForTimeout(300); await page.click('.se-pg[data-pg="contactos"] [aria-label^="Subir"]'); await page.waitForTimeout(400);
    testar('editor: subir "Contactos" muda a ordem no menu', JSON.stringify(textos(navDe(await prev(page)))) === JSON.stringify(['Início', 'A nossa carta', 'Sobre', 'Contactos', 'Reservas']), textos(navDe(await prev(page))));
    await page.click('.se-pg[data-pg="eventos"] .se-sw input'); await page.waitForTimeout(400);
    testar('editor: ligar "Eventos" mostra-a na prévia (e a secção liga-se)', await page.evaluate(() => dsSiteEditor.ED.pag === 'eventos' && dsSiteEditor.ED.cfg.seccoes.find(s => s.k === 'eventos').on) && (await prev(page)).includes('Noite de fado'));
    // abrir uma secção leva a prévia para a página dela
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteSec('menu'); }); await page.waitForTimeout(400);
    testar('editor: abrir a secção Menu leva a prévia para a página da carta', await page.evaluate(() => dsSiteEditor.ED.pag === 'menu'));
    // opções de desenho
    await page.evaluate(() => dsSiteGrupo('aspeto', 1)); await page.waitForTimeout(250);
    await page.click('#se-lado button:has-text("Amplo")'); await page.click('#se-lado button:has-text("Retas")'); await page.click('#se-lado button:has-text("Só contorno")'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('editor: espaço amplo, formas retas e botões de contorno aparecem logo na prévia', h.includes('--sp:108px') && h.includes('--rb:4px') && h.includes('box-shadow:inset 0 0 0 2px var(--c)'));
    await page.click('#se-lado button:has-text("Editorial")'); await page.waitForTimeout(300);
    testar('editor: letras "Editorial" (Fraunces + Karla)', (await prev(page)).includes("--ft:'Fraunces'") && (await prev(page)).includes("--fb:'Karla'"));
    testar('editor: a prévia fica parada enquanto edita; "Ver a animação" mostra-a', !(await prev(page)).includes('IntersectionObserver') && await (async () => { await page.click('#se-lado button:has-text("Ver a animação")'); await page.waitForTimeout(300); return (await prev(page)).includes('IntersectionObserver'); })());
    await page.click('#se-lado button:has-text("Editorial")'); await page.waitForTimeout(500);
    await page.screenshot({ path: CAPS + '/e7e-editor-estilo-computador.png' });
    // uma página
    await page.evaluate(() => dsSiteGrupo('paginas', 1)); await page.waitForTimeout(200);
    await page.click('.se-modo button:has-text("Uma página")'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('editor: "Uma página" junta tudo e esconde os botões das páginas', h.includes('Polvo à lagareiro') && h.includes('Avenida Marginal') && await page.evaluate(() => document.getElementById('se-pbar').style.display === 'none'));
    await page.click('.se-modo button:has-text("Várias páginas")'); await page.waitForTimeout(300);
    // menu fixo e botão do menu
    await page.click('#se-lado label:has-text("Menu sempre visível") .se-sw input'); await page.waitForTimeout(300);
    await page.click('#se-lado button:has-text("Nenhum")'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('editor: desligar o menu preso e escolher "sem botão" no menu', /\.top\{position:relative\}/.test(h) && !/<header class="top">[\s\S]*?class="btn"[\s\S]*?<\/header>/.test(h) && await page.evaluate(() => dsSiteEditor.ED.cfg.tema.menuFixo === false && dsSiteEditor.ED.cfg.tema.cta === 'nenhum'));
    await ctx.close();
}
{
    const { page, ctx } = await abrirEditor(390, 844);
    await page.evaluate(() => dsSiteGrupo('paginas', 1)); await page.waitForTimeout(250);
    const peq = await page.evaluate(() => [...document.querySelectorAll('#se-lado [data-g="paginas"] button, #se-lado [data-g="paginas"] .se-i')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 30).length);
    testar('telemóvel: botões e campos de "Páginas e menu" com altura para o dedo', peq === 0, peq);
    await page.screenshot({ path: CAPS + '/e7e-editor-paginas-telemovel.png' });
    await page.click('.se-pg[data-pg="menu"] button:has-text("Ver")'); await page.waitForTimeout(700);
    testar('telemóvel: "Ver" abre a prévia já na página Carta, com os botões das páginas em cima', await page.evaluate(() => document.getElementById('se-ov').classList.contains('vp') && dsSiteEditor.ED.pag === 'menu' && getComputedStyle(document.getElementById('se-pbar')).display !== 'none'));
    await page.screenshot({ path: CAPS + '/e7e-editor-previa-telemovel.png' });
    await ctx.close();
}
{   // café: cartões do Início dizem "produtos" e o cartão Reservas tem foto
    const c = cheio('cafe'); c.menu.itens = [{ n: 'Latte', p: 3.8, c: 'Cafés' }, { n: 'Expresso', p: 2, c: 'Cafés' }];
    const h = S.render(c, VIVO, { link: k => '/' + k + '/' }).html;
    testar('café: cartão Menu diz "2 produtos" (não "pratos")', /2 produtos, com os preços/.test(h) && !/2 pratos/.test(h));
    const r = cheio('restaurante'), hr = S.render(r, VIVO, { link: k => '/' + k + '/' }).html;
    testar('restaurante continua a dizer "pratos"', /3 pratos, com os preços/.test(hr));
    const card = (hr.match(/<a[^>]*href="\/reservas\/"[^>]*>[\s\S]*?<\/a>/g) || []).find(x => /Escolha o dia/.test(x)) || '';
    testar('Início: cartão Reservas com foto (3.ª foto da galeria)', /g3\.jpg/.test(card), card.slice(0, 200));
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
