// Controlo horário da equipa (01/01/2027): Equipa → Horário.
// Simula o servidor (as regras do servidor têm prova própria em scripts/ponto-servidor.sql): entrada/saída/pausa no
// telemóvel da pessoa com localização só no momento, QR que muda, etiqueta NFC, aparelho do restaurante com PIN,
// correções com histórico, atrasos e horas vs escala, Excel, esquecimento da saída, e a equipa só vê os seus registos.
// Uso: node tests/horario.test.mjs   (CAPTURAS=pasta para guardar capturas)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
// relógio fixo: o teste corre sempre "hoje às 18:30" (depois do turno 11:00–16:00 e do limite de 2 h para a saída automática),
// no Node (servidor simulado) e na página, para não depender da hora a que corre
const REAL = Date, ALVO = (() => { const d = new REAL(); d.setHours(18, 30, 0, 0); return d.getTime(); })(), OFF = ALVO - REAL.now();
globalThis.Date = class extends REAL { constructor(...a) { if (a.length) super(...a); else super(REAL.now() + OFF); } static now() { return REAL.now() + OFF; } };
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPS = process.env.CAPTURAS || ''; if (CAPS) fs.mkdirSync(CAPS, { recursive: true });
let falhas = 0, ok = 0;
const testar = (nome, cond, info) => { if (cond) { ok++; console.log('✓', nome); } else { falhas++; console.log('✗', nome, info !== undefined ? JSON.stringify(info) : ''); } };
const browser = await chromium.launch();
const SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co', SITE = 'https://diostock.pt/';
const HTML = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const DONO = '11111111-2222-4333-8444-555555555555', MEMBRO = '99999999-2222-4333-8444-555555555555';
const REST = { lat: 38.7000, lng: -9.4000 };
const hoje = new Date(); const kHoje = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
const segDe = d => { const x = new Date(d); const w = (x.getDay() + 6) % 7; x.setDate(x.getDate() - w); x.setHours(0, 0, 0, 0); return x; };
const kDe = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const KS = Array.from({ length: 7 }, (_, i) => { const d = segDe(hoje); d.setDate(d.getDate() + i); return kDe(d); });
const dist = (a, b) => { const R = 6371000, r = x => x * Math.PI / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

function dados() {
    const staff = [{ id: 'sA', nome: 'Ana', area: 'Sala', email: 'dona@exemplo.pt' }, { id: 'sB', nome: 'Bruno', area: 'Sala', email: 'bruno@exemplo.pt' }, { id: 'sC', nome: 'Carla', area: 'Cozinha' }];
    const escala = {}; Array.from({ length: 14 }, (_, i) => { const d = segDe(hoje); d.setDate(d.getDate() - 7 + i); return kDe(d); }).forEach(k => { escala[k] = { sA: { t: ['alm'] }, sB: { t: ['alm'] }, sC: { t: ['alm'] } }; });   // esta semana e a anterior
    return { recipes: [{ id: 'r1', name: 'Expresso', category: 'BAR', ingredients: [], steps: [] }], inventory: [], suppliers: [], sales: [], perfil: {},
        equipa: { staff, turnos: [{ id: 'alm', nome: 'Almoço', ini: '11:00', fim: '16:00' }], escala, tips: {}, tipsSemana: {}, tipsCfg: {}, docs: [] } };
}
// ---------------------------------------------------------------- servidor simulado (mesmas regras do SQL, em pequeno)
function servidor() {
    const S = { dados: dados(), cfg: null, regs: [], pins: {}, codigo: '482913', tag: 'a1b2c3d4e5f60718293a4b5c', chamadas: [], coords: [] };
    const pessoaDe = email => (S.dados.equipa.staff.find(s => (s.email || '').toLowerCase() === (email || '').toLowerCase()) || {}).id || null;
    const efetivos = l => { const c = new Set(l.filter(r => r.corrige_id).map(r => r.corrige_id)); return l.filter(r => !c.has(r.id) && !r.anulado).sort((a, b) => a.em.localeCompare(b.em)); };
    const seguinte = (ult, t) => ({ entrada: !ult || ult.tipo === 'saida', saida: !!ult && ['entrada', 'volta', 'pausa'].includes(ult.tipo), pausa: !!ult && ['entrada', 'volta'].includes(ult.tipo), volta: !!ult && ult.tipo === 'pausa' })[t];
    const nome = id => (S.dados.equipa.staff.find(s => s.id === id) || {}).nome;
    let n = 0; const novoId = () => 'r' + (++n) + '-0000-4000-8000-000000000000'.slice(0, 30);
    S.rpc = (f, a, email, gerente) => {
        S.chamadas.push(f);
        if (f === 'ponto_config_ler') return { existe: !!S.cfg, tem_local: !!(S.cfg && S.cfg.lat != null), raio_m: S.cfg ? S.cfg.raio : 150, morada: S.cfg && S.cfg.morada, lat: gerente && S.cfg ? S.cfg.lat : null, lng: gerente && S.cfg ? S.cfg.lng : null, redes: gerente ? 0 : null, rede_atual: false, tag: gerente ? S.tag : null, exigir_local: S.cfg ? S.cfg.exigir : true, pausas: true, auto_saida_min: 120, tolerancia_min: 5, minha_pessoa: pessoaDe(email), gerente };
        if (f === 'ponto_config_gravar') { if (!gerente) throw { message: 'só o responsável ou um gerente' }; S.cfg = { lat: a.p_lat, lng: a.p_lng, raio: a.p_raio, morada: a.p_morada, exigir: a.p_exigir }; return S.rpc('ponto_config_ler', {}, email, gerente); }
        if (f === 'ponto_pins_lista' || f === 'ponto_cartoes_lista') return gerente ? (f === 'ponto_pins_lista' ? Object.keys(S.pins).map(p => ({ pessoa: p })) : []) : [];
        if (f === 'ponto_pin_definir') { if (!gerente) throw { message: 'sem permissão' }; S.pins[a.p_pessoa] = a.p_pin; return { ok: true }; }
        if (f === 'ponto_codigo_atual') { if (!gerente) throw { message: 'só o responsável' }; return { codigo: S.codigo, segundos: 40 }; }
        if (f === 'ponto_marcar') {
            if (a.p_lat != null) S.coords.push([a.p_lat, a.p_lng]);
            let pessoa, metodo;
            if (!a.p_pessoa || a.p_pessoa === pessoaDe(email)) { pessoa = pessoaDe(email); metodo = 'app'; if (!pessoa) return { ok: false, motivo: 'sem_pessoa' }; }
            else { pessoa = a.p_pessoa; if (!S.pins[pessoa]) return { ok: false, motivo: 'sem_pin' }; if (S.pins[pessoa] !== a.p_pin) return { ok: false, motivo: 'pin' }; metodo = 'pin'; }
            let estado = 'sem_config', lm = null, d = null, okl = true;
            if (S.cfg) {
                okl = false;
                if (a.p_tag && a.p_tag === S.tag) { okl = true; estado = 'dentro'; lm = 'nfc'; }
                else if (a.p_codigo && a.p_codigo === S.codigo) { okl = true; estado = 'dentro'; lm = 'qr'; }
                else if (a.p_lat != null && S.cfg.lat != null) { d = Math.round(dist(S.cfg, { lat: a.p_lat, lng: a.p_lng }) / 10) * 10; okl = d <= S.cfg.raio + Math.min(a.p_precisao || 0, 50); estado = okl ? 'dentro' : 'fora'; lm = 'local'; }
                else estado = 'sem_local';
                if (S.cfg.exigir && !okl) return { ok: false, motivo: estado === 'fora' ? 'fora' : 'sem_local', distancia: d, raio: S.cfg.raio };
            }
            const ult = efetivos(S.regs.filter(r => r.pessoa_id === pessoa)).pop();
            if (!seguinte(ult, a.p_tipo)) return { ok: false, motivo: 'sequencia', ultimo: ult && ult.tipo };
            const r = { id: novoId(), dono_id: DONO, pessoa_id: pessoa, pessoa_nome: nome(pessoa), tipo: a.p_tipo, em: new Date().toISOString(), metodo, local_estado: estado, local_metodo: lm, distancia_m: d, automatica: false, corrige_id: null, anulado: false, motivo: null, criado_em: new Date().toISOString() };
            S.regs.push(r); return { ok: true, id: r.id, em: r.em, tipo: r.tipo, metodo, como: lm, local: estado, distancia: d, pessoa, nome: r.pessoa_nome };
        }
        if (f === 'ponto_saida_auto') {
            const pessoa = pessoaDe(email); const ult = efetivos(S.regs.filter(r => r.pessoa_id === pessoa)).pop();
            if (!ult || ult.tipo === 'saida') return { ok: false, motivo: 'sem_turno' };
            if (a.p_lat == null || a.p_precisao > 100) return { ok: false, motivo: 'gps_fraco' };
            if (dist(S.cfg, { lat: a.p_lat, lng: a.p_lng }) <= S.cfg.raio + a.p_precisao) return { ok: false, motivo: 'dentro' };
            const em = a.p_estimada && a.p_estimada > ult.em ? a.p_estimada : ult.em;
            const r = { id: novoId(), dono_id: DONO, pessoa_id: pessoa, pessoa_nome: nome(pessoa), tipo: 'saida', em, metodo: 'auto', local_estado: 'fora', local_metodo: 'local', distancia_m: 900, automatica: true, motivo: 'Saída automática: não marcou a saída; confirmado fora da zona. Hora estimada pelo fim do turno.', corrige_id: null, anulado: false, criado_em: new Date().toISOString() };
            S.regs.push(r); return { ok: true, id: r.id, em };
        }
        if (f === 'ponto_corrigir') {
            if (!gerente) throw { message: 'só o responsável ou um gerente pode corrigir' };
            if (!String(a.p_motivo || '').trim()) throw { message: 'indique o motivo da correção' };
            const r = { id: novoId(), dono_id: DONO, pessoa_id: a.p_pessoa, pessoa_nome: nome(a.p_pessoa), tipo: a.p_tipo, em: new Date(a.p_em).toISOString(), metodo: 'correcao', local_estado: null, local_metodo: null, distancia_m: null, automatica: false, corrige_id: a.p_corrige, anulado: !!a.p_anular, motivo: a.p_motivo, criado_em: new Date().toISOString() };
            S.regs.push(r); return { ok: true, id: r.id };
        }
        return null;
    };
    return S;
}
async function abrir(vp, o = {}) {
    const S = o.S || servidor(); const email = o.email || 'dona@exemplo.pt', gerente = o.gerente !== false, uid = gerente ? DONO : MEMBRO;
    const ctx = await browser.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500, serviceWorkers: 'block', geolocation: o.geo || { latitude: REST.lat + 0.0003, longitude: REST.lng, accuracy: 15 }, permissions: ['geolocation'], acceptDownloads: true });
    const user = { id: uid, aud: 'authenticated', role: 'authenticated', email, user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    await ctx.addInitScript(off => { const R = Date; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }, OFF);
    await ctx.addInitScript(([u]) => {
        if (sessionStorage.getItem('__t')) return; sessionStorage.setItem('__t', '1');
        localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('diostock-remember', '1'); localStorage.setItem('ds_ja_entrou', '1');
        localStorage.setItem('ds_guias_local_local', '{"home":1,"equipa":1,"bar":1}'); localStorage.setItem('ds-termos-aceites', '9999');
        localStorage.setItem('diostock-auth', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: u }));
        let n = 0; const g = navigator.geolocation; if (g) { const o = g.getCurrentPosition.bind(g); g.getCurrentPosition = (...a) => { window.__geoPedidos = ++n; return o(...a); }; g.watchPosition = () => { window.__geoVigia = true; return 0; }; }
    }, [user]);
    await ctx.route('**/*', async r => {
        const u = new URL(r.request().url()), m = r.request().method();
        if (u.origin === 'https://diostock.pt') {
            const p = u.pathname === '/' ? '/index.html' : u.pathname;
            if (p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML });
            const f = path.join(raiz, decodeURIComponent(p));
            if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: /\.css$/.test(f) ? 'text/css' : /\.js$/.test(f) ? 'application/javascript' : undefined });
            return r.fulfill({ status: 404, body: '' });
        }
        if (u.hostname === 'nominatim.openstreetmap.org') { window_nom = u.searchParams.get('q'); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ lat: '38.69700', lon: '-9.42100', display_name: 'Rua Frederico Arouca 12, Cascais, Lisboa, Portugal' }]) }); }
        if (u.origin !== SB) return r.abort();
        const json = (b, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
        if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        if (u.pathname === '/auth/v1/token') return json({ access_token: 'tok2', refresh_token: 'ref2', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user });
        if (u.pathname === '/auth/v1/user') return json(user);
        if (u.pathname === '/rest/v1/rpc/minha_empresa') return json([{ dono_id: DONO, papel: gerente ? 'dono' : 'membro', nome: 'Café Teste', plano: 'pro' }]);
        if (u.pathname === '/rest/v1/rpc/minha_permissao') return json(gerente ? 'dono' : 'editar');
        if (u.pathname.startsWith('/rest/v1/rpc/ponto_')) {
            const f = u.pathname.split('/').pop(), a = JSON.parse(r.request().postData() || '{}');
            try { return json(S.rpc(f, a, email, gerente)); } catch (e) { return json({ message: e.message, code: 'P0001' }, 400); }
        }
        if (u.pathname === '/rest/v1/ponto_registos') {
            const gte = u.searchParams.getAll('em').find(x => x.startsWith('gte.')), lt = u.searchParams.getAll('em').find(x => x.startsWith('lt.'));
            const me = S.dados.equipa.staff.find(s => (s.email || '') === email);
            return json(S.regs.filter(x => (!gte || x.em >= new Date(gte.slice(4)).toISOString()) && (!lt || x.em < new Date(lt.slice(3)).toISOString()) && (gerente || (me && x.pessoa_id === me.id))).sort((a, b) => a.em.localeCompare(b.em)));
        }
        if (u.pathname === '/rest/v1/diostock_dados') {
            if (m === 'GET') { const row = { dados: S.dados, atualizado_em: '2027-01-01T08:00:00.000Z' }; return /object/.test(r.request().headers()['accept'] || '') ? json(row) : json([row]); }
            return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
        }
        if (u.pathname.startsWith('/rest/v1/rpc/')) return json(null);
        if (m === 'GET') return json([]);
        return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => { if (/fetch|Load failed|NetworkError|Service worker/i.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.goto(SITE + (o.query || ''));
    await page.waitForFunction(() => document.body.classList.contains('ds-entrou'), null, { timeout: 25000 });
    await page.evaluate(() => { document.querySelectorAll('#ds-termos, .ds-termos, #ds-nova').forEach(x => x.remove()); });
    return { S, ctx, page };
}
const abrirHorario = async page => { await page.evaluate(() => { eqSeg = eqSegunda(new Date()); eqVista = 'horario'; switchTab('equipa'); }); await page.waitForFunction(() => !!document.querySelector('#eq-corpo .ph-eu'), null, { timeout: 10000 }); await page.waitForTimeout(300); };
let window_nom = null;
const toast = page => page.evaluate(() => (document.getElementById('ds-toast2') || {}).textContent || '');
const txt = (page, sel) => page.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);

// ===================================================================== responsável (computador)
{
    const { S, ctx, page } = await abrir({ width: 1280, height: 900 });
    await abrirHorario(page);
    testar('Equipa tem o separador Horário (entre Tips e Documentos)', await page.evaluate(() => [...document.querySelectorAll('#eq-page .eq-seg button')].map(b => b.textContent.trim()).join('|').includes('Tips|Horário|Documentos')));
    testar('sem local definido: avisa o responsável', /Falta dizer onde é o restaurante/.test(await txt(page, '#eq-corpo')));
    // configurar: local + PIN
    await page.click('[data-ph-cfg]'); await page.waitForTimeout(300);
    await page.click('#ph-f-aqui'); await page.waitForTimeout(800);
    testar('Configurar → "Estou no restaurante": guarda o local do restaurante (raio 150 m)', !!S.cfg && Math.abs(S.cfg.lat - REST.lat) < 0.001 && S.cfg.raio === 150, S.cfg);
    await page.click('#ph-cfg [data-pin="sB"]'); await page.fill('#ph-pin-v', '2468'); await page.click('#ph-pin-ok'); await page.waitForTimeout(500);
    testar('PIN do Bruno definido (guardado no servidor)', S.pins.sB === '2468');
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-configurar-computador.png') });
    // sem estar no restaurante: procurar a morada no mapa, arrastar o pino, raio 200 m
    await page.click('#ph-f-mapa'); await page.waitForFunction(() => !!document.querySelector('#ph-mapa .leaflet-container, #ph-mapa.leaflet-container'), null, { timeout: 8000 }).catch(() => {});
    testar('Configurar → "Escolher no mapa": o mapa abre (sem pedir a localização)', await page.evaluate(() => !!document.querySelector('#ph-mapa.leaflet-container') && !!document.querySelector('#ph-mapa .leaflet-marker-icon')));
    await page.fill('#ph-f-busca', 'Rua Frederico Arouca 12 Cascais'); await page.press('#ph-f-busca', 'Enter'); await page.waitForSelector('#ph-res [data-i]', { timeout: 5000 }).catch(() => {});
    testar('procurar morada mostra resultados', /Frederico Arouca/.test(await txt(page, '#ph-res')) && /Frederico Arouca/.test(window_nom || ''), window_nom);
    await page.click('#ph-res [data-i="0"]'); await page.waitForTimeout(400);
    testar('escolher o resultado põe o pino lá', await page.evaluate(() => { const p = phMapaTeste.ponto(); return Math.abs(p.lat - 38.697) < 1e-6 && Math.abs(p.lng + 9.421) < 1e-6; }));
    await page.evaluate(() => phMapaTeste.por(38.69712, -9.42088)); await page.selectOption('#ph-f-raio', '200'); await page.waitForTimeout(200);
    testar('o círculo mostra o raio escolhido (200 m)', await page.evaluate(() => phMapaTeste.raio() === 200));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-mapa-computador.png') });
    await page.click('#ph-f-pino'); await page.waitForTimeout(600);
    testar('"Guardar este local" grava o pino arrastado e o raio no servidor', !!S.cfg && Math.abs(S.cfg.lat - 38.69712) < 1e-6 && Math.abs(S.cfg.lng + 9.42088) < 1e-6 && S.cfg.raio === 200, S.cfg);
    // repor o local do restaurante para o resto dos testes
    await page.click('#ph-f-aqui'); await page.waitForTimeout(800);
    await page.evaluate(() => { dsModalFechar('ph-cfg'); }); await page.waitForTimeout(200);
    // a própria Ana (dona, com o e-mail na ficha) marca no telemóvel/computador
    const geoAntes = await page.evaluate(() => window.__geoPedidos || 0);
    await page.click('[data-ph-m="entrada"]'); await page.waitForTimeout(900);
    testar('Entrar: marcada com a localização, dentro do restaurante', /Entrada marcada às \d\d:\d\d \(localização\)/.test(await toast(page)) && S.regs.length === 1 && S.regs[0].local_estado === 'dentro', await toast(page));
    testar('a localização é pedida só no momento de marcar (1 pedido, nunca a vigiar)', (await page.evaluate(() => window.__geoPedidos || 0)) === geoAntes + 1 && !(await page.evaluate(() => window.__geoVigia)));
    testar('estado: "A trabalhar desde"', /A trabalhar desde \d\d:\d\d/.test(await txt(page, '#eq-corpo .ph-est')));
    await ctx.setGeolocation({ latitude: REST.lat + 0.01, longitude: REST.lng, accuracy: 20 });
    await page.click('[data-ph-m="pausa"]'); await page.waitForTimeout(900);
    testar('fora do restaurante (~1,1 km): não marca e explica, com a alternativa do QR', /Está a cerca de \d+ m do restaurante/.test(await txt(page, '#ph-msg')) && S.regs.length === 1, await txt(page, '#ph-msg'));
    await page.click('#eq-corpo details summary'); await page.fill('#ph-cod', S.codigo);
    await page.click('[data-ph-m="pausa"]'); await page.waitForTimeout(800);
    testar('com o código do QR do restaurante marca a pausa (sem GPS)', /Pausa marcada .*QR do restaurante/.test(await toast(page)) && S.regs.length === 2 && S.regs[1].local_metodo === 'qr', await toast(page));
    testar('servidor não recebeu coordenadas ao usar o QR (só quando marcou com GPS)', S.coords.length === 2);
    await ctx.setGeolocation({ latitude: REST.lat + 0.0002, longitude: REST.lng, accuracy: 15 });
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-eu-computador.png') });

    // aparelho do restaurante: nome + PIN
    await page.click('[data-ph-kiosk]'); await page.waitForTimeout(300);
    await page.click('#ph-kiosk [data-s="sB"]');
    for (const d of '1111') await page.click(`#ph-kiosk [data-d="${d}"]`);
    await page.click('#ph-kiosk [data-t="entrada"]'); await page.waitForTimeout(700);
    testar('modo entrada: PIN errado → "PIN errado", nada marcado', /PIN errado/.test(await txt(page, '#ph-kiosk .msg')) && !S.regs.some(r => r.pessoa_id === 'sB'));
    for (const d of '2468') await page.click(`#ph-kiosk [data-d="${d}"]`);
    await page.click('#ph-kiosk [data-t="entrada"]'); await page.waitForTimeout(900);
    testar('modo entrada: Bruno com o PIN certo → entrada marcada e volta à lista', /Bruno: entrada às \d\d:\d\d/.test(await txt(page, '#ph-kiosk .msg')) && S.regs.some(r => r.pessoa_id === 'sB' && r.metodo === 'pin'));
    testar('modo entrada: Bruno aparece "a trabalhar"', /Brunoa trabalhar/.test(await txt(page, '#ph-kiosk .nomes')));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-modo-entrada-computador.png') });
    await page.click('#ph-k-x'); await page.waitForTimeout(600);

    // QR que muda
    await page.click('[data-ph-qr]'); await page.waitForTimeout(500);
    testar('Mostrar QR: ecrã inteiro com o QR e os 6 números', await page.evaluate(c => !!document.querySelector('#ph-qr svg') && document.querySelector('#ph-qr .cod').textContent === c, S.codigo));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-qr-computador.png') });
    await page.click('#ph-qr-x');

    // corrigir com histórico e atrasos
    await page.evaluate(() => phAtualizar()); await page.waitForTimeout(800);
    await page.click(`[data-ph-k="${kHoje}"][data-ph-s="sB"]`); await page.waitForTimeout(300);
    await page.click('#ph-dia [data-c]'); await page.fill('#ph-c-hora', '11:20');
    await page.click('#ph-c-ok'); await page.waitForTimeout(300);
    testar('corrigir sem motivo: pede o motivo e não grava', /motivo/.test(await toast(page)) && !S.regs.some(r => r.metodo === 'correcao'));
    await page.fill('#ph-c-mot', 'Esqueceu-se de marcar ao chegar'); await page.click('#ph-c-ok'); await page.waitForTimeout(900);
    const corr = S.regs.find(r => r.metodo === 'correcao');
    testar('correção guardada como linha nova (a original fica)', !!corr && S.regs.some(r => r.id === corr.corrige_id) && corr.motivo === 'Esqueceu-se de marcar ao chegar');
    testar('no dia: a original aparece riscada e a correção com "era" e o motivo', await page.evaluate(() => !!document.querySelector('#ph-dia .reg.velho') && /Corrigido \(era \d\d:\d\d\) · Esqueceu-se/.test(document.getElementById('ph-dia').textContent)));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-corrigir-computador.png') });
    await page.evaluate(() => dsModalFechar('ph-dia')); await page.waitForTimeout(200);
    const cel = await txt(page, `[data-ph-k="${kHoje}"][data-ph-s="sB"]`);
    testar('na tabela: Bruno entrou 11:20 → atraso "+20 min" (escala 11:00, tolerância 5)', /11:20/.test(cel) && /\+20 min/.test(cel), cel);
    testar('horas reais vs escala na mesma célula (… / 5 h)', /\/ 5 h/.test(cel), cel);
    // esquecimento: Carla entrou ontem e não saiu
    const ontem = (() => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(11, 5, 0, 0); return d.toISOString(); })();   // ontem às 11:05, dentro do turno 11:00–16:00
    S.regs.push({ id: 'c1', dono_id: DONO, pessoa_id: 'sC', pessoa_nome: 'Carla', tipo: 'entrada', em: ontem, metodo: 'pin', local_estado: 'dentro', local_metodo: 'local', distancia_m: 20, automatica: false, corrige_id: null, anulado: false, motivo: null, criado_em: ontem });
    await page.evaluate(() => phAtualizar()); await page.waitForTimeout(900);
    const linhaCarla = await page.evaluate(() => { const tr = [...document.querySelectorAll('#eq-corpo table.ph-t tbody tr')].find(t => /Carla/.test((t.querySelector('td.nm') || {}).textContent || '')); return tr ? [tr.querySelector('td.tot').textContent, tr.textContent] : ['', '']; });
    const carla = linhaCarla[0];
    testar('turno sem saída não conta horas que ninguém confirmou (Carla: até ao fim previsto, 16:00)', !/2\d h/.test(carla) && /sem saída/.test(linhaCarla[1]), carla);
    // a tabela tem o mesmo espaçamento da escala
    const grelha = await page.evaluate(() => { const b = [...document.querySelectorAll('#eq-corpo table.ph-t td.c > button')]; const nm = document.querySelector('#eq-corpo table.ph-t tbody td.nm'); return { n: b.length, min: Math.min(...b.map(x => x.getBoundingClientRect().height)), nm: nm && getComputedStyle(nm).position, areas: [...document.querySelectorAll('#eq-corpo table.ph-t tr.area')].map(t => t.textContent.trim()) }; });
    testar('tabela do Horário com as células da escala (≥ 58 px, nome fixo à esquerda, por área)', grelha.n === 21 && grelha.min >= 58 && grelha.nm === 'sticky' && grelha.areas.join('|') === 'Sala|Cozinha', grelha);;
    testar('alerta ao responsável às 18:30: Bruno (turno até 16:00) e Carla (desde ontem) não marcaram a saída', /2 pessoas não marcaram a saída.*Bruno.*Carla/.test(await txt(page, '#eq-corpo .ph-alerta.erro')), await txt(page, '#eq-corpo .ph-alerta.erro'));
    if (CAPS) { await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(CAPS, 'horario-computador.png'), fullPage: true }); }
    // telemóvel: a tabela desliza para o lado, o nome fica fixo, nada sai do ecrã
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
    testar('telemóvel: a tabela do Horário desliza dentro do cartão (a página não alarga)', await page.evaluate(() => { const sc = document.querySelector('#eq-corpo table.ph-t').closest('.eq-scroll'); return !!sc && sc.scrollWidth > sc.clientWidth && document.documentElement.scrollWidth <= innerWidth + 1; }));
    if (CAPS) { await page.evaluate(() => document.querySelector('#eq-corpo table.ph-t').scrollIntoView({ block: 'start' })); await page.screenshot({ path: path.join(CAPS, 'horario-tabela-telemovel.png') }); }
    await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
    // Excel da semana
    const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('[data-ph-xl]'); await page.waitForTimeout(200); await page.click('#ph-xl-s'); })()]);
    const lido = await page.evaluate(async () => { const f = new File([window._phUltimoExcel.blob], 'h.xlsx'); const a = await dsTab.abrir(f, 'Por pessoa'), b = await dsTab.abrir(f, 'Registos'), c = await dsTab.abrir(f, 'Por dia'); return { por: a.tabela, reg: b.tabela, dia: c.tabela }; });
    const bruno = lido.por.find(r => r[0] === 'Bruno');
    testar('Excel da semana: folha "Por pessoa" com horas reais, escala (35 h) e atrasos do Bruno (20 min)', !!bruno && +bruno[3] === 35 && +bruno[5] === 20, bruno);
    testar('Excel: folha "Registos" com a correção e o motivo', lido.reg.some(r => /corrige .*Esqueceu-se de marcar/.test(r[7] || '')));
    testar('Excel: folha "Por dia" mostra quem não marcou / não veio', lido.dia.some(r => /não marcou/.test(r[10] || '')));
    testar('o nome do ficheiro é "Horario …xlsx"', /^Horario .+\.xlsx$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    await ctx.close();
}

