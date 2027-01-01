// Parte 3 (01/01/2027): painel das Tips. Por pessoa e equipa (semana, mês, ano), melhores/piores dias e turnos,
// média por hora e por turno, quem estava na equipa, comparação com o período anterior, avisos de dados em falta.
// Mesmos números da divisão das Tips; valores importados da folha Excel não contam duas vezes.
// Equipa de teste inventada. Uso: node tests/tips-painel.test.mjs  (CAPTURAS=pasta)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();

const staff = [['a', 'Ana Silva', 'Sala'], ['b', 'Bruno Costa', 'Sala'], ['c', 'Carla Dias', 'Cozinha'], ['d', 'Diogo Reis', 'Bar']].map(([id, nome, area]) => ({ id, nome, area, cor: '#983808', tipsModo: 'trabalha' }));
const TURNOS = [{ id: 'alm', nome: 'Almoço', ini: '12:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '19:00', fim: '23:00' }];
const p2 = n => String(n).padStart(2, '0');
const K = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
// outubro e novembro de 2026 (tudo no passado): Ana e Bruno almoço, Carla e Diogo jantar; domingo folga para todos
function EQ() {
    const escala = {}, tips = {}, tipsSemana = {}, tipsCfg = {};
    for (let d = new Date(2026, 8, 28, 12); d <= new Date(2026, 10, 30, 12); d.setDate(d.getDate() + 1)) {
        const k = K(d), dow = d.getDay(); escala[k] = {};
        staff.forEach((s, i) => { escala[k][s.id] = dow === 0 ? { folga: true } : { t: [i < 2 ? 'alm' : 'jan'] }; });
        if (dow !== 0) tips[k] = { t: { alm: 10 + (dow === 6 ? 20 : 0), jan: 20 + (dow === 5 ? 30 : 0) } };   // sábado ao almoço e sexta ao jantar rendem mais
    }
    // 12/11: escala com equipa mas sem tips (dado em falta)
    delete tips['2026-11-12'];
    // semana de 23/11 só com o total da semana
    tipsCfg['2026-11-23'] = { modo: 'semana', divisao: 'iguais' };
    for (let i = 0; i < 7; i++) delete tips[K(new Date(2026, 10, 23 + i, 12))];
    tipsSemana['2026-11-23'] = 140;
    // Carla de férias a 5 e 6/11
    escala['2026-11-05'].c = { folga: true, ferias: true }; escala['2026-11-06'].c = { folga: true, ferias: true };
    return { staff: JSON.parse(JSON.stringify(staff)), turnos: JSON.parse(JSON.stringify(TURNOS)), escala, tips, tipsSemana, tipsCfg, docs: [] };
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
        appState.equipa = eq; eqSeg = new Date(2026, 10, 2); eqVista = 'tips'; switchTab('equipa');
    }, [o.eq || EQ(), o.perm || null]);
    await page.waitForTimeout(400);
    return page;
}
const num = t => parseFloat(String(t).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));

