// Correção da etapa 1 (27/12/2026): carregar a folha de gorjetas em grelha (estilo Beach Pizza):
// pessoas nas linhas, dias × Almoço/Jantar com X, linha "Gorjeta" e coluna "Total a receber".
// Ficheiro de teste: tests/fixtures/tips-grelha-teste.xlsx/.csv (CÓPIA DE TESTE, nomes fictícios,
// gorjetas da semana 7–13 dez: 252,01 €). Uso: node tests/tips-grelha.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const EXCEL = { Rita: 45.48, 'Tomás': 37.88, 'Inês': 20.03, Duarte: 45.48, Sofia: 30.01, 'Gonçalo': 36.83, Leonor: 6.13, Miguel: 4.35, Beatriz: 20.83, Pedro: 5.04 };
const NOMES = ['Rita', 'Tomás', 'Inês', 'Duarte', 'Sofia', 'Gonçalo Reis', 'Leonor', 'Miguel', 'Bea', 'Pedro'];
const browser = await chromium.launch();
async function abrir(w, h) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(nomes => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.equipa = { staff: nomes.map((n, i) => ({ id: 'p' + i, nome: n, area: 'Sala', tipsModo: 'trabalha' })), turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '16:00', fim: '23:00' }], escala: {}, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] };
        eqSeg = new Date(2026, 11, 21); eqVista = 'tips'; switchTab('equipa');
    }, NOMES);
    await page.waitForTimeout(400);
    return page;
}
const carregar = async (page, f) => { await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(100); await page.setInputFiles('#eqx-inp', FX(f)); await page.waitForTimeout(500); };
const txt = page => page.evaluate(() => document.getElementById('eqx-corpo').innerText);
const botao = page => page.evaluate(() => ({ t: document.getElementById('eqx-ok').textContent, dis: document.getElementById('eqx-ok').disabled }));

