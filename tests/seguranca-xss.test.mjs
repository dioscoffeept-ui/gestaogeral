// Segurança (30/12/2026): texto com HTML/script em fichas, ingredientes, clientes, reservas, mensagens,
// equipa, fornecedores e site NÃO executa nem vira HTML. Usa uma cópia da estrutura de dados com
// TODAS as frases trocadas por um ataque. Sem rede. Uso: node tests/seguranca-xss.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const CAPS = process.env.CAPTURAS || '/tmp'; fs.mkdirSync(CAPS, { recursive: true });
const browser = await chromium.launch();

const SERVIDOR = () => {
    const S = window.__srv = { log: [], falha: null, atraso: 0 };
    const esperar = ms => new Promise(r => setTimeout(r, ms));
    const tabela = nome => { const q = { _op: null, _v: null,
        update(v) { q._op = 'update'; q._v = v; return q; }, select() { return q; }, eq() { return q; }, in() { return q; }, not() { return q; }, gte() { return q; }, order() { return q; }, limit() { return q; }, maybeSingle() { return q; },
        then(ok, ko) { return (async () => { await esperar(S.atraso); S.log.push([nome, q._op, q._v]); if (q._op && S.falha) return { error: { message: S.falha, code: S.codigo || '' } }; if (q._op) return { data: null, error: null };
            const X = '"><img src=x onerror="window.__xss=(window.__xss||0)+1">' + "x');window.__xss=1;//&quot;);window.__xss=1;//";
            const iso = new Date().toISOString(), dia = iso.slice(0, 10);
            const linha = n => ({ id: '00000000-0000-4000-8000-00000000000' + n, dono_id: 'dono-1', membro_id: null, nome: X, name: X, email: X, tel: X, telefone: X, nota: X, notas: X, texto: X, mensagem: X, assunto: X, resposta: X,
                origem: X, cliente: X, cliente_nome: X, codigo: X, descricao: X, motivo: X, permissao: 'ver', tipo: X, pessoas: 2, data: dia, hora: '20:00', estado: 'pendente', criado_em: iso, atualizado_em: iso, em: iso,
                carimbos: 1, premios: 0, historico: [], itens: [{ n: X, q: 1, nota: X }], total: 10, fornecedor: X, ficheiro: X, url: X, mensagem_erro: X, lida: false, idioma: 'pt' });
            return { data: [linha(1), linha(2)], error: null, count: 2 }; })().then(ok, ko); } }; return q; };
    sb = {
        rpc: async (fn, a) => { await esperar(S.atraso); S.log.push(['rpc', fn, a]); if (fn === 'site_horario_ler') return { data: { horario: { dias: { 1: { aberto: true, abre: '09:00', fecha: '18:00', cozinha: '17:00' } } } } }; if (S.falha) return { error: { message: S.falha } }; return { data: null }; },
        from: tabela,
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
        
    });
    await page.waitForTimeout(600);
    return page;
}

const P = '"><img src=x onerror="window.__xss=(window.__xss||0)+1"><svg onload="window.__xss=(window.__xss||0)+1">' + "x');window.__xss=1;//&quot;);window.__xss=1;//`;window.__xss=1;//";
const DADOS = JSON.parse(fs.readFileSync(new URL('./fixtures/xss-dados.json', import.meta.url), 'utf8'));
const injetados = page => page.evaluate(() => {
    // tira os textos entre aspas do código de cada on*="…": se sobrar __xss, o texto do utilizador virou código
    const foraDeTexto = js => { let o = '', q = null; for (let i = 0; i < js.length; i++) { const ch = js[i]; if (q) { if (ch === '\\') { i++; continue; } if (ch === q) q = null; continue; } if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; } o += ch; } return o; };
    const maus = [];
    for (const e of document.querySelectorAll('*')) for (const a of e.attributes) {
        if (/^on/i.test(a.name) && /__xss/.test(foraDeTexto(a.value))) { let p = e.parentElement, cam = []; while (p && p !== document.body && cam.length < 5) { cam.push(p.id ? '#' + p.id : p.tagName.toLowerCase() + (typeof p.className === 'string' && p.className ? '.' + p.className.split(' ')[0] : '')); p = p.parentElement; } maus.push(e.tagName + '[' + a.name + '] em ' + cam.join(' < ')); }
        if (/^(href|src|action|formaction)$/i.test(a.name) && /^\s*javascript:/i.test(a.value) && /__xss/.test(a.value)) maus.push(e.tagName + '[' + a.name + ']');
    }
    for (const sc of document.querySelectorAll('script')) if (/__xss/.test(sc.textContent)) maus.push('SCRIPT');
    return { fired: window.__xss || 0, attrs: maus.length, onde: maus.slice(0, 3) };
});

