// Etapa 6 (28/12/2026): preço único 20 €/mês tudo incluído + 100 € de arranque no 1.º pagamento (120 €), MB WAY/transferência,
// isento de IVA, sem renovação automática. Confere o mesmo valor na página comercial, ajuda, termos, app e gestor. Uso: node tests/preco.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '').slice(0, 400)); } };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const texto = h => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const ANTIGOS = /\b(5|15|32) ?€ ?(\/|por) ?m[êe]s|\b(50|149|320) ?€ ?(\/|por) ?ano|2 meses grátis|a partir de 5 €|Há três planos/i;

// ---------------------------------------------------------------- textos públicos
const con = ler('conhecer/index.html'), ter = ler('termos.html'), aju = ler('ajuda.html'), gest = ler('gestor/index.html'), app = ler('index.html');
const tCon = texto(con), tTer = texto(ter), tAju = texto(aju);
testar('página comercial: 20 € por mês, arranque 100 €, 1.º pagamento 120 €', /20 € por mês/.test(tCon) && /100 € uma vez/.test(tCon) && /120 €/.test(tCon) && /100 € de arranque \+ 20 € do primeiro mês/.test(tCon));
testar('página comercial: o que o arranque inclui', ['Fichas técnicas dos produtos principais', 'Ingredientes base', 'Site a partir de um modelo', 'Reservas, cartão de fidelidade e escala configurados', 'Formação curta'].every(x => tCon.includes(x)));
testar('página comercial: sem preços antigos nem plano anual', !ANTIGOS.test(tCon) && !/Expresso<\/h3>|>Café<\/h3>|>PRO<\/h3>|Anual/.test(con), tCon.match(ANTIGOS));
testar('página comercial: isento de IVA, sem renovação automática, MB WAY ou transferência', /sem IVA a acrescentar/.test(tCon) && /sem renovação automática/i.test(tCon) && /MB WAY ou transferência/.test(tCon));
const ld = [...con.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const ofertas = JSON.stringify(ld).match(/"price":"\d+"/g) || [];
testar('dados para o Google: ofertas 20 € e 100 € (sem 5/15/32)', JSON.stringify(ofertas) === JSON.stringify(['"price":"20"', '"price":"100"']), ofertas);
testar('página comercial: site por modelo incluído (já não é "serviço à parte")', /Site por modelo incluído/.test(tCon) && !/serviço à parte do plano/.test(tCon));
testar('ajuda: "Quanto custa?" com 20 €, arranque 100 € e 120 €', /20 € por mês/.test(tAju) && /arranque de 100 €/.test(tAju) && /paga 120 €/.test(tAju) && !ANTIGOS.test(tAju), tAju.match(ANTIGOS));
testar('termos: plano único 20 €, arranque 100 €, 120 € no 1.º pagamento', /20 € por mês/.test(tTer) && /100 € ?, só no primeiro pagamento/.test(tTer) && /120 € \(100 € de arranque \+ 20 € do primeiro mês\)/.test(tTer));
testar('termos: reembolso do arranque explicado', /4\.3 Reembolso do arranque/.test(tTer) && /antes de começarmos o arranque/.test(tTer) && /devolvemos os 100 € por inteiro/.test(tTer));
testar('termos: isento de IVA como empresário em nome individual', /empresário em nome individual isento de IVA/.test(tTer));
testar('termos: contas antigas mantêm o preço até decisão/aviso', /mantém esse plano e esse preço/.test(tTer) && /aviso prévio por e-mail/.test(tTer));
testar('termos: nova versão (a app pede para aceitar)', /Versão 2026-12-28/.test(ter) && /DS_TERMOS_V = '2026-12-28'/.test(app));
testar('termos: sem anual como oferta atual nem "a partir de 5 €"', !/plano anual dá menos trabalho|a partir de 5 €/.test(tTer));
const sm = ler('sitemap.xml');
testar('sitemap: só páginas que abrem (sem a raiz que reencaminha), com /conhecer/ e o restaurante de exemplo', /<loc>https:\/\/diostock\.pt\/conhecer\/<\/loc>/.test(sm) && /<loc>https:\/\/diostock\.pt\/conhecer\/restaurante\/<\/loc>/.test(sm) && !/<loc>https:\/\/diostock\.pt\/<\/loc>/.test(sm) && (sm.match(/<loc>/g) || []).length === 4);
testar('/conhecer/ indexável', /<meta name="robots" content="index, follow/.test(con) && /<link rel="canonical" href="https:\/\/diostock\.pt\/conhecer\/">/.test(con));
testar('site por modelo incluído no arranque; nada diz que é serviço à parte; à medida com orçamento', /Site por modelo <small>incluído no arranque<\/small>/.test(con) && ![con, aju, ter].some(t => /servi[çc]o à parte/i.test(t)) && /à medida, fazemos orçamento/.test(con));
testar('gestor: "Quem paga o quê" com preço de cada conta e decisão explícita', /Quem paga o quê/.test(gest) && /admin_precos/.test(gest) && /admin_preco_definir/.test(gest) && /Parceira\/interna · não paga/.test(gest));

testar('função antiga stripe-planos (5/15/32) fora do repositório', !fs.existsSync(path.join(raiz, 'supabase/functions/stripe-planos')) && !/5\/50 €|32\/320 €/.test(ler('supabase/functions/LEIA-ME.md')));
const wf = fs.readdirSync(path.join(raiz, '.github/workflows')).map(f => ler('.github/workflows/' + f)).join('\n');
testar('ações do GitHub atualizadas (checkout/setup-node v6, Node 24)', !/checkout@v4|setup-node@v4|node-version: '20'/.test(wf) && /checkout@v6/.test(wf) && /node-version: '24'/.test(wf));
// ---------------------------------------------------------------- app
const browser = await chromium.launch();
for (const [w, h] of [[1280, 860], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
    const page = await ctx.newPage(); const tam = w < 500 ? 'telemóvel' : 'computador';
    await page.addInitScript(() => { try { localStorage.setItem('ds_lang', 'pt'); } catch (_) {} });
    page.on('pageerror', e => { if (/Failed to fetch/.test(e.message)) return; falhas++; console.log('✗ erro na página:', e.message); });
    page.on('dialog', d => { falhas++; console.log('✗ janela nativa:', d.message()); d.dismiss(); });
    await page.route(/supabase\.co|googleapis|jsdelivr|unpkg|cdnjs|gstatic/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'index.html') + '?t=1'); await page.waitForTimeout(1500);
    await page.evaluate(() => { document.getElementById('auth-screen').style.display = 'none'; document.body.classList.add('ds-entrou'); dsPreco.lido = true; dsAcesso.teste = true; dsAcesso.expirado = false; });
    await page.evaluate(() => openUpgrade('cafe', 'Registar pedidos faz parte do plano Café')); await page.waitForTimeout(300);
    let t = await page.evaluate(() => document.getElementById('upgrade-modal').innerText);
    testar(`${tam}: janela de preço com um plano só: 20 €, arranque 100 €, 1.º pagamento 120 €`, /20 €\s*por mês/.test(t) && /Arranque · 100 € uma vez/.test(t) && /1\.º pagamento\s*120 €/.test(t) && /Pagar 120 € por MB WAY ou transferência/.test(t), t.slice(0, 500));
    testar(`${tam}: sem planos Café/PRO/Expresso nem preços antigos na janela`, !/Expresso|Café|PRO\b|32 €|15 €|149|320|Anual/.test(t), t.match(/Expresso|Café|PRO\b|32 €|15 €|149|320|Anual/));
    testar(`${tam}: preço final sem IVA a acrescentar e sem renovação automática`, /sem IVA a acrescentar/.test(t) && /Sem renovação automática/i.test(t));
    if (w > 500) await page.screenshot({ path: '/tmp/e6-app-preco-computador.png' }); else await page.screenshot({ path: '/tmp/e6-app-preco-telemovel.png' });
    // arranque já pago → só 20 €
    await page.evaluate(() => { dsPreco.arranquePago = true; closeUpgrade(); openUpgrade(); }); await page.waitForTimeout(200);
    t = await page.evaluate(() => document.getElementById('upgrade-modal').innerText);
    testar(`${tam}: depois do arranque pago, pede só 20 €`, /Pagar 20 €/.test(t) && /já pago/.test(t) && !/120 €/.test(t), t.slice(0, 300));
    // conta com preço antigo: vê também o plano antigo ao preço que tinha
    await page.evaluate(() => { dsPreco.arranquePago = false; dsPreco.legado = 'cafe'; closeUpgrade(); openUpgrade(); }); await page.waitForTimeout(200);
    t = await page.evaluate(() => document.getElementById('upgrade-modal').innerText);
    testar(`${tam}: conta antiga vê o seu plano anterior ao preço antigo (15 €), sem lhe mudarem o preço`, /O seu plano anterior: Café/.test(t) && /15 € por mês/.test(t) && /20 €/.test(t), t.slice(0, 600));
    await page.evaluate(() => { dsPreco.legado = null; closeUpgrade(); });
    // pagamento: arranque separado
    await page.evaluate(() => pagMostrar({ id: 'x', referencia: 'DSABC123', estado: 'pendente', plano: 'pro', periodo: 'mes', tabela: 'unico', valor_cent: 12000, arranque_cent: 10000, mbway: '912345678', iban: 'PT50000000000000000000000', titular: 'Giovani Caetano Coelho Machado' })); await page.waitForTimeout(300);
    t = await page.evaluate(() => document.getElementById('pag-modal').innerText);
    testar(`${tam}: pagamento mostra arranque 100 € + 1.º mês 20 € = 120 €, e depois 20 € por mês`, /Arranque \(só desta vez\)\s*100 €/.test(t) && /1\.º mês\s*20 €/.test(t) && /Total agora\s*120 €/.test(t) && /Depois: 20 € por mês/.test(t), t.slice(0, 500));
    testar(`${tam}: pagamento sem IVA a acrescentar e ativo só depois de confirmado`, /sem IVA a acrescentar/.test(t) && /depois de confirmarmos o pagamento/.test(t));
    if (w > 500) await page.screenshot({ path: '/tmp/e6-app-pagamento-computador.png' }); else await page.screenshot({ path: '/tmp/e6-app-pagamento-telemovel.png' });
    await page.evaluate(() => dsModalFechar('pag-modal'));
    // configurações e Início: o nome do plano é o do plano único (sem "PRO")
    await page.evaluate(() => { currentPlan = 'pro'; dsPreco.legado = null; dsAcesso.teste = false; applyPlan(); renderHome(); });
    t = await page.evaluate(() => document.getElementById('set-plano-box').innerText + ' | ' + document.getElementById('home-plan-badge').innerText);
    testar(`${tam}: configurações e Início dizem "Dio’Stock · tudo incluído" e 20 € por mês (sem "PRO")`, /Dio’Stock · tudo incluído[\s\S]*20 € por mês/.test(t) && !/PRO|Expresso|Café/.test(t), t);
    // fim do teste: diz o preço
    await page.evaluate(() => { dsAcesso.expirado = true; dsAcesso.teste = true; dsAcesso.bloqueado = false; dsAcesso.dono = true; planoEstado(); }); await page.waitForTimeout(200);
    t = await page.evaluate(() => document.getElementById('acesso-bloqueado').innerText);
    testar(`${tam}: fim do teste mostra 20 € por mês e 120 € no 1.º pagamento`, /20 € por mês, tudo incluído/.test(t) && /120 € nesse mês/.test(t) && !/5 €/.test(t), t.slice(0, 300));
    await ctx.close();
}
// página comercial: capturas
for (const [w, h] of [[1280, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1, isMobile: w < 500 });
    const page = await ctx.newPage(); await page.route(/supabase\.co|googletagmanager/, r => r.abort());
    await page.goto('file://' + path.join(raiz, 'conhecer/index.html')); await page.waitForTimeout(500);
    await page.evaluate(() => { document.getElementById('planos').scrollIntoView(); }); await page.waitForTimeout(500);
    const el = await page.$('#planos'); await el.screenshot({ path: `/tmp/e6-conhecer-${w < 500 ? 'telemovel' : 'computador'}.png` });
    await ctx.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
