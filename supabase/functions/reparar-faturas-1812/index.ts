// reparar-faturas-1812: DESATIVADA a 30/12/2026 (auditoria de segurança). Foi uma reparação única de 18/12/2026, já feita.
// Não lê nem grava nada. Pode ser apagada no painel do Supabase (Edge Functions → reparar-faturas-1812 → Delete).
Deno.serve(() => new Response(JSON.stringify({ erro: "Função desativada." }), { status: 410, headers: { "Content-Type": "application/json" } }));