for (const [w, h, nome] of [[1280, 860, 'computador'], [390, 844, 'telemovel']]) {
    const page = await abrir(w, h);
    await page.evaluate(({ D, P }) => {
        Object.assign(appState, JSON.parse(JSON.stringify(D)));
        appState.equipa = [{ id: 'e1', nome: P, papel: 'gerente', ativo: true }, { id: 'e2', nome: P, papel: 'equipa' }];
        currentEmpresa = P;
        try { fidCartoes = [{ id: 'k1', nome: P, telefone: P, email: P, codigo: 'AB12', carimbos: 3, premios: 0, historico: [{ t: 'carimbo', em: new Date().toISOString(), por: P }] }]; fidCarregado = true; } catch (_) {}
        try { fidMsgs = [{ id: 'm1', nome: P, texto: P, criado_em: new Date().toISOString(), lida: false }]; } catch (_) {}
        try { estDados = [{ id: 'p1', estacao: 'bar', origem: P, nota: P, itens: [{ n: P, q: 1, nota: P }], criado_em: new Date().toISOString() }]; } catch (_) {}
    }, { D: DADOS, P });
    const abas = ['home', 'bar', 'kitchen', 'inventory', 'production', 'producoes', 'mep', 'sales', 'suppliers', 'tratar', 'balcao', 'equipa', 'fidelidade', 'site'];
    for (const a of abas) {
        await page.evaluate(a => { try { switchTab(a); } catch (e) { console.log('aba', a, e.message); } }, a);
        await page.waitForTimeout(350);
        const r = await injetados(page);
        testar(`${nome}: aba ${a} — HTML dos dados não executa`, r.fired === 0 && r.attrs === 0, JSON.stringify(r));
    }
    // fichas abertas, listas de fidelidade, ecrã do bar
    await page.evaluate(() => { try { switchTab('bar'); openRecipeViewModal(appState.recipes[0].id); } catch (e) { console.log(e.message); } }); await page.waitForTimeout(400);
    let r = await injetados(page); testar(`${nome}: ficha aberta — não executa`, r.fired === 0 && r.attrs === 0, JSON.stringify(r));
    await page.evaluate(() => { try { fidLista(); } catch (_) {} try { fidMsgsPintar(); } catch (_) {} try { estPintar(); } catch (_) {} }); await page.waitForTimeout(300);
    r = await injetados(page); testar(`${nome}: clientes, mensagens e ecrã bar/cozinha — não executa`, r.fired === 0 && r.attrs === 0, JSON.stringify(r));
    // avisos e janelas da própria app com texto de quem usa
    await page.evaluate(P => { dsToast(P); try { dsConfirmar(P); } catch (_) {} }, P); await page.waitForTimeout(300);
    r = await injetados(page); testar(`${nome}: avisos e confirmações com texto de utilizador — não executa`, r.fired === 0 && r.attrs === 0, JSON.stringify(r));
    await page.context().close();
}

// site público (mesmo desenho do editor e de /s/)
{
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt/, r => r.abort());
    await page.goto(BASE + 'index.html?t=1'); await page.waitForTimeout(800);
    const html = await page.evaluate(P => {
        const S = window.DSSite; const c = S.novo('cafe');
        c.nome = P; c.textos = { titulo: P, subtitulo: P, sobre: P, sobreTitulo: P };
        c.menu.itens = [{ n: P, p: 2, c: P, d: P, f: 'x" onerror="window.__xss=1' }];
        c.fotos.galeria = ['x" onerror="window.__xss=1']; c.fotos.legendas = { 0: P };
        c.contactos = { email: P, telefone: P, morada: P, instagram: 'javascript:window.__xss=1', facebook: 'javascript:window.__xss=1', whatsapp: P, site: 'javascript:window.__xss=1' };
        c.legal = { nome: P, nif: P, lre: 'javascript:window.__xss=1' };
        const out = [];
        for (const pg of ['inicio', 'menu', 'galeria', 'sobre', 'contactos']) out.push(S.render(c, { reservas: 'tok' }, { pagina: pg, link: k => '/' + k + '/' }).html);
        return out.join('\n');
    }, P);
    await page.setContent(html); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ fired: window.__xss || 0, attrs: [...document.querySelectorAll('*')].filter(e => [...e.attributes].some(a => /^on/i.test(a.name) && /__xss/.test(a.value))).length, js: [...document.querySelectorAll('a[href]')].filter(a => /^\s*javascript:/i.test(a.getAttribute('href'))).length }));
    testar('site público: textos, menu, fotos e legendas não executam', r.fired === 0 && r.attrs === 0, JSON.stringify(r));
    testar('site público: links "javascript:" em redes/contactos/Livro não ficam clicáveis', r.js === 0, JSON.stringify(r));
    await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
