-- Laboratorio local: datos INVENTADOS para ver el panel en pantalla. Nunca se corre en producción.
-- Nombres combinados al azar, teléfonos ficticios (5491100000xxx) y tokens falsos a la vista.
-- Fechas relativas a now() y azar fijo (setseed): el mismo día y a la misma hora da lo mismo.
-- Uso: sobre una base recién preparada con tests/integracion/preparar_base.sh.

\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

-- Guarda: solo base local, vacía y recién preparada.
do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('cron', 'vault')) then
    raise exception 'Hay esquema cron o vault: esto no es la base local del laboratorio. No se siembra nada.';
  end if;
  if exists (select 1 from public.contacts) then
    raise exception 'La base ya tiene contactos. Preparala de nuevo antes de sembrar.';
  end if;
end $$;

select setseed(0.4217) \g /dev/null

-- Se retrofecha el historial: estos dos avisos automáticos se apagan solo dentro de esta transacción.
alter table public.opportunity_events disable trigger opportunity_events_append_only;
alter table public.contacts disable trigger trg_contacts_updated_at;

-- ---------------------------------------------------------------------------
-- Funciones de paso (viven solo en esta sesión)
-- ---------------------------------------------------------------------------

-- Momento con ritmo humano entre «hace d1 días» y «hace d2 días»: días hábiles y pico a la tarde.
create function pg_temp.humano(d1 numeric, d2 numeric) returns timestamptz language plpgsql volatile as $$
declare
  horas int[] := array[9,10,10,11,11,12,14,15,15,16,16,16,17,17,17,18,18,18,19,19,20,21];
  dia date; t timestamptz; dow int;
begin
  for i in 1..60 loop
    dia := ((now() - make_interval(secs => (86400 * (d2 + random() * (d1 - d2)))::double precision)) at time zone 'America/Argentina/Buenos_Aires')::date;
    t := (dia + make_interval(hours => horas[1 + floor(random() * 22)::int], mins => floor(random() * 60)::int, secs => floor(random() * 60)::double precision)) at time zone 'America/Argentina/Buenos_Aires';
    dow := extract(dow from dia);
    if t between now() - make_interval(secs => (86400 * d1)::double precision) and now() - make_interval(secs => (86400 * d2)::double precision)
       and (dow between 1 and 5 or (dow = 6 and random() < 0.35) or (dow = 0 and random() < 0.15)) then
      return t;
    end if;
  end loop;
  return now() - make_interval(secs => (86400 * (d2 + random() * (d1 - d2)))::double precision);
end $$;

-- Día relativo a hoy (sin domingos) a una hora de Buenos Aires.
create function pg_temp.agenda(dias int, hora numeric) returns timestamptz language sql volatile as $$
  select ((d + case when extract(dow from d) = 0 then (case when dias < 0 then -1 else 1 end) else 0 end)
          + make_interval(mins => (hora * 60)::int)) at time zone 'America/Argentina/Buenos_Aires'
  from (select (now() at time zone 'America/Argentina/Buenos_Aires')::date + dias as d) x
$$;

create function pg_temp.rubro(slug text) returns uuid language sql immutable as $$
  select case slug when 'juridico' then '11111111-1111-1111-1111-111111111111'
                   when 'agencia_0km' then '22222222-2222-2222-2222-222222222222'
                   when 'coberturas_medicas' then '33333333-3333-3333-3333-333333333333'
                   when 'marketing' then '44444444-4444-4444-4444-444444444444' end::uuid
$$;

create function pg_temp.min_atras(m numeric) returns timestamptz language sql stable as $$
  select now() - make_interval(secs => (m * 60)::double precision)
$$;

-- ---------------------------------------------------------------------------
-- 1. Rubros, marca, líneas, agentes y ajustes
-- ---------------------------------------------------------------------------

update public.rubros r set
  name = v.name, brand_name = v.name, agent_presentation_name = v.agente, emoji = v.emoji, description = v.descr,
  whatsapp_phone = v.tel, sort_order = v.orden, followup_enabled_since = now() - interval '45 days', followup_target_hours = 72,
  segundo_intento_desde = now() - interval '20 days', settings_updated_at = now() - interval '6 days',
  capture_notice_recipients = '[]'::jsonb, business_sheet = v.ficha, business_sheet_updated_at = now() - interval '12 days'
from (values
  ('juridico', 'Estudio Jurídico VITA', 'Sofía', '⚖️', 'Consultas civiles, laborales y penales', '5491100000901', 1, 'Ficha de laboratorio: reclamos por accidentes de trabajo, despidos, trabajo sin registrar, accidentes de tránsito y consultas penales.'),
  ('marketing', 'Kocos Marketing', 'Bruno', '📣', 'Redes, sitios web y anuncios para negocios', '5491100000904', 2, 'Ficha de laboratorio: manejo de redes, sitios web, anuncios y fichas de negocio.'),
  ('coberturas_medicas', 'Compara Tu Obra Social', 'Lucía', '🩺', 'Comparación de planes de cobertura médica', '5491100000903', 3, 'Ficha de laboratorio: comparación de planes para monotributistas, familias y personas mayores.'),
  ('agencia_0km', 'Automotores Kocos', 'Martín', '🚗', 'Autos 0 km y financiación', '5491100000902', 4, 'Ficha de laboratorio: 0 km financiados, toma de usados y utilitarios.')
) as v(slug, name, agente, emoji, descr, tel, orden, ficha)
where r.slug = v.slug;

insert into public.brand_briefs (rubro_id, nombre_publico, servicios, publico, zonas, tono, objetivos, completo) 
select pg_temp.rubro(v.slug), v.nombre, v.serv, v.pub, 'AMBA', v.tono, v.obj, true
from (values
  ('juridico', 'Estudio Jurídico VITA', array['Accidentes de trabajo','Despidos','Accidentes de tránsito','Penal'], 'Trabajadores y familias', 'Cercano y claro, sin tecnicismos', 'Que la persona acepte una llamada'),
  ('marketing', 'Kocos Marketing', array['Redes sociales','Sitios web','Anuncios'], 'Comercios de barrio y pymes', 'Directo y práctico', 'Que pidan un presupuesto'),
  ('coberturas_medicas', 'Compara Tu Obra Social', array['Planes para monotributistas','Planes familiares'], 'Monotributistas y familias', 'Amable y ordenado', 'Que acepten que un asesor los llame'),
  ('agencia_0km', 'Automotores Kocos', array['0 km financiados','Toma de usados'], 'Quienes buscan su próximo auto', 'Entusiasta y concreto', 'Que coordinen una visita')
) as v(slug, nombre, serv, pub, tono, obj)
on conflict (rubro_id) do update set nombre_publico = excluded.nombre_publico, servicios = excluded.servicios, publico = excluded.publico,
  zonas = excluded.zonas, tono = excluded.tono, objetivos = excluded.objetivos, completo = true;

-- WhatsApp conectado en los cinco canales; Instagram y Facebook conectados salvo en Autos.
update public.channels c set
  is_connected = c.type = 'whatsapp' or (c.type in ('instagram', 'facebook') and c.area <> 'agencia_0km') or c.type = 'landing',
  phone_number = case when c.type = 'whatsapp' then case c.area when 'civil' then '5491100000901' when 'penal' then '5491100000905' when 'agencia_0km' then '5491100000902' when 'coberturas_medicas' then '5491100000903' else '5491100000904' end end,
  external_id = case when c.type in ('whatsapp', 'instagram', 'facebook') then 'ID-FALSO-LAB-' || upper(c.type::text) || '-' || upper(c.area::text) end,
  config = case when c.type = 'whatsapp' then '{"token":"TOKEN-FALSO-DE-LABORATORIO"}'::jsonb else c.config end;

insert into public.profile_lines (rubro_id, area, label, phone_display, credential_key, channel_id, answers_with_agent, use_for_campaigns, daily_limit, active, created_at, updated_at)
select pg_temp.rubro(v.slug), v.area::public.area_type, v.label, v.tel, 'WHATSAPP_' || upper(v.area),
       (select id from public.channels c where c.area = v.area::public.area_type and c.type = 'whatsapp' limit 1), true, true, v.tope, true, now() - interval '60 days', now() - interval '3 days'
from (values
  ('juridico', 'civil', 'VITA principal', '+54 9 11 0000-0901', 120),
  ('coberturas_medicas', 'coberturas_medicas', 'Coberturas principal', '+54 9 11 0000-0903', 80),
  ('agencia_0km', 'agencia_0km', 'Autos principal', '+54 9 11 0000-0902', 60),
  ('marketing', 'marketing', 'Marketing principal', '+54 9 11 0000-0904', 60)
) as v(slug, area, label, tel, tope);

insert into public.wasender_lineas (rubro_id, area, nombre, telefono, sesion_id, estado, estado_at, api_key_cifrada, webhook_secret_cifrado, habilitada, responde_con_bot, modo_prueba, limite_diario, para_avisos, created_at, calentamiento_desde)
values
  (pg_temp.rubro('juridico'), 'civil', 'VITA segundo intento', '+5491100000911', 'lab-falsa-1', 'connected', now() - interval '9 days', 'CLAVE-FALSA-DE-LABORATORIO', 'SECRETO-FALSO-DE-LABORATORIO', true, true, false, 60, true, now() - interval '30 days', now() - interval '30 days'),
  (pg_temp.rubro('coberturas_medicas'), 'coberturas_medicas', 'Coberturas segundo intento', '+5491100000913', 'lab-falsa-2', 'connected', now() - interval '5 days', 'CLAVE-FALSA-DE-LABORATORIO', 'SECRETO-FALSO-DE-LABORATORIO', true, true, false, 40, false, now() - interval '22 days', now() - interval '22 days'),
  (pg_temp.rubro('agencia_0km'), 'agencia_0km', 'Autos segundo intento', '+5491100000912', 'lab-falsa-3', 'disconnected', now() - interval '26 hours', 'CLAVE-FALSA-DE-LABORATORIO', 'SECRETO-FALSO-DE-LABORATORIO', true, true, false, 40, false, now() - interval '18 days', now() - interval '18 days');

insert into public.wasender_eventos (linea_id, evento, resultado, detalle, created_at)
select l.id, e.evento, e.res, e.det, now() - e.hace
from public.wasender_lineas l
join (values ('lab-falsa-1', 'session.status', 'procesado', 'Conectada', interval '9 days'),
             ('lab-falsa-2', 'session.status', 'procesado', 'Conectada', interval '5 days'),
             ('lab-falsa-3', 'session.status', 'procesado', 'Desconectada: hay que escanear el QR', interval '26 hours')) as e(ses, evento, res, det, hace)
  on e.ses = l.sesion_id;

insert into public.ai_agents (area, display_name, system_prompt, active, updated_at)
select v.area::public.area_type, v.nombre, 'Texto de laboratorio. Atendé con voseo, en mensajes cortos, y ofrecé una llamada cuando la persona muestre interés.', true, now() - interval '8 days'
from (values ('civil', 'Sofía · Jurídico'), ('penal', 'Sofía · Penal'), ('agencia_0km', 'Martín · Autos'), ('coberturas_medicas', 'Lucía · Coberturas'), ('marketing', 'Bruno · Marketing')) as v(area, nombre)
on conflict (area) do update set display_name = excluded.display_name, active = true;

insert into public.studios (name, area, contact_name, contact_phone, notes)
select v.name, v.area::public.area_type, v.contacto, v.tel, 'Destino inventado del laboratorio'
from (values
  ('Guardia laboral', 'civil', 'Paula Ferreyra', '5491100000921'), ('Guardia de tránsito', 'civil', 'Hernán Quiroga', '5491100000922'),
  ('Guardia penal', 'penal', 'Marcela Ibáñez', '5491100000923'), ('Asesores de cobertura', 'coberturas_medicas', 'Diego Luna', '5491100000924'),
  ('Salón de ventas', 'agencia_0km', 'Carla Ponce', '5491100000925'), ('Equipo comercial', 'marketing', 'Nicolás Vera', '5491100000926')
) as v(name, area, contacto, tel);

insert into public.notification_phones (phone, label) values ('5491100000931', 'Avisos del laboratorio');

-- El laboratorio muestra una operación andando: sin pausa general y con el latido recién registrado.
insert into public.system_settings (key, value) values
  ('automation_pause', jsonb_build_object('ai_replies_paused', false, 'outbound_automations_paused', false, 'since', now() - interval '45 days', 'reason', 'Laboratorio local con datos inventados')),
  ('ultimo_latido', jsonb_build_object('at', now() - interval '1 minute', 'ok', true, 'ms', 8420, 'etapas', '{"campanas":2100,"seguimientos":1850,"citas":640,"calidad":930}'::jsonb)),
  ('ia_sin_credito', jsonb_build_object('ok_at', now() - interval '5 minutes')),
  ('calidad_lineas', jsonb_build_object('at', now() - interval '20 minutes', 'lineas', (
     select jsonb_object_agg(l.credential_key, jsonb_build_object('label', l.label, 'rubroId', l.rubro_id, 'calidad', case l.area when 'agencia_0km' then 'media' else 'alta' end, 'desde', null, 'pausadas', '[]'::jsonb, 'leidoAt', now() - interval '20 minutes'))
       from public.profile_lines l)))
on conflict (key) do update set value = excluded.value, updated_at = now();

-- Plantillas aprobadas y su asignación.
insert into public.whatsapp_templates (waba_id, meta_template_id, name, language, category, status, quality_score, components, body_text, variables, campaign_compatible, first_seen_at)
select 'WABA-FALSA-LAB-' || upper(v.area), 'plantilla-falsa-' || v.area || '-' || v.uso, v.nombre, 'es_AR', case when v.uso = 'campana' then 'MARKETING' else 'UTILITY' end, v.estado, 'GREEN',
       jsonb_build_array(jsonb_build_object('type', 'BODY', 'text', v.texto)), v.texto,
       -- La forma que guarda el panel al sincronizar (analyzeTemplate): texto sin variables.
       jsonb_build_object('bodyText', v.texto, 'format', 'POSITIONAL', 'bodyVariables', '[]'::jsonb, 'bodyExamples', '[]'::jsonb, 'header', null, 'footer', null,
         'buttons', '[]'::jsonb, 'campaignCompatible', true, 'incompatibilities', '[]'::jsonb),
       v.uso = 'campana' and v.estado = 'APPROVED', now() - interval '50 days'
from (values
  ('civil', 'campana', 'vita_primer_contacto', 'APPROVED', 'Hola, te escribimos de Estudio Jurídico VITA. ¿Tuviste un accidente de trabajo o un despido y querés saber qué te corresponde?'),
  ('civil', 'seguimiento', 'vita_seguimiento', 'APPROVED', 'Hola, quedó pendiente tu consulta. ¿Querés que la retomemos?'),
  ('coberturas_medicas', 'campana', 'compara_primer_contacto', 'APPROVED', 'Hola, te escribimos de Compara Tu Obra Social. ¿Querés comparar planes según tu edad y tu grupo familiar?'),
  ('coberturas_medicas', 'seguimiento', 'compara_seguimiento', 'APPROVED', 'Hola, ¿pudiste pensar lo de la cobertura? Si querés, seguimos por acá.'),
  ('agencia_0km', 'campana', 'autos_primer_contacto', 'APPROVED', 'Hola, te escribimos de Automotores Kocos. ¿Estás buscando un 0 km o querés cambiar el tuyo?'),
  ('agencia_0km', 'seguimiento', 'autos_seguimiento', 'APPROVED', 'Hola, ¿seguís buscando auto? Te puedo pasar opciones con cuotas.'),
  ('marketing', 'campana', 'marketing_primer_contacto', 'APPROVED', 'Hola, te escribimos de Kocos Marketing. Vimos tu negocio y tenemos ideas para que te encuentren más clientes. ¿Te interesa que te contemos?'),
  ('marketing', 'seguimiento', 'marketing_seguimiento', 'APPROVED', 'Hola, ¿pudiste ver lo que te propusimos para tu negocio?'),
  ('marketing', 'nueva', 'marketing_gastronomia', 'PENDING', 'Hola, ayudamos a locales de comida a recibir más pedidos. ¿Te contamos cómo?')
) as v(area, uso, nombre, estado, texto);

