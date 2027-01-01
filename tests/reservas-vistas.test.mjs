// Parte 1 (01/01/2027): Reservas por Dia / Semana / Mês no Balcão, filtros, painel de reservas na aba Site
// e separador Reservas no gestor (por cliente, sem dados pessoais). Sem rede. Uso: node tests/reservas-vistas.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const CAPS = process.env.CAPTURAS || '';
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch();

// datas relativas a hoje (o Balcão usa a data ISO de hoje)
const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const HOJE = d(0);
const RES = [
    { id: 'r1', nome: 'Ana Silva', tel: '912000001', pessoas: 4, data: d(0), hora: '13:00', estado: 'confirmada', origem: 'site', mesaIds: ['m1'], mesaId: 'm1' },
    { id: 'r2', nome: 'Bruno Costa', tel: '912000002', pessoas: 2, data: d(0), hora: '20:00', estado: 'pendente', origem: 'google' },
    { id: 'r3', nome: 'Carla Dias', tel: '912000003', pessoas: 6, data: d(0), hora: '21:00', estado: 'cancelada', origem: 'link' },
    { id: 'r4', nome: 'Duarte Reis', tel: '912000004', pessoas: 3, data: d(0), hora: '12:30', estado: 'chegou', origem: 'app' },
    { id: 'r5', nome: 'Eva Lopes', tel: '912000005', pessoas: 2, data: d(1), hora: '13:30', estado: 'confirmada', origem: 'site' },
    { id: 'r6', nome: 'Filipe Sá', tel: '912000006', pessoas: 5, data: d(40), hora: '20:30', estado: 'confirmada', origem: 'site' },
    { id: 'r7', nome: 'Gil Neto', tel: '912000007', pessoas: 2, data: d(-35), hora: '19:30', estado: 'confirmada', origem: 'google' }];

async function abrir(w, h, extra) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch|Service worker/i.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', x => { falhas++; console.log('✗ janela nativa:', x.message()); x.dismiss(); });
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"bar":1,"kitchen":1,"inventory":1,"sales":1,"balcao":1,"equipa":1,"fidelidade":1,"site":1}'); localStorage.setItem('ds-termos-aceites', '9999'); } catch (_) {} });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js|exemplo\.pt/, r => r.abort());
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(([res]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; currentEmpresa = 'Pastelaria São João';
        appState.mesas = [{ id: 'm1', nome: 'Mesa 1', lugares: 4, zona: 'Sala', itens: [] }, { id: 'm2', nome: 'Mesa 2', lugares: 4, zona: 'Sala', itens: [] }];
        appState.reservas = JSON.parse(JSON.stringify(res)).map(r => Object.assign(r, { semAuto: 1 }));
        try { localStorage.removeItem('ds_rv_vista'); localStorage.removeItem('ds_rv_filtros'); } catch (_) {}
        try { balcaoAplicar(); } catch (_) {}
        switchTab('balcao'); balView('reservas');
    }, [RES]);
    if (extra) await page.evaluate(extra);
    await page.waitForTimeout(400);
    return { ctx, page };
}
const visiveisDia = page => page.evaluate(() => [...document.querySelectorAll('#balcao-reservas .rv[data-id]')].filter(r => r.style.display !== 'none' && r.offsetParent).map(r => r.dataset.id).sort().join(','));

