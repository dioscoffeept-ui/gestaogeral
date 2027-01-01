// Atualizações por patch sem refazer login (01/01/2027).
// Simula diostock.pt e o Supabase (sem rede real): pessoa com sessão, a meio de ficha / escala / tips, recebe uma versão nova,
// continua com a sessão, no mesmo ecrã e sem perder dados. Telemóvel e computador. Sessão expirada a sério continua a pedir login.
// Uso: node tests/atualizacao.test.mjs   (CAPTURAS=pasta para guardar capturas)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co';
const SITE = 'https://diostock.pt/';
const HTML = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const BUILD = HTML.match(/const DS_BUILD = '(\d+)'/)[1];
const NOVA = String(+BUILD + 1);
const versaoNova = (critica = '') => HTML.replace(`const DS_BUILD = '${BUILD}'`, `const DS_BUILD = '${NOVA}'`)
    .replace(/const DS_VERSAO = '[^']*'/, "const DS_VERSAO = '2027.01.02'")
    .replace(/const DS_NOVIDADES = \[[^\n]*\];/, 'const DS_NOVIDADES = ["Teste: texto do que muda."];')
    .replace(/const DS_CRITICA = '[^']*'/, `const DS_CRITICA = '${critica}'`);
const UID = '11111111-2222-4333-8444-555555555555';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dona@exemplo.pt', user_metadata: {}, app_metadata: { provider: 'email' }, created_at: '2026-01-01T00:00:00Z' };
const sessao = (exp = 3600) => ({ access_token: 'tok-' + Math.random().toString(36).slice(2), refresh_token: 'ref-' + Math.random().toString(36).slice(2), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + exp, user: USER });

function dadosIniciais() {
    const ks = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
    const staff = ['Ana', 'Bruno', 'Carla'].map((n, i) => ({ id: 'p' + i, nome: n, area: 'Sala', tipsModo: 'trabalha' }));
    const escala = {}; ks.forEach((k, d) => { escala[k] = {}; staff.forEach((s, i) => { escala[k][s.id] = (d + i) % 3 ? { t: ['alm'] } : { folga: true }; }); });
    return { recipes: [{ id: 'r1', name: 'Expresso', category: 'BAR', ingredients: [], steps: [] }], inventory: [], suppliers: [], sales: [], perfil: {},
        equipa: { staff, turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '18:00', fim: '23:00' }], escala, tips: { '2027-01-04': { t: { alm: 20 } } }, tipsSemana: {}, tipsCfg: {}, docs: [] } };
}

