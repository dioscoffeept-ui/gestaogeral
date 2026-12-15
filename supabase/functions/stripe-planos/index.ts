// stripe-planos (Fase 2, 14/12/2026) — cria/confirma na Stripe os produtos, os 6 preços e os 6 links de pagamento
// dos planos do Dio'Stock, com metadados plano/periodo (o webhook usa-os para ativar a conta certa).
// Idempotente: procura primeiro pelos lookup_keys dos preços e pelos metadados dos links; só cria o que falta.
// Proteção: código de uso único em app_config (chave tmp_stripe_planos), cabeçalho x-ler.
// Só corre com chave live, a menos que o corpo peça {"ensaio_teste": true}. Só grava os links na app_config com {"gravar": true}.
const json = (s: number, b: unknown) => new Response(JSON.stringify(b, null, 2), { status: s, headers: { "Content-Type": "application/json" } });
function serviceKey(): string {
  const l = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (l) return l;
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || (Object.values(k)[0] as string) || ""; } catch { return ""; }
}
const SB = () => Deno.env.get("SUPABASE_URL") || "";
async function codigoOk(req: Request): Promise<boolean> {
  const dado = (req.headers.get("x-ler") || "").trim(); if (dado.length < 20) return false;
  const sk = serviceKey();
  const r = await fetch(SB() + "/rest/v1/app_config?select=valor&chave=eq.tmp_stripe_planos", { headers: { apikey: sk, Authorization: "Bearer " + sk } });
  const j = await r.json().catch(() => []);
  const v = String(Array.isArray(j) && j[0] ? j[0].valor : "").replace(/"/g, "").trim();
  return !!v && v === dado;
}

// preços finais decididos pelo dono (14/12/2026), em cêntimos, IVA incluído / sem IVA a acrescentar
const PLANOS = [
  { plano: "gratis", nome: "Dio’Stock Expresso", mes: 500, ano: 5000 },
  { plano: "cafe", nome: "Dio’Stock Café", mes: 1500, ano: 14900 },
  { plano: "pro", nome: "Dio’Stock PRO", mes: 3200, ano: 32000 },
];
const VOLTA = "https://diostock.pt/?stripe=ok";

Deno.serve(async (req) => {
  if (!(await codigoOk(req))) return json(403, { erro: "proibido" });
  let body: any = {}; try { body = await req.json(); } catch { /* */ }
  const key = Deno.env.get("STRIPE_SECRET_KEY") || "";
  const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  if (!key) return json(400, { erro: "Sem STRIPE_SECRET_KEY." });
  if (!live && !body.ensaio_teste && !body.verificar) return json(400, { erro: "A chave guardada não é live. Para um ensaio em modo de teste, envie {\"ensaio_teste\": true}." });

  const api = async (method: string, path: string, params?: Record<string, string>) => {
    const r = await fetch("https://api.stripe.com/v1/" + path, { method, headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
      body: params ? new URLSearchParams(params) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(path + ": " + (d?.error?.message || r.status));
    return d as any;
  };

  // {"verificar": true}: só leitura — conta, modo e webhooks. Nunca devolve chaves nem segredos.
  if (body.verificar) {
    const conta = await api("GET", "account");
    const bal = await api("GET", "balance");
    const wh = await api("GET", "webhook_endpoints?limit=100");
    return json(200, {
      chave_live: live, saldo_livemode: bal.livemode === true,
      conta: { id: conta.id, extrato: conta.settings?.payments?.statement_descriptor || null, site: conta.business_profile?.url || null,
        pais: conta.country, pagamentos_ativos: conta.charges_enabled === true, repasses_ativos: conta.payouts_enabled === true,
        dados_enviados: conta.details_submitted === true, pendentes: (conta.requirements?.currently_due || []).length, desativada: conta.requirements?.disabled_reason || null },
      webhooks: (wh.data || []).map((w: any) => ({ id: w.id, url: w.url, estado: w.status, livemode: w.livemode, eventos: w.enabled_events })),
    });
  }

  const feito: any[] = [];
  // links já existentes (por metadados)
  const links: any[] = [];
  let after = "";
  for (let i = 0; i < 10; i++) {
    const l = await api("GET", "payment_links?limit=100" + (after ? "&starting_after=" + after : ""));
    links.push(...l.data); if (!l.has_more) break; after = l.data[l.data.length - 1].id;
  }
  for (const p of PLANOS) {
    for (const periodo of ["mes", "ano"] as const) {
      const lk = `diostock_${p.plano}_${periodo}`;
      const valor = periodo === "mes" ? p.mes : p.ano;
      // preço (por lookup_key); se existir com outro valor, não mexe e avisa
      const ex = await api("GET", "prices?active=true&lookup_keys[]=" + lk);
      let price = ex.data[0];
      if (price && price.unit_amount !== valor) { feito.push({ chave: lk, erro: `já existe um preço ${lk} com ${price.unit_amount} cêntimos (esperado ${valor}); não mexi` }); continue; }
      if (!price) {
        // produto do plano (por metadados)
        const prods = await api("GET", "products/search?query=" + encodeURIComponent(`metadata['diostock_plano']:'${p.plano}' AND active:'true'`));
        let prod = prods.data[0];
        if (!prod) prod = await api("POST", "products", { name: p.nome, "metadata[diostock_plano]": p.plano });
        price = await api("POST", "prices", { product: prod.id, currency: "eur", unit_amount: String(valor), "recurring[interval]": periodo === "mes" ? "month" : "year",
          lookup_key: lk, tax_behavior: "inclusive", "metadata[plano]": p.plano, "metadata[periodo]": periodo });
      }
      let link = links.find((x) => x.active && x.metadata?.plano === p.plano && x.metadata?.periodo === periodo && x.livemode === live);
      if (!link) {
        link = await api("POST", "payment_links", { "line_items[0][price]": price.id, "line_items[0][quantity]": "1",
          "metadata[plano]": p.plano, "metadata[periodo]": periodo,
          "subscription_data[metadata][plano]": p.plano, "subscription_data[metadata][periodo]": periodo,
          "after_completion[type]": "redirect", "after_completion[redirect][url]": VOLTA,
          "billing_address_collection": "auto", "tax_id_collection[enabled]": "true" });
      }
      feito.push({ chave: `${p.plano}_${periodo}`, valor_cent: valor, preco_stripe_cent: price.unit_amount, intervalo: price.recurring?.interval, moeda: price.currency, price: price.id, link: link.url, link_livemode: link.livemode, link_metadados: link.metadata, live });
    }
  }
  let gravado = false;
  if (body.gravar && live && feito.length === 6 && feito.every((f) => f.link && !/\/test_/.test(f.link) && !f.erro)) {
    const sk = serviceKey();
    for (const f of feito) {
      await fetch(SB() + "/rest/v1/app_config?on_conflict=chave", { method: "POST",
        headers: { apikey: sk, Authorization: "Bearer " + sk, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ chave: "link_" + f.chave, valor: f.link }) });
    }
    gravado = true;
  }
  return json(200, { live, gravado, planos: feito });
});
