// reparar-faturas-1812 (18/12/2026) — repara as faturas da BBrunch lançadas a 17/12 a partir do Gmail.
// Separa as linhas agregadas por IVA nos produtos da descrição, liga cada linha a um insumo (cria os menores, stock 0),
// marca pagamentos sem prova como "por confirmar", fatura-recibo como "com prova", junta a entrega da CRUST 7257.
// Não mexe no stock, nos totais, nem na Makro. Proteção: código de uso único em app_config (tmp_reparar_1812), cabeçalho x-ler.
// Corpo: {"modo":"ensaio"} devolve o plano; {"modo":"aplicar","stamp":"<atualizado_em lido>"} grava só se os dados não mudaram.
const json = (s: number, b: unknown) => new Response(JSON.stringify(b, null, 1), { status: s, headers: { "Content-Type": "application/json" } });
function serviceKey(): string {
  const l = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (l) return l;
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || (Object.values(k)[0] as string) || ""; } catch { return ""; }
}
const SB = () => Deno.env.get("SUPABASE_URL") || "";
const H = () => { const sk = serviceKey(); return { apikey: sk, Authorization: "Bearer " + sk, "Content-Type": "application/json" }; };
async function codigoOk(req: Request): Promise<boolean> {
  const dado = (req.headers.get("x-ler") || "").trim(); if (dado.length < 20) return false;
  const r = await fetch(SB() + "/rest/v1/app_config?select=valor&chave=eq.tmp_reparar_1812", { headers: H() });
  const j = await r.json().catch(() => []);
  const v = String(Array.isArray(j) && j[0] ? j[0].valor : "").replace(/"/g, "").trim();
  return !!v && v === dado;
}
const DONO = "b839e2c2-70ed-40e5-85a2-4b9928aa977b"; // BBrunch

const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%,./ ]/g, " ").replace(/\s+/g, " ").trim();
const num = (s: string) => { let t = String(s).trim().replace("€", ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); return parseFloat(t); };
const r2 = (v: number) => Math.round((v + 1e-9) * 100) / 100;
const STOP = new Set(["de", "da", "do", "e", "com", "em", "ml", "g", "kg", "l", "lt", "cl", "un", "x", "fatiado", "dop", "bio", "pet", "cx", "gr", "1kg"]);
const MARCAS = new Set(["crust", "emporio", "recheio", "auchan", "makro", "mpro", "aro", "gresso", "metro", "chef", "italia", "lda", "espresso", "higibase"]);
const VARIANTES = new Set(["zero", "light", "diet", "sem", "descafeinado", "magro", "gordo", "integral", "gluten", "lactose"]);
const toks = (s: string) => (norm(s).match(/[a-z]{3,}/g) || []).filter((t) => !STOP.has(t));
function tamanhos(s: string) {
  const out = new Set<number>(); const F: Record<string, number> = { kg: 1000, gr: 1, g: 1, ml: 1, cl: 10, lt: 1000, l: 1000 };
  for (const m of norm(s).matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|lt|l)\b/g)) out.add(Math.round(parseFloat(m[1].replace(",", ".")) * F[m[2]]));
  return out;
}
const variantes = (s: string) => new Set(norm(s).replace(/-/g, " ").split(" ").filter((w) => VARIANTES.has(w)));
const igual = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));

