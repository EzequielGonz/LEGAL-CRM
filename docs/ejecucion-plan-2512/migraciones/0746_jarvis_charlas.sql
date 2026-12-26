-- ---------------------------------------------------------------------
-- 0746 · Jarvis recuerda las charlas de cada negocio (Etapa 2, plano 02 §3.8)
--
-- Amplía las dos tablas de la 0634 (no crea ninguna) y suma dos funciones:
--   jarvis_turno_abrir: un turno se abre una sola vez, haya o no charla.
--   jarvis_turno_cerrar: cierra la ficha y guarda la respuesta una sola vez.
--
-- Depende de 0634 y 0721. Repetible. RLS activo, sin permisos para anon ni
-- authenticated; las funciones, solo para service_role. No borra ni cambia
-- datos; siguen los disparadores que prohíben borrar.
--
-- Volver atrás: vuelta-atras/0746_jarvis_charlas.sql. El código viejo solo
-- busca «general» y «laboratorio»: no ve las nuevas y no falla.
-- ---------------------------------------------------------------------
set lock_timeout = '5s';

-- 1) Charlas ---------------------------------------------------------------
alter table public.asistente_charlas
  add column if not exists objeto_tipo text,
  add column if not exists objeto_id uuid,
  add column if not exists modelo text,
  add column if not exists esfuerzo text,
  add column if not exists estilo text,
  add column if not exists busqueda_web boolean,
  add column if not exists conexiones boolean not null default true,
  add column if not exists instrucciones text,
  add column if not exists fijada_at timestamptz,
  add column if not exists sigue_de text;

alter table public.asistente_charlas drop constraint if exists asistente_charlas_ambito_check;
alter table public.asistente_charlas add constraint asistente_charlas_ambito_check
  check (ambito in ('general', 'laboratorio', 'perfil'));
-- «general» sin negocio; los otros, con negocio.
alter table public.asistente_charlas drop constraint if exists asistente_charlas_perfil_segun_ambito;
alter table public.asistente_charlas add constraint asistente_charlas_perfil_segun_ambito
  check ((ambito = 'general') = (perfil is null));

alter table public.asistente_charlas drop constraint if exists asistente_charlas_ajustes_validos;
alter table public.asistente_charlas add constraint asistente_charlas_ajustes_validos check (
  (objeto_tipo is null or objeto_tipo in ('chat', 'ficha', 'campana', 'plan'))
  and (modelo is null or char_length(modelo) <= 100)
  and (esfuerzo is null or esfuerzo in ('low', 'medium', 'high', 'xhigh', 'max'))
  and (estilo is null or char_length(estilo) <= 40)
  and (instrucciones is null or char_length(instrucciones) <= 4000)
  and (sigue_de is null or sigue_de ~ '^claude:[0-9a-f-]{36}$')
);

-- 2) Mensajes --------------------------------------------------------------
alter table public.asistente_charla_mensajes
  add column if not exists turno_id uuid references public.jarvis_pedidos(id),
  add column if not exists estado text not null default 'ok',
  add column if not exists reemplazado_at timestamptz,
  add column if not exists extra jsonb not null default '{}'::jsonb;

alter table public.asistente_charla_mensajes drop constraint if exists asistente_charla_mensajes_texto_check;
alter table public.asistente_charla_mensajes add constraint asistente_charla_mensajes_texto_check
  check (char_length(texto) between 1 and 100000);
alter table public.asistente_charla_mensajes drop constraint if exists asistente_charla_mensajes_estado_check;
alter table public.asistente_charla_mensajes add constraint asistente_charla_mensajes_estado_check
  check (estado in ('ok', 'cortado', 'error'));
alter table public.asistente_charla_mensajes drop constraint if exists asistente_charla_mensajes_extra_check;
alter table public.asistente_charla_mensajes add constraint asistente_charla_mensajes_extra_check
  check (jsonb_typeof(extra) = 'object' and pg_column_size(extra) <= 262144);

-- El turno es único por sí solo, sin la charla.
create unique index if not exists asistente_charla_mensajes_turno_idx
  on public.asistente_charla_mensajes (turno_id, rol)
  where turno_id is not null and reemplazado_at is null;

alter table public.asistente_charlas enable row level security;
alter table public.asistente_charla_mensajes enable row level security;
revoke all on public.asistente_charlas from anon, authenticated;
revoke all on public.asistente_charla_mensajes from anon, authenticated;
grant select, insert, update on public.asistente_charlas to service_role;
grant select, insert, update on public.asistente_charla_mensajes to service_role;

