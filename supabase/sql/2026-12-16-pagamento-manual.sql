-- 16/12/2026 · Pagamento manual dos planos por MB WAY ou transferência (sem plataformas, sem comissões).
-- O cliente cria um pedido com referência única; o dono confirma no /gestor/ e só aí o plano é ativado.
-- Os dados de pagamento (MB WAY, IBAN, titular) ficam numa tabela privada: só o admin os lê e grava,
-- e só uma conta com sessão iniciada os recebe, dentro da resposta ao seu próprio pedido.

-- 1) dados de pagamento (uma só linha, privada)
create table if not exists public.pagamento_config (
  id int primary key default 1 check (id = 1),
  mbway text, iban text, titular text, instrucoes text,
  protegidas uuid[] not null default '{}',          -- contas parceiras/internas: nunca mudam de plano por aqui
  atualizado_em timestamptz, atualizado_por text
);
alter table public.pagamento_config enable row level security;
revoke all on public.pagamento_config from anon, authenticated;
insert into public.pagamento_config (id, protegidas) values (1, array[
  'b839e2c2-70ed-40e5-85a2-4b9928aa977b',  -- BBrunch (parceira)
  '687cf1fd-3ec1-4256-9a0c-bf59bca1fe80',  -- Beach Pizza Cascais (parceira)
  '964ced76-3422-4089-8ea1-4b4011f10613',  -- Dio's Coffee (interna)
  '6339a575-bd31-4b04-a793-cd55c739193a'   -- Dio'Stock (interna)
]::uuid[]) on conflict (id) do nothing;

-- 2) pedidos de plano
create table if not exists public.pedidos_plano (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null references public.empresas(user_id),
  plano text not null check (plano in ('gratis', 'cafe', 'pro')),
  periodo text not null check (periodo in ('mes', 'ano')),
  valor_cent int not null check (valor_cent > 0),
  referencia text not null unique,
  estado text not null default 'pendente' check (estado in ('pendente', 'cliente_pagou', 'confirmado', 'rejeitado', 'cancelado')),
  criado_em timestamptz not null default now(),
  criado_por text,
  cliente_pagou_em timestamptz,
  decidido_em timestamptz, decidido_por text, motivo text,
  valido_de date, valido_ate date
);
create index if not exists pedidos_plano_dono on public.pedidos_plano (dono_id, criado_em desc);
create index if not exists pedidos_plano_estado on public.pedidos_plano (estado, criado_em desc);
alter table public.pedidos_plano enable row level security;
revoke all on public.pedidos_plano from anon, authenticated;
grant select on public.pedidos_plano to authenticated;
drop policy if exists "dono ve os seus pedidos de plano" on public.pedidos_plano;
create policy "dono ve os seus pedidos de plano" on public.pedidos_plano for select to authenticated
  using (dono_id = (select auth.uid()) or public.is_admin());

-- preço oficial (cêntimos): Expresso 5/50, Café 15/149, PRO 32/320 — preços finais, sem IVA a acrescentar
create or replace function public.pag_preco(p_plano text, p_periodo text) returns int language sql immutable as $$
  select case p_plano || '_' || p_periodo
    when 'gratis_mes' then 500 when 'gratis_ano' then 5000
    when 'cafe_mes' then 1500 when 'cafe_ano' then 14900
    when 'pro_mes' then 3200 when 'pro_ano' then 32000 end
$$;

