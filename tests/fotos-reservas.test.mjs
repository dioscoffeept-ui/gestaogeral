// Etapa 7, parte B (28/12/2026): ajustar fotos (enquadrar, zoom, ponto focal, cortes da capa/galeria/cartão de partilha),
// galeria (arrastar, apagar, trocar, legenda, fotos das fichas) e a página de reservas nova (estilo Beach Pizza).
// Sem rede e sem reservas reais: tudo simulado no navegador. Uso: node tests/fotos-reservas.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const CAPS = process.env.CAPTURAS || '/tmp';
const FOTO = process.env.FOTO_TESTE || path.join(raiz, 'tests/fixtures/foto-teste.jpg');
const LOGO = process.env.LOGO_TESTE || '';
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const fotoBuf = fs.readFileSync(FOTO), tipoFoto = /\.webp$/.test(FOTO) ? 'image/webp' : 'image/jpeg';
const servirFotos = async ctx => {
    await ctx.route(/exemplo\.pt\/.*\.(jpg|webp)/, r => r.fulfill({ status: 200, contentType: tipoFoto, body: fotoBuf, headers: { 'Access-Control-Allow-Origin': '*' } }));
    if (LOGO) await ctx.route(/exemplo\.pt\/logo\.png/, r => r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(LOGO), headers: { 'Access-Control-Allow-Origin': '*' } }));
};