insert into public.template_assignments (rubro_id, line_id, purpose, template_id, active, preferida)
select l.rubro_id, l.id, case when t.meta_template_id like '%-campana' then 'campana' else 'seguimiento' end, t.id, true, true
from public.profile_lines l
join public.whatsapp_templates t on t.waba_id = 'WABA-FALSA-LAB-' || upper(l.area::text) and t.status = 'APPROVED';

-- ---------------------------------------------------------------------------
-- 2. Bases importadas y campañas (los totales se ajustan al final)
-- ---------------------------------------------------------------------------

insert into public.imported_bases (area, name, source_label, file_name)
values ('civil', 'Accidentes de trabajo · primera carga', 'Planilla propia', 'accidentes-primera.xlsx'),
       ('civil', 'Despidos · segunda carga', 'Planilla propia', 'despidos-segunda.xlsx'),
       ('coberturas_medicas', 'Monotributistas zona sur', 'Planilla propia', 'monotributistas-sur.xlsx'),
       ('coberturas_medicas', 'Familias zona oeste', 'Planilla propia', 'familias-oeste.xlsx'),
       ('agencia_0km', 'Interesados en 0 km', 'Planilla propia', 'interesados-0km.xlsx'),
       ('marketing', 'Comercios de zona norte', 'Google Maps', 'comercios-zona-norte.csv');

create temp table t_camp (clave text primary key, id uuid default gen_random_uuid(), area text, nombre text, estado text, d_ini numeric, d_fin numeric, plantilla text, motivo text) on commit drop;
insert into t_camp (clave, area, nombre, estado, d_ini, d_fin, plantilla, motivo) values
  ('J', 'civil', 'Accidentes de trabajo · zona sur', 'en_curso', 21, 0.02, 'vita_primer_contacto', null),
  ('JB', 'civil', 'Despidos · segunda tanda', 'borrador', null, null, 'vita_primer_contacto', null),
  ('C', 'coberturas_medicas', 'Monotributistas · planes de entrada', 'finalizada', 27, 11, 'compara_primer_contacto', null),
  ('A', 'agencia_0km', 'Interesados en 0 km · primera tanda', 'pausada', 17, 2.2, 'autos_primer_contacto', 'Pausada a mano: el salón pidió frenar hasta tener los precios nuevos.'),
  ('M', 'marketing', 'Comercios de zona norte', 'finalizada', 25, 8, 'marketing_primer_contacto', null);

insert into public.campaigns (id, area, name, channel_id, message_template_name, template_id, status, created_at, started_at, finished_at, paused_at, pause_reason, line_id, daily_send_limit, run_days, resultado_semana, resultado_semana_at, resultado_semana_nota, creada_desde)
select t.id, t.area::public.area_type, t.nombre, l.channel_id, t.plantilla, (select id from public.whatsapp_templates w where w.name = t.plantilla), t.estado::public.campaign_status,
       case when t.d_ini is null then now() - interval '30 hours' else pg_temp.min_atras(t.d_ini * 1440 + 900) end,
       case when t.d_ini is not null then pg_temp.min_atras(t.d_ini * 1440) end,
       case when t.estado = 'finalizada' then pg_temp.min_atras(t.d_fin * 1440) end,
       case when t.estado = 'pausada' then pg_temp.min_atras(t.d_fin * 1440) end, t.motivo,
       l.id, case t.clave when 'J' then 20 when 'JB' then 20 else 15 end, array[1,2,3,4,5,6]::smallint[],
       case t.clave when 'C' then 'avanzo' when 'M' then 'vendido' end, case when t.clave in ('C', 'M') then pg_temp.min_atras(t.d_fin * 1440 - 2000) end,
       case t.clave when 'C' then 'Buenas respuestas de monotributistas de categorías bajas.' when 'M' then 'Un cliente aprobó el presupuesto.' end, 'panel'
from t_camp t join public.profile_lines l on l.area = t.area::public.area_type;

-- ---------------------------------------------------------------------------
-- 3. Guiones de charla por rubro (inventados)
-- ---------------------------------------------------------------------------

create temp table t_guion (slug text, tema int, area text, etiqueta text, abre text, b1 text, r1 text, b2 text, r2 text, b3 text, pregunta text, primary key (slug, tema)) on commit drop;
insert into t_guion values
  ('juridico', 1, 'civil', 'Accidente de trabajo', 'Hola, me lastimé la espalda en el trabajo y la ART me dio el alta, pero sigo con dolor', 'Hola, soy Sofía, de Estudio Jurídico VITA. Lamento lo que te pasó. ¿Hace cuánto fue el accidente?', 'Fue hace unos cinco meses, descargando un camión', 'Entiendo. ¿Te hicieron alguna junta médica o te dieron un porcentaje de incapacidad?', 'No, me dieron el alta y nada más. Tengo los estudios guardados', 'Muy bien, guardalos. Con el alta dada se puede revisar si te corresponde una indemnización. ¿Querés que te llame un abogado del equipo?', '¿Tengo un plazo para reclamar después del alta?'),
  ('juridico', 2, 'civil', 'Despido', 'Buenas, me despidieron la semana pasada y no me pagaron nada', 'Hola, soy Sofía, de Estudio Jurídico VITA. ¿Te mandaron un telegrama o te lo dijeron de palabra?', 'Me llegó un telegrama. Estuve seis años en la empresa', 'Gracias. ¿Estabas registrado en blanco todo ese tiempo?', 'Los primeros dos años en negro, después en blanco', 'Eso puede cambiar la cuenta de lo que te corresponde. ¿Te queda bien que te llame un abogado para revisarlo?', '¿Me conviene contestar el telegrama ahora o espero?'),
  ('juridico', 3, 'civil', 'Trabajo sin registrar', 'Hola, trabajo en negro hace tres años y me redujeron las horas', 'Hola, soy Sofía, de Estudio Jurídico VITA. ¿De qué trabajás y cuántas horas hacías antes?', 'En un depósito, hacía ocho horas y ahora me dan cuatro', '¿Tenés algo que muestre que trabajás ahí? Mensajes, fotos, compañeros que lo sepan', 'Sí, tengo los mensajes del encargado con los horarios', 'Sirven mucho. Un abogado puede explicarte las opciones antes de que hagas nada. ¿Coordinamos una llamada?', '¿Me pueden echar si reclamo?'),
  ('juridico', 4, 'civil', 'Accidente de tránsito', 'Hola, me chocaron yendo en moto y el seguro del otro no me responde', 'Hola, soy Sofía, de Estudio Jurídico VITA. ¿Tuviste lesiones? ¿Hiciste la denuncia?', 'Me fracturé la muñeca. La denuncia la hice al otro día', '¿Tenés los datos del otro conductor y de su seguro?', 'Sí, tengo todo en fotos, también el parte del hospital', 'Perfecto. Con eso se puede reclamar. ¿Querés que un abogado te llame y lo revise con vos?', '¿Cuánto tarda más o menos un reclamo así?'),
  ('juridico', 5, 'penal', 'Consulta penal', 'Hola, citaron a mi hermano a declarar y no sabemos qué hacer', 'Hola, soy Sofía, de Estudio Jurídico VITA. ¿Para cuándo es la citación?', 'Para la semana que viene, en la fiscalía', '¿Dice en calidad de qué lo citan?', 'Creo que como testigo, pero no estamos seguros', 'Conviene que un abogado mire la citación antes de ir. ¿Te puede llamar hoy?', '¿Puede ir solo o tiene que ir con abogado?'),
  ('coberturas_medicas', 1, 'coberturas_medicas', 'Monotributista', 'Hola, soy monotributista y quiero saber qué plan me conviene', 'Hola, soy Lucía, de Compara Tu Obra Social. ¿Qué edad tenés y en qué zona vivís?', 'Tengo 34 y vivo en Lanús', '¿Es para vos sola o para tu grupo familiar?', 'Para mí y mi hija de 6', 'Gracias. Hay opciones que toman tu aporte y cubren a las dos. ¿Querés que un asesor te llame y te muestre la comparación?', '¿Puedo usar lo que ya aporto en el monotributo?'),
  ('coberturas_medicas', 2, 'coberturas_medicas', 'Grupo familiar', 'Buenas, somos cuatro y estamos pagando muchísimo de cobertura', 'Hola, soy Lucía, de Compara Tu Obra Social. ¿Qué edades tienen y trabajan en relación de dependencia?', 'Yo 41, mi señora 39 y los chicos 12 y 8. Yo estoy en relación de dependencia', '¿Hay algún tratamiento en curso que tengamos que tener en cuenta?', 'El más chico hace fonoaudiología', 'Lo anoto para que la comparación lo contemple. ¿Te llama un asesor para verlo juntos?', '¿Hay período de espera para los estudios?'),
  ('coberturas_medicas', 3, 'coberturas_medicas', 'Persona mayor', 'Hola, busco cobertura para mi mamá de 67 años', 'Hola, soy Lucía, de Compara Tu Obra Social. ¿Está jubilada? ¿Qué cobertura tiene hoy?', 'Sí, jubilada. Hoy tiene la de la jubilación pero quiere otra', '¿Toma medicación de forma permanente?', 'Sí, para la presión', 'Gracias por contarme. Hay alternativas para su edad y hay que verlas con cuidado. ¿Te queda bien que te llame un asesor?', '¿Aceptan a personas de más de 65?'),
  ('coberturas_medicas', 4, 'coberturas_medicas', 'Cambio de cobertura', 'Hola, quiero cambiarme pero no sé si pierdo la antigüedad', 'Hola, soy Lucía, de Compara Tu Obra Social. ¿Hace cuánto que estás en la actual?', 'Tres años y medio', '¿Qué es lo que más usás? Consultas, estudios, odontología', 'Consultas y odontología, sobre todo', 'Buenísimo, con eso puedo acotar la búsqueda. ¿Querés que un asesor te llame con dos o tres opciones?', '¿Cuánto tarda el cambio en hacerse efectivo?'),
  ('agencia_0km', 1, 'agencia_0km', 'Primer 0 km', 'Hola, quiero sacar mi primer 0 km y no sé por dónde empezar', 'Hola, soy Martín, de Automotores Kocos. ¿Buscás algo chico para ciudad o más familiar?', 'Chico, para ir a trabajar', '¿Pensás en contado o en cuotas?', 'En cuotas, tengo una parte ahorrada', 'Genial. Con un anticipo se abren varias opciones. ¿Querés pasar por el salón o preferís que te llame un vendedor?', '¿Qué necesito para que me aprueben la financiación?'),
  ('agencia_0km', 2, 'agencia_0km', 'Entrega de usado', 'Buenas, ¿toman un usado en parte de pago?', 'Hola, soy Martín, de Automotores Kocos. Sí, se puede. ¿Qué modelo y año es?', 'Es un cinco puertas 2016 con 92 mil kilómetros', '¿Tiene la verificación al día? ¿Y qué te gustaría llevarte?', 'Está al día. Busco una camioneta mediana', 'Perfecto. Hay que verlo para tasarlo. ¿Qué día podés acercarte?', '¿La tasación tiene costo?'),
  ('agencia_0km', 3, 'agencia_0km', 'Utilitario', 'Hola, necesito un utilitario para el reparto', 'Hola, soy Martín, de Automotores Kocos. ¿Cuánta carga movés por día?', 'Unos 500 kilos, dentro de la ciudad', '¿Lo comprás a tu nombre o por la empresa?', 'Por la empresa, facturamos como responsable inscripto', 'Bien, hay opciones pensadas para eso. ¿Te llama un vendedor para pasarte números?', '¿Hay entrega inmediata?'),
  ('marketing', 1, 'marketing', 'Redes sociales', 'Hola, tengo un local y casi no me escriben por las redes', 'Hola, soy Bruno, de Kocos Marketing. ¿Hoy quién publica y cada cuánto?', 'Publico yo cuando puedo, una vez por semana', '¿Qué te gustaría que pase: más consultas, más visitas al local?', 'Más consultas por WhatsApp', 'Se entiende. Podemos armarte un plan con contenido y respuestas ordenadas. ¿Querés que te pase una propuesta?', '¿Ustedes sacan las fotos o las tengo que mandar yo?'),
  ('marketing', 2, 'marketing', 'Sitio web', 'Buenas, me gustaría tener una página para mostrar lo que hacemos', 'Hola, soy Bruno, de Kocos Marketing. ¿Hoy cómo te encuentran los clientes?', 'De boca en boca y alguno que busca en el mapa', '¿Querés que la gente pida presupuesto desde la página?', 'Sí, eso sería ideal', 'Perfecto: fotos de lo que hacen y botón directo a WhatsApp. ¿Te preparo un presupuesto?', '¿En cuánto tiempo estaría lista la página?'),
  ('marketing', 3, 'marketing', 'Anuncios', 'Hola, probé hacer anuncios y gasté plata sin resultados', 'Hola, soy Bruno, de Kocos Marketing. ¿A quién apuntaban esos anuncios?', 'A todo el mundo, la verdad que no sé configurarlos', '¿Cuál es el producto que más te conviene vender?', 'Lo que más sale los fines de semana', 'Ahí hay por dónde empezar: zona cercana y viernes a la tarde. ¿Querés que te arme una propuesta?', '¿Cuánto hay que invertir por mes para que se note?');

-- ---------------------------------------------------------------------------
-- 4. Plan de personas: cuántas hay en cada situación (suma 420)
-- ---------------------------------------------------------------------------

create temp table t_plan on commit drop as
select row_number() over (order by md5(slug || caso || i))::int as n, row_number() over (partition by slug = 'marketing' order by md5(slug || caso || i))::int as k, slug, caso, i
from (values
  ('sin_contactar', 34, 20, 12, 10), ('sin_respuesta', 52, 32, 19, 14), ('error', 5, 3, 2, 1),
  ('te_escribio', 5, 4, 3, 2), ('pide_persona', 5, 3, 2, 2), ('humano', 4, 3, 2, 2), ('hablando', 9, 6, 4, 4),
  ('insiste', 8, 5, 3, 3), ('seguimiento', 6, 4, 3, 3), ('caido', 9, 5, 3, 2), ('interesado', 5, 3, 2, 2), ('posible', 2, 1, 1, 1),
  ('captado_nuevo', 4, 2, 2, 2), ('captado_derivado', 4, 2, 1, 1), ('captado_resultado', 6, 3, 2, 1),
  ('perdido', 10, 7, 4, 4), ('detencion', 6, 4, 3, 3), ('viejo', 3, 2, 1, 1), ('repesca', 3, 1, 1, 2)
) as c(caso, j, co, a, m)
cross join lateral (values ('juridico', j), ('coberturas_medicas', co), ('agencia_0km', a), ('marketing', m)) as r(slug, cant)
cross join lateral generate_series(1, r.cant) as i;

create temp table t_persona (n int primary key, slug text, area text, caso text, i int, tema int, nombre text, contact_id uuid, conv_id uuid, opp_id uuid,
  t0 timestamptz, u timestamptz, fin timestamptz, captado_at timestamptz, camp text, msj_acepta uuid) on commit drop;

create temp sequence s_wamid;

-- ---------------------------------------------------------------------------
-- 5. Contactos, charlas, mensajes y estado de cada oportunidad
-- ---------------------------------------------------------------------------

do $$
declare
  nombres text[] := array['Mariana','Jorge','Lucas','Carolina','Ricardo','Silvina','Matías','Daniela','Oscar','Florencia','Gustavo','Romina','Pablo','Verónica','Federico','Natalia','Hugo','Agustina','Ramón','Camila','Sergio','Gisela','Leandro','Patricia','Walter','Micaela','Fabián','Noelia','Rubén','Julieta','Damián','Cecilia','Norberto','Antonella','Cristian','Mirta','Facundo','Lorena','Esteban','Yanina'];
  apellidos text[] := array['Aguirre','Benítez','Cáceres','Domínguez','Escobar','Farías','Giménez','Herrera','Insaurralde','Juárez','Ledesma','Maldonado','Navarro','Ojeda','Peralta','Quintana','Roldán','Sosa','Toledo','Urquiza','Vallejos','Zárate','Acosta','Barrios','Coronel','Duarte','Espíndola','Figueroa','Godoy','Heredia','Leiva','Montenegro','Nieva','Orellana','Ponce','Ríos','Salinas','Tévez','Villalba','Zapata'];
  negocios text[] := array['Panadería','Taller mecánico','Peluquería','Ferretería','Pizzería','Gimnasio','Veterinaria','Mueblería','Óptica','Rotisería','Florería','Librería','Carnicería','Estética','Vivero'];
  fantasia text[] := array['La Calandria','Del Ombú','Tres Esquinas','El Molinete','Don Anselmo','Las Glicinas','La Vereda','El Zorzal','Punto Verde','La Rueda','El Aromo','Costa Azul','La Estación','El Farolito','Doña Elvira'];
  p record; g record; c record; l record;
  v_nombre text; v_tel text; v_area text; v_src text; v_contact uuid; v_conv uuid; v_opp uuid; v_base uuid; v_canal uuid; v_camp uuid; v_camp_clave text;
  v_creado timestamptz; v_u timestamptz; v_t0 timestamptz; v_fin timestamptz; v_ini timestamptz; v_t timestamptz;
  txt text[]; tip text[]; tms timestamptz[]; nx int; k int; m int; j int;
  v_msg uuid; v_wamid text; v_ent text; v_ult_ent int; v_cc_estado text; v_cc_wamid text; v_prim timestamptz; v_acepta uuid;
  v_error jsonb; v_estado_conv text; v_ia boolean; v_captado timestamptz; v_deriv timestamptz; v_res text; v_motivo text; v_motivo_at text; v_etq text;
  v_zona text; v_fuente text; v_resultados text[]; v_actor text; v_dest text; v_seg timestamptz; v_prog timestamptz; v_post timestamptz; v_directa boolean;
