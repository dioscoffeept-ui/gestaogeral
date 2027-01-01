// Tips com os gestos da escala nova (01/01/2027): menu pequeno (botão direito / segurar) em células, pessoas, dias e valores;
// segurar e arrastar move presença ou valor (troca se ocupado) com Desfazer; com um modo escolhido, arrastar rápido preenche;
// totais ao vivo; Excel importado/exportado bate com a app e o erro da folha continua avisado.
// Equipa inventada (sem dados reais). Uso: node tests/tips-gestos.test.mjs   (CAPTURAS=pasta para guardar capturas)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const KS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
function EQ() {
    const st = ['Ana', 'Bruno', 'Carla', 'Diogo', 'Eva'].map((n, i) => ({ id: 'p' + i, nome: n, area: 'Sala', tipsModo: i === 0 ? 'sempre' : 'trabalha' }));
    const esc = {}; KS.forEach((k, d) => { esc[k] = {}; st.forEach((s, i) => { esc[k][s.id] = (d + i) % 3 ? { t: [i % 2 ? 'jan' : 'alm'] } : { folga: true }; }); });
    const tips = {}; KS.forEach((k, d) => { tips[k] = { t: { alm: 20 + d, jan: 30 + d * 1.5 } }; });
    return { staff: st, turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '18:00', fim: '23:00' }], escala: esc, tips, tipsSemana: {}, tipsCfg: {}, docs: [] };
}
async function abrir(w, h, o = {}) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, acceptDownloads: true });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([eq, perm, seg]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; if (perm) dsPerm = perm;
        appState.equipa = eq; eqSeg = new Date(seg[0], seg[1], seg[2]); eqVista = 'tips'; switchTab('equipa');
    }, [o.eq || EQ(), o.perm || null, o.seg || [2027, 0, 4]]);
    await page.waitForTimeout(400);
    return page;
}
const cel = (page, k, s) => page.evaluate(([k, s]) => JSON.parse(JSON.stringify((appState.equipa.escala[k] || {})[s] || null)), [k, s]);
const tip = (page, k, t) => page.evaluate(([k, t]) => ((appState.equipa.tips[k] || {}).t || {})[t] || 0, [k, t]);
const B = (k, s) => `#eq-corpo td.v > button[data-k="${k}"][data-s="${s}"]`;
const V = (k, t) => `#eq-corpo td.in[data-k="${k}"][data-tipo="t"][data-tid="${t}"]`;
const menu = page => page.evaluate(() => { const m = document.getElementById('eq3-ctx'); return m ? [...m.querySelectorAll('button')].map(b => b.textContent.trim()) : null; });
const toast = page => page.evaluate(() => (document.getElementById('ds-toast2') || {}).textContent || '');
const desfazer = async page => { await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(150); };
const totais = page => page.evaluate(() => { const r = eqCalcular(eqSeg); return { total: r.total, soma: Math.round(Object.values(r.res).reduce((a, x) => a + x.total, 0) * 100) / 100, por: Object.fromEntries(Object.entries(r.res).map(([k, v]) => [k, v.total])) }; });
const ecra = page => page.evaluate(() => { const tf = [...document.querySelectorAll('#eq-corpo table.eq-t tfoot tr')].pop(); const rec = Object.fromEntries([...document.querySelectorAll('#eq-corpo td.v > button[data-k]')].map(b => [b.dataset.s, b.closest('tr').querySelector('td.rec').textContent.trim()])); return { total: tf ? tf.lastElementChild.textContent.trim() : '', rec }; });
const eur = v => v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
async function segurarArrastar(page, de, para, espera = 450) {
    await page.locator(de).scrollIntoViewIfNeeded();
    const a = await page.locator(de).boundingBox(), b = await page.locator(para).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.waitForTimeout(espera);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(200);
}
async function arrastarPor(page, sels) {
    await page.locator(sels[0]).scrollIntoViewIfNeeded();
    const bs = []; for (const s of sels) bs.push(await page.locator(s).boundingBox());
    await page.mouse.move(bs[0].x + bs[0].width / 2, bs[0].y + bs[0].height / 2); await page.mouse.down();
    for (const b of bs.slice(1)) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.mouse.up(); await page.waitForTimeout(200);
}

