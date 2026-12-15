-- Fase 4 · Limpeza segura (14/12/2026) — Dio'Stock
-- Colar TUDO no Supabase › SQL Editor › New query e carregar em "Run".
-- É uma só operação: se alguma contagem não bater com o esperado, dá erro e NÃO altera nada.
-- POS e Balcão: não são tocados (só muda o estado de registos antigos presos).

do $$
declare
  ids uuid[] := array['ca44026d-9c8e-449a-b242-2771a958deab', '2255e5e7-f64f-4546-aa3b-edb8569f626c']::uuid[];
  dio uuid; bp uuid; n int;
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'backup_20261214_f4') then
    raise exception 'O esquema backup_20261214_f4 já existe. Não alterei nada. (Já correu antes?)';
  end if;
  select user_id into dio from public.empresas where nome = 'Dio''s Coffee';
  select user_id into bp  from public.empresas where nome = 'Beach Pizza Cascais';
  if dio is null or bp is null then raise exception 'Não encontrei a Dio''s Coffee ou a Beach Pizza. Não alterei nada.'; end if;

  -- 1) backup
  create schema backup_20261214_f4;
  revoke all on schema backup_20261214_f4 from public, anon, authenticated;
  create table backup_20261214_f4.auth_users_apagados as select * from auth.users where id = any(ids);
  create table backup_20261214_f4.auth_identities_apagadas as select * from auth.identities where user_id = any(ids);
  create table backup_20261214_f4.convites_link as select * from public.convites_link;
  create table backup_20261214_f4.pedidos_online as select * from public.pedidos_online;
  create table backup_20261214_f4.pagamentos_balcao as select * from public.pagamentos_balcao;

  -- contagens antes
  create table backup_20261214_f4.contagens (momento text, o_que text, n int);
  insert into backup_20261214_f4.contagens values
    ('1 antes', 'utilizadores (total)', (select count(*) from auth.users)),
    ('1 antes', 'empresas', (select count(*) from public.empresas)),
    ('1 antes', 'membros de equipa', (select count(*) from public.membros)),
    ('1 antes', 'editores de sites', (select count(*) from public.site_editores)),
    ('1 antes', 'convites (todos)', (select count(*) from public.convites_link)),
    ('1 antes', 'pedidos online Dio''s em aguarda_pagamento', (select count(*) from public.pedidos_online where dono_id = dio and estado = 'aguarda_pagamento')),
    ('1 antes', 'pagamentos balcão Dio''s abertos', (select count(*) from public.pagamentos_balcao where dono_id = dio and estado = 'aberto'));

  -- 2) utilizadores: só os 2 nunca confirmados, sem empresa, sem equipa e sem site
  delete from auth.users u
   where u.id = any(ids) and u.email_confirmed_at is null
     and not exists (select 1 from public.empresas e where e.user_id = u.id)
     and not exists (select 1 from public.membros m where m.membro_id = u.id or m.dono_id = u.id)
     and not exists (select 1 from public.site_editores s where lower(s.email) = lower(u.email));
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'Esperava apagar 2 utilizadores, seriam %. Não alterei nada.', n; end if;

  -- 3) convites expirados da Beach Pizza
  delete from public.convites_link where dono_id = bp and criado_em < now() - interval '18 days';
  get diagnostics n = row_count;
  if n <> 3 then raise exception 'Esperava apagar 3 convites, seriam %. Não alterei nada.', n; end if;

  -- 4) pedidos e pagamentos presos da Dio's Coffee: só passam a "expirado"
  update public.pedidos_online set estado = 'expirado'
   where dono_id = dio and estado = 'aguarda_pagamento' and criado_em::date = date '2026-11-06';
  get diagnostics n = row_count;
  if n <> 5 then raise exception 'Esperava marcar 5 pedidos online, seriam %. Não alterei nada.', n; end if;

  update public.pagamentos_balcao set estado = 'expirado'
   where dono_id = dio and estado = 'aberto' and criado_em::date between date '2026-11-05' and date '2026-11-06';
  get diagnostics n = row_count;
  if n <> 4 then raise exception 'Esperava marcar 4 pagamentos ao balcão, seriam %. Não alterei nada.', n; end if;

  -- contagens depois
  insert into backup_20261214_f4.contagens values
    ('2 depois', 'utilizadores (total)', (select count(*) from auth.users)),
    ('2 depois', 'empresas', (select count(*) from public.empresas)),
    ('2 depois', 'membros de equipa', (select count(*) from public.membros)),
    ('2 depois', 'editores de sites', (select count(*) from public.site_editores)),
    ('2 depois', 'convites (todos)', (select count(*) from public.convites_link)),
    ('2 depois', 'pedidos online Dio''s em aguarda_pagamento', (select count(*) from public.pedidos_online where dono_id = dio and estado = 'aguarda_pagamento')),
    ('2 depois', 'pagamentos balcão Dio''s abertos', (select count(*) from public.pagamentos_balcao where dono_id = dio and estado = 'aberto'));
end $$;

-- resultado: antes e depois, lado a lado
select a.o_que as "o quê", a.n as antes, d.n as depois
  from backup_20261214_f4.contagens a join backup_20261214_f4.contagens d on d.o_que = a.o_que and d.momento = '2 depois'
 where a.momento = '1 antes'
 order by a.o_que;
