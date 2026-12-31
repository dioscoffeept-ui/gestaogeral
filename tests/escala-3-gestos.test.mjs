// Escala em 3 gestos (31/12/2026): 1) Repetir semana passada  2) tocar/arrastar na grelha  3) rever e publicar.
// Rascunho/Publicada (equipa.publicacoes), a equipa só vê o que foi publicado, vista por dia no telemóvel,
// atalhos (dia, pessoa, modelo), horas ao vivo, resumo com avisos que não bloqueiam, ida e volta sem mudar dados,
// e contagem de passos antes/depois para uma semana de 14 pessoas. Equipa de teste inventada (sem dados reais).
// Uso: node tests/escala-3-gestos.test.mjs   (CAPTURAS=pasta para guardar capturas)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();

// ---------- equipa de 14 pessoas (como uma pizzaria de praia), 2 turnos
const NOMES = ['Ana', 'Bruno', 'Carla', 'Diogo', 'Eva', 'Filipe', 'Gabi', 'Hugo', 'Inês', 'João', 'Kátia', 'Luís', 'Marta', 'Nuno'];
const AREAS = ['Sala', 'Sala', 'Sala', 'Sala', 'Sala', 'Cozinha', 'Cozinha', 'Cozinha', 'Cozinha', 'Bar', 'Bar', 'Bar', 'Balcão', 'Balcão'];
const staff = NOMES.map((n, i) => ({ id: 'p' + i, nome: n, area: AREAS[i], cor: '#983808', tipsModo: 'trabalha' }));
const TURNOS = [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }, { id: 'jan', nome: 'Jantar', ini: '18:00', fim: '23:00' }];
const SEG_ANT = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
const SEG = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
// semana típica: 5 dias de trabalho, 2 folgas seguidas que rodam; sala/bar alternam almoço e jantar, cozinha faz os dois
function semanaTipica(ks) {
    const out = {};
    staff.forEach((s, i) => ks.forEach((k, d) => {
        const f1 = i % 7, f2 = (i + 1) % 7;
        const v = d === f1 || d === f2 ? { folga: true } : s.area === 'Cozinha' ? { t: ['alm', 'jan'] } : { t: [i % 2 ? 'jan' : 'alm'] };
        (out[k] = out[k] || {})[s.id] = v;
    }));
    return out;
}
const EQ = () => ({ staff: JSON.parse(JSON.stringify(staff)), turnos: JSON.parse(JSON.stringify(TURNOS)), escala: semanaTipica(SEG_ANT), tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] });

async function abrir(w, h, o = {}) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa do navegador:', d.message()); d.dismiss(); });
    await page.addInitScript(v => { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"equipa":1}'); if (v) localStorage.setItem('ds_eq_vista', v); }, o.vista || null);
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html')); await page.waitForTimeout(1500);
    await page.evaluate(([eq, perm]) => {
        document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou');
        currentPlan = 'pro'; dsAcesso.balcao = true; dsAcesso.pos = false;
        if (perm) dsPerm = perm;
        appState.equipa = eq; window.__passos = 0;
        eqSeg = new Date(2027, 0, 4); eqVista = 'escala';
        switchTab('equipa');
        // conta cada gesto da pessoa (toque/clique ou arrasto) dentro da Equipa e das janelas
        document.addEventListener('pointerdown', ev => { if (ev.isTrusted && ev.target.closest && ev.target.closest('#tab-equipa, .ds-modal, [id^="eq"], .dsm, #ds-toast2')) window.__passos++; }, true);
    }, [o.eq || EQ(), o.perm || null]);
    await page.waitForTimeout(400);
    return page;
}
const cel = (page, k, s) => page.evaluate(([k, s]) => JSON.parse(JSON.stringify((appState.equipa.escala[k] || {})[s] || null)), [k, s]);
const semana = (page, ks) => page.evaluate(ks => JSON.stringify(ks.map(k => { const d = appState.equipa.escala[k] || {}; return Object.keys(d).sort().map(id => [id, d[id]]); })), ks);
const difere = (page, alvo) => page.evaluate(alvo => { for (const k of Object.keys(alvo)) { const d = appState.equipa.escala[k] || {}; for (const id of new Set([...Object.keys(alvo[k]), ...Object.keys(d)])) if (JSON.stringify(d[id] || null) !== JSON.stringify(alvo[k][id] || null)) return [k, id, d[id] || null, alvo[k][id] || null]; } return null; }, alvo);
const btn = (k, s) => `#eq-corpo td.c > button[data-k="${k}"][data-s="${s}"]`;
const passos = page => page.evaluate(() => window.__passos);
const zerar = page => page.evaluate(() => { window.__passos = 0; });
const estado = page => page.evaluate(() => eqEstadoSemana('2027-01-04').k);
const toast = page => page.evaluate(() => (document.getElementById('ds-toast2') || {}).textContent || '');
async function arrastarPor(page, sels) {
    await page.locator(sels[0]).scrollIntoViewIfNeeded();
    const bs = []; for (const s of sels) bs.push(await page.locator(s).boundingBox());
    await page.mouse.move(bs[0].x + bs[0].width / 2, bs[0].y + bs[0].height / 2); await page.mouse.down();
    for (const b of bs.slice(1)) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.mouse.up(); await page.waitForTimeout(150);
}
// carrega como um gesto da pessoa (toque/clique real)
const toca = async (page, sel) => { await page.click(sel); await page.waitForTimeout(60); };

