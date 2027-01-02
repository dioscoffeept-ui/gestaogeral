// Restaurante de exemplo (02/01/2027): conhecer/restaurante/ com o desenho Vila e a carta/fotos da BBrunch (autorizadas).
// Prova: página pública sem sessão e sem pedidos ao servidor; a página no repositório é a que o gerador faz; carta igual ao
// ficheiro (106 pratos, preços); sem telefone, e-mail, NIF, avaliações, reservas reais nem dados pessoais; fotos carregam;
// telemóvel e computador; a página comercial mostra o café e o restaurante de exemplo. Uso: node tests/exemplo-restaurante.test.mjs
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '').slice(0, 400)); } };
const F = path.join(raiz, 'conhecer/restaurante/index.html'), D = JSON.parse(fs.readFileSync(path.join(raiz, 'exemplo/restaurante.json'), 'utf8'));
const html = fs.readFileSync(F, 'utf8');
// o ficheiro publicado é o que o gerador faz (ninguém o editou à mão nem ficou desatualizado)
{
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exr-')), antes = html;
    execFileSync(process.execPath, [path.join(raiz, 'scripts/exemplo-restaurante.mjs')], { stdio: 'ignore' });
    const depois = fs.readFileSync(F, 'utf8'); if (depois !== antes) fs.writeFileSync(F, antes);
    testar('a página no repositório é igual à que o gerador faz agora', depois === antes);
    fs.rmSync(tmp, { recursive: true, force: true });
}
testar('etiquetas og completas e imagem de partilha 1200×630', ['og:title', 'og:description', 'og:image" content="https://diostock.pt/conhecer/restaurante/og.jpg?v=', 'og:image:width" content="1200', 'og:image:height" content="630', 'og:url', 'twitter:card" content="summary_large_image'].every(k => html.includes(k)) && fs.statSync(path.join(raiz, 'conhecer/restaurante/og.jpg')).size > 10000);
{
    const proibido = ['937', '+351', 'mailto:', 'NIF', '51938047', 'Calendario Virtuoso', 'Alfarrobeira', 'Dimitrije', 'avaliacoes', 'estrelas', 'ayjhifvby3', 'reservar/?r=', 'supabase', 'sb_publishable', 'bbrunchcascais', 'Herculano'];
    const achados = proibido.filter(p => html.includes(p));
    testar('sem telefone, e-mail, NIF, morada de sede, avaliações de clientes, token de reservas nem chaves do servidor', !achados.length, achados);
    testar('diz que é um exemplo, com autorização, e que nada é enviado', /Restaurante de exemplo/.test(html) && /autorizadas/.test(html) && /Nada aqui é enviado/.test(html));
    testar('ficheiro da carta sem dados pessoais (só pratos, textos e nomes de fotos)', !/@|\+351|9\d{8}|NIF/.test(JSON.stringify(Object.assign({}, D, { _nota: '' }))) && D.pratos.length === 106);
}
const browser = await chromium.launch();
const ligar = async page => {
    const pedidos = [];
    await page.route(/^https?:\/\//, r => {
        const u = new URL(r.request().url()); pedidos.push(u.host + u.pathname);
        if (u.host !== 'diostock.pt') return r.abort();
        let f = path.join(raiz, decodeURIComponent(u.pathname)); if (f.endsWith('/')) f += 'index.html';
        return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' });
    });
    return pedidos;
};
for (const [w, h, onde] of [[1280, 800, 'computador'], [390, 844, 'telemóvel']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500 });
    const erros = []; page.on('pageerror', e => erros.push(e.message));
    const pedidos = await ligar(page);
    await page.goto('https://diostock.pt/conhecer/restaurante/'); await page.waitForTimeout(1200);
    const v = await page.evaluate(() => ({ larg: document.documentElement.scrollWidth, vert: (document.querySelector('.vl-foto .vert') || {}).textContent, h1: document.querySelector('h1').textContent, fonte: getComputedStyle(document.querySelector('h1')).fontFamily, itens: document.querySelectorAll('.vl-l').length, tabs: document.querySelectorAll('[data-dm-tab]').length, pil: [...document.querySelectorAll('.vl-pil h3')].map(x => x.textContent), res: document.querySelectorAll('a[href*="reservar"]').length, lr: !!document.getElementById('livro-reclamacoes') }));
    testar(`${onde}: abre sem sessão, sem erros e nada sai do ecrã`, !erros.length && v.larg <= w + 1, { erros, v });
    testar(`${onde}: só pede ficheiros do próprio diostock.pt (nenhum servidor, nenhuma conta)`, pedidos.every(p => p.startsWith('diostock.pt/')), pedidos.filter(p => !p.startsWith('diostock.pt/')));
    testar(`${onde}: desenho Vila com "Welcome" ao alto e letra Domine`, v.vert === 'Welcome' && /Domine/.test(v.fonte) && v.h1 === 'Uma esplanada na vila', v);
    testar(`${onde}: carta com os 106 pratos em 24 categorias`, v.itens === 106 && v.tabs === 24, v);
    testar(`${onde}: a casa em 3 cartões (Bistrô, Bar, Specialty Coffee)`, v.pil.join() === 'Bistrô,Bar,Specialty Coffee', v.pil);
    testar(`${onde}: sem botão de reservas reais`, v.res === 0, v);
    const imgs = await page.evaluate(async () => { const l = [...document.images]; for (const i of l) { i.loading = 'eager'; } await Promise.all(l.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); return l.map(i => [i.src.split('/').pop(), i.naturalWidth]); });
    testar(`${onde}: as ${imgs.length} fotos carregam do diostock.pt`, imgs.length >= 13 && imgs.every(([, n]) => n > 0), imgs.filter(([, n]) => !n));
    // preços iguais ao ficheiro
    await page.click('[data-dm-tab="10"]'); await page.waitForTimeout(150);
    const pp = await page.evaluate(() => [...document.querySelectorAll('[data-dm-cat="10"] .vl-l')].map(l => [l.querySelector('.n').textContent, (l.querySelector('.p') || {}).textContent]));
    const esperado = D.pratos.filter(p => p.c === 'Pratos Principais').map(p => [p.n, p.p.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €']);
    testar(`${onde}: Pratos Principais com os preços do ficheiro (ex.: Moqueca de Camarão 16,00 €)`, JSON.stringify(pp.map(([n, p]) => [n, p.replace(/\s/g, ' ')])) === JSON.stringify(esperado.map(([n, p]) => [n, p.replace(/\s/g, ' ')])), { pp, esperado });
    await page.close();
}
// página comercial: café e restaurante de exemplo
{
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await ligar(page);
    await page.goto('https://diostock.pt/conhecer/'); await page.waitForTimeout(800);
    const c = await page.evaluate(() => ({ cards: [...document.querySelectorAll('#exemplos .ex-card h3')].map(x => x.textContent), links: [...document.querySelectorAll('#exemplos .ex-b a')].map(a => a.getAttribute('href')), img: (() => { const i = document.querySelector('#exemplos img[src*="exemplo-restaurante"]'); return i ? i.naturalWidth : -1; })() }));
    testar('página comercial: cartões "Café de exemplo" e "Restaurante de exemplo: BBrunch"', c.cards.join('|') === 'Café de exemplo|Restaurante de exemplo: BBrunch', c.cards);
    testar('página comercial: abre a app do café de exemplo e o site do restaurante de exemplo, sem conta', c.links.includes('../?exemplo=cafe') && c.links.includes('restaurante/'), c.links);
    testar('página comercial: a imagem do restaurante de exemplo existe', fs.existsSync(path.join(raiz, 'conhecer/img/exemplo-restaurante.webp')) && fs.existsSync(path.join(raiz, 'conhecer/img/exemplo-restaurante@2x.webp')));
    await page.click('#exemplos a[href="restaurante/"]'); await page.waitForTimeout(800);
    testar('página comercial: "Ver o site do restaurante" abre o exemplo', /\/conhecer\/restaurante\/$/.test(page.url()) && await page.evaluate(() => !!document.querySelector('.vl-foto')));
    await page.close();
}
await browser.close();
console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
