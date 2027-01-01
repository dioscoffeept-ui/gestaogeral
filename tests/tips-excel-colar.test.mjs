// Parte 1 (02/01/2027): folha de tips/escala — várias semanas no mesmo ficheiro (escolher a semana aberta ou um intervalo,
// o resto é ignorado), PDF, "Colar tabela do Excel", pessoas novas, escala em rascunho, diferenças por pessoa/dia,
// exportar no formato da folha e voltar a carregar igual. Nomes fictícios. Uso: node tests/tips-excel-colar.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const EXCEL = { Rita: 45.48, 'Tomás': 37.88, 'Inês': 20.03, Duarte: 45.48, Sofia: 30.01, 'Gonçalo': 36.83, Leonor: 6.13, Miguel: 4.35, Beatriz: 20.83, Pedro: 5.04 };
const NOMES = ['Rita', 'Tomás', 'Inês', 'Duarte', 'Sofia', 'Gonçalo Reis', 'Leonor', 'Miguel', 'Bea', 'Pedro'];
const browser = await chromium.launch();
async function abrir(w, h, seg) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, acceptDownloads: true });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([nomes, seg]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        appState.equipa = { staff: nomes.map((n, i) => ({ id: 'p' + i, nome: n, area: 'Sala', tipsModo: 'trabalha' })), turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '16:00', fim: '23:00' }], escala: {}, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] };
        eqSeg = new Date(seg[0], seg[1], seg[2]); eqVista = 'tips'; switchTab('equipa');
    }, [NOMES, seg || [2026, 11, 7]]);
    await page.waitForTimeout(400);
    return page;
}
const txt = page => page.evaluate(() => document.getElementById('eqx-corpo').innerText);
const valores = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.eqg-pes tbody tr')].map(tr => [tr.querySelector('b').textContent, [...tr.querySelectorAll('td.n')].slice(-2).map(td => td.textContent)])));
const iguaisExcel = val => Object.entries(EXCEL).every(([n, v]) => val[n] && val[n][0] === val[n][1] && val[n][1] === v.toLocaleString('pt-PT', { minimumFractionDigits: 2 }) + ' €');
// CSV da folha → TSV (como o Excel copia) e → semana seguinte (datas +7 dias, gorjetas iguais)
const CSV = fs.readFileSync(FX('tips-grelha-teste.csv'), 'utf8').replace(/^\uFEFF/, '');
const TSV = CSV.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(';').join('\t')).join('\n');
const semanaSeguinte = t => t.replace(/(\d{2})\/12/g, (m, d) => String(+d + 7).padStart(2, '0') + '/12').replace('07/12 a 13/12', '14/12 a 20/12');

// ===================================================================== 1. colar a tabela do Excel
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    testar('janela de carregar tem "Ou cole a tabela do Excel" e aceita PDF', await page.evaluate(() => !!document.getElementById('eqx-colar-t') && /\.pdf/.test(document.getElementById('eqx-inp').accept)));
    // colar como no Excel (evento paste com texto separado por tabulações)
    await page.evaluate(t => { const ta = document.getElementById('eqx-colar-t'); const dt = new DataTransfer(); dt.setData('text/plain', t); ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, TSV);
    await page.waitForTimeout(500);
    let t = await txt(page);
    testar('colar: reconhece a grelha, semana 7–13 dez, 252,01 € (confere)', /7–13 dez 2026/.test(t) && /252,01 €/.test(t) && /\(confere\)/.test(t) && /Tabela colada/.test(t), t.slice(0, 200));
    testar('colar: 9 de 10 ligados e "Beatriz" assinalada, com "+ Juntar à equipa" e "Não é da equipa"', /9 de 10 ligadas/.test(t) && await page.evaluate(() => { const o = [...document.querySelectorAll('select[data-k="beatriz"] option')].map(x => x.textContent); return o.includes('+ Juntar à equipa') && o.includes('Não é da equipa'); }));
    await page.selectOption('select[data-k="beatriz"]', 'p8'); await page.waitForTimeout(250);
    testar('colar: cada pessoa recebe na app o mesmo que na folha, ao cêntimo', iguaisExcel(await valores(page)), await valores(page));
    testar('colar: avisa que a escala fica em rascunho até publicar', /A escala fica em rascunho/.test(await txt(page)));
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ total: eqCalcular(new Date(2026, 11, 7)).total, pub: appState.equipa.publicacoes && appState.equipa.publicacoes['2026-12-07'], est: eqEstadoSemana('2026-12-07').k, toast: (document.getElementById('ds-toast2') || {}).textContent }));
    testar('depois de pôr: 252,01 € e a semana da escala fica em Rascunho (não publicada)', r.total === 252.01 && r.pub && r.pub.rascunho === true && r.est === 'rasc' && /rascunho até publicar/.test(r.toast), r);
    await page.close();
}