begin
  for p in select * from t_plan order by n loop
    v_captado := null; v_deriv := null; v_res := null; v_camp := null; v_camp_clave := null; v_base := null; v_acepta := null; v_seg := null; v_prog := null; v_post := null;
    v_conv := null; v_u := null; v_t0 := null; v_fin := null; v_cc_estado := null; v_cc_wamid := null; v_prim := null; v_motivo := null; v_error := null;
    txt := '{}'; tip := '{}'; tms := '{}';

    select * into g from t_guion where slug = p.slug and tema = 1 + ((p.n * 7 + p.i) % (select count(*)::int from t_guion where slug = p.slug));
    v_area := g.area;
    if p.slug = 'marketing' then
      v_nombre := negocios[1 + p.k % 15] || ' ' || fantasia[1 + (p.k + p.k / 15) % 15];
    else
      v_nombre := nombres[1 + p.k % 40] || ' ' || apellidos[1 + (p.k * 7 + p.k / 40) % 40];
    end if;
    v_tel := '5491100000' || lpad(p.n::text, 3, '0');

    -- Cuándo escribió la persona por última vez, según su situación.
    v_u := case p.caso
      when 'te_escribio' then pg_temp.min_atras((18 + power(random(), 1.7) * 1700)::numeric)
      when 'pide_persona' then pg_temp.min_atras((35 + power(random(), 1.4) * 3200)::numeric)
      when 'humano' then pg_temp.min_atras((150 + random() * 2600)::numeric)
      when 'hablando' then pg_temp.min_atras((14 + power(random(), 1.3) * 3500)::numeric)
      when 'interesado' then pg_temp.min_atras((240 + random() * 2600)::numeric)
      when 'posible' then pg_temp.min_atras((120 + random() * 3600)::numeric)
      when 'insiste' then pg_temp.min_atras((74 * 60 + random() * 24 * 60)::numeric)
      when 'seguimiento' then pg_temp.min_atras((78 * 60 + random() * 20 * 60)::numeric)
      when 'captado_nuevo' then pg_temp.min_atras(case p.i when 1 then 90 + (random() * 500)::numeric when 2 then 1700 + (random() * 1700)::numeric when 3 then 500 + (random() * 700)::numeric else 3300 + (random() * 1100)::numeric end)
      when 'caido' then pg_temp.humano(32, 5.5)
      when 'repesca' then pg_temp.humano(36, 12)
      when 'viejo' then pg_temp.humano(20, 8)
      when 'captado_derivado' then pg_temp.humano(12, 2.5)
      when 'captado_resultado' then pg_temp.humano(case when p.slug = 'marketing' then 23 else 29.5 end, 9)
      when 'perdido' then pg_temp.humano(40, 0.8)
      when 'detencion' then pg_temp.humano(34, 0.8)
      else null end;
    -- De madrugada casi nadie escribe: se corre a la tarde o noche anterior (salvo el más reciente de cada lista).
    if v_u is not null and not (p.caso in ('te_escribio', 'hablando') and p.i = 1) and extract(hour from v_u at time zone 'America/Argentina/Buenos_Aires') < 8 then
      v_u := v_u - interval '8 hours 30 minutes';
    end if;

    -- Texto de la charla: la persona ('e'), el bot ('s'), alguien del equipo ('h'), campaña ('p') o seguimiento ('g').
    if v_u is not null then
      nx := case when p.caso in ('te_escribio', 'viejo', 'detencion') then 1 + (p.n % 3) else 2 + (p.n % 2) end;
      txt := array[g.abre]; tip := array['e'];
      if nx >= 2 then txt := txt || array[g.b1, g.r1]; tip := tip || array['s', 'e']; end if;
      if nx >= 3 then txt := txt || array[g.b2, g.r2]; tip := tip || array['s', 'e']; end if;
      case
        when p.caso in ('te_escribio', 'viejo') then
          if p.n % 2 = 0 or nx = 1 then
            txt := txt || array[case when nx = 1 then g.b1 else g.b3 end, g.pregunta]; tip := tip || array['s', 'e'];
          end if;
        when p.caso = 'pide_persona' then
          txt := txt || array[g.b3, (array['¿Puedo hablar con una persona? Prefiero contarlo por teléfono', 'Antes de seguir, ¿cuánto me va a costar esto?', '¿Me puede llamar alguien del equipo?'])[1 + p.n % 3]]; tip := tip || array['s', 'e'];
        when p.caso = 'humano' then
          txt := txt || array[g.b3, 'Prefiero que lo vea alguien del equipo']; tip := tip || array['s', 'e'];
        when p.caso like 'captado%' then
          txt := txt || array[g.b3, (array['Dale, llamame mañana a la mañana', 'Sí, perfecto. Hoy después de las 17 puedo hablar', 'Bueno, que me llamen, estoy en casa toda la tarde', 'Sí, quiero avanzar. Llamame a este número'])[1 + p.n % 4]]; tip := tip || array['s', 'e'];
        when p.caso = 'posible' then
          txt := txt || array[g.b3, 'Puede ser, dejame ver y te aviso qué día me llaman']; tip := tip || array['s', 'e'];
        when p.caso = 'interesado' then
          txt := txt || array[g.b3, (array['Me interesa. ¿Me pasás más información?', 'Suena bien, ¿qué necesitás de mi parte?', 'Me interesa, lo hablo en casa y seguimos'])[1 + p.n % 3]]; tip := tip || array['s', 'e'];
        when p.caso = 'perdido' then
          txt := txt || array[g.b3, (array['Por ahora no, gracias', 'No me interesa, gracias', 'Lo voy a dejar para más adelante'])[1 + p.n % 3]]; tip := tip || array['s', 'e'];
        when p.caso = 'detencion' then
          txt := txt || array[case when nx >= 2 then g.b3 else g.b1 end,
            case p.i % 4 when 1 then 'No me escriban más, por favor' when 2 then case when p.slug = 'juridico' then 'Ya tengo abogado, gracias' else 'Ya lo resolví, gracias' end when 3 then 'Número equivocado' else 'Ya lo resolví, gracias' end]; tip := tip || array['s', 'e'];
        else null;
      end case;

      -- Tiempos: se arma de atrás para adelante desde el último mensaje de la persona.
      m := array_length(txt, 1);
      tms := array_fill(v_u, array[m]);
      for k in reverse m - 1 .. 1 loop
        if tip[k] = 'e' then tms[k] := tms[k + 1] - make_interval(secs => 15 + random() * 60);
        elsif random() < 0.12 then
          tms[k] := tms[k + 1] - make_interval(mins => (120 + random() * 600)::int);
          if extract(hour from tms[k] at time zone 'America/Argentina/Buenos_Aires') < 8 then tms[k] := tms[k] - interval '9 hours'; end if;
        else tms[k] := tms[k + 1] - make_interval(secs => 90 + random() * 1500); end if;
      end loop;
      -- Parte de los que hoy están activos había escrito días antes y volvió.
      if m >= 3 and p.caso in ('te_escribio', 'pide_persona', 'humano', 'hablando', 'interesado', 'posible', 'insiste', 'seguimiento', 'captado_nuevo') and random() < 0.6 then
        v_t := pg_temp.humano(27, greatest(1.2, extract(epoch from now() - tms[1])::numeric / 86400 + 0.5));
        tms[2] := v_t + (tms[2] - tms[1]); tms[1] := v_t;
      end if;
      v_ini := tms[1];

      -- ¿Llegó por la campaña del perfil? Solo si el primer mensaje cae dentro de la campaña y en horario de envío.
      select * into c from t_camp where clave = case p.slug when 'juridico' then 'J' when 'coberturas_medicas' then 'C' when 'agencia_0km' then 'A' else 'M' end;
      if v_area <> 'penal' and (p.n % 10 < 7 or (p.slug = 'marketing' and p.caso = 'captado_resultado')) then
        for j in 1..12 loop
          v_t := v_ini - make_interval(mins => (6 + power(random(), 2) * 1300)::int);
          if v_t > pg_temp.min_atras(c.d_ini * 1440) and v_t < pg_temp.min_atras(c.d_fin * 1440)
             and extract(hour from v_t at time zone 'America/Argentina/Buenos_Aires') between 9 and 20
             and extract(dow from v_t at time zone 'America/Argentina/Buenos_Aires') <> 0 then
            v_camp := c.id; v_camp_clave := c.clave;
            txt := array[format('[Plantilla de campaña "%s": %s] Primer contacto automático a %s.', c.nombre, c.plantilla, v_nombre)] || txt;
            txt[2] := 'Hola, sí. ' || regexp_replace(txt[2], '^(Hola|Buenas), ', '');
            txt[2] := 'Hola, sí. ' || upper(substr(txt[2], 11, 1)) || substr(txt[2], 12);
            tip := array['p'] || tip; tms := array[v_t] || tms;
            exit;
          end if;
        end loop;
      end if;

      -- Lo que pasó después del último mensaje de la persona.
      v_t := v_u + make_interval(secs => 20 + random() * 60);
      case
        when p.caso = 'pide_persona' and p.n % 2 = 0 then
          txt := txt || 'Claro. Le aviso a una persona del equipo para que te escriba por acá.'::text; tip := tip || 's'::text; tms := tms || v_t;
        when p.caso = 'humano' then
          txt := txt || array['Hola, soy del equipo. Ya leí la charla, me ocupo yo.', (array['¿Me contás en qué horario te puedo llamar?', 'Te paso el detalle en un rato y lo vemos.', 'Contame un poco más así te respondo bien.'])[1 + p.n % 3]];
          tip := tip || array['h', 'h']; tms := tms || array[v_u + make_interval(mins => 12 + (random() * 60)::int), v_u + make_interval(mins => 76 + (random() * 40)::int)];
        when p.caso in ('hablando') then
          txt := txt || case when nx >= 3 then g.b3 when nx = 2 then g.b2 else g.b1 end; tip := tip || 's'::text; tms := tms || v_t;
        when p.caso in ('insiste', 'seguimiento', 'caido', 'repesca') then
          txt := txt || case when nx >= 3 then g.b3 else g.b2 end; tip := tip || 's'::text; tms := tms || v_t;
          if p.caso <> 'insiste' then
            v_seg := v_t + make_interval(hours => 72, mins => (random() * 180)::int);
            if v_seg > now() - interval '20 minutes' then v_seg := pg_temp.min_atras((25 + random() * 200)::numeric); end if;
            txt := txt || (select body_text from public.whatsapp_templates where waba_id = 'WABA-FALSA-LAB-' || upper(case when v_area = 'penal' then 'civil' else v_area end) and meta_template_id like '%-seguimiento');
            tip := tip || 'g'::text; tms := tms || v_seg;
          end if;
        when p.caso = 'interesado' then
          txt := txt || 'Buenísimo. Te cuento cómo sigue y, cuando quieras, coordinamos la llamada.'::text; tip := tip || 's'::text; tms := tms || v_t;
        when p.caso = 'posible' then
          txt := txt || 'Dale, sin apuro. Avisame el día y lo dejo anotado.'::text; tip := tip || 's'::text; tms := tms || v_t;
        when p.caso like 'captado%' then
          txt := txt || 'Perfecto, queda anotado. Te van a llamar desde el equipo. Gracias por escribirnos.'::text; tip := tip || case when p.n % 5 = 0 then 'h' else 's' end; tms := tms || v_t;
        when p.caso = 'perdido' then
          txt := txt || 'Gracias por avisar. Si más adelante lo necesitás, escribinos por acá.'::text; tip := tip || 's'::text; tms := tms || v_t;
        when p.caso = 'detencion' then
          txt := txt || 'Disculpá la molestia. No te escribimos más.'::text; tip := tip || 's'::text; tms := tms || v_t;
        else null;
      end case;
    elsif p.caso in ('sin_respuesta', 'error') then
      select * into c from t_camp where clave = case p.slug when 'juridico' then 'J' when 'coberturas_medicas' then 'C' when 'agencia_0km' then 'A' else 'M' end;
      v_camp := c.id; v_camp_clave := c.clave;
      v_t := pg_temp.humano(c.d_ini, case when p.slug = 'juridico' then 0.03 else c.d_fin end);
      txt := array[format('[Plantilla de campaña "%s": %s] Primer contacto automático a %s.', c.nombre, c.plantilla, v_nombre)];
      tip := array['p']; tms := array[v_t];
    end if;
    v_t0 := tms[1]; v_fin := tms[array_upper(tms, 1)];

    -- Alta del contacto: los de base entran antes del primer mensaje; quien escribió solo, al escribir.
    v_directa := v_camp is null and v_u is not null;
    if p.caso = 'sin_contactar' then v_creado := case when p.slug = 'coberturas_medicas' then pg_temp.humano(12, 1) when p.slug = 'juridico' and p.i > 22 then pg_temp.humano(9, 1.5) else pg_temp.humano(45, 0.1) end;
    elsif v_directa then v_creado := v_t0;
    else
      v_creado := pg_temp.humano(45, greatest(0.05, extract(epoch from now() - v_t0)::numeric / 86400));
      if v_creado > v_t0 then v_creado := v_t0 - interval '2 hours'; end if;
    end if;
    v_src := case when v_directa then (array['organico_whatsapp', 'anuncio_instagram', 'landing', 'anuncio_facebook', 'organico_instagram', 'organico_whatsapp', 'landing'])[1 + p.n % 7]
                  when p.slug = 'marketing' then 'google_maps' else 'base_de_datos' end;
    if v_src = 'landing' and v_area not in ('civil', 'penal') then v_src := 'anuncio_facebook'; end if;
    v_fuente := case when not v_directa then 'base_importada' when v_src like 'anuncio%' then 'anuncio' when v_src = 'landing' then 'landing' when v_src = 'organico_instagram' then 'instagram' else 'no_informada' end;
    if not v_directa then
      if v_area = 'penal' then v_area := 'civil'; end if;
      select id into v_base from public.imported_bases b where b.area = v_area::public.area_type
       order by (b.name like 'Despidos%' or b.name like 'Familias%') = (p.caso = 'sin_contactar' and (p.slug <> 'juridico' or p.i > 22)) desc, b.name limit 1;
    end if;
    select pl.* into l from public.profile_lines pl where pl.rubro_id = pg_temp.rubro(p.slug);
    v_canal := l.channel_id;
    v_zona := case when p.caso like 'captado%' then case when p.i % 6 = 2 then 'fuera' when p.i % 5 = 3 then 'sin_confirmar' else 'amba' end when v_u is not null and p.n % 3 = 0 then 'amba' else 'sin_confirmar' end;
    v_ia := p.caso not in ('pide_persona', 'humano', 'detencion');
    v_estado_conv := case
      when p.caso = 'sin_contactar' then 'nuevo' when p.caso in ('sin_respuesta', 'error', 'insiste', 'seguimiento', 'caido', 'repesca') then 'esperando_respuesta_prospecto'
      when p.caso in ('pide_persona', 'humano') then 'requiere_atencion_humana' when p.caso like 'captado%' then 'agendado'
      when p.caso in ('perdido', 'detencion') then 'cerrado_perdido' when p.caso in ('interesado', 'posible') then 'calificando' else 'en_conversacion' end;

    insert into public.contacts (area, full_name, phone, source, first_channel_id, status, qualification_data, meets_criteria, created_at, updated_at, imported_base_id, rubro_id, phone_original)
    values (v_area::public.area_type, v_nombre, v_tel, v_src::public.source_type, v_canal, v_estado_conv::public.conversation_status,
            case when v_u is not null then jsonb_build_object('tema', g.etiqueta) else '{}'::jsonb end, case when p.caso like 'captado%' then true end,
            v_creado, coalesce(v_fin, v_creado), v_base, pg_temp.rubro(p.slug), v_tel)
    returning id into v_contact;
    select id into v_opp from public.opportunities where contact_id = v_contact;

    if v_t0 is not null then
      insert into public.contact_identities (contact_id, area, channel_type, external_user_id) values (v_contact, v_area::public.area_type, 'whatsapp', v_tel);
      insert into public.conversations (contact_id, channel_id, area, status, ai_enabled, last_message_at, created_at, line_id, human_takeover_at)
      values (v_contact, v_canal, v_area::public.area_type, v_estado_conv::public.conversation_status, v_ia, v_fin, v_t0, l.id, case when p.caso = 'humano' then v_u + interval '11 minutes' end)
      returning id into v_conv;

      -- Último entrante (para saber qué salientes se leyeron) y primer entrante.
      v_ult_ent := 0;
      for k in 1 .. array_length(tip, 1) loop if tip[k] = 'e' then v_ult_ent := k; if v_prim is null then v_prim := tms[k]; end if; end if; end loop;
      v_ent := case when p.caso = 'error' then 'fallido' when random() < 0.14 then 'enviado' when random() < 0.55 then 'entregado' else 'leido' end;

      if v_camp is not null then
        v_cc_wamid := 'wamid.LAB' || lpad(nextval('s_wamid')::text, 6, '0');
        v_cc_estado := case when p.caso = 'error' then 'fallo' when p.caso = 'detencion' and p.i % 4 = 1 then 'opt_out' when v_u is not null then 'respondio' else v_ent end;
        insert into public.campaign_contacts (campaign_id, contact_id, status, sent_at, responded_at, error, message_id, queued_at, send_started_at, attempts)
        values (v_camp, v_contact, v_cc_estado::public.campaign_contact_status, case when p.caso <> 'error' then v_t0 end, v_prim,
                case when p.caso = 'error' then 'Meta 131026: el número no puede recibir mensajes de WhatsApp' end, case when p.caso <> 'error' then v_cc_wamid end, greatest(v_creado, pg_temp.min_atras(21 * 1440)), v_t0, 1);
      end if;

      for k in 1 .. array_length(txt, 1) loop
        v_wamid := case when tip[k] = 'p' then v_cc_wamid else 'wamid.LAB' || lpad(nextval('s_wamid')::text, 6, '0') end;
        insert into public.messages (conversation_id, sender_type, direction, body, external_message_id, metadata, created_at, delivery_status, delivery_status_at, delivery_error, origin)
        values (v_conv, (case tip[k] when 'e' then 'prospecto' when 'h' then 'admin' else 'agente_ia' end)::public.message_sender_type,
                (case when tip[k] = 'e' then 'entrante' else 'saliente' end)::public.message_direction, txt[k], v_wamid,
                case when tip[k] = 'p' then jsonb_build_object('campaign_id', v_camp, 'template', c.plantilla) else '{}'::jsonb end, tms[k],
                case when tip[k] = 'e' then null when k < v_ult_ent then 'leido' else v_ent end,
                case when tip[k] <> 'e' then least(now(), tms[k] + make_interval(secs => 4 + random() * 240)) end,
                case when p.caso = 'error' then '[{"code":131026,"title":"Message undeliverable"}]'::jsonb end,
                case tip[k] when 's' then 'respuesta_entrante' when 'p' then 'inicio_campana' when 'g' then 'seguimiento' when 'h' then 'atencion_humana' end)
        returning id into v_msg;
        if k = v_ult_ent then v_acepta := v_msg; end if;
      end loop;
      update public.conversations set last_message_at = v_fin where id = v_conv;
    end if;

    -- Estado de la oportunidad: siempre después de los mensajes.
    if p.caso like 'captado%' then
      v_captado := v_u + interval '40 seconds';
      if p.caso = 'captado_derivado' then v_deriv := least(v_captado + make_interval(mins => 90 + (random() * 1500)::int), now() - interval '3 hours'); end if;
      if p.caso = 'captado_resultado' then
        v_deriv := v_captado + make_interval(mins => 90 + (random() * 1500)::int);
        v_resultados := case p.slug when 'juridico' then array['operacion_concretada', 'contactado_por_profesional', 'avanzo', 'operacion_concretada', 'no_avanzo', 'contacto_previsto']
                                    when 'coberturas_medicas' then array['operacion_concretada', 'avanzo', 'necesita_nueva_gestion']
                                    when 'agencia_0km' then array['operacion_concretada', 'pendiente_actualizacion'] else array['operacion_concretada'] end;
        v_res := v_resultados[p.i];
        v_post := least(v_deriv + make_interval(hours => 30 + (random() * 110)::int), now() - interval '2 hours');
      end if;
    end if;
    v_dest := (select s.name || ' · ' || s.contact_name from public.studios s where s.area = v_area::public.area_type order by (s.name = 'Guardia de tránsito') = (g.tema = 4) desc, s.name limit 1);
    v_motivo_at := case p.caso when 'pide_persona' then (array['pide_persona', 'precio_fuera_alcance', 'pide_persona'])[1 + p.n % 3] when 'humano' then 'pide_persona'
      when 'detencion' then case p.i % 4 when 1 then 'no_quiere_mensajes' when 2 then case when p.slug = 'juridico' then 'abogado_existente' else 'caso_resuelto' end when 3 then 'numero_equivocado' else 'caso_resuelto' end end;
    v_etq := case v_motivo_at when 'pide_persona' then 'Pide hablar con una persona' when 'precio_fuera_alcance' then 'Consulta de precio que corresponde a una persona'
      when 'no_quiere_mensajes' then 'Pidió no recibir mensajes' when 'abogado_existente' then 'Ya tiene abogado' when 'caso_resuelto' then 'Caso o necesidad ya resuelta' when 'numero_equivocado' then 'Número equivocado' end;
    v_motivo := case p.caso when 'perdido' then (array['Dijo que por ahora no', 'No le interesa', 'Lo deja para más adelante'])[1 + p.n % 3] when 'detencion' then v_etq end;
    v_prog := case p.caso when 'insiste' then v_fin + make_interval(hours => 72 + ((p.i - 1) % 4) * 9) when 'interesado' then v_fin + interval '72 hours' when 'seguimiento' then case when p.i % 2 = 0 then v_fin + interval '60 hours' end end;

    update public.opportunities o set
      created_at = v_creado,
      updated_at = greatest(v_creado, coalesce(v_fin, v_creado), coalesce(v_post, v_deriv, v_creado)),
      campaign_id = v_camp,
      contact_state = case when p.caso = 'error' then 'error_contacto' else o.contact_state end,
      capture_state = case when p.caso like 'captado%' then 'captado' when p.caso in ('perdido', 'detencion') then 'perdido' when p.caso = 'seguimiento' then 'en_seguimiento' else o.capture_state end,
      capture_reason = v_motivo, captured_at = v_captado,
      followup_state = case when p.caso in ('insiste', 'seguimiento', 'interesado') then 'activo' when p.caso = 'caido' then 'caido' when p.caso = 'repesca' then 'completado' else 'ninguno' end,
      followup_reason = case p.caso when 'insiste' then 'Contacto 2 programado' when 'interesado' then 'Contacto 2 programado' when 'seguimiento' then 'Contacto 2 enviado'
                                    when 'caido' then 'Dejó de responder: recibió el último mensaje y pasaron 24 horas' when 'repesca' then 'Terminó el seguimiento sin respuesta' end,
      followup_next_at = v_prog, followup_exhausted_at = case when p.caso = 'repesca' then v_seg + interval '24 hours' end,
      attention_state = case p.caso when 'pide_persona' then 'requiere_humano' when 'humano' then 'humano_en_curso' else 'ia' end,
      attention_category = case when p.caso in ('pide_persona', 'humano') then 'comercial' when p.caso = 'detencion' then 'detencion' end, attention_reason = v_motivo_at,
      derivation_state = case when v_deriv is not null then 'derivado' else 'no_derivado' end, derived_at = v_deriv, derived_by = case when v_deriv is not null then 'operador' end,
      derivation_recipient = case when v_deriv is not null then v_dest end, derivation_notes = case when v_deriv is not null then 'Tema: ' || lower(g.etiqueta) || '. Prefiere que lo llamen a la tarde.' end,
      post_derivation_state = v_res, post_derivation_at = v_post,
      post_derivation_source = case when v_res is not null then (array['profesional', 'operador', 'prospecto'])[1 + p.i % 3] end,
      post_derivation_note = case v_res when 'operacion_concretada' then 'Firmó y quedó como cliente.' when 'avanzo' then 'Entregó la documentación.' when 'no_avanzo' then 'Prefirió no seguir por ahora.' when 'contactado_por_profesional' then 'Hablaron por teléfono.' end,
      post_derivation_reason = case v_res when 'no_avanzo' then 'Decidió esperar' end,
      location_zone = v_zona, legal_route = case when p.slug = 'juridico' and p.caso like 'captado%' then case when p.i % 3 = 0 then 'fases' else 'directa' end end,
      first_source = v_fuente, first_source_at = coalesce(v_t0, v_creado), first_source_detail = case when v_fuente = 'anuncio' then 'Anuncio de prueba · ' || lower(g.etiqueta) when v_fuente = 'landing' then lower(g.etiqueta) end,
      interest_score = case when p.caso = 'pide_persona' then 62 + (p.n * 13) % 35 when p.caso in ('interesado', 'posible') then 60 + (p.n * 7) % 30 when p.caso like 'captado%' then 88 + p.n % 12 when p.caso in ('hablando', 'te_escribio') then 25 + (p.n * 11) % 45 end,
      interest_reason = case when p.caso = 'pide_persona' then case v_motivo_at when 'precio_fuera_alcance' then 'Preguntó cuánto cuesta y ya contó su caso' else 'Contó su caso y pidió que lo atienda una persona' end when p.caso in ('interesado', 'posible') then 'Contestó todo y pidió más información' when p.caso like 'captado%' then 'Aceptó la llamada' end,
      interest_scored_at = case when p.caso in ('pide_persona', 'interesado', 'posible', 'hablando', 'te_escribio') or p.caso like 'captado%' then v_u + interval '1 minute' end,
      posible_captacion = p.caso = 'posible', posible_captacion_reason = case when p.caso = 'posible' then 'Dijo que avisa qué día lo llaman, sin confirmar' end,
      interest_state = case when p.caso = 'interesado' then 'interesado' end, interest_state_reason = case when p.caso = 'interesado' then case when p.slug = 'marketing' then 'pidio_presupuesto' else 'operador' end end, interest_at = case when p.caso = 'interesado' then v_u + interval '2 minutes' end,
      review_required = p.caso = 'posible' or (p.caso = 'viejo' and p.i = 1),
      response_quality = case when p.caso = 'detencion' and p.i % 4 = 3 then 'numero_equivocado' when p.caso = 'viejo' and p.i = 2 then 'contestador_automatico' end
    where o.id = v_opp;

    -- Historial con sus fechas de verdad y los cambios que no anota la base sola.
    update public.opportunity_events e set at = case when e.dimension = 'captacion' and e.to_value = 'nuevo' then v_creado when e.to_value in ('respondio', 'en_conversacion') then coalesce(v_prim, v_creado) else coalesce(v_t0, v_creado) end where e.opportunity_id = v_opp;
    v_actor := case when p.n % 5 = 0 then 'operador' else 'ia' end;
    insert into public.opportunity_events (opportunity_id, at, actor, dimension, from_value, to_value, reason)
    select v_opp, e.at, e.actor, e.dim, e.de, e.a, e.motivo from (values
      (case when p.caso = 'error' then v_t0 + interval '1 minute' end, 'sistema', 'contacto', 'contactado_sin_respuesta', 'error_contacto', 'Meta no pudo entregar el mensaje'),
      (v_captado, v_actor, 'captacion', 'en_conversacion', 'captado', 'Aceptó la llamada'),
      (v_deriv, 'operador', 'derivacion', 'no_derivado', 'derivado', 'Derivado a ' || v_dest),
      (v_post, 'operador', 'resultado_posterior', null, v_res, 'Resultado informado después de derivar'),
      (case when p.caso in ('perdido', 'detencion') then v_fin end, case when p.n % 4 = 0 then 'operador' else 'ia' end, 'captacion', 'en_conversacion', 'perdido', v_motivo),
      (case when p.caso in ('pide_persona', 'humano') then v_u + interval '30 seconds' end, 'ia', 'atencion', 'ia', 'requiere_humano', v_etq || ': lo dijo en el último mensaje'),
      (case when p.caso in ('captado_resultado', 'captado_derivado') and p.i % 2 = 0 then v_u - interval '4 minutes' end, 'ia', 'atencion', 'ia', 'requiere_humano', 'Pide hablar con una persona: antes de aceptar la llamada'),
      (case when p.caso = 'humano' then v_u + interval '11 minutes' end, 'operador', 'atencion', 'requiere_humano', 'humano_en_curso', 'Una persona tomó la conversación'),
      (case when p.caso in ('insiste', 'interesado') then v_fin + interval '5 minutes' end, 'sistema', 'seguimiento', 'ninguno', 'activo', 'Contacto 2 programado'),
      (v_seg, 'sistema', 'seguimiento', 'ninguno', 'activo', 'Contacto 2 enviado'),
      (case when p.caso = 'seguimiento' then v_seg end, 'sistema', 'captacion', 'en_conversacion', 'en_seguimiento', 'Contacto 2 enviado'),
      (case when p.caso = 'caido' then v_seg + interval '24 hours' when p.caso = 'repesca' then v_seg + interval '24 hours' end, 'sistema', 'seguimiento', 'activo', case when p.caso = 'caido' then 'caido' else 'completado' end, 'Pasaron 24 horas sin respuesta')
    ) as e(at, actor, dim, de, a, motivo) where e.at is not null and e.at <= now();

    if p.caso = 'caido' then update public.opportunities set updated_at = least(v_seg + interval '24 hours', now()) where id = v_opp; end if;

    -- Seguimientos: enviados, vencidos y por venir.
    if p.caso in ('insiste', 'interesado') then
      insert into public.followup_tasks (rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, offset_hours, status, status_reason, line_id, created_at, updated_at)
      values (pg_temp.rubro(p.slug), v_opp, v_contact, v_conv, 2, v_fin, 72, v_prog, ((p.i - 1) % 4) * 9,
              case when p.caso = 'insiste' and p.i = 5 then 'conflicto' when p.caso = 'insiste' and p.i = 7 then 'a_revisar' else 'programada' end,
              case when p.caso = 'insiste' and p.i = 5 then 'El horario cae fuera de la franja de envío' when p.caso = 'insiste' and p.i = 7 then 'Meta no confirmó el envío' end, l.id, v_fin + interval '5 minutes', v_fin + interval '5 minutes');
    elsif v_seg is not null then
      insert into public.followup_tasks (rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, offset_hours, status, line_id, message_id, external_message_id, sent_at, created_at, updated_at)
      values (pg_temp.rubro(p.slug), v_opp, v_contact, v_conv, 2, v_u, 72, v_seg, 0, 'enviada', l.id, v_msg, v_wamid, v_seg, v_u + interval '5 minutes', v_seg);
      if v_prog is not null then
        insert into public.followup_tasks (rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, offset_hours, status, line_id, created_at, updated_at)
        values (pg_temp.rubro(p.slug), v_opp, v_contact, v_conv, 3, v_fin, 60, v_prog, 0, 'programada', l.id, v_fin + interval '5 minutes', v_fin + interval '5 minutes');
      end if;
    end if;

    if p.caso = 'detencion' then
      insert into public.contact_detentions (rubro_id, contact_id, phone_normalized, motive, motives, source, evidence, created_at, created_by)
      select pg_temp.rubro(p.slug), v_contact, v_tel, x.m, array[x.m], case when p.i = 2 then 'operador' else 'agente' end, jsonb_build_object('texto', txt[v_ult_ent]), v_u + interval '30 seconds', case when p.i = 2 then 'operador' else 'ia' end
      from (select case v_motivo_at when 'no_quiere_mensajes' then 'no_contacto' when 'abogado_existente' then 'abogado_existente' when 'numero_equivocado' then 'numero_equivocado' else 'necesidad_resuelta' end as m) x;
    end if;

    if v_captado is not null then
      insert into public.capture_events (event_key, rubro_id, opportunity_id, contact_id, conversation_id, actor, evidence, warnings, location_zone, created_at, evidence_message_id, call_quote, basis)
      values ('lab:' || p.n, pg_temp.rubro(p.slug), v_opp, v_contact, v_conv, v_actor, 'Aceptó la llamada: «' || txt[v_ult_ent] || '»', case v_zona when 'fuera' then '["Vive fuera de AMBA"]'::jsonb else '[]'::jsonb end, v_zona, v_captado, v_acepta, txt[v_ult_ent],
              case when v_actor = 'operador' then 'operador' else 'cita_textual' end);
    end if;

    insert into t_persona values (p.n, p.slug, v_area, p.caso, p.i, g.tema, v_nombre, v_contact, v_conv, v_opp, v_t0, v_u, v_fin, v_captado, v_camp_clave, v_acepta);
  end loop;
