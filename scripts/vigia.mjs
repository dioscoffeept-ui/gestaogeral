// Alerta simples: de hora a hora abre o que os clientes abrem e falha se algo demorar mais de 1 s ou der erro.
// Quando falha, o GitHub envia e-mail ao dono do repositório (aviso normal de "workflow falhou").
const SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co';
const KEY = 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs';
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const LIMITE = Number(process.env.VIGIA_LIMITE_MS || 1000);
const PROVAS = [
  ['Servidor (Supabase) a responder', () => fetch(`${SB}/auth/v1/health`, { headers: { apikey: KEY } })],
  ['Reservas: informação', () => fetch(`${SB}/rest/v1/rpc/reserva_site_info`, { method: 'POST', headers: H, body: JSON.stringify({ p_token: '4fx0e58ys1' }) })],
  ['Site público: conteúdo', () => fetch(`${SB}/rest/v1/rpc/site_modelo_publico`, { method: 'POST', headers: H, body: JSON.stringify({ p_slug: 'dio-stock' }) })],
  ['App: página inicial', () => fetch('https://diostock.pt/')],
  ['Reservas: página', () => fetch('https://diostock.pt/reservar/?r=4fx0e58ys1')],
];
const mediana = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
let falhou = false, md = `## Vigia (limite ${LIMITE} ms)\n\n| O quê | Mediana | Estado |\n|---|---|---|\n`;
for (const [nome, f] of PROVAS) {
  const tempos = []; let erro = '';
  for (let i = 0; i < 3; i++) {             // 3 tentativas: um pico isolado não dispara alerta
    const t0 = performance.now();
    try { const r = await f(); await r.arrayBuffer(); if (!r.ok) erro = 'HTTP ' + r.status; } catch (e) { erro = String(e.message || e); }
    tempos.push(performance.now() - t0);
  }
  const m = Math.round(mediana(tempos));
  const mal = !!erro || m > LIMITE;
  if (mal) falhou = true;
  md += `| ${nome} | ${m} ms | ${erro ? 'ERRO ' + erro : (m > LIMITE ? 'LENTO' : 'ok')} |\n`;
}
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) (await import('node:fs')).appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
if (falhou) { console.error('ALERTA: resposta acima de ' + LIMITE + ' ms ou erro.'); process.exit(1); }
