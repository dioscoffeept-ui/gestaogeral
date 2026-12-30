// Auditoria de rapidez (30/12/2026): validação na hora, ação otimista com Desfazer e reversão,
// espera com tempo e próximo passo, esqueleto só enquanto chegam dados. Sem rede: Supabase simulado.
// Uso: node tests/rapidez.test.mjs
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
        then(ok, ko) { return (async () => { await esperar(S.atraso); S.log.push([nome, q._op, q._v]); if (q._op && S.falha) return { error: { message: S.falha, code: S.codigo || '' } }; return { data: nome === 'membros' ? [] : null, error: null }; })().then(ok, ko); } }; return q; };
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
const toast = page => page.evaluate(() => { const t = document.getElementById('ds-toast2'); return t && t.classList.contains('on') ? t.innerText : ''; });

for (const [w, h, nome] of [[1280, 860, 'computador'], [390, 844, 'telemovel']]) {
    const page = await abrir(w, h);
    // ------------------------------------------------ 1. validação na hora
    await page.evaluate(() => { window.__guardou = 0; dsModal('t-val', `<h3>Novo produto</h3>
        <label class="f">Preço de venda (€)<input id="tv-preco" inputmode="decimal"></label>
        <label class="f">Quantidade em stock<input id="tv-qtd" type="number" min="0"></label>
        <label class="f">E-mail do fornecedor<input id="tv-mail" type="email"></label>
        <label class="f">Domínio<input id="se-dom-in"></label>
        <button type="button" class="bp" onclick="window.__guardou++">Guardar</button>`); });
    await page.fill('#tv-preco', '-2'); await page.waitForTimeout(700);
    const e1 = await page.evaluate(() => (document.querySelector('#tv-preco + .ds-fe') || {}).textContent || '');
    testar(`${nome}: preço negativo dá erro no campo sem carregar em Guardar`, /negativo/.test(e1), e1);
    await page.fill('#tv-preco', '3,5a'); await page.waitForTimeout(700);
    testar(`${nome}: preço com letras dá erro ("só números")`, /só números/.test(await page.evaluate(() => document.querySelector('#tv-preco + .ds-fe').textContent)));
    await page.fill('#tv-preco', '3,50'); await page.waitForTimeout(50);
    testar(`${nome}: ao corrigir, o erro some logo`, await page.evaluate(() => !document.querySelector('#tv-preco + .ds-fe') && !document.getElementById('tv-preco').classList.contains('ds-inv')));
    await page.fill('#tv-qtd', '-1'); await page.locator('#tv-mail').focus();
    testar(`${nome}: quantidade abaixo do mínimo assinalada ao sair do campo`, /mínimo é 0/.test(await page.evaluate(() => (document.querySelector('#tv-qtd + .ds-fe') || {}).textContent || '')));
    await page.fill('#tv-mail', 'ana@'); await page.waitForTimeout(700);
    testar(`${nome}: e-mail incompleto assinalado`, /E-mail incompleto/.test(await page.evaluate(() => (document.querySelector('#tv-mail + .ds-fe') || {}).textContent || '')));
    await page.fill('#se-dom-in', 'https://www.meu cafe'); await page.waitForTimeout(700);
    testar(`${nome}: domínio inválido assinalado no campo`, /meucafe\.pt/.test(await page.evaluate(() => (document.querySelector('#se-dom-in + .ds-fe') || {}).textContent || '')));
    await page.screenshot({ path: `${CAPS}/rap-validacao-${nome}.png` });
    await page.click('#t-val button.bp'); await page.waitForTimeout(200);
    { const g = await page.evaluate(() => window.__guardou), tt = await toast(page), fo = await page.evaluate(() => document.activeElement.id);
    testar(`${nome}: Guardar com campos errados não guarda, vai ao primeiro campo e diz quantos`, g === 0 && /3 campos/.test(tt) && fo === 'tv-qtd', [g, tt, fo]); }
    await page.fill('#tv-qtd', '4'); await page.fill('#tv-mail', 'ana@cafe.pt'); await page.fill('#se-dom-in', 'meucafe.pt'); await page.waitForTimeout(100);
    await page.click('#t-val button.bp');
    testar(`${nome}: com tudo certo, Guardar funciona`, await page.evaluate(() => window.__guardou) === 1);
    await page.evaluate(() => dsModalFechar('t-val'));
    // horário: cozinha depois do fecho
    await page.evaluate(() => rvHorario()); await page.waitForTimeout(500);
    const temH = await page.evaluate(() => !!document.querySelector('.rvh[data-d="1"] .rvh-co'));
    if (temH) {
        await page.fill('.rvh[data-d="1"] .rvh-co', '19:30'); await page.waitForTimeout(200);
        testar(`${nome}: horário — cozinha a fechar depois do restaurante assinalada logo`, /entre a abertura e o fecho/.test(await page.evaluate(() => (document.querySelector('.rvh[data-d="1"] .rvh-co + .ds-fe') || {}).textContent || '')));
        await page.fill('.rvh[data-d="1"] .rvh-co', '17:30'); await page.waitForTimeout(100);
        testar(`${nome}: horário corrigido, erro some`, await page.evaluate(() => !document.querySelector('.rvh[data-d="1"] .rvh-co + .ds-fe')));
        await page.fill('.rvh[data-d="1"] .rvh-fe', '01:00'); await page.waitForTimeout(100);
        testar(`${nome}: horário que passa da meia-noite (09:00–01:00) não é erro`, await page.evaluate(() => !document.querySelector('.rvh .ds-fe')));
        await page.evaluate(() => document.querySelectorAll('.dsm.on, [role=dialog]').forEach(m => m.classList.remove('on')));
    } else testar(`${nome}: editor de horário abriu`, false);

    // ------------------------------------------------ 2. otimista com Desfazer
    await page.evaluate(() => { fidCartoes = [{ id: 'k1', nome: 'Ana Silva', carimbos: 2, premios: 0, historico: [] }]; fidCfg = Object.assign(fidCfg || {}, { alvo: 10, premio: 'Café', ligado: true }); __srv.atraso = 400; __srv.log = []; });
    await page.evaluate(() => { fidMudar('k1', 1); }); await page.waitForTimeout(60);
    testar(`${nome}: carimbo aparece logo (antes de o servidor responder)`, await page.evaluate(() => fidCartoes[0].carimbos === 3 && __srv.log.length === 0));
    await page.waitForTimeout(600);
    testar(`${nome}: aviso do carimbo tem Desfazer`, /Desfazer/.test(await toast(page)), await toast(page));
    await page.screenshot({ path: `${CAPS}/rap-desfazer-${nome}.png` });
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(700);
    testar(`${nome}: Desfazer volta a 2 e grava no servidor`, await page.evaluate(() => fidCartoes[0].carimbos === 2 && __srv.log.some(l => l[0] === 'fidelidade_cartoes' && l[2] && l[2].carimbos === 2)));
    await page.evaluate(() => { __srv.falha = 'new row violates row-level security policy'; fidMudar('k1', 1); }); await page.waitForTimeout(60);
    testar(`${nome}: (falha) carimbo também aparece logo`, await page.evaluate(() => fidCartoes[0].carimbos === 3));
    await page.waitForTimeout(600);
    testar(`${nome}: servidor recusa → volta a 2 e diz o motivo`, await page.evaluate(() => fidCartoes[0].carimbos === 2) && /permissão/.test(await toast(page)), await toast(page));
    await page.screenshot({ path: `${CAPS}/rap-recusa-${nome}.png` });
    // ecrã bar/cozinha: pronto recusado volta
    await page.evaluate(() => { estDados = [{ id: 'p1', estacao: 'bar', origem: 'Mesa 4', itens: [{ n: 'Latte', q: 1 }], criado_em: new Date().toISOString() }]; try { estPronto('p1'); } catch (_) {} });
    await page.waitForTimeout(700);
    testar(`${nome}: Ecrã — "Pronto" recusado volta para a lista e avisa`, await page.evaluate(() => estDados.some(t => t.id === 'p1')) && /não ficou pronto/.test(await toast(page)), await toast(page));
    // fatura tirada da lista: só envia depois do tempo de Desfazer
    await page.evaluate(() => { __srv.falha = null; __srv.atraso = 0; __srv.log = []; filaDescartar('f1'); });
    await page.waitForTimeout(300);
    testar(`${nome}: fatura sai logo da lista, com Desfazer e sem pergunta`, await page.evaluate(() => filaEscondidas.has('f1') && !document.querySelector('#ds-dlg.on')) && /Desfazer/.test(await toast(page)));
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(6800);
    testar(`${nome}: Desfazer na fatura → volta e nada vai ao servidor`, await page.evaluate(() => !filaEscondidas.has('f1') && !__srv.log.some(l => l[1] === 'fila_fatura_marcar')));

    // ------------------------------------------------ 3. espera com prazo
    await page.evaluate(() => { switchTab('suppliers'); let e = document.getElementById('purchase-progress').parentElement; while (e && e !== document.body) { if (e.classList.contains('hidden') && !e.classList.contains('tab-content')) e.classList.remove('hidden'); e = e.parentElement; } }); await page.waitForTimeout(300);
    await page.evaluate(() => purchaseProgress('A ler a fatura com IA… (20–60 segundos)', 15)); await page.waitForTimeout(2200);
    const m = await page.evaluate(() => (document.querySelector('#purchase-progress .ds-esp-m') || {}).textContent || '');
    testar(`${nome}: leitura da fatura mostra segundos e próximo passo`, /^[12] s/.test(m) && /Depois: confira as linhas/.test(m), m);
    await page.evaluate(() => document.getElementById('purchase-progress').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${CAPS}/rap-espera-fatura-${nome}.png` });
    await page.evaluate(() => purchaseProgress(null));
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 't-esp'; document.body.appendChild(d); window.__fim = dsEspera(d, { texto: 'A ler o PDF das vendas', prazo: [1, 2], depois: 'confira os produtos.' }); });
    await page.waitForTimeout(3300);
    const esp = await page.evaluate(() => document.getElementById('t-esp').innerText);
    testar(`${nome}: espera passa do prazo → diz que está a demorar e o que fazer`, /a demorar mais do que o normal/.test(esp) && /3 s/.test(esp), esp);
    await page.evaluate(() => { document.getElementById('t-esp').innerHTML = 'feito'; }); await page.waitForTimeout(1200);
    testar(`${nome}: quando o resultado chega, a espera pára (não reescreve)`, await page.evaluate(() => document.getElementById('t-esp').innerHTML === 'feito'));

    // ------------------------------------------------ 4. esqueleto só enquanto carrega
    await page.evaluate(() => { __srv.atraso = 900; switchTab('settings'); }); await page.waitForTimeout(200);
    const temBox = await page.evaluate(() => !!document.getElementById('set-colab-list'));
    if (temBox) {
        await page.evaluate(() => { loadCollaborators(); }); await page.waitForTimeout(150);
        testar(`${nome}: colaboradores mostram esqueleto enquanto chegam`, await page.evaluate(() => !!document.querySelector('#set-colab-list .ds-sk')));
        await page.waitForTimeout(1300);
        testar(`${nome}: esqueleto sai quando os dados chegam`, await page.evaluate(() => !document.querySelector('#set-colab-list .ds-sk')));
    }
    testar(`${nome}: nenhum esqueleto fica parado no ecrã sem carregamento`, await page.evaluate(() => [...document.querySelectorAll('.ds-sk')].filter(e => e.offsetParent).length === 0));
    await page.context().close();
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