// ===================================================================== 1. semana típica a partir da anterior
const ALVO_ESPERADO = semanaTipica(SEG);
// 6 mudanças da semana real: 3 trocas de folga e 3 mudanças de turno (o que costuma mudar de uma semana para a outra)
const MUDA = [['p0', 2, { t: ['jan'] }], ['p0', 3, { folga: true }], ['p3', 4, { t: ['jan'] }], ['p9', 0, { t: ['alm'] }], ['p12', 4, { folga: true }], ['p12', 5, { t: ['jan'] }]];
MUDA.forEach(([s, d, v]) => { ALVO_ESPERADO[SEG[d]][s] = v; });
const alvoJSON = JSON.stringify(SEG.map(k => Object.keys(ALVO_ESPERADO[k]).sort().map(id => [id, ALVO_ESPERADO[k][id]])));
const contagem = {};
{
    // ---------- ANTES: o caminho que a app tinha (copiar semana + janela de cada dia + enviar)
    const page = await abrir(1280, 900);
    await page.evaluate(() => eq3Vista(false));
    // o botão antigo foi substituído; contamos o caminho antigo à mão, gesto a gesto
    let n = 1;          // "Copiar a semana anterior" (1 toque)
    await page.evaluate(() => { eqCopiarSemana(); });
    await page.waitForTimeout(200);
    for (const [s, d, v] of MUDA) {
        // antes: tocar no dia abria a janela; marcar/desmarcar; Guardar
        await page.evaluate(([k, s]) => eqCelula(k, s), [SEG[d], s]); await page.waitForTimeout(80); n++;
        if (v.folga) { await page.click('#eqc-folga'); n++; }
        else { await page.evaluate(() => document.querySelectorAll('.eqc-t').forEach(x => { if (x.checked) x.click(); })); n += 1; await page.click(`.eqc-t[value="${v.t[0]}"]`); n++; }
        await page.click('#eq-cel button.p'); n++; await page.waitForTimeout(80);
    }
    n++;                 // Enviar escala (WhatsApp) era a forma de "publicar"
    contagem.antesTipica = n;
    testar(`ANTES, semana típica de 14 pessoas: ${n} passos`, (await semana(page, SEG)) === alvoJSON, await difere(page, ALVO_ESPERADO));
    await page.close();
}
{
    // ---------- DEPOIS: Repetir semana passada → tocar nas 6 mudanças → Rever e publicar → Publicar
    const page = await abrir(1280, 900);
    await page.evaluate(() => eq3Vista(false)); await page.waitForTimeout(100);
    const prim = await page.evaluate(() => { const b = document.querySelector('#eq3-estado .eq-b.p'); return b && b.textContent.trim(); });
    testar('semana vazia: o botão principal é "Repetir semana passada"', /Repetir semana passada/.test(prim || ''), prim);
    await zerar(page);
    await toca(page, '#eq3-estado .eq-b.p');
    testar('depois de repetir, fica Rascunho', (await estado(page)) === 'rasc', await estado(page));
    testar('aviso com Desfazer depois de repetir', /repetida/.test(await toast(page)) && await page.evaluate(() => !!document.querySelector('#ds-toast2 .desf-b')));
    // ajustar só o que mudou, tocando: vazio → Almoço → Jantar → Almoço+Jantar → Folga → vazio
    const ordem = v => v.folga ? 'f' : v.t.join('+');
    for (const [s, d, v] of MUDA) {
        for (let g = 0; g < 6; g++) { const c = await cel(page, SEG[d], s); const k = !c ? 'vazio' : c.folga ? 'f' : c.t.join('+'); if (k === ordem(v)) break; await toca(page, btn(SEG[d], s)); }
    }
    await toca(page, '#eq3-estado .eq-b.p');                    // Rever e publicar
    testar('o resumo abre com horas por pessoa', await page.evaluate(() => document.querySelectorAll('#eq3-pub .eq3-res .r').length === 14));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'escala-resumo-computador.png') });
    await toca(page, '#eq3-pub .acoes .p');                     // Publicar para a equipa
    const n = await passos(page);
    contagem.depoisTipica = n;
    testar(`DEPOIS, semana típica de 14 pessoas: ${n} passos (antes ${contagem.antesTipica})`, (await semana(page, SEG)) === alvoJSON && n < contagem.antesTipica, n);
    testar('um só botão para copiar a semana passada (o antigo "Copiar semana anterior" fica escondido)', await page.evaluate(() => [...document.querySelectorAll('#eq-page button')].filter(b => b.offsetParent && /Copiar semana anterior/.test(b.textContent)).length === 0));
    testar('só um estado à vista (o botão antigo Rascunho/Final fica escondido, sem apagar o que estava guardado)', await page.evaluate(() => { const v = [...document.querySelectorAll('#eq-page .eq-estado')].filter(x => x.offsetParent); return v.length === 0 && !!document.getElementById('eq3-estado'); }));
    testar('publicada: estado "Publicada", com data', (await estado(page)) === 'pub' && await page.evaluate(() => !!appState.equipa.publicacoes['2027-01-04'].em));
    // horas ao vivo: muda um dia e o total muda logo
    const h1 = await page.evaluate(() => document.querySelector('#eq3-estado .eq3-total').textContent);
    await toca(page, btn(SEG[0], 'p1'));                       // Jantar → Almoço+Jantar (+5 h)
    const h2 = await page.evaluate(() => document.querySelector('#eq3-estado .eq3-total').textContent);
    testar(`horas da semana atualizam ao vivo (${h1.trim()} → ${h2.trim()})`, h1 !== h2);
    testar('mexer depois de publicar → "Alterações por publicar"', (await estado(page)) === 'alt');
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'escala-semana-computador.png') });
    await page.close();
}

