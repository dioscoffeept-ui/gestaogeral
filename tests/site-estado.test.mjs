// Etapa 7, parte A (28/12/2026): estado claro ao guardar/publicar, confirmação de que o site está no ar,
// interruptor das reservas online (editor e Balcão) e cartão de fidelidade igual na prévia e no site público.
// Sem rede: Supabase simulado no navegador. Uso: node tests/site-estado.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();
const CAPS = process.env.CAPTURAS || '/tmp';

// "servidor" simulado: guarda o estado como o Supabase faria
const SERVIDOR = () => {
    const S = window.__srv = { oculto: false, publicado_em: null, pausa: false, token: 'tokR', fid: 'TNkchS', log: [], atraso: 0, falhaPublicar: null };
    const vivo = () => ({ nome: 'Pastelaria São João', horario: { dias: { 0: { aberto: true, abre: '09:00', fecha: '19:00' } } }, reservas: S.pausa ? null : S.token, reservas_link: true, reservas_pausa: S.pausa, pedir: null, fidelidade: S.fid });
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    const q = { maybeSingle: async () => ({ data: null }), order() { return q; }, limit: async () => ({ data: [] }), eq() { return q; }, select() { return q; } };
    sb = {
        rpc: async (fn, a) => {
            S.log.push(fn);
            if (fn === 'site_slug_livre') return { data: true };
            if (fn === 'site_vivo') return { data: vivo() };
            if (fn === 'site_modelo_guardar') { await esperar(S.atraso); return { data: { ok: true, atualizado_em: new Date().toISOString() } }; }
            if (fn === 'site_modelo_publicar') { await esperar(S.atraso); if (S.falhaPublicar) return { error: { message: S.falhaPublicar } }; S.publicado_em = new Date().toISOString(); return { data: { ok: true, slug: 'pastelaria-sao-joao', publicado_em: S.publicado_em, oculto: S.oculto } }; }
            if (fn === 'site_modelo_estado') return { data: { ok: true, slug: 'pastelaria-sao-joao', publicado_em: S.publicado_em, no_ar: !!S.publicado_em && !S.oculto, motivo: !S.publicado_em ? 'nao_publicado' : S.oculto ? 'escondido' : null } };
            if (fn === 'site_modelo_publico') return { data: S.publicado_em && !S.oculto ? Object.assign({ ok: true, site: {}, publicado_em: S.publicado_em }, vivo()) : null };
            if (fn === 'site_modelo_mostrar') { S.oculto = false; return { data: { ok: true } }; }
            if (fn === 'reserva_online_definir') { S.pausa = !a.p_ligado; return { data: { ok: true, ligado: a.p_ligado, token: S.token } }; }
            return { data: null };
        },
        from: () => q,
        auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }
    };
};
async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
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
        appState.recipes = [{ id: 'r_cap', type: 'BAR', name: 'Cappuccino', category: 'Cafés', pvp: 2.5, ingredients: [] }];
        try { balcaoAplicar(); } catch (_) {}
        switchTab('site');
    });
    await page.waitForTimeout(600);
    return page;
}
const prev = page => page.evaluate(() => document.getElementById('se-if').srcdoc);
const est = page => page.evaluate(() => document.getElementById('se-est').textContent);
const dlg = page => page.evaluate(() => document.querySelector('#ds-dlg.on') ? document.querySelector('#ds-dlg .box').innerText : '');

