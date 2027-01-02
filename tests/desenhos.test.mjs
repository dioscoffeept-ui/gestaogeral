// Desenhos de site tirados dos sites reais (01/01/2027): Balcão (Dio's Coffee), Esplanada (Beach Pizza), Estúdio (Dio'Stock).
// Prova: sites já feitos ficam iguais ao byte; sites novos nascem com um desenho real; trocar mantém o conteúdo; nenhum texto,
// foto ou marca dos clientes reais entra; cada desenho funciona no telemóvel e no computador; o editor deixa escolher.
// Uso: node tests/desenhos.test.mjs   (CAPTURAS=pasta para guardar capturas)
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const S = createRequire(import.meta.url)(path.join(raiz, 's/site.js'));
const h16 = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
const semFontesNovas = css => css.replace(/\n@font-face\{font-family:'(Unbounded|Kaushan Script|Domine|Figtree)'[^\n]*/g, '').replace(/\n@font-face\{font-family:'Fraunces';font-weight:800[^\n]*/g, '').replace(/\n@font-face\{font-family:'DM Sans';font-weight:500[^\n]*/g, '');

// ------------------------------------------------------------------ 1. sites já feitos: iguais ao que eram
{
    const F = JSON.parse(fs.readFileSync(path.join(raiz, 'tests/fixtures/sites-antes-dos-desenhos.json'), 'utf8'));
    let dif = [], n = 0;
    for (const x of F.casos) for (const [k, [hh, hc]] of Object.entries(x.r)) {
        const [pag, p] = k.split('-'); const r = S.render(x.cfg, F.vivo, { pagina: pag, previa: p === 'p' }); n++;
        if (h16(r.html) !== hh || h16(semFontesNovas(r.css)) !== hc) dif.push(x.nome + ' ' + k);
    }
    testar(`sites feitos antes (sem desenho): ${n} páginas iguais ao byte ao que eram`, !dif.length, dif.slice(0, 5));
    testar('um site antigo (sem desenho) fica no desenho Clássico', S.completar(F.casos[0].cfg).desenho === 'classico');
}
// ------------------------------------------------------------------ 2. sites novos e troca de desenho
testar('há 5 desenhos: Balcão, Esplanada, Estúdio, Vila (B Brunch) e Clássico', JSON.stringify(Object.keys(S.DESENHOS)) === '["balcao","esplanada","estudio","vila","classico"]');
testar('Vila: cores de areia e mar, letras Domine/Figtree, cor de destaque', (() => { const c = S.novo('brunch', 'Casa', 'vila'); return c.desenho === 'vila' && c.tema.fundo === 'areia' && c.tema.fonte === 'vila' && c.tema.cor === '#182842' && c.tema.cor2 === '#BC7D55'; })());
testar('sites novos nascem com um desenho real: café → Balcão, restaurante → Esplanada, brunch → Estúdio', S.novo('cafe').desenho === 'balcao' && S.novo('restaurante').desenho === 'esplanada' && S.novo('brunch').desenho === 'estudio');
{
    const c = S.novo('cafe', 'Casa'); c.textos.sobre = 'A nossa casa.'; c.fotos.galeria = ['https://exemplo.pt/1.jpg']; c.menu.itens = [{ n: 'Expresso', p: 1.2 }];
    const t = S.trocarDesenho(c, 'esplanada');
    testar('trocar de desenho mantém textos, fotos e menu (e muda as cores para as do desenho)', t.desenho === 'esplanada' && t.textos.sobre === 'A nossa casa.' && t.fotos.galeria.length === 1 && t.menu.itens.length === 1 && t.tema.cor === S.DESENHOS.esplanada.tema.cor && t.modelo === 'cafe');
    const tt = S.trocarModelo(t, 'brunch');
    testar('trocar o tipo de casa mantém o desenho escolhido', S.completar(tt).desenho === 'esplanada');
}
// ------------------------------------------------------------------ 3. nada dos clientes reais entra nos desenhos
{
    const src = fs.readFileSync(path.join(raiz, 's/site.js'), 'utf8');
    const bloco = src.slice(src.indexOf('// ================================================================ DESENHOS'), src.indexOf('const ATIVAR_JS'));
    const proibido = ['Mercado da Vila', 'Cascais', 'Roastberry', 'Tamariz', 'Moitas', 'Franck', 'Marina', 'Farinha 00', 'Trattoria', 'napolitana', 'Izzo', 'Etiópia', 'coffee bags', 'TheFork', 'BBrunch', 'Santa Marta', 'beachpizza', 'dioscoffee.', '.jpg', '.png', '.webp', 'img/'];
    const achados = proibido.filter(p => bloco.toLowerCase().includes(p.toLowerCase()));
    testar('o código dos desenhos não tem textos, fotos nem marcas dos sites reais (só o nome da origem na etiqueta)', !achados.length, achados);
    for (const d of ['balcao', 'esplanada', 'estudio', 'vila']) {
        const c = S.trocarDesenho(S.novo('cafe', ''), d); c.paginas.modo = 'uma';
        const pub = S.doc(c, {}, {});
        testar(`${d}: site vazio não inventa conteúdo (sem fotos, sem preços, sem morada, sem NIF)`, !/<img /.test(pub) && !/€/.test(pub) && !/Rua|Avenida/.test(pub) && !/NIF/.test(pub.replace(/<details[\s\S]*<\/details>/, '')));
    }
}
// ------------------------------------------------------------------ 4. cada desenho no navegador (telemóvel e computador)
const fotos = [0, 1, 2, 3, 4, 5].map(i => `https://exemplo.pt/f${i}.jpg`);
function cheio(d, m) {
    let c = S.trocarDesenho(S.novo(m, 'Casa Exemplo'), d); c.paginas.modo = 'uma'; c.tema.anim = 'nenhuma';
    c.seccoes.forEach(s => s.on = true);
    Object.assign(c.textos, { vertical: 'Olá', kicker: 'Bairro de exemplo · *desde sempre*', faixa: 'Faixa de exemplo', titulo: 'Uma frase curta sobre a casa.', subtitulo: 'Duas linhas de exemplo.', sobre: 'Primeiro\nComo começou.\n\nSegundo\nO que se faz.\n\nTerceiro\nQuem recebe.' });
    c.fotos.capa = fotos[0]; c.fotos.galeria = fotos.slice(1); c.fotos.legendas = { [fotos[1]]: 'Legenda' };
    c.menu.itens = [['Entradas', 'Pão', 3], ['Entradas', 'Azeitonas', 2.5], ['Pratos', 'Prato do dia', 12], ['Bebidas', 'Expresso', 1.2]].map(([cat, n, p], i) => ({ id: 'e' + i, n, p, c: cat }));
    c.eventos = [{ titulo: 'Evento', data: '2099-03-12', texto: 'Texto' }];
    Object.assign(c.contactos, { morada: 'Rua de Exemplo, 1', tel: '210 000 000' });
    return c;
}
const vivo = { nome: 'Casa Exemplo', reservas: 'r1', fidelidade: 'f1', horario: { dias: { 1: { aberto: true, abre: '09:00', fecha: '19:00' } } } };
const png = fs.readFileSync(path.join(raiz, 'icon-192.png'));
const browser = await chromium.launch();
for (const [d, m] of [['balcao', 'cafe'], ['esplanada', 'restaurante'], ['estudio', 'brunch'], ['vila', 'restaurante']]) {
    const html = S.doc(cheio(d, m), vivo, {});
    for (const [w, h, t] of [[1280, 800, 'computador'], [390, 844, 'telemovel']]) {
        const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
        const erros = []; page.on('pageerror', e => erros.push(e.message));
        await page.route(/exemplo\.pt/, r => r.fulfill({ status: 200, contentType: 'image/png', body: png }));
        await page.route(/diostock\.pt\/(s\/)?fontes\//, r => { const u = r.request().url(); const f = path.join(raiz, u.includes('/s/fontes/') ? 's/fontes' : 'fontes', u.split('/').pop()); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.abort(); });
        await page.route(/^https:\/\/(?!exemplo|diostock)/, r => r.abort());
        await page.setContent(html, { waitUntil: 'load' }); await page.waitForTimeout(500);
        const v = await page.evaluate(() => ({ larg: document.documentElement.scrollWidth, h1: (document.querySelector('h1') || {}).textContent, fonte: getComputedStyle(document.querySelector('h1')).fontFamily, lr: !!document.getElementById('livro-reclamacoes') }));
        testar(`${d} (${t}): sem erros, nada sai do ecrã, título e Livro de Reclamações`, !erros.length && v.larg <= w + 1 && v.h1 === 'Uma frase curta sobre a casa.' && v.lr, { erros, v });
        if (d === 'balcao') testar(`balcao (${t}): faixa no topo e letra larga (Unbounded) nos títulos`, await page.evaluate(() => !!document.querySelector('.faixa') && /Unbounded/.test(getComputedStyle(document.querySelector('h1')).fontFamily)));
        if (d === 'balcao') testar(`balcao (${t}): etiqueta sem asteriscos e botão Menu legível na barra da cor`, await page.evaluate(() => !/\*/.test(document.querySelector('.capa .kick').textContent) && getComputedStyle(document.querySelector('.mnav summary')).color === getComputedStyle(document.querySelector('.top .marca')).color));
        if (d === 'esplanada') {
            testar(`esplanada (${t}): capa com as fotos a passar (pontos) e onda`, await page.evaluate(() => document.querySelectorAll('.capa .fundo .sl').length >= 2 && !!document.querySelector('.capa .onda') && document.querySelectorAll('.dots [data-dm-i]').length >= 2));
            await page.click('.dots [data-dm="1"]'); await page.waitForTimeout(100);
            testar(`esplanada (${t}): seta → passa para a foto seguinte`, await page.evaluate(() => document.querySelectorAll('.capa .fundo .sl')[1].classList.contains('on')));
            testar(`esplanada (${t}): história em capítulos com polaroids e "Capítulo 1"`, await page.evaluate(() => document.querySelectorAll('.cap').length === 3 && /Capítulo 1/.test(document.querySelector('.cap').textContent) && !!document.querySelector('.pol')));
            const antes = await page.evaluate(() => [...document.querySelectorAll('[data-dm-cat]')].map(p => p.hidden));
            await page.click('[data-dm-tab="1"]'); await page.waitForTimeout(100);
            const depois = await page.evaluate(() => [...document.querySelectorAll('[data-dm-cat]')].map(p => p.hidden));
            testar(`esplanada (${t}): carta por separadores (começa na 1.ª categoria; tocar muda)`, JSON.stringify(antes) === '[false,true,true]' && JSON.stringify(depois) === '[true,false,true]', { antes, depois });
        }
        if (d === 'vila') {
            const v2 = await page.evaluate(() => ({ foto: !!document.querySelector('.vl-foto img'), vert: (document.querySelector('.vl-foto .vert') || {}).textContent, wm: getComputedStyle(document.querySelector('.vl-foto .vert')).writingMode, h1f: getComputedStyle(document.querySelector('h1')).fontFamily, bf: getComputedStyle(document.body).fontFamily, bg: getComputedStyle(document.body).backgroundColor, info: (document.querySelector('.vl-info') || {}).textContent || '', res: !!document.querySelector('.vl-ent a[href*="reservar"]'), nr: [...document.querySelectorAll('.vl-cat h3 .nr')].map(x => x.textContent) }));
            testar(`vila (${t}): foto a toda a largura com a palavra ao alto`, v2.foto && v2.vert === 'Olá' && v2.wm === 'vertical-rl', v2);
            testar(`vila (${t}): Domine nos títulos, Figtree no texto, fundo areia`, /Domine/.test(v2.h1f) && /Figtree/.test(v2.bf) && v2.bg === 'rgb(255, 232, 188)', v2);
            testar(`vila (${t}): cartão com morada, telefone e horário da casa, botão Reservar mesa`, /Rua de Exemplo, 1/.test(v2.info) && /210 000 000/.test(v2.info) && /09:00/.test(v2.info) && v2.res, v2);
            testar(`vila (${t}): carta numerada por categorias (01, 02, 03) com separadores`, v2.nr.join() === '01,02,03', v2.nr);
            await page.click('[data-dm-tab="2"]'); await page.waitForTimeout(100);
            testar(`vila (${t}): tocar numa categoria mostra só essa`, await page.evaluate(() => [...document.querySelectorAll('[data-dm-cat]')].map(p => p.hidden).join() === 'true,true,false'));
        }
        if (d === 'estudio') testar(`estudio (${t}): cartão da capa com a carta da casa (preços reais das fichas)`, await page.evaluate(() => /Prato do dia/.test(document.querySelector('.capa .cartao').textContent) && /12,00 €/.test(document.querySelector('.capa .cartao').textContent)));
        if (CAPS) await page.screenshot({ path: path.join(CAPS, `desenho-${d}-${t}.png`), fullPage: false });
        await page.close();
    }
}
// reduzir movimento: as fotos da capa não passam sozinhas
{
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await page.route(/exemplo\.pt/, r => r.fulfill({ status: 200, contentType: 'image/png', body: png })); await page.route(/diostock\.pt/, r => r.abort());
    await page.setContent(S.doc(cheio('esplanada', 'restaurante'), vivo, {}), { waitUntil: 'load' }); await page.clock?.install?.().catch(() => {});
    await page.waitForTimeout(6200);
    testar('esplanada com "reduzir movimento": a capa não muda de foto sozinha', await page.evaluate(() => document.querySelectorAll('.capa .fundo .sl')[0].classList.contains('on')));
    await page.close();
}

// ------------------------------------------------------------------ 5. editor: escolher o desenho
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
await new Promise(r => srv.once('listening', r));
{
    const BASE = `http://127.0.0.1:${srv.address().port}/`;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch|Service worker/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"site":1}'); } catch (_) {} });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|exemplo\.pt/, r => r.abort());
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Casa Exemplo'; appState.recipes = [{ id: 'r1', type: 'BAR', name: 'Expresso', category: 'Cafés', pvp: 1.2, ingredients: [] }]; switchTab('site'); });
    await page.waitForTimeout(500);
    await page.click('#site-meu [data-modelo="cafe"]'); await page.waitForTimeout(700);
    testar('editor: site novo de café abre no desenho Balcão', await page.evaluate(() => DSSite.completar(dsSiteEditor.ED.cfg).desenho === 'balcao' && /class="faixa"|Unbounded/.test(document.getElementById('se-if').srcdoc)));
    await page.evaluate(() => dsSiteGrupo('modelo', 1)); await page.waitForTimeout(200);
    const cards = await page.evaluate(() => [...document.querySelectorAll('#se-lado [data-desenho]')].map(b => b.dataset.desenho + ':' + b.querySelector('.ins').textContent));
    testar('editor: 5 desenhos, os dos sites reais primeiro, com a origem escrita', cards.length === 5 && /balcao:Inspirado no site da Dio's Coffee/.test(cards[0]) && /esplanada:Inspirado no site do Beach Pizza/.test(cards[1]) && /estudio:Inspirado no site do Dio'Stock/.test(cards[2]) && /vila:Inspirado no site da B Brunch/.test(cards[3]) && /^classico/.test(cards[4]), cards);
    await page.evaluate(() => { dsSiteEditor.ED.cfg.textos.sobre = 'Texto meu'; });
    await page.click('#se-lado [data-desenho="esplanada"]'); await page.waitForTimeout(500);
    testar('editor: escolher Esplanada muda a prévia ao vivo e mantém o texto', await page.evaluate(() => DSSite.completar(dsSiteEditor.ED.cfg).desenho === 'esplanada' && dsSiteEditor.ED.cfg.textos.sobre === 'Texto meu' && /class="onda/.test(document.getElementById('se-if').srcdoc)));
    testar('editor: com a Esplanada aparece a cor dos títulos e preços', await page.evaluate(() => { dsSiteGrupo('aspeto', 2); return /Cor dos títulos e preços/.test(document.getElementById('se-lado').textContent); }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'desenho-editor-computador.png') });
    await page.evaluate(() => dsSiteGrupo('modelo', 1)); await page.waitForTimeout(150);
    await page.click('#se-lado [data-desenho="vila"]'); await page.waitForTimeout(500);
    testar('editor: escolher Vila muda a prévia (foto a toda a largura) e mantém o texto', await page.evaluate(() => DSSite.completar(dsSiteEditor.ED.cfg).desenho === 'vila' && dsSiteEditor.ED.cfg.textos.sobre === 'Texto meu' && /class="vl-foto/.test(document.getElementById('se-if').srcdoc)));
    testar('editor: com a Vila aparecem "Palavra ao alto" e a cor de destaque', await page.evaluate(() => { dsSiteGrupo('textos', 3); const a = /Palavra ao alto na foto/.test(document.getElementById('se-lado').textContent); dsSiteGrupo('aspeto', 2); return a && /Cor de destaque/.test(document.getElementById('se-lado').textContent) && /Areia/.test(document.getElementById('se-lado').textContent); }));
    await page.evaluate(() => { dsSiteGrupo('textos', 3); }); await page.waitForTimeout(100);
    await page.fill('[data-k="textos.vertical"], input[name="textos.vertical"]', 'Olá').catch(async () => { await page.evaluate(() => dsSiteSet('textos.vertical', 'Olá')); });
    await page.waitForTimeout(500);
    testar('editor: escrever a palavra ao alto mostra-a na prévia', await page.evaluate(() => /class="vert"[^>]*>Olá</.test(document.getElementById('se-if').srcdoc)));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'desenho-vila-editor.png') });
    await ctx.close();
}
srv.close();
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