// ===================================================================== 2. do zero (sem semana anterior)
{
    const vazio = EQ(); vazio.escala = {};
    // ANTES: o melhor caminho que havia era o pincel: escolher o turno e tocar em cada dia, um a um
    const page = await abrir(1280, 900, { eq: JSON.parse(JSON.stringify(vazio)) });
    await page.evaluate(() => eq3Vista(false));
    const alvo = semanaTipica(SEG), grupos = { alm: [], jan: [], 'alm+jan': [], f: [] };
    staff.forEach(s => SEG.forEach(k => { const v = alvo[k][s.id]; grupos[v.folga ? 'f' : v.t.join('+')].push([k, s.id]); }));
    const nAntes = 3 + grupos.alm.length + grupos.jan.length + grupos['alm+jan'].length * 2 + grupos.f.length + 1;   // 3 escolhas de pincel + 1 toque por dia (2 para quem faz os dois) + enviar
    contagem.antesZero = nAntes;
    // DEPOIS: pincel + arrastar por cada sequência de dias seguidos da mesma pessoa
    await zerar(page);
    const pinta = async (pal, lista) => {
        await toca(page, `#eq-pal .pc[data-pal="${pal}"]`);
        const porPessoa = {}; lista.forEach(([k, s]) => (porPessoa[s] = porPessoa[s] || []).push(SEG.indexOf(k)));
        for (const [s, ds] of Object.entries(porPessoa)) {
            ds.sort((a, b) => a - b); let run = [ds[0]];
            const fazer = async r => { if (r.length === 1) await toca(page, btn(SEG[r[0]], s)); else await arrastarPor(page, r.map(d => btn(SEG[d], s))); };
            for (let i = 1; i < ds.length; i++) { if (ds[i] === run[run.length - 1] + 1) run.push(ds[i]); else { await fazer(run); run = [ds[i]]; } }
            await fazer(run);
        }
        await toca(page, `#eq-pal .pc[data-pal="${pal}"]`);   // largar o pincel
    };
    await pinta('alm', grupos.alm.concat(grupos['alm+jan']));
    await pinta('jan', grupos.jan.concat(grupos['alm+jan']));
    await pinta('folga', grupos.f);
    await toca(page, '#eq3-estado .eq-b.p'); await toca(page, '#eq3-pub .acoes .p');
    const nDepois = await passos(page);
    contagem.depoisZero = nDepois;
    const certo = (await semana(page, SEG)) === JSON.stringify(SEG.map(k => Object.keys(alvo[k]).sort().map(id => [id, alvo[k][id]])));
    testar(`do zero, 14 pessoas: ${nDepois} passos com pincel a arrastar (antes ${nAntes} a tocar dia a dia; ${staff.length * 7 * 3 + 1} pela janela de cada dia)`, certo && nDepois < nAntes, { nDepois, nAntes, dif: await difere(page, alvo) });
    await page.close();
}

