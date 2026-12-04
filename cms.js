/* Dio'Stock · conteúdo editável dos sites (gestão em https://diostock.pt/gestao/)
 *
 * Uso: no <head> do site, antes dos outros scripts:
 *   <script src="/cms.js" data-site="slug"></script>
 * O HTML do site continua a ser o conteúdo base. As partes marcadas são trocadas pelo
 * que está publicado na gestão (tabela site_conteudo). Se a ligação falhar, fica o HTML.
 *
 * Marcas (caminhos com pontos, ex.: "topo.titulo"; dentro de uma lista, relativos ao item):
 *   data-cms="p"            texto: **negrito**, *itálico*, quebra de linha = <br>
 *   data-cms-ps="p"         texto em parágrafos (linha em branco = novo <p>)
 *   data-cms-lines="p"      cada linha vira um <li>
 *   data-cms-opt            (com data-cms…) esconde o elemento se o texto ficar vazio
 *   data-cms-img="p"        <img>: troca o src ({src})
 *   data-cms-video="p"      <video>: troca vídeo e capa ({src, poster})
 *   data-cms-attr="a:p;b:q" atributos (ex.: alt, href, data-mes)
 *   data-cms-list="p"       lista; os filhos com data-cms-item são os itens. O item n usa o
 *                           item original n como molde (ou o último), para manter ícones e estilos.
 *   data-cms-index="Texto " dentro de um item: "Texto " + número do item
 *   data-cms-last           dentro de um item: só aparece no último
 *
 * Expõe window.cmsPronto (Promise): os scripts da página que dependem destas partes
 * devem correr dentro de cmsPronto.then(...). Resolve sempre, no máximo em 2,5 s.
 * window.cmsExtrair() devolve o conteúdo atual da página no formato da gestão.
 */
