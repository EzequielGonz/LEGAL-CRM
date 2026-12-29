create or replace function public.resultados_envios(p_areas area_type[], p_desde timestamptz, p_hasta timestamptz)
returns table (id uuid, contact_id uuid, campana text, estado text, sent_at timestamptz)
language sql stable
set search_path = public
as $$
  select cc.id, cc.contact_id, c.name, cc.status::text, cc.sent_at
  from campaign_contacts cc
  join campaigns c on c.id = cc.campaign_id
  where c.area = any(p_areas)
    and cc.status in ('enviado', 'entregado', 'leido', 'respondio')
    and (p_desde is null or cc.sent_at >= p_desde)
    and (p_hasta is null or cc.sent_at < p_hasta)
$$;

create or replace function public.resultados_contactados(p_areas area_type[], p_desde timestamptz, p_hasta timestamptz)
returns table (contact_id uuid, campana text, estado text, sent_at timestamptz, nombre text, telefono text)
language sql stable
set search_path = public
as $$
  select distinct on (e.contact_id) e.contact_id, e.campana, e.estado, e.sent_at, c.full_name, c.phone
  from resultados_envios(p_areas, p_desde, p_hasta) e
  join contacts c on c.id = e.contact_id
  order by e.contact_id, e.sent_at desc nulls last, e.id desc
$$;

revoke execute on function public.resultados_envios(area_type[], timestamptz, timestamptz),
  public.resultados_contactados(area_type[], timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.resultados_envios(area_type[], timestamptz, timestamptz),
  public.resultados_contactados(area_type[], timestamptz, timestamptz) to service_role;