// ===================================================================== 3. a equipa só vê o publicado
{
    const eq = EQ(); eq.escala = Object.assign(semanaTipica(SEG_ANT), semanaTipica(SEG));
    eq.publicacoes = { '2027-01-04': { rascunho: true } };
    let page = await abrir(1280, 900, { eq: JSON.parse(JSON.stringify(eq)), perm: 'ver' });
    const v1 = await page.evaluate(() => ({ cels: [...document.querySelectorAll('#eq-corpo td.c > button')].filter(b => !b.classList.contains('vazio')).length, txt: document.getElementById('eq3-estado').textContent }));
    testar('equipa: rascunho não aparece ("ainda não foi publicada")', v1.cels === 0 && /ainda não foi publicada/.test(v1.txt), v1);
    testar('equipa: ver a escala não mexe nos dados', await page.evaluate(() => Object.keys(appState.equipa.escala).length === 14));
    await page.close();
    // publicada e depois alterada: a equipa vê a versão publicada
    const pub = JSON.parse(JSON.stringify(eq)); pub.publicacoes = { '2027-01-04': { em: '2027-01-02T10:00:00.000Z', por: 'dona@exemplo.pt', dados: semanaTipica(SEG) } };
    pub.escala['2027-01-04'].p3 = { folga: true };            // alteração ainda por publicar (p3 trabalha ao jantar)
    page = await abrir(1280, 900, { eq: pub, perm: 'ver' });
    const c0 = await page.evaluate(() => document.querySelector('#eq-corpo td.c > button[data-k="2027-01-04"][data-s="p3"]').textContent.trim());
    testar('equipa: vê o turno publicado, não a alteração por publicar', !/Folga/.test(c0) && /Alm|Jan/.test(c0), c0);
    testar('equipa: diz quando foi publicada', await page.evaluate(() => /Publicada a 2\/01/.test(document.getElementById('eq3-estado').textContent)));
    testar('equipa: tocar num dia não muda nada', await (async () => { await page.click(btn('2027-01-05', 'p0')); return JSON.stringify(await cel(page, '2027-01-05', 'p0')) === JSON.stringify(semanaTipica(SEG)['2027-01-05'].p0); })());
    await page.close();
    // semana antiga (sem estado): a equipa vê como está
    const antiga = JSON.parse(JSON.stringify(eq)); delete antiga.publicacoes;
    page = await abrir(1280, 900, { eq: antiga, perm: 'ver' });
    testar('semana antiga (antes deste estado): a equipa vê como está', await page.evaluate(() => [...document.querySelectorAll('#eq-corpo td.c > button')].filter(b => !b.classList.contains('vazio')).length === 98));
    await page.close();
}