{
    const page = await abrir(1280, 900);
    const antes = await page.evaluate(() => JSON.stringify(appState.equipa));
    testar('Tips: botões Tips da semana · Painel (para quem gere)', await page.evaluate(() => [...document.querySelectorAll('#eq-corpo .tp-modo button')].map(b => b.textContent.trim()).join('|')) === 'Tips da semana|Painel');
    await page.click('#eq-corpo .tp-modo button:nth-child(2)'); await page.waitForTimeout(500);
    testar('Painel abre no mês da semana que estava a ver (novembro 2026)', /Novembro 2026/.test(await page.textContent('#eq-page .eq-semana')));
    // totais: o mesmo que somar as Tips semana a semana (eqCalcular) para os dias de novembro
    const esperado = await page.evaluate(() => {
        let tot = 0; const pess = {};
        for (let s = eqSegunda(new Date(2026, 10, 1)); eqKey(s) <= '2026-11-30'; s = eqMais(s, 7)) {
            const r = eqCalcular(s);
            if (r.cfg.modo === 'semana') { if (eqKey(eqMais(s, 3)).slice(0, 7) === '2026-11') { tot += r.total; Object.keys(r.res).forEach(id => pess[id] = (pess[id] || 0) + r.res[id].total); } continue; }
            r.ks.forEach((k, d) => { if (k.slice(0, 7) !== '2026-11') return; tot += r.porDia[d]; Object.keys(r.res).forEach(id => pess[id] = (pess[id] || 0) + r.res[id].dias[d]); });
        }
        // soma direta do que foi escrito (turnos) + semana
        let escrito = 0; Object.entries(appState.equipa.tips).forEach(([k, v]) => { if (k.slice(0, 7) === '2026-11') Object.values(v.t || {}).forEach(x => escrito += x); }); escrito += 140;
        return { tot: Math.round(tot * 100) / 100, escrito, pess };
    });
    const J = await page.evaluate(() => tpTeste.juntar(0));
    testar('total do mês = tudo o que foi escrito nas Tips (sem contar duas vezes)', Math.abs(J.total - esperado.escrito) < 0.005 && Math.abs(J.total - esperado.tot) < 0.005, [J.total, esperado]);
    testar('por pessoa = divisão das Tips, ao cêntimo', Object.keys(esperado.pess).every(id => Math.abs(J.pessoas[id].tips - esperado.pess[id]) < 0.005), [Object.fromEntries(Object.entries(J.pessoas).map(([id, p]) => [id, p.tips])), esperado.pess]);
    const kp = await page.evaluate(() => [...document.querySelectorAll('#eq-corpo .tp-kp > div')].map(d => d.textContent.replace(/\s+/g, ' ').trim()));
    testar('KPIs: tips, por dia com tips, por hora trabalhada, por turno trabalhado', /^Tips/.test(kp[0]) && /Por dia com tips/.test(kp[1]) && /Por hora trabalhada/.test(kp[2]) && /Por turno trabalhado/.test(kp[3]) && Math.abs(num(kp[0].split('€')[0]) - esperado.escrito) < 0.01, kp);
    testar('compara com o mês passado (outubro)', /vs mês passado/.test(kp[0]), kp[0]);
    const horas = await page.evaluate(() => Object.values(tpTeste.juntar(0).pessoas).reduce((a, p) => a + p.horas, 0));
    testar('por hora = tips ÷ horas da escala da equipa', Math.abs(num(kp[2].split('€')[0].replace('Por hora trabalhada', '')) - Math.round(esperado.escrito / horas * 100) / 100) < 0.011, [kp[2], esperado.escrito / horas]);
    const linhas = await page.evaluate(() => [...document.querySelectorAll('#eq-corpo table.tp-t tbody tr')].map(t => t.textContent.replace(/\s+/g, ' ').trim()));
    testar('tabela por pessoa com as 4 pessoas, ordenadas por tips', linhas.length === 4 && linhas.map(l => num(l.split('€')[0].replace(/^[^\d]+/, ''))).every((v, i, a) => !i || a[i - 1] >= v), linhas);
    testar('Carla de férias: menos dias na escala do que a Diogo', J.pessoas.c.dias === J.pessoas.d.dias - 2, [J.pessoas.c.dias, J.pessoas.d.dias]);
    const txt = await page.textContent('#eq-corpo');
    testar('melhores dias com quem estava na equipa', /Melhores dias/.test(txt) && await page.evaluate(() => { const it = document.querySelector('#eq-corpo .tp-card .tp-lst .it'); return /Sáb|Sex/.test(it.textContent) && /na equipa: /.test(it.textContent); }));
    testar('piores dias e média por dia da semana (melhor a verde, pior a amarelo)', /Piores dias/.test(txt) && await page.evaluate(() => !!document.querySelector('#eq-corpo .tp-sem .mx') && !!document.querySelector('#eq-corpo .tp-sem .mn')));
    testar('turnos: Jantar rende mais em média; melhor turno = sexta ao jantar, com quem estava no turno', await page.evaluate(() => { const c = [...document.querySelectorAll('#eq-corpo .tp-card')].find(x => /Turnos/.test(x.querySelector('h4').textContent)); const its = c.querySelectorAll('.tp-lst')[0].querySelectorAll('.it'); const melhor = c.querySelectorAll('.tp-lst')[1].querySelector('.it').textContent; return /Jantar/.test(its[0].textContent) && /Sex/.test(melhor) && /Jantar/.test(melhor) && /no turno: (Carla, )?Diogo/.test(melhor); }));
    testar('por hora de turno nos turnos', /por hora de turno/.test(txt));
    testar('aviso: dia com equipa e sem tips (12 nov)', /Sem tips registadas em dias com equipa escalada: Qui 12 nov/.test(txt), txt.match(/Dados em falta.{0,200}/));
    testar('aviso: semana só com o total não entra nos melhores dias', /só tem o total da semana/.test(txt));
    testar('os avisos não preenchem nada: dados iguais', (await page.evaluate(() => JSON.stringify(appState.equipa))) === antes);
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'tips-painel-computador.png'), fullPage: true });
    // semana e ano
    await page.click('#eq-corpo .tp-modo:nth-child(2) button:nth-child(1)'); await page.waitForTimeout(300);
    testar('Semana: 7 barras e "vs semana passada"', await page.evaluate(() => document.querySelectorAll('#eq-corpo .tp-graf .col').length === 7) && /semana passada/.test(await page.textContent('#eq-corpo')));
    await page.click('#eq-corpo .tp-modo:nth-child(2) button:nth-child(3)'); await page.waitForTimeout(500);
    const ano = await page.evaluate(() => tpTeste.juntar(0).total);
    const anoEsp = await page.evaluate(() => { let s = 0; Object.entries(appState.equipa.tips).forEach(([k, v]) => { if (k.slice(0, 4) === '2026') Object.values(v.t || {}).forEach(x => s += x); }); return s + 140; });
    testar('Ano 2026: 12 meses e o total do ano certo', await page.evaluate(() => document.querySelectorAll('#eq-corpo .tp-graf .col').length === 12) && Math.abs(ano - anoEsp) < 0.005, [ano, anoEsp]);
    // importar a folha com os mesmos valores não duplica
    await page.evaluate(() => eqTipsPer('mes')); await page.waitForTimeout(200);
    const t1 = await page.evaluate(() => tpTeste.juntar(0).total);
    await page.evaluate(() => { const e = appState.equipa; e.tips['2026-11-03'].t.alm = e.tips['2026-11-03'].t.alm; eqPintar(); });
    const t2 = await page.evaluate(() => tpTeste.juntar(0).total);
    testar('repor valores iguais (como a importação faz) não muda o total', t1 === t2);
    // sem tips: vazio claro
    await page.evaluate(() => eqTipsNav(-12)); await page.waitForTimeout(300);
    testar('mês sem tips: vazio claro, sem zeros inventados', await page.evaluate(() => !!document.querySelector('#eq-corpo .tp-vz') && !document.querySelector('#eq-corpo .tp-kp')));
    await page.evaluate(() => eqTipsNav(12)); await page.waitForTimeout(200);
    // voltar às Tips da semana
    await page.click('#eq-corpo .tp-modo button:first-child'); await page.waitForTimeout(300);
    testar('"Semana" volta às Tips da semana (grelha para escrever)', await page.evaluate(() => !!document.querySelector('#eq-corpo table.eq-t') && !document.querySelector('#eq-corpo .tp-kp')));
    await page.close();
}
{   // a equipa não vê o painel (só quem gere)
    const page = await abrir(1280, 900, { perm: 'ver' });
    testar('quem só vê: sem botão Painel', await page.evaluate(() => !document.querySelector('#eq-corpo .tp-modo')));
    await page.evaluate(() => eqTipsPainel(true)); await page.waitForTimeout(300);
    testar('quem só vê: mesmo forçado, não abre o painel', await page.evaluate(() => !document.querySelector('#eq-corpo .tp-kp')));
    await page.close();
}
{   // telemóvel
    const page = await abrir(390, 844);
    await page.evaluate(() => eqTipsPainel(true)); await page.waitForTimeout(500);
    testar('telemóvel: cabe no ecrã (sem deslizar a página para o lado)', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && !!document.querySelector('#eq-corpo .tp-kp')));
    if (CAPS) { await page.evaluate(() => document.getElementById('eq-page').scrollIntoView()); await page.screenshot({ path: path.join(CAPS, 'tips-painel-telemovel.png'), fullPage: true }); }
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
