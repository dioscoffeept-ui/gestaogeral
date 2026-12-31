/* Dio'Stock · sites por modelos (café/bar, restaurante, brunch/loja).
   O mesmo desenho serve a página pública (s/<endereço>/) e a prévia do editor na app.
   DSSite.doc(cfg, vivo, opcoes) → documento HTML completo. Tudo o que vem do cliente passa por esc()/url(). */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = u => { u = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(u) || /^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(u) ? u : ''; };
  const BASE = 'https://diostock.pt/';

  const MODELOS = {
    cafe: {
      nome: 'Café / bar', desc: 'Menu, fotos, localização e cartão de fidelidade.',
      tema: { cor: '#7A4A2A', fonte: 'moderna', fundo: 'creme' },
      menu: 'Menu', seccoes: ['capa', 'menu', 'galeria', 'sobre', 'fidelidade', 'horario', 'contactos', 'reservas', 'eventos', 'encomendas'],
      ligadas: ['capa', 'menu', 'galeria', 'sobre', 'fidelidade', 'horario', 'contactos'],
      textos: { titulo: 'Café a sério, todos os dias.', subtitulo: 'Passe para um café, fique para conversar.', sobreTitulo: 'Quem somos', sobre: '' }
    },
    restaurante: {
      nome: 'Restaurante', desc: 'Carta, reservas com mesas, galeria e contactos.',
      tema: { cor: '#8C2F2B', fonte: 'elegante', fundo: 'escuro' },
      menu: 'Carta', seccoes: ['capa', 'sobre', 'menu', 'reservas', 'galeria', 'horario', 'contactos', 'eventos', 'fidelidade', 'encomendas'],
      ligadas: ['capa', 'sobre', 'menu', 'reservas', 'galeria', 'horario', 'contactos'],
      textos: { titulo: 'A sua mesa está à espera.', subtitulo: 'Cozinha da casa, feita com tempo.', sobreTitulo: 'A casa', sobre: '' }
    },
    brunch: {
      nome: 'Brunch / loja', desc: 'Produtos, encomendas para levantar e eventos.',
      tema: { cor: '#C4552F', fonte: 'descontraida', fundo: 'claro' },
      menu: 'Produtos', seccoes: ['capa', 'menu', 'encomendas', 'eventos', 'galeria', 'horario', 'contactos', 'sobre', 'reservas', 'fidelidade'],
      ligadas: ['capa', 'menu', 'encomendas', 'eventos', 'galeria', 'horario', 'contactos'],
      textos: { titulo: 'Brunch e coisas boas para levar.', subtitulo: 'Encomende hoje, levante quando quiser.', sobreTitulo: 'Sobre nós', sobre: '' }
    }
  };
  const SECCOES = {
    capa: 'Capa', sobre: 'Sobre', menu: 'Menu', reservas: 'Reservas', galeria: 'Galeria', eventos: 'Eventos',
    encomendas: 'Encomendas e levantamento', fidelidade: 'Cartão de fidelidade', horario: 'Horário', contactos: 'Localização e contactos'
  };
  const FONTES = {
    moderna: { nome: 'Moderna', t: "'Bricolage Grotesque'", b: "'Schibsted Grotesk'", tw: 800, ls: '-.02em' },
    classica: { nome: 'Clássica', t: "'Fraunces'", b: "'DM Sans'", tw: 700, ls: '-.015em' },
    elegante: { nome: 'Elegante', t: "'Cormorant Garamond'", b: "'Karla'", tw: 600, ls: '0' },
    descontraida: { nome: 'Descontraída', t: "'Young Serif'", b: "'DM Sans'", tw: 400, ls: '-.01em' },
    editorial: { nome: 'Editorial', t: "'Fraunces'", b: "'Karla'", tw: 700, ls: '-.02em' },
    suave: { nome: 'Suave', t: "'Young Serif'", b: "'Karla'", tw: 400, ls: '0' }
  };
  // opções de desenho (Etapa 7E). Os valores por omissão são o desenho de antes: sites já publicados não mudam.
  const ESPACOS = { compacto: { nome: 'Compacto', sp: 48, spm: 38 }, normal: { nome: 'Normal', sp: 72, spm: 54 }, amplo: { nome: 'Amplo', sp: 108, spm: 72 } };
  const FORMAS = { redonda: { nome: 'Redondas', r: 28, rb: 999 }, suave: { nome: 'Suaves', r: 16, rb: 12 }, reta: { nome: 'Retas', r: 4, rb: 4 } };
  const BOTOES = { cheio: 'Cheios', contorno: 'Só contorno' };
  const ANIM = { suave: 'Suaves', nenhuma: 'Sem animação' };
  const CTAS = { auto: 'Automático', reservar: 'Reservar', encomendar: 'Encomendar', nenhum: 'Nenhum' };
  // páginas: cada uma mostra uma ou mais secções. "inicio" é sempre a primeira.
  const PAGINAS = {
    inicio: { t: 'Início', s: ['capa'], d: 'A capa e um resumo de tudo.' },
    menu: { t: 'Menu', s: ['menu'], d: 'Os pratos e os preços (vêm das fichas).' },
    sobre: { t: 'Sobre', s: ['sobre'], d: 'A história da casa.' },
    galeria: { t: 'Galeria', s: ['galeria'], d: 'As fotos.' },
    reservas: { t: 'Reservas', s: ['reservas'], d: 'Reservar mesa (liga ao Balcão).' },
    contactos: { t: 'Contactos', s: ['contactos', 'horario'], d: 'Morada, telefone, mapa e horário.' },
    eventos: { t: 'Eventos', s: ['eventos'], d: 'Os próximos eventos.' },
    loja: { t: 'Encomendar', s: ['encomendas'], d: 'Encomendas para levantar.' }
  };
  const ORDEM_PAG = {
    cafe: { ordem: ['inicio', 'menu', 'galeria', 'sobre', 'contactos', 'reservas', 'eventos', 'loja'], on: ['inicio', 'menu', 'galeria', 'sobre', 'contactos'] },
    restaurante: { ordem: ['inicio', 'menu', 'sobre', 'reservas', 'galeria', 'contactos', 'eventos', 'loja'], on: ['inicio', 'menu', 'sobre', 'reservas', 'galeria', 'contactos'] },
    brunch: { ordem: ['inicio', 'menu', 'loja', 'eventos', 'galeria', 'sobre', 'contactos', 'reservas'], on: ['inicio', 'menu', 'loja', 'eventos', 'galeria', 'contactos'] }
  };
  const PAG_DE = {}; for (const [k, p] of Object.entries(PAGINAS)) if (k !== 'inicio') for (const x of p.s) PAG_DE[x] = k;   // secção → página
  const listaPaginas = modelo => { const o = ORDEM_PAG[modelo] || ORDEM_PAG.cafe; return o.ordem.map(k => ({ k, on: o.on.includes(k), t: '' })); };
  const FUNDOS = {
    claro: { nome: 'Claro', bg: '#FFFFFF', bg2: '#F5F2EE', tx: '#1F1A17', t2: '#5E544D', linha: '#E7E0D8' },
    creme: { nome: 'Creme', bg: '#F7F1E8', bg2: '#EFE6D8', tx: '#22170F', t2: '#5F4D3E', linha: '#E2D5C2' },
    escuro: { nome: 'Escuro', bg: '#16110E', bg2: '#221A15', tx: '#F3ECE3', t2: '#C2B4A6', linha: '#3A2E26' }
  };
  const CORES = ['#7A4A2A', '#8C2F2B', '#C4552F', '#2F5D50', '#1F4E79', '#5B3A7A', '#B08A2E', '#231F20'];
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const DIAS3 = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  function novo(modelo, nome) {
    const m = MODELOS[modelo] || MODELOS.cafe;
    return {
      v: 1, modelo: MODELOS[modelo] ? modelo : 'cafe', nome: nome || '',
      tema: Object.assign({}, m.tema, { espaco: 'normal', forma: 'redonda', botao: 'cheio', anim: 'suave', menuFixo: true, cta: 'auto' }), logo: '',
      paginas: { modo: 'varias', lista: listaPaginas(MODELOS[modelo] ? modelo : 'cafe') },
      textos: Object.assign({}, m.textos),
      fotos: { capa: '', galeria: [] },
      contactos: { tel: '', email: '', morada: '', instagram: '', whatsapp: '' },
      legal: { nome: '', nif: '', morada: '', lre: '', lre_ok: false },
      seccoes: m.seccoes.map(k => ({ k, on: m.ligadas.includes(k) })),
      menu: { titulo: m.menu, nota: 'Preços com IVA incluído.', itens: [] },
      eventos: [], encomendas: { modo: 'telefone', texto: 'Escolha, encomende e levante à hora que combinar.' },
      reservas: { texto: 'Escolha o dia, a hora e quantas pessoas. A reserva entra direto no nosso Balcão, que atribui a mesa.' },
      fidelidade: { texto: 'Junte carimbos a cada visita e ganhe uma oferta. O cartão fica no telemóvel, sem app.' }
    };
  }
  // muda de modelo sem perder textos, fotos, contactos nem itens: só a ordem/ligação das secções e o desenho
  function trocarModelo(cfg, modelo) {
    const m = MODELOS[modelo]; if (!m) return cfg;
    const c = JSON.parse(JSON.stringify(cfg)); c.modelo = modelo;
    const op = {}; for (const k of ['espaco', 'forma', 'botao', 'anim', 'menuFixo', 'cta']) if (cfg.tema && cfg.tema[k] !== undefined) op[k] = cfg.tema[k];
    c.tema = Object.assign({}, m.tema, op);
    const nomes = {}; ((cfg.paginas && cfg.paginas.lista) || []).forEach(p => { if (p && p.t) nomes[p.k] = p.t; });
    c.paginas = { modo: (cfg.paginas && cfg.paginas.modo) || 'varias', lista: listaPaginas(modelo).map(p => Object.assign(p, nomes[p.k] ? { t: nomes[p.k] } : {})) };
    c.seccoes = m.seccoes.map(k => ({ k, on: m.ligadas.includes(k) }));
    if (!c.menu) c.menu = { itens: [] };
    if (!c.menu.titulo || Object.values(MODELOS).some(x => x.menu === c.menu.titulo)) c.menu.titulo = m.menu;
    return c;
  }
  // estilo de uma foto enquadrada: ponto focal + zoom (o corte é feito pelo quadro de cada sítio: capa, galeria, cartão)
  // Livro de Reclamações eletrónico: obrigatório. O link sai sempre no rodapé; só aceita uma página do próprio livroreclamacoes.pt
  const LRE = 'https://www.livroreclamacoes.pt/Inicio/';
  function lreUrl(v) { v = String(v || '').trim(); return /^https:\/\/(www\.)?livroreclamacoes\.pt\/[^\s"'<>]*$/i.test(v) ? v : LRE; }
  function ajuste(a) {
    a = a || {}; const n = (v, d, lo, hi) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
    return { x: n(a.x, 50, 0, 100), y: n(a.y, 50, 0, 100), z: n(a.z, 1, 1, 3) };
  }
  function estiloAj(a) { a = ajuste(a); return `object-position:${a.x}% ${a.y}%${a.z > 1 ? `;transform:scale(${a.z});transform-origin:${a.x}% ${a.y}%` : ''}`; }
  function completar(cfg) {
    const c = Object.assign(novo(cfg && cfg.modelo), JSON.parse(JSON.stringify(cfg || {})));
    const base = novo(c.modelo);
    for (const k of ['tema', 'textos', 'fotos', 'contactos', 'legal', 'menu', 'encomendas', 'reservas', 'fidelidade']) c[k] = Object.assign({}, base[k], c[k] || {});
    if (!Array.isArray(c.fotos.galeria)) c.fotos.galeria = [];
    // enquadramento de cada foto (ponto focal x/y em %, zoom 1–3) e legendas: mapas por endereço da foto
    if (!c.fotos.aj || typeof c.fotos.aj !== 'object' || Array.isArray(c.fotos.aj)) c.fotos.aj = {};
    if (!c.fotos.legendas || typeof c.fotos.legendas !== 'object' || Array.isArray(c.fotos.legendas)) c.fotos.legendas = {};
    if (!Array.isArray(c.menu.itens)) c.menu.itens = [];
    if (!Array.isArray(c.eventos)) c.eventos = [];
    const vistos = new Set(); c.seccoes = (Array.isArray(c.seccoes) ? c.seccoes : base.seccoes).filter(s => s && SECCOES[s.k] && !vistos.has(s.k) && vistos.add(s.k));
    for (const s of base.seccoes) if (!vistos.has(s.k)) c.seccoes.push({ k: s.k, on: false });
    const capa = c.seccoes.find(s => s.k === 'capa'); capa.on = true; c.seccoes = [capa].concat(c.seccoes.filter(s => s.k !== 'capa'));
    if (!FONTES[c.tema.fonte]) c.tema.fonte = base.tema.fonte;
    if (!FUNDOS[c.tema.fundo]) c.tema.fundo = base.tema.fundo;
    if (!/^#[0-9a-f]{6}$/i.test(c.tema.cor || '')) c.tema.cor = base.tema.cor;
    const T0 = (cfg && cfg.tema) || {};   // ausente = desenho de antes (sites já publicados ficam iguais)
    c.tema.espaco = ESPACOS[T0.espaco] ? T0.espaco : 'normal';
    c.tema.forma = FORMAS[T0.forma] ? T0.forma : 'redonda';
    c.tema.botao = BOTOES[T0.botao] ? T0.botao : 'cheio';
    c.tema.anim = ANIM[T0.anim] ? T0.anim : 'nenhuma';
    c.tema.menuFixo = T0.menuFixo !== false;
    c.tema.cta = CTAS[T0.cta] ? T0.cta : 'auto';
    const P0 = cfg && cfg.paginas && typeof cfg.paginas === 'object' ? cfg.paginas : null;
    const lst = [], vistosP = new Set();
    for (const p of (P0 && Array.isArray(P0.lista) ? P0.lista : [])) if (p && PAGINAS[p.k] && !vistosP.has(p.k)) { vistosP.add(p.k); lst.push({ k: p.k, on: p.k === 'inicio' ? true : !!p.on, t: String(p.t || '').trim().slice(0, 24) }); }
    for (const p of listaPaginas(c.modelo)) if (!vistosP.has(p.k)) lst.push(P0 ? Object.assign(p, { on: false }) : p);
    c.paginas = { modo: P0 && P0.modo === 'varias' ? 'varias' : 'uma', lista: [lst.find(p => p.k === 'inicio')].concat(lst.filter(p => p.k !== 'inicio')), legado: !P0 };
    return c;
  }

  // páginas que existem mesmo: ligadas e com pelo menos uma secção ligada (a Início existe sempre)
  function paginasVisiveis(cfg) {
    const c = cfg && cfg.paginas && cfg.paginas.legado !== undefined && cfg.seccoes ? cfg : completar(cfg);
    const lig = k => (c.seccoes.find(s => s.k === k) || {}).on;
    return c.paginas.lista.filter(p => p.on && (p.k === 'inicio' || PAGINAS[p.k].s.some(lig))).map(p => ({ k: p.k, t: nomePagina(c, p) }));
  }
  // páginas com conteúdo para o público (uma página vazia não entra no menu nem ganha endereço)
  function paginasComConteudo(cfg, vivo) {
    const c = completar(cfg); vivo = vivo || {}; const ct = c.contactos, hoje = new Date().toISOString().slice(0, 10);
    const tem = {
      menu: (c.menu.itens || []).some(i => i && i.n), sobre: !!String(c.textos.sobre || '').trim(), galeria: (c.fotos.galeria || []).some(u => url(u)),
      reservas: !!vivo.reservas, eventos: (c.eventos || []).some(e => e && e.titulo && (!e.data || e.data >= hoje)),
      loja: c.encomendas.modo === 'online' ? !!vivo.pedir : c.encomendas.modo === 'whatsapp' ? !!linkWa(ct.whatsapp) : !!ct.tel,
      contactos: !!(ct.morada || ct.tel || ct.email || ct.whatsapp || ct.instagram) || horarioLinhas(vivo.horario).length > 0
    };
    return paginasVisiveis(c).filter(p => p.k === 'inicio' || tem[p.k]);
  }
  function nomePagina(c, p) { if (p.t) return p.t; if (p.k === 'menu') return (c.menu && c.menu.titulo) || (MODELOS[c.modelo] || MODELOS.cafe).menu; return PAGINAS[p.k].t; }
  // animações leves: só depois de o script correr (sem JS, ou com "reduzir movimento", tudo aparece logo)
  function animar(d) {
    d = d || document; const w = d.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!w || !('IntersectionObserver' in w) || (w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    d.documentElement.classList.add('anim');
    const io = new w.IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
    d.querySelectorAll('.rv').forEach(el => io.observe(el));
  }
  const lum = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
  const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mistura = (h, alvo, p) => { const a = parseInt(h.slice(1), 16), b = parseInt(alvo.slice(1), 16); const m = s => Math.round(((a >> s) & 255) * (1 - p) + ((b >> s) & 255) * p); return '#' + ((1 << 24) + (m(16) << 16) + (m(8) << 8) + m(0)).toString(16).slice(1); };
  // cor de texto em cima do fundo: escurece/clareia a cor da marca até ler bem (AA)
  function corTexto(cor, bg) { let c = cor; const alvo = lum(bg) > .4 ? '#000000' : '#FFFFFF'; for (let i = 0; i < 10 && contraste(c, bg) < 4.5; i++) c = mistura(c, alvo, .15); return c; }
  const sobreCor = cor => contraste('#FFFFFF', cor) >= 4.5 ? '#FFFFFF' : '#16110E';

  const eur = p => (Math.round(Number(p) * 100) / 100).toFixed(2).replace('.', ',') + ' €';
  const temPreco = p => p !== null && p !== undefined && p !== '' && isFinite(Number(p)) && Number(p) > 0;

  function horarioLinhas(h) {
    const d = (h && h.dias) || null; if (!d) return [];
    const txt = i => { const x = d[String(i)]; if (!x || !x.aberto) return 'Fechado'; return (x.abre || '') + '–' + (x.fecha || x.cozinha || ''); };
    const ordem = [1, 2, 3, 4, 5, 6, 0], out = [];
    for (const i of ordem) { const t = txt(i), u = out[out.length - 1]; if (u && u.t === t) u.ate = i; else out.push({ de: i, ate: i, t }); }
    return out.map(g => ({ dias: g.de === g.ate ? DIAS[g.de] : DIAS3[g.de] + '–' + DIAS3[g.ate], t: g.t }));
  }
  const soDigitos = s => String(s || '').replace(/[^\d+]/g, '');
  const linkInsta = s => { s = String(s || '').trim().replace(/^@/, ''); if (!s) return ''; if (/^https:\/\//.test(s)) return url(s); return /^[\w.]{1,30}$/.test(s) ? 'https://www.instagram.com/' + s + '/' : ''; };
  const linkWa = (n, t) => { const d = soDigitos(n).replace(/^\+/, ''); if (d.length < 9) return ''; return 'https://wa.me/' + (d.length === 9 ? '351' + d : d) + (t ? '?text=' + encodeURIComponent(t) : ''); };
  const linkMapa = m => m ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(m) : '';

  function css(c) {
    const F = FONTES[c.tema.fonte], B = FUNDOS[c.tema.fundo], cor = c.tema.cor;
    const ac = corTexto(cor, B.bg), on = sobreCor(cor);
    return `
@font-face{font-family:'Bricolage Grotesque';font-weight:200 800;font-display:swap;src:url(${BASE}fontes/bricolage-grotesque-latin-opsz-normal.woff2) format('woff2-variations')}
@font-face{font-family:'Schibsted Grotesk';font-weight:400;font-display:swap;src:url(${BASE}fontes/schibsted-grotesk-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Schibsted Grotesk';font-weight:700;font-display:swap;src:url(${BASE}fontes/schibsted-grotesk-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'Fraunces';font-weight:700;font-display:swap;src:url(${BASE}s/fontes/fraunces-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'DM Sans';font-weight:400;font-display:swap;src:url(${BASE}s/fontes/dm-sans-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'DM Sans';font-weight:700;font-display:swap;src:url(${BASE}s/fontes/dm-sans-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'Cormorant Garamond';font-weight:600;font-display:swap;src:url(${BASE}s/fontes/cormorant-garamond-latin-600-normal.woff2) format('woff2')}
@font-face{font-family:'Karla';font-weight:400;font-display:swap;src:url(${BASE}s/fontes/karla-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Karla';font-weight:700;font-display:swap;src:url(${BASE}s/fontes/karla-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'Young Serif';font-weight:400;font-display:swap;src:url(${BASE}s/fontes/young-serif-latin-400-normal.woff2) format('woff2')}
:root{--c:${cor};--ac:${ac};--on:${on};--bg:${B.bg};--bg2:${B.bg2};--tx:${B.tx};--t2:${B.t2};--ln:${B.linha};--ft:${F.t},Georgia,serif;--fb:${F.b},system-ui,sans-serif;--tw:${F.tw};--ls:${F.ls}}
*{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--tx);font:17px/1.6 var(--fb)}
img{max-width:100%;display:block}a{color:var(--ac)}
h1,h2,h3{font-family:var(--ft);font-weight:var(--tw);letter-spacing:var(--ls);line-height:1.08;margin:0}
.w{max-width:1120px;margin:0 auto;padding:0 22px}
section{padding:72px 0}section+section{border-top:1px solid var(--ln)}
h2{font-size:clamp(30px,4.4vw,46px);margin-bottom:14px}
.lead{color:var(--t2);max-width:60ch;margin:0 0 28px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 24px;border-radius:999px;background:var(--c);color:var(--on);font-weight:700;text-decoration:none;border:0;font-size:16px;font-family:var(--fb)}
.btn.sec{background:transparent;color:var(--tx);box-shadow:inset 0 0 0 1.5px var(--ln)}
.btn:focus-visible,a:focus-visible{outline:3px solid var(--ac);outline-offset:3px}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--ln)}
.top .w{display:flex;align-items:center;gap:16px;min-height:64px}
.marca{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--tx);font:var(--tw) 21px/1 var(--ft);letter-spacing:var(--ls)}
.marca img{height:40px;width:auto;border-radius:8px}
.top nav{margin-left:auto;display:flex;gap:20px;overflow-x:auto}
.top nav a{color:var(--t2);text-decoration:none;font-size:15px;white-space:nowrap}
.top .btn{min-height:42px;padding:0 18px;font-size:15px}
.cat{margin-top:34px}.cat:first-child{margin-top:0}
.cat h3{font-size:24px;margin-bottom:10px}
.it{display:flex;gap:14px;padding:12px 0;border-bottom:1px dashed var(--ln);align-items:center}
.it .n{font-weight:700}.it .d{color:var(--t2);font-size:15px;margin-top:2px}
.it .p{margin-left:auto;font-weight:700;white-space:nowrap;color:var(--ac)}
.it img{width:64px;height:64px;object-fit:cover;border-radius:12px;flex:none}
.nota{color:var(--t2);font-size:14px;margin-top:22px}
.gal{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.gal figure{margin:0;position:relative;overflow:hidden;border-radius:14px;aspect-ratio:1;background:var(--bg2)}
.aj{display:block;width:100%;height:100%;overflow:hidden;border-radius:inherit}.aj img{width:100%;height:100%;object-fit:cover;display:block}
.gal figcaption{position:absolute;left:0;right:0;bottom:0;padding:22px 12px 10px;font-size:14px;line-height:1.3;color:#fff;background:linear-gradient(180deg,transparent,rgba(0,0,0,.62))}
.hor{list-style:none;padding:0;margin:0;max-width:440px}
.hor li{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--ln)}
.hor li span:last-child{font-weight:700}
.duas{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:start}
.cont p{margin:0 0 10px}.cont a{font-weight:700}
.evs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px}
.ev{background:var(--bg2);border-radius:18px;padding:22px}
.ev .dt{display:inline-block;background:var(--c);color:var(--on);font-weight:700;font-size:14px;border-radius:999px;padding:4px 12px;margin-bottom:12px}
.ev h3{font-size:22px;margin-bottom:6px}.ev p{margin:0;color:var(--t2);font-size:15px}
.falta{border:2px dashed var(--ln);border-radius:16px;padding:22px;color:var(--t2);text-align:center;font-size:15px}
.foto>.falta{height:100%;min-height:220px;display:grid;place-items:center;background:var(--bg2)}
footer{background:var(--bg2);padding:40px 0 56px;font-size:14px;color:var(--t2)}
footer .w{display:flex;flex-wrap:wrap;gap:10px 26px;align-items:baseline}
footer b{color:var(--tx)}footer a{color:var(--tx)}
footer details{flex-basis:100%;margin-top:6px}footer summary{cursor:pointer;color:var(--tx);font-weight:700}
footer details p{max-width:70ch}
.lr{display:inline-flex;align-items:center;gap:8px;background:#fff;color:#16110E!important;border:2px solid #16110E;border-radius:10px;padding:8px 14px;font-weight:800;text-decoration:none;min-height:44px}.lr svg{width:20px;height:20px;flex:none}
.feito{margin-left:auto;opacity:.75}
@media (max-width:760px){body{font-size:16px}section{padding:54px 0}.top nav{display:none}.duas{grid-template-columns:1fr;gap:30px}.gal{grid-template-columns:repeat(2,1fr)}.feito{margin-left:0}}
${MODELO_CSS[c.modelo] || ''}
${cssOpcoes(c)}`;
  }
  function cssOpcoes(c) {
    const E = ESPACOS[c.tema.espaco], Fm = FORMAS[c.tema.forma], r2 = Math.round(Fm.r * .6), x = [];
    x.push(`:root{--sp:${E.sp}px;--spm:${E.spm}px;--r:${Fm.r}px;--r2:${r2}px;--rb:${Fm.rb}px}
section{padding-top:var(--sp);padding-bottom:var(--sp)}.ex-c{border-radius:var(--r)}
@media (max-width:760px){section{padding-top:var(--spm);padding-bottom:var(--spm)}}`);
    // formas: "redondas" é o desenho original de cada modelo; as outras mudam botões, cartões e fotos
    if (c.tema.forma !== 'redonda') x.push(`.btn{border-radius:var(--rb)}.fid,.res,.ev,.prod,.passos li,.ex-c{border-radius:var(--r)!important}.gal figure,.it img{border-radius:var(--r2)}.capa .foto,.capa .foto .aj{border-radius:var(--r)!important}`);
    if (c.tema.botao === 'contorno') x.push(`.btn:not(.sec){background:transparent;color:var(--ac);box-shadow:inset 0 0 0 2px var(--c)}
.fid .btn:not(.sec){color:var(--on);box-shadow:inset 0 0 0 2px var(--on)}${c.modelo === 'restaurante' ? '.pg-inicio .capa .btn:not(.sec){color:#fff;box-shadow:inset 0 0 0 2px #fff}' : ''}`);
    if (!c.tema.menuFixo) x.push(`.top{position:relative}${c.modelo === 'restaurante' ? '.pg-inicio .top{position:absolute}' : ''}`);
    // menu no telemóvel: botão "Menu" que abre a lista das páginas
    x.push(`.mnav{display:none;margin-left:auto;position:relative}
.mnav summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:var(--rb);box-shadow:inset 0 0 0 1.5px var(--ln);font-weight:700;font-size:15px;color:var(--tx)}
.mnav summary::-webkit-details-marker{display:none}.mnav summary i{display:inline-block;width:16px;height:2px;background:currentColor;box-shadow:0 -5px 0 currentColor,0 5px 0 currentColor}
.mnav nav{position:absolute;right:0;top:calc(100% + 8px);min-width:220px;background:var(--bg);border:1px solid var(--ln);border-radius:var(--r2);box-shadow:0 18px 40px -18px rgba(0,0,0,.45);padding:8px;display:flex;flex-direction:column;gap:2px;margin:0;overflow:visible;z-index:9}
.mnav nav a{padding:11px 14px;border-radius:10px;color:var(--tx)!important;opacity:1!important;text-decoration:none;font-weight:600;min-height:44px;display:flex;align-items:center}.mnav nav a[aria-current=page]{background:var(--bg2);color:var(--ac)}
.top nav a[aria-current=page]{color:var(--ac);font-weight:700}
@media (max-width:760px){.mnav{display:block}.top .w{gap:10px}.top .btn{min-height:42px;padding:0 14px;font-size:14px}.marca span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:38vw}.top .btn+.mnav{margin-left:0}}`);
    // páginas: migalhas, resumo da Início e "continue a explorar"
    x.push(`.migalhas{font-size:14px;color:var(--t2);padding-top:22px}.migalhas a{color:var(--t2)}
.ex-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px}
.ex-c{display:flex;flex-direction:column;background:var(--bg2);overflow:hidden;text-decoration:none;color:var(--tx);min-height:150px;transition:transform .25s ease}
.ex-c:hover{transform:translateY(-3px)}.ex-c .aj{height:150px;border-radius:0}.ex-c .tx{padding:18px 20px 20px;display:flex;flex-direction:column;gap:4px;flex:1}
.ex-c b{font:var(--tw) 23px/1.1 var(--ft);letter-spacing:var(--ls)}.ex-c span{color:var(--t2);font-size:15px}.ex-c em{margin-top:auto;padding-top:8px;font-style:normal;font-weight:700;color:var(--ac);font-size:15px}
.mais{display:flex;flex-wrap:wrap;gap:10px}.mais a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:var(--rb);box-shadow:inset 0 0 0 1.5px var(--ln);color:var(--tx);text-decoration:none;font-weight:600}
.sub main>section:first-of-type{border-top:0}`);
    if (c.modelo === 'restaurante') x.push(`.sub .top{position:${c.tema.menuFixo ? 'sticky' : 'relative'};background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--ln)}.sub .top .marca,.sub .top nav a{color:var(--tx)}.pg-inicio .mnav summary{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)}`);
    if (c.tema.anim === 'suave') x.push(`html.anim .rv{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}html.anim .rv.vis{opacity:1;transform:none}
html.anim .capa h1,html.anim .capa p,html.anim .capa .acoes,html.anim .capa .foto{animation:dsEntra .8s cubic-bezier(.2,.7,.2,1) both}html.anim .capa p{animation-delay:.08s}html.anim .capa .acoes{animation-delay:.16s}html.anim .capa .foto{animation-delay:.1s}
@keyframes dsEntra{from{opacity:0;transform:translateY(18px)}}
@media (prefers-reduced-motion:reduce){html.anim .rv{opacity:1;transform:none;transition:none}html.anim .capa *{animation:none!important}}`);
    // microanimações (todos os modelos): toque, realce só com rato, menu, galeria; "reduzir movimento" desliga
    x.push(`.btn,.mais a,.top nav a,.mnav summary,.mnav nav a,.prod,.ev,.ex-c,.fid,.it{transition:scale .12s cubic-bezier(.2,.7,.2,1),background-color .18s ease,color .18s ease,box-shadow .2s ease,translate .2s cubic-bezier(.2,.7,.2,1)}
.btn:active,.mais a:active,.mnav summary:active,.ex-c:active,.prod:active{scale:.97}
.btn:focus-visible,.mais a:focus-visible,.top nav a:focus-visible,.mnav summary:focus-visible,.mnav nav a:focus-visible,.ex-c:focus-visible,.gal a:focus-visible{outline:2px solid var(--ac);outline-offset:3px}
.gal .aj img,.prod img,.ex-c .aj img{transition:scale .5s cubic-bezier(.2,.7,.2,1)}
.mnav[open] nav{animation:dsMenu .18s cubic-bezier(.2,.7,.2,1)}@keyframes dsMenu{from{opacity:0;translate:0 -6px}}
.mnav summary i{transition:box-shadow .2s ease,background-color .2s ease}.mnav[open] summary i{background:transparent;box-shadow:0 0 0 currentColor,0 0 0 currentColor}
.mnav[open] summary i::before,.mnav[open] summary i::after{content:'';position:absolute;width:16px;height:2px;background:currentColor;border-radius:1px}.mnav summary i{position:relative}.mnav[open] summary i::before{rotate:45deg}.mnav[open] summary i::after{rotate:-45deg}
footer details[open] summary~*{animation:dsAbre .2s ease}@keyframes dsAbre{from{opacity:0}}
@media (hover:hover) and (pointer:fine){.btn:hover{box-shadow:0 10px 22px -12px color-mix(in srgb,var(--c) 70%,transparent);translate:0 -1px}.mais a:hover,.mnav nav a:hover{background:var(--bg2)}.top nav a:hover{color:var(--ac)}.prod:hover,.ev:hover{translate:0 -3px;box-shadow:0 18px 34px -22px rgba(0,0,0,.45)}.gal figure:hover .aj img,.prod:hover img,.ex-c:hover .aj img{scale:1.04}}
@media (hover:none){.ex-c:hover{transform:none}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:.001ms!important;animation-duration:.001ms!important}.btn:active,.mais a:active,.ex-c:active,.prod:active,.mnav summary:active{scale:none}.btn:hover,.prod:hover,.ev:hover{translate:none}.gal figure:hover .aj img,.prod:hover img,.ex-c:hover .aj img{scale:none}}`);
    // menu do topo em vidro quando fica preso ao topo (30/12/2026): fundo translúcido, desfoque leve, ativo em cápsula suave
    x.push(`.top nav{gap:4px;align-items:center}.top nav a{padding:8px 12px;border-radius:999px;min-height:40px;display:inline-flex;align-items:center}
.top nav a[aria-current=page]{background:color-mix(in srgb,var(--ac) 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ac) 22%,transparent)}
@media (hover:hover) and (pointer:fine){.top nav a:not([aria-current=page]):hover{background:color-mix(in srgb,var(--tx) 7%,transparent);color:var(--tx)}}
.top .btn{box-shadow:0 8px 20px -10px color-mix(in srgb,var(--c) 80%,transparent),inset 0 1px 0 rgba(255,255,255,.22);font-weight:800}
.top{transition:background-color .25s ease,box-shadow .25s ease,border-color .25s ease}
.top.preso{background:color-mix(in srgb,var(--bg) 74%,transparent);-webkit-backdrop-filter:blur(12px) saturate(1.5);backdrop-filter:blur(12px) saturate(1.5);border-bottom-color:color-mix(in srgb,var(--tx) 10%,transparent);box-shadow:0 12px 30px -24px rgba(0,0,0,.6)}
.top.preso .marca,.top.preso nav a{text-shadow:none}
@supports not ((backdrop-filter:blur(2px)) or (-webkit-backdrop-filter:blur(2px))){.top.preso{background:var(--bg)}}
@media (prefers-reduced-transparency:reduce){.top.preso{background:var(--bg);backdrop-filter:none;-webkit-backdrop-filter:none}}
@media (max-width:760px){.top.preso{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}}`);
    if (c.modelo === 'restaurante') x.push(`.pg-inicio .top nav a,.pg-inicio .top .marca{text-shadow:0 1px 10px rgba(0,0,0,.45)}.pg-inicio .top nav a[aria-current=page]{background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);color:#fff}
@media (hover:hover) and (pointer:fine){.pg-inicio .top nav a:not([aria-current=page]):hover{background:rgba(255,255,255,.14);color:#fff}}`);
    return x.join('\n');
  }
  // vidro só quando o menu está preso ao topo e a página já desceu
  function vidroTopo(d) {
    var w = d.defaultView || window, f = function () { var t = d.querySelector('.top'); if (!t) return; var fixo = w.getComputedStyle(t).position === 'sticky'; t.classList.toggle('preso', fixo && (w.scrollY || d.documentElement.scrollTop) > 4); };
    if (!w.__dsVidro) { w.__dsVidro = 1; w.addEventListener('scroll', f, { passive: true }); } f();
  }
  const VIDRO_JS = '<script>(' + vidroTopo.toString() + ')(document)<\/script>';
  const MODELO_CSS = {
    cafe: `
.capa{padding:56px 0 72px}.capa .w{display:grid;grid-template-columns:1.05fr .95fr;gap:44px;align-items:center}
.capa h1{font-size:clamp(42px,6.4vw,78px)}.capa p{font-size:20px;color:var(--t2);margin:18px 0 30px;max-width:30ch}
.capa .foto{aspect-ratio:4/5;border-radius:220px 220px 26px 26px;overflow:hidden;background:var(--bg2)}
.capa .foto img{width:100%;height:100%;object-fit:cover}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.menu-c{columns:2;column-gap:56px}.menu-c .cat{break-inside:avoid;margin:0 0 34px}
.it .n{display:flex;gap:8px;flex:1}.it{align-items:baseline}
.fid{background:var(--c);color:var(--on);border-radius:28px;padding:44px;display:flex;gap:28px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.fid h2{color:var(--on)}.fid p{margin:0;max-width:52ch;opacity:.92}.fid .btn{background:var(--on);color:var(--c)}
@media (max-width:760px){.capa .w{grid-template-columns:1fr}.capa .foto{aspect-ratio:1;border-radius:160px 160px 22px 22px}.menu-c{columns:1}.fid{padding:30px}}`,
    restaurante: `
.capa{position:relative;min-height:min(88vh,760px);display:flex;align-items:flex-end;padding:0 0 64px;border:0;color:#fff;background:#16110E}
.capa .fundo{position:absolute;inset:0;overflow:hidden}.capa .fundo img{width:100%;height:100%;object-fit:cover}
.capa .fundo:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,7,5,.25) 0%,rgba(10,7,5,.35) 45%,rgba(10,7,5,.86) 100%)}
.capa .w{position:relative;width:100%}
.capa h1{font-size:clamp(46px,7.4vw,96px);max-width:14ch;color:#fff}.capa p{font-size:21px;max-width:40ch;margin:16px 0 30px;color:rgba(255,255,255,.88)}
.capa .btn.sec{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.top{position:absolute;left:0;right:0;background:transparent;border:0;backdrop-filter:none}
.top .marca,.top nav a{color:#fff}.top nav a{opacity:.85}
.centro{text-align:center}.centro .lead{margin-left:auto;margin-right:auto}
.carta{display:grid;grid-template-columns:1fr 1fr;gap:10px 64px}
.carta .cat{margin:0 0 30px}.carta .cat h3{text-align:center;font-size:28px;padding-bottom:12px;border-bottom:1px solid var(--ln);margin-bottom:6px}
.carta .it{border-bottom:0;padding:14px 0}
.res{background:var(--bg2);border-radius:28px;padding:48px;display:grid;grid-template-columns:1.2fr .8fr;gap:36px;align-items:center}
.gal{grid-template-columns:2fr 1fr 1fr;grid-auto-rows:220px}.gal figure{aspect-ratio:auto;height:100%}.gal figure:first-child{grid-row:span 2}
@media (max-width:760px){.capa{min-height:86vh}.carta{grid-template-columns:1fr}.res{grid-template-columns:1fr;padding:30px}.gal{grid-template-columns:1fr 1fr;grid-auto-rows:150px}}`,
    brunch: `
.capa{padding:42px 0 70px;overflow:hidden}.capa .w{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}
.capa h1{font-size:clamp(44px,6.6vw,84px)}.capa p{font-size:20px;color:var(--t2);margin:18px 0 28px;max-width:32ch}
.capa .foto{position:relative}.capa .foto .aj{aspect-ratio:1;height:auto;border-radius:48% 52% 44% 56% / 52% 44% 56% 48%}
.capa .selo{position:absolute;left:-8px;bottom:18px;background:var(--c);color:var(--on);font:var(--tw) 17px/1.15 var(--ft);border-radius:999px;padding:14px 20px;transform:rotate(-5deg)}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.prods{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px}
.prod{background:var(--bg2);border-radius:22px;overflow:hidden;display:flex;flex-direction:column}
.prod img{width:100%;aspect-ratio:4/3;object-fit:cover}
.prod .tx{padding:16px 18px 18px;display:flex;flex-direction:column;gap:4px;flex:1}
.prod .n{font:var(--tw) 20px/1.15 var(--ft)}.prod .d{color:var(--t2);font-size:14.5px}
.prod .p{margin-top:auto;padding-top:8px;font-weight:700;color:var(--ac)}
.prod-cat{grid-column:1/-1;font-size:26px;margin-top:18px}.prod-cat:first-child{margin-top:0}
.passos{list-style:none;padding:0;margin:0 0 30px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;counter-reset:p}
.passos li{background:var(--bg2);border-radius:20px;padding:22px;counter-increment:p}
.passos li:before{content:counter(p);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--c);color:var(--on);font-weight:700;margin-bottom:12px}
.passos b{display:block;font-family:var(--ft);font-weight:var(--tw);font-size:20px;margin-bottom:4px}
@media (max-width:760px){.capa .w{grid-template-columns:1fr}.capa .foto{order:-1}.passos{grid-template-columns:1fr}}`
  };

  function render(cfg0, vivo, op) {
    op = op || {}; vivo = vivo || {};
    const c = completar(cfg0), M = MODELOS[c.modelo], prev = !!op.previa;
    const nome = c.nome || vivo.nome || 'O nosso espaço';
    const T = c.textos, ct = c.contactos;
    const ligada = k => (c.seccoes.find(s => s.k === k) || {}).on;
    const falta = t => prev ? `<div class="falta">${esc(t)}</div>` : '';
    const urlRes = vivo.reservas ? BASE + 'reservar/?r=' + encodeURIComponent(vivo.reservas) + '&o=site' : '';
    const urlFid = vivo.fidelidade ? BASE + 'n/' + encodeURIComponent(vivo.fidelidade) + '/' : '';
    const urlPedir = vivo.pedir ? BASE + 'pedir.html?n=' + encodeURIComponent(vivo.pedir) : '';
    const waEnc = linkWa(ct.whatsapp, 'Olá! Queria fazer uma encomenda para levantar.');
    const enc = c.encomendas || {};
    const urlEnc = enc.modo === 'online' ? urlPedir : enc.modo === 'whatsapp' ? waEnc : (ct.tel ? 'tel:' + soDigitos(ct.tel) : '');
    const itens = (c.menu.itens || []).filter(i => i && i.n);
    const cats = []; for (const i of itens) { const k = i.c || ''; let g = cats.find(x => x.k === k); if (!g) cats.push(g = { k, l: [] }); g.l.push(i); }
    const fotos = (c.fotos.galeria || []).map(url).filter(Boolean).slice(0, 12);
    const imgAj = (u, alt, lazy) => `<span class="aj"><img src="${esc(u)}" alt="${esc(alt || '')}"${lazy ? ' loading="lazy"' : ''} style="${estiloAj(c.fotos.aj[u])}"></span>`;
    const capaFoto = url(c.fotos.capa);
    const ids = { sobre: 'sobre', menu: 'menu', reservas: 'reservas', galeria: 'fotos', eventos: 'eventos', encomendas: 'encomendar', fidelidade: 'cartao', horario: 'horario', contactos: 'contactos' };
    // páginas: "uma" = tudo seguido (o menu salta para cada parte); "varias" = cada página com o seu endereço
    const varias = c.paginas.modo === 'varias';
    const visiveis = prev ? paginasVisiveis(c) : paginasComConteudo(c, vivo), vis = k => visiveis.some(p => p.k === k);
    const pag = varias && op.pagina && vis(op.pagina) ? op.pagina : 'inicio';
    const link = typeof op.link === 'function' ? op.link : (k => '#p-' + k);
    const ancora = k => { const p = PAGINAS[k]; const sec = p.s.find(x => ligada(x)) || p.s[0]; return '#' + ids[sec]; };
    // onde leva um botão para a parte k: a página dela, se houver; senão a secção na mesma página
    const irPara = sec => { const pk = PAG_DE[sec]; return varias && pk && vis(pk) ? link(pk) : '#' + ids[sec]; };
    const dPag = sec => { const pk = PAG_DE[sec]; return varias && pk && vis(pk) ? ` data-pag="${pk}"` : ''; };
    const navLinks = c.paginas.legado
      ? c.seccoes.filter(s => s.on && s.k !== 'capa' && ['menu', 'reservas', 'eventos', 'encomendas', 'contactos', 'galeria'].includes(s.k))
          .map(s => `<a href="#${ids[s.k]}">${esc(s.k === 'menu' ? c.menu.titulo || M.menu : s.k === 'contactos' ? 'Contactos' : s.k === 'encomendas' ? 'Encomendar' : SECCOES[s.k])}</a>`).join('')
      : visiveis.filter(p => varias || p.k !== 'inicio').map(p => varias
          ? `<a href="${esc(link(p.k))}" data-pag="${p.k}"${p.k === pag ? ' aria-current="page"' : ''}>${esc(p.t)}</a>`
          : `<a href="${ancora(p.k)}">${esc(p.t)}</a>`).join('');
    const nav = navLinks;
    const btRes = ligada('reservas') && urlRes ? `<a class="btn" href="${esc(urlRes)}">Reservar</a>` : '', btEnc = ligada('encomendas') && urlEnc ? `<a class="btn" href="${esc(urlEnc)}">Encomendar</a>` : '';
    const ctaTopo = c.tema.cta === 'nenhum' ? '' : c.tema.cta === 'reservar' ? btRes : c.tema.cta === 'encomendar' ? btEnc :
      c.modelo === 'restaurante' && btRes ? btRes : c.modelo === 'brunch' && btEnc ? btEnc : btRes;
    const logo = url(c.logo);
    const marcaHref = varias ? link('inicio') : '#';
    const mnav = nav ? `<details class="mnav"><summary aria-label="Abrir o menu"><i aria-hidden="true"></i>Menu</summary><nav aria-label="Páginas">${nav}</nav></details>` : '';
    const topo = `<header class="top"><div class="w"><a class="marca" href="${esc(marcaHref)}"${varias ? ' data-pag="inicio"' : ''}>${logo ? `<img src="${esc(logo)}" alt="">` : ''}<span>${esc(nome)}</span></a><nav aria-label="${varias ? 'Páginas' : 'Secções'}">${nav}</nav>${ctaTopo}${mnav}</div></header>`;

    const acoesCapa = () => {
      const b = [];
      if (c.modelo === 'restaurante' && ligada('reservas') && urlRes) b.push(`<a class="btn" href="${esc(urlRes)}">Reservar mesa</a>`);
      if (c.modelo === 'brunch' && ligada('encomendas') && urlEnc) b.push(`<a class="btn" href="${esc(urlEnc)}">Encomendar para levantar</a>`);
      if (ligada('menu') && itens.length) b.push(`<a class="btn${b.length ? ' sec' : ''}" href="${esc(irPara('menu'))}"${dPag('menu')}>Ver ${esc((c.menu.titulo || M.menu).toLowerCase())}</a>`);
      if (ligada('contactos') && ct.morada) b.push(`<a class="btn sec" href="${esc(irPara('contactos'))}"${dPag('contactos')}>Como chegar</a>`);
      return b.length ? `<div class="acoes">${b.join('')}</div>` : '';
    };
    const S = {};
    S.capa = () => {
      const h = `<h1>${esc(T.titulo || nome)}</h1>${T.subtitulo ? `<p>${esc(T.subtitulo)}</p>` : ''}${acoesCapa()}`;
      const img = capaFoto ? imgAj(capaFoto, '') : '';
      if (c.modelo === 'restaurante') return `<section class="capa" aria-label="${esc(nome)}"><div class="fundo">${img}</div><div class="w">${h}${!img && prev ? '<p style="font-size:14px;opacity:.75">Escolha uma foto de capa: fica a toda a largura.</p>' : ''}</div></section>`;
      if (c.modelo === 'brunch') return `<section class="capa"><div class="w"><div>${h}</div><div class="foto">${img || falta('Foto de capa')}${ligada('encomendas') && urlEnc ? '<span class="selo">Levantamento<br>ao balcão</span>' : ''}</div></div></section>`;
      return `<section class="capa"><div class="w"><div>${h}</div><div class="foto">${img || falta('Foto de capa')}</div></div></section>`;
    };
    S.sobre = () => (T.sobre || prev) ? `<section id="sobre"><div class="w${c.modelo === 'restaurante' ? ' centro' : ''}"><h2>${esc(T.sobreTitulo || 'Sobre nós')}</h2>${T.sobre ? `<p class="lead" style="white-space:pre-line">${esc(T.sobre)}</p>` : falta('Escreva duas ou três frases sobre a casa.')}</div></section>` : '';
    const itemHtml = (i, comFoto) => `<div class="it">${comFoto && url(i.f) ? `<img src="${esc(url(i.f))}" alt="" loading="lazy">` : ''}<div style="flex:1"><div class="n">${esc(i.n)}</div>${i.d ? `<div class="d">${esc(i.d)}</div>` : ''}</div>${temPreco(i.p) ? `<div class="p">${eur(i.p)}</div>` : ''}</div>`;
    S.menu = () => {
      const tit = c.menu.titulo || M.menu, nota = c.menu.nota ? `<p class="nota">${esc(c.menu.nota)}</p>` : '';
      if (!itens.length) return prev ? `<section id="menu"><div class="w"><h2>${esc(tit)}</h2>${falta('Escolha as fichas que aparecem aqui. Os preços vêm das fichas.')}</div></section>` : '';
      if (c.modelo === 'brunch') return `<section id="menu"><div class="w"><h2>${esc(tit)}</h2><div class="prods">${cats.map(g => (cats.length > 1 && g.k ? `<h3 class="prod-cat">${esc(g.k)}</h3>` : '') + g.l.map(i => `<article class="prod">${url(i.f) ? `<img src="${esc(url(i.f))}" alt="" loading="lazy">` : ''}<div class="tx"><span class="n">${esc(i.n)}</span>${i.d ? `<span class="d">${esc(i.d)}</span>` : ''}${temPreco(i.p) ? `<span class="p">${eur(i.p)}</span>` : ''}</div></article>`).join('')).join('')}</div>${nota}</div></section>`;
      if (c.modelo === 'restaurante') return `<section id="menu"><div class="w"><div class="centro"><h2>${esc(tit)}</h2></div><div class="carta">${cats.map(g => `<div class="cat">${g.k ? `<h3>${esc(g.k)}</h3>` : ''}${g.l.map(i => itemHtml(i, false)).join('')}</div>`).join('')}</div><div class="centro">${nota}</div></div></section>`;
      return `<section id="menu"><div class="w"><h2>${esc(tit)}</h2><div class="menu-c">${cats.map(g => `<div class="cat">${g.k ? `<h3>${esc(g.k)}</h3>` : ''}${g.l.map(i => itemHtml(i, true)).join('')}</div>`).join('')}</div>${nota}</div></section>`;
    };
    S.reservas = () => {
      if (!urlRes && !prev) return '';
      const hl = ligada('horario') ? [] : horarioLinhas(vivo.horario);
      return `<section id="reservas"><div class="w"><div class="res" style="${c.modelo === 'restaurante' ? '' : 'background:var(--bg2);border-radius:var(--r);padding:40px'}"><div><h2>Reservar mesa</h2><p class="lead" style="margin-bottom:22px">${esc(c.reservas.texto)}</p>${urlRes ? `<a class="btn" href="${esc(urlRes)}">Escolher dia e hora</a>` : falta('As reservas online estão desligadas. Ligue-as aqui no editor (Secções → Reservas) ou em Balcão → Reservas para o botão Reservar aparecer.')}</div>${hl.length ? `<ul class="hor">${hl.map(l => `<li><span>${esc(l.dias)}</span><span>${esc(l.t)}</span></li>`).join('')}</ul>` : ''}</div></div></section>`;
    };
    S.galeria = () => fotos.length ? `<section id="fotos"><div class="w"><h2>Fotos</h2><div class="gal">${fotos.map(f => { const l = String(c.fotos.legendas[f] || '').trim().slice(0, 120); return `<figure>${imgAj(f, l, 1)}${l ? `<figcaption>${esc(l)}</figcaption>` : ''}</figure>`; }).join('')}</div></div></section>` : (prev ? `<section id="fotos"><div class="w"><h2>Fotos</h2>${falta('Adicione até 12 fotos da casa e dos pratos.')}</div></section>` : '');
    S.eventos = () => {
      const hoje = new Date().toISOString().slice(0, 10);
      const evs = (c.eventos || []).filter(e => e && e.titulo && (!e.data || e.data >= hoje || prev)).sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
      if (!evs.length) return prev ? `<section id="eventos"><div class="w"><h2>Eventos</h2>${falta('Adicione o próximo evento: data, título e duas linhas.')}</div></section>` : '';
      const fd = d => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return ''; const [y, m, dd] = d.split('-'); return `${+dd}/${+m}/${y}`; };
      return `<section id="eventos"><div class="w"><h2>Eventos</h2><div class="evs">${evs.map(e => `<article class="ev">${fd(e.data) ? `<span class="dt">${fd(e.data)}</span>` : ''}<h3>${esc(e.titulo)}</h3>${e.texto ? `<p>${esc(e.texto)}</p>` : ''}</article>`).join('')}</div></div></section>`;
    };
    S.encomendas = () => {
      if (!urlEnc && !prev) return '';
      const bt = enc.modo === 'online' ? 'Encomendar online' : enc.modo === 'whatsapp' ? 'Encomendar por WhatsApp' : 'Ligar para encomendar';
      const passo2 = enc.modo === 'online' ? 'Paga no telemóvel. O pedido chega logo ao nosso balcão.' : enc.modo === 'whatsapp' ? 'Envie a lista por WhatsApp. Confirmamos a hora.' : 'Ligue e diga o que quer e a que horas.';
      return `<section id="encomendar"><div class="w"><h2>Encomendar para levantar</h2><p class="lead">${esc(enc.texto || '')}</p><ol class="passos" style="${c.modelo === 'brunch' ? '' : 'list-style:decimal;padding-left:22px;display:block'}"><li><b>Escolha</b>Veja os produtos e os preços.</li><li><b>Encomende</b>${esc(passo2)}</li><li><b>Levante</b>Passe no balcão à hora combinada.</li></ol>${urlEnc ? `<a class="btn" href="${esc(urlEnc)}">${bt}</a>` : falta(enc.modo === 'online' ? 'O menu online ainda não está ativo no Balcão.' : enc.modo === 'whatsapp' ? 'Escreva o número de WhatsApp nos contactos.' : 'Escreva o telefone nos contactos.')}</div></section>`;
    };
    S.fidelidade = () => {
      if (!urlFid && !prev) return '';
      return `<section id="cartao"><div class="w"><div class="fid" style="${c.modelo === 'cafe' ? '' : 'background:var(--bg2);border-radius:var(--r);padding:40px;display:flex;gap:24px;flex-wrap:wrap;align-items:center;justify-content:space-between'}"><div><h2>Cartão de fidelidade</h2><p>${esc(c.fidelidade.texto)}</p></div>${urlFid ? `<a class="btn" href="${esc(urlFid)}">Pedir o meu cartão</a>` : falta('Ligue o cartão de fidelidade no Balcão para o botão aparecer.')}</div></div></section>`;
    };
    S.horario = () => {
      const hl = horarioLinhas(vivo.horario);
      if (!hl.length) return '';
      return `<section id="horario"><div class="w"><h2>Horário</h2><ul class="hor">${hl.map(l => `<li><span>${esc(l.dias)}</span><span>${esc(l.t)}</span></li>`).join('')}</ul></div></section>`;
    };
    S.contactos = () => {
      const ins = linkInsta(ct.instagram), wa = linkWa(ct.whatsapp), mapa = linkMapa(ct.morada);
      const l = [];
      if (ct.morada) l.push(`<p style="white-space:pre-line">${esc(ct.morada)}</p><p><a href="${esc(mapa)}" target="_blank" rel="noopener">Abrir no mapa</a></p>`);
      if (ct.tel) l.push(`<p>Telefone: <a href="tel:${esc(soDigitos(ct.tel))}">${esc(ct.tel)}</a></p>`);
      if (wa) l.push(`<p>WhatsApp: <a href="${esc(wa)}" target="_blank" rel="noopener">${esc(ct.whatsapp)}</a></p>`);
      if (ct.email) l.push(`<p>E-mail: <a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a></p>`);
      if (ins) l.push(`<p>Instagram: <a href="${esc(ins)}" target="_blank" rel="noopener">@${esc(String(ct.instagram).replace(/^@/, '').replace(/^https:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, ''))}</a></p>`);
      if (!l.length) return prev ? `<section id="contactos"><div class="w"><h2>Onde estamos</h2>${falta('Escreva a morada, o telefone ou o e-mail. Nada é inventado: só aparece o que escrever.')}</div></section>` : '';
      const hl = ligada('horario') ? [] : horarioLinhas(vivo.horario);
      return `<section id="contactos"><div class="w"><div class="duas"><div><h2>${ct.morada ? 'Onde estamos' : 'Contactos'}</h2><div class="cont">${l.join('')}</div></div>${hl.length ? `<div><h2>Horário</h2><ul class="hor">${hl.map(x => `<li><span>${esc(x.dias)}</span><span>${esc(x.t)}</span></li>`).join('')}</ul></div>` : ''}</div></div></section>`;
    };
    const anim = c.tema.anim === 'suave' && (!prev || !!op.anim);
    const comRv = h => anim ? h.replace(/<section id="/g, '<section class="rv" id="') : h;
    let corpo;
    if (!varias) corpo = c.seccoes.filter(s => s.on && S[s.k]).map(s => S[s.k]()).join('');
    else if (pag === 'inicio') {
      // Início: capa + resumo das outras páginas + as secções que não têm página própria (cartão, horário…) ou cuja página está desligada
      const naInicio = c.seccoes.filter(s => s.on && S[s.k] && s.k !== 'capa' && !(PAG_DE[s.k] && vis(PAG_DE[s.k])));
      const fotoDe = k => k === 'menu' ? (itens.map(i => url(i.f)).find(Boolean) || fotos[0]) : k === 'galeria' ? fotos[0] : k === 'sobre' ? (fotos[1] || '') : k === 'reservas' ? (fotos[2] || '') : k === 'eventos' ? '' : '';
      const resumo = k => {
        if (k === 'menu') return itens.length ? (itens.length === 1 ? (c.modelo === 'brunch' || c.modelo === 'cafe' ? '1 produto' : '1 prato') : itens.length + (c.modelo === 'brunch' || c.modelo === 'cafe' ? ' produtos' : ' pratos')) + ', com os preços.' : PAGINAS.menu.d;
        if (k === 'sobre') return T.sobre ? String(T.sobre).replace(/\s+/g, ' ').slice(0, 90) + (String(T.sobre).length > 90 ? '…' : '') : 'A nossa história.';
        if (k === 'galeria') return fotos.length ? fotos.length + (fotos.length === 1 ? ' foto' : ' fotos') + ' da casa.' : 'As nossas fotos.';
        if (k === 'reservas') return 'Escolha o dia, a hora e quantas pessoas.';
        if (k === 'contactos') return ct.morada ? String(ct.morada).split('\n')[0].slice(0, 70) : 'Morada, telefone e horário.';
        if (k === 'eventos') { const e = (c.eventos || []).find(e => e && e.titulo); return e ? 'Próximo: ' + String(e.titulo).slice(0, 60) : 'Os próximos eventos.'; }
        if (k === 'loja') return 'Encomende e levante ao balcão.';
        return '';
      };
      const cartoes = visiveis.filter(p => p.k !== 'inicio').map(p => { const f = url(fotoDe(p.k)); return `<a class="ex-c" href="${esc(link(p.k))}" data-pag="${p.k}">${f ? imgAj(f, '', 1) : ''}<span class="tx"><b>${esc(p.t)}</b><span>${esc(resumo(p.k))}</span><em>Ver</em></span></a>`; }).join('');
      corpo = S.capa() + (cartoes ? `<section id="explorar"><div class="w"><h2 style="font-size:clamp(26px,3.4vw,36px)">Descubra a casa</h2><div class="ex-g">${cartoes}</div></div></section>` : '') + naInicio.map(s => S[s.k]()).join('');
    } else {
      const P = PAGINAS[pag], atual = visiveis.find(p => p.k === pag);
      const secs = P.s.filter(k => ligada(k) && S[k]).map(k => S[k]()).join('');   // na ordem da página (Contactos: morada antes do horário)
      const outras = visiveis.filter(p => p.k !== pag);
      corpo = `<div class="w"><nav class="migalhas" aria-label="Está em"><a href="${esc(link('inicio'))}" data-pag="inicio">Início</a> / <span aria-current="page">${esc(atual.t)}</span></nav></div>` + (secs || (prev ? `<section><div class="w"><h2>${esc(atual.t)}</h2>${falta('Esta página ainda não tem conteúdo.')}</div></section>` : ''))
        + (outras.length ? `<section id="mais"><div class="w"><h2 style="font-size:clamp(22px,2.6vw,28px)">Continue a ver</h2><div class="mais">${outras.map(p => `<a href="${esc(link(p.k))}" data-pag="${p.k}">${esc(p.t)}</a>`).join('')}</div></div></section>` : '');
    }
    corpo = comRv(corpo);
    const lg = c.legal, resp = lg.nome || nome;
    const legal = [lg.nome ? `<b>${esc(lg.nome)}</b>` : `<b>${esc(nome)}</b>`, lg.nif ? 'NIF ' + esc(lg.nif) : '', lg.morada ? esc(lg.morada) : ''].filter(Boolean).join(' · ');
    const contactoPriv = ct.email ? `pelo e-mail <a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a>` : ct.tel ? `pelo telefone ${esc(ct.tel)}` : 'pelos contactos desta página';
    const rodape = `<footer><div class="w"><span>${legal}</span>${prev && !(lg.nome && lg.nif) ? '<span class="falta" style="padding:6px 10px">Nome legal e NIF: escreva-os no editor (não são inventados).</span>' : ''}
<a class="lr" id="livro-reclamacoes" href="${esc(lreUrl(lg.lre))}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v15H5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9h8M8 13h8M8 17h5" stroke="currentColor" stroke-width="2"/></svg>Livro de Reclamações</a>${prev && !lg.lre_ok ? '<span class="falta" style="padding:6px 10px">Livro de Reclamações: o link oficial fica sempre aqui. Falta confirmar no editor que a empresa está registada em livroreclamacoes.pt.</span>' : ''}
<span class="feito">Site feito com <a href="${BASE}" target="_blank" rel="noopener">Dio'Stock</a></span>
<details id="privacidade"><summary>Privacidade</summary><p>Responsável pelos dados: ${esc(resp)}${lg.nif ? ', NIF ' + esc(lg.nif) : ''}. Este site não usa cookies de publicidade nem de estatística. Quando faz uma reserva, uma encomenda ou pede o cartão de fidelidade, os dados que escreve (nome, telemóvel, e-mail) servem só para tratar esse pedido. São guardados na plataforma Dio'Stock, que os trata por nossa conta (<a href="${BASE}termos.html" target="_blank" rel="noopener">termos e privacidade da plataforma</a>). Pode pedir para ver, corrigir ou apagar os seus dados ${contactoPriv}. Pode também apresentar queixa à CNPD.</p></details></div></footer>`;
    const tituloPag = pag !== 'inicio' ? (visiveis.find(p => p.k === pag) || {}).t + ' · ' + nome : nome + (T.titulo && T.titulo !== nome ? ' · ' + T.titulo : '');
    return { css: css(c), html: `<div class="pg-${pag}${pag !== 'inicio' ? ' sub' : ''}">` + topo + '<main>' + corpo + '</main>' + rodape + '</div>', titulo: tituloPag, descricao: T.subtitulo || '', pagina: pag, anim };
  }
  function doc(cfg, vivo, op) {
    const r = render(cfg, vivo, op);
    return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.titulo)}</title><style>${r.css}</style></head><body>${r.html}${VIDRO_JS}${op && op.previa ? '<script>document.addEventListener("click",e=>{const a=e.target.closest("a");if(!a)return;const pg=a.dataset.pag;if(pg){e.preventDefault();parent.postMessage({dsPag:pg},"*");return;}const h=a.getAttribute("href")||"";if(h.startsWith("#")){e.preventDefault();const t=document.querySelector(h==="#"?"body":h);t&&t.scrollIntoView({behavior:"smooth"});return;}e.preventDefault();parent.postMessage({dsSiteLink:h},"*");});</script>' : ''}<script>document.addEventListener("click",e=>{const a=e.target.closest(".mnav a");if(a){const d=a.closest("details");if(d)d.open=false;}});</script>${r.anim ? '<script>(' + animar.toString() + ')(document);</script>' : ''}</body></html>`;
  }
  const api = { vidroTopo, MODELOS, SECCOES, FONTES, FUNDOS, CORES, ESPACOS, FORMAS, BOTOES, ANIM, CTAS, PAGINAS, PAG_DE, paginasVisiveis, paginasComConteudo, nomePagina, listaPaginas, animar, novo, completar, trocarModelo, render, doc, horarioLinhas, esc, url, corTexto, contraste, ajuste, estiloAj, lreUrl, LRE };
  root.DSSite = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