// ---------------------------------------------------------------- servidor simulado
async function montar(o = {}) {
    const S = { dados: dadosIniciais(), stamp: '2027-01-01T08:00:00.000Z', uploads: 0, refresh: 0, refreshFalhas: o.refreshFalhas || 0, refreshInvalido: !!o.refreshInvalido, versao: 'atual', index: 0, offline: false };
    const ctx = await browser.newContext({ viewport: o.vp, isMobile: o.vp.width < 500, hasTouch: o.vp.width < 500, serviceWorkers: 'block' });
    await ctx.addInitScript(([s]) => {
        if (sessionStorage.getItem('__t_ini')) return; sessionStorage.setItem('__t_ini', '1');
        localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('diostock-remember', '1'); localStorage.setItem('ds_ja_entrou', '1');
        localStorage.setItem('ds_guias_local_local', '{"home":1,"equipa":1,"bar":1}');
        if (s) localStorage.setItem('diostock-auth', JSON.stringify(s));
    }, [o.semSessao ? null : sessao(o.expirado ? -120 : 3600)]);
    await ctx.route('**/*', async r => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (S.offline) return r.abort('internetdisconnected');
        if (u.origin === 'https://diostock.pt') {
            let p = u.pathname === '/' ? '/index.html' : u.pathname;
            if (p === '/index.html') { S.index++; return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: S.versao === 'atual' ? HTML : versaoNova(S.versao === 'critica' ? 'Corrige uma falha que podia mostrar dados de outra conta. Atualize para continuar.' : '') }); }
            const f = path.join(raiz, decodeURIComponent(p));
            if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: /\.css$/.test(f) ? 'text/css' : /\.js$/.test(f) ? 'application/javascript' : /\.json|webmanifest$/.test(f) ? 'application/json' : undefined });
            return r.fulfill({ status: 404, body: '' });
        }
        if (u.origin !== SB) return r.abort();
        const json = (b, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
        if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        if (u.pathname === '/auth/v1/token') {
            S.refresh++;
            if (S.refreshFalhas > 0) { S.refreshFalhas--; return r.abort('internetdisconnected'); }     // rede a acordar
            if (S.refreshInvalido) return json({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, 400);
            return json(sessao(3600));
        }
        if (u.pathname === '/auth/v1/user') return json(USER);
        if (u.pathname.startsWith('/auth/v1/logout')) return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
        if (u.pathname === '/rest/v1/rpc/minha_empresa') return json([{ dono_id: UID, papel: 'dono', nome: 'Café Teste', plano: 'pro', plano_valido_ate: null }]);
        if (u.pathname === '/rest/v1/diostock_dados') {
            if (m === 'GET') { const row = { dados: S.dados, atualizado_em: S.stamp }; const sel = u.searchParams.get('select') || ''; const obj = sel.includes('dados') ? row : { atualizado_em: S.stamp }; return /object/.test(r.request().headers()['accept'] || '') ? json(obj) : json([obj]); }
            if (m === 'POST' || m === 'PATCH') { const b = JSON.parse(r.request().postData() || '{}'); const row = Array.isArray(b) ? b[0] : b; if (row && row.dados) { S.dados = row.dados; S.stamp = row.atualizado_em; S.uploads++; } return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
        }
        if (u.pathname.startsWith('/rest/v1/rpc/')) return json(null);
        if (u.pathname.startsWith('/functions/v1/')) return json({});
        if (u.pathname.startsWith('/storage/v1/')) return json([]);
        if (m === 'GET') return json([]);
        return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/Failed to fetch|fetch|Load failed|NetworkError|Service worker/i.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    return { S, ctx, page };
}
const entrou = page => page.waitForFunction(() => document.body.classList.contains('ds-entrou'), null, { timeout: 25000 }).then(() => true).catch(() => false);
const loginVisivel = page => page.evaluate(() => { const a = document.getElementById('auth-screen'); return !!a && !a.classList.contains('hidden') && getComputedStyle(a).display !== 'none'; });
const marca = page => page.evaluate(() => { window.__mesmaPagina = 1; });
const mesmaPagina = page => page.evaluate(() => window.__mesmaPagina === 1);
const abaVisivel = page => page.evaluate(() => { const t = [...document.querySelectorAll('.tab-content')].find(x => !x.classList.contains('hidden')); return t ? t.id : ''; });
async function publicar(S, page, tipo = 'nova') { S.versao = tipo; for (let i = 0; i < 12; i++) { await page.evaluate(() => dsPatchVerificar()); await page.waitForTimeout(500); if (await page.evaluate(() => !!(dsPatchTeste.pronto()))) break; } }
async function aceitar(page) {
    if (process.env.DBG) console.log('DBG', await page.evaluate(() => [document.getElementById('ds-nova')?.outerHTML?.slice(0, 300), JSON.stringify(dsPatchTeste.pronto()), DS_BUILD]));
    await page.click('#ds-nova .sim');
    await page.waitForFunction(() => !window.__mesmaPagina, null, { timeout: 15000 }).catch(() => {});
}

for (const [nome, vp] of [['computador', { width: 1280, height: 860 }], ['telemóvel', { width: 390, height: 844 }]]) {
    const { S, ctx, page } = await montar({ vp });
    await page.goto(SITE);
    testar(`${nome}: com sessão guardada entra sem pedir login`, await entrou(page) && !(await loginVisivel(page)));
    testar(`${nome}: a app mostra a versão no menu da conta`, await page.evaluate(() => /Versão \d{4}\.\d{2}\.\d{2}/.test((document.getElementById('ds-versao-b') || {}).textContent || '')));
    await page.waitForTimeout(4500);   // a primeira verificação automática (sem versão nova) não faz nada
    testar(`${nome}: sem versão nova não aparece aviso nem recarrega`, !(await page.evaluate(() => document.getElementById('ds-nova')?.classList.contains('on'))));

    // ---------- a meio da escala
    await page.evaluate(() => { eqSeg = new Date(2027, 0, 4); eqVista = 'escala'; switchTab('equipa'); try { eq3Vista(false); } catch (_) {} });
    await page.waitForTimeout(300);
    await page.click('#eq-corpo td.c > button[data-k="2027-01-05"][data-s="p0"]'); await page.waitForTimeout(200);   // Almoço → Jantar
    const mudado = await page.evaluate(() => JSON.stringify(appState.equipa.escala['2027-01-05'].p0));
    await page.click('#eq-corpo td.c > button[data-k="2027-01-05"][data-s="p0"]', { button: nome === 'computador' ? 'right' : 'left', delay: nome === 'computador' ? 0 : 650 }).catch(() => {});
    await page.waitForTimeout(250);
    await marca(page);
    await publicar(S, page);
    testar(`${nome}: versão nova → aviso discreto "Atualização pronta"`, await page.evaluate(() => /Atualização pronta/.test(document.getElementById('ds-nova')?.textContent || '') && document.getElementById('ds-nova').classList.contains('on')));
    testar(`${nome}: com o menu aberto diz que aplica quando terminar, e não recarrega`, await page.evaluate(() => /quando terminar/.test(document.getElementById('ds-nova').textContent)) && await mesmaPagina(page));
    await page.evaluate(() => dsPatchTeste.aplicar(false)); await page.waitForTimeout(400);
    testar(`${nome}: "app parada" não aplica a meio (menu aberto) — continua na mesma página`, await mesmaPagina(page));
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    testar(`${nome}: menu fechado → o aviso passa a "Fica com a sessão e volta a este ecrã"`, await page.evaluate(() => { dsPatchPronto(dsPatchTeste.pronto()); return /Fica com a sessão/.test(document.getElementById('ds-nova').textContent); }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, `patch-aviso-${nome === 'computador' ? 'computador' : 'telemovel'}.png`) });
    await aceitar(page);
    testar(`${nome}: a alteração está gravada na nuvem (antes de recarregar)`, JSON.stringify(S.dados.equipa.escala['2027-01-05'].p0) === mudado, { nuvem: S.dados.equipa.escala['2027-01-05'].p0, mudado });
    testar(`${nome}: depois de atualizar continua com sessão (sem ecrã de entrada)`, await entrou(page) && !(await loginVisivel(page)));
    await page.waitForTimeout(700);
    testar(`${nome}: volta ao mesmo ecrã (Equipa, Escala, mesma semana)`, (await abaVisivel(page)) === 'tab-equipa' && await page.evaluate(() => eqVista === 'escala' && eqKey(eqSeg) === '2027-01-04'));
    testar(`${nome}: a alteração da escala continua lá`, await page.evaluate(m => JSON.stringify(appState.equipa.escala['2027-01-05'].p0) === m, mudado));
    testar(`${nome}: já corre a versão nova e diz "Atualizado" com "O que mudou"`, await page.evaluate(n => DS_BUILD === n, NOVA) && /Atualizado para a versão 2027\.01\.02/.test(await page.evaluate(() => document.getElementById('ds-toast2')?.textContent || '')));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, `patch-depois-${nome === 'computador' ? 'computador' : 'telemovel'}.png`) });

    // ---------- a escrever nas tips: o valor escrito não se perde
    await page.evaluate(() => { eqVista = 'tips'; eqPintar(); }); await page.waitForTimeout(300);
    const campo = '#eq-corpo td.in[data-k="2027-01-06"][data-tipo="t"][data-tid="alm"] input';
    await page.click(campo); await page.fill(campo, '33,50');
    await marca(page);
    await publicar(S, page, 'atual');
    testar(`${nome}: a escrever num valor das tips não recarrega sozinho`, await mesmaPagina(page) && await page.evaluate(() => dsPatchTeste.motivoOcupado() === 'a escrever'));
    await aceitar(page);
    testar(`${nome}: ao aceitar a meio de um valor, o valor escrito fica guardado (33,50 €)`, await entrou(page) && await page.evaluate(() => ((appState.equipa.tips['2027-01-06'] || {}).t || {}).alm === 33.5) && S.dados.equipa.tips['2027-01-06'].t.alm === 33.5);
    testar(`${nome}: de volta às Tips da mesma semana`, await page.evaluate(() => eqVista === 'tips' && eqKey(eqSeg) === '2027-01-04') && (await abaVisivel(page)) === 'tab-equipa');

    // ---------- a meio de uma ficha: nunca recarrega; depois de guardar a ficha, atualiza e a ficha está lá
    if (nome === 'computador') {
        S.versao = 'nova';
        await page.evaluate(() => switchTab('bar')); await page.waitForTimeout(200);
        await page.evaluate(() => openRecipeModal('BAR')); await page.waitForTimeout(300);
        await page.fill('#recipe-name', 'Cortado da casa');
        await marca(page);
        await publicar(S, page);
        await page.evaluate(() => dsPatchTeste.aplicar(false)); await page.waitForTimeout(400);
        testar('ficha aberta: a atualização não se aplica sozinha (a ficha continua aberta com o nome escrito)', await mesmaPagina(page) && await page.evaluate(() => document.getElementById('recipe-name').value === 'Cortado da casa'));
        await page.evaluate(() => saveRecipe({ preventDefault() {} })); await page.waitForTimeout(400);
        await aceitar(page);
        testar('ficha guardada e atualizado: a ficha está lá, no separador do Bar, sem novo login', await entrou(page) && await page.evaluate(() => appState.recipes.some(r => r.name === 'Cortado da casa')) && (await abaVisivel(page)) === 'tab-bar' && !(await loginVisivel(page)));
        // app parada (sem nada aberto): aplica sozinha e volta ao mesmo sítio
        await marca(page); await publicar(S, page, 'atual');
        await page.evaluate(() => dsPatchTeste.aplicar(false));
        await page.waitForFunction(() => !window.__mesmaPagina, null, { timeout: 15000 }).catch(() => {});
        testar('app parada sem nada aberto: aplica sozinha e continua no Bar com sessão', await entrou(page) && (await abaVisivel(page)) === 'tab-bar' && !(await loginVisivel(page)));
        // segurança crítica: explica e pede para atualizar
        S.versao = 'critica'; await page.waitForTimeout(300); await marca(page); await publicar(S, page, 'critica');
        testar('segurança crítica: janela com a explicação e "Atualizar agora"', await page.evaluate(() => { const m = document.getElementById('ds-nov'); return !!m && m.classList.contains('on') && /falha que podia mostrar dados/.test(m.textContent) && /Atualizar agora/.test(m.textContent); }));
        if (CAPS) await page.screenshot({ path: path.join(CAPS, 'patch-critica-computador.png') });
        // o que mudou, a partir do menu
        await page.evaluate(() => { dsModalFechar('ds-nov'); dsNovidades(); }); await page.waitForTimeout(200);
        testar('"Versão · novidades" mostra o que mudou em linguagem simples', await page.evaluate(() => /Novidades desta versão/.test(document.getElementById('ds-nov').textContent)));
    }
    await ctx.close();
}

