// Etapa 5 (28/12/2026): sites por modelos (café/bar, restaurante, brunch/loja) + editor simples na aba Site.
// Sem rede: a app corre em http local, o Supabase é simulado no próprio navegador. Uso: node tests/sites.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };

// ------------------------------------------------------------------ 1. o desenho (s/site.js), sem navegador
const S = createRequire(import.meta.url)(path.join(raiz, 's/site.js'));
const H = { dias: { 0: { aberto: true, abre: '09:00', fecha: '19:00' }, 1: { aberto: false }, 2: { aberto: true, abre: '08:00', fecha: '19:00' }, 3: { aberto: true, abre: '08:00', fecha: '19:00' }, 4: { aberto: true, abre: '08:00', fecha: '19:00' }, 5: { aberto: true, abre: '08:00', fecha: '22:00' }, 6: { aberto: true, abre: '09:00', fecha: '22:00' } } };
testar('há 3 modelos: café/bar, restaurante, brunch/loja', JSON.stringify(Object.keys(S.MODELOS)) === '["cafe","restaurante","brunch"]');
const htmls = {};
for (const k of Object.keys(S.MODELOS)) {
    const c = S.novo(k, 'Casa Teste'); c.menu.itens = [{ n: 'Expresso', p: 1.2, c: 'Cafés' }, { n: 'Sem preço', p: null, c: 'Cafés' }];
    htmls[k] = S.doc(c, { horario: H, reservas: 'tok1', fidelidade: 'AbC123' }, {});
    const h = htmls[k];
    testar(`${k}: Livro de Reclamações eletrónico no rodapé`, h.includes('href="https://www.livroreclamacoes.pt/Inicio/"'));
    testar(`${k}: página de privacidade no rodapé`, h.includes('id="privacidade"') && /Responsável pelos dados: Casa Teste/.test(h));
    testar(`${k}: não inventa NIF nem morada`, !/NIF/.test(h.replace(/<details[\s\S]*<\/details>/, '')) && !/Rua|Avenida/.test(h));
    testar(`${k}: preço só quando a ficha tem preço`, (h.match(/1,20 €/g) || []).length === 1 && !/0,00 €/.test(h));
}
testar('os 3 modelos são desenhos diferentes (não só cores)', htmls.cafe.includes('menu-c') && htmls.restaurante.includes('class="carta"') && htmls.brunch.includes('class="prods"'));
testar('restaurante: botão de reservas usa o link real de reservas (sem mudar o endereço)', htmls.restaurante.includes('https://diostock.pt/reservar/?r=tok1&amp;o=site'));
testar('café: cartão de fidelidade aponta para a página aprovada n/<código>/', htmls.cafe.includes('https://diostock.pt/n/AbC123/'));
{
    const c = S.novo('restaurante', ''); c.seccoes.find(s => s.k === 'reservas').on = true;
    const pub = S.doc(c, { horario: H }, {}), prev = S.doc(c, { horario: H }, { previa: true });
    testar('sem link de reservas ativo, a página pública esconde a secção; a prévia avisa', !pub.includes('id="reservas"') && /Ative o link de reservas no Balcão/.test(prev));
    testar('dados legais em falta: a prévia avisa, a página pública não mostra aviso', /Nome legal e NIF/.test(prev) && !/Nome legal e NIF/.test(pub));
}
{
    const c = S.novo('cafe', '<img src=x onerror=alert(1)>'); c.textos.titulo = '"><script>alert(1)</script>'; c.fotos.capa = 'javascript:alert(1)'; c.logo = 'https://x.pt/a.png" onerror="alert(1)';
    c.menu.itens = [{ n: '<b>x</b>', p: 2, f: 'javascript:1' }];
    const h = S.doc(c, {}, {});
    testar('texto do cliente não vira código (XSS)', !/<script>alert|<img src=x|" onerror|<b>x<\/b>/.test(h) && !/javascript:/.test(h), h.match(/<script>alert|<img src=x|" onerror|javascript:/));
}
{
    const c = S.novo('cafe', 'Casa'); c.textos.sobre = 'Desde 1990.'; c.fotos.galeria = ['https://a.pt/1.jpg']; c.menu.itens = [{ n: 'A', p: 3 }];
    const t = S.trocarModelo(c, 'brunch');
    testar('trocar de modelo mantém textos, fotos e menu', t.textos.sobre === 'Desde 1990.' && t.fotos.galeria.length === 1 && t.menu.itens.length === 1 && t.modelo === 'brunch' && t.menu.titulo === 'Produtos');
}
testar('horário agrupa dias iguais (Ter–Qui) e mostra Fechado', JSON.stringify(S.horarioLinhas(H)) === JSON.stringify([{ dias: 'Segunda', t: 'Fechado' }, { dias: 'Ter–Qui', t: '08:00–19:00' }, { dias: 'Sexta', t: '08:00–22:00' }, { dias: 'Sábado', t: '09:00–22:00' }, { dias: 'Domingo', t: '09:00–19:00' }]));
testar('cor de texto lê bem em qualquer fundo (contraste AA)', ['#B08A2E', '#C4552F', '#231F20'].every(c => ['#FFFFFF', '#16110E', '#F7F1E8'].every(bg => S.contraste(S.corTexto(c, bg), bg) >= 4.5)));
testar('eventos passados saem da página pública', (() => { const c = S.novo('brunch', 'B'); c.eventos = [{ data: '2020-01-01', titulo: 'Antigo' }, { data: '2099-01-01', titulo: 'Futuro' }]; const h = S.doc(c, {}, {}); return !h.includes('Antigo') && h.includes('Futuro'); })());

