import { createClient } from "npm:@supabase/supabase-js@2";

// site-pedido (Fase 3.1, 14/12/2026): pedidos de orçamento dos sites (primeiro: DF Remodelações).
//   acao "iniciar"  : valida o pedido e os ficheiros, cria a referência e devolve endereços de envio temporários
//                     para o bucket PRIVADO "pedidos" (pasta <site>/<ref>/).
//   acao "concluir" : grava os dados e o consentimento, confirma os ficheiros que chegaram e avisa o site por e-mail
//                     (só se site_sites.aviso_email estiver preenchido e houver remetente configurado).
// Só responde "ok" depois de gravar. Anti-spam: campo-armadilha, limite por origem e por site, tamanho e tipo dos ficheiros.
// Segredos: RESEND_API_KEY (já existe), AVISOS_EMAIL_FROM (ex.: "DF Remodelações via Dio'Stock <avisos@diostock.pt>").

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const env = (k: string) => (Deno.env.get(k) || "").trim();
function serviceKey(): string {
  const l = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); if (l) return l;
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || (Object.values(k)[0] as string) || ""; } catch { return ""; }
}
const t = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const MAX_FICH = 10, MAX_BYTES = 50 * 1024 * 1024;
const TIPOS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
const PERMITIDOS = new Set(Object.values(TIPOS));
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ficheiro";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { erro: "Método não permitido." });
  let b: any = {}; try { b = await req.json(); } catch { return json(400, { erro: "Pedido inválido." }); }
  const admin = createClient(env("SUPABASE_URL"), serviceKey(), { auth: { persistSession: false } });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "?";
  const origem = await sha(ip + "|" + new Date().toISOString().slice(0, 10) + "|site-pedido");
  const acao = String(b.acao || "");

  if (acao === "iniciar") {
    if (t(b.hp, 200)) return json(400, { erro: "Pedido inválido." });            // campo-armadilha preenchido = robô
    const siteSlug = t(b.site, 40);
    const { data: s } = await admin.from("site_sites").select("slug, nome, pedidos_ativo").eq("slug", siteSlug).maybeSingle();
    if (!s || !s.pedidos_ativo) return json(404, { erro: "Este site não recebe pedidos por aqui. Use o telefone ou o WhatsApp." });
    const hora = new Date(Date.now() - 3600e3).toISOString();
    const { count: daOrigem } = await admin.from("site_pedidos").select("id", { count: "exact", head: true }).eq("origem_hash", origem).gte("criado_em", hora);
    const { count: doSite } = await admin.from("site_pedidos").select("id", { count: "exact", head: true }).eq("site_slug", siteSlug).gte("criado_em", hora);
    if ((daOrigem || 0) >= 5 || (doSite || 0) >= 60) return json(429, { erro: "Recebemos muitos pedidos seguidos. Tente daqui a uns minutos ou use o WhatsApp." });
    const fs = Array.isArray(b.ficheiros) ? b.ficheiros : [];
    if (fs.length > MAX_FICH) return json(400, { erro: `Pode juntar até ${MAX_FICH} ficheiros.` });
    const plano: any[] = [];
    for (const [i, f] of fs.entries()) {
      const nome = t(f?.nome, 120), ext = (nome.split(".").pop() || "").toLowerCase();
      const tipo = PERMITIDOS.has(String(f?.tipo)) ? String(f.tipo) : (TIPOS[ext] || "");
      const tam = Number(f?.tamanho) || 0;
      if (!tipo) return json(400, { erro: `${nome || "Um ficheiro"}: só aceitamos fotos (JPG, PNG, HEIC) e vídeos (MP4, MOV).` });
      if (tam <= 0 || tam > MAX_BYTES) return json(400, { erro: `${nome}: cada ficheiro pode ter até 50 MB.` });
      plano.push({ i, nome, tipo, tamanho: tam, ext: Object.keys(TIPOS).includes(ext) ? ext : (tipo.split("/")[1] === "quicktime" ? "mov" : tipo.split("/")[1]) });
    }
    // limpa tentativas abandonadas com mais de 1 dia
    await admin.from("site_pedidos").delete().eq("estado", "a_enviar").lt("criado_em", new Date(Date.now() - 864e5).toISOString());
    const ab = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", rnd = crypto.getRandomValues(new Uint8Array(4));
    const ref = siteSlug.toUpperCase().slice(0, 3) + "-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" + Array.from(rnd, (x) => ab[x % ab.length]).join("");
    const envios: any[] = [];
    for (const p of plano) {
      const caminho = `${siteSlug}/${ref}/${p.i + 1}-${slug(p.nome.replace(/\.[^.]+$/, ""))}.${p.ext}`;
      const u = await admin.storage.from("pedidos").createSignedUploadUrl(caminho);
      if (u.error) return json(500, { erro: "Não foi possível preparar o envio dos ficheiros. Tente de novo." });
      const e: any = { i: p.i, caminho, url: u.data.signedUrl, tipo: p.tipo };
      if (p.tipo.startsWith("video/")) {
        const pv = await admin.storage.from("pedidos").createSignedUploadUrl(caminho.replace(/\.[^.]+$/, "-capa.jpg"));
        if (!pv.error) e.previewUrl = pv.data.signedUrl;
      }
      envios.push(e);
    }
    const ins = await admin.from("site_pedidos").insert({ site_slug: siteSlug, ref, estado: "a_enviar", origem_hash: origem, ficheiros: plano.map((p) => ({ nome: p.nome, tipo: p.tipo, tamanho: p.tamanho })) });
    if (ins.error) return json(500, { erro: "Não foi possível registar o pedido. Tente de novo." });
    return json(200, { ref, envios });
  }

  if (acao === "concluir") {
    const ref = t(b.ref, 30);
    const { data: p } = await admin.from("site_pedidos").select("*").eq("ref", ref).maybeSingle();
    if (!p || p.estado !== "a_enviar" || p.origem_hash !== origem || Date.now() - new Date(p.criado_em).getTime() > 2 * 3600e3)
      return json(400, { erro: "O pedido expirou. Volte a carregar em Enviar." });
    const d = {
      servicos: t(b.servicos, 300), imovel: t(b.imovel, 60), area: t(b.area, 60), prazo: t(b.prazo, 60), descricao: t(b.descricao, 3000),
      nome: t(b.nome, 80), telemovel: t(b.telemovel, 25), email: t(b.email, 120).toLowerCase(), localidade: t(b.localidade, 80), contacto: t(b.contacto, 60),
      consentimento_texto: t(b.consentimento_texto, 400),
    };
    if (!b.consentimento) return json(400, { erro: "Confirme a autorização para tratarmos o pedido." });
    if (!d.servicos) return json(400, { erro: "Escolha pelo menos um tipo de trabalho." });
    if (d.nome.length < 2) return json(400, { erro: "Indique o seu nome." });
    if (d.telemovel.replace(/\D/g, "").length < 9) return json(400, { erro: "Indique um telemóvel válido." });
    if (d.localidade.length < 2) return json(400, { erro: "Indique a localidade da obra." });
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return json(400, { erro: "O email não parece válido." });
    // ficheiros que chegaram de facto ao bucket
    const { data: lista } = await admin.storage.from("pedidos").list(`${p.site_slug}/${ref}`, { limit: 100 });
    const chegaram = (lista || []).filter((o: any) => !/-capa\.jpg$/.test(o.name)).map((o: any) => ({
      caminho: `${p.site_slug}/${ref}/${o.name}`, tamanho: o.metadata?.size || 0, tipo: o.metadata?.mimetype || "",
      capa: (lista || []).some((c: any) => c.name === o.name.replace(/\.[^.]+$/, "-capa.jpg")) ? `${p.site_slug}/${ref}/${o.name.replace(/\.[^.]+$/, "-capa.jpg")}` : null,
    }));
    const pedidos = (p.ficheiros || []).length;
    const up = await admin.from("site_pedidos").update({ dados: d, ficheiros: chegaram, estado: "novo", consentimento_em: new Date().toISOString(), atualizado_em: new Date().toISOString() })
      .eq("id", p.id).eq("estado", "a_enviar").select("id").maybeSingle();
    if (up.error || !up.data) return json(500, { erro: "Não foi possível gravar o pedido. Tente de novo." });

    // aviso por e-mail (só com destino confirmado)
    const { data: s } = await admin.from("site_sites").select("nome, url, aviso_email").eq("slug", p.site_slug).maybeSingle();
    let avisado = false; const avisos: Record<string, unknown> = {};
    if (s?.aviso_email && env("RESEND_API_KEY") && env("AVISOS_EMAIL_FROM")) {
      const links: string[] = [];
      for (const f of chegaram) {
        const u = await admin.storage.from("pedidos").createSignedUrl(f.caminho, 7 * 86400);
        if (u.data?.signedUrl) links.push(`<li><a href="${esc(u.data.signedUrl)}">${esc(f.caminho.split("/").pop())}</a> (${(f.tamanho / 1048576).toFixed(1).replace(".", ",")} MB)</li>`);
      }
      const linhas = [["Serviços", d.servicos], ["Imóvel", `${d.imovel} · ${d.area}`], ["Prazo", d.prazo], ["Descrição", d.descricao || "—"], ["Nome", d.nome], ["Telemóvel", d.telemovel], ["Email", d.email || "—"], ["Localidade", d.localidade], ["Contactar", d.contacto]]
        .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">${k}</td><td style="padding:4px 0">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("");
      const html = `<div style="font-family:Arial,sans-serif;max-width:600px;color:#111"><h2 style="margin:0 0 4px">Novo pedido de orçamento ${esc(ref)}</h2>
        <p style="margin:0 0 14px;color:#555">Recebido pelo site ${esc(s.url || s.nome)}</p><table style="border-collapse:collapse">${linhas}</table>
        <h3 style="margin:18px 0 6px">Fotos e vídeos (${chegaram.length}${pedidos > chegaram.length ? ` de ${pedidos}; ${pedidos - chegaram.length} não chegaram` : ""})</h3>
        ${links.length ? `<ul>${links.join("")}</ul><p style="color:#666;font-size:13px">Os links abrem durante 7 dias. Depois, veja o pedido em <a href="https://diostock.pt/gestao/?site=${esc(p.site_slug)}">Pedidos recebidos</a>.</p>` : "<p>Sem anexos.</p>"}
        <p><a href="https://diostock.pt/gestao/?site=${esc(p.site_slug)}">Abrir na área de gestão</a></p></div>`;
      try {
        const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
          body: JSON.stringify({ from: env("AVISOS_EMAIL_FROM"), to: [s.aviso_email], subject: `Novo pedido de orçamento ${ref} · ${d.nome}`, html, reply_to: d.email || undefined }) });
        avisos.email = { status: r.status, resp: (await r.text()).slice(0, 200) }; avisado = r.ok;
      } catch (e) { avisos.email = { erro: String(e).slice(0, 200) }; }
      await admin.from("site_pedidos").update({ avisos, avisado_em: avisado ? new Date().toISOString() : null }).eq("id", p.id);
    }
    return json(200, { ok: true, ref, anexos: chegaram.length, anexos_pedidos: pedidos, avisado });
  }
  return json(400, { erro: "Ação desconhecida." });
});
