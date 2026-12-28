// Cria uma página por site publicado com os modelos do Dio'Stock (s/<endereço>/), com a pré-visualização própria
// (banner 1200×630 a partir da foto de capa) e o conteúdo publicado já dentro (aparece logo e o Google lê).
// Corre no GitHub Actions; só lê dados públicos (os mesmos que a página mostra). Páginas de sites que deixaram de estar
// publicados ou foram escondidos são retiradas (só os ficheiros gerados; os dados ficam no servidor).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { createRequire } from 'node:module';
const DSSite = createRequire(import.meta.url)(path.resolve('s/site.js'));

const URL_SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co';
const KEY = 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs';
const BASE = 'https://diostock.pt/';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rpc = async (fn, body) => {
  const r = await fetch(URL_SB + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  if (!r.ok) throw new Error(fn + ' ' + r.status + ' ' + await r.text());
  return r.json();
};
let lista, publicos = {}, dominios = [];
if (process.env.SITES_JSON) { const j = JSON.parse(fs.readFileSync(process.env.SITES_JSON, 'utf8')); lista = j.lista; publicos = j.publicos; dominios = j.dominios || []; }   // teste local
else {
  try { lista = await rpc('site_modelo_paginas'); } catch (e) { console.error('Erro ao ler os sites', e.message); process.exit(1); }
  for (const s of lista) { try { publicos[s.slug] = await rpc('site_modelo_publico', { p_slug: s.slug }); } catch (e) { console.error(s.slug, e.message); } }
  try { dominios = await rpc('site_dominios_paginas'); } catch (e) { console.error('domínios', e.message); }
}
// domínio próprio ligado = o site responde no domínio, com HTTPS, com o endereço certo (ficheiro ds-dominio.txt). Só então o
// endereço diostock.pt/s/<endereço>/ passa a levar para lá; antes disso continua a mostrar o site (nada se parte).
const ligado = {};
for (const d of dominios || []) {
  if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d.dominio || '')) continue;
  try {
    let ok;
    if (process.env.DOMINIOS_OK) ok = JSON.parse(process.env.DOMINIOS_OK).includes(d.dominio);
    else { const r = await fetch('https://' + d.dominio + '/ds-dominio.txt?t=' + Date.now(), { redirect: 'follow' }); ok = r.ok && (await r.text()).trim() === d.slug; }
    if (ok) ligado[d.slug] = d.dominio;
  } catch (_) {}
}
lista = (lista || []).filter(s => /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s.slug || ''));

