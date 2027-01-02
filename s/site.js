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
    suave: { nome: 'Suave', t: "'Young Serif'", b: "'Karla'", tw: 400, ls: '0' },
    balcao: { nome: 'Larga', t: "'Unbounded'", b: "'DM Sans'", tw: 800, ls: '-.01em' },
    esplanada: { nome: 'Esplanada', t: "'Fraunces'", b: "'DM Sans'", tw: 800, ls: '-.01em' },
    vila: { nome: 'Vila', t: "'Domine'", b: "'Figtree'", tw: 700, ls: '-.02em' }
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
    escuro: { nome: 'Escuro', bg: '#16110E', bg2: '#221A15', tx: '#F3ECE3', t2: '#C2B4A6', linha: '#3A2E26' },
    areia: { nome: 'Areia', bg: '#FFE8BC', bg2: '#F8DCA6', tx: '#182842', t2: '#3E4B60', linha: '#E6C58B' }
  };
  const CORES = ['#7A4A2A', '#8C2F2B', '#C4552F', '#2F5D50', '#1F4E79', '#5B3A7A', '#B08A2E', '#231F20'];
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const DIAS3 = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  function novo(modelo, nome, desenho) {
    const m = MODELOS[modelo] || MODELOS.cafe;
    const dz = DESENHOS[desenho] ? desenho : DESENHO_DE[MODELOS[modelo] ? modelo : 'cafe'];   // sites novos: desenho real; 'classico' = o de antes
    return {
      v: 1, modelo: MODELOS[modelo] ? modelo : 'cafe', desenho: dz, nome: nome || '',
      tema: Object.assign({}, m.tema, (DESENHOS[dz] || {}).tema || {}, { espaco: 'normal', forma: 'redonda', botao: 'cheio', anim: 'suave', menuFixo: true, cta: 'auto' }), logo: '',
      paginas: { modo: 'varias', lista: listaPaginas(MODELOS[modelo] ? modelo : 'cafe') },
      textos: Object.assign({ kicker: '', faixa: '' }, m.textos),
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
    const dz = cfg && DESENHOS[cfg.desenho] ? cfg.desenho : 'classico';
    const c = Object.assign(novo(cfg && cfg.modelo, '', dz), JSON.parse(JSON.stringify(cfg || {})));
    const base = novo(c.modelo, '', dz);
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
    c.desenho = dz;   // sem desenho guardado = o de antes
    if ((c.desenho === 'esplanada' || c.desenho === 'vila') && !/^#[0-9a-f]{6}$/i.test(c.tema.cor2 || '')) c.tema.cor2 = DESENHOS[c.desenho].tema.cor2;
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
@font-face{font-family:'Unbounded';font-weight:800;font-display:swap;src:url(${BASE}s/fontes/unbounded-latin-800-normal.woff2) format('woff2')}
@font-face{font-family:'Fraunces';font-weight:800;font-display:swap;src:url(${BASE}s/fontes/fraunces-latin-800-normal.woff2) format('woff2')}
@font-face{font-family:'DM Sans';font-weight:500;font-display:swap;src:url(${BASE}s/fontes/dm-sans-latin-500-normal.woff2) format('woff2')}
@font-face{font-family:'Kaushan Script';font-weight:400;font-display:swap;src:url(${BASE}s/fontes/kaushan-script-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Domine';font-weight:700;font-display:swap;src:url(${BASE}s/fontes/domine-latin-700-normal.woff2) format('woff2')}
@font-face{font-family:'Figtree';font-weight:400;font-display:swap;src:url(${BASE}s/fontes/figtree-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:'Figtree';font-weight:700;font-display:swap;src:url(${BASE}s/fontes/figtree-latin-700-normal.woff2) format('woff2')}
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
${c.desenho && c.desenho !== 'classico' ? desenhoCss(c) : (MODELO_CSS[c.modelo] || '')}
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
.fid .btn:not(.sec){color:var(--on);box-shadow:inset 0 0 0 2px var(--on)}${(c.modelo === 'restaurante' && c.desenho === 'classico') || c.desenho === 'esplanada' ? '.pg-inicio .capa .btn:not(.sec){color:#fff;box-shadow:inset 0 0 0 2px #fff}' : ''}`);
    if (!c.tema.menuFixo) x.push(`.top{position:relative}${(c.modelo === 'restaurante' && c.desenho === 'classico') || c.desenho === 'esplanada' ? '.pg-inicio .top{position:absolute}' : ''}`);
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
    if (c.modelo === 'restaurante' && c.desenho === 'classico') x.push(`.sub .top{position:${c.tema.menuFixo ? 'sticky' : 'relative'};background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--ln)}.sub .top .marca,.sub .top nav a{color:var(--tx)}.pg-inicio .mnav summary{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)}`);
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
    if ((c.modelo === 'restaurante' && c.desenho === 'classico') || c.desenho === 'esplanada') x.push(`.pg-inicio .top nav a,.pg-inicio .top .marca{text-shadow:0 1px 10px rgba(0,0,0,.45)}.pg-inicio .top nav a[aria-current=page]{background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);color:#fff}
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

  // ================================================================ DESENHOS (01/01/2027)
  // Desenhos tirados dos sites reais feitos pelo Dio'Stock: só a estrutura e o estilo. Nenhum texto, foto ou marca
  // desses clientes entra aqui: o conteúdo é sempre o da própria casa (ou caixas "falta" na prévia).
  // "classico" é o desenho de antes: sites já publicados (sem "desenho") ficam exatamente iguais.
  const DESENHOS = {
    balcao: { nome: 'Balcão', inspirado: 'Inspirado no site da Dio\'s Coffee', desc: 'Capa escura com a foto em cartão, letras largas, faixa na cor da casa e carta em cartão branco.', tema: { cor: '#983808', fundo: 'creme', fonte: 'balcao' }, para: 'cafe' },
    esplanada: { nome: 'Esplanada', inspirado: 'Inspirado no site do Beach Pizza', desc: 'Foto a toda a largura, ondas entre secções, história em capítulos com fotos tipo polaroid e carta por separadores.', tema: { cor: '#8E4E7E', fundo: 'creme', fonte: 'esplanada', cor2: '#2F6B5B' }, para: 'restaurante' },
    estudio: { nome: 'Estúdio', inspirado: 'Inspirado no site do Dio\'Stock', desc: 'Título grande e direto, fundo claro, cartões com sombra na cor da casa e a carta em destaque ao lado da capa.', tema: { cor: '#983808', fundo: 'creme', fonte: 'moderna' }, para: 'brunch' },
    vila: { nome: 'Vila', inspirado: 'Inspirado no site da B Brunch', desc: 'Foto a toda a largura com uma palavra ao alto, nome grande com cartão de morada e telefone, carta numerada por categorias e cores de areia e mar.', tema: { cor: '#182842', fundo: 'areia', fonte: 'vila', cor2: '#BC7D55' }, para: 'brunch' },
    classico: { nome: 'Clássico', inspirado: 'O desenho de antes', desc: 'O desenho que os sites já tinham. Continua disponível.', tema: null }
  };
  const DESENHO_DE = { cafe: 'balcao', restaurante: 'esplanada', brunch: 'estudio' };
  function trocarDesenho(cfg, d) {
    if (!DESENHOS[d]) return cfg;
    const c = JSON.parse(JSON.stringify(cfg)); c.desenho = d;
    const t = DESENHOS[d].tema || (MODELOS[c.modelo] || MODELOS.cafe).tema;
    c.tema = Object.assign({}, c.tema || {}, { cor: t.cor, fundo: t.fundo, fonte: t.fonte }); if (t.cor2) c.tema.cor2 = t.cor2;
    return c;
  }
  const ONDA = (cor, baixo) => `<svg class="onda${baixo ? ' b' : ''}" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0,34 C240,62 480,62 720,34 C960,6 1200,6 1440,34 L1440,60 L0,60 Z" fill="${cor}"/></svg>`;
  function desenhoCss(c) {
    const B = FUNDOS[c.tema.fundo], cor = c.tema.cor, esc2 = mistura(cor, '#120C09', .86), on = sobreCor(cor);
    if (c.desenho === 'balcao') return `
:root{--esc:${esc2}}
body{font-family:var(--fb)}h1,h2,h3{text-transform:none}
.faixa{background:var(--esc);color:#F3E6D2;text-align:center;font-size:13.5px;padding:8px 16px}
.top{background:var(--c);border:0}.top.preso{background:color-mix(in srgb,var(--c) 90%,transparent)}
.top .marca,.top .marca span{color:var(--on)}.top nav a{color:color-mix(in srgb,var(--on) 86%,transparent)}
.top nav a[aria-current=page]{background:#F3E6D2;color:#1E120D;box-shadow:none}
.top .btn{background:transparent;color:var(--on);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--on) 80%,transparent)}
.top .mnav summary{color:var(--on);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--on) 60%,transparent)}
section+section{border-top:0}
.capa{background:var(--esc);color:#F3E6D2;padding:56px 0 76px}.capa .w{display:grid;grid-template-columns:.9fr 1.1fr;gap:56px;align-items:center}
.capa .foto{aspect-ratio:4/5;border-radius:26px;overflow:hidden;background:#2a1a12;box-shadow:0 30px 60px -30px rgba(0,0,0,.6)}
.capa .kick{color:#E9A46C;font-weight:700;font-size:14px;margin:0 0 14px}
.capa h1{font-size:clamp(38px,5.6vw,68px);line-height:1.04;color:#F3E6D2}
.capa p.sub{font-size:19px;color:rgba(243,230,210,.82);margin:20px 0 28px;max-width:40ch}
.capa .btn{background:#F3E6D2;color:#1E120D}.capa .btn.sec{background:transparent;color:#F3E6D2;box-shadow:inset 0 0 0 1.5px rgba(243,230,210,.55)}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.kick2{color:var(--ac);font-weight:700;font-size:14px;margin:0 0 6px}
.dm-menu .grid{display:grid;grid-template-columns:1fr 1fr .9fr;gap:18px;align-items:start}
.dm-menu figure{margin:0}.dm-menu figure .aj{aspect-ratio:3/4;border-radius:22px;height:auto}.dm-menu figcaption{font-size:14px;color:var(--t2);margin-top:8px}
.dm-carta{background:#FFFBF5;border-radius:22px;padding:22px 24px;box-shadow:0 1px 0 var(--ln)}.dm-carta h3{font-size:20px;margin-bottom:6px}
.dm-carta .cat{margin-top:18px}.dm-carta .cat b{display:block;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--t2);margin-bottom:4px}
.dm-carta .l{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--ln);font-size:15.5px}.dm-carta .l:last-child{border-bottom:0}.dm-carta .l span:last-child{font-weight:800;white-space:nowrap}
.dm-menu.so .grid{grid-template-columns:1fr}
.dm-banda{background:var(--c);color:var(--on)}.dm-banda h2,.dm-banda .kick2{color:var(--on)}.dm-banda .lead{color:color-mix(in srgb,var(--on) 85%,transparent)}
.dm-banda .btn{background:#FFFBF5;color:#1E120D}
.dm-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px}
.dm-card{background:#FFFBF5;color:#1E120D;border-radius:22px;padding:22px}.dm-card h3{font-size:19px;margin:10px 0 6px}.dm-card p{margin:0;color:#5E4A3E;font-size:15px}
.dm-card .dt{display:inline-block;background:#1E120D;color:#F3E6D2;font-size:12.5px;font-weight:700;border-radius:999px;padding:3px 10px}
.dm-escuro{background:var(--esc);color:#F3E6D2}.dm-escuro h2{color:#F3E6D2}.dm-escuro .lead{color:rgba(243,230,210,.82)}
.dm-sobre .w{display:grid;grid-template-columns:.8fr 1.2fr;gap:44px;align-items:center}
.dm-fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.dm-fotos .aj{aspect-ratio:3/4;height:auto;border-radius:20px}
.gal figure{border-radius:20px}
.fid{background:var(--c);color:var(--on);border-radius:26px;padding:40px;display:flex;gap:24px;align-items:center;justify-content:space-between;flex-wrap:wrap}.fid h2{color:var(--on)}.fid p{margin:0;max-width:52ch}.fid .btn{background:#FFFBF5;color:#1E120D}
.res{background:#FFFBF5;border-radius:26px;padding:40px;display:grid;grid-template-columns:1.2fr .8fr;gap:30px;align-items:center}
.passos{list-style:none;padding:0;margin:0 0 26px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.passos li{background:#FFFBF5;border-radius:20px;padding:20px}.passos b{display:block;font-family:var(--ft);font-size:17px;margin-bottom:4px}
.ev{background:#FFFBF5}
footer{background:var(--esc);color:rgba(243,230,210,.8)}footer b,footer a,footer summary{color:#F3E6D2}
@media (max-width:860px){.capa .w,.dm-sobre .w{grid-template-columns:1fr;gap:30px}.capa .foto{aspect-ratio:4/3}.dm-menu .grid{grid-template-columns:1fr 1fr}.dm-menu .dm-carta{grid-column:1/-1}.res{grid-template-columns:1fr;padding:28px}.passos{grid-template-columns:1fr}}`;
    if (c.desenho === 'esplanada') {
      const c2 = /^#[0-9a-f]{6}$/i.test(c.tema.cor2 || '') ? c.tema.cor2 : '#2F6B5B', h2c = corTexto(c2, B.bg);
      return `
:root{--c2:${c2};--h2c:${h2c}}
h2,h3{color:var(--h2c)}h1{font-weight:800}
.script{font-family:'Kaushan Script',cursive;font-weight:400;letter-spacing:0}
.top{position:absolute;left:0;right:0;background:transparent;border:0;backdrop-filter:none}
.pg-inicio .top .marca,.pg-inicio .top nav a{color:#fff;text-shadow:0 1px 10px rgba(0,0,0,.45)}
.top .btn{background:var(--c);color:var(--on)}
.top.preso{position:fixed;background:color-mix(in srgb,var(--bg) 86%,transparent)}.top.preso .marca,.top.preso nav a{color:var(--tx)!important;text-shadow:none}
.sub .top{position:sticky;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px)}.sub .top .marca,.sub .top nav a{color:var(--tx)}
.pg-inicio .mnav summary{color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)}
section+section{border-top:0}
.capa{position:relative;min-height:min(92vh,780px);display:flex;align-items:center;padding:110px 0 90px;color:#fff;background:#1d1713;overflow:hidden}
.capa .fundo,.capa .fundo .sl{position:absolute;inset:0}.capa .fundo .sl{opacity:0;transition:opacity 1.2s ease}.capa .fundo .sl.on{opacity:1}
.capa .fundo .aj{height:100%;border-radius:0}
.capa .fundo:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(15,10,8,.72) 0%,rgba(15,10,8,.4) 55%,rgba(15,10,8,.15) 100%)}
.capa .w{position:relative;width:100%}
.capa .kick{display:inline-flex;gap:6px;align-items:center;background:#FBF1E4;color:#3b2f28;font-weight:700;font-size:13.5px;border-radius:999px;padding:6px 14px;margin:0 0 18px}.capa .kick .script{color:var(--c);font-size:15px}
.capa h1{font-size:clamp(40px,6vw,74px);max-width:15ch;color:#fff;line-height:1.05}
.capa p.sub{font-size:19px;max-width:42ch;margin:16px 0 28px;color:rgba(255,255,255,.9)}
.capa .btn.sec{background:transparent;color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75)}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.dots{display:flex;gap:8px;align-items:center;margin-top:34px}.dots button{width:9px;height:9px;border-radius:99px;border:0;background:rgba(255,255,255,.5);padding:0;cursor:pointer}.dots button.on{width:26px;background:#fff}
.dots .sx{width:38px;height:38px;border-radius:50%;background:transparent;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.7);color:#fff;font-size:16px}
.onda{display:block;width:100%;height:46px}.capa .onda{position:absolute;left:0;right:0;bottom:-1px}
.centro{text-align:center}.centro .lead{margin-left:auto;margin-right:auto}
.linha{position:relative;display:grid;gap:56px;margin-top:40px}
.linha:before{content:'';position:absolute;left:50%;top:0;bottom:0;border-left:2px dashed color-mix(in srgb,var(--c) 45%,transparent)}
.cap{display:grid;grid-template-columns:1fr 1fr;gap:70px;align-items:center;position:relative}
.cap:after{content:'';position:absolute;left:calc(50% - 7px);top:50%;width:14px;height:14px;border-radius:50%;background:var(--c2);box-shadow:0 0 0 4px var(--bg)}
.cap:nth-child(even) .pol{order:2}
.pol{margin:0;background:#fff;padding:12px 12px 14px;box-shadow:0 18px 40px -22px rgba(0,0,0,.45);transform:rotate(-2.5deg);max-width:380px;justify-self:center}
.cap:nth-child(even) .pol{transform:rotate(2.5deg)}.pol .aj{aspect-ratio:4/3;height:auto;border-radius:2px}.pol figcaption{text-align:center;color:var(--c);font-size:18px;margin-top:8px}
.cart{background:color-mix(in srgb,var(--bg2) 80%,#fff);border-radius:22px;padding:26px 28px}.cart .script{color:var(--c);font-size:19px}.cart h3{font-size:28px;margin:4px 0 10px}.cart p{margin:0;color:var(--t2)}
.dm-banda{position:relative;background:var(--c);color:var(--on);background-image:radial-gradient(color-mix(in srgb,var(--on) 18%,transparent) 1px,transparent 1.5px);background-size:18px 18px;padding:90px 0}
.dm-banda .onda{position:absolute;left:0;right:0}.dm-banda .onda.t{top:-1px;transform:rotate(180deg)}.dm-banda .onda.b{bottom:-1px}
.dm-banda h2{color:var(--on)}.dm-banda .lead{color:color-mix(in srgb,var(--on) 88%,transparent)}.dm-banda .btn{background:var(--bg);color:var(--tx)}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 26px}.tabs button{min-height:42px;padding:0 16px;border-radius:999px;border:1.5px solid var(--ln);background:#fff;font:700 14.5px var(--fb);color:var(--tx);cursor:pointer}.tabs button[aria-selected=true]{background:var(--c2);border-color:var(--c2);color:#fff}
.dcarta{display:grid;grid-template-columns:1fr 1fr;gap:4px 56px}
.dl{padding:12px 0}.dl .r{display:flex;align-items:baseline;gap:8px}.dl .n{font-weight:700}.dl .pt{flex:1;border-bottom:2px dotted var(--ln);transform:translateY(-4px)}.dl .p{font-weight:700;color:var(--c2)}.dl .d{color:var(--t2);font-size:14.5px}
.dm-cat[hidden]{display:none}
.gal{grid-template-columns:repeat(3,1fr);gap:26px}.gal figure{background:#fff;padding:10px 10px 12px;border-radius:2px!important;aspect-ratio:auto;box-shadow:0 16px 34px -22px rgba(0,0,0,.45);overflow:visible}
.gal figure:nth-child(3n+1){transform:rotate(-2deg)}.gal figure:nth-child(3n+2){transform:rotate(1.5deg)}.gal figure:nth-child(3n){transform:rotate(-1deg)}
.gal figure .aj{aspect-ratio:1;height:auto;border-radius:2px}.gal figcaption{position:static;background:none;color:var(--c);font-family:'Kaushan Script',cursive;text-align:center;font-size:17px;padding:8px 0 0}
.fid{background:var(--bg2);border-radius:24px;padding:40px;display:flex;gap:24px;align-items:center;justify-content:space-between;flex-wrap:wrap}.fid p{margin:0;max-width:52ch;color:var(--t2)}
.res{background:transparent;display:grid;grid-template-columns:1.2fr .8fr;gap:36px;align-items:center}
.passos{list-style:none;padding:0;margin:0 0 26px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.passos li{background:var(--bg2);border-radius:20px;padding:20px}.passos b{display:block;font-family:var(--ft);font-size:19px;color:var(--h2c);margin-bottom:4px}
@media (max-width:860px){.linha:before,.cap:after{display:none}.cap{grid-template-columns:1fr;gap:22px}.cap:nth-child(even) .pol{order:0}.dcarta{grid-template-columns:1fr}.gal{grid-template-columns:1fr 1fr;gap:16px}.res{grid-template-columns:1fr}.passos{grid-template-columns:1fr}.capa{min-height:88vh}}
@media (prefers-reduced-motion:reduce){.capa .fundo .sl{transition:none}}`;
    }
    if (c.desenho === 'vila') {
      const c2 = /^#[0-9a-f]{6}$/i.test(c.tema.cor2 || '') ? c.tema.cor2 : '#BC7D55';
      return `
:root{--c2:${c2};--c2t:${corTexto(c2, B.bg)}}
body{font-family:var(--fb)}h1,h2,h3{text-transform:none}
section+section{border-top:0}
.top{background:color-mix(in srgb,var(--bg) 80%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid var(--ln)}
.kick{font-weight:700;font-size:12.5px;letter-spacing:.18em;text-transform:uppercase;color:var(--ac);display:inline-flex;align-items:center;gap:10px;margin:0}
.kick:before{content:'';width:9px;height:9px;border-radius:50%;background:var(--c2);flex:none}
.vl-foto{position:relative;height:min(78svh,760px);min-height:420px;background:var(--tx);overflow:hidden}
.vl-foto .aj{position:absolute;inset:0;border-radius:0;height:100%}.vl-foto img{width:100%;height:100%;object-fit:cover}
.vl-foto:before{content:'';position:absolute;inset:0 0 auto;height:150px;z-index:1;background:linear-gradient(180deg,rgba(0,0,0,.35),transparent)}
.vl-foto .vert{position:absolute;z-index:2;left:clamp(24px,8vw,140px);top:50%;transform:translateY(-50%);writing-mode:vertical-rl;text-orientation:upright;font:700 clamp(30px,min(8vh,7vw),84px)/1 var(--ft);letter-spacing:-.2em;color:#fff;text-shadow:0 2px 18px rgba(0,0,0,.4);margin:0}
.vl-foto .falta{position:absolute;inset:24px}
.vl-ent{position:relative;z-index:1;background:var(--bg);border-radius:28px 28px 0 0;margin-top:-28px;padding:clamp(44px,6vw,88px) 0 clamp(36px,5vw,70px);box-shadow:0 -30px 60px -34px rgba(0,0,0,.35)}
.vl-ent .w{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr);gap:clamp(28px,5vw,72px);align-items:end}
.vl-ent h1{font-size:clamp(44px,7.4vw,104px);line-height:1.02;margin:16px 0 20px;color:var(--ac)}
.vl-ent p.sub{font-size:clamp(17px,1.5vw,20px);color:var(--t2);max-width:52ch;margin:0 0 28px}
.vl-info{align-self:center;background:color-mix(in srgb,#fff 60%,var(--bg));border-radius:16px;padding:24px 24px 20px;box-shadow:0 24px 50px -34px rgba(0,0,0,.45)}
.vl-info dl{margin:0;display:grid;gap:14px}.vl-info dt{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--t2)}.vl-info dd{margin:3px 0 0;font-weight:700;white-space:pre-line}.vl-info a{text-decoration:none}
.acoes{display:flex;flex-wrap:wrap;gap:12px}
.vl-ent.so .w{grid-template-columns:1fr}.vl-ent.so h1{max-width:16ch}
.vl-pil{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:18px}.vl-pil>div{background:color-mix(in srgb,#fff 55%,var(--bg));border-radius:16px;padding:22px 22px 18px;border-top:4px solid var(--c2)}.vl-pil h3{font-size:24px;margin:0 0 6px}.vl-pil p{margin:0;color:var(--t2)}
.vl-fotos{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 36px}.vl-fotos .aj{aspect-ratio:1;border-radius:14px;height:auto}
.vl-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 28px}.vl-tabs button{min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid var(--tx);background:transparent;color:var(--tx);font:700 14.5px var(--fb);cursor:pointer}.vl-tabs button[aria-selected=true]{background:var(--tx);color:var(--bg)}
.vl-cat h3{display:flex;gap:12px;align-items:baseline;font-size:clamp(24px,2.6vw,32px);border-bottom:1.5px solid var(--tx);padding-bottom:10px;margin:0 0 6px}
.vl-cat h3 .nr{font:700 14px var(--fb);color:var(--c2t);letter-spacing:.06em}
.vl-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 48px}
.vl-l{padding:12px 0;border-bottom:1px dashed var(--ln)}.vl-l .r{display:flex;gap:12px;align-items:baseline}.vl-l .n{font-weight:700;font-size:17px}.vl-l .p{margin-left:auto;font-weight:700;white-space:nowrap}.vl-l .d{color:var(--t2);font-size:14.5px;margin-top:2px}.vl-l .dq{display:inline-block;margin-left:8px;font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--c2t)}
#reservas .res{background:var(--tx);color:var(--bg);border-radius:24px;padding:clamp(28px,4vw,48px)}#reservas .res h2{color:var(--bg)}#reservas .res .lead{color:color-mix(in srgb,var(--bg) 82%,transparent)}#reservas .res .btn{background:var(--bg);color:var(--tx)}#reservas .hor li{border-color:color-mix(in srgb,var(--bg) 25%,transparent)}
.gal figure{border-radius:16px}
@media (max-width:900px){.vl-ent .w{grid-template-columns:1fr}}
@media (max-width:700px){.vl-fotos{grid-template-columns:repeat(2,minmax(0,1fr))}.vl-foto{height:64svh}}`;
    }
    if (c.desenho === 'estudio') return `
h1{font-size:clamp(44px,7vw,88px);line-height:.98;letter-spacing:-.035em}
.top{background:transparent;border-bottom:0}.top nav a{color:var(--tx)}
section+section{border-top:0}
.capa{position:relative;padding:64px 0 90px;overflow:hidden}
.capa:before{content:'';position:absolute;width:220px;height:220px;border-radius:38px;background:color-mix(in srgb,var(--c) 12%,transparent);left:-70px;bottom:40px;transform:rotate(-14deg)}
.capa .w{position:relative;display:grid;grid-template-columns:1.1fr .9fr;gap:56px;align-items:center}
.capa p.sub{font-size:19px;color:var(--t2);margin:22px 0 30px;max-width:44ch}
.acoes{display:flex;flex-wrap:wrap;gap:12px}.capa .btn.sec{box-shadow:inset 0 0 0 2px var(--tx)}
.capa .cx{position:relative}
.cartao{background:#fff;border:1.5px solid #231F20;border-radius:18px;box-shadow:10px 10px 0 var(--c);padding:20px 22px;color:#231F20}
.cartao .foto{margin:-6px -8px 14px;border-radius:12px;overflow:hidden;aspect-ratio:16/10;background:var(--bg2)}
.cartao h3{font-size:22px;margin:0 0 2px}.cartao .s{color:#7A6A60;font-size:13.5px;margin:0 0 10px}
.cartao .l{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid #EFE7DF;font-size:15px}.cartao .l b{white-space:nowrap}
.cartao .pill{display:inline-block;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--ac);font-weight:800;font-size:12.5px;border-radius:999px;padding:3px 10px;float:right}
.bl{background:#fff;border:1.5px solid var(--ln);border-radius:20px;padding:26px}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px}
.mi{background:#fff;border:1.5px solid var(--ln);border-radius:18px;overflow:hidden;display:flex;flex-direction:column}.mi .aj{aspect-ratio:4/3;height:auto;border-radius:0}
.mi .tx{padding:14px 16px 16px;display:flex;flex-direction:column;gap:3px;flex:1}.mi .n{font:800 18px/1.2 var(--ft);letter-spacing:-.01em}.mi .d{color:var(--t2);font-size:14.5px}.mi .p{margin-top:auto;padding-top:8px;align-self:flex-start;background:color-mix(in srgb,var(--c) 12%,#fff);color:var(--ac);font-weight:800;border-radius:999px;padding:3px 12px;margin-top:10px}
.mcat{grid-column:1/-1;font-size:24px;margin:22px 0 0}.mcat:first-child{margin-top:0}
.fid{background:#231F20;color:#fff;border-radius:22px;padding:40px;display:flex;gap:24px;align-items:center;justify-content:space-between;flex-wrap:wrap}.fid h2{color:#fff}.fid p{margin:0;max-width:52ch;opacity:.85}
.res{background:#fff;border:1.5px solid #231F20;border-radius:20px;box-shadow:10px 10px 0 var(--c);padding:36px;display:grid;grid-template-columns:1.2fr .8fr;gap:28px;align-items:center}
.gal{gap:14px}.gal figure{border-radius:16px}
.passos{list-style:none;padding:0;margin:0 0 26px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.passos li{background:#fff;border:1.5px solid var(--ln);border-radius:18px;padding:20px}.passos b{display:block;font-family:var(--ft);font-size:19px;margin-bottom:4px}
.ev{background:#fff;border:1.5px solid var(--ln)}
@media (max-width:860px){.capa .w{grid-template-columns:1fr;gap:34px}.res{grid-template-columns:1fr}.passos{grid-template-columns:1fr}.cartao{box-shadow:7px 7px 0 var(--c)}}`;
    return '';
  }
  // partes de cada desenho (usam as mesmas peças do render: só o desenho muda)
  function desenhoS(c, X) {
    const { esc, T, nome, imgAj, capaFoto, fotos, itens, cats, falta, prev, M, acoesCapa, ligada, urlRes, urlFid, temPreco, eur, url } = X;
    const tit = c.menu.titulo || M.menu, nota = c.menu.nota ? `<p class="nota">${esc(c.menu.nota)}</p>` : '';
    const leg = u => String(c.fotos.legendas[u] || '').trim().slice(0, 120);
    const kick = T.kicker ? `<p class="kick">${c.desenho === 'esplanada' ? esc(T.kicker).replace(/\*([^*]{1,40})\*/, '<span class="script">$1</span>') : esc(String(T.kicker).replace(/\*([^*]{1,40})\*/g, '$1'))}</p>` : '';
    const semMenu = () => prev ? `<section id="menu"><div class="w"><h2>${esc(tit)}</h2>${falta('Escolha as fichas que aparecem aqui. Os preços vêm das fichas.')}</div></section>` : '';
    const sobreP = () => T.sobre ? `<p class="lead" style="white-space:pre-line">${esc(T.sobre)}</p>` : falta('Escreva duas ou três frases sobre a casa.');
    const R = {};
    if (c.desenho === 'balcao') {
      R.capa = () => `<section class="capa"><div class="w"><div class="foto">${capaFoto ? imgAj(capaFoto, '') : falta('Foto de capa (ao alto fica melhor)')}</div><div>${kick}<h1>${esc(T.titulo || nome)}</h1>${T.subtitulo ? `<p class="sub">${esc(T.subtitulo)}</p>` : ''}${acoesCapa()}</div></div></section>`;
      R.menu = () => {
        if (!itens.length) return semMenu();
        const fs = fotos.slice(0, 2);
        const carta = `<div class="dm-carta"><h3>${esc(tit)}</h3>${cats.map(g => `<div class="cat">${cats.length > 1 && g.k ? `<b>${esc(g.k)}</b>` : ''}${g.l.map(i => `<div class="l"><span>${esc(i.n)}</span><span>${temPreco(i.p) ? eur(i.p) : ''}</span></div>`).join('')}</div>`).join('')}</div>`;
        return `<section id="menu" class="dm-menu${fs.length ? '' : ' so'}"><div class="w"><h2>${esc(tit)}</h2>${nota}<div class="grid">${fs.map(u => `<figure>${imgAj(u, leg(u), 1)}${leg(u) ? `<figcaption>${esc(leg(u))}</figcaption>` : ''}</figure>`).join('')}${carta}</div></div></section>`;
      };
      R.sobre = () => (T.sobre || prev) ? `<section id="sobre" class="dm-escuro dm-sobre"><div class="w"><div><h2>${esc(T.sobreTitulo || 'Sobre nós')}</h2>${sobreP()}</div>${fotos.length > 2 ? `<div class="dm-fotos">${fotos.slice(2, 5).map(u => imgAj(u, leg(u), 1)).join('')}</div>` : '<div></div>'}</div></section>` : '';
      R.eventos = (orig) => { const h = orig(); return h ? h.replace('<section id="eventos">', '<section id="eventos" class="dm-banda">').replace(/class="evs"/, 'class="dm-cards"').replace(/class="ev"/g, 'class="dm-card"') : h; };
    }
    if (c.desenho === 'esplanada') {
      R.capa = () => {
        const sl = [capaFoto].concat(fotos).filter(Boolean).filter((u, i, a) => a.indexOf(u) === i).slice(0, 5);
        const dots = sl.length > 1 ? `<div class="dots" role="group" aria-label="Fotos da capa"><button type="button" class="sx" data-dm="-1" aria-label="Foto anterior">←</button>${sl.map((_, i) => `<button type="button" data-dm-i="${i}" class="${i ? '' : 'on'}" aria-label="Foto ${i + 1}"></button>`).join('')}<button type="button" class="sx" data-dm="1" aria-label="Foto seguinte">→</button></div>` : '';
        return `<section class="capa" aria-label="${esc(nome)}"><div class="fundo">${sl.map((u, i) => `<div class="sl${i ? '' : ' on'}">${imgAj(u, '', i > 0)}</div>`).join('')}</div><div class="w">${kick}<h1>${esc(T.titulo || nome)}</h1>${T.subtitulo ? `<p class="sub">${esc(T.subtitulo)}</p>` : ''}${acoesCapa()}${dots}${!sl.length && prev ? '<p style="font-size:14px;opacity:.75">Escolha uma foto de capa: fica a toda a largura. Com fotos na galeria, a capa passa por elas.</p>' : ''}</div>${ONDA('var(--bg)')}</section>`;
      };
      R.sobre = () => {
        if (!T.sobre && !prev) return '';
        const caps = String(T.sobre || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
        if (caps.length < 2) return `<section id="sobre"><div class="w centro"><h2>${esc(T.sobreTitulo || 'A nossa história')}</h2>${sobreP()}${prev && caps.length === 1 ? '<p class="nota">Dica: separe a história em parágrafos (linha em branco entre eles) e cada um vira um capítulo com uma foto.</p>' : ''}</div></section>`;
        const fs = fotos.slice(1);
        return `<section id="sobre"><div class="w"><div class="centro"><h2>${esc(T.sobreTitulo || 'A nossa história')}</h2></div><div class="linha">${caps.slice(0, 6).map((p, i) => { const u = fs[i % Math.max(1, fs.length)]; const l = u ? leg(u) : ''; const [t1, ...resto] = p.split('\n'); const temT = resto.length && t1.length <= 70;
          return `<div class="cap">${u ? `<figure class="pol">${imgAj(u, l, 1)}${l ? `<figcaption class="script">${esc(l)}</figcaption>` : ''}</figure>` : '<div></div>'}<div class="cart"><span class="script">Capítulo ${i + 1}</span>${temT ? `<h3>${esc(t1)}</h3><p style="white-space:pre-line">${esc(resto.join('\n'))}</p>` : `<p style="white-space:pre-line">${esc(p)}</p>`}</div></div>`; }).join('')}</div></div></section>`;
      };
      R.menu = () => {
        if (!itens.length) return semMenu();
        const com = cats.length > 1;
        const lista = g => `<div class="dcarta">${g.l.map(i => `<div class="dl"><div class="r"><span class="n">${esc(i.n)}</span><span class="pt"></span>${temPreco(i.p) ? `<span class="p">${eur(i.p)}</span>` : ''}</div>${i.d ? `<div class="d">${esc(i.d)}</div>` : ''}</div>`).join('')}</div>`;
        return `<section id="menu"><div class="w"><h2>${esc(tit)}</h2>${nota}${com ? `<div class="tabs" role="tablist" aria-label="Categorias">${cats.map((g, i) => `<button type="button" role="tab" aria-selected="${i ? 'false' : 'true'}" data-dm-tab="${i}">${esc(g.k || 'Outros')}</button>`).join('')}</div>` : ''}${cats.map((g, i) => `<div class="dm-cat" data-dm-cat="${i}"${com && i ? ' data-esconde="1"' : ''} role="${com ? 'tabpanel' : 'group'}">${!com && g.k ? `<h3>${esc(g.k)}</h3>` : ''}${lista(g)}</div>`).join('')}</div></section>`;
      };
      R.reservas = () => {
        if (!urlRes && !prev) return '';
        return `<section id="reservas" class="dm-banda">${ONDA('var(--bg)', 0).replace('class="onda"', 'class="onda t"')}<div class="w"><div class="res"><div><h2>Reservar mesa</h2><p class="lead" style="margin-bottom:22px">${esc(c.reservas.texto)}</p>${urlRes ? `<a class="btn" href="${esc(urlRes)}">Escolher dia e hora</a>` : falta('As reservas online estão desligadas. Ligue-as aqui no editor.')}</div><div></div></div></div>${ONDA('var(--bg)').replace('class="onda"', 'class="onda b"')}</section>`;
      };
    }
    if (c.desenho === 'vila') {
      R.capa = () => {
        const vert = String(T.vertical || '').trim().slice(0, 12);
        const ct = c.contactos || {}, info = [];
        if (ct.morada) info.push(`<div><dt>Onde estamos</dt><dd>${esc(ct.morada)}</dd></div>`);
        if (ct.tel) info.push(`<div><dt>Telefone</dt><dd><a href="tel:${esc(String(ct.tel).replace(/[^\d+]/g, ''))}">${esc(ct.tel)}</a></dd></div>`);
        if (X.hl && X.hl.length) info.push(`<div><dt>Horário</dt><dd>${X.hl.slice(0, 3).map(l => esc(l.dias + ' · ' + l.t)).join('\n')}</dd></div>`);
        const kk = T.kicker ? `<p class="kick">${esc(String(T.kicker).replace(/\*([^*]{1,40})\*/g, '$1'))}</p>` : '';
        return `<section class="vl-foto" aria-label="${esc(nome)}">${capaFoto ? imgAj(capaFoto, '') : falta('Foto de capa a toda a largura (na horizontal fica melhor)')}${vert ? `<p class="vert" aria-hidden="true">${esc(vert)}</p>` : ''}</section>`
          + `<section class="vl-ent capa${info.length || prev ? '' : ' so'}"><div class="w"><div>${kk}<h1>${esc(T.titulo || nome)}</h1>${T.subtitulo ? `<p class="sub">${esc(T.subtitulo)}</p>` : ''}${acoesCapa()}</div>${info.length ? `<aside class="vl-info"><dl>${info.join('')}</dl></aside>` : (prev ? `<aside class="vl-info">${falta('Morada e telefone aparecem aqui (Contactos).')}</aside>` : '')}</div></section>`;
      };
      R.menu = () => {
        if (!itens.length) return semMenu();
        const com = cats.length > 1, fs = itens.map(i => url(i.f)).filter(Boolean).slice(0, 4);
        const lista = g => `<div class="vl-lista">${g.l.map(i => `<div class="vl-l"><div class="r"><span class="n">${esc(i.n)}${i.dq ? `<span class="dq">${esc(i.dq)}</span>` : ''}</span>${temPreco(i.p) ? `<span class="p">${eur(i.p)}</span>` : ''}</div>${i.d ? `<div class="d">${esc(i.d)}</div>` : ''}</div>`).join('')}</div>`;
        return `<section id="menu"><div class="w"><h2>${esc(tit)}</h2>${nota}${fs.length >= 2 ? `<div class="vl-fotos">${fs.map(u => imgAj(u, '', 1)).join('')}</div>` : ''}${com ? `<div class="vl-tabs tabs" role="tablist" aria-label="Categorias">${cats.map((g, i) => `<button type="button" role="tab" aria-selected="${i ? 'false' : 'true'}" data-dm-tab="${i}">${esc(g.k || 'Outros')}</button>`).join('')}</div>` : ''}${cats.map((g, i) => `<div class="vl-cat" data-dm-cat="${i}"${com && i ? ' data-esconde' : ''}>${com ? `<h3><span class="nr">${String(i + 1).padStart(2, '0')}</span>${esc(g.k || 'Outros')}</h3>` : ''}${lista(g)}</div>`).join('')}</div></section>`;
      };
      R.sobre = () => {
        if (!T.sobre && !prev) return '';
        // parágrafos "Título\ntexto" (linha em branco entre eles) viram cartões lado a lado; texto corrido fica como está
        const ps = String(T.sobre || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean), cart = ps.length >= 2 && ps.length <= 6 && ps.every(p => p.includes('\n') && p.split('\n')[0].length <= 40);
        return `<section id="sobre"><div class="w"><p class="kick">${esc(T.sobreTitulo || 'Sobre nós')}</p>${cart ? `<div class="vl-pil">${ps.map(p => { const [t, ...r] = p.split('\n'); return `<div><h3>${esc(t)}</h3><p>${esc(r.join(' '))}</p></div>`; }).join('')}</div>` : sobreP()}</div></section>`;
      };
    }
    if (c.desenho === 'estudio') {
      R.capa = () => {
        const mostrar = itens.slice(0, 4);
        const cartao = `<div class="cartao">${capaFoto ? `<div class="foto">${imgAj(capaFoto, '')}</div>` : (prev ? `<div class="foto">${falta('Foto de capa')}</div>` : '')}${mostrar.length ? `<span class="pill">${esc(tit)}</span><h3>${esc(nome)}</h3><p class="s">${esc(itens.length)} ${itens.length === 1 ? 'opção' : 'opções'} na carta</p>${mostrar.map(i => `<div class="l"><span>${esc(i.n)}</span><b>${temPreco(i.p) ? eur(i.p) : ''}</b></div>`).join('')}` : ''}</div>`;
        return `<section class="capa"><div class="w"><div>${kick}<h1>${esc(T.titulo || nome)}</h1>${T.subtitulo ? `<p class="sub">${esc(T.subtitulo)}</p>` : ''}${acoesCapa()}</div><div class="cx">${cartao}</div></div></section>`;
      };
      R.menu = () => {
        if (!itens.length) return semMenu();
        return `<section id="menu"><div class="w"><h2>${esc(tit)}</h2>${nota}<div class="grade">${cats.map(g => (cats.length > 1 && g.k ? `<h3 class="mcat">${esc(g.k)}</h3>` : '') + g.l.map(i => `<article class="mi">${url(i.f) ? imgAj(url(i.f), '', 1) : ''}<div class="tx"><span class="n">${esc(i.n)}</span>${i.d ? `<span class="d">${esc(i.d)}</span>` : ''}${temPreco(i.p) ? `<span class="p">${eur(i.p)}</span>` : ''}</div></article>`).join('')).join('')}</div></div></section>`;
      };
      R.sobre = () => (T.sobre || prev) ? `<section id="sobre"><div class="w"><div class="bl"><h2>${esc(T.sobreTitulo || 'Sobre nós')}</h2>${sobreP()}</div></div></section>` : '';
    }
    return R;
  }
  // comportamento dos desenhos (público e prévia): separadores da carta e fotos da capa a passar
  function ativar(d) {
    d = d || document; var w = d.defaultView || window;
    var tabs = d.querySelectorAll('[data-dm-tab]');
    tabs.forEach(function (b) { b.addEventListener('click', function () { var i = b.getAttribute('data-dm-tab'); tabs.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); d.querySelectorAll('[data-dm-cat]').forEach(function (p) { p.hidden = p.getAttribute('data-dm-cat') !== i; }); }); });
    d.querySelectorAll('[data-esconde]').forEach(function (p) { p.hidden = true; });
    var sl = d.querySelectorAll('.capa .fundo .sl'); if (sl.length < 2) return;
    var i = 0, pts = d.querySelectorAll('[data-dm-i]'), tm = null, parado = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function ir(n) { i = (n + sl.length) % sl.length; sl.forEach(function (s, k) { s.classList.toggle('on', k === i); }); pts.forEach(function (p, k) { p.classList.toggle('on', k === i); }); }
    function seguir() { clearInterval(tm); if (!parado) tm = setInterval(function () { ir(i + 1); }, 5500); }
    pts.forEach(function (p) { p.addEventListener('click', function () { ir(+p.getAttribute('data-dm-i')); seguir(); }); });
    d.querySelectorAll('[data-dm]').forEach(function (b) { b.addEventListener('click', function () { ir(i + (+b.getAttribute('data-dm'))); seguir(); }); });
    seguir();
  }
  const ATIVAR_JS = '<script>(' + ativar.toString() + ')(document)<\/script>';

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
    const faixa = c.desenho === 'balcao' && T.faixa ? `<div class="faixa">${esc(T.faixa)}</div>` : '';
    const topo = faixa + `<header class="top"><div class="w"><a class="marca" href="${esc(marcaHref)}"${varias ? ' data-pag="inicio"' : ''}>${logo ? `<img src="${esc(logo)}" alt="">` : ''}<span>${esc(nome)}</span></a><nav aria-label="${varias ? 'Páginas' : 'Secções'}">${nav}</nav>${ctaTopo}${mnav}</div></header>`;

    const acoesCapa = () => {
      const b = [];
      if ((c.modelo === 'restaurante' || c.desenho === 'esplanada' || c.desenho === 'vila') && ligada('reservas') && urlRes) b.push(`<a class="btn" href="${esc(urlRes)}">Reservar mesa</a>`);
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
      return `<section id="reservas"><div class="w"><div class="res" style="${c.modelo === 'restaurante' || c.desenho !== 'classico' ? '' : 'background:var(--bg2);border-radius:var(--r);padding:40px'}"><div><h2>Reservar mesa</h2><p class="lead" style="margin-bottom:22px">${esc(c.reservas.texto)}</p>${urlRes ? `<a class="btn" href="${esc(urlRes)}">Escolher dia e hora</a>` : falta('As reservas online estão desligadas. Ligue-as aqui no editor (Secções → Reservas) ou em Balcão → Reservas para o botão Reservar aparecer.')}</div>${hl.length ? `<ul class="hor">${hl.map(l => `<li><span>${esc(l.dias)}</span><span>${esc(l.t)}</span></li>`).join('')}</ul>` : ''}</div></div></section>`;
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
      return `<section id="encomendar"><div class="w"><h2>Encomendar para levantar</h2><p class="lead">${esc(enc.texto || '')}</p><ol class="passos" style="${c.modelo === 'brunch' || c.desenho !== 'classico' ? '' : 'list-style:decimal;padding-left:22px;display:block'}"><li><b>Escolha</b>Veja os produtos e os preços.</li><li><b>Encomende</b>${esc(passo2)}</li><li><b>Levante</b>Passe no balcão à hora combinada.</li></ol>${urlEnc ? `<a class="btn" href="${esc(urlEnc)}">${bt}</a>` : falta(enc.modo === 'online' ? 'O menu online ainda não está ativo no Balcão.' : enc.modo === 'whatsapp' ? 'Escreva o número de WhatsApp nos contactos.' : 'Escreva o telefone nos contactos.')}</div></section>`;
    };
    S.fidelidade = () => {
      if (!urlFid && !prev) return '';
      return `<section id="cartao"><div class="w"><div class="fid" style="${c.modelo === 'cafe' || c.desenho !== 'classico' ? '' : 'background:var(--bg2);border-radius:var(--r);padding:40px;display:flex;gap:24px;flex-wrap:wrap;align-items:center;justify-content:space-between'}"><div><h2>Cartão de fidelidade</h2><p>${esc(c.fidelidade.texto)}</p></div>${urlFid ? `<a class="btn" href="${esc(urlFid)}">Pedir o meu cartão</a>` : falta('Ligue o cartão de fidelidade no Balcão para o botão aparecer.')}</div></div></section>`;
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
    if (c.desenho !== 'classico') {
      const origEv = S.eventos, R = desenhoS(c, { esc, T, nome, imgAj, capaFoto, fotos, itens, cats, falta, prev, M, acoesCapa, ligada, urlRes, urlFid, temPreco, eur, url, hl: horarioLinhas(vivo.horario) });
      for (const k of Object.keys(R)) { const f = R[k]; S[k] = k === 'eventos' ? () => f(origEv) : f; }
      if (c.desenho === 'balcao') { const oF = S.fidelidade; S.fidelidade = () => oF().replace(/ style="background:var\(--bg2\)[^"]*"/, ''); }
    }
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
    return `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.titulo)}</title><style>${r.css}</style></head><body>${r.html}${VIDRO_JS}${ATIVAR_JS}${op && op.previa ? '<script>document.addEventListener("click",e=>{const a=e.target.closest("a");if(!a)return;const pg=a.dataset.pag;if(pg){e.preventDefault();parent.postMessage({dsPag:pg},"*");return;}const h=a.getAttribute("href")||"";if(h.startsWith("#")){e.preventDefault();const t=document.querySelector(h==="#"?"body":h);t&&t.scrollIntoView({behavior:"smooth"});return;}e.preventDefault();parent.postMessage({dsSiteLink:h},"*");});</script>' : ''}<script>document.addEventListener("click",e=>{const a=e.target.closest(".mnav a");if(a){const d=a.closest("details");if(d)d.open=false;}});</script>${r.anim ? '<script>(' + animar.toString() + ')(document);</script>' : ''}</body></html>`;
  }
  const api = { ativar, DESENHOS, DESENHO_DE, trocarDesenho, vidroTopo, MODELOS, SECCOES, FONTES, FUNDOS, CORES, ESPACOS, FORMAS, BOTOES, ANIM, CTAS, PAGINAS, PAG_DE, paginasVisiveis, paginasComConteudo, nomePagina, listaPaginas, animar, novo, completar, trocarModelo, render, doc, horarioLinhas, esc, url, corTexto, contraste, ajuste, estiloAj, lreUrl, LRE };
  root.DSSite = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
