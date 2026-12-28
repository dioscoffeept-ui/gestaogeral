// Domínios próprios dos clientes (ex.: meucafe.pt) para os sites por modelo.
// Para cada domínio pedido na app cujo DNS já aponta para o GitHub Pages, cria (ou atualiza) um repositório público
// s-<endereço> com a página do site, o ficheiro CNAME e o ds-dominio.txt, e liga o GitHub Pages com HTTPS.
// O DNS do cliente nunca é alterado aqui. Precisa do segredo SITES_TOKEN (token do GitHub criado pelo dono do Dio'Stock
// com permissão para criar repositórios e configurar o Pages); sem ele, não faz nada e os domínios ficam "à espera".
const TOKEN = process.env.SITES_TOKEN, DONO = process.env.SITES_DONO || 'dioscoffeept-ui';
const URL_SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co', KEY = 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs';
const IPS4 = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'], ALVO = 'dioscoffeept-ui.github.io';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
if (!TOKEN) { console.log('Sem SITES_TOKEN: os domínios próprios ficam à espera. Ver supabase/functions/LEIA-ME.md (Domínios).'); process.exit(0); }
const gh = async (met, caminho, corpo) => {
  const r = await fetch('https://api.github.com' + caminho, { method: met, headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (_) {}
  return { status: r.status, j };
};
const dns = async (n, t) => { const r = await fetch('https://dns.google/resolve?name=' + encodeURIComponent(n) + '&type=' + t); const j = await r.json(); return (j.Answer || []).map(a => String(a.data || '').replace(/\.$/, '').toLowerCase()); };
const rp = await fetch(URL_SB + '/rest/v1/rpc/site_dominios_paginas', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: '{}' });
if (!rp.ok) { console.error('Erro ao ler os domínios', rp.status); process.exit(1); }
const lista = (await rp.json()).filter(d => /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d.dominio || '') && /^[a-z0-9-]{3,40}$/.test(d.slug || ''));
const org = (await gh('GET', '/orgs/' + DONO)).status === 200;
for (const d of lista) {
  // só avança quando o próprio cliente já apontou o domínio para o GitHub Pages (impede pedir domínios de outros)
  const [a, w] = await Promise.all([dns(d.dominio, 'A'), dns('www.' + d.dominio, 'CNAME')]);
  if (!a.some(ip => IPS4.includes(ip)) && !w.includes(ALVO)) { console.log(d.dominio, ': DNS ainda não aponta para o site'); continue; }
  const repo = 's-' + d.slug, R = `/repos/${DONO}/${repo}`;
  if ((await gh('GET', R)).status === 404) {
    const c = await gh('POST', org ? `/orgs/${DONO}/repos` : '/user/repos', { name: repo, description: `Site de ${d.dominio} (feito no Dio'Stock; conteúdo vem da app)`, private: false, auto_init: true, has_issues: false, has_wiki: false });
    if (c.status >= 300) { console.error(d.dominio, 'não criou o repositório', c.status); continue; }
  }
  const og = `https://diostock.pt/s/${d.slug}/og.jpg`;
  const html = `<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.dominio)}</title>
<link rel="canonical" href="https://${d.dominio}/">
<meta property="og:type" content="website">
<meta property="og:url" content="https://${d.dominio}/">
<meta property="og:image" content="${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<style>body{margin:0}</style>
</head><body>
<script>window.DS_SLUG=${JSON.stringify(d.slug)};</script>
<script src="https://diostock.pt/s/site.js"></script>
<script src="https://diostock.pt/s/pagina.js"></script>
</body></html>
`;
  const ficheiros = { 'index.html': html, '404.html': html, CNAME: d.dominio + '\n', 'ds-dominio.txt': d.slug + '\n' };
  for (const [nome, txt] of Object.entries(ficheiros)) {
    const atual = await gh('GET', `${R}/contents/${nome}`);
    const b64 = Buffer.from(txt).toString('base64');
    if (atual.status === 200 && atual.j && atual.j.content && atual.j.content.replace(/\n/g, '') === b64) continue;
    const p = await gh('PUT', `${R}/contents/${nome}`, { message: `Site ${d.dominio}: ${nome}`, content: b64, sha: atual.status === 200 ? atual.j.sha : undefined });
    if (p.status >= 300) console.error(d.dominio, nome, p.status);
  }
  const pg = await gh('GET', `${R}/pages`);
  if (pg.status === 404) await gh('POST', `${R}/pages`, { source: { branch: 'main', path: '/' } });
  const cfg = await gh('PUT', `${R}/pages`, { cname: d.dominio, https_enforced: true });
  if (cfg.status >= 300) await gh('PUT', `${R}/pages`, { cname: d.dominio });   // o certificado ainda não está pronto: tenta o HTTPS na próxima volta
  console.log(d.dominio, ': site no ar em', repo);
}