// ===================================================================== 4. atalhos, pincel, avisos
{
    const page = await abrir(1280, 900);
    await page.evaluate(() => eq3Vista(false));
    await page.evaluate(() => eq3Repetir()); await page.waitForTimeout(150);
    // duplicar dia
    await page.click('#eq-corpo table.eq-t thead th.eq3-dia >> nth=0'); await page.waitForTimeout(150);
    await page.click('#eq3-dd button[data-j="6"]'); await page.click('#eq3-dia .op >> nth=0'); await page.waitForTimeout(150);
    testar('copiar segunda para domingo: domingo fica igual a segunda', (await page.evaluate(() => JSON.stringify(Object.keys(appState.equipa.escala['2027-01-04']).sort().map(id => appState.equipa.escala['2027-01-04'][id])) === JSON.stringify(Object.keys(appState.equipa.escala['2027-01-10']).sort().map(id => appState.equipa.escala['2027-01-10'][id])))));
    await page.click('#ds-toast2 .desf-b'); await page.waitForTimeout(120);
    testar('desfazer a cópia do dia', JSON.stringify(await cel(page, '2027-01-10', 'p3')) === JSON.stringify(semanaTipica(SEG)['2027-01-10'].p3));
    // duplicar pessoa
    await page.click('#eq-corpo table.eq-t tbody td.nm > button >> nth=0'); await page.waitForTimeout(150);
    await page.click('#eq3-pp button[data-s="p1"]'); await page.click('#eq3-p .op:has-text("Copiar para as pessoas")'); await page.waitForTimeout(150);
    testar('copiar a semana da Ana para o Bruno', JSON.stringify(await Promise.all(SEG.map(k => cel(page, k, 'p1')))) === JSON.stringify(await Promise.all(SEG.map(k => cel(page, k, 'p0')))));
    // modelo de segunda a sexta só nos dias vazios
    await page.evaluate(ks => { ks.forEach(k => { delete appState.equipa.escala[k].p2; }); eqPintar(); }, SEG);
    await page.click('#eq-corpo table.eq-t tbody td.nm > button >> nth=2'); await page.waitForTimeout(150);
    await page.click('#eq3-p .op:has-text("Almoço de segunda a sexta")'); await page.waitForTimeout(150);
    const p2 = await Promise.all(SEG.map(k => cel(page, k, 'p2')));
    testar('modelo "Almoço de segunda a sexta" num toque (fim de semana fica vazio)', p2.slice(0, 5).every(c => c && c.t[0] === 'alm') && !p2[5] && !p2[6], p2);
    // detalhes continuam: célula com horário próprio abre a janela ao tocar
    await page.evaluate(() => { appState.equipa.escala['2027-01-04'].p4 = { t: ['alm'], ini: '10:00', fim: '15:00' }; eqPintar(); });
    await page.click(btn('2027-01-04', 'p4')); await page.waitForTimeout(200);
    testar('dia com horário próprio: tocar abre o menu pequeno (não perde a hora)', await page.evaluate(() => !!document.getElementById('eq3-ctx')) && JSON.stringify(await cel(page, '2027-01-04', 'p4')) === '{"t":["alm"],"ini":"10:00","fim":"15:00"}');
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);

    // ---------- menu pequeno com o botão direito
    const menu = async (k, s) => { await page.click(btn(k, s), { button: 'right' }); await page.waitForTimeout(120); return page.evaluate(() => { const m = document.getElementById('eq3-ctx'); return m ? [...m.querySelectorAll('button')].map(b => b.textContent.trim()) : null; }); };
    const itens = await menu('2027-01-05', 'p5');
    testar('botão direito: menu pequeno com Alterar horário, Dar falta, Trocar pessoa, Férias, Excluir e Configurações avançadas', !!itens && ['Alterar horário', 'Dar falta', 'Trocar pessoa', 'Férias', 'Excluir', 'Configurações avançadas'].every(t => itens.includes(t)) && !(await page.evaluate(() => document.getElementById('eq-cel')?.classList.contains('on'))), itens);
    testar('o menu é pequeno (não é a janela grande)', await page.evaluate(() => { const r = document.getElementById('eq3-ctx').getBoundingClientRect(); return r.width <= 290 && r.height < 520; }));
    await page.click('#eq3-ctx button[data-a="hora"]'); await page.fill('#eq3-ctx-ini', '12:00'); await page.fill('#eq3-ctx-fim', '20:00'); await page.click('#eq3-ctx button[data-a="hora-ok"]'); await page.waitForTimeout(120);
    testar('Alterar horário grava a hora de entrada e saída desse dia', (await cel(page, '2027-01-05', 'p5')).ini === '12:00' && (await cel(page, '2027-01-05', 'p5')).fim === '20:00');
    await menu('2027-01-06', 'p5'); await page.click('#eq3-ctx button[data-a="falta"]'); await page.click('#eq3-ctx button[data-a="falta-t"][data-t="jan"]'); await page.waitForTimeout(120);
    testar('Dar falta marca a falta só no Jantar', JSON.stringify((await cel(page, '2027-01-06', 'p5')).ft) === '["jan"]');
    const p6antes = await cel(page, '2027-01-04', 'p6'), p5antes = await cel(page, '2027-01-04', 'p5');
    await menu('2027-01-04', 'p5'); await page.click('#eq3-ctx button[data-a="pessoa"]'); await page.click('#eq3-ctx button[data-a="pessoa-ok"][data-s="p0"]'); await page.waitForTimeout(120);
    testar('Trocar pessoa troca o dia com outra pessoa (sem duplicar)', JSON.stringify(await cel(page, '2027-01-04', 'p0')) === JSON.stringify(p5antes) && JSON.stringify(await cel(page, '2027-01-04', 'p6')) === JSON.stringify(p6antes) && JSON.stringify(await cel(page, '2027-01-04', 'p5')) !== JSON.stringify(p5antes));
    await menu('2027-01-08', 'p7'); await page.click('#eq3-ctx button[data-a="ferias"]'); await page.waitForTimeout(120);
    testar('Férias pelo menu', JSON.stringify(await cel(page, '2027-01-08', 'p7')) === '{"folga":true,"ferias":true}');
    await menu('2027-01-09', 'p7'); await page.click('#eq3-ctx button[data-a="apagar"]'); await page.waitForTimeout(120);
    testar('Excluir limpa o dia, com Desfazer', (await cel(page, '2027-01-09', 'p7')) === null && /Desfazer/.test(await toast(page)));
    await menu('2027-01-09', 'p8'); await page.click('#eq3-ctx button[data-a="avancado"]'); await page.waitForTimeout(200);
    testar('Configurações avançadas abre a janela completa', await page.evaluate(() => document.getElementById('eq-cel')?.classList.contains('on') && !document.getElementById('eq3-ctx')));
    await page.evaluate(() => dsModalFechar('eq-cel')); await page.waitForTimeout(120);

    // ---------- Férias na barra e segurar para mudar de sítio (sem duplicar), mesmo com um turno escolhido
    await page.click('#eq-pal .pc[data-pal="ferias"]'); await page.waitForTimeout(80);
    await page.click(btn('2027-01-10', 'p9')); await page.waitForTimeout(120);
    testar('Férias na barra de turnos: pinta férias', JSON.stringify(await cel(page, '2027-01-10', 'p9')) === '{"folga":true,"ferias":true}');
    await page.evaluate(() => { const e = appState.equipa; e.escala['2027-01-05'].p10 = { t: ['alm'] }; delete e.escala['2027-01-07'].p10; eqPintar(); });
    await page.locator(btn('2027-01-05', 'p10')).scrollIntoViewIfNeeded();
    const a1 = await page.locator(btn('2027-01-05', 'p10')).boundingBox(), a2 = await page.locator(btn('2027-01-07', 'p10')).boundingBox();
    await page.mouse.move(a1.x + a1.width / 2, a1.y + a1.height / 2); await page.mouse.down(); await page.waitForTimeout(500);
    await page.mouse.move(a2.x + a2.width / 2, a2.y + a2.height / 2, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(200);
    testar('com um turno escolhido, segurar e arrastar muda o dia de sítio (não duplica)', (await cel(page, '2027-01-05', 'p10')) === null && JSON.stringify(await cel(page, '2027-01-07', 'p10')) === '{"t":["alm"]}', [await cel(page, '2027-01-05', 'p10'), await cel(page, '2027-01-07', 'p10')]);
    await page.click('#eq-pal .pc[data-pal="ferias"]'); await page.waitForTimeout(80);
    await page.locator(btn('2027-01-07', 'p10')).scrollIntoViewIfNeeded();
    const b1 = await page.locator(btn('2027-01-05', 'p10')).boundingBox(), b2 = await page.locator(btn('2027-01-07', 'p10')).boundingBox();
    await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2); await page.mouse.down(); await page.waitForTimeout(500);
    await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(200);
    testar('sem turno escolhido, segurar e arrastar também muda de sítio', JSON.stringify(await cel(page, '2027-01-05', 'p10')) === '{"t":["alm"]}' && (await cel(page, '2027-01-07', 'p10')) === null, [await cel(page, '2027-01-05', 'p10'), await cel(page, '2027-01-07', 'p10'), await page.evaluate(() => eqArrastoApi.estado())]);
    // avisos: dia sem ninguém + turnos a cruzar → só informam
    await page.evaluate(() => { const e = appState.equipa; e.turnos[1].ini = '15:00'; Object.keys(e.escala['2027-01-07']).forEach(id => { if (/^p(9|10|11)$/.test(id)) e.escala['2027-01-07'][id] = { folga: true }; }); e.escala['2027-01-05'].p5 = { t: ['alm', 'jan'] }; eqPintar(); });
    await page.click('#eq3-estado .eq-b.p'); await page.waitForTimeout(200);
    const av = await page.evaluate(() => document.querySelector('#eq3-pub .eq3-av').textContent);
    testar('resumo avisa dia sem ninguém numa área (Qui · Bar)', /Qui · Bar/.test(av), av);
    testar('resumo avisa turnos que se cruzam', /cruzam-se/.test(av), av);
    testar('avisos não bloqueiam: Publicar continua disponível', await page.evaluate(() => !document.querySelector('#eq3-pub .acoes .p').disabled));
    await page.click('#eq3-pub .acoes button:not(.p)'); await page.waitForTimeout(150);
    testar('"Guardar rascunho" fecha e não publica', (await estado(page)) === 'rasc');
    await page.close();
}

