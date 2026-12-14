import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

// Lê uma fatura/talão (foto ou PDF) com IA e devolve os dados estruturados para o Dio’Stock.
// Usa o Gemini (segredo GEMINI_API_KEY) ou, em alternativa, a Anthropic (ANTHROPIC_API_KEY).
// Só para as empresas com empresas.ia_faturas = true. Nas outras responde "sem_chave" e a app lê no aparelho.
//
// Fase 4 (14/12/2026): fila com novas tentativas.
//   acao "fila_criar"  (app)  : regista a fatura em fila_faturas (ficheiros já no bucket privado "faturas") e tenta ler logo.
//   acao "fila_agora"  (app)  : tenta já uma leitura da fila que esteja à espera (depois de "Tentar de novo").
//   acao "fila_processar" (agendador pg_cron; cabeçalho x-fila-segredo = segredo "fila_faturas_segredo" do vault): lê as que estão na hora.
//   sem acao (versões antigas da app): leitura direta, como antes.
// Falhas passageiras (IA ocupada, quota, tempo) ficam "a_ler" e voltam a ser tentadas: 2, 10, 30, 60, 180, 360 min.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const LIMITE_DIA = 80;
const ESPERAS_MIN = [2, 10, 30, 60, 180, 360];
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || (Object.values(k)[0] as string) || ""; } catch { return ""; }
}
const MODEL = Deno.env.get("FATURA_MODEL") || "claude-sonnet-5-5";
let gModelsCache: string[] = [];
let gListErro = "";
const esgotado = new Map<string, number>();   // modelo -> até quando não usar (ms)
async function geminiModels(gkey: string): Promise<string[]> {
  const fixed = Deno.env.get("GEMINI_MODEL");
  if (!gModelsCache.length) {
    let list: string[] = [];
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=300&key=${gkey}`);
      const j = await r.json();
      if (!r.ok) gListErro = j?.error?.message || String(r.status);
      list = (j.models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m: any) => String(m.name).replace("models/", ""))
        .filter((n: string) => (/flash/.test(n) || /^gemma-3-(27|12)b-it$/.test(n)) && !/(image|tts|audio|live|exp|thinking|embedding|native|omni)/.test(n));
    } catch (e) { gListErro = String(e); }
    const ver = (n: string) => parseFloat((n.match(/gemini-([\d.]+)/) || [])[1] || "0");
    const score = (n: string) => {
      if (/^gemma/.test(n)) return /27b/.test(n) ? -2000 : -2100;
      return ver(n) * 10 - (/lite/.test(n) ? 500 : 0) - (/preview/.test(n) ? 200 : 0) - (/latest/.test(n) ? 900 : 0);
    };
    list.sort((a, b) => score(b) - score(a));
    const pref = ["gemini-3.5-flash", "gemini-3.6-flash"].filter(n => list.includes(n));
    const extra = ["gemini-flash-lite-latest", "gemini-flash-latest", "gemma-3-27b-it"];
    gModelsCache = [...new Set([...pref, ...list, ...extra])].slice(0, 10);
  }
  const all = fixed ? [fixed, ...gModelsCache] : gModelsCache;
  const agora = Date.now();
  const livres = all.filter(m => !((esgotado.get(m) || 0) > agora));
  return livres.length ? livres : all;
}

const TOOL = {
  name: "registar_fatura",
  description: "Regista os dados lidos de uma fatura, fatura-recibo ou talão de compra de um fornecedor.",
  input_schema: {
    type: "object",
    properties: {
      fornecedor: {
        type: "object",
        description: "Quem VENDEU (emitente). Nunca o cliente/adquirente.",
        properties: {
          nome: { type: "string" }, nif: { type: "string", description: "9 dígitos, sem PT" },
          telefone: { type: "string" }, email: { type: "string" }, site: { type: "string" }, morada: { type: "string" },
        },
      },
      documento: {
        type: "object",
        properties: {
          numero: { type: "string", description: "ex.: FT 2026/11564" },
          data: { type: "string", description: "data de emissão, AAAA-MM-DD" },
          vencimento: { type: "string", description: "data de vencimento/pagamento, AAAA-MM-DD, vazio se não houver" },
          precos_com_iva: { type: "boolean", description: "true se os preços das linhas já incluem IVA (talão); false se há coluna de IVA e os totais das linhas são sem IVA (fatura)" },
        },
      },
      linhas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            codigo: { type: "string" },
            descricao: { type: "string", description: "nome do produto exatamente como na fatura, corrigindo só erros óbvios" },
            validade: { type: "string", description: "data do lote/validade se existir, AAAA-MM-DD" },
            quantidade: { type: "number", description: "quantidade faturada (ex.: 48); negativa nas devoluções" },
            unidades_por_embalagem: { type: "number", description: "quantas unidades vêm em cada embalagem faturada (pacote/caixa/fardo/grade), ex.: 'Copo cartão 8oz 50un' -> 50; 'Água 1,5L pack 6' -> 6; 1 se a linha já é à unidade" },
            preco_unitario: { type: "number" },
            desconto_pct: { type: "number" },
            iva_pct: { type: "number", description: "0, 6, 13 ou 23" },
            total_linha: { type: "number", description: "valor total da linha tal como impresso (sem IVA numa fatura, com IVA num talão); negativo nas devoluções" },
            estoque: {
              type: "object",
              description: "Como esta linha entra no stock do cliente.",
              properties: {
                item_id: { type: "string", description: "id de um item existente da lista fornecida, se for claramente o mesmo produto; vazio se for novo" },
                novo_nome: { type: "string", description: "se for novo: nome curto e claro para o stock, ex.: 'Cerveja Birra Moretti 33cl'" },
                categoria: { type: "string", description: "uma das categorias do stock fornecidas (escolha a mais adequada)" },
                unidade: { type: "string", enum: ["un", "g", "ml", "kg", "L"], description: "unidade do item (existente: a dele; novo: 'un' para garrafas/latas/peças, 'g' ou 'ml' para granel)" },
                quantidade: { type: "number", description: "quantidade total a somar ao stock NA UNIDADE do item (ex.: 48 garrafas -> 48 un; 6 pacotes de 1 L num item em ml -> 6000)" },
              },
              required: ["unidade", "quantidade"],
            },
          },
          required: ["descricao", "quantidade", "total_linha", "iva_pct", "estoque"],
        },
      },
      totais: {
        type: "object",
        properties: { sem_iva: { type: "number" }, iva: { type: "number" }, total: { type: "number" } },
      },
      notas: { type: "string", description: "avisos curtos se algo estiver ilegível ou duvidoso" },
    },
    required: ["fornecedor", "documento", "linhas", "totais"],
  },
};

function verificar(f: any) {
  const com = !!f?.documento?.precos_com_iva;
  const linhas = Array.isArray(f?.linhas) ? f.linhas : [];
  const soma = linhas.reduce((a: number, l: any) => a + (Number(l.total_linha) || 0), 0);
  const tot = f?.totais || {};
  const total = Number(com ? (tot.total || 0) : (tot.sem_iva || 0)) || 0;
  const porTaxaMap: Record<string, number> = {};
  linhas.forEach((l: any) => { const k = String(Number(l.iva_pct) || 0); porTaxaMap[k] = (porTaxaMap[k] || 0) + (Number(l.total_linha) || 0); });
  const porTaxa = Object.entries(porTaxaMap).map(([k, v]) => `${k}%: ${v.toFixed(2)} €`).join(", ");
  const ok = !total || Math.abs(soma - total) <= Math.max(0.05, total * 0.005);
  return { ok, soma: Math.round(soma * 100) / 100, total, base: com ? "com IVA" : "sem IVA", porTaxa };
}

function montarPrompt(ctx: any) {
  const inventario = (Array.isArray(ctx.inventario) ? ctx.inventario : []).slice(0, 400)
    .map((i: any) => `${i.id} | ${String(i.name).slice(0, 60)} | ${i.unit} | ${String(i.category || "").slice(0, 30)}`).join("\n");
  const categorias = (Array.isArray(ctx.categorias) ? ctx.categorias : []).slice(0, 40).join(", ");
  return `És um assistente de contabilidade de um café/restaurante em Portugal. Lê este documento de compra (fatura, fatura-recibo ou talão) e chama a ferramenta registar_fatura com TODOS os produtos comprados.

Regras:
- Fornecedor = quem emite (vende). O cliente/adquirente (${String(ctx.empresa || "o restaurante")}) NÃO é o fornecedor.
- Podes receber várias fotos da MESMA fatura (partes ou páginas): junta tudo num só resultado, sem repetir produtos que apareçam em duas fotos. Os totais e o quadro do IVA costumam estar na última parte.
- Uma entrada em "linhas" por produto. Ignora linhas de totais, descontos globais, portes informativos, IVA resumido e o desenho do QR code.
- Confere: quantidade × preço unitário × (1 − desconto%) ≈ total da linha. Se a leitura de um número for duvidosa, usa a conta para corrigir.
- Coluna "Descontos €" (em euros e não em %): normalmente é o desconto por unidade, total_linha = quantidade × (preço − desconto). Converte para desconto_pct = desconto ÷ preço × 100.
- Taras/vasilhame (CAUCIONAMENTOS: grades, garrafas e barris retornáveis, IVA 0) e DESCAUCIONAMENTOS (devoluções, quantidade e total negativos): inclui-as como linhas com iva_pct 0, com o sinal impresso, e sem item de stock (item_id vazio, quantidade de stock 0).
- Datas em AAAA-MM-DD. A coluna "Lotes/Séries" com data costuma ser a validade do lote.
- A foto pode estar torta, amarrotada ou com as colunas desalinhadas: separa os produtos pelo código (EAN) no início de cada linha e lê cada linha da esquerda para a direita, confirmando com a conta.
- Faturas de grossistas (Makro, Recheio, Arcol, Gorgulho…): coluna PACK = tipo de embalagem (PC = peça, BX/CX = caixa, FD = fardo, KG = ao peso); "Unit/KG" ou "Un/Emb" = unidades em cada embalagem; "Preço U.V."/"Preço" = preço de UMA embalagem vendida; "Quant"/"Qtd" = número de embalagens compradas; "Val.total" = total da linha. Então: quantidade = Quant; preco_unitario = Preço U.V.; total_linha ≈ Quant × Preço U.V.
- A coluna IVA pode trazer um CÓDIGO (ex.: 2, 4) em vez da taxa; o quadro de resumo no fim diz a taxa de cada código (ex.: "2=23,00%", "4=6,00%"). Usa sempre a taxa real (23, 13, 6 ou 0) em iva_pct.
- Descontos/promoções listados à parte (ex.: "Leve Mais Pague Menos 6,00 4 55090", "Desconto"): o número de referência (ex.: 55090) aparece também na linha do produto (colunas DD/DP). Aplica cada desconto à linha com a mesma referência: total_linha = valor da linha − desconto, e desconto_pct = desconto ÷ valor da linha × 100.
- Quantidades na descrição: "50X200ML" = embalagem de 50 copos de 200 ml (unidades_por_embalagem 50); "5X20U" = 5 rolos de 20 = 100; "1000U" = 1000; "100U" = 100; "1LT*6" = 6 de 1 L; "24x33cl" = 24.
- Stock: se um produto corresponder claramente a um item da lista abaixo, usa o item_id e a unidade dele. Caso contrário, deixa item_id vazio e propõe novo_nome, categoria (uma da lista) e unidade.
- Embalagens: lê com atenção a descrição e a coluna de unidade (UN, CX, PCT, PAC, FD, EMB…). Se cada quantidade faturada é um pacote/caixa/fardo com várias unidades (ex.: "Copo cartão 8oz 50un", "Tampa c/100", "Palhinhas cx 250", "x50", "Pack 6", "6x1L", "24x33cl"), indica unidades_por_embalagem (50, 100, 250, 6…). Copos, tampas, palhinhas, guardanapos, sacos, cápsulas e saquetas contam-se SEMPRE à unidade individual.
- Quantidade para o stock na unidade do item: garrafas/latas/peças/copos em "un" já multiplicadas pelas unidades por embalagem (ex.: 6 pacotes × 50 copos = 300 un); se o item for em ml ou g, converte pelo tamanho (ex.: 48 × 33 cl = 15840 ml).

Verificação OBRIGATÓRIA antes de responder: a soma de todos os total_linha (já com descontos e devoluções) tem de dar o "Total s/ IVA" / "Total Líquido" da fatura (ou o total do talão), e a soma por taxa tem de bater com o quadro de resumo do IVA (base de cada taxa). Se não bater, revê quantidades, preços, descontos e taxas até bater. Preenche totais com os valores impressos.

Categorias do stock: ${categorias || "Bebidas, Mercearia, Laticínios, Frutas & Legumes, Embalagens"}

Itens existentes no stock (id | nome | unidade | categoria):
${inventario || "(nenhum)"}
${ctx.qr ? `\nQR code da fatura (confirma NIF, data, número e totais): ${String(ctx.qr).slice(0, 400)}` : ""}`;
}

const dorme = (ms: number) => new Promise(r => setTimeout(r, ms));
// lê com o Gemini. Devolve { ok, fatura, ver, model, erros, go, tipo, esperaMs, models }
async function lerGemini(gkey: string, parts0: any[], prompt: string, orcamentoMs: number) {
  const exemplo = JSON.stringify({ fornecedor: { nome: "", nif: "", telefone: "", email: "", site: "", morada: "" },
    documento: { numero: "", data: "AAAA-MM-DD", vencimento: "AAAA-MM-DD", precos_com_iva: false },
    linhas: [{ codigo: "", descricao: "", validade: "AAAA-MM-DD", quantidade: 0, unidades_por_embalagem: 1, preco_unitario: 0, desconto_pct: 0, iva_pct: 23, total_linha: 0,
      estoque: { item_id: "", novo_nome: "", categoria: "", unidade: "un", quantidade: 0 } }],
    totais: { sem_iva: 0, iva: 0, total: 0 }, notas: "" });
  const gPrompt = prompt.replace("chama a ferramenta registar_fatura com TODOS os produtos comprados.", "responde APENAS com um JSON com TODOS os produtos comprados, exatamente nesta estrutura:\n" + exemplo +
    "\n- precos_com_iva: true se os preços das linhas já incluem IVA (talão); false se a fatura tem coluna de IVA e os totais das linhas são sem IVA.\n- unidade do stock: un, g, ml, kg ou L. Campos desconhecidos ficam vazios (\"\") ou 0.");
  const models = await geminiModels(gkey);
  let gr: Response | null = null, go: any = {}, model = "";
  const erros: string[] = [];
  let esperaQuota = 0;
  const inicio = Date.now();
  const genCfg = (m: string) => /^gemma/.test(m) ? { temperature: 0 } : { responseMimeType: "application/json", temperature: 0 };
  const chamar = async (m: string, contents: any[], limite: number) => {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), limite);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${gkey}`, {
        method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ contents, generationConfig: genCfg(m) }),
      });
      return { r, o: await r.json().catch(() => ({})) };
    } finally { clearTimeout(tm); }
  };
  const contents0 = [{ role: "user", parts: [...parts0, { text: gPrompt }] }];
  for (const m of models) {
    for (let volta = 0; volta < 2; volta++) {
      const resta = orcamentoMs - (Date.now() - inicio);
      if (resta < 15000) { erros.push("sem tempo para mais modelos"); break; }
      model = m;
      let x: { r: Response; o: any };
      try { x = await chamar(m, contents0, Math.min(45000, resta - 5000)); }
      catch (_) { erros.push(m + ": demorou demasiado"); gr = null; break; }
      gr = x.r; go = x.o;
      if (gr.ok) {
        const t = (go?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
        if (/"linhas"/.test(t)) break;
        erros.push(m + ": resposta sem dados"); gr = null; break;
      }
      const msg = String(go?.error?.message || gr.status);
      erros.push(m + ": " + msg.slice(0, 160));
      if (/no longer available|not found|is not supported/i.test(msg)) { esgotado.set(m, Date.now() + 24 * 3600_000); gr = null; break; }
      if (/quota|exhausted/i.test(msg)) {
        const h = msg.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i);
        const ms = h ? ((+h[1] || 0) * 3600 + (+h[2] || 0) * 60 + (+h[3] || 0)) * 1000 : 3600_000;
        esgotado.set(m, Date.now() + Math.min(ms, 24 * 3600_000));
        esperaQuota = esperaQuota ? Math.min(esperaQuota, ms) : ms;
        gr = null; break;
      }
      if (gr.status === 400 && /api key|API_KEY/i.test(msg)) break;
      // IA ocupada (503/500): uma segunda tentativa no mesmo modelo, depois de uma pausa
      if ((gr.status >= 500 || /high demand|overloaded|unavailable/i.test(msg)) && volta === 0) { gr = null; await dorme(3000); continue; }
      gr = null; break;
    }
    if (gr?.ok) break;
    if (erros.some(x => /api key/i.test(x))) break;
    if (erros[erros.length - 1] === "sem tempo para mais modelos") break;
  }
  if (!gr?.ok) {
    const todas = erros.join(" | ");
    const tipo = /api key/i.test(todas) ? "chave"
      : erros.every(x => /quota|exhausted|no longer|not found|sem tempo/i.test(x)) && /quota|exhausted/i.test(todas) ? "quota"
      : /high demand|overloaded|unavailable|50\d/i.test(todas) ? "ocupada"
      : /demorou|sem tempo/i.test(todas) ? "tempo"
      : /resposta sem dados/i.test(todas) ? "resposta" : "outro";
    return { ok: false, erros, go, model, models, tipo, esperaMs: tipo === "quota" ? esperaQuota : 0 };
  }
  const parse = (o: any) => {
    const t = (o?.candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || "").join("");
    const limpo = t.replace(/^[\s\S]*?```(?:json)?\s*/, "").replace(/\s*```[\s\S]*$/, "");
    for (const c of [t, limpo, t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)]) { try { const f = JSON.parse(c); if (f) return { txt: t, f }; } catch { /* */ } }
    return { txt: t, f: null };
  };
  let { txt, f: fatura } = parse(go);
  if (!fatura || !Array.isArray(fatura.linhas)) return { ok: false, erros: [...erros, model + ": JSON ilegível"], go, model, models, tipo: "resposta", esperaMs: 0, txt };
  let ver = verificar(fatura);
  if (!ver.ok && ver.total > 0 && Date.now() - inicio < orcamentoMs - 45000) {
    const feedback = `A soma dos total_linha da tua resposta é ${ver.soma.toFixed(2)} €, mas o total ${ver.base} da fatura é ${ver.total.toFixed(2)} € (diferença ${(ver.soma - ver.total).toFixed(2)} €).${ver.porTaxa ? " Por taxa: " + ver.porTaxa : ""} Revê cada linha com atenção (quantidade de embalagens, preço por embalagem, descontos em % ou em €, taras e devoluções negativas, código/taxa de IVA), corrige e responde de novo APENAS com o JSON completo.`;
    try {
      const x = await chamar(model, [...contents0, { role: "model", parts: [{ text: txt }] }, { role: "user", parts: [{ text: feedback }] }], 40000);
      if (x.r.ok) {
        const p2 = parse(x.o);
        if (p2.f && Array.isArray(p2.f.linhas)) {
          const v2 = verificar(p2.f);
          if (Math.abs(v2.soma - v2.total) < Math.abs(ver.soma - ver.total)) { fatura = p2.f; ver = v2; }
        }
      }
    } catch (_) { /* fica a primeira leitura */ }
  }
  return { ok: true, fatura, ver, model, erros, go, models, tipo: "", esperaMs: 0 };
}

