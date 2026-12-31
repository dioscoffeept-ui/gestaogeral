// Etapa 1 (27/12/2026): arrastar na escala (mover/trocar/copiar, turno da barra, pincel, esticar horas, dedo)
// e tips em Excel (descarregar .xlsx e carregar do relatório da SumUp ou do modelo).
// Ficheiros de teste em tests/fixtures (CÓPIA DE TESTE). Uso: node tests/escala-tips.test.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = n => path.join(raiz, 'tests', 'fixtures', n);
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const EQ = {
    staff: [
        { id: 'p_ana', nome: 'Ana', area: 'Sala', cor: '#983808', tipsModo: 'trabalha' },
        { id: 'p_bru', nome: 'Bruno', area: 'Sala', cor: '#1E3A8A', tipsModo: 'trabalha' },
        { id: 'p_car', nome: 'Carla', area: 'Bar', cor: '#14532D', tipsModo: 'trabalha' }
    ],
    turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '18:00', fim: '23:00' }],
    escala: {
        '2026-12-21': { p_ana: { t: ['alm'] }, p_bru: { t: ['jan'] }, p_car: { t: ['alm', 'jan'] } },
        '2026-12-22': { p_ana: { t: ['alm', 'jan'] }, p_bru: { t: ['jan'], ft: ['jan'], fm: 'doente' } },
        '2026-12-23': { p_car: { t: ['alm'] } }
    },
    tips: {}, tipsSemana: {}, tipsCfg: {}, docs: []
};
async function abrir(w, h, perm) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, acceptDownloads: true });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([eq, perm]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        if (perm) dsPerm = perm;
        appState.equipa = JSON.parse(JSON.stringify(eq));
        eqSeg = new Date(2026, 11, 21); eqVista = 'escala';
        switchTab('equipa');
    }, [EQ, perm || null]);
    await page.waitForTimeout(400);
    return page;
}
const cel = (page, k, s) => page.evaluate(([k, s]) => JSON.parse(JSON.stringify((appState.equipa.escala[k] || {})[s] || null)), [k, s]);
const btn = (k, s) => `#eq-corpo td.c > button[data-k="${k}"][data-s="${s}"]`;
async function arrastar(page, de, para, mods) {
    const a = await page.locator(de).boundingBox(), b = await page.locator(para).boundingBox();
    if (mods) await page.keyboard.down(mods);
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 5, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up();
    if (mods) await page.keyboard.up(mods);
    await page.waitForTimeout(150);
}
const desfazer = async page => { await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(150); };
const modalAberto = (page, id) => page.evaluate(id => { const m = document.getElementById(id) || document.querySelector(`[data-modal="${id}"]`); return !!m && getComputedStyle(m).display !== 'none' && m.offsetParent !== null; }, id);