{
    const page = await abrir(1280, 860);
    await page.click('#site-meu [data-modelo="cafe"]'); await page.waitForTimeout(800);
    // ---- 4. cartão de fidelidade: a prévia usa a mesma regra do servidor (site_vivo)
    let h = await prev(page);
    testar('A4: prévia mostra o botão do cartão de fidelidade (n/TNkchS/) com o cartão ligado', h.includes('https://diostock.pt/n/TNkchS/') && /Pedir o meu cartão/.test(h));
    testar('A4: o editor lê o que o site mostra do servidor (site_vivo), não de uma regra própria', await page.evaluate(() => window.__srv.log.includes('site_vivo')));
    // ---- 3. reservas: interruptor no editor
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); dsSiteLigar('reservas', true); dsSiteSec('reservas'); }); await page.waitForTimeout(500);
    h = await prev(page);
    testar('A3: com reservas ligadas, o site mostra "Reservar" no topo e na secção', /<header[\s\S]*?reservar\/\?r=tokR[\s\S]*?<\/header>/.test(h) && h.includes('Escolher dia e hora'));
    testar('A3: o editor tem o interruptor "Reservas online" e o botão para o Balcão', await page.evaluate(() => !!document.querySelector('#se-rv-sw input:checked') && /Abrir Balcão → Reservas/.test(document.getElementById('se-lado').innerText)));
    await page.click('#se-rv-sw .se-sw input'); await page.waitForTimeout(300);
    testar('A3: pausar pede confirmação no cartão da app', /Pausar as reservas online\?/.test(await dlg(page)));
    await page.click('#ds-dlg .b1'); await page.waitForTimeout(500);
    h = await prev(page);
    testar('A3: em pausa, o botão Reservar sai do site e a prévia explica onde ligar', !h.includes('reservar/?r=tokR') && /reservas online estão desligadas/.test(h) && await page.evaluate(() => window.__srv.pausa === true));
    await page.click('#se-rv-sw .se-sw input'); await page.waitForTimeout(500);
    testar('A3: voltar a ligar repõe o botão Reservar', (await prev(page)).includes('reservar/?r=tokR') && await page.evaluate(() => window.__srv.pausa === false));
    await page.screenshot({ path: CAPS + '/e7a-reservas-editor-computador.png' });

    // ---- 1. estados claros
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.fill('#se-f-textos-titulo', 'O melhor pastel da rua'); await page.waitForTimeout(250);
    testar('A1: depois de escrever: "Alterações por guardar"', /Alterações por guardar/.test(await est(page)));
    await page.evaluate(() => { window.__srv.atraso = 700; }); await page.click('#se-guardar'); await page.waitForTimeout(200);
    testar('A1: a guardar mostra "A guardar…"', /A guardar…/.test(await est(page)), await est(page));
    await page.waitForTimeout(900);
    testar('A1: depois mostra "Rascunho guardado" com hora', /Rascunho guardado \d+\/\d+ às \d\d:\d\d/.test(await est(page)), await est(page));
    await page.fill('#se-f-textos-titulo', 'O melhor pastel da rua!'); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__srv.falhaPublicar = 'sem permissão'; window.__srv.atraso = 0; });
    await page.click('#se-publicar'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1'); await page.waitForTimeout(600);
    testar('A1: erro ao publicar diz o motivo', /^Erro: esta conta não tem permissão/.test(await est(page)), await est(page));
    await page.evaluate(() => { window.__srv.falhaPublicar = null; window.__srv.atraso = 900; });
    await page.click('#se-publicar'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1'); await page.waitForTimeout(350);
    testar('A1: ao publicar, primeiro guarda ("A guardar…")', /A guardar…/.test(await est(page)), await est(page));
    await page.waitForTimeout(900);
    testar('A1: depois "A publicar…"', /A publicar…/.test(await est(page)), await est(page));
    await page.waitForTimeout(1200);
    testar('A1: publicado mostra "Publicado" com dia e hora', /^Publicado \d+\/\d+ às \d\d:\d\d/.test(await est(page)), await est(page));
    // ---- 2. confirmação de que está no ar
    await page.waitForSelector('#se-noar-c .se-ok', { timeout: 8000 }).catch(() => {});
    const noar = await page.evaluate(() => (document.getElementById('se-noar-c') || {}).innerText || '');
    testar('A2: o servidor confirma "No ar desde …" e diz em quantos segundos', /No ar desde/.test(noar) && /confirmou em \d+ s/.test(noar), noar);
    testar('A2: botão "Ver online"', /Ver online/.test(noar));
    await page.screenshot({ path: CAPS + '/e7a-no-ar-computador.png' });
    await page.evaluate(() => dsModalFechar('se-noar')); await page.waitForTimeout(200);
    // fechar depois de publicar não pode dizer que não foi guardado
    await page.click('#se-ov .se-x'); await page.waitForTimeout(500);
    testar('A1: fechar depois de publicar não avisa "Sair sem guardar"', !(await dlg(page)) && await page.evaluate(() => !document.getElementById('se-ov').classList.contains('on')), await dlg(page));
    testar('A2: aba Site diz "Publicado e no ar"', await page.evaluate(() => /Publicado e no ar/.test(document.getElementById('site-meu').innerText)));
    // escrever e fechar: guarda sozinho, sem pergunta
    await page.click('#sm-editar'); await page.waitForTimeout(500);
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.fill('#se-f-textos-subtitulo', 'Desde 1990'); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__srv.atraso = 0; }); await page.click('#se-ov .se-x'); await page.waitForTimeout(500);
    testar('A1: fechar com alterações guarda o rascunho sem perguntar', !(await dlg(page)) && await page.evaluate(() => !document.getElementById('se-ov').classList.contains('on') && window.__srv.log.filter(x => x === 'site_modelo_guardar').length >= 3));

    // ---- correção 01/01/2027: servidor não responde → não fica "A guardar…" para sempre; sai sem perder o rascunho
    await page.click('#sm-editar'); await page.waitForTimeout(500);
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.fill('#se-f-textos-subtitulo', 'Rascunho que não pode perder-se'); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__srv.atraso = 600000; dsSitePrazo(900); });
    const t0 = Date.now(); await page.click('#se-ov .se-x');
    await page.waitForFunction(() => !!document.querySelector('#ds-dlg.on'), null, { timeout: 5000 }).catch(() => {});
    const aviso = await dlg(page);
    testar('sair com servidor parado: em poucos segundos aparece o erro claro (não fica "A guardar…")', Date.now() - t0 < 4000 && /não foi guardado/i.test(aviso) && /não respondeu a tempo/i.test(aviso), aviso);
    testar('o estado do editor mostra o erro, não "A guardar…"', !/A guardar/.test(await est(page)), await est(page));
    await page.screenshot({ path: CAPS + '/urg-site-sair-erro.png' });
    await page.click('#ds-dlg .b1'); await page.waitForTimeout(400);
    testar('"Sair" volta à app', await page.evaluate(() => !document.getElementById('se-ov').classList.contains('on') && document.body.style.overflow === ''));
    testar('o rascunho fica guardado neste aparelho', await page.evaluate(() => /Rascunho que não pode perder-se/.test(localStorage.getItem('ds_site_rasc_dono-1') || '')));
    await page.evaluate(() => { window.__srv.atraso = 0; dsSitePrazo(12000); });
    await page.click('#sm-editar'); await page.waitForTimeout(500);
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.waitForTimeout(200);
    testar('ao voltar a abrir, o rascunho está lá', /Rascunho que não pode perder-se/.test(await page.inputValue('#se-f-textos-subtitulo').catch(() => '')));
    await page.click('#se-ov .se-x'); await page.waitForTimeout(600);
    testar('com o servidor de volta, fecha e guarda normalmente', !(await dlg(page)) && await page.evaluate(() => !document.getElementById('se-ov').classList.contains('on')));

    // ---- 2b. site escondido: publicado, mas não aparece → diz porquê e deixa o dono decidir
    await page.evaluate(() => { window.__srv.oculto = true; }); await page.click('#sm-editar'); await page.waitForTimeout(500);
    await page.click('#se-publicar'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1');
    await page.waitForFunction(() => /escondido/.test((document.getElementById('se-noar-c') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    let t = await page.evaluate(() => (document.getElementById('se-noar-c') || {}).innerText || '');
    testar('A2: site escondido: diz "Publicado, mas o site está escondido do público"', /escondido do público/.test(t) && /Mostrar ao público/.test(t), t);
    await page.screenshot({ path: CAPS + '/e7a-escondido-computador.png' });
    await page.click('#se-noar-c .bp'); await page.waitForTimeout(300);
    testar('A2: mostrar ao público pede confirmação', /Mostrar o site ao público\?/.test(await dlg(page)));
    await page.click('#ds-dlg .b1');
    await page.waitForFunction(() => /No ar desde/.test((document.getElementById('se-noar-c') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    testar('A2: depois de mostrar, o servidor confirma que está no ar', await page.evaluate(() => /No ar desde/.test(document.getElementById('se-noar-c').innerText) && window.__srv.oculto === false));
    await page.evaluate(() => { dsModalFechar('se-noar'); });

    // ---- 3b. botão direto para o Balcão e interruptor visível lá
    await page.evaluate(() => { dsSiteGrupo('seccoes', 1); if (!document.getElementById('se-rv-sw')) dsSiteSec('reservas'); }); await page.waitForTimeout(300);
    await page.click('button:has-text("Abrir Balcão → Reservas")'); await page.waitForTimeout(1200);
    const bal = await page.evaluate(() => { const s = document.getElementById('rv-online'); if (!s) return null; const r = s.getBoundingClientRect(); return { vis: r.top >= 0 && r.bottom <= innerHeight && r.width > 0, txt: s.innerText, on: !!s.querySelector('input:checked'), editor: document.getElementById('se-ov').classList.contains('on') }; });
    testar('A3: "Abrir Balcão → Reservas" fecha o editor e mostra o interruptor das reservas online', bal && bal.vis && !bal.editor && /Reservas online/.test(bal.txt) && /Ligadas/.test(bal.txt) && bal.on, bal);
    await page.screenshot({ path: CAPS + '/e7a-balcao-computador.png' });
    await page.click('#rv-online .se-sw input'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1'); await page.waitForTimeout(500);
    testar('A3: no Balcão, pausar muda o estado para "Em pausa"', await page.evaluate(() => /Em pausa/.test(document.getElementById('rv-online').innerText) && window.__srv.pausa === true));
    await page.click('#rv-online .se-sw input'); await page.waitForTimeout(500);
    testar('A3: no Balcão, voltar a ligar', await page.evaluate(() => /Ligadas/.test(document.getElementById('rv-online').innerText) && window.__srv.pausa === false));
    await page.context().close();
}
{
    // telemóvel: o estado vê-se no topo do editor e o interruptor no Balcão
    const page = await abrir(390, 844);
    await page.click('#site-meu [data-modelo="restaurante"]'); await page.waitForTimeout(700);
    await page.evaluate(() => dsSiteGrupo('textos', 1)); await page.fill('#se-f-textos-titulo', 'Casa'); await page.waitForTimeout(200);
    testar('telemóvel: o estado ("Alterações por guardar") vê-se no topo do editor', await page.evaluate(() => { const e = document.getElementById('se-est'); return getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0 && /Alterações por guardar/.test(e.textContent); }));
    await page.click('#se-publicar'); await page.waitForTimeout(300); await page.click('#ds-dlg .b1');
    await page.waitForSelector('#se-noar-c .se-ok', { timeout: 8000 }).catch(() => {});
    await page.screenshot({ path: CAPS + '/e7a-no-ar-telemovel.png' });
    await page.evaluate(() => dsModalFechar('se-noar'));
    await page.evaluate(() => dsSiteIr('reservas')); await page.waitForTimeout(1200);
    testar('telemóvel: o interruptor das reservas aparece no Balcão', await page.evaluate(() => { const s = document.getElementById('rv-online'); return !!s && s.getBoundingClientRect().width > 300; }));
    await page.screenshot({ path: CAPS + '/e7a-balcao-telemovel.png' });
    await page.context().close();
}
{
    // ---- 4b. site público (s/?n=…): com a resposta real do servidor (copiada da prova em transação desfeita), o cartão e as reservas aparecem
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    await page.route(/googleapis|gstatic|jsdelivr|exemplo\.pt/, r => r.abort());
    const site = { modelo: 'cafe', nome: 'Dio’Stock', seccoes: [{ k: 'capa', on: true }, { k: 'reservas', on: true }, { k: 'fidelidade', on: true }, { k: 'contactos', on: true }], textos: { titulo: 'Site de teste' } };
    await page.route(/supabase\.co\/rest\/v1\/rpc\/site_modelo_publico/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, slug: 'dio-stock', site, publicado_em: new Date().toISOString(), nome: 'Dio’Stock', reservas: 'tokR', fidelidade: 'TNkchS', pedir: null, horario: null }) }));
    await page.route(/diostock\.pt\/(n|reservar)\//, r => r.abort());
    await page.goto(BASE + 's/?n=dio-stock'); await page.waitForTimeout(1200);
    const h = await page.content();
    testar('A4: página pública mostra o botão do cartão (n/TNkchS/) e Reservar', h.includes('https://diostock.pt/n/TNkchS/') && h.includes('reservar/?r=tokR'));
    await page.locator('#cartao').scrollIntoViewIfNeeded(); await page.screenshot({ path: CAPS + '/e7a-site-publico-cartao.png' });
    await ctx.close();
}
{
    // ---- reservar: em pausa, a página diz que as reservas online estão fechadas (e não aceita reservas)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.route(/googleapis|gstatic|jsdelivr/, r => r.abort());
    await page.route(/supabase\.co\/rest\/v1\/rpc\/reserva_site_info/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, nome: 'Pastelaria', horario: null, pausa: true }) }));
    await page.goto(BASE + 'reservar/?r=tokR&l=pt'); await page.waitForTimeout(900);
    testar('reservar: em pausa diz "As reservas online estão fechadas" e esconde o formulário', await page.evaluate(() => /reservas online estão fechadas/.test(document.getElementById('erro-site').innerText) && !document.getElementById('erro-site').classList.contains('hidden') && document.getElementById('f').classList.contains('hidden')));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
