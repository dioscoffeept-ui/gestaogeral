-- Gestor (só administradores): reservas por cliente, sem dados pessoais (sem nome, telefone, e-mail ou notas de quem reservou).
-- Só leitura: não cria tabelas nem mexe em dados.
create or replace function public.admin_reservas(p_dias int default 90)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_hoje date := (now() at time zone 'Europe/Lisbon')::date; v_d int := least(greatest(coalesce(p_dias, 90), 7), 400);
begin
  if not public.is_admin() then raise exception 'sem permissão'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'nome') from (
      select jsonb_build_object(
        'dono_id', r.dono_id,
        'nome', coalesce((select e.nome from public.empresas e where e.user_id = r.dono_id limit 1), 'Sem nome'),
        'total', count(*) filter (where r.estado not in ('cancelada','falta')),
        'proximas', count(*) filter (where r.data >= v_hoje and r.estado not in ('cancelada','falta')),
        'passadas', count(*) filter (where r.data < v_hoje and r.estado not in ('cancelada','falta')),
        'canceladas', count(*) filter (where r.estado in ('cancelada','falta')),
        'por_confirmar', count(*) filter (where r.data >= v_hoje and r.estado = 'pendente'),
        'pessoas_prox', coalesce(sum(r.pessoas) filter (where r.data >= v_hoje and r.estado not in ('cancelada','falta')), 0),
        'origem', (select jsonb_object_agg(o, n) from (select coalesce(r2.origem, 'app') o, count(*) n from public.reservas_site r2 where r2.dono_id = r.dono_id and r2.data between v_hoje - v_d and v_hoje + v_d and r2.estado not in ('cancelada','falta') group by 1) t),
        'dias', (select jsonb_agg(jsonb_build_object('d', d, 'n', n, 'p', p) order by d) from (
                   select r3.data d, count(*) n, sum(r3.pessoas) p from public.reservas_site r3
                   where r3.dono_id = r.dono_id and r3.data between v_hoje - v_d and v_hoje + v_d and r3.estado not in ('cancelada','falta') group by 1) t)
      ) x
      from public.reservas_site r
      where r.data between v_hoje - v_d and v_hoje + v_d
      group by r.dono_id
    ) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_reservas(int) from public, anon;
grant execute on function public.admin_reservas(int) to authenticated;
