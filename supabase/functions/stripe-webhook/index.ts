import { createClient } from "npm:@supabase/supabase-js@2";

// Recebe os avisos do Stripe e ativa/renova o plano da empresa no Dio'Stock.
// Eventos usados: checkout.session.completed, checkout.session.async_payment_succeeded, invoice.paid
// v16 (Fase 2, 14/12/2026):
//  - o plano vem primeiro dos metadados (plano/periodo) postos nos links e nas subscrições; o valor pago só serve de recurso
//  - modo separado: com chave live, eventos de teste ficam registados mas nunca ativam planos (e vice-versa)
//  - pagar desliga o "teste" da conta
//  - com chave de teste, só as contas em app_config.stripe_teste_contas podem ativar planos
// v17 (15/12/2026):
//  - contas parceiras/internas (app_config.stripe_contas_protegidas) nunca mudam de plano por associação pelo e-mail:
//    o pagamento fica registado "para rever" e a conta fica igual (plano, data, avisos)
//  - ensaio sem gravar: cabeçalho x-simular com o código de uso único (app_config.tmp_stripe_planos) devolve a decisão
//    e não escreve nada; sem esse código, a assinatura continua obrigatória

const enc = new TextEncoder();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return keys.default || (Object.values(keys)[0] as string) || "";
  } catch { return ""; }
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function verify(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i), p.slice(i + 1)]; }));
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - t) > 600) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${payload}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => timingSafeEqual(s, hex));
}