// ===================================================================== ESCALA (computador)
{
    const page = await abrir(1280, 900);
    const ini = await page.evaluate(() => ({ pal: [...document.querySelectorAll('#eq-pal .pc')].map(b => b.textContent.trim()), dk: document.querySelectorAll('#eq-corpo td.c > button[data-k]').length, pegas: document.querySelectorAll('#eq-corpo .eq-al').length }));
    testar('barra de turnos para arrastar (Almoço, Jantar, Folga)', ini.pal.length === 3 && /Almoço/.test(ini.pal[0]) && /Folga/.test(ini.pal[2]), ini.pal);
    testar('cada dia da escala sabe a pessoa e a data (21 células)', ini.dk === 21, ini.dk);
    testar('bordas para esticar só nos dias de trabalho (5 dias × 2; o dia com falta não)', ini.pegas === 10, ini.pegas);

    // escala em 3 gestos (31/12/2026): tocar muda o turno; duplo clique (ou segurar no telemóvel) abre o dia
    await page.click(btn('2026-12-21', 'p_ana')); await page.waitForTimeout(200);
    testar('tocar num dia simples muda o turno (Almoço → Jantar), sem janela', JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["jan"]}' && !(await page.evaluate(() => { const m = document.getElementById('eq-cel'); return !!m && m.classList.contains('on'); })));
    await page.evaluate(() => { appState.equipa.escala['2026-12-21'].p_ana = { t: ['alm'] }; eqPintar(); }); await page.waitForTimeout(100);
    await page.dblclick(btn('2026-12-21', 'p_ana')); await page.waitForTimeout(250);
    testar('duplo clique abre a janela do dia (e não muda o turno)', await page.evaluate(() => { const m = document.getElementById('eq-cel'); return !!m && m.classList.contains('on'); }) && JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["alm"]}');
    await page.evaluate(() => dsModalFechar('eq-cel')); await page.waitForTimeout(150);

    // mover para um dia vazio
    await arrastar(page, btn('2026-12-21', 'p_ana'), btn('2026-12-24', 'p_ana'));
    testar('arrastar Ana de segunda para quinta (vazio): passa', JSON.stringify(await cel(page, '2026-12-24', 'p_ana')) === '{"t":["alm"]}' && (await cel(page, '2026-12-21', 'p_ana')) === null);
    testar('depois de arrastar não abre a janela do dia', !(await page.evaluate(() => { const m = document.getElementById('eq-cel'); return !!m && m.classList.contains('on'); })));
    testar('aviso com Desfazer', await page.evaluate(() => /Passado para Ana, quinta/.test(document.getElementById('ds-toast2').textContent) && !!document.querySelector('#ds-toast2 .desf-b')));
    await desfazer(page);
    testar('Desfazer põe como estava', JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["alm"]}' && (await cel(page, '2026-12-24', 'p_ana')) === null);

    // trocar com um dia ocupado (outra pessoa)
    await arrastar(page, btn('2026-12-21', 'p_ana'), btn('2026-12-21', 'p_bru'));
    testar('arrastar para um dia ocupado de outra pessoa: trocam', JSON.stringify(await cel(page, '2026-12-21', 'p_bru')) === '{"t":["alm"]}' && JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["jan"]}');
    await desfazer(page);

    // a falta não passa para outra pessoa
    await arrastar(page, btn('2026-12-22', 'p_bru'), btn('2026-12-23', 'p_ana'));
    const fa = await cel(page, '2026-12-23', 'p_ana');
    testar('a falta fica com quem faltou (só o turno passa)', JSON.stringify(fa) === '{"t":["jan"]}', fa);
    await desfazer(page);

    // copiar com Ctrl e com o botão Copiar
    await arrastar(page, btn('2026-12-21', 'p_car'), btn('2026-12-26', 'p_car'), 'Control');
    testar('Ctrl + arrastar copia (fica nos dois dias)', JSON.stringify(await cel(page, '2026-12-26', 'p_car')) === '{"t":["alm","jan"]}' && JSON.stringify(await cel(page, '2026-12-21', 'p_car')) === '{"t":["alm","jan"]}');
    await page.click('#eq-pal .modo button:nth-child(2)'); await page.waitForTimeout(150);
    await arrastar(page, btn('2026-12-21', 'p_car'), btn('2026-12-27', 'p_bru'));
    testar('modo Copiar: arrastar copia para outra pessoa', JSON.stringify(await cel(page, '2026-12-27', 'p_bru')) === '{"t":["alm","jan"]}' && !!(await cel(page, '2026-12-21', 'p_car')));
    testar('o modo Copiar fica lembrado', await page.evaluate(() => localStorage.getItem('ds_eq_arrasto') === 'copiar' && eqArrastoApi.estado().modoCopiar));
    await page.click('#eq-pal .modo button:nth-child(1)'); await page.waitForTimeout(150);

    // turno da barra para um dia
    await arrastar(page, '#eq-pal .pc[data-pal="jan"]', btn('2026-12-23', 'p_bru'));
    testar('arrastar "Jantar" para um dia vazio põe a pessoa nesse turno', JSON.stringify(await cel(page, '2026-12-23', 'p_bru')) === '{"t":["jan"]}');
    await arrastar(page, '#eq-pal .pc[data-pal="jan"]', btn('2026-12-21', 'p_ana'));
    testar('arrastar "Jantar" para quem já tem Almoço junta os dois', JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["alm","jan"]}');
    await arrastar(page, '#eq-pal .pc[data-pal="jan"]', btn('2026-12-21', 'p_ana'));
    testar('arrastar um turno que já lá está não duplica', JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["alm","jan"]}');
    await arrastar(page, '#eq-pal .pc[data-pal="folga"]', btn('2026-12-25', 'p_ana'));
    testar('arrastar "Folga" marca folga', JSON.stringify(await cel(page, '2026-12-25', 'p_ana')) === '{"folga":true}');

    // pincel: tocar no turno e depois nos dias
    await page.click('#eq-pal .pc[data-pal="alm"]'); await page.waitForTimeout(150);
    testar('tocar num turno liga o pincel', await page.evaluate(() => eqArrastoApi.estado().pincel === 'alm' && document.querySelector('#eq-pal .pc[data-pal="alm"]').classList.contains('on')));
    await page.click(btn('2026-12-26', 'p_ana')); await page.click(btn('2026-12-27', 'p_ana')); await page.waitForTimeout(150);
    testar('com o pincel, tocar em dois dias preenche os dois (sem abrir janela)', JSON.stringify(await cel(page, '2026-12-26', 'p_ana')) === '{"t":["alm"]}' && JSON.stringify(await cel(page, '2026-12-27', 'p_ana')) === '{"t":["alm"]}' && !(await page.evaluate(() => { const m = document.getElementById('eq-cel'); return !!m && m.classList.contains('on'); })));
    await page.click('#eq-pal .pc[data-pal="alm"]'); await page.waitForTimeout(150);
    testar('tocar outra vez no turno desliga o pincel', await page.evaluate(() => eqArrastoApi.estado().pincel === null));

    // esticar: borda direita +2h, borda esquerda −1h
    const pegaR = btn('2026-12-23', 'p_car') + ' .eq-al.r', pegaL = btn('2026-12-23', 'p_car') + ' .eq-al.l';
    await page.hover(btn('2026-12-23', 'p_car'));
    let a = await page.locator(pegaR).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 30, a.y + a.height / 2, { steps: 4 });
    const dica = await page.evaluate(() => (document.querySelector('.eq-hora-dica') || {}).textContent);
    await page.mouse.move(a.x + a.width / 2 + 56, a.y + a.height / 2, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
    let c = await cel(page, '2026-12-23', 'p_car');
    testar('esticar a borda direita mostra as horas enquanto puxa', /11:00–1\d:\d\d · \dh/.test(dica || ''), dica);
    testar('esticar a borda direita: sai 2 h mais tarde (11:00–18:00)', c.ini === '11:00' && c.fim === '18:00' && c.t[0] === 'alm', c);
    await page.hover(btn('2026-12-23', 'p_car'));
    a = await page.locator(pegaL).boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 - 28, a.y + a.height / 2, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
    c = await cel(page, '2026-12-23', 'p_car');
    testar('esticar a borda esquerda: entra 1 h mais cedo (10:00–18:00)', c.ini === '10:00' && c.fim === '18:00', c);
    testar('as horas da semana contam o novo horário (8 h nesse dia)', await page.evaluate(() => eqHorasCel(eqCel('2026-12-23', 'p_car'), eqPessoaDe('p_car')) === 8));
    testar('não abriu a janela do dia ao esticar', !(await page.evaluate(() => { const m = document.getElementById('eq-cel'); return !!m && m.classList.contains('on'); })));
    await desfazer(page);
    c = await cel(page, '2026-12-23', 'p_car');
    testar('Desfazer o esticar volta a 10:00–18:00 → antes (11:00–18:00)', c.ini === '11:00' && c.fim === '18:00', c);
    testar('dados guardados na Equipa (nada fora da escala mexeu)', await page.evaluate(() => appState.equipa.staff.length === 3 && appState.equipa.turnos.length === 2));
    await page.screenshot({ path: '/tmp/work/e1-escala-1280.png' });
    await page.close();
}