// ------------------------------------------------------------------ 1. o desenho (s/site.js): enquadramento e legendas no site público
const S = createRequire(import.meta.url)(path.join(raiz, 's/site.js'));
{
    const c = S.novo('cafe', 'Casa'); c.paginas.modo = 'uma'; c.tema.anim = 'nenhuma'; c.fotos.capa = 'https://exemplo.pt/capa.jpg'; c.fotos.galeria = ['https://exemplo.pt/a.jpg', 'https://exemplo.pt/b.jpg'];
    c.fotos.aj = { 'https://exemplo.pt/capa.jpg': { x: 20, y: 30, z: 1.6 } }; c.fotos.legendas = { 'https://exemplo.pt/a.jpg': 'Pastel de nata <b>quente</b>' };
    const h = S.doc(c, {}, {});
    testar('site: a capa usa o ponto focal e o zoom guardados', h.includes('object-position:20% 30%;transform:scale(1.6);transform-origin:20% 30%'));
    testar('site: a legenda aparece por cima da foto e serve de texto alternativo (sem virar código)', h.includes('<figcaption>Pastel de nata &lt;b&gt;quente&lt;/b&gt;</figcaption>') && h.includes('alt="Pastel de nata &lt;b&gt;quente&lt;/b&gt;"'));
    testar('site: foto sem ajuste fica centrada, sem zoom', /b\.jpg" alt="" loading="lazy" style="object-position:50% 50%"/.test(h));
    const velho = S.doc({ modelo: 'cafe', fotos: { capa: 'https://exemplo.pt/capa.jpg', galeria: ['https://exemplo.pt/a.jpg'] } }, {}, {});
    testar('site: sites já publicados (sem ajustes) continuam a mostrar as fotos', velho.includes('src="https://exemplo.pt/a.jpg"') && velho.includes('src="https://exemplo.pt/capa.jpg"'));
    testar('site: ajuste estranho é limitado (zoom 1–3, 0–100 %)', JSON.stringify(S.ajuste({ x: -5, y: 400, z: 9 })) === '{"x":0,"y":100,"z":3}' && JSON.stringify(S.ajuste({ x: 'a' })) === '{"x":50,"y":50,"z":1}');
}

// ------------------------------------------------------------------ 2. editor: ajustar fotos e galeria
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await servirFotos(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); } catch (_) {} });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js/, r => r.abort());
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(() => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Pastelaria São João';
        appState.recipes = [
            { id: 'r_nata', type: 'BAR', name: 'Pastel de nata', category: 'Doces', pvp: 1.4, image: 'https://exemplo.pt/nata.jpg', ingredients: [] },
            { id: 'r_tosta', type: 'KITCHEN', name: 'Tosta mista', category: 'Salgados', pvp: 4.5, image: 'https://exemplo.pt/tosta.jpg', ingredients: [] },
            { id: 'r_sem', type: 'KITCHEN', name: 'Sem foto', category: 'Salgados', ingredients: [] }];
        try { balcaoAplicar(); } catch (_) {}
        window.__dsSiteVivo = { reservas: 'tokR', fidelidade: null };
        switchTab('site');
    });
    await page.waitForTimeout(500);
    await page.click('#site-meu [data-modelo="cafe"]'); await page.waitForTimeout(700);
    await page.evaluate(() => { const f = dsSiteEditor.ED.cfg.fotos; f.capa = 'https://exemplo.pt/capa.jpg'; f.galeria = ['https://exemplo.pt/g1.jpg', 'https://exemplo.pt/g2.jpg', 'https://exemplo.pt/g3.jpg']; dsSiteSet('nome', 'Pastelaria São João'); });
    await page.waitForTimeout(300);
    return page;
}
const prev = page => page.evaluate(() => document.getElementById('se-if').srcdoc);
const fotos = page => page.evaluate(() => JSON.parse(JSON.stringify(dsSiteEditor.ED.cfg.fotos)));
{
    const page = await abrir(1280, 860);
    // ---- capa: ajustar
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.waitForTimeout(200);
    testar('capa: botão "Ajustar" ao lado da foto', await page.locator('#se-lado button:has-text("Ajustar")').first().isVisible());
    await page.locator('#se-lado .se-foto button:has-text("Ajustar")').first().click(); await page.waitForTimeout(400);
    testar('ajustar abre o quadro com prévia de telemóvel e computador', await page.evaluate(() => !!document.getElementById('aj-palco') && !!document.getElementById('aj-pv-tel') && !!document.getElementById('aj-pv-pc')));
    const quad = await page.evaluate(() => { const r = document.getElementById('aj-palco').getBoundingClientRect(), t = document.getElementById('aj-pv-tel').getBoundingClientRect(), p = document.getElementById('aj-pv-pc').getBoundingClientRect(); return { palco: r.width / r.height, tel: t.width / t.height, pc: p.width / p.height }; });
    testar('café: capa 4:5 no computador e quadrada no telemóvel (os cortes do site)', Math.abs(quad.palco - .8) < .03 && Math.abs(quad.pc - .8) < .03 && Math.abs(quad.tel - 1) < .03, quad);
    const b = await page.locator('#aj-palco').boundingBox();
    await page.mouse.click(b.x + b.width * .2, b.y + b.height * .3); await page.waitForTimeout(150);
    let st = await page.evaluate(() => document.querySelector('#aj-pv-tel img').getAttribute('style'));
    testar('tocar num ponto fixa o ponto focal (20 %, 30 %) e as prévias mudam logo', /object-position:20% 30%/.test(st), st);
    await page.fill('#aj-z', '1.6'); await page.dispatchEvent('#aj-z', 'input'); await page.waitForTimeout(100);
    st = await page.evaluate(() => document.querySelector('#aj-pv-pc img').getAttribute('style'));
    testar('zoom 160 % nas prévias', /scale\(1\.6\)/.test(st) && await page.evaluate(() => document.getElementById('aj-zv').textContent === '160%'), st);
    await page.mouse.move(b.x + b.width * .5, b.y + b.height * .5); await page.mouse.down(); await page.mouse.move(b.x + b.width * .5 - 40, b.y + b.height * .5, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(100);
    const xArr = await page.evaluate(() => +getComputedStyle(document.querySelector('.aj-foco')).left.replace('px', '') / document.getElementById('aj-palco').clientWidth * 100);
    testar('arrastar a foto para a esquerda leva o ponto focal para a direita', xArr > 20, xArr);
    await page.focus('#aj-palco'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    testar('setas do teclado também mexem o enquadramento', await page.evaluate(() => /% 34%/.test(document.querySelector('#aj-pv-tel img').getAttribute('style'))));
    await page.screenshot({ path: CAPS + '/e7b-ajustar-computador.png' });
    await page.click('#aj-ok'); await page.waitForTimeout(500);
    let f = await fotos(page), a = f.aj['https://exemplo.pt/capa.jpg'];
    testar('"Usar este enquadramento" guarda no rascunho (ponto focal + zoom)', a && a.y === 34 && a.z === 1.6 && a.x > 20, a);
    testar('a prévia do site mostra a capa enquadrada', (await prev(page)).includes(`object-position:${a.x}% 34%;transform:scale(1.6)`));
    await page.locator('#se-lado .se-foto button:has-text("Ajustar")').first().click(); await page.waitForTimeout(300);
    await page.click('#se-aj .aj-zoom button'); await page.click('#aj-ok'); await page.waitForTimeout(300);
    testar('"Repor" volta ao centro sem zoom (e não guarda ajuste)', !(await fotos(page)).aj['https://exemplo.pt/capa.jpg']);

    // ---- cartão de partilha: corta mesmo a imagem em 1200×630
    await page.click('#se-lado button:has-text("Ajustar o cartão")'); await page.waitForTimeout(400);
    testar('cartão de partilha: prévia "No WhatsApp" em 1200×630', await page.evaluate(() => { const r = document.getElementById('aj-palco').getBoundingClientRect(); return Math.abs(r.width / r.height - 1200 / 630) < .03 && !!document.getElementById('aj-pv-wa'); }));
    await page.screenshot({ path: CAPS + '/e7b-partilha-computador.png' });
    await page.click('#aj-ok'); await page.waitForTimeout(1200);
    f = await fotos(page);
    const dim = await page.evaluate(u => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r(null); i.src = u; }), f.partilha || '');
    testar('cartão de partilha cortado: JPEG 1200×630 guardado no rascunho', /^data:image\/jpeg/.test(f.partilha || '') && dim && dim[0] === 1200 && dim[1] === 630, dim);

    // ---- galeria
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteSec('galeria'); }); await page.waitForTimeout(300);
    const ordem = async () => (await fotos(page)).galeria.map(u => u.split('/').pop()).join(',');
    testar('galeria: cada foto com Ajustar, Trocar, setas, Apagar e legenda', await page.evaluate(() => [...document.querySelectorAll('#se-gal2 .gi')].every(g => /Ajustar/.test(g.innerText) && /Trocar/.test(g.innerText) && /Apagar/.test(g.innerText) && g.querySelector('[data-leg]'))));
    const p3 = await page.locator('#se-gal2 .gi[data-i="2"] .pega').boundingBox(), r1 = await page.locator('#se-gal2 .gi[data-i="0"]').boundingBox();
    await page.mouse.move(p3.x + 4, p3.y + 6); await page.mouse.down(); await page.mouse.move(r1.x + 120, r1.y + 20, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
    testar('arrastar a 3.ª foto para cima muda a ordem', await ordem() === 'g3.jpg,g1.jpg,g2.jpg', await ordem());
    await page.click('#se-gal2 .gi[data-i="2"] [aria-label^="Subir"]'); await page.waitForTimeout(300);
    testar('as setas também mudam a ordem', await ordem() === 'g3.jpg,g2.jpg,g1.jpg', await ordem());
    await page.fill('#se-gal2 [data-leg="0"]', 'Esplanada ao fim da tarde'); await page.waitForTimeout(400);
    let h = await prev(page);
    testar('legenda escrita aparece na prévia do site', h.includes('<figcaption>Esplanada ao fim da tarde</figcaption>'));
    testar('a ordem da galeria na prévia é a do editor', h.indexOf('g3.jpg') < h.indexOf('g2.jpg') && h.indexOf('g2.jpg') < h.indexOf('g1.jpg'));
    await page.click('#se-gal2 .gi[data-i="0"] button:has-text("Ajustar")'); await page.waitForTimeout(300);
    testar('galeria: quadro quadrado (como no site)', await page.evaluate(() => { const r = document.getElementById('aj-palco').getBoundingClientRect(); return Math.abs(r.width - r.height) < 3; }));
    await page.keyboard.press('ArrowRight'); await page.click('#aj-ok'); await page.waitForTimeout(300);
    testar('foto da galeria fica enquadrada no site', (await prev(page)).includes('g3.jpg" alt="Esplanada ao fim da tarde" loading="lazy" style="object-position:52% 50%"'));
    // trocar: mantém o lugar e a legenda
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#se-gal2 .gi[data-i="0"] button:has-text("Trocar")')]);
    await fc.setFiles(FOTO); await page.waitForTimeout(1200);
    f = await fotos(page);
    testar('trocar a foto mantém o lugar e a legenda (e esquece o enquadramento antigo)', /^data:image/.test(f.galeria[0]) && f.legendas[f.galeria[0]] === 'Esplanada ao fim da tarde' && !f.aj['https://exemplo.pt/g3.jpg'] && !f.legendas['https://exemplo.pt/g3.jpg'] && f.galeria.length === 3);
    // apagar
    await page.click('#se-gal2 .gi[data-i="2"] button:has-text("Apagar")'); await page.waitForTimeout(300);
    testar('apagar tira a foto do rascunho', (await fotos(page)).galeria.length === 2 && !(await prev(page)).includes('g1.jpg'));
    // fotos das fichas
    await page.click('#se-lado button:has-text("Usar fotos das fichas")'); await page.waitForTimeout(300);
    testar('fotos das fichas: só fichas com foto', await page.evaluate(() => document.querySelectorAll('#se-gfichas .se-fgrid label').length === 2 && !/Sem foto/.test(document.getElementById('se-gfichas').innerText)));
    await page.screenshot({ path: CAPS + '/e7b-fotos-fichas-computador.png' });
    await page.check('#se-gfichas input[value="https://exemplo.pt/nata.jpg"]'); await page.click('#se-gfichas .bp'); await page.waitForTimeout(400);
    f = await fotos(page);
    testar('a foto da ficha entra na galeria com o nome da ficha como legenda', f.galeria.includes('https://exemplo.pt/nata.jpg') && f.legendas['https://exemplo.pt/nata.jpg'] === 'Pastel de nata');
    await page.evaluate(() => document.getElementById('se-gal2').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7b-galeria-computador.png' });
    // limite de 12
    await page.evaluate(() => { const g = dsSiteEditor.ED.cfg.fotos.galeria; while (g.length < 12) g.push('https://exemplo.pt/x' + g.length + '.jpg'); dsSiteSec('galeria'); dsSiteSec('galeria'); }); await page.waitForTimeout(300);
    testar('com 12 fotos, "Adicionar" e "fichas" ficam desligados', await page.evaluate(() => [...document.querySelectorAll('#se-lado button')].filter(b => /Adicionar fotos|Usar fotos das fichas/.test(b.textContent)).every(b => b.disabled)));
    await page.context().close();
}
{
    const page = await abrir(390, 844);
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.waitForTimeout(200);
    await page.locator('#se-lado .se-foto button:has-text("Ajustar")').first().click(); await page.waitForTimeout(400);
    testar('telemóvel: o quadro de ajustar cabe no ecrã', await page.evaluate(() => { const r = document.getElementById('aj-palco').getBoundingClientRect(), ok = document.getElementById('aj-ok').getBoundingClientRect(); return r.right <= 390 && r.left >= 0 && ok.width > 100; }));
    const b = await page.locator('#aj-palco').boundingBox();
    await page.touchscreen.tap(b.x + b.width * .7, b.y + b.height * .6); await page.waitForTimeout(150);
    testar('telemóvel: tocar com o dedo fixa o ponto focal', await page.evaluate(() => /object-position:7\d% 6\d%/.test(document.querySelector('#aj-pv-tel img').getAttribute('style'))));
    await page.screenshot({ path: CAPS + '/e7b-ajustar-telemovel.png' });
    await page.click('#aj-ok'); await page.waitForTimeout(300);
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteSec('galeria'); }); await page.waitForTimeout(300);
    const peq = await page.evaluate(() => [...document.querySelectorAll('#se-gal2 button, #se-gal2 input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 34).length);
    testar('telemóvel: botões da galeria com altura para o dedo', peq === 0, peq);
    await page.evaluate(() => document.getElementById('se-gal2').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7b-galeria-telemovel.png' });
    await page.context().close();
}

// ------------------------------------------------------------------ 3. página de reservas nova (estilo Beach Pizza) — nada é enviado
const H2 = { passo: 30, dias: {} };
for (let d = 0; d < 7; d++) H2.dias[d] = d === 1 ? { aberto: false } : { aberto: true, abre: '12:00', fecha: '23:00', cozinha: '15:00', t2: { abre: '19:00', cozinha: '22:30' } };
async function reservar(w, h, info, nome) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, acceptDownloads: true });
    await servirFotos(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
    await page.route(/googleapis|gstatic|jsdelivr/, r => r.abort());
    const enviados = [];
    await page.route(/supabase\.co\/rest\/v1\/rpc\/(\w+)/, async r => {
        const fn = r.request().url().split('/').pop(), body = JSON.parse(r.request().postData() || '{}');
        if (fn === 'reserva_site_info') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(info) });
        if (fn === 'reserva_site') { enviados.push(body); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, id: 'abc', estado: body.p_pessoas > 6 ? 'pendente' : 'confirmada' }) }); }
        r.abort();
    });
    await page.goto(BASE + 'reservar/?r=tokR&l=pt&o=site'); await page.waitForTimeout(900);
    return { page, enviados, ctx };
}
{
    const info = { ok: true, nome: 'Pastelaria São João', horario: H2, pausa: false, aspeto: { cor: '#2F5D50', fonte: 'classica', capa: 'https://exemplo.pt/capa.jpg', capa_aj: { x: 50, y: 40 }, logo: LOGO ? 'https://exemplo.pt/logo.png' : undefined, tel: '+351 912 345 678', morada: 'Rua Direita 10, Cascais', site: 'https://diostock.pt/s/pastelaria/' } };
    const { page, enviados, ctx } = await reservar(1280, 900, info);
    const v = await page.evaluate(() => ({ c: getComputedStyle(document.documentElement).getPropertyValue('--c').trim(), ft: getComputedStyle(document.querySelector('h1')).fontFamily, fundo: !!document.querySelector('#fundo img'), nome: document.getElementById('nome').textContent, logo: !!document.querySelector('#logo img, #logo .ini') }));
    testar('reservas: cor e letras do site do restaurante', /^#2f5d50$/i.test(v.c) && /Fraunces/.test(v.ft), v);
    testar('reservas: foto da casa no fundo (desfocada) e logótipo redondo em cima', v.fundo && v.logo && v.nome === 'Pastelaria São João', v);
    const mes1 = await page.textContent('#cal-mes');
    await page.click('#cal-seg'); await page.waitForTimeout(150);
    testar('reservas: calendário do mês (setas) com o dia de folga riscado', await page.evaluate(m => document.getElementById('cal-mes').textContent !== m && document.querySelectorAll('#dias button.fechado').length >= 4 && document.querySelectorAll('#dias button:not(:disabled)').length > 20, mes1));
    // escolher um dia com dois turnos
    await page.evaluate(() => { const b = [...document.querySelectorAll('#dias button:not(:disabled)')].slice(-1)[0]; b.click(); });
    await page.waitForTimeout(200);
    const hs = await page.evaluate(() => ({ grupos: [...document.querySelectorAll('#horas .grupo')].map(g => g.textContent), n: document.querySelectorAll('#horas button').length, ate: document.getElementById('ate').textContent }));
    testar('reservas: horas separadas em Almoço e Jantar, com a última hora', JSON.stringify(hs.grupos) === '["Almoço","Jantar"]' && hs.n > 8 && /22:00/.test(hs.ate), hs);
    await page.click('#horas button[data-h="20:00"]'); await page.click('#mais'); await page.click('#mais');
    testar('reservas: resumo antes de confirmar', /às 20:00 · 4 pessoas/.test(await page.textContent('#resumo')));
    await page.screenshot({ path: CAPS + '/e7b-reservas-computador.png', fullPage: true });
    await page.click('#enviar'); await page.waitForTimeout(200);
    testar('reservas: sem nome, avisa e não envia', /nome/.test(await page.textContent('#erro')) && enviados.length === 0);
    await page.fill('#i-nome', 'Ana Silva'); await page.fill('#i-tel', '912345678'); await page.fill('#i-nota', 'Aniversário');
    await page.click('#enviar'); await page.waitForTimeout(700);
    testar('reservas: envia uma vez, com origem "site" (simulado, nada real)', enviados.length === 1 && enviados[0].p_pessoas === 4 && enviados[0].p_hora === '20:00' && enviados[0].p_origem === 'site');
    const conf = await page.evaluate(() => ({ t: document.getElementById('feito-t').textContent, det: document.getElementById('det').innerText, wa: document.getElementById('g-wpp').href, tel: document.querySelector('#contacto a') && document.querySelector('#contacto a').getAttribute('href'), ok: getComputedStyle(document.querySelector('.ok-r')).transform }));
    testar('reservas: "Mesa reservada!" com dia, hora, pessoas e nome', conf.t === 'Mesa reservada!' && /20:00 · 4 pessoas/.test(conf.det) && /Ana Silva/.test(conf.det), conf);
    testar('reservas: guardar no WhatsApp, com o texto da reserva', /^https:\/\/wa\.me\/\?text=/.test(conf.wa) && decodeURIComponent(conf.wa).includes('Reserva em Pastelaria São João') && decodeURIComponent(conf.wa).includes('Ana Silva'));
    testar('reservas: para alterar, liga para o telefone do restaurante', conf.tel === 'tel:+351912345678', conf.tel);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#g-cal')]);
    const ics = fs.readFileSync(await dl.path(), 'utf8');
    testar('reservas: "Calendário" descarrega o evento (.ics) com hora de Lisboa e morada', dl.suggestedFilename() === 'reserva.ics' && /DTSTART;TZID=Europe\/Lisbon:\d{8}T200000/.test(ics) && /LOCATION:Rua Direita 10  Cascais/.test(ics) && /DTEND;TZID=Europe\/Lisbon:\d{8}T220000/.test(ics));
    await page.waitForTimeout(700);
    await page.screenshot({ path: CAPS + '/e7b-reservas-confirmada-computador.png', fullPage: true });
    await page.click('#outra'); await page.waitForTimeout(300);
    testar('reservas: "Fazer outra reserva" volta ao formulário', await page.evaluate(() => !document.getElementById('f').classList.contains('hidden') && document.getElementById('feito').classList.contains('hidden')));
    await page.click('.lang button[data-l="en"]'); await page.waitForTimeout(200);
    testar('reservas: em inglês', await page.evaluate(() => /How many guests\?/.test(document.body.innerText) && /Confirm booking/.test(document.body.innerText)));
    await ctx.close();
}
{
    // telemóvel; grupo grande fica pendente
    const info = { ok: true, nome: 'Pastelaria São João', horario: H2, pausa: false, aspeto: { cor: '#2F5D50', fonte: 'classica', capa: 'https://exemplo.pt/capa.jpg', logo: LOGO ? 'https://exemplo.pt/logo.png' : undefined, tel: '+351 912 345 678' } };
    const { page, enviados, ctx } = await reservar(390, 844, info);
    testar('telemóvel: nada sai do ecrã na horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= 391));
    const peq = await page.evaluate(() => [...document.querySelectorAll('#f button, #f input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 42).length);
    testar('telemóvel: botões e campos com altura para o dedo (≥ 42 px)', peq === 0, peq);
    await page.screenshot({ path: CAPS + '/e7b-reservas-telemovel.png' });
    await page.evaluate(() => { const b = [...document.querySelectorAll('#dias button:not(:disabled)')].slice(-1)[0]; b.click(); }); await page.click('#horas button[data-h="13:00"]');
    for (let i = 0; i < 6; i++) await page.click('#mais');
    testar('telemóvel: mais de 6 pessoas avisa que o restaurante confirma', await page.isVisible('#aviso-grupo'));
    await page.fill('#i-nome', 'Grupo Teste'); await page.fill('#i-tel', '912345678'); await page.click('#enviar'); await page.waitForTimeout(800);
    testar('telemóvel: grupo grande → "Pedido de reserva enviado" e aviso de confirmação', await page.evaluate(() => document.getElementById('feito-t').textContent === 'Pedido de reserva enviado' && /vai confirmar/.test(document.getElementById('det').innerText)) && enviados.length === 1);
    await page.screenshot({ path: CAPS + '/e7b-reservas-confirmada-telemovel.png', fullPage: true });
    await ctx.close();
}
{
    // restaurante sem site: aspeto Dio'Stock, inicial no círculo
    const { page, ctx } = await reservar(390, 844, { ok: true, nome: 'Tasca do Zé', horario: H2, pausa: false });
    testar('sem site: cor do Dio\'Stock e inicial do nome no círculo', await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c').trim().toLowerCase() === '#983808' && document.getElementById('ini').textContent === 'T' && !document.querySelector('#fundo img')));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