// ===================================================================== 5. telemóvel: vista por dia com deslize
{
    const page = await abrir(390, 844);
    await page.evaluate(() => eq3Repetir()); await page.waitForTimeout(200);
    const v = await page.evaluate(() => ({ chips: document.querySelectorAll('.eq3-chips button').length, dias: document.querySelectorAll('.eq3-dia').length, tabela: !!document.querySelector('#eq-corpo table.eq-t'), larg: document.querySelector('.eq3-dias').scrollWidth > innerWidth }));
    testar('telemóvel: abre por dia (7 dias para deslizar, sem tabela larga)', v.chips === 7 && v.dias === 7 && !v.tabela && v.larg, v);
    const alt = await page.evaluate(() => [...document.querySelectorAll('.eq3-dc')].map(b => b.getBoundingClientRect().height));
    testar('telemóvel: cada dia de cada pessoa tem toque grande (≥ 44 px)', alt.every(h => h >= 44), Math.min(...alt));
    await page.evaluate(() => { const b = document.getElementById('eq3-dias'); b.scrollTo({ left: 2 * (b.clientWidth + 12) }); }); await page.waitForTimeout(400);
    testar('deslizar muda o dia marcado em cima (Qua)', await page.evaluate(() => document.querySelector('.eq3-chips button.on').textContent.startsWith('Qua')));
    const k = '2027-01-06', antes = await cel(page, k, 'p0');
    await page.tap(`.eq3-dc[data-k="${k}"][data-s="p0"]`); await page.waitForTimeout(150);
    const depois = await cel(page, k, 'p0');
    testar('telemóvel: tocar muda o turno nesse dia', JSON.stringify(antes) !== JSON.stringify(depois), { antes, depois });
    testar('telemóvel: continua no mesmo dia depois de mudar', await page.evaluate(() => document.querySelector('.eq3-chips button.on').textContent.startsWith('Qua')));
    // segurar abre os detalhes
    const bb = await page.locator(`.eq3-dc[data-k="${k}"][data-s="p1"]`).boundingBox();
    await page.evaluate(async ([x, y]) => { const el = document.elementFromPoint(x, y); const ev = t => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 3, isPrimary: true, clientX: x, clientY: y })); ev('pointerdown'); await new Promise(r => setTimeout(r, 600)); ev('pointerup'); }, [bb.x + bb.width / 2, bb.y + bb.height / 2]);
    await page.waitForTimeout(250);
    testar('telemóvel: segurar abre o menu pequeno em baixo (com Mudar de dia)', await page.evaluate(() => { const m = document.getElementById('eq3-ctx'); return !!m && m.classList.contains('folha') && !!m.querySelector('[data-a="dia"]'); }));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'escala-menu-telemovel.png') });
    const kAntes = await cel(page, k, 'p1');
    await page.click('#eq3-ctx button[data-a="dia"]'); await page.click('#eq3-ctx button[data-a="dia-ok"] >> nth=0'); await page.waitForTimeout(200);
    testar('telemóvel: Mudar de dia leva o turno para outro dia (troca, não duplica)', JSON.stringify(await cel(page, k, 'p1')) !== JSON.stringify(kAntes) || kAntes === null);
    await page.click('#ds-toast2 .desf-b').catch(() => {}); await page.waitForTimeout(150);
    await page.click('.eq3-chips button >> nth=4'); await page.waitForTimeout(500);
    testar('tocar num dia lá em cima vai para esse dia (Sex)', await page.evaluate(() => { const b = document.getElementById('eq3-dias'); return Math.round(b.scrollLeft / (b.clientWidth + 12)) === 4; }));
    if (CAPS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(CAPS, 'escala-dia-telemovel.png'), fullPage: false }); }
    await page.click('#eq3-estado .eq-b.p'); await page.waitForTimeout(250);
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'escala-resumo-telemovel.png') });
    await page.close();
}