// ===================================================================== ESCALA (telemóvel, com o dedo)
{
    const page = await abrir(390, 844); await page.evaluate(() => eq3Vista(false)); await page.waitForTimeout(150);   // estes testes são da vista Semana (a vista Por dia tem testes próprios)
    const toque = (sel, dx, dy, espera) => page.evaluate(async ([sel, dx, dy, espera]) => {
        const b = document.querySelector(sel); b.scrollIntoView({ block: 'center', inline: 'center' });
        await new Promise(r => setTimeout(r, 50));
        const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const ev = (t, el, x, y) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y, button: 0 }));
        ev('pointerdown', b, x, y); await new Promise(r => setTimeout(r, espera));
        for (let i = 1; i <= 6; i++) ev('pointermove', document, x + dx * i / 6, y + dy * i / 6);
        const alvo = document.elementFromPoint(x + dx, y + dy);
        ev('pointerup', alvo || document, x + dx, y + dy);
        await new Promise(r => setTimeout(r, 150));
        return alvo && alvo.closest('td.c > button') ? alvo.closest('td.c > button').dataset.k : null;
    }, [sel, dx, dy, espera]);
    const larg = await page.evaluate(() => document.querySelector('#eq-corpo td.c').getBoundingClientRect().width);
    const d1 = await toque(btn('2026-12-22', 'p_ana'), larg, 0, 30);
    testar('dedo a deslizar logo (sem segurar) não arrasta: é scroll', JSON.stringify(await cel(page, '2026-12-22', 'p_ana')) === '{"t":["alm","jan"]}' && (await cel(page, '2026-12-23', 'p_ana')) === null, d1);
    const d2 = await toque(btn('2026-12-22', 'p_ana'), larg, 0, 450);
    testar('tocar e segurar, depois arrastar: passa para o dia ao lado', d2 === '2026-12-23' && JSON.stringify(await cel(page, '2026-12-23', 'p_ana')) === '{"t":["alm","jan"]}' && (await cel(page, '2026-12-22', 'p_ana')) === null, d2);
    const dica = await page.evaluate(() => document.querySelector('#eq-pal .dica').textContent);
    testar('no telemóvel a dica diz "Segure um dia e arraste"', /Segure um dia/.test(dica), dica);
    const pg = await page.evaluate(() => getComputedStyle(document.querySelector('#eq-corpo .eq-al')).opacity);
    testar('no telemóvel as bordas para esticar estão visíveis', +pg > 0.3, pg);
    await page.evaluate(() => { document.querySelector('#eq-pal').scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); });
    await page.waitForTimeout(150);
    await page.screenshot({ path: '/tmp/work/e1-escala-390.png' });
    await page.close();
}

