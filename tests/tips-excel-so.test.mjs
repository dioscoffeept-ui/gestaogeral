// 02/01/2027 — Tips: "Seguir só valores do Excel". Os X, as pessoas e os valores da folha mandam na semana; fixos e quem
// não está na folha recebem 0 e nada se redistribui. A prévia compara total e cada pessoa (e cada dia) ao cêntimo e só deixa
// pôr com 0 diferenças. Escala fica em rascunho; Desfazer e "Voltar a calcular pela app". Folha de teste com nomes fictícios.
// Uso: node tests/tips-excel-so.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'so-'));
// cópia corrigida da folha: o Mário recebe 5,35 € na quinta (38,37 € na semana) → as pessoas somam 252,01 €
const orig = fs.readFileSync(FX('tips-folha-x-teste.csv'), 'utf8');
const certa = orig.replace('X;X;0;X;X;6,69;X;;1,58;X;X;14,31;;33,02;', 'X;X;5,35;X;X;6,69;X;;1,58;X;X;14,31;;38,37;');
if (certa === orig) throw new Error('fixture mudou');
fs.writeFileSync(path.join(tmp, 'folha-certa.csv'), certa);
// duas semanas no mesmo ficheiro (7–13 e 14–20 dez), uma por baixo da outra
const linhas = certa.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
const sem2 = linhas.map((l, i) => i === 1 ? l.replace(/(\d+)-dez\./g, (m, d) => (+d + 7) + '-dez.') : l);
fs.writeFileSync(path.join(tmp, 'folha-2-semanas.csv'), '\uFEFF' + linhas.join('\n') + '\n;\n' + sem2.join('\n') + '\n');
const FOLHA = { Alice: 41.96, Clara: 41.96, Filipe: 41.96, Paula: 20.4, 'Mário': 38.37, Marta: 16.15, 'Luís': 9.45, 'Ana Rita': 3.11, Ana: 21.46, Joana: 4.72, 'jéssica': 8.9, 'Simão': 3.57 };
const EQUIPA = Object.keys(FOLHA).map(n => [n, n === 'Alice' || n === 'Paula' ? 'sempre' : 'trabalha']).concat([['Chefe', 'sempre'], ['Extra', 'trabalha']]);

const browser = await chromium.launch();
async function abrir(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(st => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.equipa = { staff: st.map(([n, m], i) => ({ id: 'q' + i, nome: n, area: 'Sala', tipsModo: m })), turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '16:00', fim: '23:00' }], escala: {}, tips: {}, tipsSemana: {}, tipsCfg: {} };
        // o Extra está escalado nessa semana (na app), mas não está na folha
        ['2026-12-09', '2026-12-10'].forEach(k => { appState.equipa.escala[k] = { q13: { t: ['alm'] } }; });
        eqSeg = new Date(2026, 11, 7); eqVista = 'tips'; switchTab('equipa');
    }, EQUIPA);
    await page.waitForTimeout(400);
    return page;
}
const carregar = async (page, f) => { await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(100); await page.setInputFiles('#eqx-inp', f); await page.waitForTimeout(600); };
const botao = page => page.evaluate(() => { const b = document.getElementById('eqx-ok'); return { t: b.textContent.trim(), dis: b.disabled }; });
const porPessoa = (page, seg) => page.evaluate(seg => { const r = eqCalcular(eqData(seg)), e = appState.equipa; return { total: r.total, por: Object.fromEntries(e.staff.map(s => [s.nome, r.res[s.id] ? r.res[s.id].total : 0])), dias: Object.fromEntries(e.staff.map(s => [s.nome, r.res[s.id] ? r.res[s.id].dias : null])) }; }, seg);

