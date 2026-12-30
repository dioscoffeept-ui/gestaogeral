// Teste de carga controlado (só leituras públicas: nada é gravado, nenhuma reserva é criada).
// Simula N pessoas a abrir a página de reservas, o site público e a app (ficheiro da app) ao mesmo tempo.
// Uso: node scripts/carga.mjs 20,50,100     → escreve carga-resultado.json e um resumo em Markdown.
// Para sozinho se os erros passarem 5% ou se o p95 passar 5 s num nível (não sobe para o seguinte).
import fs from 'node:fs';

const SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co';
const KEY = 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs';
const SITE = process.env.CARGA_SITE || 'https://diostock.pt';
const TOKEN = process.env.CARGA_TOKEN || '4fx0e58ys1';   // reservas da conta Dio'Stock (demonstração)
const SLUG = process.env.CARGA_SLUG || 'dio-stock';
const NIVEIS = (process.argv[2] || '20,50,100').split(',').map(Number).filter(Boolean);
const VOLTAS = Number(process.env.CARGA_VOLTAS || 3);
const amanha = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);

const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const rpc = (fn, body) => () => fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(body) });
const get = (u) => () => fetch(u, { headers: { 'Accept-Encoding': 'gzip, br' } });

// o que uma pessoa faz, por ordem
const PASSOS = [
  ['reservas: página', get(`${SITE}/reservar/?r=${TOKEN}`)],
  ['reservas: info', rpc('reserva_site_info', { p_token: TOKEN })],
  ['reservas: dias cheios', rpc('reserva_site_cheias', { p_token: TOKEN, p_data: amanha, p_pessoas: 2 })],
  ['reservas: simular hora', rpc('reserva_site_simular', { p_token: TOKEN, p_pessoas: 2, p_data: amanha, p_hora: '20:00' })],
  ['site: página', get(`${SITE}/s/${SLUG}/`)],
  ['site: conteúdo', rpc('site_modelo_publico', { p_slug: SLUG })],
  ['app: ficheiro (1.ª visita)', get(`${SITE}/`)],
];

const dorme = ms => new Promise(r => setTimeout(r, ms));
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };

async function medir(nome, f) {
  const t0 = performance.now();
  try {
    const r = await f();
    const corpo = await r.arrayBuffer();
    const ms = performance.now() - t0;
    return { nome, ms, ok: r.ok, estado: r.status, bytes: corpo.byteLength };
  } catch (e) {
    return { nome, ms: performance.now() - t0, ok: false, estado: 'rede', erro: String(e && e.message || e) };
  }
}

async function pessoa() {
  await dorme(Math.random() * 2000);           // chegam espalhadas por 2 s
  const r = [];
  for (let v = 0; v < VOLTAS; v++) {
    for (const [nome, f] of PASSOS) r.push(await medir(nome, f));
    await dorme(1000 + Math.random() * 2000);  // tempo a ler a página
  }
  return r;
}

const resumo = (lista) => {
  const ms = lista.map(x => x.ms), erros = lista.filter(x => !x.ok);
  return { pedidos: lista.length, erros: erros.length, p50: Math.round(pct(ms, 50)), p95: Math.round(pct(ms, 95)), max: Math.round(Math.max(...ms)), estadosErro: [...new Set(erros.map(e => e.estado))] };
};

const sentinela = async () => (await medir('sentinela', rpc('reserva_site_info', { p_token: TOKEN }))).ms;

const saida = { inicio: new Date().toISOString(), niveis: [] };
for (const n of NIVEIS) {
  const antes = await sentinela();
  const t0 = performance.now();
  const todas = (await Promise.all(Array.from({ length: n }, pessoa))).flat();
  const dur = (performance.now() - t0) / 1000;
  const porPasso = {};
  for (const [nome] of PASSOS) porPasso[nome] = resumo(todas.filter(x => x.nome === nome));
  const geral = resumo(todas);
  const depois = await sentinela();
  const nivel = { pessoas: n, segundos: Math.round(dur), pedidos_por_seg: +(todas.length / dur).toFixed(1), geral, porPasso, sentinela_antes_ms: Math.round(antes), sentinela_depois_ms: Math.round(depois) };
  saida.niveis.push(nivel);
  console.log(`${n} pessoas: ${geral.pedidos} pedidos, ${geral.erros} erros, p50 ${geral.p50} ms, p95 ${geral.p95} ms, máx ${geral.max} ms`);
  if (geral.erros / geral.pedidos > 0.05 || geral.p95 > 5000) { saida.parou = `parou em ${n}: erros ou p95 acima do limite`; console.log(saida.parou); break; }
  await dorme(15000);                           // deixa o servidor respirar entre níveis
}
saida.fim = new Date().toISOString();
fs.writeFileSync('carga-resultado.json', JSON.stringify(saida, null, 2));

let md = `## Teste de carga (só leituras públicas)\n\n| Pessoas | Pedidos | Erros | p50 | p95 | Máx | Pedidos/s |\n|---|---|---|---|---|---|---|\n`;
for (const l of saida.niveis) md += `| ${l.pessoas} | ${l.geral.pedidos} | ${l.geral.erros} | ${l.geral.p50} ms | ${l.geral.p95} ms | ${l.geral.max} ms | ${l.pedidos_por_seg} |\n`;
for (const l of saida.niveis) {
  md += `\n### ${l.pessoas} pessoas\n\n| Passo | p50 | p95 | Máx | Erros |\n|---|---|---|---|---|\n`;
  for (const [k, v] of Object.entries(l.porPasso)) md += `| ${k} | ${v.p50} ms | ${v.p95} ms | ${v.max} ms | ${v.erros}${v.estadosErro.length ? ' (' + v.estadosErro.join(', ') + ')' : ''} |\n`;
}
if (saida.parou) md += `\n**${saida.parou}**\n`;
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);