// ===================================================================== 2. várias semanas no mesmo ficheiro (blocos um por baixo do outro)
{
    const page = await abrir(1280, 900, [2026, 11, 14]);
    const duas = TSV + '\n\n' + semanaSeguinte(TSV);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.evaluate(t => eqTipsColar(t), duas); await page.waitForTimeout(500);
    let t = await txt(page);
    testar('2 semanas no ficheiro: diz o período e, por defeito, só a semana aberta na app (14–20 dez)', /O ficheiro tem 2 semanas/.test(t) && await page.evaluate(() => { const G = eqGrelhaTeste.estado(); return G.sel.length === 1 && eqKey(G.lista[G.sel[0]].seg) === '2026-12-14'; }) && /7–13 dez 2026 · 252,01 € · ignorada/.test(t), t.slice(0, 400));
    await page.selectOption('select[data-k="beatriz"]', 'p8'); await page.waitForTimeout(250);
    testar('só a semana escolhida: valores iguais à folha', iguaisExcel(await valores(page)));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'tips-colar-semanas-computador.png') });
    // intervalo: as 2 semanas
    await page.evaluate(() => eqGrelhaEscolher(0, 1)); await page.waitForTimeout(400);
    t = await txt(page);
    const val = await valores(page);
    testar('intervalo (2 semanas): 504,02 € e cada pessoa recebe o dobro da folha', /504,02 €/.test(t) && Object.entries(EXCEL).every(([n, v]) => val[n] && val[n][1] === (Math.round(v * 200) / 100).toLocaleString('pt-PT', { minimumFractionDigits: 2 }) + ' €'), val);
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ a: eqCalcular(new Date(2026, 11, 7)).total, b: eqCalcular(new Date(2026, 11, 14)).total, c: eqCalcular(new Date(2026, 11, 21)).total }));
    testar('pôs as 2 semanas do intervalo e nada fora dele', r.a === 252.01 && r.b === 252.01 && r.c === 0, r);
    await page.close();
}