const MSG: Record<string, string> = {
  quota: "A IA gratuita já fez todas as leituras permitidas por agora. A fatura fica na fila e é lida sozinha quando a quota voltar.",
  ocupada: "A IA está muito ocupada neste momento. A fatura fica na fila e é lida sozinha daqui a uns minutos.",
  tempo: "A leitura demorou demasiado. A fatura fica na fila e é tentada de novo daqui a uns minutos.",
  resposta: "A IA não devolveu dados legíveis. Vamos tentar de novo.",
  chave: "A chave da IA não é válida. Fale com o suporte do Dio’Stock.",
  outro: "A leitura com IA falhou. Vamos tentar de novo.",
};

async function registoLeitura(admin: any, dono: string, nImagens: number, res: any, extraErro = "") {
  const erroTxt = res.ok ? (res.erros?.length ? "ok após: " + res.erros.join(" | ").slice(0, 600) : null)
    : (extraErro + (res.erros || []).join(" | ") + " | modelos: " + (res.models || []).join(",") + (gListErro ? " | lista: " + gListErro : "")).slice(0, 1800);
  await admin.from("leituras_fatura").insert({ dono_id: dono, ok: !!res.ok, modelo: res.model || "", tokens_in: res.go?.usageMetadata?.promptTokenCount || null,
    tokens_out: res.go?.usageMetadata?.candidatesTokenCount || null, n_imagens: nImagens, resultado: res.ok ? res.fatura : (res.txt ? { texto: String(res.txt).slice(0, 4000) } : null),
    verificacao: res.ok ? res.ver : null, erro: erroTxt });
}