-- 3) Abrir un turno --------------------------------------------------------
-- P0002 = «no existe en este negocio»: nunca dice de quién es.
create or replace function public.jarvis_turno_abrir(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_turno uuid := (p->>'turnoId')::uuid;
  v_charla uuid := (p->>'charlaId')::uuid;
  v_ambito text := p->>'ambito';
  v_perfil text := p->>'perfil';
  v_rubro uuid := (p->>'rubroId')::uuid;
  v_seguir boolean := coalesce((p->>'seguir')::boolean, false);
  v_ajustes jsonb := coalesce(p->'ajustes', '{}'::jsonb);
  v_insertada integer;
  v_ficha public.jarvis_pedidos%rowtype;
  v_suya public.asistente_charlas%rowtype;
  v_resp public.asistente_charla_mensajes%rowtype;
  v_en_curso boolean;
  v_estado text;
begin
  if v_turno is null or v_ambito is null or v_ambito not in ('general', 'perfil') then
    raise exception 'jarvis_turno: pedido no válido';
  end if;

  -- a) La ficha primero: dos envíos del mismo turno hacen fila por la clave.
  insert into public.jarvis_pedidos (id, rubro_id, objetivo, restricciones, estado, limite_usd)
  values (v_turno, v_rubro, p->>'objetivo', coalesce(p->'restricciones', '[]'::jsonb), 'en_curso', (p->>'limiteUsd')::numeric)
  on conflict (id) do nothing;
  get diagnostics v_insertada = row_count;

  select * into v_ficha from public.jarvis_pedidos where id = v_turno for update;
  if v_ficha.rubro_id is distinct from v_rubro then
    raise exception 'jarvis_turno: no_existe' using errcode = 'P0002';
  end if;

  if v_insertada = 0 then
    -- b) Ya existía: su charla tiene que ser de este negocio.
    select c.* into v_suya
      from public.asistente_charla_mensajes m
      join public.asistente_charlas c on c.id = m.charla_id
     where m.turno_id = v_turno and m.rol = 'usuario' and m.reemplazado_at is null;
    if v_suya.id is not null and (v_suya.ambito <> v_ambito or v_suya.perfil is distinct from v_perfil) then
      raise exception 'jarvis_turno: no_existe' using errcode = 'P0002';
    end if;
    select * into v_resp from public.asistente_charla_mensajes
     where turno_id = v_turno and rol = 'asistente' and reemplazado_at is null;
    v_en_curso := v_ficha.estado = 'en_curso' and v_ficha.updated_at > now() - interval '6 minutes'
      and (v_resp.id is null or v_resp.extra ? 'seguido');
    v_estado := case
      when v_en_curso then 'en_curso'
      when v_resp.estado = 'ok' then 'respondido'
      else 'cortado' end;

    if not v_seguir or v_en_curso or (v_estado = 'respondido' and v_ficha.estado = 'terminado') then
      return jsonb_build_object('nuevo', false, 'charlaId', v_suya.id, 'estado', v_estado,
        'respuesta', case when v_resp.id is null then null else to_jsonb(v_resp) end);
    end if;

    -- «Seguir»: reabre la ficha y marca la respuesta que la nueva va a reemplazar.
    update public.jarvis_pedidos
       set estado = 'en_curso', restricciones = coalesce(p->'restricciones', '[]'::jsonb), updated_at = now()
     where id = v_turno;
    update public.asistente_charla_mensajes set extra = extra || '{"seguido": true}'::jsonb where id = v_resp.id;
    if v_suya.id is not null then
      update public.asistente_charlas set updated_at = now() where id = v_suya.id;
      return jsonb_build_object('nuevo', true, 'charlaId', v_suya.id, 'estado', 'en_curso', 'respuesta', null);
    end if;
  end if;

  -- c) Turno nuevo: la charla que vino (bloqueada y comprobada) o una nueva.
  if v_charla is not null then
    select * into v_suya from public.asistente_charlas where id = v_charla for update;
    if v_suya.id is null or v_suya.ambito <> v_ambito or v_suya.perfil is distinct from v_perfil or v_suya.archivada_at is not null then
      raise exception 'jarvis_turno: no_existe' using errcode = 'P0002';
    end if;
    update public.asistente_charlas set
      updated_at = now(),
      modelo = case when v_ajustes ? 'modelo' then v_ajustes->>'modelo' else modelo end,
      esfuerzo = case when v_ajustes ? 'esfuerzo' then v_ajustes->>'esfuerzo' else esfuerzo end,
      estilo = case when v_ajustes ? 'estilo' then v_ajustes->>'estilo' else estilo end,
      busqueda_web = case when v_ajustes ? 'busqueda_web' then (v_ajustes->>'busqueda_web')::boolean else busqueda_web end,
      conexiones = case when v_ajustes ? 'conexiones' then (v_ajustes->>'conexiones')::boolean else conexiones end,
      instrucciones = case when v_ajustes ? 'instrucciones' then v_ajustes->>'instrucciones' else instrucciones end
    where id = v_charla;
  else
    insert into public.asistente_charlas (ambito, perfil, titulo, objeto_tipo, objeto_id, modelo, esfuerzo, estilo, busqueda_web, conexiones, instrucciones, sigue_de)
    values (v_ambito, v_perfil, p->>'titulo', p->>'objetoTipo', (p->>'objetoId')::uuid,
      v_ajustes->>'modelo', v_ajustes->>'esfuerzo', v_ajustes->>'estilo', (v_ajustes->>'busqueda_web')::boolean,
      coalesce((v_ajustes->>'conexiones')::boolean, true), v_ajustes->>'instrucciones', p->>'sigueDe')
    returning id into v_charla;
  end if;

  -- d) El mensaje.
  insert into public.asistente_charla_mensajes (charla_id, rol, texto, turno_id)
  values (v_charla, 'usuario', p->>'mensaje', v_turno);
  return jsonb_build_object('nuevo', true, 'charlaId', v_charla, 'estado', 'en_curso', 'respuesta', null);
