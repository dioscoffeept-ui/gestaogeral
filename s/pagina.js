/* Dio'Stock · página pública de um site feito por modelo. Lê o que está publicado (site_modelo_publico) e desenha com site.js. */
(function () {
  'use strict';
  var URL_SB = 'https://brisrzuvvxkkzhmhsgro.supabase.co', KEY = 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs';
  var q = new URLSearchParams(location.search);
  var slug = String(window.DS_SLUG || q.get('n') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  var caminho = location.pathname, emS = caminho.indexOf('/s/') === 0;
  var mS = caminho.match(/^\/s\/[a-z0-9-]+\/([a-z]+)\/?$/i);
  var pedida = String(window.DS_PAGINA || q.get('p') || (mS && mS[1]) || (!emS ? (caminho.split('/').filter(Boolean)[0] || '') : '') || 'inicio').toLowerCase();
  if (!DSSite.PAGINAS[pedida]) pedida = 'inicio';
  function link(k) {
    var kk = k === 'inicio' ? '' : k + '/';
    if (emS && window.DS_SLUG) return '/s/' + slug + '/' + kk;
    if (emS) return '/s/?n=' + slug + (k === 'inicio' ? '' : '&p=' + k);
    return '/' + kk;   // domínio próprio
  }
  function mostrar(r) {
    var o = DSSite.render(r.site, r, { pagina: pedida, link: link });
    document.title = o.titulo;
    var st = document.getElementById('ds-site-css') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'ds-site-css' }));
    st.textContent = o.css;
    document.body.innerHTML = o.html;
    document.documentElement.lang = 'pt-PT';
    if (o.anim && DSSite.animar) DSSite.animar(document);
    if (DSSite.vidroTopo) DSSite.vidroTopo(document);
    if (DSSite.ativar) DSSite.ativar(document);   // desenhos: separadores da carta e fotos da capa
  }
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('.mnav a'); if (a) { var d = a.closest('details'); if (d) d.open = false; } });
  function semSite() {
    document.title = "Site não encontrado · Dio'Stock";
    document.body.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;padding:24px;font:16px/1.5 system-ui,sans-serif;text-align:center;background:#F6F3F0;color:#231F20"><div><h1 style="font-size:26px;margin:0 0 8px">Este site não está publicado</h1><p style="color:#5B4A40;margin:0 0 20px">O endereço pode estar incompleto, ou o site ainda está a ser preparado.</p><a href="https://diostock.pt/" style="display:inline-block;background:#983808;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px">Ir para o Dio\'Stock</a></div></main>';
  }
  if (window.DS_SITE_JSON && window.DS_SITE_JSON.site) { try { mostrar(window.DS_SITE_JSON); } catch (_) {} }
  if (!slug) { semSite(); return; }
  fetch(URL_SB + '/rest/v1/rpc/site_modelo_publico', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slug: slug }) })
    .then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (r) { if (r && r.ok && r.site) mostrar(r); else semSite(); })   // o servidor manda: site escondido ou despublicado deixa de aparecer, mesmo numa página antiga
    .catch(function () { if (!window.DS_SITE_JSON) semSite(); });
})();
