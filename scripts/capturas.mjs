// Capturas de páginas públicas (telemóvel e computador) para verificar um site real depois de publicar.
// Uso no GitHub Actions (fluxo "Capturas de páginas", manual): URLS="https://… https://…" node scripts/capturas.mjs
// Só abre páginas públicas; não preenche formulários nem envia nada.
import { chromium } from 'playwright';
import fs from 'node:fs';
const urls = String(process.env.URLS || '').split(/\s+/).filter(u => /^https:\/\/(diostock\.pt|[a-z0-9.-]+\.pt)\//i.test(u));
fs.mkdirSync('capturas', { recursive: true });
const b = await chromium.launch(); const rel = [];
for (const u of urls) {
  for (const [w, h, n] of [[1280, 900, 'computador'], [390, 844, 'telemovel']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, reducedMotion: 'reduce', locale: 'pt-PT' });
    const p = await ctx.newPage(); const erros = [];
    p.on('pageerror', e => erros.push(e.message)); p.on('requestfailed', r => erros.push('falhou: ' + r.url()));
    const r = await p.goto(u, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => { erros.push(e.message); return null; });
    await p.waitForTimeout(2500);
    const nome = u.replace(/^https:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '') + '-' + n;
    await p.screenshot({ path: `capturas/${nome}.png`, fullPage: true });
    const info = await p.evaluate(() => ({ titulo: document.title, url: location.href, og: (document.querySelector('meta[property="og:image"]') || {}).content || '', links: [...document.querySelectorAll('.top > .w > nav a')].map(a => a.getAttribute('href')), imgs: [...document.images].filter(i => !i.complete || !i.naturalWidth).length }));
    rel.push({ u, n, estado: r && r.status(), ...info, erros: erros.slice(0, 8) });
    await ctx.close();
  }
}
await b.close();
fs.writeFileSync('capturas/relatorio.json', JSON.stringify(rel, null, 2));
console.log(JSON.stringify(rel, null, 2));
