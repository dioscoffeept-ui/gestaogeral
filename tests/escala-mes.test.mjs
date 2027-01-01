// Parte 2 (01/01/2027): Escala com vista Mês. Semanas do mês com o estado (rascunho / publicada / alterações),
// quem trabalha, folgas, férias e faltas; tocar num dia ou semana abre a edição; a equipa só vê o publicado;
// nada muda nos dados ao ver. Equipa de teste inventada. Uso: node tests/escala-mes.test.mjs  (CAPTURAS=pasta)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();

const staff = [['a', 'Ana Silva', 'Sala'], ['b', 'Bruno Costa', 'Sala'], ['c', 'Carla Dias', 'Cozinha'], ['d', 'Diogo Reis', 'Cozinha'], ['e', 'Eva Lopes', 'Bar']].map(([id, nome, area]) => ({ id, nome, area, cor: '#983808', tipsModo: 'trabalha' }));
const TURNOS = [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '18:00', fim: '23:00' }];
const k = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// janeiro 2027: semanas de 28/12, 4/1, 11/1, 18/1, 25/1
function semana(seg, variar) {
    const out = {}, d0 = new Date(seg + 'T12:00:00');
    for (let i = 0; i < 7; i++) { const d = new Date(d0); d.setDate(d0.getDate() + i); const kk = k(d.getFullYear(), d.getMonth() + 1, d.getDate()); out[kk] = {};
        staff.forEach((s, j) => { out[kk][s.id] = (i + j) % 7 === 5 || (i + j) % 7 === 6 ? { folga: true } : { t: [j % 2 ? 'jan' : 'alm'] }; });
        if (variar) variar(kk, out[kk], i); }
    return out;
}
function EQ() {
    const escala = Object.assign({},
        semana('2026-12-28'),
        semana('2027-01-04', (kk, d, i) => { if (i === 2) d.c = { t: ['alm'], fd: true, fm: 'doente' }; }),
        semana('2027-01-11', (kk, d) => { d.e = { folga: true, ferias: true }; }),
        semana('2027-01-18'));
    const copia = o => JSON.parse(JSON.stringify(o));
    const foto = seg => { const out = {}, d0 = new Date(seg + 'T12:00:00'); for (let i = 0; i < 7; i++) { const d = new Date(d0); d.setDate(d0.getDate() + i); const kk = k(d.getFullYear(), d.getMonth() + 1, d.getDate()); if (escala[kk]) out[kk] = copia(escala[kk]); } return out; };
    const publicacoes = {
        '2026-12-28': { em: '2026-12-26T10:00:00Z', por: 'Giovani', dados: foto('2026-12-28') },
        '2027-01-04': { em: '2027-01-01T10:00:00Z', por: 'Giovani', dados: foto('2027-01-04') },
        '2027-01-11': { em: '2027-01-01T11:00:00Z', por: 'Giovani', dados: foto('2027-01-11') },   // depois é alterada (Bruno passa a folga a 13/1)
        '2027-01-18': { rascunho: true } };
    escala['2027-01-13'].b = { folga: true };
    return { staff: copia(staff), turnos: copia(TURNOS), escala, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [], publicacoes };
}

async function abrir(w, h, o = {}) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(() => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([eq, perm]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false; if (perm) dsPerm = perm;
        appState.equipa = eq; eqSeg = new Date(2027, 0, 4); eqVista = 'escala'; switchTab('equipa');
    }, [o.eq || EQ(), o.perm || null]);
    await page.waitForTimeout(400);
    return page;
}
const dados = page => page.evaluate(() => JSON.stringify(appState.equipa));
const sem = (page, s) => page.evaluate(s => { const x = [...document.querySelectorAll('#eq-corpo .em-sem')].find(b => b.querySelector(`[data-ems="${s}"]`)); return x ? { cls: x.className, pill: x.querySelector('.em-pill').textContent.trim(), txt: x.textContent.replace(/\s+/g, ' ') } : null; }, s);
const dia = (page, kk) => page.evaluate(kk => { const b = document.querySelector(`#eq-corpo [data-emk="${kk}"]`); return b ? { txt: b.textContent.replace(/\s+/g, ' ').trim(), lbl: b.getAttribute('aria-label'), fora: b.classList.contains('fora') } : null; }, kk);