// ---------------------------------------------------------------- arranque com rede a acordar (token expirado, renovação falha 2 vezes)
{
    const { S, ctx, page } = await montar({ vp: { width: 390, height: 844 }, expirado: true, refreshFalhas: 2 });
    await page.goto(SITE);
    testar('rede a acordar: token expirado e 2 falhas de rede → entra sozinho sem pedir login', await entrou(page) && !(await loginVisivel(page)) && S.refresh >= 3, { refresh: S.refresh });
    await ctx.close();
}
// ---------------------------------------------------------------- sem internet no arranque: não apaga a sessão; entra quando volta
{
    const { S, ctx, page } = await montar({ vp: { width: 1280, height: 860 }, expirado: true, refreshFalhas: 99 });
    await page.goto(SITE);
    await page.waitForFunction(() => /Sem ligação ao servidor/.test(document.body.innerText), null, { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(800); if (CAPS) await page.screenshot({ path: path.join(CAPS, 'patch-sem-rede-computador.png') });
    testar('sem internet: avisa que a sessão continua guardada (não pede palavra-passe)', await page.evaluate(() => /sessão continua guardada/.test(document.body.innerText) && !!localStorage.getItem('diostock-auth')));
    S.refreshFalhas = 0;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    testar('quando a internet volta entra sozinho', await page.waitForFunction(() => document.body.classList.contains('ds-entrou'), null, { timeout: 60000 }).then(() => true).catch(() => false));
    await ctx.close();
}
// ---------------------------------------------------------------- sessão expirada a sério: continua a pedir login
{
    const { S, ctx, page } = await montar({ vp: { width: 1280, height: 860 }, expirado: true, refreshInvalido: true });
    await page.goto(SITE); await page.waitForTimeout(3500);
    testar('sessão expirada a sério (renovação recusada): mostra a entrada e apaga a sessão guardada', await loginVisivel(page) && !(await page.evaluate(() => document.body.classList.contains('ds-entrou'))) && !(await page.evaluate(() => localStorage.getItem('diostock-auth'))));
    await ctx.close();
}
// ---------------------------------------------------------------- "Sair" continua a sair de verdade
{
    const { S, ctx, page } = await montar({ vp: { width: 1280, height: 860 } });
    await page.goto(SITE); await entrou(page);
    await page.evaluate(() => { window.dsConfirmar = async () => true; }); await page.evaluate(() => logout());
    await page.waitForTimeout(2500);
    testar('"Sair": volta à entrada e não entra sozinho', await loginVisivel(page) && !(await page.evaluate(() => document.body.classList.contains('ds-entrou'))));
    await ctx.close();
}

await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
