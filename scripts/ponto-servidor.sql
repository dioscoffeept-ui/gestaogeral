-- Provas do controlo horário no servidor (01/01/2027). Corre tudo numa transação que acaba em erro de propósito:
-- nada fica gravado. Conta de teste Dio'Stock; a BBrunch entra só como "outra conta" (e, dentro do teste, como colaborador fingido).
do $$
declare
  DS uuid := '6339a575-bd31-4b04-a793-cd55c739193a'; BB uuid := 'b839e2c2-70ed-40e5-85a2-4b9928aa977b';
  r json; n int; cod text; tag text; out text := ''; id1 uuid;
begin
  -- preparar (só dentro desta transação): 2 pessoas na equipa da conta de teste; a BBrunch como colaboradora "editar" com o e-mail da pessoa tB
  update diostock_dados set dados = jsonb_set(coalesce(dados, '{}'::jsonb), '{equipa}', coalesce(dados->'equipa', '{}'::jsonb) || jsonb_build_object('staff',
    coalesce(dados->'equipa'->'staff', '[]'::jsonb) || '[{"id":"tA","nome":"Teste A"},{"id":"tB","nome":"Teste B","email":"pessoa.b@exemplo.invalid"}]'::jsonb)) where user_id = DS;
  insert into membros (dono_id, email, membro_id, permissao) values (DS, 'pessoa.b@exemplo.invalid', BB, 'editar');

  -- ===== dono
  perform set_config('request.jwt.claims', json_build_object('sub', DS, 'role', 'authenticated', 'email', 'dono@exemplo.invalid')::text, true);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.7, 10.0.0.1"}', true);
  set local role authenticated;
  r := ponto_config_gravar(DS, 38.7000, -9.4000, 150, 'Rua de Teste 1', true, true, 120, 5);
  out := out || 'config gravada: ' || (r->>'tem_local') || E'\n';
  perform ponto_pin_definir(DS, 'tA', '4321');
  r := ponto_marcar(DS, 'entrada', 'tA', '0000', 38.7003, -9.4000, 10); out := out || 'PIN errado: ' || r::text || E'\n';
  r := ponto_marcar(DS, 'entrada', 'tA', '4321', 38.7020, -9.4000, 15); out := out || 'fora (~220 m): ' || r::text || E'\n';
  select count(*) into n from ponto_registos where dono_id = DS; out := out || 'registos depois de "fora": ' || n || E'\n';
  r := ponto_marcar(DS, 'entrada', 'tA', '4321', 38.7004, -9.4000, 15); out := out || 'dentro (~45 m): ' || r::text || E'\n';
  r := ponto_marcar(DS, 'entrada', 'tA', '4321', 38.7004, -9.4000, 15); out := out || 'entrar 2 vezes: ' || r::text || E'\n';
  r := ponto_marcar(DS, 'pausa', 'tA', '4321', null, null, null); out := out || 'pausa sem localização: ' || r::text || E'\n';
  perform set_config('request.headers', '{"x-forwarded-for":"198.51.100.9"}', true);
  r := ponto_rede(DS, 'esta'); out := out || 'rede da casa registada: ' || (r->>'redes') || E'\n';
  r := ponto_marcar(DS, 'pausa', 'tA', '4321', null, null, null); out := out || 'pausa na rede da casa: ' || r::text || E'\n';
  perform set_config('request.headers', '{"x-forwarded-for":"192.0.2.55"}', true);
  cod := ponto_codigo_atual(DS)->>'codigo';
  r := ponto_marcar(DS, 'volta', 'tA', '4321', null, null, null, cod); out := out || 'volta com QR (' || cod || '): ' || r::text || E'\n';
  r := ponto_marcar(DS, 'saida', 'tA', '4321', null, null, null, '000000'); out := out || 'código QR errado: ' || r::text || E'\n';
  tag := ponto_config_ler(DS)->>'tag';
  r := ponto_marcar(DS, 'saida', 'tA', '4321', null, null, null, null, tag); out := out || 'saída com etiqueta NFC: ' || r::text || E'\n';
  select count(*) into n from information_schema.columns where table_name = 'ponto_registos' and column_name in ('lat', 'lng', 'latitude', 'ip'); out := out || 'colunas com coordenadas/IP nos registos: ' || n || E'\n';
  -- correção com histórico
  select id into id1 from ponto_registos where dono_id = DS and pessoa_id = 'tA' and tipo = 'entrada' limit 1;
  r := ponto_corrigir(DS, 'tA', 'entrada', now() - interval '10 minutes', 'Chegou antes, esqueceu-se de marcar', id1);
  select count(*) into n from ponto_registos where dono_id = DS and pessoa_id = 'tA'; out := out || 'correção: linhas da pessoa A (original fica) = ' || n || E'\n';
  begin perform ponto_corrigir(DS, 'tA', 'entrada', now(), '', null); out := out || 'correção sem motivo: ACEITE (mal)' || E'\n'; exception when others then out := out || 'correção sem motivo: recusada' || E'\n'; end;
  begin insert into ponto_registos (dono_id, pessoa_id, tipo, metodo) values (DS, 'tA', 'entrada', 'app'); out := out || 'inserir direto: ACEITE (mal)' || E'\n'; exception when others then out := out || 'inserir direto na tabela: recusado' || E'\n'; end;
  begin update ponto_registos set em = now() where dono_id = DS; out := out || 'alterar direto: ' || (case when found then 'ACEITE (mal)' else 'sem efeito' end) || E'\n'; exception when others then out := out || 'alterar direto: recusado' || E'\n'; end;
  reset role;

  -- ===== colaboradora (tB) no próprio telemóvel
  perform set_config('request.jwt.claims', json_build_object('sub', BB, 'role', 'authenticated', 'email', 'pessoa.b@exemplo.invalid')::text, true);
  perform set_config('request.headers', '{"x-forwarded-for":"192.0.2.99"}', true);
  set local role authenticated;
  r := ponto_config_ler(DS); out := out || 'colaboradora vê a config sem coordenadas/etiqueta: lat=' || coalesce(r->>'lat', 'null') || ' tag=' || coalesce(r->>'tag', 'null') || ' pessoa=' || coalesce(r->>'minha_pessoa', 'null') || E'\n';
  r := ponto_marcar(DS, 'entrada', null, null, 38.7001, -9.4001, 12); out := out || 'colaboradora entra (dentro): ' || r::text || E'\n';
  select count(*) into n from ponto_registos where dono_id = DS; out := out || 'colaboradora vê registos: ' || n || ' (só os dela)' || E'\n';
  select count(*) into n from ponto_registos where dono_id = DS and pessoa_id <> 'tB'; out := out || 'colaboradora vê registos de outros: ' || n || E'\n';
  r := ponto_marcar(DS, 'entrada', 'tA', '9999', 38.7001, -9.4001, 12); out := out || 'colaboradora tenta marcar pela A com PIN errado: ' || r::text || E'\n';
  begin perform ponto_corrigir(DS, 'tB', 'entrada', now(), 'x', null); out := out || 'colaboradora corrige: ACEITE (mal)' || E'\n'; exception when others then out := out || 'colaboradora corrige: recusado' || E'\n'; end;
  begin perform ponto_codigo_atual(DS); out := out || 'colaboradora lê o código QR: ACEITE (mal)' || E'\n'; exception when others then out := out || 'colaboradora lê o código QR: recusado' || E'\n'; end;
  reset role;
  -- saída automática: entrada há 12 h (só neste teste), turno previsto acabou há 3 h
  update ponto_registos set em = now() - interval '12 hours' where dono_id = DS and pessoa_id = 'tB';
  perform set_config('request.jwt.claims', json_build_object('sub', BB, 'role', 'authenticated', 'email', 'pessoa.b@exemplo.invalid')::text, true);
  set local role authenticated;
  r := ponto_saida_auto(DS, 38.7500, -9.4000, 300, now() - interval '3 hours'); out := out || 'saída automática com GPS fraco: ' || r::text || E'\n';
  r := ponto_saida_auto(DS, 38.7001, -9.4000, 15, now() - interval '3 hours'); out := out || 'saída automática ainda dentro: ' || r::text || E'\n';
  r := ponto_saida_auto(DS, 38.7500, -9.4000, 15, now() - interval '3 hours'); out := out || 'saída automática fora da zona: ' || r::text || E'\n';
  select count(*) into n from ponto_registos where dono_id = DS and pessoa_id = 'tB' and automatica and metodo = 'auto' and em <= now() - interval '170 minutes'; out := out || 'marcada "automática" com hora estimada (fim do turno): ' || n || E'\n';
  reset role;

  -- ===== outra conta e sem sessão
  perform set_config('request.jwt.claims', json_build_object('sub', '687cf1fd-3ec1-4256-9a0c-bf59bca1fe80', 'role', 'authenticated', 'email', 'outra@exemplo.invalid')::text, true);
  set local role authenticated;
  begin perform ponto_marcar(DS, 'entrada', 'tA', '4321'); out := out || 'outra conta marca: ACEITE (mal)' || E'\n'; exception when others then out := out || 'outra conta marca: recusado' || E'\n'; end;
  select count(*) into n from ponto_registos where dono_id = DS; out := out || 'outra conta vê registos: ' || n || E'\n';
  begin perform ponto_config_ler(DS); out := out || 'outra conta lê config: ACEITE (mal)' || E'\n'; exception when others then out := out || 'outra conta lê config: recusado' || E'\n'; end;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin perform ponto_marcar(DS, 'entrada', 'tA', '4321'); out := out || 'sem sessão marca: ACEITE (mal)' || E'\n'; exception when others then out := out || 'sem sessão marca: recusado' || E'\n'; end;
  begin select count(*) into n from ponto_registos; out := out || 'sem sessão lê: ' || n || E'\n'; exception when others then out := out || 'sem sessão lê: recusado' || E'\n'; end;
  reset role;
  -- PIN: 5 tentativas erradas bloqueiam 15 min
  perform set_config('request.jwt.claims', json_build_object('sub', DS, 'role', 'authenticated', 'email', 'dono@exemplo.invalid')::text, true);
  set local role authenticated;
  for n in 1..5 loop r := ponto_marcar(DS, 'entrada', 'tA', '1111', null, null, null, cod); end loop;
  r := ponto_marcar(DS, 'entrada', 'tA', '4321', null, null, null, cod); out := out || 'PIN certo depois de 5 errados: ' || r::text || E'\n';
  reset role;
  raise exception E'RESULTADO\n%', out;
end $$;
