// Segurança estática (22/12/2026): nenhum segredo em ficheiros publicados e nenhum pedido a terceiros antes do consentimento.
// Uso: node tests/seguranca.test.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, falhas = 0; const testar = (n, c, i) => { if (c) { ok++; console.log('✓', n); } else { falhas++; console.log('✗', n, JSON.stringify(i ?? '')); } };
const ficheiros = [];
(function andar(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (/^(node_modules|\.git|vendor|fontes)$/.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) andar(p); else if (/\.(html|js|mjs|ts|json|yml|md|css|txt|webmanifest)$/.test(e.name)) ficheiros.push(p); } })(raiz);
const SEG = { 'chave secreta Supabase': /sb_secret_[A-Za-z0-9_-]{10,}/, 'Stripe sk_': /sk_(live|test)_[A-Za-z0-9]{10,}/, 'webhook whsec_': /whsec_[A-Za-z0-9]{10,}/, 'chave Anthropic': /sk-ant-[A-Za-z0-9_-]{10,}/, 'token GitHub': /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/, 'chave Google': /AIza[0-9A-Za-z_-]{30,}/, 'chave privada': /-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'URL Postgres com senha': /postgres(ql)?:\/\/[^\s"']+:[^\s"'@]+@/ };
const achados = [];
for (const f of ficheiros) {
  const s = fs.readFileSync(f, 'utf8');
  for (const [n, rx] of Object.entries(SEG)) if (rx.test(s)) achados.push(n + ' em ' + path.relative(raiz, f));
  // JWT com papel service_role escrito no código
  for (const m of s.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) { try { const pl = JSON.parse(Buffer.from(m[1], 'base64url').toString()); if (pl.role && pl.role !== 'anon') achados.push('JWT ' + pl.role + ' em ' + path.relative(raiz, f)); } catch (_) {} }
}
testar('nenhum segredo (só a chave pública do Supabase) nos ficheiros do site', achados.length === 0, achados);
const html = ficheiros.filter(f => f.endsWith('.html'));
const google = html.filter(f => /fonts\.(googleapis|gstatic)\.com|googletagmanager|google-analytics|clarity\.ms|connect\.facebook/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(raiz, f));
testar('nenhuma página carrega letras, estatísticas ou pixels de terceiros (os termos prometem isto)', google.length === 0, google);
const priv = fs.readFileSync(path.join(raiz, 'termos.html'), 'utf8');
const vApp = (fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').match(/DS_TERMOS_V = '([\d-]+)'/) || [])[1];
testar('a versão dos termos na página é a mesma que a app pede para aceitar (' + vApp + ')', vApp && priv.includes('Versão ' + vApp), vApp);
const app = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
testar('recuperar acesso não revela se o e-mail tem conta', !app.includes('Não existe conta com este e-mail') && app.includes('Se existir uma conta com este e-mail'));
console.log(`\n${ok} certos, ${falhas} errados`); process.exit(falhas ? 1 : 0);