for (const [w, h] of [[1280, 900], [390, 844]]) {
    const onde = w < 500 ? 'telemóvel' : 'computador';
    // ---------------------------------------------------- folha com erro: bloqueia
    let page = await abrir(w, h);
    await carregar(page, FX('tips-folha-x-teste.csv'));
    testar(`${onde}: botão "Seguir só valores do Excel" aparece na prévia`, await page.evaluate(() => /Seguir só valores do Excel/.test(document.querySelector('.eqg-so').textContent)));
    await page.click('#eqg-so'); await page.waitForTimeout(300);
    let b = await botao(page), t = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar(`${onde}: folha original (Mário 0 € na quinta): diz as diferenças e não deixa pôr`, b.dis && /Corrija as diferenças/.test(b.t) && /o total da folha é 252,01 € mas as pessoas somam 246,66 €/.test(t), { b, t: t.slice(0, 400) });
    await page.close();

    // ---------------------------------------------------- folha certa: 0 diferenças
    page = await abrir(w, h);
    await carregar(page, path.join(tmp, 'folha-certa.csv'));
    await page.click('#eqg-so'); await page.waitForTimeout(300);
    const op = await page.evaluate(() => ['eqg-tips', 'eqg-esc', 'eqg-subst'].map(id => { const c = document.getElementById(id); return c ? c.checked && c.disabled : 'sem'; }));
    testar(`${onde}: ao seguir o Excel, gorjetas, escala (X) e substituir ficam ligados`, op.every(x => x === true || x === 'sem') && op[0] === true && op[1] === true, op);
    b = await botao(page); t = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar(`${onde}: prévia com 0 diferenças, total 252,01 € folha = app`, !b.dis && b.t === 'Seguir só valores do Excel' && /0 diferenças: total e cada pessoa iguais à folha, ao cêntimo/.test(t) && /Total\s+252,01 €\s+252,01 €/.test(t), { b, t: t.slice(0, 600) });
    const linhasP = await page.evaluate(() => [...document.querySelectorAll('.eqg-sov tbody tr:not(.tot)')].map(tr => [...tr.cells].slice(0, 3).map(c => c.textContent.trim())));
    testar(`${onde}: cada pessoa da folha com o mesmo valor na app (12 linhas)`, linhasP.length === 12 && linhasP.every(l => l[1] === l[2]), linhasP);
    await page.screenshot({ path: `/tmp/p6/so-previa-${onde}.png` });
    await page.click('#eqx-ok'); await page.waitForTimeout(400);
    const r = await porPessoa(page, '2026-12-07');
    const euro = v => Math.round(v * 100);
    testar(`${onde}: depois de pôr: cada pessoa recebe exatamente a folha`, Object.entries(FOLHA).every(([n, v]) => euro(r.por[n]) === euro(v)), r.por);
    testar(`${onde}: fixos fora da folha (Chefe) e escalados fora da folha (Extra) recebem 0, sem redistribuir`, r.por.Chefe === 0 && r.por.Extra === 0 && euro(Object.values(r.por).reduce((a, v) => a + v, 0)) === 25201, r.por);
    testar(`${onde}: por dia também igual à folha (Alice: 0 · 6,18 · 4,26 · 5,37 · 6,69 · 5,15 · 14,31)`, JSON.stringify(r.dias.Alice) === JSON.stringify([0, 6.18, 4.26, 5.37, 6.69, 5.15, 14.31]), r.dias.Alice);
    const st = await page.evaluate(() => { const e = appState.equipa, c = e.tipsCfg['2026-12-07']; return { x: !!(c && c.excel), tot: c && c.excel && c.excel.total, pub: (e.publicacoes || {})['2026-12-07'], alm: e.tips['2026-12-08'].t.alm, esc: e.escala['2026-12-08'].q0, toast: document.getElementById('ds-toast2').textContent, outras: Object.keys(e.tipsCfg).filter(k => e.tipsCfg[k] && e.tipsCfg[k].excel) }; });
    testar(`${onde}: guarda os valores da folha só nessa semana (25201 cêntimos)`, st.x && st.tot === 25201 && st.outras.join() === '2026-12-07', st);
    testar(`${onde}: escala com os X e em rascunho até publicar`, JSON.stringify(st.esc) === '{"t":["alm","jan"]}' && st.pub && st.pub.rascunho === true, st);
    testar(`${onde}: aviso diz valores do Excel e que ninguém fora da folha recebe`, /valores do Excel postos, 252,01 €/.test(st.toast) && /Ninguém fora da folha recebe/.test(st.toast) && /rascunho/.test(st.toast), st.toast);
    // aviso na página das Tips
    testar(`${onde}: Tips mostra "Esta semana segue os valores do Excel"`, await page.evaluate(() => { const x = document.querySelector('#eq-corpo .eq-xls'); return !!x && /segue os valores do Excel/.test(x.textContent) && /252,01 €/.test(x.textContent); }));
    testar(`${onde}: a explicação das regras da app fica escondida nesta semana`, await page.evaluate(() => [...document.querySelectorAll('#eq-corpo .eq-como')].every(b => b.hidden)));
    await page.evaluate(() => document.getElementById('ds-toast2').classList.remove('on')); await page.waitForTimeout(100);
    await page.screenshot({ path: `/tmp/p6/so-tips-${onde}.png` });
    await page.evaluate(() => document.getElementById('ds-toast2').classList.add('on'));
    // desfazer a colocação
    await page.evaluate(() => dsIr && 0); await page.click('#ds-toast2 .desf-b').catch(() => {}); await page.waitForTimeout(300);
    const d = await page.evaluate(() => { const e = appState.equipa; return { x: !!((e.tipsCfg['2026-12-07'] || {}).excel), tips: Object.keys(e.tips).length, pub: (e.publicacoes || {})['2026-12-07'], q0: (e.escala['2026-12-08'] || {}).q0 }; });
    testar(`${onde}: Desfazer volta tudo como estava (sem valores do Excel, sem tips, escala sem X)`, !d.x && d.tips === 0 && !d.pub && !d.q0, d);
    await page.close();

    // ---------------------------------------------------- voltar a calcular pela app
    page = await abrir(w, h);
    await carregar(page, path.join(tmp, 'folha-certa.csv'));
    await page.click('#eqg-so'); await page.waitForTimeout(250); await page.click('#eqx-ok'); await page.waitForTimeout(400);
    await page.evaluate(() => document.getElementById('ds-toast2').classList.remove('on', 'desf'));
    await page.click('#eq-xls-voltar'); await page.waitForTimeout(300);
    let v = await porPessoa(page, '2026-12-07');
    testar(`${onde}: "Voltar a calcular pela app": a app divide outra vez (o Chefe fixo volta a receber)`, v.por.Chefe > 0 && !(await page.evaluate(() => !!document.querySelector('#eq-corpo .eq-xls'))), v.por);
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(300);
    v = await porPessoa(page, '2026-12-07');
    testar(`${onde}: e Desfazer repõe os valores do Excel`, v.por.Chefe === 0 && Math.round(v.por['Mário'] * 100) === 3837, v.por);
    await page.close();

    // ---------------------------------------------------- pessoa da folha que não é da equipa: fica fora, não se redistribui
    page = await abrir(w, h);
    await carregar(page, path.join(tmp, 'folha-certa.csv'));
    await page.selectOption('select[data-k="simao"]', '__no'); await page.waitForTimeout(200);
    await page.click('#eqg-so'); await page.waitForTimeout(250);
    b = await botao(page); t = await page.evaluate(() => document.querySelector('.eqg-sov').innerText);
    testar(`${onde}: "Não é da equipa": mostra que fica fora e continua 0 diferenças`, !b.dis && /não é da equipa: fica fora, não se redistribui/.test(t) && /0 diferenças/.test(t), { b, t: t.slice(0, 300) });
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    v = await porPessoa(page, '2026-12-07');
    testar(`${onde}: os 3,57 € do Simão não vão para ninguém`, Math.round(Object.values(v.por).reduce((a, x) => a + x, 0) * 100) === 25201 - 357 && v.por.Chefe === 0, v.por);
    await page.close();
}