function melhorInsumo(nome: string, INV: any[]) {
  const tn = new Set(toks(nome).filter((t) => !MARCAS.has(t))); if (!tn.size) return null;
  const vn = variantes(nome), sn = tamanhos(nome);
  let best: any = null, bs = 0;
  for (const it of INV) {
    const ti = new Set(toks(it.name).filter((t) => !MARCAS.has(t))); if (!ti.size) continue;
    const comum = [...tn].filter((t) => ti.has(t)).length; if (!comum) continue;
    const extraI = [...ti].filter((t) => !tn.has(t)).length, extraN = [...tn].filter((t) => !ti.has(t)).length;
    if (extraI && comum < 2) continue;
    if (comum / tn.size < 0.5) continue;
    if (extraI && extraN) continue;
    if (!igual(variantes(it.name), vn)) continue;
    const si = tamanhos(it.name); if (sn.size && si.size && ![...sn].some((x) => si.has(x))) continue;
    const sc = comum / ti.size * 0.6 + comum / tn.size * 0.4;
    if (sc > bs) { bs = sc; best = it; }
  }
  return bs >= 0.6 ? best : null;
}
const SEG = /^\s*(.+?)\s+(?:(\d+(?:,\d+)?)\s*(kg)?\s*x\s*|x\s*)(\d+(?:,\d+)?)(?:\s*-\s*(\d+(?:,\d+)?)%)?(?:\s*=\s*(\d+(?:,\d+)?))?\s*$/i;
const SEG_P = /^\s*([^\d].*?)\s+(\d+,\d{2})\s*$/;
function partir(desc: string) {
  let d = desc.replace(/^\s*IVA\s?\d+\s*(\([^)]*\))?\s*:\s*/i, "");
  if (/\(total/i.test(d)) return null;
  d = d.replace(/\s*\([^()]*\)\s*$/, "");
  const res: any[] = [];
  for (const seg0 of d.split(";").map((s) => s.trim()).filter(Boolean)) {
    if (/restantes|e outr|\(total/i.test(seg0)) return null;
    let m = SEG.exec(seg0);
    if (m) { const q = m[2] ? num(m[2]) : 1, p = num(m[4]), dp = m[5] ? num(m[5]) : 0, t = m[6] ? num(m[6]) : r2(q * p * (1 - dp / 100)); res.push([m[1].trim(), q, p, dp, t, !!m[3]]); continue; }
    m = SEG_P.exec(seg0); if (m) { res.push([m[1].trim(), 1, num(m[2]), 0, num(m[2]), false]); continue; }
    return null;
  }
  return res.length ? res : null;
}

function reparar(D: any, aplicar: boolean) {
  const P = D.purchases, INV = D.inventory; const AGORA = Date.now(), ISO = new Date().toISOString();
  const ALVO = P.filter((p: any) => p.id >= "cmp_1797540000000" && p.id < "cmp_1797560000000");
  const plano: any = { faturas: ALVO.length, linhas_antes: 0, linhas_depois: 0, partidas: 0, sem_detalhe: [], ligadas_existentes: 0, insumos_criados: [], acertos: [], pag_inferido: [], pag_prova: [], juntadas: [], ja_ligadas: 0, total_antes: r2(ALVO.reduce((a: number, p: any) => a + p.total, 0)) };
  const novos = new Map<string, any>();
  const insumoPara = (nome: string, iva: number, netLinha: number, q: number, kg: boolean, data: string, sup: string) => {
    const it = melhorInsumo(nome, INV); if (it) { plano.ligadas_existentes++; return [it, false]; }
    const k = norm(nome); if (novos.has(k)) return [novos.get(k), false];
    const n = { id: "inv_rep1812_" + (novos.size + 1), name: nome.slice(0, 60), category: "Outros", unit: kg ? "kg" : "un", stock: 0, minStock: 0, supplierId: sup || "", iva,
      price: r2(netLinha), priceQty: q || 1, priceHasIva: false, priceDate: data, criadoPor: "reparacao-1812" };
    novos.set(k, n); plano.insumos_criados.push(n.name); return [n, true];
  };
  for (const p of ALVO) {
    const novas: any[] = []; plano.linhas_antes += p.lines.length;
    for (const l of p.lines) {
      const desc = l.desc || "";
      if (l.itemId) { plano.ja_ligadas++; novas.push(l); continue; }
      if (/dep[oó]sito|custo de entrega|shipping|portes/i.test(desc) && !desc.includes(";")) { const l2 = { ...l }; if (/entrega|shipping|portes/i.test(desc)) l2.portes = true; novas.push(l2); continue; }
      const partes = partir(desc);
      if (!partes) { plano.sem_detalhe.push(`${String(p.supplier?.name || "").slice(0, 18)} ${p.number}: ${desc.slice(0, 70)}`); novas.push(l); continue; }
      plano.partidas++;
      const iva = Number(l.iva) || 0, civa = /c\/IVA/i.test(desc) || p.mode === "gross", f = 1 + iva / 100;
      let soma = 0;
      for (const [nome, q, pr, dp, t, kg] of partes) {
        const net = civa ? r2(t / f) : t;
        if (/shipping|entrega|portes/i.test(nome)) {
          novas.push({ itemId: "", name: "", desc: nome, units: q, unitPrice: pr, disc: dp, iva, net, gross: r2(net * f), qty: null, unit: "", per: 1, created: false, stocked: false, portes: true, origem: "reparação 18/12" });
          soma += net; continue;
        }
        const [it, criado] = insumoPara(nome, iva, net, q, kg, p.date, p.supplierId);
        novas.push({ itemId: it.id, name: it.name, desc: nome, units: q, unitPrice: civa ? r2(pr / f) : pr, disc: dp, iva, net, gross: r2(net * f), qty: q, unit: it.unit, per: 1, created: criado, stocked: false, origem: "reparação 18/12" });
        soma += net;
      }
      const dif = r2(l.net - soma);
      if (Math.abs(dif) >= 0.01) {
        novas.push({ itemId: "", name: "", desc: "Acerto ao total da linha original (" + desc.slice(0, 40) + ")", units: 1, unitPrice: dif, disc: 0, iva, net: dif, gross: r2(dif * f), qty: null, unit: "", per: 1, created: false, stocked: false, acerto: true, origem: "reparação 18/12" });
        plano.acertos.push(`${p.number}: ${dif > 0 ? "+" : ""}${dif.toFixed(2)} €`);
      }
    }
    plano.linhas_depois += novas.length;
    p._novas = novas;
    const n = String(p.number || "").toUpperCase();
    if (p.paid) {
      if (n.startsWith("FR ")) { plano.pag_prova.push(p.number); p._pag = ["prova", "fatura-recibo"]; }
      else if (!p.pagoProva) { plano.pag_inferido.push(`${String(p.supplier?.name || "").slice(0, 18)} ${p.number}`); p._pag = ["inferida", ""]; }
    }
  }
  const ent = ALVO.find((p: any) => p.number === "FA 2R0TA261/7257 (entrega)"), fat = ALVO.find((p: any) => p.number === "FA 2R0TA261/7257");
  if (ent && fat) plano.juntadas.push(`${ent.number} (${ent.total} €) → ${fat.number} (${fat.total} €) = ${r2(fat.total + ent.total)} €`);
  plano.insumos_novos = novos.size;
  plano.ligacoes = ALVO.reduce((a: number, p: any) => a + p._novas.filter((l: any) => l.itemId).length, 0);
  plano.mapa = ALVO.flatMap((p: any) => p._novas.filter((l: any) => l.origem).map((l: any) => `${l.created ? "NOVO " : ""}${l.desc} → ${l.name || "-"} (${l.net})`));
  if (!aplicar) { ALVO.forEach((p: any) => { delete p._novas; delete p._pag; }); return plano; }
  INV.push(...novos.values());
  const aliases = D.purchaseAliases = D.purchaseAliases || {};
  for (const p of ALVO) {
    const antes = { lines: p.lines.length, paid: p.paid, pagoProva: p.pagoProva || "", pagoInferido: !!p.pagoInferido };
    p.lines = p._novas; delete p._novas;
    const campos: string[] = [];
    if (antes.lines !== p.lines.length) campos.push(`linhas ${antes.lines}→${p.lines.length} (separadas e ligadas a insumos)`);
    if (p._pag) { const [est, prova] = p._pag; delete p._pag;
      if (est === "prova") { p.pagoProva = prova; p.pagoInferido = false; campos.push("pagamento: com prova (fatura-recibo)"); }
      else { p.pagoInferido = true; p.pagoProva = ""; campos.push("pagamento: por confirmar (sem prova)"); } }
    for (const l of p.lines) if (l.itemId && l.desc) aliases[norm(l.desc)] = l.itemId;
    if (campos.length) (p.hist = p.hist || []).push({ em: ISO, por: "reparação 18/12 (pedido do dono)", acao: "reparada", campos, antes });
  }
  if (ent && fat) {
    fat.lines.push({ ...ent.lines[0], desc: "Custo de entrega", portes: true });
    const tAntes = fat.total;
    fat.net = r2(fat.net + ent.net); fat.iva = r2(fat.iva + ent.iva); fat.total = r2(fat.total + ent.total);
    (fat.hist = fat.hist || []).push({ em: ISO, por: "reparação 18/12 (pedido do dono)", acao: "juntada", campos: ["entrega 4,92 € que estava num registo à parte"], antes: { total: tAntes }, registoJuntado: ent });
    P.splice(P.indexOf(ent), 1);
  }
  D._mod = D._mod || {}; for (const k of ["purchases", "inventory", "purchaseAliases"]) D._mod[k] = AGORA;
  plano.mapa = undefined;
  return plano;
}

Deno.serve(async (req) => {
  if (!(await codigoOk(req))) return json(403, { erro: "proibido" });
  let body: any = {}; try { body = await req.json(); } catch { /* */ }
  const r = await fetch(SB() + `/rest/v1/diostock_dados?select=dados,atualizado_em&user_id=eq.${DONO}`, { headers: H() });
  const rows = await r.json(); if (!Array.isArray(rows) || !rows[0]) return json(404, { erro: "sem dados" });
  const { dados, atualizado_em } = rows[0];
  if (body.modo !== "aplicar") return json(200, { stamp: atualizado_em, plano: reparar(structuredClone(dados), false) });
  if (!body.stamp || body.stamp !== atualizado_em) return json(409, { erro: "Os dados mudaram desde a leitura. Faça o ensaio de novo.", stamp: atualizado_em });
  const plano = reparar(dados, true);
  const novo = new Date().toISOString();
  const w = await fetch(SB() + `/rest/v1/diostock_dados?user_id=eq.${DONO}&atualizado_em=eq.${encodeURIComponent(atualizado_em)}`, {
    method: "PATCH", headers: { ...H(), Prefer: "return=representation" }, body: JSON.stringify({ dados, atualizado_em: novo }) });
  const wj = await w.json().catch(() => null);
  if (!w.ok || !Array.isArray(wj) || wj.length !== 1) return json(409, { erro: "Não gravou (os dados mudaram entretanto ou erro).", status: w.status });
  return json(200, { gravado: true, stamp: novo, plano });
});
