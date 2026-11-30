// Descarrega as fotografias da sessão Beach Pizza (pasta partilhada na Drive) e gera versões leves para o site.
// Saída: beachpizza/img/NN.webp (1800px), beachpizza/img/NN-s.webp (800px), beachpizza/img/folha.jpg (folha de contacto)
import sharp from 'sharp';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const FOTOS = [
  '1p3R8bolSLv8kwupaPl-UpIcTDpuI_1OV', // DSC03465
  '11ZS3fZzZcAZH_L-97R6DSqDTyy2ClJAA', // DSC03586
  '11NTsJ74S0qE4Iz34K_sAocnxb2aJdwkA', // DSC03649
  '1sPMK9GrYZv55CrDfJzZUx5xWET8Vv15X', // DSC03653
  '1KgiAcOYurGl1RJ8DA48c7bHw6BxVS93g', // DSC03656
  '1taWdHc4wJaGSPP4qQ4h_hCV7MkfkEj1W', // DSC03829
  '13sVyN5iNLbuZ__EE57XqFm_apNkBAO4I', // DSC03920
  '1meXAibdmyddFm6V6vut6mMWOyFBmZ5zd', // DSC03924
  '1yCdeWF3aHhTzWT8oDyhCZmh4ZvWjKHNu', // DSC03925
  '1UyZ99N2q334IZ9_DqRRkh_GIKPGgIf01', // DSC03975
  '1rEkzvLguHL65usmHj68MU6xqrn3mGUAJ', // DSC03982
  '1TTKfGWKojOmovB0hfECd9ZAnRLJosAwd', // DSC03987
  '1y7ahHl2kFkr7VYfrzmhrqALzrF8ROFDc', // DSC04067
  '1-zYZ2tka8oFJBFfcObZ8e8YVXw8xmnSA', // DSC04068
  '1yZrMOGiMmnAv5YtT5QEuxqhXMGOrwW5I', // DSC04071
  '1K7DNZA35iUx62uL_vQyQDyW7oY5spvRP', // DSC04075
  '16On_a6NwK43L3TeQhXRz6Dgyw6XwhSfw', // DSC04077
  '1pJuTAlpmylSwTuXIY8X3c9I7Crk7tfIE', // DSC04083
  '17xOgsIArAz4e8mlnrDM6n9tcM22SukYE', // DSC04098
  '12Wnr9lLaMzhRKPaCoQlvckOXi07IXgxB', // DSC04194
];

const dir = 'beachpizza/img';
mkdirSync(dir, { recursive: true });
const tiles = [];
for (let i = 0; i < FOTOS.length; i++) {
  const n = String(i + 1).padStart(2, '0');
  const url = `https://drive.usercontent.google.com/download?id=${FOTOS[i]}&export=download&confirm=t`;
  let buf;
  try {
    const r = await fetch(url, { redirect: 'follow' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    buf = Buffer.from(await r.arrayBuffer());
    const meta = await sharp(buf).metadata();
    if (!meta.width) throw new Error('não é imagem');
  } catch (e) { console.error('falhou', n, FOTOS[i], e.message); continue; }
  const base = sharp(buf).rotate();
  if (!existsSync(`${dir}/${n}.webp`)) await base.clone().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toFile(`${dir}/${n}.webp`);
  if (!existsSync(`${dir}/${n}-s.webp`)) await base.clone().resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toFile(`${dir}/${n}-s.webp`);
  const t = await base.clone().resize(360, 270, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
  const label = Buffer.from(`<svg width="360" height="270"><rect x="0" y="0" width="64" height="40" fill="#000"/><text x="10" y="30" font-size="28" font-family="sans-serif" fill="#fff">${n}</text></svg>`);
  tiles.push(await sharp(t).composite([{ input: label, top: 0, left: 0 }]).jpeg().toBuffer());
  console.log('ok', n);
}
// folha de contacto (para escolher as fotos)
const cols = 5, rows = Math.ceil(tiles.length / cols);
if (tiles.length) {
  await sharp({ create: { width: cols * 360, height: rows * 270, channels: 3, background: '#111' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * 360, top: Math.floor(i / cols) * 270 })))
    .jpeg({ quality: 70 }).toFile(`${dir}/folha.jpg`);
}
// fotos dos pratos (as mesmas das fichas da app Dio'Stock)
const { readFileSync } = await import('node:fs');
const pratos = JSON.parse(readFileSync('scripts/fotos-beachpizza-menu.json', 'utf8'));
mkdirSync('beachpizza/menu', { recursive: true });
for (const [k, url] of Object.entries(pratos)) {
  const f = `beachpizza/menu/${k}.webp`;
  if (existsSync(f)) continue;
  try {
    const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    await sharp(Buffer.from(await r.arrayBuffer())).rotate().resize(640, 640, { fit: 'cover' }).webp({ quality: 70 }).toFile(f);
    console.log('prato', k);
  } catch (e) { console.error('prato falhou', k, e.message); }
}
// logótipo (o mesmo do perfil na app)
try {
  const r = await fetch('https://brisrzuvvxkkzhmhsgro.supabase.co/storage/v1/object/public/fotos/687cf1fd-3ec1-4256-9a0c-bf59bca1fe80/logo-mwkp5bie.jpg');
  if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); await sharp(b).resize(512, 512, { fit: 'inside' }).png().toFile(`${dir}/logo.png`); console.log('logo'); }
} catch (e) { console.error('logo falhou', e.message); }
writeFileSync(`${dir}/LEIA.txt`, 'Geradas por scripts/fotos-beachpizza.mjs a partir da pasta "Fotografias Sessão beach Pizza" na Drive.\n');
