// Domínio próprio do cliente (28/12/2026): registos DNS a criar, verificação (DNS e HTTPS), e-mail intocado, ecrã na aba Site.
// Domínio de teste: cafe-teste.pt (respostas de DNS simuladas; nada sai para a internet). Uso: node tests/dominio.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const D = createRequire(import.meta.url)(path.join(raiz, 's/dominio.js'));
const GH = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'];
// "internet" de teste: zona DNS por nome e tipo, e o que o domínio responde em HTTPS
function rede(zona, https) {
  const T = { A: 1, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };
  return async (u) => {
    const m = String(u).match(/dns\.google\/resolve\?name=([^&]+)&type=(\w+)/);
    if (m) { const n = decodeURIComponent(m[1]), t = m[2], z = zona[n]; if (z === 'NX') return { ok: true, json: async () => ({ Status: 3 }) }; const v = (z && z[t]) || []; return { ok: true, json: async () => ({ Status: 0, Answer: v.map(x => ({ type: T[t], data: x })) }) }; }
    if (/^https:\/\/cafe-teste\.pt\/ds-dominio\.txt/.test(u)) { if (!https) throw new Error('sem certificado'); return { ok: true, text: async () => https }; }
    throw new Error('rede fechada: ' + u);
  };
}
const mail = { MX: ['10 aspmx.l.google.com.'], TXT: ['"v=spf1 include:_spf.google.com ~all"'] }, dmarc = { '_dmarc.cafe-teste.pt': { TXT: ['"v=DMARC1; p=none"'] } };

testar('normaliza o que o cliente escreve (https://www.MeuCafe.pt/ → meucafe.pt)', D.normalizar('https://www.MeuCafe.pt/menu') === 'meucafe.pt');
testar('recusa endereços que não são domínios do cliente', !D.valido('cafe') && !D.valido('x.diostock.pt') && !D.valido('a.github.io') && D.valido('meucafe.pt') && D.valido('cafe.com.pt'));
const R = D.registos('cafe-teste.pt');
testar('pede só A no "@" e CNAME no "www" (nada de MX nem TXT)', R.filter(r => r.obrig).map(r => r.tipo + ' ' + r.nome).join(',') === 'A @,A @,A @,A @,CNAME www' && !R.some(r => /MX|TXT/.test(r.tipo)));
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': mail, ...dmarc }) });
  testar('sem registos: fica "à espera" e diz o que criar', r.estado === 'a_espera' && r.falta.some(x => /Crie os 4 registos A/.test(x)) && r.falta.some(x => /CNAME do "www"/.test(x)), r);
  testar('lê o e-mail existente (MX, SPF, DMARC) sem pedir para mudar', r.email.mx[0] === 'aspmx.l.google.com' && r.email.spf && r.email.dmarc && !r.email.avisos.length, r.email);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': { ...mail, A: [...GH, '93.184.216.34'] }, 'www.cafe-teste.pt': { CNAME: ['dioscoffeept-ui.github.io.'] } }) });
  testar('registo A antigo de outro alojamento: erro e diz qual apagar (só esse)', r.estado === 'erro' && r.falta.some(x => /93\.184\.216\.34/.test(x) && /Apague só esse registo A/.test(x)), r.falta);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': { ...mail, CNAME: ['outro.host.com.'] } }) });
  testar('CNAME no "@": erro e avisa que atrapalha o e-mail', r.estado === 'erro' && r.falta.some(x => /CNAME/.test(x) && /e-mail/.test(x)) && r.email.avisos.length > 0, r);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': { MX: ['10 cafe-teste.pt.'], A: ['1.2.3.4'] } }) });
  testar('e-mail no mesmo endereço do site: aviso antes de mexer no "@"', r.email.avisos.some(a => /fale com quem gere o e-mail/i.test(a)), r.email);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': { ...mail, A: GH }, 'www.cafe-teste.pt': { CNAME: ['dioscoffeept-ui.github.io.'] } }) });
  testar('DNS certo mas sem HTTPS ainda: "registos certos, à espera do HTTPS"', r.estado === 'dns_ok' && r.falta.some(x => /certificado HTTPS/.test(x)), r);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': { ...mail, A: GH }, 'www.cafe-teste.pt': { CNAME: ['dioscoffeept-ui.github.io.'] } }, 'cafe-teste\n') });
  testar('DNS certo e HTTPS a responder com o site certo: "ligado"', r.estado === 'ligado' && !r.falta.length, r);
}
{
  const r = await D.verificar('cafe-teste.pt', { slug: 'cafe-teste', fetch: rede({ 'cafe-teste.pt': 'NX' }) });
  testar('domínio que ainda não existe: explica', r.estado === 'erro' && /ainda não existe/.test(r.falta[0]), r);
}