(function () {
  var CFG = { url: 'https://brisrzuvvxkkzhmhsgro.supabase.co', key: 'sb_publishable_Xq7qC8tz_NJcP6-SGViiLA_yNhVHaSs', espera: 2500 };
  var tag = document.currentScript;
  var slug = tag && tag.getAttribute('data-site');

  function get(o, p) { var ks = String(p).split('.'); for (var i = 0; i < ks.length; i++) { if (o == null) return undefined; o = o[ks[i]]; } return o; }
  function put(o, p, v) { var ks = String(p).split('.'); for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inline(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>'); }
  function blocos(s) { return String(s).split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function linhas(s) { return String(s).split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function meu(el, item) { return el.closest('[data-cms-item]') === item || (item && el === item); }
  function todos(root, sel) { var r = [].slice.call(root.querySelectorAll(sel)); if (root.matches && root.matches(sel)) r.unshift(root); return r; }

  /* ---------- aplicar ---------- */
  function aplicar(root, dados, item) {
    todos(root, '[data-cms-list]').forEach(function (c) { if (meu(c, item) && c !== item) lista(c, get(dados, c.getAttribute('data-cms-list'))); });
    todos(root, '[data-cms],[data-cms-ps],[data-cms-lines]').forEach(function (el) {
      if (!meu(el, item)) return;
      var modo = el.hasAttribute('data-cms') ? 'cms' : el.hasAttribute('data-cms-ps') ? 'cms-ps' : 'cms-lines';
      var v = get(dados, el.getAttribute('data-' + modo)); if (v === undefined || v === null) return;
      v = String(v);
      if (modo === 'cms') el.innerHTML = inline(v);
      else if (modo === 'cms-ps') el.innerHTML = blocos(v).map(function (b) { return '<p>' + inline(b) + '</p>'; }).join('');
      else el.innerHTML = linhas(v).map(function (b) { return '<li>' + inline(b) + '</li>'; }).join('');
      if (el.hasAttribute('data-cms-opt')) el.hidden = !v.trim();
    });
    todos(root, '[data-cms-img]').forEach(function (el) {
      if (!meu(el, item)) return; var v = get(dados, el.getAttribute('data-cms-img'));
      var src = v && typeof v === 'object' ? v.src : v; if (!src) return;
      el.removeAttribute('srcset'); el.src = src;
    });
    todos(root, '[data-cms-video]').forEach(function (el) {
      if (!meu(el, item)) return; var v = get(dados, el.getAttribute('data-cms-video'));
      if (!v || !v.src) return;
      var s = el.querySelector('source'); if (s) { s.src = v.src; s.removeAttribute('type'); } else el.src = v.src;
      if (v.poster) el.poster = v.poster; else el.removeAttribute('poster');
      try { el.load(); } catch (e) {}
    });
    todos(root, '[data-cms-attr]').forEach(function (el) {
      if (!meu(el, item)) return;
      el.getAttribute('data-cms-attr').split(';').forEach(function (par) {
        var i = par.indexOf(':'); if (i < 0) return; var v = get(dados, par.slice(i + 1).trim());
        if (v !== undefined && v !== null) el.setAttribute(par.slice(0, i).trim(), typeof v === 'object' ? (v.src || '') : String(v));
      });
    });
  }
  function lista(c, arr) {
    if (!Array.isArray(arr)) return;
    if (!c._cmsOrig) {
      c._cmsOrig = [].slice.call(c.children).filter(function (x) { return x.hasAttribute('data-cms-item'); });
      if (!c._cmsOrig.length) return;
      c._cmsMarca = document.createComment('cms'); c.insertBefore(c._cmsMarca, c._cmsOrig[0]);
      c._cmsOrig = c._cmsOrig.map(function (x) { var k = x.cloneNode(true); return k; });
    }
    [].slice.call(c.children).forEach(function (x) { if (x.hasAttribute('data-cms-item')) x.remove(); });
    var orig = c._cmsOrig, n = arr.length;
    arr.forEach(function (d, i) {
      var el = orig[Math.min(i, orig.length - 1)].cloneNode(true);
      todos(el, '[data-cms-index]').forEach(function (x) { if (meu(x, el)) x.textContent = x.getAttribute('data-cms-index') + (i + 1); });
      todos(el, '[data-cms-last]').forEach(function (x) { if (meu(x, el)) x.hidden = i !== n - 1; });
      aplicar(el, d || {}, el);
      c.insertBefore(el, c._cmsMarca);
    });
  }

  /* ---------- extrair (para criar o conteúdo inicial e conferir) ---------- */
  function texto(el) {
    var k = el.cloneNode(true);
    [].slice.call(k.querySelectorAll('svg,script,style,[aria-hidden="true"]')).forEach(function (x) { x.remove(); });
    [].slice.call(k.querySelectorAll('b,strong')).forEach(function (x) { x.replaceWith('**' + x.textContent.trim() + '**'); });
    [].slice.call(k.querySelectorAll('em,i')).forEach(function (x) { x.replaceWith('*' + x.textContent.trim() + '*'); });
    [].slice.call(k.querySelectorAll('br')).forEach(function (x) { x.replaceWith('\u0001'); });
    return k.textContent.replace(/\s+/g, ' ').replace(/ ?\u0001 ?/g, '\n').trim();
  }
  function extrair(root, item) {
    var o = {};
    todos(root, '[data-cms-list]').forEach(function (c) {
      if (!meu(c, item) || c === item) return;
      put(o, c.getAttribute('data-cms-list'), [].slice.call(c.children).filter(function (x) { return x.hasAttribute('data-cms-item'); }).map(function (x) { return extrair(x, x); }));
    });
    todos(root, '[data-cms-attr]').forEach(function (el) {
      if (!meu(el, item)) return;
      el.getAttribute('data-cms-attr').split(';').forEach(function (par) { var i = par.indexOf(':'); if (i > 0) put(o, par.slice(i + 1).trim(), el.getAttribute(par.slice(0, i).trim()) || ''); });
    });
    todos(root, '[data-cms]').forEach(function (el) { if (meu(el, item)) put(o, el.getAttribute('data-cms'), texto(el)); });
    todos(root, '[data-cms-ps]').forEach(function (el) {
      if (!meu(el, item)) return; var ps = [].slice.call(el.children).filter(function (x) { return x.tagName === 'P'; });
      put(o, el.getAttribute('data-cms-ps'), (ps.length ? ps : [el]).map(texto).join('\n\n'));
    });
    todos(root, '[data-cms-lines]').forEach(function (el) { if (meu(el, item)) put(o, el.getAttribute('data-cms-lines'), [].slice.call(el.querySelectorAll('li')).map(texto).join('\n')); });
    todos(root, '[data-cms-img]').forEach(function (el) { if (meu(el, item)) put(o, el.getAttribute('data-cms-img'), { src: el.getAttribute('src') || '' }); });
    todos(root, '[data-cms-video]').forEach(function (el) {
      if (!meu(el, item)) return; var s = el.querySelector('source');
      put(o, el.getAttribute('data-cms-video'), { src: (s ? s.getAttribute('src') : el.getAttribute('src')) || '', poster: el.getAttribute('poster') || '' });
    });
    return o;
  }
  window.cmsExtrair = function () { return extrair(document, null); };
  window.cmsAplicar = function (d) { aplicar(document, d || {}, null); };

  /* ---------- carregar ---------- */
  var feito = false;
  window.cmsPronto = new Promise(function (resolve) {
    var fim = function () { if (!feito) { feito = true; resolve(); } };
    setTimeout(fim, CFG.espera);
    if (!slug || !window.fetch || /[?&]cms=0\b/.test(location.search)) return fim();
    var pedido = fetch(CFG.url + '/rest/v1/site_conteudo?select=dados&site_slug=eq.' + encodeURIComponent(slug), { headers: { apikey: CFG.key } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j[0] && j[0].dados; }).catch(function () { return null; });
    var dom = new Promise(function (r) { if (document.readyState !== 'loading') r(); else document.addEventListener('DOMContentLoaded', r, { once: true }); });
    Promise.all([pedido, dom]).then(function (x) {
      if (feito) return;
      try { if (x[0]) aplicar(document, x[0], null); } catch (e) { if (window.console) console.error('cms', e); }
      fim();
    });
  });
})();