end $$;

-- Pendientes de enviar: la campaña que está saliendo, la pausada y el borrador.
insert into public.campaign_contacts (campaign_id, contact_id, status, queued_at)
select t.id, p.contact_id, 'pendiente', greatest(ct.created_at, coalesce(c.started_at, c.created_at))
from t_persona p
join public.contacts ct on ct.id = p.contact_id
join t_camp t on t.clave = case when p.slug = 'juridico' then case when p.i <= 22 then 'J' when p.i <= 30 then 'JB' end when p.slug = 'agencia_0km' and p.i <= 10 then 'A' end
join public.campaigns c on c.id = t.id
where p.caso = 'sin_contactar';

update public.opportunities o set campaign_id = cc.campaign_id from public.campaign_contacts cc join public.campaigns c on c.id = cc.campaign_id and c.status <> 'borrador' where cc.contact_id = o.contact_id and cc.status = 'pendiente';

update public.campaigns c set resultado_semana = 'avanzo', resultado_semana_nota = 'Varios comercios pidieron presupuesto.'
where c.resultado_semana = 'vendido' and not exists (select 1 from public.opportunities o where o.campaign_id = c.id and o.post_derivation_state = 'operacion_concretada');

update public.campaigns c set last_sent_at = x.ult from (select campaign_id, max(sent_at) as ult from public.campaign_contacts group by 1) x where x.campaign_id = c.id and x.ult is not null;