for (const [w, h, ficheiro] of [[1280, 900, 'tips-grelha-teste.xlsx'], [390, 844, 'tips-grelha-teste.csv']]) {
    const page = await abrir(w, h), tipo = ficheiro.endsWith('xlsx') ? 'XLSX' : 'CSV';
    await carregar(page, ficheiro);
    let t = await txt(page);
    testar(`${tipo}: reconhece a grelha e a semana 7–13 dez 2026`, /7–13 dez 2026/.test(t) && /folha com X por turno/.test(t), t.slice(0, 200));
    testar(`${tipo}: total das gorjetas 252,01 € e confere com o total do Excel`, /252,01 €/.test(t) && /\(confere\)/.test(t));
    testar(`${tipo}: 9 de 10 nomes ligados sozinhos ("Gonçalo" → "Gonçalo Reis")`, /9 de 10 ligadas/.test(t) && await page.evaluate(() => eqGrelhaTeste.estado().lig['goncalo'] === 'p5'), t.slice(0, 300));
    testar(`${tipo}: "Beatriz" sem correspondência fica assinalada e o botão pede para ligar`, /1 nome não tem correspondência/.test(t) && (await botao(page)).dis);
    await page.selectOption('select[data-k="beatriz"]', 'p8'); await page.waitForTimeout(200);
    t = await txt(page);
    const val = await page.evaluate(() => { const G = eqGrelhaTeste.estado(); return Object.fromEntries([...document.querySelectorAll('.eqg-pes tbody tr')].map(tr => [tr.querySelector('b').textContent, [...tr.querySelectorAll('td.n')].slice(-2).map(td => td.textContent)])); });
    const iguais = Object.entries(EXCEL).every(([n, v]) => val[n] && val[n][0] === val[n][1] && val[n][1] === v.toLocaleString('pt-PT', { minimumFractionDigits: 2 }) + ' €');
    testar(`${tipo}: modo igual por turno: cada pessoa recebe na app o mesmo que no Excel, ao cêntimo`, iguais && /Os 10 valores a receber são iguais ao Excel/.test(t), val);
    testar(`${tipo}: liga sozinho "arredondar como no Excel" (sem isso a app daria cêntimos diferentes)`, await page.evaluate(() => document.getElementById('eqg-xl').checked));
    testar(`${tipo}: diz o que muda (12 gorjetas novas, 38 dias novos na escala)`, /12 novas · 0 iguais · 0 diferentes/.test(t) && /38 dias novos/.test(t), t.match(/\d+ novas.*|\d+ dias novos.*/g));
    await page.screenshot({ path: `/tmp/work/grelha-${w < 500 ? 'telemovel' : 'computador'}.png`, fullPage: false });
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const r = eqCalcular(eqSeg); const e = appState.equipa; return { total: r.total, por: Object.fromEntries(e.staff.map(s => [s.nome, r.res[s.id].total])), modo: eqTipsCfg('2026-12-07').modo, xl: eqTipsCfg('2026-12-07').arred, out: eqTipsCfg('2026-12-14').arred, nomes: e.tipsNomes, fich: (e.tipsFicheiros || []).length, seg: eqKey(eqSeg), d8: e.tips['2026-12-08'] }; });
    testar(`${tipo}: depois de pôr: semana 7–13 dez com 252,01 € recebidos por turno`, r.total === 252.01 && r.modo === 'turno' && r.xl === 'excel' && r.seg === '2026-12-07' && r.d8.t.alm === 15.35 && r.d8.t.jan === 18.1, r);
    testar(`${tipo}: valores da Equipa → Tips iguais ao Excel`, Object.entries(EXCEL).every(([n, v]) => r.por[n === 'Gonçalo' ? 'Gonçalo Reis' : n === 'Beatriz' ? 'Bea' : n] === v), r.por);
    testar(`${tipo}: as outras semanas continuam com o arredondamento de sempre`, r.out === '', r.out);
    testar(`${tipo}: a ligação "Beatriz" → Bea fica guardada`, r.nomes.beatriz === 'p8' && r.fich === 1, r.nomes);
    if (tipo === 'XLSX') await page.screenshot({ path: '/tmp/work/grelha-depois-computador.png' });
    // repetir o mesmo ficheiro
    await carregar(page, ficheiro);
    t = await txt(page); const b = await botao(page);
    testar(`${tipo}: mesmo ficheiro outra vez: avisa, liga a Beatriz sozinha e não soma nada`, /já foi carregado/.test(t) && /10 de 10 ligadas/.test(t) && b.dis && /igual/.test(b.t), { b, t: t.slice(0, 300) });
    await page.evaluate(() => dsModalFechar('eq-tx'));
    // desfazer
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(100);
    await page.evaluate(() => { const e = appState.equipa; e.tips['2026-12-08'].t.alm = 99; e.escala['2026-12-08'].p0 = { t: ['alm'] }; e.escala['2026-12-07'] = { p1: { t: ['alm'] } }; });
    await page.setInputFiles('#eqx-inp', FX(ficheiro)); await page.waitForTimeout(500);
    t = await txt(page);
    testar(`${tipo}: valores mudados à mão aparecem como diferentes (1 gorjeta, 1 dia) e 1 dia a trabalhar sem X`, /1 diferentes do que está/.test(t) && /1 diferentes · 1 a trabalhar na app sem X/.test(t), t.match(/\d+ novas.*|\d+ dias novos.*/g));
    testar(`${tipo}: por defeito não substitui (nada para pôr)`, (await botao(page)).dis);
    await page.check('#eqg-subst'); await page.waitForTimeout(150);
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    let e = await page.evaluate(() => { const e = appState.equipa; return { a: e.tips['2026-12-08'].t.alm, c: e.escala['2026-12-08'].p0, f: e.escala['2026-12-07'].p1 }; });
    testar(`${tipo}: "Substituir" repõe o Excel (15,35 €, Almoço+Jantar, folga sem X)`, e.a === 15.35 && JSON.stringify(e.c) === '{"t":["alm","jan"]}' && e.f.folga === true, e);
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(200);
    e = await page.evaluate(() => { const e = appState.equipa; return { a: e.tips['2026-12-08'].t.alm, c: e.escala['2026-12-08'].p0, f: e.escala['2026-12-07'].p1 }; });
    testar(`${tipo}: Desfazer volta ao que estava (99 €, só Almoço, a trabalhar)`, e.a === 99 && JSON.stringify(e.c) === '{"t":["alm"]}' && JSON.stringify(e.f) === '{"t":["alm"]}', e);
    await page.close();
}
// ===================================================================== a folha real (forma igual à da Beach Pizza, nomes fictícios)
// 3 colunas por dia (Almoço | Jantar | Gorjeta), "SEGUNDA-FEIRA", "7-dez.", "A RECEBER" → "Gorjeta"; a folha tem um erro:
// o Mário (Marcos na folha original) tem X no Almoço e no Jantar de quinta mas recebe 0,00 € nesse dia.
const FOLHA = { Alice: 41.96, Clara: 41.96, Filipe: 41.96, Paula: 20.4, 'Mário': 33.02, Marta: 16.15, 'Luís': 9.45, 'Ana Rita': 3.11, Ana: 21.46, Joana: 4.72, 'jéssica': 8.9, 'Simão': 3.57 };
const EQUIPA2 = [['Alice', 'sempre'], ['Clara', 'sempre'], ['Pati', 'trabalha'], ['Filipe', 'sempre'], ['Marta', 'trabalha'], ['Rita', 'trabalha'], ['Mário', 'trabalha'], ['Luís', 'trabalha'], ['Ana', 'trabalha'], ['Simão', 'trabalha'], ['Joana', 'trabalha'], ['Jéssica', 'trabalha'], ['Nuno', 'nao']];
for (const [w, h, ficheiro] of [[1280, 900, 'tips-folha-x-teste.xlsx'], [390, 844, 'tips-folha-x-teste.csv']]) {
    const page = await abrir(w, h), tipo = 'folha ' + (ficheiro.endsWith('xlsx') ? 'XLSX' : 'CSV');
    await page.evaluate(st => { appState.equipa.staff = st.map(([n, m], i) => ({ id: 'q' + i, nome: n, area: 'Sala', tipsModo: m })); eqPintar(); }, EQUIPA2);
    await carregar(page, ficheiro);
    let t = await txt(page);
    testar(`${tipo}: semana 7–13 dez (datas "7-dez.") e 252,01 € que conferem com "A RECEBER"`, /7–13 dez 2026/.test(t) && /252,01 €/.test(t) && /\(confere\)/.test(t), t.slice(0, 260));
    testar(`${tipo}: avisa o erro da folha: Mário com X na quinta e 0,00 €`, /Mário tem X no Almoço e no Jantar de quinta mas a folha dá-lhe 0,00 €/.test(t));
    testar(`${tipo}: avisa que a folha só dá 246,66 € (faltam 5,35 €)`, /A folha dá 246,66 € às pessoas mas as gorjetas somam 252,01 € \(faltam 5,35 €\)/.test(t));
    testar(`${tipo}: 10 de 12 nomes ligados sozinhos; "Ana Rita" não é ligada à Ana`, /10 de 12 ligadas/.test(t) && await page.evaluate(() => { const l = eqGrelhaTeste.estado().lig; return l['ana rita'] === '' && l['ana'] === 'q8' && l['jessica'] === 'q11'; }), t.slice(0, 260));
    await page.selectOption('select[data-k="paula"]', 'q2'); await page.waitForTimeout(150);
    await page.selectOption('select[data-k="ana rita"]', 'q5'); await page.waitForTimeout(200);
    t = await txt(page);
    const val = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.eqg-pes tbody tr')].map(tr => [tr.querySelector('b').textContent, [...tr.querySelectorAll('td.n')].slice(-2).map(td => td.textContent)])));
    const f = v => v.toLocaleString('pt-PT', { minimumFractionDigits: 2 }) + ' €';
    const onze = Object.entries(FOLHA).filter(([n]) => n !== 'Mário').every(([n, v]) => val[n] && val[n][0] === f(v) && val[n][1] === f(v));
    testar(`${tipo}: igual por turno: as 11 pessoas sem erro na folha recebem na app o mesmo que na folha, ao cêntimo`, onze, val);
    testar(`${tipo}: Mário: folha 33,02 €, app 38,39 € (os 5,37 € da quinta que a folha se esqueceu)`, val['Mário'] && val['Mário'][0] === '33,02 €' && val['Mário'][1] === '38,39 €', val['Mário']);
    testar(`${tipo}: diz quem é diferente e manda ver o aviso`, /1 de 12 valores a receber é diferente do Excel: Mário/.test(t));
    testar(`${tipo}: diz que o arredondamento da folha paga 252,03 € para 252,01 € recebidos`, /paga-se 252,03 € para 252,01 € recebidos \(\+0,02 €\)/.test(t), t.match(/paga-se.*/));
    if (w < 500) await page.screenshot({ path: '/tmp/work/folha-telemovel.png' }); else await page.screenshot({ path: '/tmp/work/folha-computador.png' });
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const r = eqCalcular(eqSeg); return { total: r.total, ma: r.res.q6.total, al: r.res.q0.total, seg: eqKey(eqSeg) }; });
    testar(`${tipo}: depois de pôr: 252,01 € recebidos, Alice 41,96 €, Mário 38,39 €`, r.total === 252.01 && r.al === 41.96 && r.ma === 38.39 && r.seg === '2026-12-07', r);
    await page.close();
}
// o leitor normal (SumUp) continua a funcionar
{
    const page = await abrir(1280, 900);
    await carregar(page, 'tips-sumup-teste.csv');
    testar('SumUp CSV continua a ir pelo leitor normal', /coluna Gorjeta/.test(await txt(page)) && /14,50/.test(await txt(page)));
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
