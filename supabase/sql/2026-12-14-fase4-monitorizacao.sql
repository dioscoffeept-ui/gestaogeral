-- Fase 4 · Monitorização e estatísticas anónimas — opção A (14/12/2026) — Dio'Stock
-- Colar TUDO no Supabase › SQL Editor › New query e carregar em "Run". Corre como uma só operação.
--
-- O que guarda:
--   metricas_eventos : só contadores por dia/hora + site + página + evento (ex.: 3 cliques "whatsapp" no site da DF às 14h).
--   erros_app        : só mensagem do erro (limpa de e-mails, números longos e endereços), ecrã, versão e data/hora, com contador.
-- O que NÃO guarda: cookies, IP, identificador de visitante, e-mail, conteúdo das contas.
-- Ninguém lê nem altera pelo browser: só as funções registar_* escrevem (com listas fechadas e limites),
-- e só um administrador Dio'Stock lê, pelas funções admin_metricas / admin_erros (página diostock.pt/metricas/).
-- Retenção: eventos 90 dias, erros 30 dias (limpeza automática todas as noites).

begin;

create table if not exists public.metricas_eventos (
  dia date not null,
  hora smallint not null check (hora between 0 and 23),
  site text not null,
  pagina text not null,
  evento text not null,
  n integer not null default 0,
  primary key (dia, hora, site, pagina, evento)
);
create table if not exists public.erros_app (
  dia date not null,
  versao text not null,
  ecra text not null,
  mensagem text not null,
  n integer not null default 0,
  primeiro_em timestamptz not null default now(),
  ultimo_em timestamptz not null default now(),
  primary key (dia, versao, ecra, mensagem)
);
alter table public.metricas_eventos enable row level security;
alter table public.erros_app enable row level security;
revoke all on public.metricas_eventos from public, anon, authenticated;
revoke all on public.erros_app from public, anon, authenticated;
-- (sem políticas de RLS: o browser não lê nem escreve diretamente)

-- ---------- escrever um evento (qualquer visitante, sem identificação) ----------
create or replace function public.registar_evento(p_site text, p_pagina text, p_evento text)
returns void language plpgsql security definer set search_path = public as $$
declare
  s text := lower(left(coalesce(p_site, ''), 20));
  e text := lower(left(coalesce(p_evento, ''), 30));
  pg text := lower(left(coalesce(p_pagina, '/'), 60));
  agora timestamp := now() at time zone 'Europe/Lisbon';
  atual int;
begin
  if s not in ('app', 'conhecer', 'df', 'beachpizza') then return; end if;
  if e not in ('visita', 'whatsapp', 'telefone', 'email', 'mapa', 'reserva_aberta', 'reserva_enviada',
               'formulario_aberto', 'formulario_enviado', 'cta_comecar', 'cta_plano', 'registo_concluido', 'entrada_app') then return; end if;
  -- página: só o caminho, sem parâmetros nem dados (letras, números, / - _ .)
  pg := regexp_replace(split_part(split_part(pg, '?', 1), '#', 1), '[^a-z0-9/_.-]', '', 'g');
  if pg = '' then pg := '/'; end if;
  -- limite contra abuso: no máximo 5000 por evento/hora/site e 2000 linhas diferentes por dia
  select n into atual from metricas_eventos where dia = agora::date and hora = extract(hour from agora) and site = s and pagina = pg and evento = e;
  if atual is null and (select count(*) from metricas_eventos where dia = agora::date) >= 2000 then return; end if;
  if coalesce(atual, 0) >= 5000 then return; end if;
  insert into metricas_eventos (dia, hora, site, pagina, evento, n) values (agora::date, extract(hour from agora), s, pg, e, 1)
  on conflict (dia, hora, site, pagina, evento) do update set n = metricas_eventos.n + 1;
end $$;