// ===================================================================== computador
{
    const { ctx, page } = await abrir(1280, 900);
    testar('Balcão → Reservas tem Dia, Semana e Mês', await page.evaluate(() => [...document.querySelectorAll('#rvv-bar [data-rvv]')].map(b => b.textContent.trim()).join('|') === 'Dia|Semana|Mês'));
    testar('filtros com contagens do dia: Confirmadas 2 (inclui "chegou"), Por confirmar 1, Canceladas 1', await page.evaluate(() => [...document.querySelectorAll('#rvv-bar [data-rvf]')].map(b => b.textContent.replace(/\s+/g, ' ').trim()).join('|')) === 'Confirmadas 2|Por confirmar 1|Canceladas 1', await page.evaluate(() => [...document.querySelectorAll('#rvv-bar [data-rvf]')].map(b => b.textContent.trim()).join('|')));
    testar('por omissão as canceladas ficam escondidas no dia (e avisa)', (await visiveisDia(page)) === 'r1,r2,r4' && /1 reserva escondida pelo filtro/.test(await page.textContent('#balcao-reservas')), await visiveisDia(page));
    await page.click('#rvv-bar [data-rvf="canc"]'); await page.waitForTimeout(200);
    testar('ligar "Canceladas" mostra a cancelada', (await visiveisDia(page)) === 'r1,r2,r3,r4');
    await page.click('#rvv-bar [data-rvf="conf"]'); await page.click('#rvv-bar [data-rvf="canc"]'); await page.waitForTimeout(200);
    testar('só "Por confirmar": mostra só a do Bruno', (await visiveisDia(page)) === 'r2', await visiveisDia(page));
    await page.click('#rvv-bar [data-rvf="conf"]'); await page.waitForTimeout(150);
    // confirmar na vista Dia continua a funcionar
    await page.evaluate(() => rvEstado('r2', 'confirmada')); await page.waitForTimeout(300);
    testar('confirmar continua a funcionar e o filtro atualiza (Confirmadas 3, Por confirmar 0)', await page.evaluate(() => /Confirmadas 3/.test(document.querySelector('#rvv-bar [data-rvf="conf"]').textContent.replace(/\s+/g, ' ')) && /Por confirmar 0/.test(document.querySelector('#rvv-bar [data-rvf="pend"]').textContent.replace(/\s+/g, ' '))));
    await page.evaluate(() => { const r = appState.reservas.find(x => x.id === 'r2'); r.estado = 'pendente'; rvPintar(); });

    // ---- semana
    await page.click('#rvv-bar [data-rvv="semana"]'); await page.waitForTimeout(300);
    const sem = await page.evaluate(() => ({ n: document.querySelectorAll('#rvv-cal .rvv-sem > button').length, lista: [...document.querySelectorAll('#balcao-reservas .rv[data-id]')].some(r => r.offsetParent), res: document.querySelector('#rvv-cal .rvv-res').textContent, hoje: (document.querySelector(`#rvv-cal [data-rvd="${new Date().toISOString().slice(0, 10)}"]`) || {}).textContent || '' }));
    testar('Semana: 7 dias, a lista do dia fica escondida', sem.n === 7 && !sem.lista, sem);
    testar('Semana: hoje mostra 3 reservas ativas, 9 pessoas, mesa e nomes/horas (sem a cancelada)', /3 res\. · 9 p · \d mesas?/.test(sem.hoje) && /12:30 Duarte Reis · 3p/.test(sem.hoje) && /20:00 Bruno Costa/.test(sem.hoje) && !/Carla/.test(sem.hoje), sem.hoje);
    testar('Semana: resumo com reservas, pessoas, mesas e por confirmar', /reservas · \d+ pessoas · \d+ mesas? reservadas? · 1 por confirmar/.test(sem.res), sem.res);
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'reservas-semana-computador.png') });
    // tocar num dia abre o detalhe
    await page.click(`#rvv-cal [data-rvd="${HOJE}"]`); await page.waitForTimeout(300);
    testar('tocar no dia abre a vista Dia desse dia, com "Voltar à semana"', await page.evaluate(h => rvvTeste.estado().vista === 'dia' && rvDia === h && !!document.querySelector('#rvv-bar [data-rvback]') && /Voltar à semana/.test(document.querySelector('#rvv-bar [data-rvback]').textContent), HOJE) && (await visiveisDia(page)) === 'r1,r2,r4');
    await page.click('#rvv-bar [data-rvback]'); await page.waitForTimeout(200);
    testar('"Voltar à semana" volta', await page.evaluate(() => rvvTeste.estado().vista === 'semana' && !!document.querySelector('#rvv-cal .rvv-sem')));

    // ---- mês
    await page.click('#rvv-bar [data-rvv="mes"]'); await page.waitForTimeout(300);
    const mes = await page.evaluate(h => ({ n: document.querySelectorAll('#rvv-cal .rvv-mes > button').length, dn: document.querySelectorAll('#rvv-cal .rvv-mes .dn').length, hoje: (document.querySelector(`#rvv-cal [data-rvd="${h}"]`) || {}).textContent || '', tit: document.querySelector('#rvv-cal h4').textContent }), HOJE);
    testar('Mês: calendário de semanas completas (35 ou 42 dias) com os dias da semana', (mes.n === 35 || mes.n === 42) && mes.dn === 7, mes);
    testar('Mês: hoje mostra 3 reservas, 9 pessoas e 1 por confirmar', /^\d+3\s*9 pessoas1 por confirmar$/.test(mes.hoje.replace(/\s+/g, ' ').replace(/ (?=\d)/g, '').trim()) || (/3/.test(mes.hoje) && /9 pessoas/.test(mes.hoje) && /1 por confirmar/.test(mes.hoje)), mes.hoje);
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'reservas-mes-computador.png') });
    await page.click('#rvv-cal [data-rvn="1"]'); await page.waitForTimeout(200);
    const t2 = await page.textContent('#rvv-cal h4');
    await page.click('#rvv-cal [data-rvn="2"]').catch(() => {});
    testar('Mês seguinte muda o título', t2 !== mes.tit, [t2, mes.tit]);
    await page.click('#rvv-cal [data-rvn="0"]'); await page.waitForTimeout(200);
    testar('"Hoje" volta ao mês atual', (await page.textContent('#rvv-cal h4')) === mes.tit);
    await page.click(`#rvv-cal [data-rvd="${HOJE}"]`); await page.waitForTimeout(200);
    testar('no mês, tocar no dia → "Voltar ao mês"', /Voltar ao mês/.test(await page.textContent('#rvv-bar')));
    await page.click('#rvv-bar [data-rvv="mes"]'); await page.waitForTimeout(200);
    // a vista escolhida fica guardada
    testar('a vista escolhida fica guardada neste aparelho', await page.evaluate(() => localStorage.getItem('ds_rv_vista') === 'mes'));
    await page.click('#rvv-bar [data-rvv="dia"]'); await page.waitForTimeout(200);
    testar('voltar a Dia mostra a lista como antes (Hoje/Amanhã e Nova reserva)', await page.evaluate(() => !document.getElementById('rvv-cal') && [...document.querySelectorAll('#balcao-reservas .rv[data-id]')].some(r => r.offsetParent)));

    // ---- painel na aba Site (servidor simulado)
    await page.evaluate(([res]) => {
        dataOwnerId = 'dono-1';
        const linhas = res.map(r => ({ data: r.data, pessoas: r.pessoas, estado: r.estado, origem: r.origem }));
        // mês passado: 1 reserva de 2 pessoas, no mesmo dia do mês (para comparar)
        const q = { _f: {}, select() { return q; }, eq() { return q; }, gte() { return q; }, limit: async () => ({ data: linhas }) };
        sb = { from: t => { window.__lidoDe = t; return q; }, rpc: async () => ({ data: null }), auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
        switchTab('site');
    }, [RES]);
    await page.waitForSelector('#ds-site-rvd .kp', { timeout: 5000 }).catch(() => {});
    const esperado = await page.evaluate(([res]) => { const h = new Date(); const m = h.toISOString().slice(0, 7); const L = res.filter(r => r.data.slice(0, 7) === m && !['cancelada', 'falta'].includes(r.estado)); return { n: L.length, p: L.reduce((a, r) => a + r.pessoas, 0), on: L.filter(r => r.origem !== 'app').length, canc: res.filter(r => r.data.slice(0, 7) === m && r.estado === 'cancelada').length }; }, [RES]);
    const kp = await page.evaluate(() => [...document.querySelectorAll('#ds-site-rvd .kp > div b')].map(b => +b.textContent));
    testar('Site: painel de reservas do mês (reservas, pessoas, online, canceladas) lido da base de dados', window_ok(kp, esperado) && await page.evaluate(() => window.__lidoDe === 'reservas_site'), [kp, esperado]);
    testar('Site: compara com o mês passado', /vs mês passado|mês passado sem reservas|igual mês passado/.test(await page.textContent('#ds-site-rvd .kp')));
    testar('Site: origem Site / Google / Link / Na app', await page.evaluate(() => [...document.querySelectorAll('#ds-site-rvd .ori .l span:first-child')].map(s => s.textContent).join('|')) === 'Site|Google|Link (Instagram, WhatsApp…)|Na app (telefone, ao balcão)');
    testar('Site: sem nomes nem telefones de clientes no painel', !/Ana Silva|Bruno|9120000/.test(await page.textContent('#ds-site-rvd')));
    if (CAPS) { await page.evaluate(() => document.getElementById('ds-site-rvd').scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPS, 'site-reservas-mes-computador.png') }); }
    await page.click('#ds-site-rvd [data-rvdp="ano"]'); await page.waitForTimeout(300);
    testar('Site: vista Ano com 12 meses no gráfico', await page.evaluate(() => document.querySelectorAll('#ds-site-rvd .graf .col').length === 12 && /Ano \d{4}/.test(document.querySelector('#ds-site-rvd .sub').textContent)));
    await page.click('#ds-site-rvd [data-rvdp="semana"]'); await page.waitForTimeout(300);
    testar('Site: vista Semana com 7 dias e "vs semana passada"', await page.evaluate(() => document.querySelectorAll('#ds-site-rvd .graf .col').length === 7) && /semana passada/.test(await page.textContent('#ds-site-rvd')));
    // sem reservas: vazio claro, sem zeros inventados
    await page.evaluate(() => { const q = { select() { return q; }, eq() { return q; }, gte() { return q; }, limit: async () => ({ data: [] }) }; sb.from = () => q; return dsSiteReservasPainel(); }); await page.waitForTimeout(300);
    testar('Site: sem reservas mostra um vazio claro (sem números)', await page.evaluate(() => !!document.querySelector('#ds-site-rvd .vz') && !document.querySelector('#ds-site-rvd .kp')));
    await ctx.close();
}
function window_ok(kp, e) { return kp[0] === e.n && kp[1] === e.p && kp[2] === e.on && kp[3] === e.canc; }