// ------------------------------------------------------------------ 2. a app: aba Site + editor
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const porta = srv.address().port, BASE = `http://127.0.0.1:${porta}/`;
const browser = await chromium.launch();
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    await ctx.route(/exemplo\.pt|diostock\.pt|googleapis/, r => r.abort());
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
            { id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, image: 'https://exemplo.pt/cap.jpg', ingredients: [] },
            { id: 'r_tosta', type: 'KITCHEN', name: 'Tosta mista', category: 'Salgados', pvp: 4.5, ingredients: [] },
            { id: 'r_novo', type: 'KITCHEN', name: 'Bolo novo', category: 'Bolos', ingredients: [] }];
        try { balcaoAplicar(); } catch (_) {}
        window.__dsSiteVivo = { horario: { dias: { 0: { aberto: true, abre: '09:00', fecha: '19:00' } } }, reservas: 'tokR', fidelidade: null };
        switchTab('site');
    });
    await page.waitForTimeout(500);
    return page;
}
const prev = page => page.evaluate(() => document.getElementById('se-if').srcdoc);
const temSec = (h, id) => h.includes(`id="${id}"`);

{
    const page = await abrir(1280, 860);
    const cards = await page.evaluate(() => [...document.querySelectorAll('#site-meu .sm-card')].map(b => b.dataset.modelo));
    testar('aba Site: 3 modelos para escolher, antes das secções ligadas ao Balcão', JSON.stringify(cards) === '["cafe","restaurante","brunch"]' && await page.evaluate(() => document.getElementById('site-meu').compareDocumentPosition(document.getElementById('site-editor')) & 4));
    testar('reservas e horário continuam lá (ligados ao Balcão)', await page.evaluate(() => !!document.getElementById('site-sec-reservas') && !!document.getElementById('site-sec-horario')));
    await page.click('#site-meu [data-modelo="cafe"]'); await page.waitForTimeout(700);
    testar('escolher um modelo abre o editor com prévia ao lado', await page.evaluate(() => document.getElementById('se-ov').classList.contains('on') && getComputedStyle(document.getElementById('se-prev')).display !== 'none' && document.getElementById('se-lado').getBoundingClientRect().width > 300));
    testar('o endereço sugerido vem do nome da empresa', await page.evaluate(() => dsSiteEditor.ED.slug) === 'pastelaria-sao-joao');
    let h = await prev(page);
    testar('a prévia é o mesmo desenho da página pública (modelo café)', h.includes('menu-c') || h.includes('class="capa"'));
    // textos
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.fill('#se-f-textos-titulo', 'O melhor pastel da rua'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('escrever o título muda a prévia logo', h.includes('O melhor pastel da rua'));
    // cores e letras
    await page.evaluate(() => dsSiteGrupo('aspeto', 1)); await page.click('.se-cor[aria-label="Cor #2F5D50"]'); await page.click('.se-op button:has-text("Elegante")'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('mudar a cor e as letras muda a prévia', h.includes('--c:#2F5D50') && h.includes("'Cormorant Garamond'"));
    // menu a partir das fichas
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteSec('menu'); }); await page.waitForTimeout(200);
    await page.click('button:has-text("Escolher fichas")'); await page.waitForTimeout(300);
    await page.check('#se-fichas input[value="r_cap"]'); await page.check('#se-fichas input[value="r_novo"]');
    await page.click('#se-fichas .bp'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('menu vem das fichas: nome e preço da ficha (2,50 €)', h.includes('Cappuccino') && h.includes('2,50 €'));
    testar('ficha sem preço aparece sem preço (nada inventado)', h.includes('Bolo novo') && !/Bolo novo[\s\S]{0,120}€/.test(h.split('Bolo novo')[0].slice(-10) + 'Bolo novo' + h.split('Bolo novo')[1].split('</div></div>')[0]));
    testar('o editor avisa "sem preço na ficha"', await page.evaluate(() => /sem preço na ficha/.test(document.getElementById('se-lado').innerText)));
    await page.evaluate(() => { appState.recipes[0].pvp = 2.8; dsSiteEditor.sincronizarMenu(dsSiteEditor.ED.cfg); dsSiteEditor.previa(); }); await page.waitForTimeout(300);
    testar('o preço muda na ficha → muda no site', (await prev(page)).includes('2,80 €'));
    // secções: desligar, ordenar
    await page.click('.se-sec[data-sec="galeria"] .se-sw input'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('desligar uma secção tira-a da prévia', !temSec(h, 'fotos'));
    const ordem = () => page.evaluate(() => dsSiteEditor.ED.cfg.seccoes.map(s => s.k).slice(0, 4).join(','));
    const o1 = await ordem();
    await page.click('.se-sec[data-sec="galeria"] .bt[aria-label^="Subir"]'); await page.waitForTimeout(300);
    testar('a seta muda a ordem das secções', await ordem() !== o1 && (await ordem()).startsWith('capa,galeria'), [o1, await ordem()]);
    testar('a capa fica sempre no topo (sem setas nem interruptor)', await page.evaluate(() => !document.querySelector('.se-sec[data-sec="capa"] input, .se-sec[data-sec="capa"] .bt')));
    // arrastar
    await page.evaluate(() => dsSiteSec('menu')); await page.waitForTimeout(200); await page.locator('.se-sec[data-sec="contactos"]').scrollIntoViewIfNeeded();
    const a = await page.locator('.se-sec[data-sec="contactos"] .pega').boundingBox(), b = await page.locator('.se-sec[data-sec="menu"]').boundingBox();
    await page.mouse.move(a.x + 5, a.y + 5); await page.mouse.down(); await page.mouse.move(b.x + 60, b.y + 10, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
    testar('arrastar uma secção também a muda de lugar', await page.evaluate(() => { const k = dsSiteEditor.ED.cfg.seccoes.map(s => s.k); return k.indexOf('contactos') < k.indexOf('menu'); }));
    // trocar de modelo mantém conteúdo
    await page.evaluate(() => { dsSiteGrupo('modelo', 1); }); await page.click('#se-lado [data-modelo="restaurante"]'); await page.waitForTimeout(400);
    h = await prev(page);
    testar('trocar para restaurante mantém o título e o menu', h.includes('O melhor pastel da rua') && h.includes('Cappuccino') && h.includes('class="carta"'));
    testar('restaurante: botão Reservar mesa com o link do Balcão', h.includes('reservar/?r=tokR'));
    // dados legais: só o que se escreve
    await page.evaluate(() => dsSiteGrupo('contactos', 1)); await page.fill('#se-f-legal-nif', '123456789'); await page.waitForTimeout(400);
    testar('NIF escrito aparece no rodapé', (await prev(page)).includes('NIF 123456789'));
    // links na prévia não abrem
    await page.frameLocator('#se-if').locator('a.lr').click(); await page.waitForTimeout(300);
    testar('clicar num link da prévia não sai do editor', await page.evaluate(() => document.getElementById('se-ov').classList.contains('on')));
    // guardar rascunho sem internet → neste aparelho; publicar pede internet
    await page.click('#se-guardar'); await page.waitForTimeout(300);
    testar('guardar rascunho sem internet fica neste aparelho', await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('ds_site_rasc_local') || 'null'); return l && l.slug === 'pastelaria-sao-joao' && l.rascunho.modelo === 'restaurante'; }));
    await page.click('#se-publicar'); await page.waitForTimeout(300);
    testar('publicar sem internet não publica e explica', await page.evaluate(() => !document.querySelector('#ds-dlg.on') && /internet/.test(document.body.innerText)));
    // fechar e voltar: continua igual
    await page.evaluate(() => dsSiteFechar()); await page.waitForTimeout(300);
    testar('fechar volta à aba Site com "Ainda não publicado"', await page.evaluate(() => !document.getElementById('se-ov').classList.contains('on') && /Ainda não publicado/.test(document.getElementById('site-meu').innerText)));
    await page.click('#sm-editar'); await page.waitForTimeout(500);
    testar('reabrir mantém o que se fez', (await prev(page)).includes('O melhor pastel da rua'));

    // ---- com "servidor" simulado: guardar, publicar com confirmação, endereço fixo depois de publicar
    const chamadas = await page.evaluate(async () => {
        const log = [];
        dataOwnerId = 'dono-1';
        sb = { rpc: async (fn, a) => { log.push([fn, a && (a.p_slug || '')]); if (fn === 'site_slug_livre') return { data: true }; if (fn === 'site_modelo_guardar') return { data: { ok: true, atualizado_em: new Date().toISOString() } }; if (fn === 'site_modelo_publicar') return { data: { ok: true, slug: 'pastelaria-sao-joao', publicado_em: new Date().toISOString() } }; return { data: null }; },
            from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }), eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) }) };
        window.__log = log; return log.length;
    });
    await page.click('#se-publicar'); await page.waitForTimeout(300);
    const msg = await page.evaluate(() => document.querySelector('#ds-dlg.on') ? document.querySelector('#ds-dlg .box').innerText : '');
    testar('publicar pede confirmação no cartão da app, com o endereço e o que falta', /Publicar o site\?/.test(msg) && /diostock\.pt\/s\/pastelaria-sao-joao\//.test(msg) && /foto de capa/.test(msg), msg);
    await page.click('#ds-dlg .b2'); await page.waitForTimeout(200);
    testar('cancelar não publica nada', await page.evaluate(() => !window.__log.some(x => x[0] === 'site_modelo_publicar')));
    await page.click('#se-publicar'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1'); await page.waitForTimeout(600);
    const log = await page.evaluate(() => window.__log.map(x => x.join(':')));
    testar('confirmar guarda o rascunho e publica', log.includes('site_modelo_guardar:pastelaria-sao-joao') && log.indexOf('site_modelo_publicar:') > log.indexOf('site_modelo_guardar:pastelaria-sao-joao'), log);
    await page.evaluate(() => dsSiteGrupo('endereco', 1)); await page.waitForTimeout(200);
    testar('depois de publicado o endereço fica fixo', await page.evaluate(() => document.getElementById('se-slug').readOnly));
    await page.evaluate(() => dsSiteFechar()); await page.waitForTimeout(300);
    testar('aba Site mostra "Publicado" e o endereço', await page.evaluate(() => /Publicado/.test(document.getElementById('site-meu').innerText) && /diostock\.pt\/s\/pastelaria-sao-joao\//.test(document.getElementById('site-meu').innerText)));
    await page.screenshot({ path: '/tmp/e5-teste-computador.png' });
    await page.context().close();
}
{
    const page = await abrir(390, 844);
    await page.click('#site-meu [data-modelo="brunch"]'); await page.waitForTimeout(600);
    testar('telemóvel: o editor ocupa o ecrã e a prévia abre num botão', await page.evaluate(() => getComputedStyle(document.getElementById('se-prev')).display === 'none' && getComputedStyle(document.getElementById('se-verprev')).display !== 'none'));
    await page.click('#se-verprev'); await page.waitForTimeout(500);
    testar('telemóvel: "Ver prévia" mostra o site a toda a largura', await page.evaluate(() => { const r = document.getElementById('se-if').getBoundingClientRect(); return r.width >= 380 && getComputedStyle(document.getElementById('se-lado')).display === 'none'; }));
    await page.click('#se-verprev'); await page.waitForTimeout(300);
    const pequenos = await page.evaluate(() => [...document.querySelectorAll('#se-lado button, #se-lado input:not([type=checkbox]), #se-lado .se-sw')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 32).length);
    testar('telemóvel: botões e campos com altura para o dedo', pequenos === 0, pequenos);
    testar('telemóvel: campos com letra de 16 px (o iPhone não faz zoom)', await page.evaluate(() => [...document.querySelectorAll('#se-lado .se-i')].every(i => parseFloat(getComputedStyle(i).fontSize) >= 16)));
    await page.context().close();
}

// ------------------------------------------------------------------ 3. página pública e endereços
{
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
    page.on('pageerror', e => { falhas++; console.log('✗ erro na página pública:', e.message); });
    await page.route(/sw\.js/, r => r.abort());
    await page.route(/rpc\/site_modelo_publico/, async r => { const b = JSON.parse(r.request().postData()); const site = S.novo('cafe', 'Casa Pública'); site.textos.titulo = 'Bem-vindo'; await r.fulfill({ status: 200, contentType: 'application/json', body: b.p_slug === 'casa-publica' ? JSON.stringify({ ok: true, slug: 'casa-publica', site, nome: 'Casa Pública', horario: H }) : 'null' }); });
    await page.route(/diostock\.pt|googleapis/, r => r.abort());
    await page.goto(BASE + 's/?n=casa-publica'); await page.waitForTimeout(800);
    testar('página pública mostra o site publicado', await page.evaluate(() => document.body.innerText.includes('Bem-vindo') && document.title.startsWith('Casa Pública')));
    testar('página pública: Livro de Reclamações e privacidade', await page.evaluate(() => !!document.querySelector('a[href="https://www.livroreclamacoes.pt/Inicio/"]') && !!document.getElementById('privacidade')));
    await page.goto(BASE + 's/?n=nao-existe'); await page.waitForTimeout(800);
    testar('endereço sem site publicado: diz que não está publicado', await page.evaluate(() => /não está publicado/.test(document.body.innerText)));
    const r404 = fs.readFileSync(path.join(raiz, '404.html'), 'utf8');
    testar('diostock.pt/s/<endereço>/ abre o site mesmo antes da página própria existir', /\\\/s\\\/\(\[a-z0-9-\]\{3,40\}\)/.test(r404) && r404.includes("'/s/?n='"));
    testar('sites feitos à medida não mudam (Beach Pizza e DF continuam a redirecionar)', fs.readFileSync(path.join(raiz, 'beachpizza/index.html'), 'utf8').includes('beachpizzacascais.pt') && fs.readFileSync(path.join(raiz, 'df/index.html'), 'utf8').includes('dfremodelacoes.pt'));
    testar('a página de reservas não mudou de endereço', fs.existsSync(path.join(raiz, 'reservar/index.html')));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
