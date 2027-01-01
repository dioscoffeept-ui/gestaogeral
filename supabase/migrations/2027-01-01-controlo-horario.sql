-- Controlo horário da equipa (01/01/2027). Só tabelas e funções novas: nada do que existe muda.
-- Regista só entrada / saída / pausa / volta, com a hora do servidor. Da localização guarda só "dentro/fora" e a
-- distância arredondada (10 m); as coordenadas da pessoa nunca ficam guardadas. Correções são linhas novas (histórico).

create table if not exists public.ponto_config (
  dono_id uuid primary key references auth.users(id) on delete cascade,
  lat double precision, lng double precision,                       -- o restaurante (não a pessoa)
  raio_m int not null default 150 check (raio_m between 30 and 1000),
  morada text,
  segredo bytea not null default extensions.gen_random_bytes(32), -- para o código QR que muda a cada minuto
  tag_token text not null default encode(extensions.gen_random_bytes(12), 'hex'),  -- etiqueta NFC / QR fixo
  redes text[] not null default '{}',                              -- rede da casa (endereço público da internet do restaurante)
  exigir_local boolean not null default true,
  pausas boolean not null default true,
  auto_saida_min int not null default 120 check (auto_saida_min between 30 and 1440),
  tolerancia_min int not null default 5 check (tolerancia_min between 0 and 60),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
alter table public.ponto_config enable row level security;   -- sem políticas: só pelas funções (o segredo nunca sai)

create table if not exists public.ponto_registos (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null references auth.users(id) on delete cascade,
  pessoa_id text not null,
  pessoa_nome text,
  tipo text not null check (tipo in ('entrada', 'saida', 'pausa', 'volta')),
  em timestamptz not null default clock_timestamp(),
  metodo text not null check (metodo in ('app', 'pin', 'qr', 'nfc', 'cartao', 'rede', 'local', 'auto', 'correcao')),
  local_estado text check (local_estado in ('dentro', 'fora', 'sem_config', 'sem_local')),
  local_metodo text check (local_metodo in ('nfc', 'qr', 'rede', 'local')),
  distancia_m int,
  automatica boolean not null default false,
  corrige_id uuid references public.ponto_registos(id),
  anulado boolean not null default false,
  motivo text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default clock_timestamp()
);
create index if not exists ponto_registos_dono_em on public.ponto_registos (dono_id, em);
create index if not exists ponto_registos_pessoa on public.ponto_registos (dono_id, pessoa_id, em);
alter table public.ponto_registos enable row level security;

create table if not exists public.ponto_pins (
  dono_id uuid not null references auth.users(id) on delete cascade,
  pessoa_id text not null,
  pin_hash text not null,
  falhas int not null default 0,
  bloqueado_ate timestamptz,
  primary key (dono_id, pessoa_id)
);
alter table public.ponto_pins enable row level security;

create table if not exists public.ponto_cartoes (
  dono_id uuid not null references auth.users(id) on delete cascade,
  serial_hash text not null,
  pessoa_id text not null,
  primary key (dono_id, serial_hash)
);
alter table public.ponto_cartoes enable row level security;

-- a pessoa da Equipa que corresponde a quem está com sessão (pelo e-mail posto na ficha da pessoa)
create or replace function public.ponto_minha_pessoa(dono uuid) returns text
language sql stable security definer set search_path to '' as $$
  select s->>'id' from public.diostock_dados d, jsonb_array_elements(coalesce(d.dados->'equipa'->'staff', '[]'::jsonb)) s
  where d.user_id = $1 and public.pode_aceder($1)
    and coalesce(s->>'email', '') <> '' and lower(s->>'email') = lower(coalesce((select auth.jwt()) ->> 'email', '#'))
  limit 1
$$;

create or replace function public._ponto_nome(dono uuid, pessoa text) returns text
language sql stable security definer set search_path to '' as $$
  select s->>'nome' from public.diostock_dados d, jsonb_array_elements(coalesce(d.dados->'equipa'->'staff', '[]'::jsonb)) s
  where d.user_id = $1 and s->>'id' = $2 limit 1
$$;

create or replace function public._ponto_ip() returns text
language sql stable set search_path to '' as $$
  select nullif(trim(split_part(coalesce((current_setting('request.headers', true))::json ->> 'x-forwarded-for', ''), ',', 1)), '')
$$;

create or replace function public._ponto_codigo(segredo bytea, janela bigint) returns text
language sql immutable set search_path to '' as $$
  select lpad(((('x' || substr(encode(extensions.hmac(janela::text::bytea, segredo, 'sha256'), 'hex'), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0')
$$;

create or replace function public._ponto_dist(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8
language sql immutable set search_path to '' as $$
  select 2 * 6371000 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- último registo em vigor da pessoa (ignora os substituídos por uma correção e as anulações)
create or replace function public._ponto_ultimo(dono uuid, pessoa text) returns public.ponto_registos
language sql stable security definer set search_path to '' as $$
  select r.* from public.ponto_registos r
  where r.dono_id = $1 and r.pessoa_id = $2 and not r.anulado
    and not exists (select 1 from public.ponto_registos c where c.corrige_id = r.id)
  order by r.em desc, r.criado_em desc limit 1
$$;

create or replace function public._ponto_seguinte_ok(ult public.ponto_registos, tipo text) returns boolean
language sql immutable set search_path to '' as $$
  select case tipo
    when 'entrada' then ult.id is null or ult.tipo = 'saida'
    when 'saida' then ult.id is not null and ult.tipo in ('entrada', 'volta', 'pausa')
    when 'pausa' then ult.id is not null and ult.tipo in ('entrada', 'volta')
    when 'volta' then ult.id is not null and ult.tipo = 'pausa'
    else false end
$$;

-- MARCAR: entrada / saída / pausa / volta
create or replace function public.ponto_marcar(p_dono uuid, p_tipo text, p_pessoa text default null, p_pin text default null,
  p_lat float8 default null, p_lng float8 default null, p_precisao float8 default null,
  p_codigo text default null, p_tag text default null, p_cartao text default null)
returns json language plpgsql security definer set search_path to '' as $$
declare
  cfg public.ponto_config; pessoa text; metodo text; ult public.ponto_registos; pin public.ponto_pins;
  estado text := 'sem_config'; lm text; dist int; okl boolean := false; janela bigint := floor(extract(epoch from now()) / 60); ip text; novo public.ponto_registos;
begin
  if not public.pode_aceder(p_dono) then raise exception 'sem acesso' using errcode = '42501'; end if;
  if p_tipo not in ('entrada', 'saida', 'pausa', 'volta') then raise exception 'tipo inválido'; end if;
  -- quem
  if coalesce(p_cartao, '') <> '' then
    select c.pessoa_id into pessoa from public.ponto_cartoes c where c.dono_id = p_dono and c.serial_hash = encode(extensions.digest(p_dono::text || ':' || p_cartao, 'sha256'), 'hex');
    if pessoa is null then return json_build_object('ok', false, 'motivo', 'cartao'); end if;
    metodo := 'cartao';
  elsif p_pessoa is null or p_pessoa = public.ponto_minha_pessoa(p_dono) then
    pessoa := public.ponto_minha_pessoa(p_dono);
    if pessoa is null then return json_build_object('ok', false, 'motivo', 'sem_pessoa'); end if;
    metodo := 'app';
  else
    pessoa := p_pessoa;
    select * into pin from public.ponto_pins where dono_id = p_dono and pessoa_id = pessoa;
    if pin.pessoa_id is null then return json_build_object('ok', false, 'motivo', 'sem_pin'); end if;
    if pin.bloqueado_ate is not null and pin.bloqueado_ate > now() then return json_build_object('ok', false, 'motivo', 'bloqueado', 'ate', pin.bloqueado_ate); end if;
    if p_pin is null or extensions.crypt(p_pin, pin.pin_hash) <> pin.pin_hash then
      update public.ponto_pins set falhas = falhas + 1, bloqueado_ate = case when falhas + 1 >= 5 then now() + interval '15 minutes' else null end
        where dono_id = p_dono and pessoa_id = pessoa;
      return json_build_object('ok', false, 'motivo', 'pin');
    end if;
    update public.ponto_pins set falhas = 0, bloqueado_ate = null where dono_id = p_dono and pessoa_id = pessoa;
    metodo := 'pin';
  end if;
  if public._ponto_nome(p_dono, pessoa) is null then return json_build_object('ok', false, 'motivo', 'sem_pessoa'); end if;
  -- onde (só dentro/fora e a distância arredondada)
  select * into cfg from public.ponto_config where dono_id = p_dono;
  if cfg.dono_id is not null then
    if coalesce(p_tag, '') <> '' and p_tag = cfg.tag_token then okl := true; estado := 'dentro'; lm := 'nfc';
    elsif coalesce(p_codigo, '') <> '' and p_codigo in (public._ponto_codigo(cfg.segredo, janela), public._ponto_codigo(cfg.segredo, janela - 1)) then okl := true; estado := 'dentro'; lm := 'qr';
    else
      ip := public._ponto_ip();
      if ip is not null and ip = any(cfg.redes) then okl := true; estado := 'dentro'; lm := 'rede';
      elsif p_lat is not null and p_lng is not null and cfg.lat is not null then
        dist := (round(public._ponto_dist(cfg.lat, cfg.lng, p_lat, p_lng) / 10) * 10)::int;
        okl := dist <= cfg.raio_m + least(coalesce(p_precisao, 0), 50);
        estado := case when okl then 'dentro' else 'fora' end; lm := 'local';
      elsif cfg.lat is null and cardinality(cfg.redes) = 0 then estado := 'sem_config'; okl := true;
      else estado := 'sem_local';
      end if;
    end if;
    if cfg.exigir_local and not okl then
      return json_build_object('ok', false, 'motivo', case when estado = 'fora' then 'fora' else 'sem_local' end, 'distancia', dist, 'raio', cfg.raio_m, 'precisao', round(coalesce(p_precisao, 0)));
    end if;
  end if;
  -- a sequência tem de fazer sentido (não entra duas vezes, não sai sem entrar)
  ult := public._ponto_ultimo(p_dono, pessoa);
  if not public._ponto_seguinte_ok(ult, p_tipo) then
    return json_build_object('ok', false, 'motivo', 'sequencia', 'ultimo', ult.tipo, 'ultimo_em', ult.em);
  end if;
  if p_tipo in ('pausa', 'volta') and cfg.dono_id is not null and not cfg.pausas then return json_build_object('ok', false, 'motivo', 'sem_pausas'); end if;
  insert into public.ponto_registos (dono_id, pessoa_id, pessoa_nome, tipo, metodo, local_estado, local_metodo, distancia_m)
    values (p_dono, pessoa, public._ponto_nome(p_dono, pessoa), p_tipo, metodo, estado, lm, dist) returning * into novo;
  return json_build_object('ok', true, 'id', novo.id, 'em', novo.em, 'tipo', novo.tipo, 'metodo', novo.metodo, 'como', novo.local_metodo, 'local', novo.local_estado, 'distancia', novo.distancia_m, 'pessoa', pessoa, 'nome', novo.pessoa_nome);
end $$;

-- SAÍDA AUTOMÁTICA: só quando a própria pessoa abre a app, passou o tempo definido e o telemóvel confirma que está fora da zona
create or replace function public.ponto_saida_auto(p_dono uuid, p_lat float8, p_lng float8, p_precisao float8, p_estimada timestamptz default null)
returns json language plpgsql security definer set search_path to '' as $$
declare cfg public.ponto_config; pessoa text; ult public.ponto_registos; ent timestamptz; dist int; hora timestamptz; novo public.ponto_registos;
begin
  pessoa := public.ponto_minha_pessoa(p_dono);
  if pessoa is null then return json_build_object('ok', false, 'motivo', 'sem_pessoa'); end if;
  select * into cfg from public.ponto_config where dono_id = p_dono;
  if cfg.dono_id is null or cfg.lat is null then return json_build_object('ok', false, 'motivo', 'sem_config'); end if;
  ult := public._ponto_ultimo(p_dono, pessoa);
  if ult.id is null or ult.tipo = 'saida' then return json_build_object('ok', false, 'motivo', 'sem_turno'); end if;
  select max(r.em) into ent from public.ponto_registos r where r.dono_id = p_dono and r.pessoa_id = pessoa and r.tipo = 'entrada' and not r.anulado;
  if now() < greatest(coalesce(p_estimada, ent + interval '12 hours'), ent) + make_interval(mins => cfg.auto_saida_min) then
    return json_build_object('ok', false, 'motivo', 'cedo');
  end if;
  if p_lat is null or p_precisao is null or p_precisao > 100 then return json_build_object('ok', false, 'motivo', 'gps_fraco'); end if;
  dist := (round(public._ponto_dist(cfg.lat, cfg.lng, p_lat, p_lng) / 10) * 10)::int;
  if dist <= cfg.raio_m + p_precisao then return json_build_object('ok', false, 'motivo', 'dentro'); end if;
  hora := least(greatest(coalesce(p_estimada, ult.em), ult.em), clock_timestamp());
  insert into public.ponto_registos (dono_id, pessoa_id, pessoa_nome, tipo, em, metodo, local_estado, local_metodo, distancia_m, automatica, motivo)
    values (p_dono, pessoa, public._ponto_nome(p_dono, pessoa), 'saida', hora, 'auto', 'fora', 'local', dist, true, 'Saída automática: não marcou a saída; confirmado fora da zona. Hora estimada pelo fim do turno.')
    returning * into novo;
  return json_build_object('ok', true, 'id', novo.id, 'em', novo.em);
end $$;

-- CORRIGIR: só dono ou gerente; fica tudo no histórico (a linha original não muda)
create or replace function public.ponto_corrigir(p_dono uuid, p_pessoa text, p_tipo text, p_em timestamptz, p_motivo text,
  p_corrige uuid default null, p_anular boolean default false)
returns json language plpgsql security definer set search_path to '' as $$
declare o public.ponto_registos; novo public.ponto_registos;
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente pode corrigir' using errcode = '42501'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'indique o motivo da correção'; end if;
  if p_tipo not in ('entrada', 'saida', 'pausa', 'volta') then raise exception 'tipo inválido'; end if;
  if public._ponto_nome(p_dono, p_pessoa) is null then raise exception 'pessoa não encontrada'; end if;
  if p_corrige is not null then
    select * into o from public.ponto_registos where id = p_corrige and dono_id = p_dono;
    if o.id is null then raise exception 'registo não encontrado'; end if;
    if exists (select 1 from public.ponto_registos c where c.corrige_id = o.id) then raise exception 'esse registo já foi corrigido'; end if;
  end if;
  if p_em > now() + interval '5 minutes' then raise exception 'a hora não pode ser no futuro'; end if;
  insert into public.ponto_registos (dono_id, pessoa_id, pessoa_nome, tipo, em, metodo, corrige_id, anulado, motivo)
    values (p_dono, p_pessoa, public._ponto_nome(p_dono, p_pessoa), p_tipo, coalesce(p_em, o.em, now()), 'correcao', p_corrige, p_anular, trim(p_motivo))
    returning * into novo;
  return json_build_object('ok', true, 'id', novo.id);
end $$;

-- CONFIGURAÇÃO (sem o segredo)
create or replace function public.ponto_config_ler(p_dono uuid) returns json
language plpgsql stable security definer set search_path to '' as $$
declare c public.ponto_config; tudo boolean := public.pode_tudo(p_dono);
begin
  if not public.pode_aceder(p_dono) then raise exception 'sem acesso' using errcode = '42501'; end if;
  select * into c from public.ponto_config where dono_id = p_dono;
  return json_build_object('existe', c.dono_id is not null, 'tem_local', c.lat is not null, 'raio_m', coalesce(c.raio_m, 150), 'morada', c.morada,
    'lat', case when tudo then c.lat end, 'lng', case when tudo then c.lng end,
    'redes', case when tudo then coalesce(cardinality(c.redes), 0) end, 'rede_atual', case when tudo then public._ponto_ip() = any(coalesce(c.redes, '{}')) end,
    'tag', case when tudo then c.tag_token end,
    'exigir_local', coalesce(c.exigir_local, true), 'pausas', coalesce(c.pausas, true), 'auto_saida_min', coalesce(c.auto_saida_min, 120), 'tolerancia_min', coalesce(c.tolerancia_min, 5),
    'minha_pessoa', public.ponto_minha_pessoa(p_dono), 'gerente', tudo);
end $$;

create or replace function public.ponto_config_gravar(p_dono uuid, p_lat float8, p_lng float8, p_raio int, p_morada text,
  p_exigir boolean, p_pausas boolean, p_auto_min int, p_tolerancia int) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente' using errcode = '42501'; end if;
  insert into public.ponto_config (dono_id, lat, lng, raio_m, morada, exigir_local, pausas, auto_saida_min, tolerancia_min, atualizado_em, atualizado_por)
    values (p_dono, p_lat, p_lng, coalesce(p_raio, 150), nullif(trim(p_morada), ''), coalesce(p_exigir, true), coalesce(p_pausas, true), coalesce(p_auto_min, 120), coalesce(p_tolerancia, 5), now(), auth.uid())
  on conflict (dono_id) do update set lat = excluded.lat, lng = excluded.lng, raio_m = excluded.raio_m, morada = excluded.morada,
    exigir_local = excluded.exigir_local, pausas = excluded.pausas, auto_saida_min = excluded.auto_saida_min, tolerancia_min = excluded.tolerancia_min,
    atualizado_em = now(), atualizado_por = auth.uid();
  return public.ponto_config_ler(p_dono);
end $$;

create or replace function public.ponto_rede(p_dono uuid, p_acao text) returns json
language plpgsql security definer set search_path to '' as $$
declare ip text := public._ponto_ip();
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente' using errcode = '42501'; end if;
  insert into public.ponto_config (dono_id) values (p_dono) on conflict do nothing;
  if p_acao = 'esta' then
    if ip is null then raise exception 'não foi possível ver a rede'; end if;
    update public.ponto_config set redes = (select array(select distinct x from unnest(array_append(redes, ip)) x limit 5)), atualizado_em = now() where dono_id = p_dono;
  elsif p_acao = 'limpar' then update public.ponto_config set redes = '{}', atualizado_em = now() where dono_id = p_dono;
  end if;
  return public.ponto_config_ler(p_dono);
end $$;

create or replace function public.ponto_tag_nova(p_dono uuid) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente' using errcode = '42501'; end if;
  insert into public.ponto_config (dono_id) values (p_dono) on conflict do nothing;
  update public.ponto_config set tag_token = encode(extensions.gen_random_bytes(12), 'hex'), segredo = extensions.gen_random_bytes(32), atualizado_em = now() where dono_id = p_dono;
  return public.ponto_config_ler(p_dono);
end $$;

-- código do QR que muda a cada minuto (mostrado no aparelho do restaurante)
create or replace function public.ponto_codigo_atual(p_dono uuid) returns json
language plpgsql security definer set search_path to '' as $$
declare c public.ponto_config; j bigint := floor(extract(epoch from now()) / 60);
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente' using errcode = '42501'; end if;
  insert into public.ponto_config (dono_id) values (p_dono) on conflict do nothing;
  select * into c from public.ponto_config where dono_id = p_dono;
  return json_build_object('codigo', public._ponto_codigo(c.segredo, j), 'segundos', 60 - (extract(epoch from now())::bigint % 60));
end $$;

create or replace function public.ponto_pin_definir(p_dono uuid, p_pessoa text, p_pin text) returns json
language plpgsql security definer set search_path to '' as $$
begin
  if not (public.pode_tudo(p_dono) or p_pessoa = public.ponto_minha_pessoa(p_dono)) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if public._ponto_nome(p_dono, p_pessoa) is null then raise exception 'pessoa não encontrada'; end if;
  if p_pin is null then delete from public.ponto_pins where dono_id = p_dono and pessoa_id = p_pessoa; return json_build_object('ok', true); end if;
  if p_pin !~ '^[0-9]{4,6}$' then raise exception 'o PIN tem 4 a 6 números'; end if;
  insert into public.ponto_pins (dono_id, pessoa_id, pin_hash) values (p_dono, p_pessoa, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)))
    on conflict (dono_id, pessoa_id) do update set pin_hash = excluded.pin_hash, falhas = 0, bloqueado_ate = null;
  return json_build_object('ok', true);
end $$;

create or replace function public.ponto_pins_lista(p_dono uuid) returns json
language sql stable security definer set search_path to '' as $$
  select case when public.pode_tudo(p_dono) then coalesce((select json_agg(json_build_object('pessoa', pessoa_id, 'bloqueado', bloqueado_ate > now())) from public.ponto_pins where dono_id = p_dono), '[]'::json)
    else '[]'::json end
$$;

create or replace function public.ponto_cartao(p_dono uuid, p_pessoa text, p_serial text) returns json
language plpgsql security definer set search_path to '' as $$
declare h text;
begin
  if not public.pode_tudo(p_dono) then raise exception 'só o responsável ou um gerente' using errcode = '42501'; end if;
  if p_serial is null then delete from public.ponto_cartoes where dono_id = p_dono and pessoa_id = p_pessoa; return json_build_object('ok', true); end if;
  if public._ponto_nome(p_dono, p_pessoa) is null then raise exception 'pessoa não encontrada'; end if;
  h := encode(extensions.digest(p_dono::text || ':' || p_serial, 'sha256'), 'hex');
  insert into public.ponto_cartoes (dono_id, serial_hash, pessoa_id) values (p_dono, h, p_pessoa)
    on conflict (dono_id, serial_hash) do update set pessoa_id = excluded.pessoa_id;
  return json_build_object('ok', true);
end $$;

create or replace function public.ponto_cartoes_lista(p_dono uuid) returns json
language sql stable security definer set search_path to '' as $$
  select case when public.pode_tudo(p_dono) then coalesce((select json_agg(distinct pessoa_id) from public.ponto_cartoes where dono_id = p_dono), '[]'::json) else '[]'::json end
$$;

-- quem lê: o responsável e gerentes veem todos; cada pessoa só os seus
drop policy if exists ponto_ler on public.ponto_registos;
create policy ponto_ler on public.ponto_registos for select to authenticated
  using (public.pode_tudo(dono_id) or pessoa_id = public.ponto_minha_pessoa(dono_id));
revoke all on public.ponto_registos, public.ponto_config, public.ponto_pins, public.ponto_cartoes from anon, authenticated;
grant select on public.ponto_registos to authenticated;

do $$ declare f text; begin
  foreach f in array array['ponto_minha_pessoa(uuid)', '_ponto_nome(uuid,text)', '_ponto_ip()', '_ponto_codigo(bytea,bigint)', '_ponto_dist(float8,float8,float8,float8)',
    '_ponto_ultimo(uuid,text)', '_ponto_seguinte_ok(public.ponto_registos,text)',
    'ponto_marcar(uuid,text,text,text,float8,float8,float8,text,text,text)', 'ponto_saida_auto(uuid,float8,float8,float8,timestamptz)',
    'ponto_corrigir(uuid,text,text,timestamptz,text,uuid,boolean)', 'ponto_config_ler(uuid)', 'ponto_config_gravar(uuid,float8,float8,int,text,boolean,boolean,int,int)',
    'ponto_rede(uuid,text)', 'ponto_tag_nova(uuid)', 'ponto_codigo_atual(uuid)', 'ponto_pin_definir(uuid,text,text)', 'ponto_pins_lista(uuid)',
    'ponto_cartao(uuid,text,text)', 'ponto_cartoes_lista(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
  end loop;
  foreach f in array array['ponto_minha_pessoa(uuid)', 'ponto_marcar(uuid,text,text,text,float8,float8,float8,text,text,text)', 'ponto_saida_auto(uuid,float8,float8,float8,timestamptz)',
    'ponto_corrigir(uuid,text,text,timestamptz,text,uuid,boolean)', 'ponto_config_ler(uuid)', 'ponto_config_gravar(uuid,float8,float8,int,text,boolean,boolean,int,int)',
    'ponto_rede(uuid,text)', 'ponto_tag_nova(uuid)', 'ponto_codigo_atual(uuid)', 'ponto_pin_definir(uuid,text,text)', 'ponto_pins_lista(uuid)',
    'ponto_cartao(uuid,text,text)', 'ponto_cartoes_lista(uuid)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