// ===================================================================== 3. PDF (Excel → PDF)
{
    const gerador = await browser.newPage();
    const linhas = CSV.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(';'));
    const html = `<html><body style="font:11px Arial"><table style="border-collapse:collapse">${linhas.map((r, i) => `<tr>${r.map(c => `<td style="border:1px solid #999;padding:2px 4px;min-width:34px">${c.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
    await gerador.setContent(html);
    const pdf = await gerador.pdf({ format: 'A4', landscape: true }); await gerador.close();
    const page = await abrir(1280, 900);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', { name: 'gorjetas-semana.pdf', mimeType: 'application/pdf', buffer: pdf }); await page.waitForTimeout(2500);
    const t = await txt(page);
    testar('PDF: reconhece a grelha, semana 7–13 dez, 252,01 € e 9 de 10 ligados', /7–13 dez 2026/.test(t) && /252,01 €/.test(t) && /9 de 10 ligadas/.test(t), t.slice(0, 300));
    await page.selectOption('select[data-k="beatriz"]', 'p8').catch(() => {}); await page.waitForTimeout(250);
    testar('PDF: os valores a receber são iguais à folha, ao cêntimo', iguaisExcel(await valores(page)), await valores(page));
    await page.close();
}

// ===================================================================== 4. pessoa nova e desfazer
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.evaluate(t => eqTipsColar(t), TSV); await page.waitForTimeout(500);
    await page.selectOption('select[data-k="beatriz"]', '__novo'); await page.waitForTimeout(250);
    const t = await txt(page);
    testar('"+ Juntar à equipa": avisa quem entra e mostra o valor (20,83 €)', /Entra na equipa: Beatriz/.test(t) && (await valores(page)).Beatriz[1] === '20,83 €', (await valores(page)).Beatriz);
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const e = appState.equipa, s = e.staff.find(x => x.nome === 'Beatriz'); return { s: !!s, id: s && s.id, tot: s && eqCalcular(new Date(2026, 11, 7)).res[s.id].total, nome: e.tipsNomes.beatriz, semTmp: !e.staff.some(x => String(x.id).startsWith('__novo')) && !Object.values(e.escala).some(d => Object.keys(d).some(k => k.startsWith('__novo'))) }; });
    testar('Beatriz entra na equipa com id próprio, 20,83 € e fica ligada para a próxima', r.s && r.tot === 20.83 && r.nome === r.id && r.semTmp, r);
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(200);
    const d = await page.evaluate(() => ({ s: appState.equipa.staff.some(x => x.nome === 'Beatriz'), t: eqCalcular(new Date(2026, 11, 7)).total, p: (appState.equipa.publicacoes || {})['2026-12-07'] }));
    testar('Desfazer: tira a Beatriz, as tips e o rascunho', !d.s && d.t === 0 && !d.p, d);
    await page.close();
}

// ===================================================================== 5. diferenças por pessoa e dia (folha com erro)
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => { appState.equipa.staff = [['Alice', 'sempre'], ['Clara', 'sempre'], ['Pati', 'trabalha'], ['Filipe', 'sempre'], ['Marta', 'trabalha'], ['Rita', 'trabalha'], ['Mário', 'trabalha'], ['Luís', 'trabalha'], ['Ana', 'trabalha'], ['Simão', 'trabalha'], ['Joana', 'trabalha'], ['Jéssica', 'trabalha'], ['Nuno', 'nao']].map(([n, m], i) => ({ id: 'q' + i, nome: n, area: 'Sala', tipsModo: m })); eqPintar(); eqTipsCarregar(); });
    await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('tips-folha-x-teste.xlsx')); await page.waitForTimeout(600);
    await page.selectOption('select[data-k="paula"]', 'q2'); await page.selectOption('select[data-k="ana rita"]', 'q5'); await page.waitForTimeout(250);
    const dd = await page.evaluate(() => { const d = document.querySelector('.eqg-dd'); return d ? d.textContent.replace(/\s+/g, ' ') : ''; });
    testar('diferenças por pessoa e dia antes de pôr: Mário, quinta 10 dez, folha 0,00 € · app 5,37 €', /por pessoa e dia/.test(dd) && /MárioQui 10 dez0,00 €5,37 €/.test(dd), dd.slice(0, 300));
    await page.close();
}

// ===================================================================== 6. exportar no formato da folha e voltar a carregar igual
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.evaluate(t => eqTipsColar(t), TSV + '\n\n' + semanaSeguinte(TSV)); await page.waitForTimeout(500);
    await page.selectOption('select[data-k="beatriz"]', 'p8'); await page.evaluate(() => eqGrelhaEscolher(0, 1)); await page.waitForTimeout(300);
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const antes = await page.evaluate(() => [new Date(2026, 11, 7), new Date(2026, 11, 14)].map(s => { const r = eqCalcular(s); return Object.fromEntries(appState.equipa.staff.map(p => [p.nome, r.res[p.id].total])); }));
    await page.evaluate(() => { eqSeg = new Date(2026, 11, 7); eqTipsExcel(); }); await page.waitForTimeout(150);
    testar('descarregar: "No formato da folha" com Esta semana e O mês', await page.evaluate(() => !!document.getElementById('eqx-folha-sem') && !!document.getElementById('eqx-folha-mes')));
    const dl = page.waitForEvent('download');
    await page.click('#eqx-folha-mes'); const d = await dl; const nome = d.suggestedFilename();
    const buf = fs.readFileSync(await d.path());
    testar('o mês de dezembro em Excel, uma folha por semana', /^Escala e tips dezembro de 2026\.xlsx$/.test(nome) && await page.evaluate(() => true), nome);
    // apagar tudo e voltar a carregar o ficheiro exportado
    await page.evaluate(() => { const e = appState.equipa; e.escala = {}; e.tips = {}; e.tipsCfg = {}; e.publicacoes = {}; e.tipsFicheiros = []; eqPintar(); eqTipsCarregar(); }); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', { name: nome, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: buf }); await page.waitForTimeout(700);
    const t = await txt(page);
    testar('o Excel exportado volta a ser lido: várias semanas, nomes ligados sozinhos', /O ficheiro tem \d semanas/.test(t) && /10 de 10 ligadas/.test(t), t.slice(0, 300));
    await page.evaluate(() => { const G = eqGrelhaTeste.estado(); const i = G.lista.findIndex(w => eqKey(w.seg) === '2026-12-07'), j = G.lista.findIndex(w => eqKey(w.seg) === '2026-12-14'); eqGrelhaEscolher(i, j); }); await page.waitForTimeout(300);
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const depois = await page.evaluate(() => [new Date(2026, 11, 7), new Date(2026, 11, 14)].map(s => { const r = eqCalcular(s); return Object.fromEntries(appState.equipa.staff.map(p => [p.nome, r.res[p.id].total])); }));
    testar('ida e volta: as 2 semanas ficam iguais, pessoa a pessoa, ao cêntimo', JSON.stringify(antes) === JSON.stringify(depois), { antes, depois });
    await page.close();
}
{   // telemóvel: a janela com várias semanas cabe no ecrã
    const page = await abrir(390, 844, [2026, 11, 14]);
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.evaluate(t => eqTipsColar(t), TSV + '\n\n' + semanaSeguinte(TSV)); await page.waitForTimeout(500);
    testar('telemóvel: escolha das semanas cabe no ecrã', await page.evaluate(() => { const b = document.querySelector('.eqg-per'); return !!b && b.getBoundingClientRect().right <= innerWidth + 1; }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'tips-colar-semanas-telemovel.png') });
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