// ===================================================================== telemóvel
{
    const { ctx, page } = await abrir(390, 844, () => { try { localStorage.setItem('ds_rv_vista', 'semana'); } catch (_) {} });
    await page.evaluate(() => rvVista('semana')); await page.waitForTimeout(300);
    testar('telemóvel: semana em lista (dias um por baixo do outro) e nada sai do ecrã', await page.evaluate(() => { const b = [...document.querySelectorAll('#rvv-cal .rvv-sem > button')]; return b.length === 7 && b[1].getBoundingClientRect().top > b[0].getBoundingClientRect().bottom - 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
    if (CAPS) { await page.evaluate(() => document.getElementById('rvv-bar').scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPS, 'reservas-semana-telemovel.png') }); }
    await page.evaluate(() => rvVista('mes')); await page.waitForTimeout(300);
    testar('telemóvel: mês em 7 colunas que cabem no ecrã, botões ≥ 44 px de altura', await page.evaluate(() => { const b = [...document.querySelectorAll('#rvv-cal .rvv-mes > button')]; return b.every(x => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth + 1; }));
    if (CAPS) { await page.evaluate(() => document.getElementById('rvv-bar').scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPS, 'reservas-mes-telemovel.png') }); }
    await page.tap(`#rvv-cal [data-rvd="${HOJE}"]`); await page.waitForTimeout(300);
    testar('telemóvel: tocar no dia abre a lista do dia', (await visiveisDia(page)) === 'r1,r2,r4');
    await ctx.close();
}