// REGRA FIXA (ver PRE-VISUALIZACAO.md): og:image sempre JPEG 1200×630, até 300 KB, imagem inteira com margem.
const OG_W = 1200, OG_H = 630, OG_MAX = 280 * 1024, MARGEM = 40;
async function bannerOG(buf) {
  const fundo = await sharp(buf).rotate().resize(OG_W, OG_H, { fit: 'cover' }).blur(28).modulate({ brightness: 0.82 }).toBuffer();
  const frente = await sharp(buf).rotate().resize(OG_W - 2 * MARGEM, OG_H - 2 * MARGEM, { fit: 'inside' }).toBuffer();
  const fm = await sharp(frente).metadata();
  const plano = await sharp(fundo).composite([{ input: frente, left: Math.round((OG_W - fm.width) / 2), top: Math.round((OG_H - fm.height) / 2) }]).flatten({ background: '#F6F3F0' }).toBuffer();
  for (const q of [84, 76, 68, 60, 52]) { const out = await sharp(plano).jpeg({ quality: q, mozjpeg: true }).toBuffer(); if (out.length <= OG_MAX || q === 52) return out; }
}
async function imagem(src, dir) {
  const f = path.join(dir, 'og.jpg');
  if (/^https:\/\//.test(src || '')) {
    try {
      const r = await fetch(src); if (!r.ok) throw new Error('http ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer()); if (buf.length < 1000 || buf.length > 15e6) throw new Error('tamanho');
      const og = await bannerOG(buf);
      if (!fs.existsSync(f) || !fs.readFileSync(f).equals(og)) fs.writeFileSync(f, og);
    } catch (e) { console.error('imagem', src, e.message); }
  }
  if (fs.existsSync(f)) return BASE + 's/' + path.basename(dir) + '/og.jpg?v=' + crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
  return BASE + 'diostock-og.png?v=3';
}
for (const s of lista) {
  const dir = path.resolve('s', s.slug); fs.mkdirSync(dir, { recursive: true });
  const img = await imagem(s.imagem, dir), u = BASE + 's/' + s.slug + '/';
  const titulo = s.titulo && s.titulo !== s.nome ? `${s.nome} · ${s.titulo}` : s.nome;
  const desc = s.descricao || `${s.nome}: menu, horário e contactos.`;
  const pub = publicos[s.slug] && publicos[s.slug].ok ? publicos[s.slug] : null;
  const json = pub ? JSON.stringify(pub).replace(/</g, '\\u003c') : 'null';
  // páginas do site (Início = s/<endereço>/; as outras em s/<endereço>/<página>/)
  const paginas = [{ k: 'inicio', t: '' }].concat(pub && pub.site && pub.site.paginas && pub.site.paginas.modo === 'varias' ? DSSite.paginasComConteudo(pub.site, pub).filter(p => p.k !== 'inicio') : []);
  for (const pg of paginas) {
  const sub = pg.k === 'inicio' ? '' : pg.k + '/', uP = u + sub, dom = ligado[s.slug] ? 'https://' + ligado[s.slug] + '/' + sub : '';
  const tituloP = pg.k === 'inicio' ? titulo : `${pg.t} · ${s.nome}`;
  const html = `<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(tituloP)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${dom || uP}">${dom ? `\n<meta http-equiv="refresh" content="0; url=${dom}">\n<script>location.replace('${dom}' + location.hash);</script>` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(s.nome)}">
<meta property="og:locale" content="pt_PT">
<meta property="og:title" content="${esc(tituloP)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${uP}">
<meta property="og:image" content="${img}">
<meta property="og:image:secure_url" content="${img}">
<meta property="og:image:type" content="${img.includes('.png') ? 'image/png' : 'image/jpeg'}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(s.nome)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(tituloP)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${img}">
<style>body{margin:0}</style>
</head><body>
<script>window.DS_SLUG=${JSON.stringify(s.slug)};${pg.k === 'inicio' ? '' : `window.DS_PAGINA=${JSON.stringify(pg.k)};`}window.DS_SITE_JSON=${json};</script>
<script src="/s/site.js"></script>
<script src="/s/pagina.js"></script>
</body></html>
`;
  const pdir = path.join(dir, sub); fs.mkdirSync(pdir, { recursive: true });
  const f = path.join(pdir, 'index.html');
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { fs.writeFileSync(f, html); console.log('site', s.slug + (sub ? '/' + pg.k : '')); }
  }
  // páginas que deixaram de existir (desligadas, ou o site voltou a ser de uma página): sai o ficheiro gerado
  const ks = new Set(paginas.map(p => p.k));
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || ks.has(d.name) || !DSSite.PAGINAS[d.name]) continue;
    const fi = path.join(dir, d.name, 'index.html');
    if (fs.existsSync(fi) && /window\.DS_PAGINA=/.test(fs.readFileSync(fi, 'utf8'))) { fs.rmSync(path.join(dir, d.name), { recursive: true }); console.log('página retirada', s.slug + '/' + d.name); }
  }
}
// páginas de sites que deixaram de estar publicados (ou foram escondidos): o ficheiro gerado sai; os dados ficam no servidor
if (!process.env.SITES_JSON || process.env.SITES_LIMPAR) {
  const vivos = new Set(lista.map(s => s.slug));
  for (const d of fs.readdirSync(path.resolve('s'), { withFileTypes: true })) {
    if (!d.isDirectory() || d.name === 'fontes' || vivos.has(d.name) || !/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(d.name)) continue;
    if (!fs.existsSync(path.resolve('s', d.name, 'index.html')) || !/window\.DS_SLUG=/.test(fs.readFileSync(path.resolve('s', d.name, 'index.html'), 'utf8'))) continue;   // só páginas geradas por este script
    fs.rmSync(path.resolve('s', d.name), { recursive: true }); console.log('site retirado', d.name);
  }
}
console.log(lista.length + ' sites');