// ===================================================================== responsável (edita)
{
    const page = await abrir(1280, 900);
    const antes = await dados(page);
    testar('vistas Semana · Por dia · Mês na escala', await page.evaluate(() => [...document.querySelectorAll('#eq-corpo .eq3-vistas button')].map(b => b.textContent.trim()).join('|')) === 'Semana|Por dia|Mês');
    await page.click('#eq-corpo .eq3-vistas [data-em]'); await page.waitForTimeout(300);
    testar('Mês de janeiro 2027: 5 semanas (28 dez a 31 jan)', await page.evaluate(() => document.querySelectorAll('#eq-corpo .em-sem').length) === 5 && /Janeiro 2027/.test(await page.textContent('#eq-page .eq-semana')));
    const s1 = await sem(page, '2027-01-04'), s2 = await sem(page, '2027-01-11'), s3 = await sem(page, '2027-01-18'), s4 = await sem(page, '2027-01-25');
    testar('estado claro por semana: publicada / alterações por publicar / rascunho / vazia', /Publicada/.test(s1.pill) && /Alterações por publicar/.test(s2.pill) && /Rascunho/.test(s3.pill) && /Vazia/.test(s4.pill), [s1.pill, s2.pill, s3.pill, s4.pill]);
    testar('semanas por publicar com borda tracejada (rascunho e alterada)', /rasc/.test(s3.cls) && /alt/.test(s2.cls) && /pub/.test(s1.cls));
    testar('"a equipa vê a versão de…" na semana alterada', /a equipa vê a versão de 1 jan/.test(s2.txt), s2.txt);
    const d13 = await dia(page, '2027-01-13');
    testar('férias visíveis no dia (Eva) e folga (Bruno)', /Eva/.test(d13.txt) && /Bruno/.test(d13.txt) && /férias: Eva Lopes/.test(d13.lbl) && /folga: [^.]*Bruno Costa/.test(d13.lbl), d13);
    const d6 = await dia(page, '2027-01-06');
    testar('falta visível no dia (Carla, 6 jan)', /faltas: Carla Dias/.test(d6.lbl) && /Carla/.test(d6.txt), d6);
    testar('dias de dezembro aparecem esbatidos', (await dia(page, '2026-12-28')).fora === true);
    const res = await page.textContent('#eq-corpo .em-resumo');
    testar('resumo do mês: horas, semanas publicadas, por publicar, dias de férias', /de trabalho/.test(res) && /2 semanas publicadas/.test(res) && /2 por publicar/.test(res) && /7 dias de férias/.test(res), res);
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'escala-mes-computador.png'), fullPage: false });
    testar('ver o mês não muda nada nos dados', (await dados(page)) === antes);
    // tocar num dia abre a semana para editar
    await page.click('#eq-corpo [data-emk="2027-01-13"]'); await page.waitForTimeout(400);
    testar('tocar num dia abre a semana desse dia, para editar', await page.evaluate(() => eqKey(eqSeg) === '2027-01-11' && !!document.querySelector('#eq-corpo table.eq-t td.c > button[data-k="2027-01-13"]') && !document.querySelector('#eq-corpo .em-sem')));
    testar('a semana aberta mostra o estado "Alterações por publicar"', /Alterações por publicar/.test(await page.textContent('#eq3-estado')));
    // editar e voltar ao mês: o estado muda
    await page.click('#eq-corpo td.c > button[data-k="2027-01-25"]').catch(() => {});
    await page.evaluate(() => { eqMudarSemana(2); }); await page.waitForTimeout(200);
    await page.click('#eq-corpo td.c > button[data-k="2027-01-25"][data-s="a"]'); await page.waitForTimeout(300);
    await page.click('#eq-corpo .eq3-vistas [data-em]'); await page.waitForTimeout(300);
    testar('depois de marcar um turno numa semana vazia, no mês ela aparece como Rascunho', /Rascunho/.test((await sem(page, '2027-01-25')).pill), (await sem(page, '2027-01-25')).pill);
    testar('semana nova não é publicada sozinha', await page.evaluate(() => { const p = (appState.equipa.publicacoes || {})['2027-01-25']; return !p || !p.dados; }));
    // "Editar semana"
    await page.click('#eq-corpo [data-ems="2027-01-18"]'); await page.waitForTimeout(300);
    testar('"Editar semana" abre essa semana', await page.evaluate(() => eqKey(eqSeg) === '2027-01-18' && !!document.querySelector('#eq-corpo table.eq-t')));
    // navegação por mês
    await page.click('#eq-corpo .eq3-vistas [data-em]'); await page.waitForTimeout(200);
    await page.click('#eq-page .eq-semana [aria-label="Mês seguinte"]'); await page.waitForTimeout(200);
    testar('mês seguinte: fevereiro 2027', /Fevereiro 2027/.test(await page.textContent('#eq-page .eq-semana')) && await page.evaluate(() => document.querySelectorAll('#eq-corpo .em-sem').length) === 4);
    await page.click('#eq-page .eq-semana [aria-label="Mês anterior"]'); await page.click('#eq-page .eq-semana [aria-label="Mês anterior"]'); await page.waitForTimeout(200);
    testar('mês anterior: dezembro 2026', /Dezembro 2026/.test(await page.textContent('#eq-page .eq-semana')));
    testar('a vista Mês fica guardada; "Semana" volta à grelha', await page.evaluate(() => localStorage.getItem('ds_eq_mes') === '1'));
    await page.click('#eq-corpo .eq3-vistas button:first-child'); await page.waitForTimeout(300);
    testar('"Semana" volta à grelha da semana', await page.evaluate(() => !!document.querySelector('#eq-corpo table.eq-t') && localStorage.getItem('ds_eq_mes') === '0'));
    await page.close();
}