const isUuid = (s?: string | null) => !!s && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const PLANOS = ["gratis", "cafe", "pro"], PERIODOS = ["mes", "ano"];
const chaveDe = (m: any) => (m && PLANOS.includes(m.plano) && PERIODOS.includes(m.periodo)) ? `${m.plano}_${m.periodo}` : null;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { erro: "Método não permitido" });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return json(500, { erro: "Falta o segredo STRIPE_WEBHOOK_SECRET nas Edge Functions." });

  const payload = await req.text();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });
  const simCod = (req.headers.get("x-simular") || "").trim();
  let simular = false;
  if (simCod) {
    const { data: c } = await db.from("app_config").select("valor").eq("chave", "tmp_stripe_planos").maybeSingle();
    const v = String(c?.valor || "").replace(/"/g, "").trim();
    if (simCod.length < 20 || !v || !timingSafeEqual(v, simCod)) return json(400, { erro: "Assinatura inválida" });
    simular = true;
  } else {
    const sig = req.headers.get("stripe-signature") || "";
    if (!(await verify(payload, sig, secret))) return json(400, { erro: "Assinatura inválida" });
  }

  const event = JSON.parse(payload);
  // em ensaio nada é escrito: devolve o que faria
  const registar = async (linha: Record<string, unknown>) => { if (!simular) await db.from("pagamentos").insert(linha); };

  const { data: done } = await db.from("pagamentos").select("id").eq("id", event.id).maybeSingle();
  if (done) return json(200, { ok: true, repetido: true, simular });

  // modo: a chave do servidor decide se estamos em live ou em teste
  const chaveLive = (Deno.env.get("STRIPE_SECRET_KEY") || "").startsWith("sk_live_") || (Deno.env.get("STRIPE_SECRET_KEY") || "").startsWith("rk_live_");
  const eventoLive = event.livemode === true;
  const marca = eventoLive ? "" : " [teste]";

  const { data: cfg } = await db.from("app_config").select("valor").eq("chave", "stripe_valores").maybeSingle();
  let valores: Record<string, string> = {};
  try { valores = typeof cfg?.valor === "string" ? JSON.parse(cfg.valor) : (cfg?.valor || {}); } catch { /* */ }

  const obj = event.data?.object || {};
  let dono: string | null = null, valorCent = 0, ate: Date | null = null, email = "";
  let customer: string | null = null, subscription: string | null = null, chave: string | null = null;
  let via = "";

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (event.type === "checkout.session.completed" && obj.payment_status !== "paid") return json(200, { ok: true, pendente: true });
    valorCent = obj.amount_total || 0;
    email = obj.customer_details?.email || obj.customer_email || "";
    customer = obj.customer || null;
    subscription = obj.subscription || null;
    dono = isUuid(obj.client_reference_id) ? obj.client_reference_id : null;
    if (dono) via = "referencia";
    chave = chaveDe(obj.metadata);
  } else if (event.type === "invoice.paid") {
    valorCent = obj.amount_paid || 0;
    email = obj.customer_email || "";
    customer = obj.customer || null;
    subscription = obj.subscription || obj.parent?.subscription_details?.subscription || null;
    chave = chaveDe(obj.parent?.subscription_details?.metadata) || chaveDe(obj.subscription_details?.metadata)
      || chaveDe((obj.lines?.data || []).map((l: any) => l.metadata).find((m: any) => chaveDe(m)));
    const ends = (obj.lines?.data || []).map((l: any) => l.period?.end || 0);
    if (ends.length) ate = new Date(Math.max(...ends) * 1000);
    if (subscription) {
      const { data } = await db.from("empresas").select("user_id").eq("stripe_subscription", subscription).maybeSingle();
      dono = data?.user_id || null;
      if (dono) via = "subscricao";
    }
    if (!dono && customer) {
      const { data } = await db.from("empresas").select("user_id").eq("stripe_customer", customer).maybeSingle();
      dono = data?.user_id || null;
      if (dono) via = "cliente";
    }
    if (valorCent === 0) return json(200, { ok: true, ignorado: "fatura a zero" });
  } else {
    return json(200, { ok: true, ignorado: event.type });
  }

  // evento de outro modo: fica registado, não mexe em planos
  if (eventoLive !== chaveLive) {
    await registar({ id: event.id, dono_id: null, tipo: event.type + marca + " (outro modo, ignorado)", valor_cent: valorCent, email });
    return json(200, { ok: true, ignorado: "modo diferente da chave do servidor", simular });
  }

  if (!dono && email) {
    const { data } = await db.rpc("conta_por_email", { mail: email });
    dono = (data as string) || null;
    if (dono) via = "email";
  }
  if (!chave) chave = valores[String(valorCent)] || null;   // recurso: valor pago

  // em modo de teste, só as contas de demonstração autorizadas (app_config.stripe_teste_contas) podem ativar planos:
  // um cartão de teste nunca dá um plano a uma conta real
  if (!chaveLive && dono) {
    const { data: tc } = await db.from("app_config").select("valor").eq("chave", "stripe_teste_contas").maybeSingle();
    const autorizadas = String(tc?.valor || "").replace(/["\[\]\s]/g, "").split(",").filter(Boolean);
    if (!autorizadas.includes(dono)) {
      await registar({ id: event.id, dono_id: null, tipo: event.type + marca + " (conta não autorizada para testes, ignorado)", valor_cent: valorCent, email });
      return json(200, { ok: true, ignorado: "pagamento de teste numa conta que não é de demonstração", simular });
    }
  }
  // contas parceiras/internas: nunca mudam de plano por associação pelo e-mail (só com a referência da própria conta,
  // ou pela subscrição/cliente que já é dela). Fica registado para revisão manual.
  if (dono && via === "email") {
    const { data: pc } = await db.from("app_config").select("valor").eq("chave", "stripe_contas_protegidas").maybeSingle();
    const protegidas = String(pc?.valor || "").replace(/["\[\]\s]/g, "").split(",").filter(Boolean);
    if (protegidas.includes(dono)) {
      await registar({ id: event.id, dono_id: null, tipo: event.type + marca + " (rever: e-mail de conta parceira/interna, plano não mudado)", valor_cent: valorCent, email });
      return json(200, { ok: true, rever: "conta protegida associada só pelo e-mail; plano não mudado", simular });
    }
  }
  if (!dono || !chave) {
    await registar({ id: event.id, dono_id: dono, tipo: event.type + marca + " (por associar)", valor_cent: valorCent, email });
    return json(200, { ok: true, aviso: !dono ? "empresa não encontrada" : "plano não identificado", simular });
  }

  const [plano, periodo] = chave.split("_");
  if (!ate) {
    ate = new Date();
    if (periodo === "ano") ate.setFullYear(ate.getFullYear() + 1); else ate.setMonth(ate.getMonth() + 1);
  }
  ate.setDate(ate.getDate() + 3); // 3 dias de margem para a renovação

  const upd: Record<string, unknown> = { plano, plano_valido_ate: ymd(ate), teste: false };
  if (customer) upd.stripe_customer = customer;
  if (subscription) upd.stripe_subscription = subscription;
  if (simular) return json(200, { ok: true, simular, mudaria: { conta: dono, via, plano, valido_ate: ymd(ate) } });
  const { error } = await db.from("empresas").update(upd).eq("user_id", dono);
  if (error) return json(500, { erro: error.message });

  await db.from("pagamentos").insert({ id: event.id, dono_id: dono, tipo: event.type + marca, plano, periodo, valor_cent: valorCent, email, valido_ate: ymd(ate) });
  return json(200, { ok: true, plano, valido_ate: ymd(ate) });
});