-- 3) cliente: criar (ou reaproveitar) um pedido e receber os dados para pagar
create or replace function public.pag_pedido_criar(p_plano text, p_periodo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  u uuid := auth.uid(); v int := public.pag_preco(p_plano, p_periodo);
  c public.pagamento_config; p public.pedidos_plano; ref text; abertos int;
begin
  if u is null then raise exception 'Inicie sessão para escolher um plano.'; end if;
  if not exists (select 1 from public.empresas where user_id = u) then raise exception 'Só o responsável da conta pode escolher o plano.'; end if;
  if v is null then raise exception 'Plano inválido.'; end if;
  select * into c from public.pagamento_config where id = 1;
  if c is null or coalesce(trim(c.mbway), '') = '' and coalesce(trim(c.iban), '') = '' then
    return jsonb_build_object('configurado', false);
  end if;
  -- reaproveita um pedido em aberto igual (não cria referências a mais)
  select * into p from public.pedidos_plano where dono_id = u and plano = p_plano and periodo = p_periodo
    and estado in ('pendente', 'cliente_pagou') and criado_em > now() - interval '30 days' order by criado_em desc limit 1;
  if p.id is null then
    select count(*) into abertos from public.pedidos_plano where dono_id = u and estado in ('pendente', 'cliente_pagou');
    if abertos >= 5 then raise exception 'Já tem vários pedidos em aberto. Escreva-nos para geral@diostock.pt.'; end if;
    loop
      -- referência curta: DS + 6 caracteres sem 0/1 (não se confundem com O/I)
      ref := 'DS' || upper(substr(translate(md5(gen_random_uuid()::text || clock_timestamp()::text), '01', ''), 1, 6));
      exit when length(ref) = 8 and not exists (select 1 from public.pedidos_plano where referencia = ref);
    end loop;
    insert into public.pedidos_plano (dono_id, plano, periodo, valor_cent, referencia, criado_por)
      values (u, p_plano, p_periodo, v, ref, auth.jwt() ->> 'email') returning * into p;
  end if;
  return jsonb_build_object('configurado', true, 'id', p.id, 'referencia', p.referencia, 'estado', p.estado,
    'plano', p.plano, 'periodo', p.periodo, 'valor_cent', p.valor_cent,
    'mbway', nullif(trim(c.mbway), ''), 'iban', nullif(trim(c.iban), ''), 'titular', nullif(trim(c.titular), ''), 'instrucoes', nullif(trim(c.instrucoes), ''));
end $$;

-- cliente: "já paguei" (não ativa nada; só avisa o gestor)
create or replace function public.pag_pedido_paguei(p_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p public.pedidos_plano;
begin
  update public.pedidos_plano set estado = 'cliente_pagou', cliente_pagou_em = now()
   where id = p_id and dono_id = auth.uid() and estado = 'pendente' returning * into p;
  if p.id is null then
    select * into p from public.pedidos_plano where id = p_id and dono_id = auth.uid();
    if p.id is null then raise exception 'Pedido não encontrado.'; end if;
  end if;
  return jsonb_build_object('estado', p.estado, 'referencia', p.referencia);
end $$;

-- cliente: desistir de um pedido em aberto
create or replace function public.pag_pedido_cancelar(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.pedidos_plano set estado = 'cancelado', decidido_em = now(), decidido_por = auth.jwt() ->> 'email', motivo = 'cancelado pelo cliente'
   where id = p_id and dono_id = auth.uid() and estado in ('pendente', 'cliente_pagou');
end $$;

-- 4) admin: dados de pagamento
create or replace function public.admin_pag_config_ler()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c public.pagamento_config;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  select * into c from public.pagamento_config where id = 1;
  return jsonb_build_object('mbway', c.mbway, 'iban', c.iban, 'titular', c.titular, 'instrucoes', c.instrucoes,
    'atualizado_em', c.atualizado_em, 'atualizado_por', c.atualizado_por, 'protegidas', c.protegidas);
end $$;

create or replace function public.admin_pag_config_gravar(p_mbway text, p_iban text, p_titular text, p_instrucoes text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare ib text := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
        mb text := regexp_replace(coalesce(p_mbway, ''), '[\s.-]', '', 'g');
        r text; n numeric; i int; dig text := '';
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  if mb <> '' and mb !~ '^(\+351|00351)?9[1236][0-9]{7}$' then raise exception 'O número MB WAY não parece um telemóvel português (9 dígitos, começa por 91, 92, 93 ou 96).'; end if;
  if ib <> '' then
    if ib !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$' then raise exception 'O IBAN não tem o formato certo.'; end if;
    if left(ib, 2) = 'PT' and length(ib) <> 25 then raise exception 'Um IBAN português tem 25 caracteres (PT50 + 21 dígitos).'; end if;
    -- dígitos de controlo (ISO 13616, mod 97)
    r := substr(ib, 5) || left(ib, 4);
    for i in 1 .. length(r) loop
      dig := dig || case when substr(r, i, 1) ~ '[0-9]' then substr(r, i, 1) else (ascii(substr(r, i, 1)) - 55)::text end;
    end loop;
    if (dig::numeric % 97) <> 1 then raise exception 'Os dígitos de controlo do IBAN não batem certo. Confirme o IBAN.'; end if;
  end if;
  update public.pagamento_config set mbway = nullif(mb, ''), iban = nullif(ib, ''), titular = nullif(trim(coalesce(p_titular, '')), ''),
    instrucoes = nullif(trim(coalesce(p_instrucoes, '')), ''), atualizado_em = now(), atualizado_por = auth.jwt() ->> 'email' where id = 1;
  return jsonb_build_object('ok', true, 'iban_ok', ib <> '', 'mbway_ok', mb <> '');
end $$;

-- 5) admin: lista de pedidos
create or replace function public.admin_pag_pedidos(p_dias int default 120)
returns jsonb language plpgsql security definer set search_path to 'public', 'auth' as $$
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.ordem, x.criado_em desc) from (
    select p.*, e.nome as empresa, u.email as email_conta, e.plano as plano_atual, e.plano_valido_ate as valido_atual,
           (p.dono_id = any (c.protegidas)) as protegida,
           case p.estado when 'cliente_pagou' then 0 when 'pendente' then 1 else 2 end as ordem
      from public.pedidos_plano p
      join public.empresas e on e.user_id = p.dono_id
      left join auth.users u on u.id = p.dono_id
      cross join public.pagamento_config c
     where c.id = 1 and (p.estado in ('pendente', 'cliente_pagou') or p.criado_em > now() - make_interval(days => greatest(1, p_dias)))
  ) x), '[]'::jsonb);
