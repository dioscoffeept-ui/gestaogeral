/* Dio'Stock · domínio próprio do cliente (ex.: meucafe.pt) para um site por modelo.
   O domínio é do cliente e fica registado em nome dele. O Dio'Stock nunca altera o DNS: só diz que registos criar
   e verifica (DNS público via dns.google e HTTPS). Os registos pedidos não mexem no e-mail (MX, SPF, DMARC). */
(function (root) {
  'use strict';
  const IPS4 = ['185.199.108.153', '185.199.109.153', '185.199.110.153', '185.199.111.153'];   // GitHub Pages
  const IPS6 = ['2606:50c0:8000::153', '2606:50c0:8001::153', '2606:50c0:8002::153', '2606:50c0:8003::153'];
  const ALVO_WWW = 'dioscoffeept-ui.github.io';
  const FICHEIRO = 'ds-dominio.txt';   // o site no domínio do cliente responde com o endereço do site Dio'Stock

  function normalizar(d) {
    d = String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/\.$/, '').replace(/^www\./, '');
    try { if (/[^\x00-\x7f]/.test(d)) d = new URL('https://' + d).hostname; } catch (_) {}
    return d;
  }
  function valido(d) { return /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d) && d.length <= 253 && !/(^|\.)(diostock\.pt|github\.io|supabase\.co)$/.test(d); }
  // registo a registo, como aparece no painel do fornecedor do domínio
  function registos(d) {
    return [
      ...IPS4.map(v => ({ tipo: 'A', nome: '@', valor: v, obrig: true })),
      { tipo: 'CNAME', nome: 'www', valor: ALVO_WWW, obrig: true },
      ...IPS6.map(v => ({ tipo: 'AAAA', nome: '@', valor: v, obrig: false }))
    ];
  }
  async function dnsGoogle(nome, tipo, f) {
    const r = await (f || fetch)('https://dns.google/resolve?name=' + encodeURIComponent(nome) + '&type=' + tipo, { cache: 'no-store' });
    if (!r.ok) throw new Error('dns ' + r.status);
    const j = await r.json();
    return { status: j.Status, resp: (j.Answer || []).map(a => ({ tipo: a.type, valor: String(a.data || '').replace(/\.$/, '').toLowerCase() })) };
  }
  // tipos numéricos do DNS: 1 A, 5 CNAME, 15 MX, 16 TXT, 28 AAAA
  async function verificar(dominio, op) {
    op = op || {}; const f = op.fetch, d = normalizar(dominio), slug = op.slug || '';
    const out = { dominio: d, estado: 'a_espera', falta: [], ok: [], email: { mx: [], spf: false, dmarc: false, avisos: [] }, quando: new Date().toISOString() };
    if (!valido(d)) { out.estado = 'erro'; out.falta.push('O domínio não parece válido. Escreva só o nome, por exemplo meucafe.pt.'); return out; }
    let A, W, MX, TXT, DM, CNA;
    try {
      [A, W, MX, TXT, DM, CNA] = await Promise.all([dnsGoogle(d, 'A', f), dnsGoogle('www.' + d, 'CNAME', f), dnsGoogle(d, 'MX', f), dnsGoogle(d, 'TXT', f), dnsGoogle('_dmarc.' + d, 'TXT', f), dnsGoogle(d, 'CNAME', f)]);
    } catch (e) { out.estado = 'erro'; out.falta.push('Não conseguimos consultar o DNS agora. Verifique a ligação e tente de novo.'); return out; }
    if (A.status === 3) { out.estado = 'erro'; out.falta.push('Este domínio ainda não existe na internet. Se acabou de o registar, espere umas horas; se não, confirme se está bem escrito.'); return out; }
    // e-mail: só se lê, nunca se pede para mudar
    out.email.mx = MX.resp.filter(x => x.tipo === 15).map(x => x.valor.replace(/^\d+\s+/, ''));
    out.email.spf = TXT.resp.some(x => x.tipo === 16 && /v=spf1/i.test(x.valor));
    out.email.dmarc = DM.resp.some(x => x.tipo === 16 && /v=dmarc1/i.test(x.valor));
    if (out.email.mx.some(m => m === d)) out.email.avisos.push('O e-mail usa o mesmo endereço do site (' + d + '). Antes de mudar o registo @, fale com quem gere o e-mail: pode deixar de receber mensagens.');
    const cnApex = CNA.resp.filter(x => x.tipo === 5).map(x => x.valor);
    if (cnApex.length) { out.falta.push('O "@" tem um registo CNAME (' + cnApex[0] + '). Apague-o e crie os 4 registos A: um CNAME no "@" também atrapalha o e-mail.'); if (out.email.mx.length) out.email.avisos.push('O CNAME no "@" pode estar a afetar o e-mail deste domínio.'); }
    const ips = A.resp.filter(x => x.tipo === 1).map(x => x.valor);
    const certos = IPS4.filter(ip => ips.includes(ip)), estranhos = cnApex.length ? [] : ips.filter(ip => !IPS4.includes(ip));
    if (!cnApex.length) {
      if (certos.length === IPS4.length) out.ok.push('Os 4 registos A do "@" estão certos.');
      else if (certos.length) out.falta.push('Faltam ' + (IPS4.length - certos.length) + ' dos 4 registos A do "@": ' + IPS4.filter(i => !certos.includes(i)).join(', ') + '.');
      else out.falta.push('Crie os 4 registos A do "@".');
      if (estranhos.length) out.falta.push('Há um registo A antigo a apontar para outro sítio (' + estranhos.join(', ') + '). Apague só esse registo A, não mexa nos outros.');
    }
    const w = W.resp.filter(x => x.tipo === 5).map(x => x.valor);
    if (w.includes(ALVO_WWW)) out.ok.push('O "www" está certo.');
    else if (w.length) out.falta.push('O "www" aponta para ' + w[0] + '. Mude o valor para ' + ALVO_WWW + '.');
    else out.falta.push('Crie o registo CNAME do "www" para ' + ALVO_WWW + '.');
    if (out.falta.length) { out.estado = estranhos.length || cnApex.length || (w.length && !w.includes(ALVO_WWW)) ? 'erro' : 'a_espera'; return out; }
    out.estado = 'dns_ok';
    // HTTPS: o site no domínio responde com o seu endereço (ficheiro ds-dominio.txt) num certificado válido
    if (op.https !== false) {
      try {
        const r = await (f || fetch)('https://' + d + '/' + FICHEIRO + '?t=' + Date.now(), { cache: 'no-store' });
        const t = r.ok ? (await r.text()).trim() : '';
        if (r.ok && (!slug || t === slug)) { out.estado = 'ligado'; out.ok.push('O site abre em https://' + d + ' com cadeado (HTTPS).'); }
        else out.falta.push(r.ok ? 'O domínio mostra outro site. Confirme os registos.' : 'Os registos estão certos. Falta o Dio\'Stock pôr o site no ar neste domínio e o certificado HTTPS ficar pronto (normalmente menos de 1 hora, às vezes até 24 h).');
      } catch (_) { out.falta.push('Os registos estão certos. Falta o certificado HTTPS ficar pronto (normalmente menos de 1 hora, às vezes até 24 h). Volte a verificar mais tarde.'); }
    }
    return out;
  }
  const api = { IPS4, IPS6, ALVO_WWW, FICHEIRO, normalizar, valido, registos, verificar };
  root.DSDominio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