// ---------------------------------------------------- duas semanas (como as folhas 14–20 e 21–27)
{
    const page = await abrir(1280, 900);
    await carregar(page, path.join(tmp, 'folha-2-semanas.csv'));
    await page.evaluate(() => eqGrelhaEscolher(0, 1)); await page.waitForTimeout(300);
    await page.click('#eqg-so'); await page.waitForTimeout(300);
    const b = await botao(page), tabs = await page.evaluate(() => document.querySelectorAll('.eqg-sov table').length);
    testar('2 semanas: uma tabela por semana, 0 diferenças, botão "(2 semanas)"', tabs === 2 && !b.dis && /\(2 semanas\)/.test(b.t), { b, tabs });
    await page.click('#eqx-ok'); await page.waitForTimeout(400);
    const a = await porPessoa(page, '2026-12-07'), c = await porPessoa(page, '2026-12-14');
    testar('2 semanas: cada semana igual à sua folha (252,01 € cada, Mário 38,37 €)', [a, c].every(r => Math.round(Object.values(r.por).reduce((x, y) => x + y, 0) * 100) === 25201 && Math.round(r.por['Mário'] * 100) === 3837), { a: a.por, c: c.por });
    testar('2 semanas: semana seguinte sem folha continua calculada pela app', await page.evaluate(() => !((appState.equipa.tipsCfg['2026-12-21'] || {}).excel)));
    await page.close();
}
// ---------------------------------------------------- as duas folhas do cliente (mesmos números, nomes fictícios): 14–20 dez 321,61 € e 21–27 dez 372,91 €
// Na 21–27 a folha dá 4 cêntimos a mais nos dias (Aurora, Bruno, Celeste, Elsa): "A receber" manda e os acertos ficam marcados.
{
    const F2 = FX('tips-folha-2semanas-teste.csv');
    const page = await abrir(1280, 900);
    await page.evaluate(() => { const e = appState.equipa; e.staff = ['Aurora', 'Bruno', 'Celeste', 'Dário', 'Elsa', 'Fábio', 'Glória', 'Hugo', 'Íris', 'Jorge', 'Kátia', 'Lino', 'Mafalda', 'Nuno', 'Olga', 'Pedro', 'Quitéria', 'Rúben'].map((n, i) => ({ id: 'r' + i, nome: n, area: 'Sala', tipsModo: 'trabalha' })).concat([{ id: 'fx', nome: 'Fixo', area: 'Sala', tipsModo: 'sempre' }]); e.escala = {}; eqSeg = new Date(2026, 11, 14); eqPintar(); });
    await carregar(page, F2);
    await page.evaluate(() => eqGrelhaEscolher(0, 1)); await page.waitForTimeout(300);
    await page.click('#eqg-so'); await page.waitForTimeout(400);
    const pv = await page.evaluate(() => ({ b: document.getElementById('eqx-ok').textContent.trim(), dis: document.getElementById('eqx-ok').disabled, tot: [...document.querySelectorAll('.eqg-sov tr.tot')].map(tr => [...tr.cells].slice(1, 3).map(c => c.textContent).join('=')), aj: (document.getElementById('eqg-aj') || {}).innerText || '', ok: !!document.getElementById('eqg-so-ok') }));
    testar('folhas do cliente: 321,61 € e 372,91 €, folha = app nas duas', pv.tot.join('|') === '321,61 €=321,61 €|372,91 €=372,91 €', pv.tot);
    testar('folhas do cliente: 0 diferenças e pode pôr as 2 semanas', pv.ok && !pv.dis && /\(2 semanas\)/.test(pv.b), pv);
    testar('21–27: 4 acertos de arredondamento (4 cêntimos) marcados, "A receber" manda', /4 acertos de arredondamento \(4 cêntimos\): "A receber" manda/.test(pv.aj) && /Aurora, terça: 10,33 € → 10,32 €/.test(pv.aj) && /Bruno, quarta: 3,97 € → 3,96 €/.test(pv.aj) && /Celeste, sábado: 14,99 € → 14,98 €/.test(pv.aj) && /Elsa, terça: 10,33 € → 10,32 €/.test(pv.aj), pv.aj);
    await page.evaluate(() => document.getElementById('eqg-aj').scrollIntoView({ block: 'center' })); await page.screenshot({ path: '/tmp/p6/so-acertos-computador.png' });
    await page.click('#eqx-ok'); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const o = {}; for (const seg of ['2026-12-14', '2026-12-21']) { const r = eqCalcular(eqData(seg)); o[seg] = { total: Math.round(Object.values(r.res).reduce((a, x) => a + x.total, 0) * 100), rec: Math.round(r.total * 100), au: r.res.r0 && r.res.r0.total, auD: r.res.r0 && r.res.r0.dias, el: r.res.r4 && r.res.r4.total, fx: r.res.fx ? r.res.fx.total : 0, aj: (appState.equipa.tipsCfg[seg].excel || {}).ajustes }; } return o; });
    testar('depois de pôr: 14–20 paga 32161 cêntimos, 21–27 paga 37291 cêntimos, o fixo 0', r['2026-12-14'].total === 32161 && r['2026-12-21'].total === 37291 && r['2026-12-14'].fx === 0 && r['2026-12-21'].fx === 0, r);
    testar('depois de pôr: Aurora 65,53 € (A receber) com terça 10,32 €', r['2026-12-21'].au === 65.53 && r['2026-12-21'].auD[1] === 10.32 && r['2026-12-21'].el === 34.62, r['2026-12-21']);
    testar('os acertos ficam guardados na semana (0 na 14–20, 4 na 21–27)', r['2026-12-14'].aj === 0 && r['2026-12-21'].aj === 4, r);
    await page.evaluate(() => { document.getElementById('ds-toast2').classList.remove('on'); eqSeg = new Date(2026, 11, 21); eqPintar(); }); await page.waitForTimeout(200);
    testar('Tips da 21–27 diz "4 acertos de arredondamento"', await page.evaluate(() => /4 acertos de arredondamento \("A receber" manda\)/.test(document.querySelector('#eq-corpo .eq-xls').textContent)));
    await page.close();
    // mais de 2 cêntimos numa pessoa já não é arredondamento: bloqueia
    const mau = fs.readFileSync(F2, 'utf8').replace(/(;Aurora;;;X;X;0;X;X;)10,33/, '$110,43');
    fs.writeFileSync(path.join(tmp, 'folha-mau.csv'), mau);
    const p2 = await abrir(1280, 900);
    await p2.evaluate(() => { const e = appState.equipa; e.staff = ['Aurora', 'Bruno', 'Celeste', 'Dário', 'Elsa', 'Fábio', 'Glória', 'Hugo', 'Íris', 'Jorge', 'Kátia', 'Lino', 'Mafalda', 'Nuno', 'Olga', 'Pedro', 'Quitéria', 'Rúben'].map((n, i) => ({ id: 'r' + i, nome: n, area: 'Sala', tipsModo: 'trabalha' })); eqPintar(); });
    await carregar(p2, path.join(tmp, 'folha-mau.csv'));
    await p2.evaluate(() => eqGrelhaEscolher(1, 1)); await p2.waitForTimeout(300);
    await p2.click('#eqg-so'); await p2.waitForTimeout(300);
    const m = await p2.evaluate(() => ({ dis: document.getElementById('eqx-ok').disabled, t: (document.querySelector('.eqg-sov .eq-tx-erro') || {}).innerText || '' }));
    testar('11 cêntimos a mais numa pessoa: é diferença e não deixa pôr', m.dis && /Aurora: na folha os dias somam 65,64 € mas "A receber" diz 65,53 €/.test(m.t), m);
    await p2.close();
}
await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
