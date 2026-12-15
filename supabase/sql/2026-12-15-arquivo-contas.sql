-- 15/12/2026 · Arquivar contas paradas (reversível) e mostrar Balcão/POS pelos campos certos no /gestor/.
-- Arquivar NÃO apaga nada nem corta o login: só marca a conta, para sair das listas e contagens de clientes ativos.
alter table public.empresas add column if not exists arquivada_em timestamptz;
alter table public.empresas add column if not exists arquivada_motivo text;
comment on column public.empresas.arquivada_em is 'Arquivada no /gestor/ (fora das listas e contagens de ativos). Não afeta login, plano, dados nem acessos. Desarquivar = null.';

create or replace function public.admin_arquivar(p_user uuid, p_arquivar boolean, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r public.empresas;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  update public.empresas
     set arquivada_em = case when p_arquivar then coalesce(arquivada_em, now()) else null end,
         arquivada_motivo = case when p_arquivar then nullif(trim(coalesce(p_motivo, '')), '') else null end
   where user_id = p_user returning * into r;
  if r.user_id is null then raise exception 'conta não encontrada'; end if;
  return jsonb_build_object('user_id', r.user_id, 'nome', r.nome, 'arquivada_em', r.arquivada_em);
end $$;
revoke all on function public.admin_arquivar(uuid, boolean, text) from public, anon;
grant execute on function public.admin_arquivar(uuid, boolean, text) to authenticated;

create or replace function public.admin_painel()
 returns jsonb language plpgsql security definer set search_path to 'public', 'auth' as $function$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Sem acesso de gestor'; end if;
  select jsonb_build_object(
    'agora', now(),
    'empresas', coalesce((select jsonb_agg(to_jsonb(x) order by x.vendas_30d desc nulls last, x.criado_em desc) from (
      select e.user_id, e.nome, e.plano, e.plano_valido_ate, e.criado_em, e.bloqueado, e.bloqueio_msg, e.nota_admin, e.iva_isento, e.sumup_ok, e.balcao,
             e.balcao_ativo, e.pos_ativo, e.arquivada_em, e.arquivada_motivo,
             e.stripe_subscription is not null as stripe_sub,
             u.email, u.last_sign_in_at,
             (select count(*) from public.membros m where m.dono_id = e.user_id) as membros,
             jsonb_array_length(case when jsonb_typeof(d.dados->'recipes') = 'array' then d.dados->'recipes' else '[]'::jsonb end) as fichas,
             jsonb_array_length(case when jsonb_typeof(d.dados->'inventory') = 'array' then d.dados->'inventory' else '[]'::jsonb end) as insumos,
             d.atualizado_em as dados_em,
             v.vendas_30d, v.pedidos_30d, v.vendas_7d, v.ultimo_pedido,
             (select coalesce(sum(p.valor_cent), 0) from public.pagamentos p where p.dono_id = e.user_id) as pago_total_cent,
             (select max(p.criado_em) from public.pagamentos p where p.dono_id = e.user_id) as ultimo_pagamento,
             (select count(*) from public.mensagens_suporte s where s.dono_id = e.user_id and s.estado = 'nova') as mensagens_novas,
             (select count(*) from public.cancelamentos c where c.dono_id = e.user_id) as cancelamentos
      from public.empresas e
      left join auth.users u on u.id = e.user_id
      left join public.diostock_dados d on d.user_id = e.user_id
      left join lateral (
        select round(sum((o->>'total')::numeric) filter (where (o->>'at')::timestamptz >= now() - interval '30 days'), 2) as vendas_30d,
               count(*) filter (where (o->>'at')::timestamptz >= now() - interval '30 days') as pedidos_30d,
               round(sum((o->>'total')::numeric) filter (where (o->>'at')::timestamptz >= now() - interval '7 days'), 2) as vendas_7d,
               max((o->>'at')::timestamptz) as ultimo_pedido
        from jsonb_array_elements(case when jsonb_typeof(d.dados->'orders') = 'array' then d.dados->'orders' else '[]'::jsonb end) o
        where o ? 'at' and o ? 'total' and coalesce((o->>'treino')::boolean, false) = false
      ) v on true
    ) x), '[]'::jsonb),
    'mensagens', coalesce((select jsonb_agg(to_jsonb(s) order by s.criado_em desc) from (select * from public.mensagens_suporte order by criado_em desc limit 200) s), '[]'::jsonb),
    'cancelamentos', coalesce((select jsonb_agg(to_jsonb(c) order by c.criado_em desc) from (select * from public.cancelamentos order by criado_em desc limit 200) c), '[]'::jsonb),
    'pagamentos', coalesce((select jsonb_agg(to_jsonb(p) order by p.criado_em desc) from (select p.*, e.nome as empresa from public.pagamentos p left join public.empresas e on e.user_id = p.dono_id order by p.criado_em desc limit 200) p), '[]'::jsonb)
  ) into r;
  return r;
end $function$;