// ===================================================================== colaborador no telemóvel: só vê os seus
{
    const S = servidor();
    S.cfg = { lat: REST.lat, lng: REST.lng, raio: 150, exigir: true };
    const ontem = (() => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(11, 5, 0, 0); return d.toISOString(); })();   // ontem às 11:05, dentro do turno 11:00–16:00
    S.regs.push({ id: 'b0', dono_id: DONO, pessoa_id: 'sB', pessoa_nome: 'Bruno', tipo: 'entrada', em: ontem, metodo: 'app', local_estado: 'dentro', local_metodo: 'local', distancia_m: 30, automatica: false, corrige_id: null, anulado: false, motivo: null, criado_em: ontem });
    S.regs.push({ id: 'a0', dono_id: DONO, pessoa_id: 'sA', pessoa_nome: 'Ana', tipo: 'entrada', em: ontem, metodo: 'app', local_estado: 'dentro', local_metodo: 'local', distancia_m: 30, automatica: false, corrige_id: null, anulado: false, motivo: null, criado_em: ontem });
    const { ctx, page } = await abrir({ width: 390, height: 844 }, { S, email: 'bruno@exemplo.pt', gerente: false, geo: { latitude: REST.lat + 0.02, longitude: REST.lng, accuracy: 300 } });
    await abrirHorario(page);
    testar('colaborador: vê o seu bloco e não vê a tabela da equipa nem Configurar', await page.evaluate(() => !!document.querySelector('#eq-corpo .ph-acoes') && !document.querySelector('#eq-corpo .ph-t') && !document.querySelector('[data-ph-cfg]') && !document.querySelector('[data-ph-kiosk]')));
    testar('colaborador: só recebeu os seus registos (não os da Ana)', await page.evaluate(() => phTeste.estado().regs.every(r => r.pessoa_id === 'sB')));
    testar('colaborador: aviso "Esqueceu-se de marcar a saída?"', /Esqueceu-se de marcar a saída/.test(await txt(page, '#eq-corpo')));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-esqueceu-telemovel.png') });
    await page.click('[data-ph-auto]'); await page.waitForTimeout(1200);
    testar('GPS fraco (300 m de precisão): não fecha o turno e explica', /localização está fraca/.test(await toast(page)) && !S.regs.some(r => r.automatica));
    await ctx.setGeolocation({ latitude: REST.lat + 0.02, longitude: REST.lng, accuracy: 20 });
    await page.click('[data-ph-auto]'); await page.waitForTimeout(1500);
    const au = S.regs.find(r => r.automatica);
    testar('fora da zona com GPS bom: saída "automática" à hora prevista (16:00 da escala)', !!au && new Date(au.em).getHours() === 16, au && au.em);
    testar('o colaborador vê a confirmação "Saída automática marcada às 16:00"', /Saída automática marcada às 16:00/.test(await toast(page)), await toast(page));
    await ctx.close();
}
// ===================================================================== etiqueta NFC / QR abre a app pronta a marcar
{
    const S = servidor(); S.cfg = { lat: REST.lat, lng: REST.lng, raio: 150, exigir: true };
    const { ctx, page } = await abrir({ width: 390, height: 844 }, { S, email: 'bruno@exemplo.pt', gerente: false, query: `?ponto=${DONO}&t=${S.tag}`, geo: { latitude: REST.lat + 0.05, longitude: REST.lng, accuracy: 500 } });
    await page.waitForFunction(() => !!document.querySelector('#eq-corpo .ph-eu'), null, { timeout: 10000 }); await page.waitForTimeout(300);
    testar('etiqueta NFC: a app abre no Horário com "Etiqueta NFC lida" e o endereço fica limpo', /Etiqueta NFC lida/.test(await txt(page, '#eq-corpo')) && !/ponto=/.test(page.url()));
    await page.tap('[data-ph-m="entrada"]'); await page.waitForTimeout(900);
    testar('entrada com a etiqueta NFC (mesmo com GPS mau dentro de casa)', S.regs.length === 1 && S.regs[0].local_metodo === 'nfc' && /etiqueta NFC/.test(await toast(page)));
    testar('telemóvel: botões grandes (≥ 56 px) e nada sai do ecrã', await page.evaluate(() => [...document.querySelectorAll('.ph-acoes button')].every(b => b.getBoundingClientRect().height >= 56) && document.documentElement.scrollWidth <= 391));
    if (CAPS) await page.screenshot({ path: path.join(CAPS, 'horario-telemovel.png') });
    await ctx.close();
}

await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