// ===================================================================== computador
{
    const page = await abrir(1280, 900);
    const antes = await page.evaluate(() => JSON.stringify(appState.equipa));
    testar('abrir as Tips e ver não muda os dados', await page.evaluate(() => JSON.stringify(appState.equipa)) === antes);
    testar('barra "Marcar quem trabalhou" com Almoço, Jantar, Folga e Férias', await page.evaluate(() => [...document.querySelectorAll('#tg-modos button')].map(b => b.textContent).join('|')) === 'Almoço|Jantar|Folga|Férias');

    // ---------- menu pequeno na célula
    await page.click(B(KS[1], 'p1'), { button: 'right' }); await page.waitForTimeout(150);
    let m = await menu(page);
    testar('botão direito numa célula: menu pequeno com Alterar valor, Trocar pessoa, Mudar dia/turno, Marcar fora da equipa, Limpar, Configurações avançadas',
        JSON.stringify(m) === JSON.stringify(['Alterar valor', 'Trocar pessoa', 'Mudar dia/turno', 'Marcar fora da equipa', 'Limpar', 'Configurações avançadas']), m);
    testar('o menu é pequeno (não é a janela grande do dia)', await page.evaluate(() => { const r = document.getElementById('eq3-ctx').getBoundingClientRect(); return r.width <= 290 && r.height < 420 && !document.getElementById('eq-cel')?.classList.contains('on'); }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'tips-menu-computador.png') });
    // alterar valor
    await page.click('#eq3-ctx button[data-a="valor"]'); await page.waitForTimeout(80);
    await page.fill('#eq3-ctx input[data-tid="alm"]', '41,00'); await page.click('#eq3-ctx button[data-a="valor-ok"]'); await page.waitForTimeout(200);
    let t = await totais(page), e = await ecra(page);
    testar('Alterar valor grava o Almoço de terça (41,00 €) e os totais mudam logo', (await tip(page, KS[1], 'alm')) === 41 && t.total === 422.5 && e.total === eur(422.5), { t, e });
    testar('totais: soma por pessoa = total da semana (ao cêntimo)', t.soma === t.total && Object.entries(t.por).every(([id, v]) => e.rec[id] === eur(v)), { t, e });
    await desfazer(page);
    testar('Desfazer repõe 21,00 €', (await tip(page, KS[1], 'alm')) === 21);
    // trocar pessoa (Bruno terça Jan ↔ Carla terça folga)
    const bT = await cel(page, KS[1], 'p1'), cT = await cel(page, KS[1], 'p2');
    await page.click(B(KS[1], 'p1'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="pessoa"]'); await page.click('#eq3-ctx button[data-a="pessoa-ok"][data-s="p2"]'); await page.waitForTimeout(200);
    testar('Trocar pessoa: Bruno e Carla trocam a terça (sem duplicar)', JSON.stringify(await cel(page, KS[1], 'p2')) === JSON.stringify(bT) && JSON.stringify(await cel(page, KS[1], 'p1')) === JSON.stringify(cT));
    testar('aviso com Desfazer à vista', /Trocado/.test(await toast(page)) && await page.evaluate(() => !!document.querySelector('#ds-toast2.desf .desf-b')));
    await desfazer(page);
    testar('Desfazer: voltam como estavam', JSON.stringify(await cel(page, KS[1], 'p1')) === JSON.stringify(bT) && JSON.stringify(await cel(page, KS[1], 'p2')) === JSON.stringify(cT));
    // mudar turno e mudar dia
    await page.click(B(KS[1], 'p1'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="dia"]'); await page.click('#eq3-ctx button[data-a="turno-ok"][data-t="alm"]'); await page.waitForTimeout(200);
    testar('Mudar dia/turno: Bruno passa para o Almoço de terça', JSON.stringify(await cel(page, KS[1], 'p1')) === '{"t":["alm"]}');
    await desfazer(page);
    const dom = await cel(page, KS[6], 'p1');
    await page.click(B(KS[1], 'p1'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="dia"]'); await page.click(`#eq3-ctx button[data-a="dia-ok"][data-k="${KS[6]}"]`); await page.waitForTimeout(200);
    testar('Mudar dia/turno: terça do Bruno passa para domingo (ocupado → troca)', JSON.stringify(await cel(page, KS[6], 'p1')) === JSON.stringify(bT) && JSON.stringify(await cel(page, KS[1], 'p1')) === JSON.stringify(dom));
    await desfazer(page);
    // marcar fora da equipa
    await page.click(B(KS[2], 'p3'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="fora"]'); await page.waitForTimeout(200);
    t = await totais(page);
    testar('Marcar fora da equipa: Diogo deixa de receber e sai da tabela; total recebido continua dividido', await page.evaluate(() => appState.equipa.staff[3].tipsModo === 'nao' && !document.querySelector('#eq-corpo td.v > button[data-s="p3"]')) && t.soma === t.total && t.total === 402.5, t);
    await desfazer(page);
    testar('Desfazer: Diogo volta à equipa das tips', await page.evaluate(() => appState.equipa.staff[3].tipsModo === 'trabalha'));
    // limpar
    await page.click(B(KS[2], 'p3'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="limpar"]'); await page.waitForTimeout(200);
    testar('Limpar: o dia fica vazio', (await cel(page, KS[2], 'p3')) === null);
    await desfazer(page);
    await page.click(B(KS[2], 'p3'), { button: 'right' }); await page.click('#eq3-ctx button[data-a="avancado"]'); await page.waitForTimeout(250);
    testar('Configurações avançadas abre a janela completa do dia', await page.evaluate(() => document.getElementById('eq-cel')?.classList.contains('on') && !document.getElementById('eq3-ctx')));
    await page.evaluate(() => dsModalFechar('eq-cel')); await page.waitForTimeout(120);
    // menus de pessoa, dia e valor
    await page.click('#eq-corpo .tg-nm-b[data-p="p2"]', { button: 'right' }); await page.waitForTimeout(120); m = await menu(page);
    testar('botão direito no nome: Trocar pessoa, Recebe todos os dias, Marcar fora da equipa, Limpar a semana, Configurações avançadas', !!m && ['Trocar pessoa', 'Recebe todos os dias', 'Marcar fora da equipa', 'Limpar a semana', 'Configurações avançadas'].every(x => m.includes(x)), m);
    await page.keyboard.press('Escape');
    const tabela = await page.evaluate(() => [...document.querySelectorAll('#eq-corpo table.eq-t')].findIndex(t => t.querySelector('td.v')));
    await page.click(`#eq-corpo table.eq-t >> nth=${tabela} >> th.tg-dia >> nth=2`, { button: 'right' }); await page.waitForTimeout(120); m = await menu(page);
    testar('botão direito no dia: Alterar valor, Mudar dia, Limpar, Configurações avançadas', !!m && ['Alterar valor', 'Mudar dia', 'Limpar', 'Configurações avançadas'].every(x => m.includes(x)), m);
    await page.click('#eq3-ctx button[data-a="dia"]'); await page.click(`#eq3-ctx button[data-a="dia-ok"][data-k="${KS[3]}"]`); await page.waitForTimeout(200);
    testar('Mudar dia (tips do dia): quarta ↔ quinta trocam os valores', (await tip(page, KS[2], 'alm')) === 23 && (await tip(page, KS[3], 'alm')) === 22);
    await desfazer(page);
    await page.click(V(KS[0], 'jan'), { button: 'right' }); await page.waitForTimeout(120); m = await menu(page);
    testar('botão direito num valor: Alterar valor, Mudar dia/turno, Limpar, Configurações avançadas', !!m && ['Alterar valor', 'Mudar dia/turno', 'Limpar', 'Configurações avançadas'].every(x => m.includes(x)), m);
    await page.click('#eq3-ctx button[data-a="dia"]'); await page.click(`#eq3-ctx button[data-a="mv"][data-t="alm"][data-k="${KS[0]}"]`); await page.waitForTimeout(200);
    testar('Mudar turno de um valor: 30,00 € do Jantar ↔ 20,00 € do Almoço de segunda', (await tip(page, KS[0], 'alm')) === 30 && (await tip(page, KS[0], 'jan')) === 20);
    await desfazer(page);

    // ---------- segurar e arrastar: presença
    await page.evaluate(k => { delete appState.equipa.escala[k].p4; eqPintar(); }, KS[5]);
    const e4 = await cel(page, KS[4], 'p4');
    await segurarArrastar(page, B(KS[4], 'p4'), B(KS[5], 'p4'));
    testar('segurar e arrastar Eva de sexta para sábado (vazio): muda, não duplica', (await cel(page, KS[4], 'p4')) === null && JSON.stringify(await cel(page, KS[5], 'p4')) === JSON.stringify(e4));
    testar('Desfazer à vista depois de mover', /Passado para Eva/.test(await toast(page)) && await page.evaluate(() => !!document.querySelector('#ds-toast2 .desf-b')));
    await desfazer(page);
    testar('Desfazer: Eva volta para sexta', JSON.stringify(await cel(page, KS[4], 'p4')) === JSON.stringify(e4) && (await cel(page, KS[5], 'p4')) === null);
    const b0 = await cel(page, KS[0], 'p1'), c0 = await cel(page, KS[0], 'p2');
    await segurarArrastar(page, B(KS[0], 'p1'), B(KS[0], 'p2'));
    testar('arrastar para um dia ocupado (Bruno → Carla, segunda): trocam', JSON.stringify(await cel(page, KS[0], 'p2')) === JSON.stringify(b0) && JSON.stringify(await cel(page, KS[0], 'p1')) === JSON.stringify(c0));
    t = await totais(page); e = await ecra(page);
    testar('depois de mover: totais recalculados batem (pessoas = semana, ecrã = cálculo)', t.soma === t.total && e.total === eur(t.total) && Object.entries(t.por).every(([id, v]) => e.rec[id] === eur(v)), { t, e });
    await desfazer(page);

    // ---------- segurar e arrastar: valor
    await segurarArrastar(page, V(KS[0], 'alm'), V(KS[1], 'alm'));
    testar('segurar e arrastar o valor 20,00 € de segunda para terça (ocupado → troca)', (await tip(page, KS[0], 'alm')) === 21 && (await tip(page, KS[1], 'alm')) === 20);
    testar('Desfazer à vista depois de mover o valor', /Trocado: 20,00 €/.test(await toast(page)));
    await desfazer(page);
    await page.evaluate(k => { delete appState.equipa.tips[k].t.jan; eqPintar(); }, KS[6]);
    await segurarArrastar(page, V(KS[5], 'jan'), V(KS[6], 'jan'));
    testar('valor para campo vazio: passa e não fica duplicado', (await tip(page, KS[5], 'jan')) === 0 && (await tip(page, KS[6], 'jan')) === 37.5);
    await desfazer(page);
    testar('um toque no valor continua a deixar escrever', await (async () => { await page.click(V(KS[2], 'alm') + ' input'); return page.evaluate(() => document.activeElement && document.activeElement.closest('td.in') !== null); })());

    // ---------- ao vivo: escrever muda os totais antes de sair do campo
    const base = (await totais(page)).total, q22 = await tip(page, KS[2], 'alm');
    await page.fill(V(KS[2], 'alm') + ' input', '100');
    e = await ecra(page);
    const esperado = Math.round((base - q22 + 100) * 100) / 100;
    testar(`ao vivo: escrever 100 na quarta muda logo o total da semana (${eur(base)} → ${eur(esperado)}) sem gravar ainda`, e.total === eur(esperado) && (await tip(page, KS[2], 'alm')) === q22, { e, base, esperado });
    await page.keyboard.press('Tab'); await page.waitForTimeout(200);
    testar('ao sair do campo fica gravado', (await tip(page, KS[2], 'alm')) === 100);
    await page.evaluate(k => { appState.equipa.tips[k].t.alm = 22; eqPintar(); }, KS[2]);

    // ---------- modo escolhido: arrastar rápido preenche; segurar continua a mover
    await page.evaluate(() => { const e = appState.equipa; ['2027-01-08', '2027-01-09', '2027-01-10'].forEach(k => delete e.escala[k].p3); eqPintar(); });
    await page.click('#tg-modos button[data-m="jan"]'); await page.waitForTimeout(100);
    await arrastarPor(page, [B(KS[4], 'p3'), B(KS[5], 'p3'), B(KS[6], 'p3')]);
    testar('com "Jantar" escolhido, arrastar rápido preenche sexta, sábado e domingo', (await Promise.all([4, 5, 6].map(d => cel(page, KS[d], 'p3')))).every(c => JSON.stringify(c) === '{"t":["jan"]}'));
    testar('aviso "Jantar em 3 dias" com Desfazer', /Jantar em 3 dias/.test(await toast(page)));
    await desfazer(page);
    testar('Desfazer: os 3 dias voltam a vazio', (await Promise.all([4, 5, 6].map(d => cel(page, KS[d], 'p3')))).every(c => c === null));
    const d2 = await cel(page, KS[1], 'p3');
    await segurarArrastar(page, B(KS[1], 'p3'), B(KS[4], 'p3'));
    testar('com um modo escolhido, segurar e arrastar muda de sítio (não preenche nem duplica)', (await cel(page, KS[1], 'p3')) === null && JSON.stringify(await cel(page, KS[4], 'p3')) === JSON.stringify(d2));
    await desfazer(page);
    await page.click(B(KS[6], 'p3')); await page.waitForTimeout(150);
    testar('com um modo escolhido, um toque marca esse dia', JSON.stringify(await cel(page, KS[6], 'p3')) === '{"t":["jan"]}');
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'tips-modo-computador.png') });
    await page.click('#tg-modos button[data-m="jan"]'); await page.waitForTimeout(100);
    testar('tocar outra vez em Jantar desliga o modo', await page.evaluate(() => tgTeste.modo() === null));
    if (CAPS) { await page.evaluate(() => document.querySelector('#eq-corpo table.eq-t tfoot').scrollIntoView({ block: 'center' })); await page.screenshot({ path: path.join(CAPS, 'tips-computador.png') }); }
    await page.close();
}

// ===================================================================== escala publicada: nunca mudada pelas Tips
{
    const eq = EQ(); eq.publicacoes = { '2027-01-04': { em: '2027-01-02T10:00:00.000Z', por: 'dona@exemplo.pt', dados: JSON.parse(JSON.stringify(Object.fromEntries(KS.map(k => [k, eq.escala[k]])))) } };
    const page = await abrir(1280, 900, { eq });
    const pubAntes = await page.evaluate(() => JSON.stringify(appState.equipa.publicacoes));
    await segurarArrastar(page, B(KS[4], 'p4'), B(KS[5], 'p4'));
    testar('semana publicada: mover nas Tips não mexe na versão publicada para a equipa', await page.evaluate(() => JSON.stringify(appState.equipa.publicacoes)) === pubAntes);
    testar('…e avisa que a escala publicada não muda', /publicada para a equipa não muda/.test(await toast(page)), await toast(page));
    await page.close();
}

// ===================================================================== quem só vê: sem menus nem arrastar
{
    const page = await abrir(1280, 900, { perm: 'ver' });
    await page.click(B(KS[1], 'p1'), { button: 'right' }); await page.waitForTimeout(150);
    testar('quem só pode ver: botão direito não abre menu', !(await menu(page)));
    const a = await cel(page, KS[4], 'p4');
    await segurarArrastar(page, B(KS[4], 'p4'), B(KS[5], 'p4'));
    testar('quem só pode ver: arrastar não muda nada', JSON.stringify(await cel(page, KS[4], 'p4')) === JSON.stringify(a));
    testar('quem só pode ver: sem barra de modos', await page.evaluate(() => !document.getElementById('tg-modos')));
    await page.close();
}

// ===================================================================== Excel: importado e exportado batem; erro da folha continua avisado
{
    const EQUIPA2 = [['Alice', 'sempre'], ['Clara', 'sempre'], ['Pati', 'trabalha'], ['Filipe', 'sempre'], ['Marta', 'trabalha'], ['Rita', 'trabalha'], ['Mário', 'trabalha'], ['Luís', 'trabalha'], ['Ana', 'trabalha'], ['Simão', 'trabalha'], ['Joana', 'trabalha'], ['Jéssica', 'trabalha']];
    const eq = { staff: EQUIPA2.map(([n, m], i) => ({ id: 'q' + i, nome: n, area: 'Sala', tipsModo: m })), turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '16:00', fim: '23:00' }], escala: {}, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] };
    const page = await abrir(1280, 900, { eq, seg: [2026, 11, 7] });
    const carregar = async () => { await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(100); await page.setInputFiles('#eqx-inp', FX('tips-folha-x-teste.xlsx')); await page.waitForTimeout(500); };
    await carregar();
    await page.selectOption('select[data-k="paula"]', 'q2'); await page.selectOption('select[data-k="ana rita"]', 'q5'); await page.waitForTimeout(200);
    let t = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar('Excel: o erro da folha é avisado (Mário com X na quinta e 0,00 €)', /Mário tem X no Almoço e no Jantar de quinta mas a folha dá-lhe 0,00 €/.test(t));
    await page.click('#eqx-ok'); await page.waitForTimeout(300);
    const depois = await totais(page);
    testar('Excel: depois de pôr, Mário recebe 38,39 € na app (o erro não é copiado em silêncio)', depois.por.q6 === 38.39 && depois.total === 252.01, depois);
    // gestos depois de importar: passar a quinta do Mário para a Joana, e voltar
    const qui = '2026-12-10';
    const antesM = await cel(page, qui, 'q6');
    await segurarArrastar(page, B(qui, 'q6'), B(qui, 'q10'));
    const mexido = await totais(page), ecraM = await ecra(page);
    testar('Excel + gesto: totais recalculados (recebido 252,01 €; cada pessoa no ecrã = cálculo)', mexido.total === 252.01 && ecraM.total === eur(252.01) && Object.entries(mexido.por).every(([id, v]) => ecraM.rec[id] === eur(v)), { mexido, ecraM });
    // exportar e ler o Excel: cada pessoa igual à app
    const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('#eq-tx-baixar'); await page.waitForTimeout(150); await page.click('#eqx-sem'); })()]);
    const lido = await page.evaluate(async () => { const f = new File([window._eqUltimoExcel.blob], 't.xlsx'); const por = await dsTab.abrir(f, 'Por pessoa'); return por.tabela; });
    const app = await page.evaluate(() => { const r = eqCalcular(eqSeg); return Object.fromEntries(appState.equipa.staff.map(s => [s.nome, r.res[s.id] ? r.res[s.id].total : 0])); });
    const xl = Object.fromEntries(lido.slice(1, -1).map(r => [r[0], +r[r.length - 1]]));
    testar('Excel exportado depois dos gestos: cada pessoa recebe no Excel o mesmo que na app', Object.keys(xl).length >= 10 && Object.entries(xl).every(([n, v]) => Math.abs(v - app[n]) < 0.005), { xl, app });
    testar(`Excel exportado: total a pagar igual ao da app (${eur(mexido.soma)}, arredondado como na folha)`, Math.abs(+lido[lido.length - 1].slice(-1)[0] - mexido.soma) < 0.005, lido[lido.length - 1]);
    await segurarArrastar(page, B(qui, 'q10'), B(qui, 'q6'));
    testar('arrastar de volta: Mário volta a ter a quinta', JSON.stringify(await cel(page, qui, 'q6')) === JSON.stringify(antesM));
    // voltar a abrir a folha: o erro continua avisado
    await carregar();
    t = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar('voltar a carregar a folha: o erro continua avisado (não foi corrigido em silêncio)', /Mário tem X no Almoço e no Jantar de quinta mas a folha dá-lhe 0,00 €/.test(t) && /Mário/.test(t));
    await page.evaluate(() => dsModalFechar('eq-tx'));
    await page.close();
}

