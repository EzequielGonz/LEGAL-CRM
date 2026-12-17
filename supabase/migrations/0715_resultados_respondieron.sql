create or replace function public.resultados_respondieron(p_areas area_type[], p_desde timestamptz, p_hasta timestamptz)
returns table (conversation_id uuid, created_at timestamptz, body text)
language sql stable
set search_path = public
as $$
  select distinct on (m.conversation_id) m.conversation_id, m.created_at, m.body
  from messages m
  join conversations c on c.id = m.conversation_id
  where c.area = any(p_areas)
    and m.direction = 'entrante'
    and (p_desde is null or m.created_at >= p_desde)
    and (p_hasta is null or m.created_at < p_hasta)
  order by m.conversation_id, m.created_at desc, m.id desc
$$;

revoke execute on function public.resultados_respondieron(area_type[], timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.resultados_respondieron(area_type[], timestamptz, timestamptz) to service_role;