// ===================================================================== gestor: separador Reservas (sem dados pessoais)
{
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => { falhas++; console.log('✗ erro no gestor:', e.message); });
    const d0 = new Date().toISOString().slice(0, 10);
    const dados = [{ dono_id: 'u1', nome: 'Beach Pizza Cascais', total: 5, proximas: 3, passadas: 2, canceladas: 1, por_confirmar: 1, pessoas_prox: 11, origem: { site: 3, google: 2 }, dias: [{ d: d(-3), n: 2, p: 5 }, { d: d0, n: 1, p: 4 }, { d: d(2), n: 2, p: 7 }] },
                   { dono_id: 'u2', nome: 'BBrunch Cascais', total: 1, proximas: 0, passadas: 1, canceladas: 0, por_confirmar: 0, pessoas_prox: 0, origem: { app: 1 }, dias: [{ d: d(-10), n: 1, p: 2 }] }];
    await page.route('**/gestor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { email: 'admin@diostock.pt' } } } }), signOut: async () => {}, onAuthStateChange: () => ({}) }, rpc: async (f, a) => { window.__rpc = (window.__rpc || []).concat([[f, a]]); if (f === 'is_admin') return { data: true }; if (f === 'admin_reservas') return { data: ${JSON.stringify(dados)} }; if (f === 'admin_painel') return { data: { empresas: [], mensagens: [], cancelamentos: [], pagamentos: [] } }; return { data: [] }; }, from: () => { const q = { select() { return q; }, order() { return q; }, eq() { return q; }, neq() { return q; }, then: f => f({ data: [] }) }; return q; } }) };` }));
    await page.route(/supabase\.co|googleapis|jsdelivr/, r => r.abort());
    await page.goto(BASE + 'gestor/index.html'); await page.waitForTimeout(800);
    const temTab = await page.evaluate(() => !![...document.querySelectorAll('#tabs button')].find(b => b.dataset.t === 'reservas'));
    testar('gestor: separador "Reservas"', temTab);
    if (temTab) {
        await page.click('#tabs button[data-t="reservas"]'); await page.waitForTimeout(400);
        const t = await page.textContent('#mn');
        testar('gestor: por cliente, próximas/passadas/canceladas e origem', /Beach Pizza Cascais/.test(t) && /BBrunch Cascais/.test(t) && /Site 3 · Google 2/.test(t) && await page.evaluate(() => document.querySelectorAll('#mn .rvc').length === 2));
        testar('gestor: em que dias (chips por dia com reservas e pessoas)', await page.evaluate(() => [...document.querySelectorAll('#mn .rvc')][0].querySelectorAll('.pl').length === 3) && /· 2 · 7 p/.test(t));
        testar('gestor: diz que não mostra dados pessoais, e pede ao servidor só contagens (admin_reservas)', /Nomes, telefones e notas de quem reservou não aparecem aqui/.test(t) && await page.evaluate(() => window.__rpc.some(x => x[0] === 'admin_reservas')));
        await page.click('#mn [data-rd="365"]'); await page.waitForTimeout(300);
        testar('gestor: período de 1 ano pede 365 dias', await page.evaluate(() => window.__rpc.filter(x => x[0] === 'admin_reservas').pop()[1].p_dias === 365));
        if (CAPS) await page.screenshot({ path: path.join(CAPS, 'gestor-reservas.png'), fullPage: true });
    }
    await ctx.close();
}

await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