-- Filas de cada base: las creadas, más unas pocas repetidas e inválidas (como en una carga real).
insert into public.imported_base_rows (base_id, row_number, raw_data, status, contact_id, created_at, match_kind, previously_contacted)
select ct.imported_base_id, row_number() over (partition by ct.imported_base_id order by ct.created_at), jsonb_build_object('nombre', ct.full_name, 'telefono', ct.phone), 'creado', ct.id, ct.created_at, 'nuevo', false
from public.contacts ct where ct.imported_base_id is not null;

insert into public.imported_base_rows (base_id, row_number, raw_data, status, error, created_at, match_kind)
select b.id, 900 + s, jsonb_build_object('nombre', 'Fila de prueba ' || s, 'telefono', case when s <= 4 then '5491100000' || lpad((s * 9)::text, 3, '0') else 'sin dato' end),
       (case when s <= 4 then 'duplicado' else 'invalido' end)::public.import_row_status, case when s > 4 then 'El teléfono no es válido' end, now() - interval '30 days', case when s <= 4 then 'repetido_en_archivo' end
from public.imported_bases b cross join generate_series(1, 6) s;

update public.imported_bases b set created_rows = x.creadas, duplicate_rows = 4, invalid_rows = 2, total_rows = x.creadas + 6, created_at = x.desde - interval '6 minutes'
from (select imported_base_id as id, count(*)::int as creadas, min(created_at) as desde from public.contacts where imported_base_id is not null group by 1) x where x.id = b.id;

-- La carga de filas toca al contacto: se repone su última actividad.
update public.contacts ct set updated_at = o.updated_at, derived_at = o.derived_at, campaign_id = o.campaign_id from public.opportunities o where o.contact_id = ct.id;

-- Avisos de captado.
insert into public.capture_notices (capture_event_id, rubro_id, recipient_key, recipient_label, status, attempts, sent_at, created_at, updated_at, last_error)
select e.id, e.rubro_id, 'laboratorio', 'Avisos del laboratorio', x.st, 1, case when x.st = 'enviado' then e.created_at + interval '20 seconds' end, e.created_at, e.created_at + interval '20 seconds', case when x.st = 'error' then 'El destinatario no tiene la ventana abierta' end
from public.capture_events e cross join lateral (select case when e.event_key in (select 'lab:' || n from t_persona where caso = 'captado_nuevo' and i = 2) then 'error' else 'enviado' end as st) x;

insert into public.captados_revisiones (rubro_id, opportunity_id, capture_event_id, decision, nota, created_at)
select e.rubro_id, e.opportunity_id, e.id, 'confirmado', 'Revisado en el laboratorio', e.created_at + interval '1 day'
from public.capture_events e join t_persona p on p.opp_id = e.opportunity_id where p.caso = 'captado_resultado' and p.i <= 2;

-- ---------------------------------------------------------------------------
-- 6. Citas, recordatorios, incidencias, retenidos y avisos
-- ---------------------------------------------------------------------------

-- Pasadas: de los captados ya derivados.
insert into public.appointments (contact_id, conversation_id, area, studio_id, starts_at, ends_at, status, consultation_type, created_at, kind, opportunity_id)
select p.contact_id, p.conv_id, p.area::public.area_type, (select id from public.studios s where s.area = p.area::public.area_type order by s.name limit 1), x.ini, x.ini + interval '30 minutes',
       (case when p.i = 5 then 'ausente' when p.i = 3 then 'cancelada' else 'realizada' end)::public.appointment_status, 'Llamada con el equipo', p.captado_at, 'profesional', p.opp_id
from t_persona p
cross join lateral (select pg_temp.agenda(((p.captado_at at time zone 'America/Argentina/Buenos_Aires')::date - (now() at time zone 'America/Argentina/Buenos_Aires')::date) + 2, 10 + (p.n % 8) + 0.5) as ini) x
where p.caso = 'captado_resultado' order by p.n;

-- Próximas: hoy y los días que siguen.
insert into public.appointments (contact_id, conversation_id, area, studio_id, starts_at, ends_at, status, consultation_type, created_at, kind, opportunity_id, llamada_estado)
select p.contact_id, p.conv_id, p.area::public.area_type, (select id from public.studios s where s.area = p.area::public.area_type order by s.name limit 1), x.ini, x.ini + interval '30 minutes',
       (case when p.n % 3 = 0 then 'pendiente' else 'confirmada' end)::public.appointment_status, case p.slug when 'agencia_0km' then 'Visita al salón' when 'marketing' then 'Reunión por la propuesta' else 'Llamada con el equipo' end,
       p.u + interval '1 minute', case when p.caso = 'captado_nuevo' then 'llamada' when p.slug = 'juridico' and p.caso = 'interesado' then 'ia' else 'profesional' end, p.opp_id,
       case when p.caso = 'captado_nuevo' then case when p.n % 3 = 0 then 'a_confirmar' else 'confirmado' end end
from (select *, row_number() over (order by n) as orden from t_persona where caso in ('captado_nuevo', 'captado_derivado') or (caso = 'interesado' and i <= 2)) p
cross join lateral (select case when p.orden % 6 = 0 and extract(hour from now() at time zone 'America/Argentina/Buenos_Aires') between 7 and 17
  then date_trunc('hour', now()) + make_interval(hours => 1 + (p.orden % 4)::int) else pg_temp.agenda(1 + (p.orden % 6)::int, 10 + (p.orden % 9) + case when p.n % 2 = 0 then 0.5 else 0 end) end as ini) x order by p.n;

-- Dos citas reprogramadas: la original queda cancelada.
insert into public.appointments (contact_id, conversation_id, area, studio_id, starts_at, ends_at, status, consultation_type, created_at, kind, opportunity_id, reschedule_of)
select a.contact_id, a.conversation_id, a.area, a.studio_id, a.starts_at + a.corre, a.ends_at + a.corre, 'confirmada', a.consultation_type, now() - interval '3 hours', a.kind, a.opportunity_id, a.id
from (select *, row_number() over (partition by area order by starts_at, contact_id) as r, case when extract(dow from starts_at at time zone 'America/Argentina/Buenos_Aires') = 5 then interval '3 days' else interval '2 days' end as corre from public.appointments where kind = 'profesional' and starts_at > now()) a where a.r = 1 and a.area in ('civil', 'coberturas_medicas');
update public.appointments a set status = 'cancelada' where exists (select 1 from public.appointments b where b.reschedule_of = a.id);

insert into public.cita_tareas (appointment_id, rubro_id, opportunity_id, conversation_id, kind, origin, scheduled_at, status, sent_at)
select a.id, o.rubro_id, a.opportunity_id, a.conversation_id, k.kind, 'recordatorio_cita', a.starts_at - k.antes, case when a.starts_at - k.antes < now() then 'enviada' else 'programada' end, case when a.starts_at - k.antes < now() then a.starts_at - k.antes end
from public.appointments a join public.opportunities o on o.id = a.opportunity_id
cross join (values ('recordatorio_dia_antes', interval '24 hours'), ('recordatorio_1h', interval '1 hour')) as k(kind, antes)
where a.starts_at > now() and a.status = 'confirmada';

