-- Prova de segurança do servidor (30/12/2026). Corre no SQL do Supabase; tudo é revertido no fim (raise exception).
-- A = conta de teste Dio'Stock; B = sessão de outra conta (id inventado, não existe); anon = sem sessão (chave pública).
-- Resultado esperado: tudo "bloqueado" e "dados de A mudaram: false".
do $$
declare
  A uuid := '6339a575-bd31-4b04-a793-cd55c739193a'; B text := '00000000-0000-4000-8000-0000000000bb';
  c text[]; r text := ''; res text; antes text; depois text;
  casos text[][] := array[
   ['anon','select reserva_online_definir(''A'',false)'], ['anon','select reserva_regras_guardar(''A'',''{}'')'],
   ['anon','select site_dominio_pedir(''A'',''mau-exemplo.pt'')'], ['anon','select site_modelo_guardar(''A'',''dio-stock'',''{}'')'],
   ['anon','select site_modelo_publicar(''A'')'], ['anon','select site_modelo_mostrar(''A'')'], ['anon','select admin_preco_definir(''A'',''gratis'')'],
   ['anon','select site_vivo(''A'')'],
   ['B','select reserva_online_definir(''A'',false)'], ['B','select site_modelo_guardar(''A'',''dio-stock'',''{}'')'], ['B','select site_modelo_publicar(''A'')'],
   ['B','select site_medida_guardar(''dio-stock'',''{}'')'], ['B','select site_horario_guardar(''A'',''{}'')'], ['B','select site_horario_ler(''A'')'],
   ['B','select admin_atualizar(''A'',''pro'',''2099-01-01'',false,null,null,null)'], ['B','select count(*) from admin_listar()'],
   ['B','select admin_pag_confirmar(gen_random_uuid(), 100)'], ['B','select pag_pedido_paguei(gen_random_uuid())'], ['B','select msg_marcar_lidas(''A'')'],
   ['A','select pag_pedido_criar(''pro'',''mes'')']
  ];
  dml text[][] := array[
   ['B','update diostock_dados set dados = dados || ''{"x":1}'' where user_id = ''A'''],
   ['B','insert into membros(dono_id, email, membro_id, permissao) values (''A'',''x@exemplo.invalid'',''B'',''tudo'')'],
   ['B','update fidelidade_cartoes set carimbos = 99 where dono_id = ''A'''],
   ['B','insert into empresas(user_id, nome, plano) values (''B'',''x'',''pro'')'],
   ['A','update empresas set plano = ''pro'', plano_valido_ate = ''2099-01-01'' where user_id = ''A'''],
   ['A','update empresas set preco_legado = ''gratis'' where user_id = ''A'''],
   ['A','update pedidos_plano set estado = ''pago'' where dono_id = ''A'''],
   ['A','insert into app_admins(email) values (''x@exemplo.invalid'')']
  ];
  n bigint;
begin
  select md5(string_agg(t,'')) into antes from (select dados::text t from diostock_dados where user_id=A union all select row(e.*)::text from empresas e where user_id=A union all select coalesce(publicado::text,'')||coalesce(rascunho::text,'') from site_modelos where dono_id=A) z;
  foreach c slice 1 in array casos || dml loop
    begin
      if c[1]='anon' then perform set_config('request.jwt.claims','{"role":"anon"}',true); execute 'set local role anon';
      else perform set_config('request.jwt.claims', json_build_object('role','authenticated','sub', case c[1] when 'A' then A::text else B end, 'email', 'x'||c[1]||'@exemplo.invalid')::text, true); execute 'set local role authenticated'; end if;
      execute replace(replace(c[2],'''A''',''''||A||''''),'''B''',''''||B||''''); get diagnostics n = row_count;
      execute 'reset role'; res := case when c[2] ~* '^(update|insert)' and n = 0 then 'bloqueado (0 linhas)' else 'PASSOU' end;
    exception when others then execute 'reset role'; res := 'bloqueado: ' || left(sqlerrm, 60);
    end;
    r := r || c[1] || ' | ' || left(c[2], 62) || ' => ' || res || E'\n';
  end loop;
  select md5(string_agg(t,'')) into depois from (select dados::text t from diostock_dados where user_id=A union all select row(e.*)::text from empresas e where user_id=A union all select coalesce(publicado::text,'')||coalesce(rascunho::text,'') from site_modelos where dono_id=A) z;
  raise exception 'RESULTADO (revertido) dados de A mudaram: %', (antes is distinct from depois)::text || E'\n' || r;
end $$;