// processa uma fatura da fila (já "reservada" como a_processar)
async function processarFila(admin: any, gkey: string, job: any, orcamentoMs: number) {
  const dono = job.dono_id;
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("leituras_fatura").select("id", { count: "exact", head: true }).eq("dono_id", dono).gte("criado_em", desde);
  if ((count || 0) >= LIMITE_DIA) {
    await admin.from("fila_faturas").update({ estado: "a_ler", proxima_em: new Date(Date.now() + 6 * 3600_000).toISOString(), erro_tipo: "limite",
      mensagem: "Atingiu o limite diário de leituras com IA. A fatura é lida sozinha mais tarde.", atualizado_em: new Date().toISOString() }).eq("id", job.id);
    return;
  }
  const parts0: any[] = [];
  for (const f of (job.ficheiros || []).slice(0, 4)) {
    const { data: blob, error } = await admin.storage.from("faturas").download(String(f.caminho));
    if (error || !blob) {
      await admin.from("fila_faturas").update({ estado: "falhou", erro_tipo: "formato", mensagem: "Não encontrei a foto desta fatura. Envie-a de novo.", atualizado_em: new Date().toISOString() }).eq("id", job.id);
      return;
    }
    parts0.push({ inline_data: { mime_type: String(f.tipo || job.media_type), data: encodeBase64(new Uint8Array(await blob.arrayBuffer())) } });
  }
  const prompt = montarPrompt({ ...(job.contexto || {}), qr: job.qr });
  const tentativas = (job.tentativas || 0) + 1;
  let res: any;
  try { res = await lerGemini(gkey, parts0, prompt, orcamentoMs); }
  catch (e) { res = { ok: false, erros: ["erro interno: " + String(e).slice(0, 200)], tipo: "outro", esperaMs: 0 }; }
  await registoLeitura(admin, dono, parts0.length, res, "[fila " + tentativas + "] ");
  const agora = new Date().toISOString();
  if (res.ok) {
    await admin.from("fila_faturas").update({ estado: res.ver?.ok === false ? "rever" : "lida", tentativas, resultado: res.fatura, verificacao: res.ver,
      erro_tipo: null, mensagem: res.ver?.ok === false ? `Lida, mas a soma das linhas (${res.ver.soma.toFixed(2)} €) não bate com o total da fatura (${res.ver.total.toFixed(2)} €). Confira antes de registar.` : null,
      atualizado_em: agora }).eq("id", job.id);
    return;
  }
  const passageira = ["quota", "ocupada", "tempo", "resposta", "outro"].includes(res.tipo);
  const limite = res.tipo === "resposta" ? 2 : ESPERAS_MIN.length;
  if (passageira && tentativas < limite) {
    const espera = res.tipo === "quota" && res.esperaMs ? Math.max(res.esperaMs + 60_000, ESPERAS_MIN[tentativas - 1] * 60_000) : ESPERAS_MIN[tentativas - 1] * 60_000;
    await admin.from("fila_faturas").update({ estado: "a_ler", tentativas, proxima_em: new Date(Date.now() + espera).toISOString(), erro_tipo: res.tipo,
      mensagem: MSG[res.tipo] || MSG.outro, atualizado_em: agora }).eq("id", job.id);
  } else {
    await admin.from("fila_faturas").update({ estado: "falhou", tentativas, erro_tipo: res.tipo,
      mensagem: res.tipo === "resposta" ? "A IA não conseguiu ler esta fatura. Tire uma foto mais nítida (direita, com boa luz, a folha inteira) ou escreva à mão."
        : res.tipo === "chave" ? MSG.chave : "Não foi possível ler esta fatura depois de várias tentativas. Pode tentar de novo, usar a leitura sem IA ou escrever à mão.",
      atualizado_em: agora }).eq("id", job.id);
  }
}