end;
$$;

-- 4) Cerrar un turno -------------------------------------------------------
create or replace function public.jarvis_turno_cerrar(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_turno uuid := (p->>'turnoId')::uuid;
  v_charla uuid := (p->>'charlaId')::uuid;
  v_ficha public.jarvis_pedidos%rowtype;
  v_suya public.asistente_charlas%rowtype;
  v_resp public.asistente_charla_mensajes%rowtype;
begin
  select * into v_ficha from public.jarvis_pedidos where id = v_turno for update;
  if v_ficha.id is null or v_ficha.rubro_id is distinct from (p->>'rubroId')::uuid then
    raise exception 'jarvis_turno: no_existe' using errcode = 'P0002';
  end if;
  select c.* into v_suya
    from public.asistente_charla_mensajes m
    join public.asistente_charlas c on c.id = m.charla_id
   where m.turno_id = v_turno and m.rol = 'usuario' and m.reemplazado_at is null;
  if v_suya.id is null or v_suya.ambito is distinct from p->>'ambito' or v_suya.perfil is distinct from p->>'perfil'
     or (v_charla is not null and v_charla <> v_suya.id) then
    raise exception 'jarvis_turno: no_existe' using errcode = 'P0002';
  end if;

  select * into v_resp from public.asistente_charla_mensajes
   where turno_id = v_turno and rol = 'asistente' and reemplazado_at is null;
  if v_resp.id is not null then
    -- Solo se reemplaza la que «seguir» dejó marcada; repetir devuelve la guardada.
    if not v_resp.extra ? 'seguido' then
      return jsonb_build_object('guardada', false, 'charlaId', v_suya.id, 'respuesta', to_jsonb(v_resp));
    end if;
    update public.asistente_charla_mensajes set reemplazado_at = now() where id = v_resp.id;
  end if;

  update public.jarvis_pedidos set
    estado = p->'cierre'->>'estado',
    ultimo_paso = p->'cierre'->>'ultimo_paso',
    siguiente = p->'cierre'->>'siguiente',
    referencias = coalesce(p->'cierre'->'referencias', '{}'::jsonb),
    intentos = coalesce(p->'cierre'->'intentos', '[]'::jsonb),
    updated_at = now()
  where id = v_turno;

  insert into public.asistente_charla_mensajes (charla_id, rol, texto, propuestas, enlaces, turno_id, estado, extra)
  values (v_suya.id, 'asistente', p->'mensaje'->>'texto', coalesce(p->'mensaje'->'propuestas', '[]'::jsonb),
    coalesce(p->'mensaje'->'enlaces', '[]'::jsonb), v_turno, p->'mensaje'->>'estado', coalesce(p->'mensaje'->'extra', '{}'::jsonb))
  returning * into v_resp;
  update public.asistente_charlas set updated_at = now() where id = v_suya.id;
  return jsonb_build_object('guardada', true, 'charlaId', v_suya.id, 'respuesta', to_jsonb(v_resp));
end;
$$;

revoke all on function public.jarvis_turno_abrir(jsonb) from public, anon, authenticated;
revoke all on function public.jarvis_turno_cerrar(jsonb) from public, anon, authenticated;
grant execute on function public.jarvis_turno_abrir(jsonb) to service_role;
grant execute on function public.jarvis_turno_cerrar(jsonb) to service_role;

notify pgrst, 'reload schema';