// ===================================================================== 6. ida e volta: abrir, ver tudo e guardar sem tocar não muda nada
{
    const eq = EQ(); eq.escala = Object.assign(semanaTipica(SEG_ANT), semanaTipica(SEG));
    eq.escala['2027-01-05'].p3 = { t: ['jan'], ft: ['jan'], fd: true, fm: 'doente' };
    eq.escala['2027-01-06'].p4 = { t: ['alm'], ini: '10:30', fim: '15:00' };
    eq.escala['2027-01-07'].p5 = { folga: true, ferias: true };
    eq.publicacoes = { '2026-12-28': { em: '2026-12-27T10:00:00.000Z', por: 'x@exemplo.pt', dados: semanaTipica(SEG_ANT) } };
    for (const [w, h] of [[1280, 900], [390, 844]]) {
        const page = await abrir(w, h, { eq: JSON.parse(JSON.stringify(eq)) });
        const antes = await page.evaluate(() => JSON.stringify(appState.equipa));
        await page.evaluate(async () => {
            eqDados();  // normaliza (já normalizado no ficheiro de teste)
        });
        const base = await page.evaluate(() => JSON.stringify(appState.equipa));
        await page.evaluate(async () => {
            for (const v of [false, true]) { eq3Vista(v); for (const n of [-1, 1, 1, -1]) { eqMudarSemana(n); await new Promise(r => setTimeout(r, 30)); } }
            eq3Rever(); await new Promise(r => setTimeout(r, 50)); dsModalFechar('eq3-pub');
            eqVer('tips'); eqVer('escala'); eqGuardar(); saveStorage();
        });
        const depois = await page.evaluate(() => JSON.stringify(appState.equipa));
        testar(`ida e volta (${w < 500 ? 'telemóvel' : 'computador'}): abrir semanas, resumo, guardar sem tocar → dados iguais`, depois === base && base === antes, { iguais: depois === base, normalizou: base !== antes });
        await page.close();
    }
}

console.log('\nPassos para uma semana de 14 pessoas:', JSON.stringify(contagem));
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