-- ---------- escrever um erro de JavaScript da app ----------
create or replace function public.registar_erro(p_versao text, p_ecra text, p_mensagem text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v text := left(regexp_replace(coalesce(p_versao, '?'), '[^A-Za-z0-9._-]', '', 'g'), 20);
  ec text := left(regexp_replace(lower(coalesce(p_ecra, '?')), '[^a-z0-9_-]', '', 'g'), 30);
  m text := coalesce(p_mensagem, '');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  atual int;
begin
  -- tirar tudo o que possa identificar alguém ou mostrar dados da conta
  m := regexp_replace(m, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+', '[email]', 'g');
  m := regexp_replace(m, 'https?://[^ )"'']+', '[endereço]', 'g');
  m := regexp_replace(m, '[0-9][0-9 .-]{5,}[0-9]', '[número]', 'g');
  m := regexp_replace(m, '"[^"]{20,}"', '"[texto]"', 'g');
  m := left(trim(m), 300);
  if m = '' then return; end if;
  if v = '' then v := '?'; end if;
  if ec = '' then ec := '?'; end if;
  select n into atual from erros_app where dia = hoje and versao = v and ecra = ec and mensagem = m;
  if atual is null and (select count(*) from erros_app where dia = hoje) >= 300 then return; end if;
  if coalesce(atual, 0) >= 10000 then return; end if;
  insert into erros_app (dia, versao, ecra, mensagem, n) values (hoje, v, ec, m, 1)
  on conflict (dia, versao, ecra, mensagem) do update set n = erros_app.n + 1, ultimo_em = now();
end $$;

revoke all on function public.registar_evento(text, text, text) from public;
revoke all on function public.registar_erro(text, text, text) from public;
grant execute on function public.registar_evento(text, text, text) to anon, authenticated;
grant execute on function public.registar_erro(text, text, text) to anon, authenticated;

-- ---------- ler (só administradores Dio'Stock) ----------
create or replace function public.admin_metricas(p_dias int default 30)
returns table (dia date, site text, pagina text, evento text, n bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'sem acesso' using errcode = '42501'; end if;
  return query select m.dia, m.site, m.pagina, m.evento, sum(m.n)::bigint
    from metricas_eventos m where m.dia >= current_date - greatest(1, least(p_dias, 90))
    group by 1, 2, 3, 4 order by 1 desc, 2, 4;
end $$;
create or replace function public.admin_erros(p_dias int default 14)
returns table (dia date, versao text, ecra text, mensagem text, n integer, ultimo_em timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'sem acesso' using errcode = '42501'; end if;
  return query select e.dia, e.versao, e.ecra, e.mensagem, e.n, e.ultimo_em
    from erros_app e where e.dia >= current_date - greatest(1, least(p_dias, 30))
    order by e.ultimo_em desc limit 300;
end $$;
revoke all on function public.admin_metricas(int) from public, anon;
revoke all on function public.admin_erros(int) from public, anon;
grant execute on function public.admin_metricas(int) to authenticated;
grant execute on function public.admin_erros(int) to authenticated;

-- ---------- retenção curta: limpeza todas as noites às 03:40 ----------
select cron.unschedule('ds-metricas-limpeza') where exists (select 1 from cron.job where jobname = 'ds-metricas-limpeza');
select cron.schedule('ds-metricas-limpeza', '40 3 * * *', $c$
  delete from public.metricas_eventos where dia < current_date - 90;
  delete from public.erros_app where dia < current_date - 30;
$c$);

commit;

-- resultado: deve mostrar 2 tabelas criadas, 4 funções e o agendamento
select 'tabela' as tipo, table_name as nome from information_schema.tables where table_schema = 'public' and table_name in ('metricas_eventos', 'erros_app')
union all select 'função', proname from pg_proc where proname in ('registar_evento', 'registar_erro', 'admin_metricas', 'admin_erros')
union all select 'agendamento', jobname || ' (' || schedule || ')' from cron.job where jobname = 'ds-metricas-limpeza'
order by 1, 2;
