// Etapa 7, parte C (28/12/2026): reservas dentro da aba Site — ligar/pausar, horário, mesas e lotação, link e botão,
// prévia da página de reserva e teste que não guarda nada. Sem rede e sem reservas reais. Uso: node tests/reservas-site.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const CAPS = process.env.CAPTURAS || '/tmp';
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();

const HOR = { passo: 30, dias: {}, excecoes: [{ de: '2099-12-24', ate: '2099-12-25', modo: 'fechado', nota: 'Natal' }] };
for (let d = 0; d < 7; d++) HOR.dias[d] = d === 1 ? { aberto: false, abre: '12:00', fecha: '23:00', cozinha: '22:00' } : { aberto: true, abre: '12:00', fecha: '23:00', cozinha: '15:00', t2: { abre: '19:00', cozinha: '22:30' } };

// servidor simulado (o mesmo para a app e para a página de reservas dentro da prévia)
function servidor(ctx, S) {
    return ctx.route(/supabase\.co\/rest\/v1\/rpc\/(\w+)/, async r => {
        const fn = r.request().url().split('/').pop(), b = JSON.parse(r.request().postData() || '{}'); S.log.push(fn);
        const json = x => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
        if (fn === 'reserva_site_info') return json({ ok: true, nome: 'Pastelaria São João', horario: HOR, pausa: S.pausa, confirmar_ate: S.regras.confirmar_ate, lotacao: S.regras.lotacao != null });
        if (fn === 'reserva_site_cheias') return json(S.cheias);
        if (fn === 'reserva_site_simular') { S.simuladas.push(b); return json(S.cheias.includes(b.p_hora) ? { ok: false, erro: 'cheio', simulado: true } : { ok: true, estado: b.p_pessoas > S.regras.confirmar_ate ? 'pendente' : 'confirmada', simulado: true }); }
        if (fn === 'reserva_site') { S.reais.push(b); return json({ ok: true, id: 'x', estado: 'confirmada' }); }
        r.abort();
    });
}
async function abrirApp(w, h, S) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    await ctx.route(/googleapis|jsdelivr|unpkg|cdnjs|gstatic|sw\.js/, r => r.abort());
    await servidor(ctx, S);
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); } catch (_) {} });
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(([HOR, S0]) => {
        const S = window.__S = Object.assign({ log: [] }, S0);
        sb = { rpc: async (fn, a) => { S.log.push(fn);
                if (fn === 'site_vivo') return { data: { nome: 'Pastelaria São João', horario: HOR, reservas: S.pausa ? null : 'tokR', reservas_link: true, reservas_pausa: S.pausa, reservas_regras: S.regras, fidelidade: null } };
                if (fn === 'reserva_online_definir') { S.pausa = !a.p_ligado; return { data: { ok: true, ligado: a.p_ligado, token: 'tokR' } }; }
                if (fn === 'reserva_regras_guardar') { S.guardadas = (S.guardadas || 0) + 1; S.regras = Object.assign({}, a.p_regras); return { data: Object.assign({ ok: true }, a.p_regras) }; }
                if (fn === 'site_slug_livre') return { data: true };
                if (fn === 'site_modelo_guardar') return { data: { ok: true, atualizado_em: new Date().toISOString() } };
                if (fn === 'site_horario_ler') return { data: { horario: HOR, site: true } };
                if (fn === 'site_horario_guardar') { S.horGuardado = a.p_horario; return { data: { ok: true } }; }
                return { data: null }; },
            from: () => { const q = { select() { return q; }, eq() { return q; }, order() { return q; }, limit: async () => ({ data: [] }), gte() { return q; }, maybeSingle: async () => ({ data: null }) }; return q; },
            auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Pastelaria São João';
        dataOwnerId = 'dono-1'; currentUser = { id: 'dono-1', email: 'dono@loja.pt' };
        appState.mesas = [{ id: 'm1', nome: '1', lugares: 4 }, { id: 'm2', nome: '2', forma: 'ret' }, { id: 'm3', nome: '3', lugares: 2 }, { id: 'e1', nome: 'Sala', zona: 'eventos', lugares: 40 }];
        try { balcaoAplicar(); } catch (_) {}
        switchTab('site');
    }, [HOR, { pausa: S.pausa, regras: S.regras }]);
    await page.waitForTimeout(900);
    return { page, ctx };
}
const toast = page => page.evaluate(() => [...document.querySelectorAll('#ds-toast2')].map(t => t.innerText).join(' | '));