// ===================================================================== SÓ VER
{
    const page = await abrir(1280, 900, 'ver');
    const r = await page.evaluate(() => ({ pal: !!document.getElementById('eq-pal'), pegas: document.querySelectorAll('#eq-corpo .eq-al').length, carregar: !!document.getElementById('eq-tx-carregar') }));
    testar('quem só vê: sem barra de arrastar nem bordas', !r.pal && r.pegas === 0, r);
    await arrastar(page, btn('2026-12-21', 'p_ana'), btn('2026-12-24', 'p_ana'));
    testar('quem só vê: arrastar não muda nada', JSON.stringify(await cel(page, '2026-12-21', 'p_ana')) === '{"t":["alm"]}' && (await cel(page, '2026-12-24', 'p_ana')) === null);
    await page.evaluate(() => eqVer('tips')); await page.waitForTimeout(150);
    const t = await page.evaluate(() => ({ carregar: !!document.getElementById('eq-tx-carregar'), baixar: !!document.getElementById('eq-tx-baixar') }));
    testar('quem só vê: pode descarregar as tips mas não carregar', t.baixar && !t.carregar, t);
    await page.close();
}

// ===================================================================== TIPS: CARREGAR + DESCARREGAR
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => eqVer('tips')); await page.waitForTimeout(150);
    testar('Tips: botões Carregar do Excel e Descarregar Excel', await page.evaluate(() => !!document.getElementById('eq-tx-carregar') && !!document.getElementById('eq-tx-baixar')));
    await page.evaluate(() => { appState.equipa.tips['2026-12-21'] = { t: { alm: 4.5 } }; appState.equipa.tips['2026-12-22'] = { t: { jan: 9 } }; eqPintar(); });

    // CSV estilo SumUp com a coluna Gorjeta
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('tips-sumup-teste.csv')); await page.waitForTimeout(400);
    let p = await page.evaluate(() => ({ txt: document.getElementById('eqx-corpo').innerText, st: eqTipsTeste.estado(), ok: document.getElementById('eqx-ok') && document.getElementById('eqx-ok').disabled }));
    const dias = p.st && p.st.lido.dias;
    testar('SumUp CSV: total das gorjetas 14,50 € (falhada fora, repetida na mesma transação conta uma vez)', /14,50/.test(p.txt) && dias && dias['2026-12-21'].total === 9.5, dias);
    testar('pela hora: 12:15 e 13:40 → Almoço (4,50 €), 20:05 → Jantar (5,00 €)', dias && dias['2026-12-21'].t.alm === 4.5 && dias['2026-12-21'].t.jan === 5 && dias['2026-12-22'].t.jan === 4.25, dias);
    testar('transação falhada fica de fora e diz-se', /1 transação falhada/.test(p.txt), p.txt.slice(0, 300));
    testar('sem hora (23/12): pergunta o que fazer e não deixa pôr antes de escolher', /não diz o turno/.test(p.txt) && p.ok === true);
    testar('mostra novo / igual / diferente em relação ao que já está', /igual/.test(p.txt) && /diferente/.test(p.txt) && /novo/.test(p.txt));
    await page.check('input[name="eqx-st"][value="alm"]'); await page.waitForTimeout(150);
    p = await page.evaluate(() => ({ txt: document.getElementById('eqx-corpo').innerText, bt: document.getElementById('eqx-ok').textContent, dis: document.getElementById('eqx-ok').disabled }));
    testar('por defeito só preenche o vazio (2 valores novos)', !p.dis && /Pôr 2 valores/.test(p.bt), p.bt);
    await page.check('#eqx-subst'); await page.waitForTimeout(150);
    p = await page.evaluate(() => document.getElementById('eqx-ok').textContent);
    testar('com "Substituir", também muda o valor diferente (3 valores)', /Pôr 3 valores/.test(p), p);
    await page.click('#eqx-ok'); await page.waitForTimeout(250);
    let t = await page.evaluate(() => JSON.parse(JSON.stringify(appState.equipa.tips)));
    testar('tips postas: 21/12 Almoço 4,50 e Jantar 5,00; 22/12 Jantar 4,25; 23/12 Almoço 0,75', t['2026-12-21'].t.alm === 4.5 && t['2026-12-21'].t.jan === 5 && t['2026-12-22'].t.jan === 4.25 && t['2026-12-23'].t.alm === 0.75, t);
    const r = await page.evaluate(() => { const r = eqCalcular(eqSeg); return { total: r.total, soma: Math.round(Object.values(r.res).reduce((a, x) => a + x.total, 0) * 100) / 100 }; });
    testar('a divisão usa os valores carregados (total 14,50 €, tudo distribuído)', r.total === 14.5 && r.soma === 14.5, r);
    await desfazer(page);
    t = await page.evaluate(() => JSON.parse(JSON.stringify(appState.equipa.tips)));
    testar('Desfazer: as tips voltam ao que estavam (4,50 e 9,00)', JSON.stringify(t) === '{"2026-12-21":{"t":{"alm":4.5}},"2026-12-22":{"t":{"jan":9}}}', t);

    // XLSX: o mesmo relatório, escolhendo "por dia"
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('tips-sumup-teste.xlsx')); await page.waitForTimeout(500);
    p = await page.evaluate(() => ({ txt: document.getElementById('eqx-corpo').innerText, st: eqTipsTeste.estado() }));
    testar('SumUp XLSX: lê o mesmo (14,50 €, data do Excel, linha de título por cima)', /14,50/.test(p.txt) && p.st && p.st.lido.dias['2026-12-21'].t.alm === 4.5, p.txt.slice(0, 200));
    await page.check('input[name="eqx-st"][value="__dia"]'); await page.waitForTimeout(150);
    p = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar('"Dividir por dia": avisa que a semana muda para por dia', /muda para por dia/.test(p));
    await page.click('#eqx-ok'); await page.waitForTimeout(250);
    t = await page.evaluate(() => ({ tips: JSON.parse(JSON.stringify(appState.equipa.tips)), cfg: eqTipsCfg('2026-12-21').modo }));
    testar('por dia: 21/12 = 9,50 €, 22/12 = 4,25 €, 23/12 = 0,75 €, e a semana passa a "Por dia"', t.cfg === 'dia' && t.tips['2026-12-21'].d === 9.5 && t.tips['2026-12-22'].d === 4.25 && t.tips['2026-12-23'].d === 0.75, t);
    testar('os valores por turno que já existiam ficaram guardados (não se apaga nada)', t.tips['2026-12-21'].t.alm === 4.5 && t.tips['2026-12-22'].t.jan === 9, t.tips);

    // mesmo ficheiro outra vez: tudo igual
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('tips-sumup-teste.xlsx')); await page.waitForTimeout(500);
    p = await page.evaluate(() => ({ bt: document.getElementById('eqx-ok').textContent, dis: document.getElementById('eqx-ok').disabled }));
    testar('o mesmo ficheiro outra vez não soma duas vezes ("Já está tudo igual")', p.dis && /igual/.test(p.bt), p);

    // erros simples
    await page.click('#eqx-corpo .acoes button:first-child'); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('saft-teste.xml')); await page.waitForTimeout(300);
    p = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar('SAF-T: explica que não traz gorjetas', /SAF-T não traz as gorjetas/.test(p));
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('estranho-teste.csv')); await page.waitForTimeout(300);
    p = await page.evaluate(() => document.getElementById('eqx-corpo').innerText);
    testar('ficheiro sem data reconhecível: mensagem simples', /Não encontrei a coluna/.test(p), p.slice(-160));
    await page.evaluate(() => eqTipsCarregar()); await page.waitForTimeout(150);
    await page.setInputFiles('#eqx-inp', FX('sumup-teste.csv')); await page.waitForTimeout(300);
    p = await page.evaluate(() => ({ st: eqTipsTeste.estado() }));
    testar('relatório de vendas com a linha "Gorjeta": apanha 1,00 € a 22/12', p.st && p.st.lido.modo === 'linha' && p.st.lido.dias['2026-12-22'].total === 1, p.st && p.st.lido);
    await page.evaluate(() => dsModalFechar('eq-tx'));

    // descarregar
    const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('#eq-tx-baixar'); await page.waitForTimeout(150); await page.click('#eqx-sem'); })()]);
    testar('descarrega "Tips 21-27 dez 2026.xlsx"', dl.suggestedFilename() === 'Tips 21-27 dez 2026.xlsx', dl.suggestedFilename());
    const lido = await page.evaluate(async () => {
        const { blob } = window._eqUltimoExcel; const f = new File([blob], 't.xlsx');
        const rec = await dsTab.abrir(f, 'Tips recebidas'), por = await dsTab.abrir(f, 'Por pessoa'), dia = await dsTab.abrir(f, 'Por dia');
        const r = eqCalcular(eqSeg);
        return { rec: rec.tabela, por: por.tabela, dia: dia.tabela.length, calc: Object.fromEntries(Object.entries(r.res).map(([k, v]) => [k, v.total])), total: r.total };
    });
    testar('Excel: folha "Tips recebidas" com Data, Turno, Tips', lido.rec[0].join('|') === 'Data|Turno|Tips' && lido.rec.length === 4, lido.rec);
    const totLinha = lido.por[lido.por.length - 1];
    testar('Excel: folha "Por pessoa" com cada pessoa e o total igual ao da app', lido.por.length === 5 && +totLinha[totLinha.length - 1] === lido.total, { por: lido.por, total: lido.total });
    testar('Excel: Ana recebe no Excel o mesmo que na app', +lido.por.find(r => r[0] === 'Ana').slice(-1)[0] === lido.calc.p_ana, lido);
    testar('Excel: folha "Por dia" com uma linha por pessoa e dia trabalhado', lido.dia > 5, lido.dia);
    // o que se descarrega volta a entrar igual
    const volta = await page.evaluate(async () => { const f = new File([window._eqUltimoExcel.blob], 't.xlsx'); await eqTipsCarregar(); await eqTipsFicheiro(f); return { bt: document.getElementById('eqx-ok').textContent, dis: document.getElementById('eqx-ok').disabled }; });
    testar('o Excel descarregado volta a carregar sem mudar nada', volta.dis && /igual/.test(volta.bt), volta);
    await page.evaluate(() => dsModalFechar('eq-tx'));
    // 4 semanas
    const [dl4] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('#eq-tx-baixar'); await page.waitForTimeout(150); await page.click('#eqx-4'); })()]);
    testar('últimas 4 semanas: "Tips 30 nov a 27 dez 2026.xlsx"', dl4.suggestedFilename() === 'Tips 30 nov a 27 dez 2026.xlsx', dl4.suggestedFilename());
    const p4 = await page.evaluate(async () => (await dsTab.abrir(new File([window._eqUltimoExcel.blob], 't.xlsx'), 'Por pessoa')).tabela[0].length);
    testar('4 semanas: uma coluna por semana + total', p4 === 7, p4);
    // modelo
    const [dm] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => eqTipsModelo())]);
    testar('modelo para preencher: "Modelo tips.xlsx"', dm.suggestedFilename() === 'Modelo tips.xlsx', dm.suggestedFilename());
    await dl.saveAs('/tmp/work/e1-tips.xlsx'); await dl4.saveAs('/tmp/work/e1-tips4.xlsx');
    await page.close();
}

await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