// ===================================================================== telemóvel: segurar o dedo, arrastar, preencher
{
    const page = await abrir(390, 844);
    const toque = (sel, dx, dy, espera, sel2) => page.evaluate(async ([sel, dx, dy, espera, sel2]) => {
        const b = document.querySelector(sel); b.scrollIntoView({ block: 'center', inline: 'center' }); await new Promise(r => setTimeout(r, 80));
        const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        let tx = x + dx, ty = y + dy; if (sel2) { const r2 = document.querySelector(sel2).getBoundingClientRect(); tx = r2.left + r2.width / 2; ty = r2.top + r2.height / 2; }
        const ev = (t, el, x, y) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 9, isPrimary: true, clientX: x, clientY: y, button: 0 }));
        ev('pointerdown', b, x, y); await new Promise(r => setTimeout(r, espera));
        for (let i = 1; i <= 8; i++) ev('pointermove', document, x + (tx - x) * i / 8, y + (ty - y) * i / 8);
        ev('pointerup', document.elementFromPoint(tx, ty) || document, tx, ty); await new Promise(r => setTimeout(r, 200));
    }, [sel, dx, dy, espera, sel2 || null]);
    await toque(B(KS[0], 'p1'), 0, 0, 600);
    testar('telemóvel: segurar o dedo numa célula abre o menu em baixo', await page.evaluate(() => { const m = document.getElementById('eq3-ctx'); return !!m && m.classList.contains('folha'); }));
    const mm = await menu(page);
    testar('telemóvel: o menu tem as 6 opções', !!mm && mm.length === 6, mm);
    if (CAPS) { await page.evaluate(() => scrollBy(0, -120)); await page.screenshot({ path: path.join(CAPS, 'tips-menu-telemovel.png') }); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    const a = await cel(page, KS[0], 'p1'), b = await cel(page, KS[1], 'p1');
    await toque(B(KS[0], 'p1'), 0, 0, 30, B(KS[1], 'p1'));
    testar('telemóvel: deslizar logo (sem segurar) é scroll, não muda nada', JSON.stringify(await cel(page, KS[0], 'p1')) === JSON.stringify(a) && JSON.stringify(await cel(page, KS[1], 'p1')) === JSON.stringify(b));
    await toque(B(KS[0], 'p1'), 0, 0, 450, B(KS[1], 'p1'));
    testar('telemóvel: segurar e arrastar troca segunda ↔ terça do Bruno', JSON.stringify(await cel(page, KS[1], 'p1')) === JSON.stringify(a) && JSON.stringify(await cel(page, KS[0], 'p1')) === JSON.stringify(b));
    testar('telemóvel: Desfazer à vista', await page.evaluate(() => !!document.querySelector('#ds-toast2 .desf-b')));
    await desfazer(page);
    await page.evaluate(() => { const e = appState.equipa; ['2027-01-05', '2027-01-06'].forEach(k => delete e.escala[k].p4); eqPintar(); });
    await page.tap('#tg-modos button[data-m="ferias"]'); await page.waitForTimeout(120);
    await toque(B(KS[1], 'p4'), 0, 0, 30, B(KS[2], 'p4'));
    testar('telemóvel: com "Férias" escolhido, arrastar rápido preenche os dois dias', (await Promise.all([1, 2].map(d => cel(page, KS[d], 'p4')))).every(c => JSON.stringify(c) === '{"folga":true,"ferias":true}'));
    testar('telemóvel: nada sai do ecrã na horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= 391));
    if (CAPS) { await page.evaluate(() => document.getElementById('tg-modos').scrollIntoView({ block: 'start' })); await page.evaluate(() => scrollBy(0, -70)); await page.screenshot({ path: path.join(CAPS, 'tips-telemovel.png') }); }
    await page.close();
}

await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