{
    const S = { log: [], pausa: false, regras: { duracao: 90, confirmar_ate: 6 }, cheias: [], simuladas: [], reais: [] };
    const { page, ctx } = await abrirApp(1280, 900, S);
    const pos = await page.evaluate(() => { const rv = document.getElementById('site-rv'), meu = document.getElementById('site-meu'); return { rv: !!rv, depois: !!(meu && rv && (meu.compareDocumentPosition(rv) & 4)), velhos: ['site-sec-reservas', 'site-sec-horario'].every(id => document.getElementById(id) && document.getElementById(id).style.display === 'none') }; });
    testar('aba Site: área "Reservas pelo site" logo a seguir ao site, sem as linhas repetidas antigas', pos.rv && pos.depois && pos.velhos, pos);
    const t = await page.evaluate(() => document.getElementById('site-rv').innerText);
    testar('estado e interruptor: "Ligadas"', /Ligadas/.test(t) && await page.evaluate(() => document.getElementById('rv-ligar').checked));
    testar('horário resumido: Segunda fechado, Ter–Dom com dois turnos, 1 dia especial', /Segunda\s*Fechado/.test(t) && /Ter–Dom\s*12:00–15:00 · 19:00–22:30/.test(t) && /1 dia especial/.test(t), t.slice(0, 400));
    testar('mesas do Balcão: 3 mesas, 12 lugares (a sala de eventos não conta)', /3\s*mesas no Balcão/.test(t) && /12\s*lugares/.test(t));
    testar('link, link do Google e código do botão, com o link real de reservas', await page.evaluate(() => /reservar\/\?r=tokR&o=link$/.test(document.getElementById('rv-l1').value) && /&o=google$/.test(document.getElementById('rv-l2').value) && /<a href="https:\/\/diostock\.pt\/reservar\/\?r=tokR&o=site"/.test(document.getElementById('rv-l3').value)));
    testar('prévia da página de reserva em modo de teste', await page.evaluate(() => /\/reservar\/\?r=tokR&o=site&l=pt&previa=1$/.test(document.getElementById('rv-if').getAttribute('src'))));
    // lotação
    await page.click('#rv-lotacao button:has-text("Usar os 12 lugares")');
    testar('"Usar os 12 lugares das mesas" preenche a lotação', await page.inputValue('#rv-lot') === '12');
    await page.fill('#rv-conf', '40'); await page.click('#rv-lotacao button:has-text("Guardar")'); await page.waitForTimeout(200);
    testar('"Confirmar sozinho até 40" é recusado sem ir ao servidor', !(await page.evaluate(() => window.__S.guardadas)) && /entre 1 e 30/.test(await toast(page)));
    await page.fill('#rv-conf', '4'); await page.selectOption('#rv-dur', '120'); await page.click('#rv-lotacao button:has-text("Guardar")'); await page.waitForTimeout(400);
    testar('guardar mesas e lotação: 12 pessoas, 2 h por mesa, confirma sozinho até 4', await page.evaluate(() => JSON.stringify(window.__S.regras)) === '{"lotacao":12,"duracao":120,"confirmar_ate":4}', await page.evaluate(() => window.__S.regras));
    testar('depois de guardar, o painel mostra os valores guardados', await page.inputValue('#rv-lot') === '12' && await page.inputValue('#rv-dur') === '120' && await page.inputValue('#rv-conf') === '4');
    await page.fill('#rv-lot', '40'); await page.click('#rv-lotacao button:has-text("Guardar")'); await page.waitForTimeout(300);
    testar('lotação muito acima dos lugares das mesas pede confirmação', await page.evaluate(() => /Lotação maior do que as mesas\?/.test((document.querySelector('#ds-dlg.on .box') || {}).innerText || '')));
    await page.click('#ds-dlg .b2'); await page.waitForTimeout(200);
    await page.fill('#rv-lot', ''); await page.click('#rv-lotacao button:has-text("Guardar")'); await page.waitForTimeout(300);
    testar('lotação vazia = sem limite', await page.evaluate(() => window.__S.regras.lotacao === null));
    await page.fill('#rv-lot', '12'); await page.click('#rv-lotacao button:has-text("Guardar")'); await page.waitForTimeout(300);
    // horário: abre a janela do Balcão e, ao guardar, o resumo volta a ler
    const antes = await page.evaluate(() => window.__S.log.filter(x => x === 'site_vivo').length);
    await page.click('#rv-horario button:has-text("Editar horário")'); await page.waitForTimeout(400);
    testar('"Editar horário" abre o mesmo horário do Balcão', await page.isVisible('#rvh-modal'));
    await page.click('#rvh-modal .bp'); await page.waitForTimeout(500);
    testar('guardar o horário atualiza o resumo na aba Site', await page.evaluate(n => window.__S.horGuardado && window.__S.log.filter(x => x === 'site_vivo').length > n, antes));
    await page.evaluate(() => document.getElementById('site-rv').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7c-aba-site-computador.png' });
    // teste dentro da prévia: pergunta ao servidor, não guarda
    S.regras = await page.evaluate(() => window.__S.regras);   // o "servidor" da página de reservas passa a ter as regras guardadas
    await page.evaluate(() => { const f = document.getElementById('rv-if'); f.src = f.getAttribute('src'); }); await page.waitForTimeout(600);
    const fr = page.frameLocator('#rv-if');
    await fr.locator('#previa').waitFor({ timeout: 5000 });
    testar('prévia: faixa "nada fica guardado"', /nada fica guardado/.test(await fr.locator('#previa').innerText()));
    testar('prévia: regra com o "confirmar sozinho até 4" guardado', /Até 4 pessoas, a mesa fica logo confirmada/.test(await fr.locator('#f').innerText()));
    await page.locator('#rv-if').scrollIntoViewIfNeeded();
    await fr.locator('#cal-seg').click(); await fr.locator('#dias button:not(:disabled)').last().click(); await fr.locator('#horas button[data-h="20:00"]').click();
    await fr.locator('#i-nome').fill('Teste'); await fr.locator('#i-tel').fill('912345678'); await fr.locator('#enviar').click(); await page.waitForTimeout(700);
    const res = await fr.locator('#feito').innerText();
    testar('prévia: o teste diz "ficaria confirmada" e "Nada foi guardado"', /Teste: a reserva ficaria confirmada/.test(res) && /Nada foi guardado/.test(res), res);
    testar('prévia: usou o teste do servidor e não fez reserva real', S.simuladas.length === 1 && S.reais.length === 0 && S.simuladas[0].p_hora === '20:00');
    testar('prévia: sem botões de WhatsApp/calendário num teste', !(await fr.locator('#g-wpp').isVisible()));
    await page.locator('#rv-if').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7c-teste-computador.png' });
    // ligar ao editor e ao Balcão
    await page.evaluate(async () => { await dsSiteNovo('cafe'); await dsSiteFechar(); }); await page.waitForTimeout(600);
    await page.click('#rv-sitebt button:has-text("Abrir a secção Reservas no editor")'); await page.waitForTimeout(900);
    testar('"Abrir a secção Reservas no editor" mostra o interruptor das reservas no editor', await page.evaluate(() => document.getElementById('se-ov').classList.contains('on') && !!document.getElementById('se-rv-sw')));
    await page.evaluate(() => dsSiteFechar()); await page.waitForTimeout(400);
    // pausar
    await page.click('#site-rv .rv-sw .se-sw input'); await page.waitForTimeout(300);
    testar('pausar pede confirmação', /Pausar as reservas online\?/.test(await page.evaluate(() => (document.querySelector('#ds-dlg.on .box') || {}).innerText || '')));
    await page.click('#ds-dlg .b1'); await page.waitForTimeout(500);
    const tp = await page.evaluate(() => document.getElementById('site-rv').innerText);
    testar('em pausa: estado "Em pausa", sem prévia, link explicado', /Em pausa/.test(tp) && !(await page.$('#rv-if')) && /não aceita reservas/.test(tp));
    await page.click('#site-rv .rv-sw .se-sw input'); await page.waitForTimeout(500);
    testar('voltar a ligar repõe a prévia', !!(await page.$('#rv-if')) && /Ligadas/.test(await page.evaluate(() => document.getElementById('site-rv').innerText)));
    await page.click('#rv-link button:has-text("Ver em Balcão")'); await page.waitForTimeout(800);
    testar('"Ver em Balcão → Reservas" abre o Balcão nas reservas, com o mesmo interruptor', await page.evaluate(() => !!document.getElementById('rv-online') && !document.getElementById('balcao-reservas').classList.contains('hidden')));
    await ctx.close();
}
{
    // telemóvel
    const S = { log: [], pausa: false, regras: { lotacao: 12, duracao: 90, confirmar_ate: 6 }, cheias: [], simuladas: [], reais: [] };
    const { page, ctx } = await abrirApp(390, 844, S);
    testar('telemóvel: nada sai do ecrã na horizontal', await page.evaluate(() => { const b = document.getElementById('site-rv').getBoundingClientRect(); return b.right <= 391 && document.documentElement.scrollWidth <= 391; }));
    const peq = await page.evaluate(() => [...document.querySelectorAll('#site-rv button, #site-rv input:not([type=checkbox]), #site-rv select')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 36).length);
    testar('telemóvel: botões e campos com altura para o dedo', peq === 0, peq);
    testar('telemóvel: a prévia cabe no ecrã', await page.evaluate(() => { const f = document.getElementById('rv-if').getBoundingClientRect(); return f.width > 280 && f.right <= 391; }));
    await page.evaluate(() => document.getElementById('site-rv').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7c-aba-site-telemovel.png' });
    await page.evaluate(() => document.getElementById('rv-lotacao').scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
    await page.screenshot({ path: CAPS + '/e7c-lotacao-telemovel.png' });
    await ctx.close();
}
{
    // página de reservas com lotação: horas cheias riscadas; o servidor recusa se encher entretanto
    const S = { log: [], pausa: false, regras: { lotacao: 12, duracao: 90, confirmar_ate: 6 }, cheias: ['20:00', '20:30'], simuladas: [], reais: [] };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.route(/googleapis|gstatic|jsdelivr/, r => r.abort()); await servidor(ctx, S);
    const page = await ctx.newPage();
    page.on('pageerror', e => { falhas++; console.log('✗ erro na página:', e.message); });
    await page.goto(BASE + 'reservar/?r=tokR&l=pt'); await page.waitForTimeout(800);
    await page.click('#cal-seg'); await page.locator('#dias button:not(:disabled)').last().click(); await page.waitForTimeout(500);
    const h = await page.evaluate(() => ({ c: [...document.querySelectorAll('#horas button.cheia')].map(b => b.dataset.h), dis: [...document.querySelectorAll('#horas button.cheia')].every(b => b.disabled), txt: (document.querySelector('#horas button.cheia') || {}).innerText }));
    testar('reservas: horas cheias riscadas e sem poder escolher ("cheio")', JSON.stringify(h.c) === '["20:00","20:30"]' && h.dis && /cheio/.test(h.txt || ''), h);
    testar('reservas: pergunta ao servidor as horas cheias para o dia e as pessoas', S.log.includes('reserva_site_cheias'));
    await page.locator('#horas button.cheia').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: CAPS + '/e7c-horas-cheias-telemovel.png' });
    // fica cheio entre escolher e enviar
    await page.click('#horas button[data-h="21:00"]'); S.cheias = ['20:00', '20:30', '21:00'];
    await page.route(/rpc\/reserva_site$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, erro: 'cheio' }) }));
    await page.fill('#i-nome', 'Ana'); await page.fill('#i-tel', '912345678'); await page.click('#enviar'); await page.waitForTimeout(800);
    testar('reservas: se encheu entretanto, explica e risca a hora', /já está cheia/.test(await page.textContent('#erro')) && await page.evaluate(() => document.querySelector('#horas button[data-h="21:00"]').disabled));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