// ------------------------------------------------------------------ ecrã na aba Site
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const browser = await chromium.launch();
for (const [w, h] of [[1280, 860], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic|diostock\.pt|sw\.js|dns\.google|cafe-teste\.pt/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
  page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
  await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); localStorage.setItem('ds_guias_local_local', '{"home":1,"site":1}'); localStorage.setItem('ds_site_rasc_local', JSON.stringify({ slug: 'cafe-teste', rascunho: { modelo: 'cafe', nome: 'Café Teste' }, publicado: { modelo: 'cafe' }, publicado_em: '2026-12-27T10:00:00Z' })); } catch (_) {} });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?t=1`); await page.waitForTimeout(1500);
  await page.evaluate(() => { document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); currentPlan = 'pro'; switchTab('site'); });
  await page.waitForTimeout(600);
  const tam = w < 500 ? 'telemóvel' : 'computador';
  testar(`${tam}: botão "Usar o meu domínio" no site`, await page.evaluate(() => /Usar o meu domínio/.test(document.getElementById('site-meu').innerText)));
  await page.click('#sm-dominio'); await page.waitForTimeout(300);
  testar(`${tam}: quem não tem domínio vê o caminho para o registar em seu nome`, await page.evaluate(() => /Registe-o em seu nome/.test(document.getElementById('se-dom').innerHTML) && /Ainda não tenho domínio/.test(document.getElementById('se-dom').innerText)));
  await page.fill('#se-dom-in', 'https://www.Cafe-Teste.pt/'); await page.click('#se-dom .bp'); await page.waitForTimeout(300);
  const txt = await page.evaluate(() => document.getElementById('se-dom').innerText);
  testar(`${tam}: mostra os registos exatos (4 A + CNAME www) e o domínio limpo`, /cafe-teste\.pt/.test(txt) && (txt.match(/185\.199\.1\d\d\.153/g) || []).length >= 4 && /dioscoffeept-ui\.github\.io/.test(txt), txt.slice(0, 300));
  testar(`${tam}: avisa que o e-mail não muda (não mexer em MX/TXT)`, /O e-mail não muda/.test(txt) && /MX ou TXT/.test(txt));
  testar(`${tam}: copiar em 1 toque`, await page.evaluate(() => document.querySelectorAll('#se-dom .se-tab button').length) >= 5);
  await page.click('#se-dom .se-tab button'); await page.waitForTimeout(200);
  testar(`${tam}: "Copiado" depois de tocar`, await page.evaluate(() => [...document.querySelectorAll('#se-dom .se-tab button')].some(b => b.textContent === 'Copiado')));
  // verificar: primeiro DNS por fazer, depois tudo certo
  await page.evaluate(() => { window.__dsFetchDominio = async u => { const m = String(u).match(/name=([^&]+)&type=(\w+)/); if (m) return { ok: true, json: async () => ({ Status: 0, Answer: m[1] === 'cafe-teste.pt' && m[2] === 'MX' ? [{ type: 15, data: '10 mx.correio.pt.' }] : [] }) }; throw new Error('x'); }; });
  await page.click('#se-dom-ver'); await page.waitForTimeout(500);
  let t2 = await page.evaluate(() => document.getElementById('se-dom').innerText);
  testar(`${tam}: "Verificar" sem registos → à espera, com o que falta e o e-mail encontrado`, /À espera dos registos/.test(t2) && /Crie os 4 registos A/.test(t2) && /Ficam iguais/.test(t2), t2.slice(0, 400));
  await page.evaluate(() => { const GH = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153']; window.__dsFetchDominio = async u => { const m = String(u).match(/name=([^&]+)&type=(\w+)/); if (m) { const n = decodeURIComponent(m[1]), t = m[2]; const a = n === 'cafe-teste.pt' && t === 'A' ? GH.map(x => ({ type: 1, data: x })) : n === 'www.cafe-teste.pt' && t === 'CNAME' ? [{ type: 5, data: 'dioscoffeept-ui.github.io.' }] : []; return { ok: true, json: async () => ({ Status: 0, Answer: a }) }; } return { ok: true, text: async () => 'cafe-teste' }; }; });
  await page.click('#se-dom-ver'); await page.waitForTimeout(500);
  t2 = await page.evaluate(() => document.getElementById('se-dom').innerText);
  testar(`${tam}: tudo certo → "Ligado" e o endereço Dio'Stock continua e leva para o domínio`, /Ligado/.test(t2) && /https:\/\/cafe-teste\.pt/.test(t2) && /diostock\.pt\/s\/cafe-teste\/ continua a funcionar e leva para aqui/.test(t2), t2.slice(0, 300));
  await page.evaluate(() => dsModalFechar('se-dom')); await page.waitForTimeout(200);
  testar(`${tam}: a aba mostra o domínio ligado`, await page.evaluate(() => /cafe-teste\.pt · Ligado/.test(document.getElementById('site-meu').innerText)));
  if (w > 500) await page.screenshot({ path: '/tmp/dominio-computador.png' });
  await page.click('#sm-dominio'); await page.waitForTimeout(200); await page.click('#se-dom button:has-text("Deixar de usar")'); await page.waitForTimeout(200);
  testar(`${tam}: deixar de usar pede confirmação`, await page.evaluate(() => document.querySelector('#ds-dlg.on') && /continua em diostock\.pt\/s\/cafe-teste\//.test(document.querySelector('#ds-dlg').innerText)));
  await page.click('#ds-dlg .b1'); await page.waitForTimeout(300);
  testar(`${tam}: depois de deixar, volta "Usar o meu domínio"`, await page.evaluate(() => /Usar o meu domínio/.test(document.getElementById('site-meu').innerText)));
  await ctx.close();
}
{
  const g = fs.readFileSync(path.join(raiz, 'gestor/index.html'), 'utf8');
  testar('painel do gestor: lista os domínios com estado e botão Verificar', /Domínios dos clientes/.test(g) && /data-dom=/.test(g) && /site_dominio_verificado/.test(g) && /\.\.\/s\/dominio\.js/.test(g));
  const s = fs.readFileSync(path.join(raiz, 'scripts/sites.mjs'), 'utf8'), dm = fs.readFileSync(path.join(raiz, 'scripts/dominios.mjs'), 'utf8');
  testar('o endereço Dio\'Stock só leva para o domínio depois de o domínio responder com HTTPS', /ds-dominio\.txt/.test(s) && /const .*dom = ligado\[s\.slug\] \? 'https:\/\/' \+ ligado\[s\.slug\] \+ '\/' \+ sub/.test(s) && /location\.replace\('\$\{dom\}'/.test(s));
  testar('o Dio\'Stock nunca mexe no DNS do cliente e só avança quando o próprio cliente aponta o domínio', !/dns\.google\/resolve[^\n]*method: *'(POST|PUT)'/.test(dm) && /DNS ainda não aponta para o site/.test(dm));
}
await browser.close(); srv.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
