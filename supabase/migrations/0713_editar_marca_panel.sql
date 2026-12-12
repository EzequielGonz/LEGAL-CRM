create or replace function public.editar_marca_panel(p_rubro uuid, p_cambios jsonb, p_interno text)
returns text
language plpgsql
set search_path = public
as $$
declare
  logo_guardado text;
begin
  update brand_briefs
  set nombre_publico = case when p_cambios ? 'nombre_publico' then p_cambios->>'nombre_publico' else nombre_publico end,
      colores = case when p_cambios ? 'color' then
        (case when jsonb_typeof(colores) = 'object' then colores else '{}'::jsonb end - 'panel')
        || case when p_cambios->>'color' = '' then '{}'::jsonb else jsonb_build_object('panel', p_cambios->>'color') end
        else colores end,
      logo_panel = case when p_cambios ? 'logo_panel' then p_cambios->>'logo_panel' else logo_panel end,
      updated_at = now()
  where rubro_id = p_rubro
  returning logo_panel into strict logo_guardado;

  if p_interno is not null then
    update rubros set name = p_interno, settings_updated_at = now() where id = p_rubro;
    if not found then raise exception 'Rubro no encontrado'; end if;
  end if;
  return logo_guardado;
end;
$$;

revoke execute on function public.editar_marca_panel(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.editar_marca_panel(uuid, jsonb, text) to service_role;