end $$;

-- 6) admin: confirmar pagamento e ativar (só uma vez por referência; valor tem de bater certo)
create or replace function public.admin_pag_confirmar(p_id uuid, p_valor_cent int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p public.pedidos_plano; e public.empresas; c public.pagamento_config; base date; ate date; quem text := auth.jwt() ->> 'email';
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  select * into p from public.pedidos_plano where id = p_id for update;
  if p.id is null then raise exception 'Pedido não encontrado.'; end if;
  if p.estado not in ('pendente', 'cliente_pagou') then raise exception 'Este pedido já está %: não dá para confirmar de novo.', p.estado; end if;
  if p_valor_cent is distinct from p.valor_cent then raise exception 'O valor confirmado não bate com o pedido.'; end if;
  if p.valor_cent is distinct from public.pag_preco(p.plano, p.periodo) then raise exception 'O valor do pedido não bate com o preço do plano.'; end if;
  select * into c from public.pagamento_config where id = 1;
  if p.dono_id = any (c.protegidas) then raise exception 'Conta parceira/interna: o plano não muda por pagamentos. Rejeite o pedido se não for para usar.'; end if;
  select * into e from public.empresas where user_id = p.dono_id for update;
  -- renovação antecipada: soma ao período pago ainda válido; teste ou plano já acabado: conta a partir de hoje
  base := case when e.plano_valido_ate is not null and e.plano_valido_ate >= current_date and not coalesce(e.teste, false) then e.plano_valido_ate else current_date end;
  ate := (base + case when p.periodo = 'ano' then interval '1 year' else interval '1 month' end)::date;
  update public.empresas set plano = p.plano, plano_valido_ate = ate, teste = false where user_id = p.dono_id;
  update public.pedidos_plano set estado = 'confirmado', decidido_em = now(), decidido_por = quem, valido_de = base, valido_ate = ate where id = p.id;
  insert into public.pagamentos (id, dono_id, tipo, plano, periodo, valor_cent, email, valido_ate)
    values ('manual_' || p.referencia, p.dono_id, 'MB WAY/transferência (confirmado à mão por ' || coalesce(quem, '?') || ')', p.plano, p.periodo, p.valor_cent, p.criado_por, ate);
  return jsonb_build_object('ok', true, 'empresa', e.nome, 'plano', p.plano, 'periodo', p.periodo, 'valido_de', base, 'valido_ate', ate);
end $$;

-- 7) admin: rejeitar/cancelar um pedido (fica no histórico)
create or replace function public.admin_pag_rejeitar(p_id uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p public.pedidos_plano;
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  update public.pedidos_plano set estado = 'rejeitado', decidido_em = now(), decidido_por = auth.jwt() ->> 'email', motivo = nullif(trim(coalesce(p_motivo, '')), '')
   where id = p_id and estado in ('pendente', 'cliente_pagou') returning * into p;
  if p.id is null then raise exception 'Só dá para rejeitar pedidos em aberto.'; end if;
  return jsonb_build_object('ok', true, 'referencia', p.referencia);
end $$;

revoke all on function public.pag_pedido_criar(text, text), public.pag_pedido_paguei(uuid), public.pag_pedido_cancelar(uuid),
  public.admin_pag_config_ler(), public.admin_pag_config_gravar(text, text, text, text), public.admin_pag_pedidos(int),
  public.admin_pag_confirmar(uuid, int), public.admin_pag_rejeitar(uuid, text) from public, anon;
grant execute on function public.pag_pedido_criar(text, text), public.pag_pedido_paguei(uuid), public.pag_pedido_cancelar(uuid),
  public.admin_pag_config_ler(), public.admin_pag_config_gravar(text, text, text, text), public.admin_pag_pedidos(int),
  public.admin_pag_confirmar(uuid, int), public.admin_pag_rejeitar(uuid, text) to authenticated;