async function reservar(admin: any, id: string) {
  const { data } = await admin.from("fila_faturas").update({ estado: "a_processar", atualizado_em: new Date().toISOString() })
    .eq("id", id).eq("estado", "a_ler").select("*").maybeSingle();
  return data;
}
const vistaFila = (j: any) => j && ({ id: j.id, estado: j.estado, tentativas: j.tentativas, proxima_em: j.proxima_em, erro_tipo: j.erro_tipo, mensagem: j.mensagem,
  fatura: ["lida", "rever"].includes(j.estado) ? j.resultado : undefined, verificacao: j.verificacao });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { erro: "Método não permitido" });

  const gkey = Deno.env.get("GEMINI_API_KEY");
  const key = Deno.env.get("ANTHROPIC_API_KEY") || "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });

  let body: any;
  try { body = await req.json(); } catch { return json(400, { erro: "Pedido inválido" }); }
  const acao = String(body?.acao || "");

  // ---------- agendador: lê as faturas da fila que estão na hora ----------
  if (acao === "fila_processar") {
    const seg = req.headers.get("x-fila-segredo") || "";
    const { data: okSeg } = seg ? await admin.rpc("fila_segredo_confere", { p: seg }) : { data: false };
    if (okSeg !== true) return json(403, { erro: "não" });
    if (!gkey) return json(200, { ok: true, processadas: 0 });
    // leituras presas (a app ou o agendador caiu a meio) voltam à fila
    await admin.from("fila_faturas").update({ estado: "a_ler" }).eq("estado", "a_processar").lt("atualizado_em", new Date(Date.now() - 10 * 60_000).toISOString());
    const { data: due } = await admin.from("fila_faturas").select("id").eq("estado", "a_ler").lte("proxima_em", new Date().toISOString()).order("proxima_em").limit(3);
    const inicio = Date.now(); let n = 0;
    for (const d of (due || [])) {
      const resta = 140_000 - (Date.now() - inicio);
      if (resta < 50_000) break;
      const job = await reservar(admin, d.id); if (!job) continue;
      await processarFila(admin, gkey, job, Math.min(110_000, resta - 10_000)); n++;
    }
    return json(200, { ok: true, processadas: n });
  }

  if (!gkey && !key) return json(503, { erro: "sem_chave", mensagem: "" });

  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || ""), {
    global: { headers: { Authorization: auth } }, auth: { persistSession: false },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json(401, { erro: "Sessão inválida. Entre de novo." });

  const { data: emp } = await sb.rpc("minha_empresa");
  const e = Array.isArray(emp) ? emp[0] : emp;
  const dono = e?.dono_id || e?.user_id || u.user.id;

  const { data: flag } = await admin.from("empresas").select("ia_faturas").eq("user_id", dono).maybeSingle();
  if (!flag?.ia_faturas) return json(403, { erro: "sem_chave", mensagem: "" });

  // ---------- app: criar leitura na fila ----------
  if (acao === "fila_criar") {
    if (!gkey) return json(403, { erro: "sem_chave", mensagem: "" });
    const media = String(body.media_type || "");
    if (media !== "application/pdf" && !/^image\/(jpeg|png|webp)$/.test(media)) return json(400, { erro: "formato", mensagem: "Envie uma foto (JPG/PNG) ou um PDF." });
    const ficheiros = (Array.isArray(body.ficheiros) ? body.ficheiros : []).slice(0, 4)
      .map((f: any) => ({ caminho: String(f.caminho || ""), tipo: String(f.tipo || media) }))
      .filter((f: any) => f.caminho.startsWith(dono + "/fila/") && !f.caminho.includes(".."));
    if (!ficheiros.length) return json(400, { erro: "formato", mensagem: "Ficheiro em falta." });
    const contexto = { empresa: String(body.empresa || "").slice(0, 120),
      categorias: (Array.isArray(body.categorias) ? body.categorias : []).slice(0, 40).map((x: any) => String(x).slice(0, 40)),
      inventario: (Array.isArray(body.inventario) ? body.inventario : []).slice(0, 400).map((i: any) => ({ id: String(i.id || "").slice(0, 40), name: String(i.name || "").slice(0, 60), unit: String(i.unit || "").slice(0, 8), category: String(i.category || "").slice(0, 30) })) };
    const { data: job, error } = await admin.from("fila_faturas").insert({ dono_id: dono, criado_por: u.user.id, estado: "a_processar", media_type: media,
      ficheiros, qr: String(body.qr || "").slice(0, 600) || null, contexto }).select("*").single();
    if (error) return json(500, { erro: "fila", mensagem: "Não foi possível guardar a fatura para leitura." });
    await processarFila(admin, gkey, job, 110_000);
    const { data: fim } = await admin.from("fila_faturas").select("*").eq("id", job.id).single();
    return json(200, { ok: true, fila: vistaFila(fim) });
  }

  // ---------- app: tentar já uma leitura que está à espera ----------
  if (acao === "fila_agora") {
    if (!gkey) return json(403, { erro: "sem_chave", mensagem: "" });
    const { data: j0 } = await admin.from("fila_faturas").select("id, dono_id, estado").eq("id", String(body.id || "")).maybeSingle();
    if (!j0 || j0.dono_id !== dono) return json(404, { erro: "fila", mensagem: "Leitura não encontrada." });
    const job = await reservar(admin, j0.id);
    if (job) await processarFila(admin, gkey, job, 110_000);
    const { data: fim } = await admin.from("fila_faturas").select("*").eq("id", j0.id).single();
    return json(200, { ok: true, fila: vistaFila(fim) });
  }

  // ---------- leitura direta (versões antigas da app e áudio) ----------
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("leituras_fatura").select("id", { count: "exact", head: true }).eq("dono_id", dono).gte("criado_em", desde);
  if ((count || 0) >= LIMITE_DIA) return json(429, { erro: "limite", mensagem: "Limite diário de leituras atingido. Tente amanhã ou escreva à mão." });

  const media = String(body.media_type || "");
  const data = String(body.data || "");
  if (!data || data.length > 14_000_000) return json(400, { erro: "Ficheiro em falta ou demasiado grande (máx. ~10 MB)." });
  const isPdf = media === "application/pdf";
  if (!isPdf && !/^image\/(jpeg|png|webp|gif)$/.test(media)) return json(403, { erro: "sem_chave", mensagem: "" });
  const extra = (Array.isArray(body.extra) ? body.extra : []).slice(0, 3)
    .filter((x: any) => x && /^image\/(jpeg|png|webp)$/.test(String(x.media_type)) && String(x.data || "").length < 9_000_000)
    .map((x: any) => ({ inline_data: { mime_type: String(x.media_type), data: String(x.data) } }));
  const parts0 = [{ inline_data: { mime_type: media, data } }, ...extra];
  const prompt = montarPrompt(body);

  if (gkey) {
    const res: any = await lerGemini(gkey, parts0, prompt, 115000);
    await registoLeitura(admin, dono, parts0.length, res);
    if (!res.ok) {
      if (res.tipo === "resposta") return json(502, { erro: "ia", mensagem: "A IA não devolveu dados legíveis." });
      const quota = ["quota", "ocupada", "tempo"].includes(res.tipo);
      return json(quota ? 429 : 502, { erro: quota ? "limite" : "ia", mensagem: res.tipo === "chave" ? "A chave do Gemini não é válida. Confirme a chave GEMINI_API_KEY no Supabase."
        : quota ? "A IA está muito ocupada neste momento. Tente mais tarde ou leia sem IA." : "A leitura com IA falhou: " + (res.erros[res.erros.length - 1] || "erro desconhecido") });
    }
    return json(200, { ok: true, fatura: res.fatura, modelo: res.model, verificacao: res.ver });
  }

  const content: any[] = [
    isPdf ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
          : { type: "image", source: { type: "base64", media_type: media, data } },
    { type: "text", text: prompt },
  ];
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 4096, tools: [TOOL], tool_choice: { type: "tool", name: "registar_fatura" }, messages: [{ role: "user", content }] }),
  });
  const out = await r.json().catch(() => ({}));
  await admin.from("leituras_fatura").insert({ dono_id: dono, ok: r.ok, modelo: MODEL, tokens_in: out?.usage?.input_tokens || null, tokens_out: out?.usage?.output_tokens || null });
  if (!r.ok) return json(502, { erro: "ia", mensagem: "A leitura com IA falhou (" + (out?.error?.message || r.status) + ")." });
  const tool = (out.content || []).find((c: any) => c.type === "tool_use");
  if (!tool) return json(502, { erro: "ia", mensagem: "A IA não devolveu dados." });
  return json(200, { ok: true, fatura: tool.input });
});
