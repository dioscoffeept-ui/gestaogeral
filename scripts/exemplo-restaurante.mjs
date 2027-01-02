// Restaurante de exemplo (02/01/2027): página fixa em conhecer/restaurante/ feita com o desenho "Vila" (inspirado no site da
// B Brunch) e a carta, os textos e as fotos da BBrunch, usados com autorização do dono. Sem telefone, e-mail, NIF, avaliações
// nem dados pessoais; sem reservas reais (o exemplo não envia nada). Prova-se sem sessão: é uma página pública.
// Uso: node scripts/exemplo-restaurante.mjs   (gera conhecer/restaurante/index.html e og.jpg)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const req = createRequire(import.meta.url);
const S = req(path.join(raiz, 's/site.js'));
const D = JSON.parse(fs.readFileSync(path.join(raiz, 'exemplo/restaurante.json'), 'utf8'));
const BASE = 'https://diostock.pt/', U = BASE + 'conhecer/restaurante/', IMG = BASE + 'conhecer/img/bbrunch/';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const c = S.novo('restaurante', D.nome, 'vila');
c.paginas.modo = 'uma';
Object.assign(c.textos, D.textos);
c.fotos.capa = IMG + D.capa + '.jpg';
c.fotos.galeria = D.galeria.map(n => IMG + n + '.jpg');
c.menu.titulo = D.menu.titulo; c.menu.nota = D.menu.nota;
c.menu.itens = D.pratos.map((p, i) => Object.assign({ id: 'bb' + i, n: p.n, c: p.c, p: p.p, d: p.d }, p.f ? { f: IMG + p.f + '.jpg' } : {}));
// só o que o exemplo tem: capa, a casa, menu e fotos (sem contactos nem reservas reais)
c.seccoes.forEach(s => { s.on = ['capa', 'sobre', 'menu', 'galeria'].includes(s.k); });
c.tema.anim = 'suave';

const titulo = 'BBrunch · Restaurante de exemplo do Dio\'Stock';
const desc = 'Um restaurante de exemplo feito no Dio\'Stock: site com a carta completa, fotos dos pratos e o desenho Vila. Veja antes de decidir.';
const ogF = path.join(raiz, 'conhecer/restaurante/og.jpg');
// ?v= com o resumo da imagem: se a imagem mudar, o WhatsApp vai buscá-la de novo (regra do verificar-og)
const og = fs.existsSync(ogF) ? U + 'og.jpg?v=' + req('node:crypto').createHash('sha1').update(fs.readFileSync(ogF)).digest('hex').slice(0, 8) : BASE + 'diostock-og.png?v=3';
const barra = `<div class="ex-r" role="note"><span><b>Restaurante de exemplo</b> feito no Dio'Stock com a carta e as fotos da BBrunch (autorizadas). Nada aqui é enviado.</span><a href="${BASE}conhecer/#exemplos">Voltar aos exemplos</a><a class="p" href="${BASE}">Experimentar o Dio'Stock</a></div>`;
const cssBarra = `.ex-r{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:10px max(5vw,18px);background:#231F20;color:#F6F3F0;font:500 14px/1.4 'Figtree',system-ui,sans-serif}.ex-r span{flex:1;min-width:220px}.ex-r a{color:#F6F3F0;font-weight:700;text-decoration:underline;text-underline-offset:3px}.ex-r a.p{background:#983808;color:#fff;text-decoration:none;border-radius:999px;padding:8px 14px}`;
const meta = `<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${U}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Dio'Stock">
<meta property="og:locale" content="pt_PT">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${U}">
<meta property="og:image" content="${og}">
<meta property="og:image:secure_url" content="${og}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Três bowls numa mesa da esplanada">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${og}">
<link rel="icon" href="${BASE}favicon.ico">`;
let html = S.doc(c, { nome: D.nome }, {});
html = html.replace(/<title>[^<]*<\/title>/, () => meta).replace('</style>', () => cssBarra + '</style>').replace('<body>', () => '<body class="ds-exemplo-restaurante">' + barra) + '\n';
if (!/og:image/.test(html) || !/class="ex-r"/.test(html)) throw new Error('página de exemplo incompleta');
const dir = path.join(raiz, 'conhecer/restaurante'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'index.html'), html);
// imagem de partilha 1200×630 (regra fixa): a foto de capa inteira com margem sobre a mesma foto desfocada
if (process.argv.includes('--og')) {
  const sharp = req('sharp');
  const buf = fs.readFileSync(path.join(raiz, 'conhecer/img/bbrunch', D.capa + '.jpg'));
  const fundo = await sharp(buf).resize(1200, 630, { fit: 'cover' }).blur(28).modulate({ brightness: 0.82 }).toBuffer();
  const frente = await sharp(buf).resize(1120, 550, { fit: 'inside' }).toBuffer(); const fm = await sharp(frente).metadata();
  const out = await sharp(fundo).composite([{ input: frente, left: Math.round((1200 - fm.width) / 2), top: Math.round((630 - fm.height) / 2) }]).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  fs.writeFileSync(path.join(dir, 'og.jpg'), out);
}
console.log('conhecer/restaurante/index.html', html.length, 'bytes,', c.menu.itens.length, 'pratos');