// ===================================================================== a equipa (só vê)
{
    const page = await abrir(1280, 900, { perm: 'ver' });
    await page.evaluate(() => eqMesVer(true)); await page.waitForTimeout(300);
    const s2 = await sem(page, '2027-01-11'), s3 = await sem(page, '2027-01-18');
    testar('equipa: a semana em rascunho aparece como "Ainda não publicada" e sem turnos', /Ainda não publicada/.test(s3.pill) && !/a trab/.test(s3.txt), s3);
    const d13 = await dia(page, '2027-01-13');
    testar('equipa: na semana alterada vê a versão publicada (Bruno ainda não tem folga a 13/1)', !/folga: [^.]*Bruno/.test(d13.lbl) && /férias: Eva Lopes/.test(d13.lbl), d13.lbl);
    testar('equipa: sem horas nem contagem de semanas por publicar no resumo', !/de trabalho|por publicar/.test(await page.textContent('#eq-corpo .em-resumo')));
    testar('equipa: botão diz "Ver semana"', /Ver semana/.test(s2.txt.replace(/\s+/g, " ")));
    await page.close();
}

// ===================================================================== telemóvel
{
    const page = await abrir(390, 844);
    await page.evaluate(() => eqMesVer(true)); await page.waitForTimeout(300);
    testar('telemóvel: 7 colunas por semana cabem no ecrã, botões com ≥ 44 px', await page.evaluate(() => { const b = [...document.querySelectorAll('#eq-corpo .em-d')]; return b.length === 35 && b.every(x => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth + 1; }));
    testar('telemóvel: férias e folgas como ícones com número', /F\d/.test(await page.textContent('#eq-corpo [data-emk="2027-01-13"] .ic')) && await page.evaluate(() => !!document.querySelector('#eq-corpo [data-emk="2027-01-13"] .ic .fer')));
    if (CAPS) { await page.evaluate(() => document.getElementById('eq-page').scrollIntoView()); await page.screenshot({ path: path.join(CAPS, 'escala-mes-telemovel.png') }); }
    await page.tap('#eq-corpo [data-emk="2027-01-13"]'); await page.waitForTimeout(700);
    testar('telemóvel: tocar no dia abre a vista Por dia nesse dia (quarta)', await page.evaluate(() => !!document.getElementById('eq3-dias') && document.querySelector('.eq3-chips button.on') && /Qua|13/.test(document.querySelector('.eq3-chips button.on').textContent)), await page.evaluate(() => (document.querySelector('.eq3-chips button.on') || {}).textContent));
    await page.close();
}

await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