insert into public.admin_notifications (appointment_id, contact_id, area, message_body, sent, error, created_at)
select a.id, a.contact_id, a.area, 'Nueva cita agendada para el ' || to_char(a.starts_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI'), a.status <> 'pendiente', case when a.status = 'pendiente' then 'Sin destinatario con la ventana abierta' end, a.created_at
from public.appointments a where a.starts_at > now() and a.status <> 'cancelada';

insert into public.recordatorios (rubro_id, contact_id, conversation_id, texto, vence_at, estado, pospuesto_veces, hecho_at, archivado_at, motivo_archivo, origen, created_at, updated_at)
select pg_temp.rubro(p.slug), p.contact_id, p.conv_id, r.texto, r.vence, r.estado, r.veces, case when r.estado = 'hecho' then now() - interval '20 hours' end, case when r.estado = 'archivado' then now() - interval '2 days' end, case when r.estado = 'archivado' then 'Ya no hace falta' end, r.origen, now() - interval '4 days', now() - interval '20 hours'
from (values
  ('juridico', 'humano', 1, 'Llamarlo por los estudios médicos', now() - interval '5 hours', 'pendiente', 1, 'chat'),
  ('juridico', 'interesado', 1, 'Preguntarle si consiguió el telegrama', now() + interval '40 minutes', 'pendiente', 0, 'ficha'),
  ('juridico', 'captado_nuevo', 2, 'Confirmar el horario de la llamada', pg_temp.agenda(1, 11), 'pendiente', 0, 'hoy'),
  ('juridico', 'captado_derivado', 1, 'Ver si ya hablaron con la guardia', now() - interval '1 day', 'hecho', 0, 'ficha'),
  ('coberturas_medicas', 'interesado', 1, 'Pasarle la comparación de planes', now() - interval '2 hours', 'pendiente', 0, 'chat'),
  ('coberturas_medicas', 'humano', 2, 'Consultar por el tratamiento del nene', pg_temp.agenda(2, 16), 'pendiente', 0, 'ficha'),
  ('agencia_0km', 'interesado', 2, 'Avisarle cuando entre el modelo que busca', now() + interval '30 minutes', 'pendiente', 2, 'chat'),
  ('agencia_0km', 'perdido', 1, 'Volver a escribirle el mes que viene', now() - interval '3 days', 'archivado', 0, 'ficha'),
  ('marketing', 'pide_persona', 1, 'Mandarle ejemplos de trabajos', now() - interval '3 hours', 'pendiente', 0, 'chat'),
  ('marketing', 'interesado', 2, 'Llamar por el presupuesto', pg_temp.agenda(3, 10), 'pendiente', 0, 'hoy')
) as r(slug, caso, i, texto, vence, estado, veces, origen)
join t_persona p on p.slug = r.slug and p.caso = r.caso and p.i = r.i;

insert into public.incidences (rubro_id, kind, contact_id, opportunity_id, conversation_id, affected_count, detail, status, created_at, created_by, resolved_at, resolved_by, resolution_note)
select pg_temp.rubro(p.slug), x.kind, p.contact_id, p.opp_id, p.conv_id, 1, jsonb_build_object('texto', x.texto), x.estado, now() - x.hace, x.quien, case when x.estado <> 'abierta' then now() - x.hace / 2 end, case when x.estado <> 'abierta' then 'operador' end, case when x.estado <> 'abierta' then 'Revisado: no hizo falta nada más' end
from (values
  ('juridico', 'detencion', 1, 'amenaza_legal', 'Dijo que nos va a denunciar por escribirle sin permiso', 'abierta', interval '1 day', 'ia'),
  ('juridico', 'detencion', 3, 'numero_tercero', 'El número es de otra persona', 'abierta', interval '3 days', 'ia'),
  ('juridico', 'viejo', 1, 'ultimo_mensaje_sin_respuesta', 'Escribió y nadie le contestó', 'abierta', interval '8 days', 'sistema'),
  ('juridico', 'captado_resultado', 5, 'queja_cliente_captado', 'Se quejó porque la llamada llegó tarde', 'abierta', interval '2 days', 'operador'),
  ('juridico', 'perdido', 2, 'pregunta_origen_datos', 'Preguntó de dónde sacamos su número', 'resuelta', interval '9 days', 'ia'),
  ('coberturas_medicas', 'detencion', 1, 'pregunta_origen_datos', 'Preguntó de dónde sacamos su número', 'abierta', interval '4 days', 'ia'),
  ('coberturas_medicas', 'viejo', 1, 'ultimo_mensaje_sin_respuesta', 'Escribió y nadie le contestó', 'abierta', interval '9 days', 'sistema'),
  ('coberturas_medicas', 'detencion', 3, 'numero_tercero', 'El número es de otra persona', 'descartada', interval '12 days', 'ia'),
  ('agencia_0km', 'detencion', 1, 'solicitud_supresion_datos', 'Pidió que borremos sus datos', 'abierta', interval '20 hours', 'ia'),
  ('agencia_0km', 'viejo', 1, 'ultimo_mensaje_sin_respuesta', 'Escribió y nadie le contestó', 'abierta', interval '10 days', 'sistema'),
  ('marketing', 'detencion', 1, 'pregunta_origen_datos', 'Preguntó cómo conseguimos el teléfono del local', 'abierta', interval '2 days', 'ia'),
  ('marketing', 'perdido', 1, 'otro', 'Pidió que le escriban a otro número', 'resuelta', interval '14 days', 'operador')
) as x(slug, caso, i, kind, texto, estado, hace, quien)
join t_persona p on p.slug = x.slug and p.caso = x.caso and p.i = x.i;

insert into public.webhook_quarantine (received_at, source, reason, account_id, payload, detail, reviewed_at, reviewed_action, note, rubro_id)
select now() - q.hace, 'whatsapp', q.motivo, 'WABA-FALSA-LAB',
       jsonb_build_object('object', 'whatsapp_business_account', 'entry', jsonb_build_array(jsonb_build_object('id', 'WABA-FALSA-LAB', 'changes', jsonb_build_array(jsonb_build_object('field', 'messages', 'value',
         case when q.texto is null then jsonb_build_object('statuses', jsonb_build_array(jsonb_build_object('id', 'wamid.LABRET' || q.o, 'status', 'delivered')))
              else jsonb_build_object('contacts', jsonb_build_array(jsonb_build_object('wa_id', q.tel, 'profile', jsonb_build_object('name', q.nombre))),
                                      'messages', jsonb_build_array(jsonb_build_object('id', 'wamid.LABRET' || q.o, 'from', q.tel, 'type', 'text', 'text', jsonb_build_object('body', q.texto)))) end))))),
       q.detalle, case when q.accion is not null then now() - q.hace / 2 end, q.accion, case when q.accion is not null then 'Revisado en el laboratorio' end, pg_temp.rubro(q.slug)
from (values
  (1, 'juridico', interval '3 hours', 'error_procesamiento', '5491100000801', 'Irene Barros', 'Hola, ¿me pueden ayudar con un despido?', 'El bot no pudo responder a tiempo', null),
  (2, 'juridico', interval '7 hours', 'error_procesamiento', '5491100000802', 'Tomás Rivero', 'Buenas, tuve un accidente en la obra', 'El bot no pudo responder a tiempo', null),
  (3, 'juridico', interval '2 days', 'firma_invalida', null, null, null, 'La firma no coincide con la clave cargada', null),
  (4, 'coberturas_medicas', interval '11 hours', 'error_procesamiento', '5491100000803', 'Elsa Molina', '¿Tienen planes para dos personas?', 'El bot no pudo responder a tiempo', null),
  (5, 'marketing', interval '26 hours', 'error_procesamiento', '5491100000804', 'Vivero Las Tres Marías', 'Hola, quería consultar por la página', 'La base tardó demasiado en contestar', null),
  (6, null, interval '3 days', 'linea_no_asignada', '5491100000805', 'Raúl Cejas', 'Hola, ¿es acá?', 'La línea no está asignada a ningún perfil', null),
  (7, 'juridico', interval '6 days', 'error_procesamiento', '5491100000806', 'Nélida Funes', 'Gracias por responder', 'El bot no pudo responder a tiempo', 'reprocesado'),
  (8, 'agencia_0km', interval '8 days', 'firma_ausente', null, null, null, 'El evento llegó sin firma', 'descartado')
) as q(o, slug, hace, motivo, tel, nombre, texto, detalle, accion);

-- Turnos del bot: uno por cada respuesta automática, para Salud, velocidad y gasto de la IA.
insert into public.agent_turn_logs (opportunity_id, conversation_id, rubro_id, proveedor, modelo_pedido, modelo_respuesta, llamadas, tokens_entrada, tokens_salida, costo_usd, latencia_ms, resultado, uso, created_at)
select o.id, m.conversation_id, o.rubro_id, 'gemini', 'modelo-de-laboratorio', 'modelo-de-laboratorio', 1, 2600 + (random() * 2400)::int, 60 + (random() * 140)::int, round((0.0012 + random() * 0.0026)::numeric, 6), 1900 + (power(random(), 3) * 9000)::int, 'enviado', 'conversacion', m.created_at
from public.messages m join public.opportunities o on o.conversation_id = m.conversation_id
where m.origin = 'respuesta_entrante' order by m.external_message_id;
insert into public.agent_turn_logs (opportunity_id, conversation_id, rubro_id, proveedor, modelo_pedido, llamadas, latencia_ms, resultado, error, uso, created_at)
select p.opp_id, p.conv_id, pg_temp.rubro(p.slug), 'gemini', 'modelo-de-laboratorio', 1, 15000, x.res, x.err, 'conversacion', p.u + interval '40 seconds'
from (values ('juridico', 'te_escribio', 2, 'error', 'La respuesta tardó más de 15 segundos'), ('coberturas_medicas', 'te_escribio', 1, 'retenido', 'La respuesta nombraba un precio'), ('juridico', 'viejo', 2, 'error', 'La respuesta tardó más de 15 segundos'), ('marketing', 'viejo', 1, 'retenido', 'La respuesta nombraba un precio')) as x(slug, caso, i, res, err)
join t_persona p on p.slug = x.slug and p.caso = x.caso and p.i = x.i;

-- Piezas de redes, para que Perfiles y Redes tengan calendario.
insert into public.content_pieces (rubro_id, canal, formato, titulo, texto, estado, programada_para, publicada_at, dedupe_key, proveedor, created_by, created_at, updated_at, motivo)
select pg_temp.rubro(v.slug), v.canal, v.formato, v.titulo, v.texto, v.estado, case when v.estado in ('programada', 'publicada') then pg_temp.agenda(v.dia, 18) end, case when v.estado = 'publicada' then pg_temp.agenda(v.dia, 18) end, 'lab-' || v.slug || '-' || v.o, 'manual', 'sistema', now() - interval '16 days', now() - interval '1 day', case when v.estado = 'retenida' then 'Falta revisar el texto' end
from (values
  (1, 'juridico', 'instagram', 'carrusel', 'Qué hacer después de un accidente de trabajo', 'Tres pasos simples para los primeros días.', 'publicada', -9),
  (2, 'juridico', 'instagram', 'video', 'Me despidieron: ¿qué guardo?', 'Una lista corta de papeles que conviene tener.', 'programada', 1),
  (3, 'juridico', 'facebook', 'post', 'Trabajo sin registrar', 'Qué mensajes sirven como prueba.', 'programada', 3),
  (4, 'juridico', 'instagram', 'historia', 'Preguntas frecuentes', 'Contestamos las consultas de la semana.', 'borrador', 0),
  (1, 'coberturas_medicas', 'instagram', 'carrusel', 'Monotributo y cobertura', 'Cómo se usa el aporte.', 'publicada', -6),
  (2, 'coberturas_medicas', 'facebook', 'post', 'Cambiar de plan sin apuro', 'Qué mirar antes de decidir.', 'programada', 2),
  (3, 'coberturas_medicas', 'instagram', 'video', 'Cobertura para mayores', 'Lo que conviene preguntar.', 'retenida', 0),
  (1, 'agencia_0km', 'instagram', 'post', 'Tu primer 0 km', 'Qué papeles hacen falta.', 'publicada', -5),
  (2, 'agencia_0km', 'instagram', 'video', 'Entregá tu usado', 'Cómo se tasa.', 'programada', 4),
  (1, 'marketing', 'instagram', 'video', 'Tres errores en la ficha del negocio', 'Y cómo arreglarlos hoy.', 'publicada', -3),
  (2, 'marketing', 'instagram', 'carrusel', 'Qué publicar cuando no hay ideas', 'Cinco disparadores para comercios.', 'programada', 1),
  (3, 'marketing', 'facebook', 'post', 'Responder rápido vende', 'Por qué importa la primera hora.', 'lista', 0)
) as v(o, slug, canal, formato, titulo, texto, estado, dia);

-- ---------------------------------------------------------------------------
-- 7. Marketing: prospectos analizados, lugares extraídos y presupuestos
-- ---------------------------------------------------------------------------

insert into public.marketing_extracciones (nombre_base, tipo_negocio, zonas, cantidad_max, estado, base_id, encontrados, creados, duplicados, invalidos, created_at, started_at, finished_at, error)
select v.nombre, v.tipo, v.zonas, v.tope, v.estado, case when v.estado = 'listo' then (select id from public.imported_bases where area = 'marketing' limit 1) end, v.enc, v.cre, v.dup, v.inv, now() - v.hace, now() - v.hace + interval '1 minute', case when v.estado <> 'ejecutando' then now() - v.hace + interval '9 minutes' end, case when v.estado = 'error' then 'El proveedor no respondió' end
from (values
  ('Comercios de zona norte', 'comercios', array['Zona norte'], 60, 'listo', 58, (select created_rows from public.imported_bases where area = 'marketing' limit 1), 4, 2, interval '40 days'),
  ('Gastronomía de zona oeste', 'locales de comida', array['Zona oeste'], 80, 'ejecutando', 21, 0, 0, 0, interval '6 minutes'),
  ('Talleres de zona sur', 'talleres mecánicos', array['Zona sur', 'Centro'], 40, 'error', 0, 0, 0, 0, interval '5 days')
) as v(nombre, tipo, zonas, tope, estado, enc, cre, dup, inv, hace);

insert into public.marketing_scrape_jobs (rubro, zona, cantidad, status, attempts, result, error, created_at, started_at, finished_at)
values ('comercios', 'Zona norte', 60, 'listo', 1, '{"encontrados":58}', null, now() - interval '40 days', now() - interval '40 days', now() - interval '40 days' + interval '9 minutes'),
       ('locales de comida', 'Zona oeste', 80, 'ejecutando', 1, null, null, now() - interval '6 minutes', now() - interval '5 minutes', null),
       ('talleres mecánicos', 'Zona sur', 40, 'error', 3, null, 'El proveedor no respondió', now() - interval '5 days', now() - interval '5 days', now() - interval '5 days' + interval '4 minutes');

insert into public.marketing_leads (contact_id, source_kind, source_detail, place_id, website, maps_data, analysis_status, analysis_error, analysis, analyzed_at, lead_score, priority, hook, summary, outreach_status, first_contacted_at, last_outbound_at, last_inbound_at,
  followup_count, next_followup_at, closed_at, closed_reason, created_at, updated_at, sale_stage, accepted_at, proposal_at, closed_won_at, extraction_id)
select p.contact_id, case when c.source = 'google_maps' then 'scraper' else 'directa' end, case when c.source = 'google_maps' then 'Google Maps' else 'WhatsApp' end, case when c.source = 'google_maps' then 'lab-lugar-' || lpad(p.n::text, 4, '0') end, null,
  case when c.source = 'google_maps' then jsonb_build_object('rating', round((3.4 + (p.n % 16) / 10.0)::numeric, 1), 'ratingCount', 6 + (p.n * 17) % 190, 'photosCount', (p.n * 5) % 40, 'verified', p.n % 3 <> 0, 'hasHours', p.n % 4 <> 0, 'businessStatus', 'OPERATIONAL', 'categories', jsonb_build_array(split_part(p.nombre, ' ', 1)), 'address', 'Calle Inventada ' || (100 + p.n * 3) || ', zona norte', 'description', null, 'facebook', null, 'instagram', null, 'email', null, 'mapsUrl', null, 'rubro_buscado', 'comercios', 'zona_buscada', 'Zona norte') else '{}'::jsonb end,
  e.est, case when e.est = 'error' then 'No se pudo completar el análisis' end,
  case when e.est = 'listo' then jsonb_build_object('version', 1, 'tiene_sitio_web', false, 'web', null, 'hallazgos', jsonb_build_array(
      jsonb_build_object('codigo', 'sin_web', 'area', 'web', 'severidad', 'alta', 'peso', 30, 'problema', 'No tiene sitio web', 'impacto', 'Quien lo busca no encuentra qué ofrece', 'mejora', 'Una página simple con fotos y botón a WhatsApp', 'gancho', 'tu negocio todavía no tiene página'),
      jsonb_build_object('codigo', 'pocas_resenas', 'area', 'google_maps', 'severidad', 'media', 'peso', 15, 'problema', 'Tiene pocas reseñas', 'impacto', 'Aparece más abajo en las búsquedas cercanas', 'mejora', 'Pedir reseñas a los clientes de siempre', 'gancho', 'tenés menos reseñas que otros de la zona')),
    'puntos_clave', jsonb_build_array('Sin página propia', 'Buena ubicación', 'Pocas reseñas'), 'servicios_sugeridos', jsonb_build_array('Sitio web', 'Redes sociales'), 'generado_con_ia', false) else '{}'::jsonb end,
  case when e.est = 'listo' then c.created_at + interval '20 minutes' end, case when e.est = 'listo' then 35 + (p.n * 13) % 60 end,
  case when e.est = 'listo' then case when 35 + (p.n * 13) % 60 >= 72 then 'alta' when 35 + (p.n * 13) % 60 >= 50 then 'media' else 'baja' end end,
  case when e.est = 'listo' then 'tu negocio todavía no tiene página' end, case when e.est = 'listo' then 'Comercio con buena ubicación y poca presencia en internet.' end,
  case when p.caso = 'sin_contactar' then 'sin_contactar' when p.caso in ('sin_respuesta', 'error', 'caido') then 'contactado' when p.caso = 'repesca' then 'repesca' when p.caso = 'detencion' then 'baja' when p.caso = 'perdido' then 'no_interesado' when p.caso like 'captado%' then 'cerrado' else 'respondio' end,
  case when p.caso <> 'error' then p.t0 end, o.last_outbound_at, o.last_inbound_at, case when p.caso in ('caido', 'repesca', 'seguimiento') then 1 else 0 end, o.followup_next_at,
  case when p.caso in ('perdido', 'detencion') or p.caso like 'captado%' then p.fin end, case when p.caso = 'perdido' then 'No le interesa por ahora' when p.caso = 'detencion' then 'Pidió no recibir mensajes' when p.caso like 'captado%' then 'Aceptó avanzar' end,
  c.created_at, o.updated_at,
  case when p.caso in ('perdido', 'detencion') then 'no_interesado' when p.caso = 'captado_resultado' then 'cerrado' when p.caso = 'captado_derivado' then 'presupuesto_enviado' when p.caso = 'captado_nuevo' then 'presupuesto_pedido' when p.caso = 'interesado' then 'presupuesto_enviado' when p.caso = 'pide_persona' then 'presupuesto_pedido' when p.caso = 'posible' then 'propuesta' when p.caso in ('humano', 'hablando') then 'analisis' else 'apertura' end,
  case when p.caso in ('interesado', 'pide_persona', 'posible') or p.caso like 'captado%' then p.u end, case when p.caso in ('interesado', 'posible') or p.caso like 'captado%' then p.u + interval '30 minutes' end, case when p.caso = 'captado_resultado' then o.post_derivation_at end,
  case when c.source = 'google_maps' then (select id from public.marketing_extracciones where estado = 'listo' limit 1) end
from t_persona p join public.contacts c on c.id = p.contact_id join public.opportunities o on o.id = p.opp_id
cross join lateral (select case when c.source <> 'google_maps' then 'omitido' when p.caso = 'sin_contactar' and p.i <= 3 then 'pendiente' when p.caso = 'sin_contactar' and p.i = 4 then 'error' else 'listo' end as est) e
where p.slug = 'marketing' order by p.n;

insert into public.scraped_places (area, place_id, contact_id, base_id, created_at)
select 'marketing', l.place_id, l.contact_id, c.imported_base_id, l.created_at from public.marketing_leads l join public.contacts c on c.id = l.contact_id where l.place_id is not null;
insert into public.scraped_places (area, place_id, created_at) select 'marketing', 'lab-lugar-sin-telefono-' || s, now() - interval '40 days' from generate_series(1, 6) s;

insert into public.marketing_budgets (lead_id, contact_id, opportunity_id, conversation_id, estado, pedido_at, detalle_pedido, servicios, presupuesto_mencionado, urgencia, monto, moneda, alcance, plazo_entrega, listo_at, enviado_at, enviado_via, respuesta_at, resultado_detalle, created_at, updated_at)
select l.id, p.contact_id, p.opp_id, p.conv_id, b.estado, x.ped, b.detalle, b.serv, b.menc, b.urg, b.monto, 'ARS', b.alcance, b.plazo,
       case when b.estado not in ('pedido') then x.ped + (now() - x.ped) * 0.2 end, case when b.estado in ('enviado', 'aprobado', 'rechazado', 'sin_respuesta') then x.ped + (now() - x.ped) * 0.3 end, case when b.estado in ('enviado', 'aprobado', 'rechazado', 'sin_respuesta') then b.via end,
       case when b.estado in ('aprobado', 'rechazado') then x.ped + (now() - x.ped) * 0.6 end, b.res, x.ped, case when b.estado = 'pedido' then x.ped else x.ped + (now() - x.ped) * 0.6 end
from (values
  ('pide_persona', 1, 'pedido', 'Manejo de redes para el local y respuestas ordenadas', array['Redes sociales'], null, 'Esta semana', null, null, null, null, null),
  ('pide_persona', 2, 'pedido', 'Página con fotos y botón a WhatsApp', array['Sitio web'], 'Algo accesible', null, null, null, null, null, null),
  ('captado_nuevo', 1, 'pedido', 'Anuncios para vender más los fines de semana', array['Anuncios'], null, 'Lo antes posible', null, null, null, null, null),
  ('captado_nuevo', 2, 'listo', 'Página y redes para arrancar', array['Sitio web', 'Redes sociales'], null, null, 480000, 'Página de una sección y 8 piezas por mes', '20 días', null, null),
  ('interesado', 1, 'enviado', 'Redes con dos publicaciones por semana', array['Redes sociales'], null, null, 260000, '8 piezas por mes', '7 días', 'ventana', null),
  ('interesado', 2, 'enviado', 'Página para pedir presupuesto', array['Sitio web'], null, null, 390000, 'Página con formulario', '15 días', 'ventana', null),
  ('captado_derivado', 1, 'aprobado', 'Redes y ficha del negocio', array['Redes sociales', 'Ficha del negocio'], null, null, 310000, '8 piezas por mes y ficha al día', '10 días', 'ventana', 'Aprobó y quiere empezar el lunes'),
  ('captado_resultado', 1, 'aprobado', 'Página completa', array['Sitio web'], null, null, 540000, 'Página con catálogo', '25 días', 'plantilla', 'Aprobó y pagó la seña'),
  ('perdido', 1, 'rechazado', 'Anuncios por un mes', array['Anuncios'], 'Menos de lo cotizado', null, 350000, 'Un mes de anuncios', '5 días', 'ventana', 'Le pareció caro'),
  ('perdido', 2, 'sin_respuesta', 'Redes sociales', array['Redes sociales'], null, null, 240000, '6 piezas por mes', '7 días', 'plantilla', null)
) as b(caso, i, estado, detalle, serv, menc, urg, monto, alcance, plazo, via, res)
join t_persona p on p.slug = 'marketing' and p.caso = b.caso and p.i = b.i join public.marketing_leads l on l.contact_id = p.contact_id
cross join lateral (select p.u + interval '3 minutes' as ped) x;

update public.marketing_leads l set budget_requested_at = b.pedido_at, budget_sent_at = b.enviado_at from public.marketing_budgets b where b.lead_id = l.id;

insert into public.marketing_events (lead_id, contact_id, event_type, detail, created_at)
select l.id, l.contact_id, e.tipo, e.det, e.at
from public.marketing_leads l join t_persona p on p.contact_id = l.contact_id
cross join lateral (values
  ('analizado', '{}'::jsonb, l.analyzed_at), ('mensaje_inicial', '{}'::jsonb, l.first_contacted_at),
  ('respondio', jsonb_build_object('estado_previo', case when p.caso = 'interesado' and p.i = 1 then 'repesca' else 'contactado' end), case when p.camp is not null then p.u end),
  ('escalado_a_humano', '{}'::jsonb, case when p.caso in ('pide_persona', 'humano') then p.u end), ('repesca_enviada', '{}'::jsonb, case when p.caso in ('repesca', 'caido') then p.fin end),
  ('aprobado', '{}'::jsonb, case when p.caso like 'captado%' then p.captado_at end), ('no_interesado', '{}'::jsonb, case when p.caso = 'perdido' then p.u end)
) as e(tipo, det, at) where e.at is not null;

-- ---------------------------------------------------------------------------
-- 8. Cerebro, decisiones, Oficina y charlas con el asistente
-- ---------------------------------------------------------------------------

insert into public.cerebro_bitacora (pieza, rol, rubro_id, que_hizo, que_aprendio, pendiente, created_at)
select v.pieza, v.rol, pg_temp.rubro(v.slug), v.hizo, v.aprendio, v.pend, now() - v.hace
from (values
  ('jarvis', null, 'juridico', 'Armó el parte de la mañana con quiénes esperan respuesta', 'Los accidentes de trabajo contestan más a la tarde', null, interval '50 minutes'),
  ('oficina', 'redactor-informes', null, 'Entregó el resumen semanal de los cuatro perfiles', null, 'Que los dueños lo revisen', interval '3 hours'),
  ('panel', null, 'agencia_0km', 'Se pausó la campaña de 0 km', null, 'Cargar los precios nuevos antes de reanudar', interval '53 hours'),
  ('empresa', 'vigia-cifras', 'coberturas_medicas', 'Revisó qué preguntan los monotributistas', 'Casi todos quieren saber si pueden usar el aporte', null, interval '1 day'),
  ('agente', 'qa', 'juridico', 'Revisó las respuestas del bot sobre plazos de reclamo', 'Conviene pedir la fecha del alta antes de ofrecer la llamada', null, interval '30 hours'),
  ('chat_claude', null, 'marketing', 'Preparó tres ideas de contenido para comercios', null, null, interval '2 days'),
  ('claude_code', 'front-end', null, 'Ordenó la lista de campañas', null, null, interval '3 days'),
  ('oficina', 'guionista', 'juridico', 'Escribió el guion del video sobre despidos', 'Abrir con una pregunta concreta', 'Grabar la voz', interval '4 days'),
  ('empresa', 'conversion', 'marketing', 'Revisó el formulario de contacto', 'Menos campos, más consultas', null, interval '5 days'),
  ('jarvis', null, 'coberturas_medicas', 'Avisó de una persona que esperaba hacía dos horas', null, null, interval '6 days'),
  ('panel', null, 'marketing', 'Terminó la campaña de comercios de zona norte', 'Los talleres casi no contestan', null, interval '8 days'),
  ('agente', 'control-calidad', null, 'Repasó los motivos de los perdidos del mes', 'La mayoría lo deja para más adelante', null, interval '11 days')
) as v(pieza, rol, slug, hizo, aprendio, pend, hace);

insert into public.cerebro_conocimiento (rubro_id, tipo, titulo, contenido, fuente, created_at)
select pg_temp.rubro(v.slug), v.tipo, v.titulo, v.cont, 'Laboratorio', now() - v.hace
from (values
  ('juridico', 'regla', 'Pedir la fecha del alta', 'Antes de ofrecer la llamada por un accidente de trabajo, preguntá cuándo le dieron el alta.', interval '2 days'),
  ('juridico', 'nota', 'Papeles que más piden', 'Telegrama, recibos de sueldo, estudios médicos y parte del hospital.', interval '6 days'),
  ('coberturas_medicas', 'regla', 'No prometer coberturas', 'El bot compara y deriva. La cobertura exacta la confirma el asesor.', interval '9 days'),
  ('coberturas_medicas', 'aprendizaje', 'Monotributistas contestan rápido', 'En la última campaña, la mayoría de los que respondieron lo hizo el mismo día.', interval '4 days'),
  ('agencia_0km', 'nota', 'Usados que se toman', 'Hasta diez años de antigüedad y con la verificación al día.', interval '12 days'),
  ('marketing', 'aprendizaje', 'El presupuesto en el día', 'Quien recibe el presupuesto el mismo día contesta más.', interval '7 days'),
  ('marketing', 'documento', 'Qué incluye cada servicio', 'Redes: piezas y respuestas. Página: armado y carga inicial. Anuncios: armado y seguimiento.', interval '15 days'),
  (null, 'regla', 'Cada rubro por separado', 'Nada de un perfil se muestra ni se comenta desde otro.', interval '20 days')
) as v(slug, tipo, titulo, cont, hace);

insert into public.cerebro_pendientes (columna, texto, rubro_id, urgente, estado, respuesta, origen, created_at, cerrado_at)
values ('duenos', 'Elegir el destino de los captados penales del fin de semana', pg_temp.rubro('juridico'), true, 'abierto', null, 'laboratorio', now() - interval '1 day', null),
       ('pregunta', '¿Reanudamos la campaña de 0 km con los precios nuevos?', pg_temp.rubro('agencia_0km'), false, 'abierto', null, 'laboratorio', now() - interval '2 days', null),
       ('despues', 'Probar un segundo guion para familias', pg_temp.rubro('coberturas_medicas'), false, 'abierto', null, 'laboratorio', now() - interval '5 days', null),
       ('pregunta', '¿Mandamos presupuestos también los sábados?', pg_temp.rubro('marketing'), false, 'hecho', 'Sí, hasta el mediodía', 'laboratorio', now() - interval '9 days', now() - interval '7 days'),
       ('duenos', 'Confirmar el horario de la guardia laboral', pg_temp.rubro('juridico'), false, 'hecho', 'De 9 a 19', 'laboratorio', now() - interval '12 days', now() - interval '10 days');

-- Informes: las cifras salen de lo sembrado, así coinciden con Resultados.
insert into public.cerebro_informes (semana, version, titulo, texto, cifras, origen, created_at)
select s.lunes, 1, 'Informe semanal del panel · del ' || to_char(s.lunes, 'DD/MM') || ' al ' || to_char(s.lunes + 7, 'DD/MM'),
       'Semana del ' || to_char(s.lunes, 'DD/MM') || ' al ' || to_char(s.lunes + 7, 'DD/MM') || '. Solo cifras agregadas, sin datos de personas.' || E'\n\n## Velocidad\n- Latido del servidor (tareas automáticas): 8,4 s la última vuelta.\n\n## Captación por rubro\n' || string_agg('- ' || r.name || ': ' || x.env || ' enviados, ' || x.resp || ' respondieron, ' || x.cap || ' captados y ' || x.der || ' derivados.', E'\n' order by r.sort_order),
       jsonb_build_object('desde', s.d, 'hasta', s.h, 'latidoMs', 8420, 'aprendizajes', '[]'::jsonb, 'totalCaptados', sum(x.cap), 'rubros', jsonb_object_agg(r.slug, jsonb_build_object('bots', null, 'captacion', jsonb_build_object('enviados', x.env, 'respondieron', x.resp, 'captados', x.cap, 'captadosAntes', null, 'citas', x.cit, 'citasAntes', null, 'derivados', x.der)))), 'cron', s.h + interval '9 hours'
from (select l.lunes, l.lunes::timestamp at time zone 'America/Argentina/Buenos_Aires' as d, (l.lunes + 7)::timestamp at time zone 'America/Argentina/Buenos_Aires' as h
        from (select date_trunc('week', now() at time zone 'America/Argentina/Buenos_Aires')::date - 7 * k as lunes from generate_series(1, 3) k) l) s
cross join public.rubros r
cross join lateral (select
    (select count(*) from public.campaign_contacts cc join public.campaigns c on c.id = cc.campaign_id join public.profile_lines pl on pl.id = c.line_id where pl.rubro_id = r.id and cc.sent_at >= s.d and cc.sent_at < s.h) as env,
    (select count(distinct m.conversation_id) from public.messages m join public.opportunities o on o.conversation_id = m.conversation_id where o.rubro_id = r.id and m.direction = 'entrante' and m.created_at >= s.d and m.created_at < s.h) as resp,
    (select count(*) from public.opportunities o where o.rubro_id = r.id and o.captured_at >= s.d and o.captured_at < s.h) as cap,
    (select count(*) from public.opportunities o where o.rubro_id = r.id and o.derived_at >= s.d and o.derived_at < s.h) as der,
    (select count(*) from public.appointments a join public.opportunities o on o.id = a.opportunity_id where o.rubro_id = r.id and a.created_at >= s.d and a.created_at < s.h and a.status <> 'cancelada') as cit) x
where s.h + interval '9 hours' <= now()
group by s.lunes, s.d, s.h;

insert into public.cerebro_preguntas (pregunta, respuesta, fuentes, con_ia, costo_usd, rubro_id, created_at)
values ('¿Qué papeles pedimos por un accidente de trabajo?', 'Estudios médicos, el alta y el parte del hospital si hubo guardia.', '[{"titulo":"Papeles que más piden"}]', true, 0.0021, pg_temp.rubro('juridico'), now() - interval '7 hours'),
       ('¿Qué usados se toman?', 'Hasta diez años de antigüedad y con la verificación al día.', '[{"titulo":"Usados que se toman"}]', false, 0, pg_temp.rubro('agencia_0km'), now() - interval '3 days');

insert into public.cerebro_ordenes (clave, tipo, organo, rubro, rango, gravedad, titulo, motivo, costo_ia_usd, envios, necesita_directorio, quien, estado, resultado, created_at, updated_at)
select 'lab-orden-' || v.o, v.tipo, v.organo, v.rubro, 3, v.grav, v.titulo, v.motivo, 0.01, v.envios, v.dire, v.quien, v.estado, v.res, now() - v.hace, now() - v.hace + interval '10 minutes'
from (values
  (1, 'recontactar', 'motor_campanas', 'juridico', 2, 'Recontactar a los que dejaron de responder', 'Hay personas que contestaron y se enfriaron', 8, false, 'cerebro', 'ejecutada', 'Se programaron los seguimientos', interval '20 hours'),
  (2, 'trabajo_rol', 'rol_empresa', 'marketing', 2, 'Revisar por qué los talleres no contestan', 'La campaña cerró con pocas respuestas de ese rubro', 0, false, 'cerebro', 'aprobada', null, interval '9 hours'),
  (3, 'lanzar_campana', 'motor_campanas', 'coberturas_medicas', 3, 'Segunda tanda para familias', 'La base nueva todavía no recibió mensajes', 20, true, 'directorio', 'rechazada', 'Falta revisar el texto de la plantilla', interval '2 days'),
  (4, 'subir_plantilla', 'plantilla_meta', 'marketing', 2, 'Plantilla para locales de comida', 'Hace falta un texto propio para ese público', 0, true, 'directorio', 'aprobada', 'Quedó pendiente de aprobación en Meta', interval '4 days'),
  (5, 'cambiar_bot', 'version_bot', 'juridico', 2, 'Preguntar la fecha del alta', 'Se perdía tiempo en la llamada', 0, true, 'directorio', 'ejecutada', 'El bot ya lo pregunta', interval '6 days')
) as v(o, tipo, organo, rubro, grav, titulo, motivo, envios, dire, quien, estado, res, hace);
insert into public.cerebro_directorio_votos (orden_id, miembro, a_favor, porque, created_at)
select o.id, m.miembro, case when o.estado = 'rechazada' then m.miembro = 'jefe-captacion' else m.miembro <> 'jefe-tecnologia' or o.clave = 'lab-orden-5' end, case when o.estado = 'rechazada' and m.miembro <> 'jefe-captacion' then 'Primero hay que revisar el texto' else 'Aporta y se puede volver atrás' end, o.created_at + interval '4 minutes'
from public.cerebro_ordenes o cross join (values ('jefe-captacion'), ('jefe-marca'), ('jefe-tecnologia')) as m(miembro) where o.quien = 'directorio';

insert into public.empresa_arnes_acciones (accion, rubro, rol, permitida, motivo, cantidad, created_at)
values ('recontactar', 'juridico', 'jefe-captacion', true, null, 8, now() - interval '20 hours'), ('lanzar_campana', 'coberturas_medicas', 'jefe-captacion', false, 'El directorio la rechazó', 20, now() - interval '2 days'), ('subir_plantilla', 'marketing', 'jefe-marca', true, null, 1, now() - interval '4 days');

insert into public.decisiones_dueno (perfil, clave, tipo, titulo, detalle, estado, origen, decidido_at, decidido_por, creado_at)
values ('general', 'lab-horario-guardia', 'propuesta', 'Atender los sábados hasta las 14', 'Los sábados escriben personas que hoy esperan hasta el lunes.', 'pendiente', 'laboratorio', null, null, now() - interval '1 day'),
       ('juridico', 'lab-segunda-tanda', 'propuesta', 'Lanzar la segunda tanda de despidos', 'El borrador está listo, con 8 personas cargadas. No sale nada hasta que la lances vos.', 'pendiente', 'laboratorio', null, null, now() - interval '20 hours'),
       ('juridico', 'lab-guardia-penal', 'propuesta', 'Sumar una guardia penal de fin de semana', 'Llegan consultas penales los domingos y nadie las toma.', 'pendiente', 'laboratorio', null, null, now() - interval '3 days'),
       ('coberturas_medicas', 'lab-texto-familias', 'propuesta', 'Probar un texto nuevo para familias', 'La base de zona oeste todavía no recibió mensajes.', 'pendiente', 'laboratorio', null, null, now() - interval '2 days'),
       ('agencia_0km', 'lab-reanudar-0km', 'propuesta', 'Reanudar la campaña de 0 km', 'Está pausada hasta tener los precios nuevos.', 'pendiente', 'laboratorio', null, null, now() - interval '2 days'),
       ('marketing', 'lab-presupuesto-dia', 'propuesta', 'Mandar el presupuesto en el día', 'Quien lo recibe el mismo día contesta más.', 'pendiente', 'laboratorio', null, null, now() - interval '5 days'),
       ('marketing', 'lab-gastronomia', 'propuesta', 'Buscar locales de comida de zona oeste', 'La búsqueda ya está en marcha.', 'aprobada', 'laboratorio', now() - interval '4 days', 'dueño', now() - interval '6 days'),
       ('juridico', 'lab-encuesta', 'propuesta', 'Mandar una encuesta después de derivar', 'Un mensaje más por persona.', 'rechazada', 'laboratorio', now() - interval '8 days', 'dueño', now() - interval '9 days');

-- Oficina: pedidos en la Bandeja.
create temp table t_bandeja (o int primary key, id uuid default gen_random_uuid(), slug text, area text, titulo text, pedido text, estado text, ejecutor text, decision text, resultado text, hace interval, origen text) on commit drop;
insert into t_bandeja (o, slug, area, titulo, pedido, estado, ejecutor, decision, resultado, hace, origen) values
  (1, 'juridico', 'redes', 'Guion para el video de despidos', 'Escribí un guion corto sobre qué guardar cuando te despiden', 'lista', 'gemini', null, 'Guion de 35 segundos con apertura, tres consejos y cierre.', interval '5 hours', 'oficina'),
  (2, 'coberturas_medicas', 'analisis', 'Qué preguntan los monotributistas', 'Juntá lo que más preguntan los monotributistas', 'lista', 'gemini', null, 'Casi todos preguntan si pueden usar el aporte. Conviene contestarlo en el primer mensaje.', interval '1 day', 'oficina'),
  (3, 'marketing', 'seo', 'Revisar la ficha del negocio', 'Revisá qué le falta a la ficha pública de Kocos Marketing', 'lista', 'claude', 'aprobada', 'Faltan fotos recientes y horarios de los sábados.', interval '4 days', 'oficina'),
  (4, 'agencia_0km', 'diseno', 'Placa para entrega de usados', 'Prepará una placa que explique cómo se tasa un usado', 'en_curso', 'claude', null, null, interval '2 hours', 'oficina'),
  (5, 'juridico', 'bots', 'Mejorar la pregunta por el alta', 'Revisá cómo pregunta el bot la fecha del alta', 'en_curso', 'gemini', null, null, interval '50 minutes', 'oficina'),
  (6, 'marketing', 'redes', 'Calendario de la semana que viene', 'Armá el calendario de publicaciones', 'pendiente', null, null, null, interval '6 hours', 'oficina'),
  (7, 'coberturas_medicas', 'redes', 'Preguntas frecuentes sobre monotributo', 'Juntá las preguntas que más se repiten', 'pendiente', null, null, null, interval '26 hours', 'oficina'),
  (8, 'juridico', 'ingenieria', 'Ordenar la lista de campañas', 'Poné primero la campaña que está enviando', 'en_espera', null, null, null, interval '3 days', 'bandeja'),
  (9, 'agencia_0km', 'analisis', 'Por qué contestan pocos los domingos', 'Mirá los horarios de respuesta', 'descartada', null, null, null, interval '7 days', 'oficina'),
  (10, null, 'direccion', 'Resumen semanal de los cuatro perfiles', 'Armá el resumen de la semana', 'lista', 'gemini', null, 'Resumen de una página con lo más importante de cada perfil.', interval '3 hours', 'cerebro');
insert into public.bandeja_claude (id, rubro_id, alcance, pedido, titulo, area, ruta, recorrido, estado, motivo_espera, motivo_descarte, resultado, ejecutor, clase, repaso, decision, decision_at, origen, costo_usd, created_at, updated_at, tomada_at, cerrada_at)
select b.id, pg_temp.rubro(b.slug), case when b.slug is null then '{"tipo":"panel"}'::jsonb end, b.pedido, b.titulo, b.area, jsonb_build_array(b.area, 'direccion'),
       case when b.estado = 'lista' then jsonb_build_array(jsonb_build_object('area', b.area, 'agente', 'Equipo', 'nota', 'Terminó su parte', 'at', now() - b.hace + interval '15 minutes', 'ejecutor', b.ejecutor), jsonb_build_object('area', 'direccion', 'agente', 'Dirección', 'nota', 'Revisado y listo para vos', 'at', now() - b.hace + interval '25 minutes', 'ejecutor', b.ejecutor)) else '[]'::jsonb end,
       b.estado, case when b.estado = 'en_espera' then 'Falta que el dueño confirme el orden' end, case when b.estado = 'descartada' then 'Ya se contestó en el informe semanal' end, b.resultado, b.ejecutor, case when b.area in ('analisis', 'seo') then 'analisis' when b.area = 'ingenieria' then 'codigo' else 'texto' end,
       case when b.estado = 'lista' and b.ejecutor = 'gemini' then 'sin_repasar' when b.estado = 'lista' then 'repasada' end, b.decision, case when b.decision is not null then now() - b.hace + interval '3 hours' end, b.origen, case when b.ejecutor is not null then 0.012 else 0 end,
       now() - b.hace, case when b.estado = 'lista' then now() - b.hace + interval '25 minutes' else now() - b.hace + interval '5 minutes' end, case when b.estado in ('en_curso', 'lista') then now() - b.hace + interval '2 minutes' end, case when b.estado in ('lista', 'descartada') then now() - b.hace + interval '25 minutes' end
from t_bandeja b;

insert into public.oficina_arranques (pedido_at, origen, estado, nota, tareas, terminado_at) values (now() - interval '5 hours', 'panel', 'terminado', 'Arranque de laboratorio', 3, now() - interval '4 hours');

-- Oficina: la empresa de agentes, encendida, con turnos, tareas y registro.
update public.oficina_empresa_config set encendida = true where id = 1;

create temp table t_turno (o int primary key, id uuid default gen_random_uuid(), hace interval, estado text, motivo text, asig int, entr int) on commit drop;
insert into t_turno (o, hace, estado, motivo, asig, entr) values
  (1, interval '35 minutes', 'terminado', 'Dos entregas y una tarea en revisión', 3, 2), (2, interval '5 hours', 'terminado', 'Una entrega', 2, 1), (3, interval '1 day', 'terminado', 'Dos entregas', 3, 2),
  (4, interval '2 days', 'cortado', 'Se llegó al tope de gasto del día', 2, 0), (5, interval '3 days', 'salteado', 'Fuera de horario', 0, 0), (6, interval '4 days', 'terminado', 'Una entrega', 1, 1);
insert into public.oficina_empresa_turnos (id, origen, estado, motivo, asignadas, entregadas, gasto_gemini_usd, gasto_claude_usd, inicio_at, fin_at, created_at)
select id, case when o = 2 then 'panel' else 'cron' end, estado, motivo, asig, entr, 0.01 * entr, 0.02 * entr, now() - hace, now() - hace + interval '8 minutes', now() - hace from t_turno;

create temp table t_tarea (o int primary key, id uuid default gen_random_uuid(), turno int, titulo text, rubro text, piso text, tipo text, prod text, rev text, estado text, porque text, motivo text, bandeja int, hace interval, grav int) on commit drop;
insert into t_tarea (o, turno, titulo, rubro, piso, tipo, prod, rev, estado, porque, motivo, bandeja, hace, grav) values
  (1, 1, 'Resumen semanal de los cuatro perfiles', null, 'cerebro', 'texto', 'redactor-informes', 'control-calidad', 'entregada', 'Los dueños lo leen los lunes', null, 10, interval '3 hours', 2),
  (2, 2, 'Guion para el video de despidos', 'juridico', 'redes', 'texto', 'guionista', 'jefe-redes', 'entregada', 'Es el tema que más se consulta', null, 1, interval '5 hours', 2),
  (3, 3, 'Qué preguntan los monotributistas', 'coberturas_medicas', 'cerebro', 'analisis', 'analista-datos', 'vigia-cifras', 'entregada', 'Sirve para mejorar el primer mensaje', null, 2, interval '1 day', 2),
  (4, 6, 'Revisar la ficha del negocio', 'marketing', 'landing_seo', 'analisis', 'seo-tecnico', 'visibilidad-ia', 'entregada', 'Es lo primero que ven los clientes', null, 3, interval '4 days', 1),
  (5, 1, 'Placa para entrega de usados', 'agencia_0km', 'diseno', 'texto', 'maquetador', 'director-arte', 'produciendo', 'Muchos preguntan cómo se tasa', null, 4, interval '2 hours', 2),
  (6, 1, 'Mejorar la pregunta por el alta', 'juridico', 'cerebro', 'texto', 'curador-memoria', 'bibliotecario', 'revisando', 'Ahorra tiempo en la llamada', null, 5, interval '50 minutes', 2),
  (7, null, 'Medir el botón de WhatsApp de la página', 'juridico', 'landing_seo', 'analisis', 'conversion', 'competencia', 'en_cola', 'No sabemos cuántos lo tocan', null, null, interval '7 hours', 2),
  (8, null, 'Revisar errores del bot de la semana', null, 'panel', 'analisis', 'guardia-errores', 'lider-tecnico', 'en_cola', 'Hubo respuestas que tardaron demasiado', null, null, interval '9 hours', 3),
  (9, null, 'Ideas para comercios de comida', 'marketing', 'redes', 'texto', 'community', 'analista-redes', 'en_cola', 'Viene una base nueva de ese público', null, null, interval '28 hours', 1),
  (10, 4, 'Ordenar las plantillas viejas', 'marketing', 'panel', 'codigo', 'front-end', 'qa', 'trabada', 'Hay plantillas repetidas', 'Falta que alguien confirme cuáles se usan', null, interval '2 days', 1),
  (11, 6, 'Comparar horarios de respuesta', 'agencia_0km', 'direccion', 'analisis', 'estratega', 'abogado-diablo', 'archivada', 'Para elegir a qué hora escribir', 'Ya se contestó en el informe semanal', null, interval '6 days', 1);
insert into public.oficina_empresa_tareas (id, clave, fuente, titulo, detalle, rubro, piso_id, tipo, gravedad, orden, productor_rol, revisor_rol, porque, presupuesto_usd, tope_usd, estado, gasto_gemini_usd, gasto_claude_usd, intentos, motivo, bandeja_id, turno_id, tomada_at, entregada_at, archivado_at, archivado_motivo, created_at, updated_at)
select t.id, 'lab-tarea-' || t.o, (array['metricas', 'oficina', 'pendientes', 'auditoria', 'errores'])[1 + t.o % 5], t.titulo, t.porque || '.', t.rubro, t.piso, t.tipo, t.grav, t.o, t.prod, t.rev, t.porque, 0.05, 0.10, t.estado,
       case when t.estado in ('entregada', 'revisando') then 0.008 else 0 end, case when t.estado = 'entregada' then 0.012 else 0 end, case when t.estado in ('en_cola') then 0 else 1 end, t.motivo, b.id, u.id,
       case when t.estado <> 'en_cola' then now() - t.hace + interval '3 minutes' end, case when t.estado = 'entregada' then now() - t.hace + interval '25 minutes' end, case when t.estado = 'archivada' then now() - interval '5 days' end, case when t.estado = 'archivada' then t.motivo end,
       now() - t.hace, case when t.estado = 'entregada' then now() - t.hace + interval '25 minutes' when t.estado in ('produciendo', 'revisando') then now() - interval '4 minutes' else now() - t.hace + interval '5 minutes' end
from t_tarea t left join t_bandeja b on b.o = t.bandeja left join t_turno u on u.o = t.turno;

insert into public.oficina_empresa_registro (tipo, texto, proveedor, costo_usd, tarea_id, turno_id, created_at)
select 'turno', 'Turno ' || case when estado = 'terminado' then 'terminado' else estado end || ': ' || lower(motivo), null, 0, null, id, now() - hace + interval '8 minutes' from t_turno
union all select 'asignacion', 'El Director asignó «' || t.titulo || '»', null, 0, t.id, u.id, now() - t.hace + interval '2 minutes' from t_tarea t join t_turno u on u.o = t.turno
union all select 'produccion', 'Se escribió el primer borrador de «' || t.titulo || '»', 'gemini', 0.008, t.id, u.id, now() - t.hace + interval '10 minutes' from t_tarea t join t_turno u on u.o = t.turno where t.estado in ('entregada', 'revisando')
union all select 'entrega', 'Se entregó «' || t.titulo || '» en la Bandeja', 'claude', 0.012, t.id, u.id, now() - t.hace + interval '25 minutes' from t_tarea t join t_turno u on u.o = t.turno where t.estado = 'entregada'
union all select 'aviso', '«' || t.titulo || '» quedó trabada: ' || lower(t.motivo), null, 0, t.id, null, now() - t.hace + interval '30 minutes' from t_tarea t where t.estado = 'trabada'
union all select 'config', 'Se encendió la empresa de agentes', null, 0, null, null, now() - interval '7 days';

insert into public.oficina_empresa_ejecuciones (tarea_id, bandeja_id, accion, rubro, estado, vuelta, participantes, motivo, deshacer, ejecutada_at, created_at, updated_at)
select t.id, b.id, 'entregar_informe', t.rubro, case when t.o = 3 then 'en_auditoria' else 'ejecutada' end, 1, array[t.prod, t.rev], case when t.o <> 3 then 'El comité lo aprobó' end, case when t.o <> 3 then '{"tipo":"nada"}'::jsonb end, case when t.o <> 3 then now() - t.hace + interval '28 minutes' end, now() - t.hace + interval '26 minutes', now() - t.hace + interval '28 minutes'
from t_tarea t join t_bandeja b on b.o = t.bandeja where t.estado = 'entregada';
insert into public.oficina_empresa_votos (ejecucion_id, vuelta, auditor, aprueba, motivo, costo_usd)
select e.id, 1, a.auditor, true, 'Está claro y no inventa datos', 0.001 from public.oficina_empresa_ejecuciones e cross join (values ('auditor-calidad'), ('auditor-riesgo'), ('auditor-marca')) as a(auditor) where e.estado = 'ejecutada';

-- Charlas con el asistente.
create temp table t_charla (o int primary key, id uuid default gen_random_uuid(), ambito text, perfil text, titulo text, hace interval) on commit drop;
insert into t_charla (o, ambito, perfil, titulo, hace) values (1, 'general', null, 'Quién espera respuesta hoy', interval '2 hours'), (2, 'general', null, 'Ideas para la semana de Marketing', interval '1 day'), (3, 'laboratorio', 'juridico', 'Probar cómo pregunta por el alta', interval '3 days');
insert into public.asistente_charlas (id, ambito, perfil, titulo, created_at, updated_at) select id, ambito, perfil, titulo, now() - hace, now() - hace + interval '6 minutes' from t_charla;
insert into public.asistente_charla_mensajes (charla_id, rol, texto, created_at)
select c.id, m.rol, m.texto, now() - c.hace + make_interval(mins => m.k)
from (values
  (1, 1, 'usuario', '¿Quiénes están esperando que les conteste?'),
  (1, 2, 'asistente', 'En cada perfil hay personas esperando. Empezá por Hoy: arriba están las que no recibieron ninguna respuesta y las que pidieron hablar con alguien.'),
  (1, 3, 'usuario', '¿Y los captados?'),
  (1, 4, 'asistente', 'Hay captados sin derivar en los cuatro perfiles. Conviene empezar por los más viejos.'),
  (2, 1, 'usuario', 'Dame tres ideas para publicar esta semana'),
  (2, 2, 'asistente', '1. Tres errores en la ficha del negocio.' || E'\n' || '2. Qué publicar cuando no hay ideas.' || E'\n' || '3. Por qué contestar en la primera hora.'),
  (2, 3, 'usuario', 'La segunda me gusta, dejala para el carrusel'),
  (2, 4, 'asistente', 'Anotado. Queda como idea para el carrusel; no publiqué nada.'),
  (3, 1, 'usuario', 'Hola, me dieron el alta y sigo con dolor'),
  (3, 2, 'asistente', 'Lamento que sigas así. ¿Te acordás la fecha del alta? Con eso puedo orientarte mejor.'),
  (3, 3, 'usuario', 'Fue a principio de mes')
) as m(o, k, rol, texto) join t_charla c on c.o = m.o order by m.o, m.k;

-- ---------------------------------------------------------------------------
-- Cierre: se vuelven a encender los controles y se comprueba lo básico.
-- ---------------------------------------------------------------------------

alter table public.opportunity_events enable trigger opportunity_events_append_only;
alter table public.contacts enable trigger trg_contacts_updated_at;

do $$
declare v int;
begin
  select count(*) into v from public.contacts;
  if v <> 420 then raise exception 'Se esperaban 420 contactos y hay %', v; end if;
  select count(*) into v from public.opportunities;
  if v <> 420 then raise exception 'Se esperaban 420 oportunidades y hay %', v; end if;
  select count(*) into v from public.opportunities where capture_state = 'captado';
  if v <> 30 then raise exception 'Se esperaban 30 captados y hay %', v; end if;
  select count(*) into v from public.messages where created_at > now();
  if v > 0 then raise exception 'Hay % mensajes con fecha futura', v; end if;
end $$;

commit;
