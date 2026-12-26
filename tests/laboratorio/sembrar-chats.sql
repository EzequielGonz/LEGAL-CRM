-- Laboratorio local: casos INVENTADOS para ver los cinco grupos de Chats en los cuatro negocios (plano 04, 3.1 y 5).
-- Se corre DESPUÉS de sembrar.sql. Nunca en producción. Nombres inventados y teléfonos ficticios (54911000x0xx).
-- Repetible: ids fijos (salen de la clave del caso) y nada se borra ni se pisa. Lo que ya existe queda como esté,
-- aunque lo hayas cambiado probando. Las fechas son relativas al momento de la PRIMERA corrida: los envíos fallidos
-- salen de Incidencias a las 24 h y el recordatorio «de hoy» pasa a vencido (para refrescar, prepará la base de nuevo).

\set ON_ERROR_STOP 1
set client_min_messages = warning;

begin;

do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('cron', 'vault')) then
    raise exception 'Hay esquema cron o vault: esto no es la base local del laboratorio. No se siembra nada.';
  end if;
  if not exists (select 1 from public.channels where config->>'token' = 'TOKEN-FALSO-DE-LABORATORIO') then
    raise exception 'Falta sembrar.sql: corré primero la siembra del laboratorio.';
  end if;
end $$;

create function pg_temp.id(clave text) returns uuid language sql immutable as $$ select md5('labchat:' || clave)::uuid $$;
create function pg_temp.hace(h numeric) returns timestamptz language sql stable as $$ select now() - make_interval(secs => (h * 3600)::double precision) $$;

create temp table t_rubro (slug text primary key, rubro_id uuid, area text, base int, qn int) on commit drop;
insert into t_rubro values
  ('juridico',           '11111111-1111-1111-1111-111111111111', 'civil',              1000, 1),
  ('marketing',          '44444444-4444-4444-4444-444444444444', 'marketing',          2000, 2),
  ('coberturas_medicas', '33333333-3333-3333-3333-333333333333', 'coberturas_medicas', 3000, 3),
  ('agencia_0km',        '22222222-2222-2222-2222-222222222222', 'agencia_0km',        4000, 4);

-- Qué es cada caso. ult_h: hace cuántas horas fue lo último que escribió la persona.
create temp table t_caso (caso text primary key, n int, ult_h numeric, ia boolean, captura text, atencion text, motivo text, categoria text) on commit drop;
insert into t_caso values
  -- Captados: tres por derivar (cap1 de hace más de 24 h) y dos derivados; der2 volvió a escribir (nivel 1).
  ('cap1',   1,  50,   true,  'captado',         'ia',              null, null),
  ('cap2',   2,  6,    true,  'captado',         'ia',              null, null),
  ('cap3',   3,  1.5,  true,  'captado',         'ia',              null, null),
  ('der1',   4,  121,  true,  'captado',         'ia',              null, null),
  ('der2',   5,  2,    false, 'captado',         'requiere_humano', 'mensaje_posterior_captado', 'comercial'),
  -- Prioritarios: uno por renglón de la tabla.
  ('pide',   6,  3,    false, 'en_conversacion', 'requiere_humano', 'pide_persona', 'comercial'),
  ('toma',   7,  4,    false, 'en_conversacion', 'humano_en_curso', null, null),
  ('nadie',  8,  2.5,  true,  'en_conversacion', 'ia',              null, null),
  ('posib',  9,  7,    true,  'en_conversacion', 'ia',              null, null),
  ('inter',  10, 46,   true,  'en_conversacion', 'ia',              null, null),
  ('vos8',   11, 192,  false, 'en_conversacion', 'humano_en_curso', null, null),
  ('vos12',  12, 288,  false, 'en_conversacion', 'humano_en_curso', null, null),
  -- NO entran a Prioritarios: silencio a propósito.
  ('sil',    13, 5,    true,  'en_conversacion', 'ia',              null, null),
  ('auto',   14, 5.5,  true,  'en_conversacion', 'ia',              null, null),
  -- Seguimiento.
  ('rvenc',  15, 60,   true,  'en_conversacion', 'ia',              null, null),
  ('rhoy',   16, 26,   true,  'en_conversacion', 'ia',              null, null),
  ('rprox',  17, 28,   true,  'en_conversacion', 'ia',              null, null),
  ('llam',   18, 20,   true,  'en_conversacion', 'ia',              null, null),
  ('cita',   19, 22,   true,  'en_conversacion', 'ia',              null, null),
  ('confl',  20, 62,   true,  'en_seguimiento',  'ia',              null, null),
  ('prog',   21, 30,   true,  'en_seguimiento',  'ia',              null, null),
  -- Incidencias.
  ('recl',   22, 27,   true,  'en_conversacion', 'ia',              null, null),
  ('retsi',  23, 9,    true,  'en_conversacion', 'ia',              null, null),
  ('arch',   24, 8,    true,  'en_conversacion', 'ia',              null, null),
  ('det',    25, 40,   false, 'perdido',         'ia',              'no_quiere_mensajes', 'detencion'),
  -- Pidió hablar con alguien y no tiene chat.
  ('sinchat',26, 6,    false, 'en_conversacion', 'requiere_humano', 'pide_persona', 'comercial'),
  -- Solo Jurídico: consulta penal que entró por la línea de Civil (área civil, contacto marcado). Captado por derivar.
  ('linea',  27, 12,   true,  'captado',         'ia',              null, null);

-- Los de «pide» tienen exactamente 60 letras, para probar el corte en pantalla.
create temp table t_texto (slug text, caso text, nombre text, dice text, resp text, primary key (slug, caso)) on commit drop;
insert into t_texto values
  ('juridico','cap1','Rosaura Benítez Prueba','Sí, que me llame el abogado por lo de la ART','Listo, anoto tu pedido. El equipo te contacta.'),
  ('juridico','cap2','Damián Corvalán Ensayo','Dale, acepto que me llamen por la causa penal de mi hermano','Perfecto, ya le paso tus datos al equipo penal.'),
  ('juridico','cap3','Mirta Saucedo Ficticia','Sí, llámenme por el despido, a la tarde','Anotado: te llaman a la tarde.'),
  ('juridico','der1','Celeste Aranda Ejemplo','Acepto la llamada, choqué con la moto y quiero reclamar','Gracias. Te va a llamar el equipo de tránsito.'),
  ('juridico','der2','Osvaldo Peralta Demo','Hola, todavía no me llamó nadie por el accidente de trabajo, ¿qué pasó?','Ya pasé tu caso al equipo.'),
  ('juridico','pide','Maximiliano Ezequiel de los Santos Villagra Ocampo del Valle','¿Puedo hablar con una persona? Es por un telegrama de despido','Te paso con alguien del equipo.'),
  ('juridico','toma','Ramiro Echagüe Inventado','Me llegó la citación para declarar mañana, ¿qué hago?','Soy del equipo, contame de qué fiscalía es.'),
  ('juridico','nadie','Liliana Ferrando Prueba','Buenas, me accidenté en la obra y la ART no me atiende','¿En qué te puedo ayudar?'),
  ('juridico','posib','Sergio Maidana Ensayo','Puede ser que el jueves me quede bien hablar','¿Querés que te llamemos el jueves?'),
  ('juridico','inter','Patricia Olguín Ficticia','¿Cuánto cobran por llevar un despido sin registrar?','Te lo confirma el profesional según el caso.'),
  ('juridico','vos8','Hugo Zárate Ejemplo','Ahí te mando los recibos de sueldo, fijate','Cuando puedas mandame los recibos.'),
  ('juridico','vos12','Verónica Ibarra Demo','¿Entonces inicio el reclamo por la caída en el colectivo?','Traeme el parte del hospital y lo vemos.'),
  ('juridico','sil','Fabián Coria Inventado','Ok 👍','Cualquier cosa quedamos en contacto.'),
  ('juridico','auto','Ferretería El Tornillo Ficticio','Gracias por comunicarte con nosotros. En este momento no podemos atenderte.','Hola, te escribimos de Estudio Jurídico VITA.'),
  ('juridico','rvenc','Noemí Sandoval Prueba','Tengo que buscar los estudios médicos','Cuando los tengas, avisame.'),
  ('juridico','rhoy','Claudio Riquelme Ensayo','Hoy a la tarde te confirmo si firmé la liquidación','Dale, espero tu confirmación.'),
  ('juridico','rprox','Marisa Toledo Ficticia','La junta médica es la semana que viene','Avisanos cómo te va.'),
  ('juridico','llam','Iván Ledesma Ejemplo','¿Me pueden llamar mañana por el accidente de tránsito?','Te propongo mañana a la mañana.'),
  ('juridico','cita','Alicia Montiel Demo','Voy al estudio con los papeles del despido','Te esperamos.'),
  ('juridico','confl','Néstor Aguirre Inventado','Lo tengo que pensar, lo de la ART','¿Pudiste pensarlo?'),
  ('juridico','prog','Gladys Romero Prueba','Después te escribo por el reclamo','Quedo atenta.'),
  ('juridico','recl','Adrián Vallejos Ensayo','Me llamaron tres veces y no quiero que sigan así, voy a reclamar','Lamento la molestia, lo revisa una persona.'),
  ('juridico','retsi','Susana Quiroga Ficticia','Hola, ¿me pueden ayudar con un despido?','Claro, contame cuándo fue.'),
  ('juridico','arch','Marcelo Ojeda Ejemplo','Te mando la foto del telegrama','Recibido, lo miramos.'),
  ('juridico','det','Carina Luján Demo','No me escriban más','Entendido, no te escribimos más.'),
  ('juridico','sinchat','Emanuel Bustos Inventado','Quiero hablar con una persona por una causa penal',null),
  ('juridico','linea','Teresa Galván Ficticia','Sí, que me llame el abogado: a mi hijo lo citaron de la fiscalía','Listo, le paso tus datos al equipo penal.'),

  ('marketing','cap1','Panadería La Espiga de Ensayo','Sí, mandame el presupuesto y coordinamos para arrancar con las redes','Genial, coordinamos el siguiente paso.'),
  ('marketing','cap2','Gimnasio Fuerza Ficticia','Dale, avancemos con el sitio web','Perfecto, te contacta el equipo.'),
  ('marketing','cap3','Peluquería Tijera Demo','Me interesa, sigamos con los anuncios','Anotado, seguimos.'),
  ('marketing','der1','Vivero Hoja Inventada','Sí, quiero la reunión para ver la propuesta','Te agendo con el equipo.'),
  ('marketing','der2','Rotisería Don Prueba','Che, ¿cuándo me pasan las piezas de las redes?','Ya le avisé al equipo.'),
  ('marketing','pide','Distribuidora Gastronómica Los Cuatro Hermanos de Ensayo SRL','Prefiero hablar con una persona antes de decidir','Te paso con alguien del equipo.'),
  ('marketing','toma','Óptica Mirada Ficticia','¿El sitio puede tener turnos online?','Sí, te cuento yo cómo sería.'),
  ('marketing','nadie','Lavadero Espuma Demo','Hola, vi que hacen páginas web, ¿cómo es?','Hola, ¿tenés un negocio?'),
  ('marketing','posib','Kiosco El Faro Inventado','Capaz la semana que viene lo vemos','¿Te parece que lo veamos el martes?'),
  ('marketing','inter','Heladería Polo Sur Prueba','Pasame un presupuesto para manejar el Instagram','Te lo preparamos.'),
  ('marketing','vos8','Carpintería Nogal Ensayo','Me gustó la propuesta, dejame verla con mi socio','Te dejo la propuesta.'),
  ('marketing','vos12','Florería Jazmín Ficticia','¿Incluye las fotos de los productos?','Te armo el detalle.'),
  ('marketing','sil','Bazar Luna Demo','👍','Quedamos a disposición.'),
  ('marketing','auto','Pizzería La Porción Inventada','Gracias por tu mensaje. Nuestro horario de atención es de 19 a 23.','Hola, te escribimos de Kocos Marketing.'),
  ('marketing','rvenc','Taller El Pistón de Prueba','Mandame ejemplos de sitios','Te los mando.'),
  ('marketing','rhoy','Librería Tinta Ensayo','Hoy te confirmo lo de los anuncios','Perfecto.'),
  ('marketing','rprox','Veterinaria Huellas Ficticias','El mes que viene relanzamos el local','Lo charlamos antes.'),
  ('marketing','llam','Mueblería Roble Demo','¿Me llamás mañana por la web?','Te llamamos mañana.'),
  ('marketing','cita','Estética Aura Inventada','Dale, hacemos la videollamada','Te espero en la reunión.'),
  ('marketing','confl','Corralón El Ladrillo Prueba','Lo veo y te aviso','¿Pudiste ver lo que te propusimos?'),
  ('marketing','prog','Juguetería Trompo Ensayo','Después lo hablamos','Quedo atento.'),
  ('marketing','recl','Cervecería Lúpulo Ficticio','Me cobraron y las redes siguen sin publicar, quiero una respuesta','Lo revisa una persona del equipo.'),
  ('marketing','retsi','Almacén La Canasta Demo','Hola, quería consultar por la página','Claro, ¿qué rubro es tu negocio?'),
  ('marketing','arch','Imprenta Offset Inventada','Te mando el logo','Recibido.'),
  ('marketing','det','Mercería El Botón de Prueba','No me interesa, no me escriban más','Listo, no te escribimos más.'),
  ('marketing','sinchat','Fiambrería Don Ensayo','Quiero que me atienda una persona, completé el formulario',null),

  ('coberturas_medicas','cap1','Florencia Amato Prueba','Sí, que me llame el asesor por el plan familiar','Listo, el asesor te contacta.'),
  ('coberturas_medicas','cap2','Gustavo Ferreyro Ensayo','Dale, sigamos con la cobertura para monotributo','Anotado.'),
  ('coberturas_medicas','cap3','Daniela Cufré Ficticia','Acepto que me contacte un asesor','Perfecto, te contacta hoy.'),
  ('coberturas_medicas','der1','Leandro Villalba Ejemplo','Sí, quiero el plan para mis dos hijos','Te deriva el asesor.'),
  ('coberturas_medicas','der2','Mónica Paz Demo','El asesor no me escribió, ¿sigue en pie lo del plan?','Ya le avisé.'),
  ('coberturas_medicas','pide','Guadalupe Antonella de la Merced Sosa Irigoyen de la Fuentes','Quiero hablar con alguien, tengo una preexistencia','Te paso con un asesor.'),
  ('coberturas_medicas','toma','Ariel Domínguez Inventado','¿Ese plan cubre ortodoncia?','Te averiguo y te digo.'),
  ('coberturas_medicas','nadie','Beatriz Acuña Prueba','Hola, soy monotributista categoría B, ¿qué planes tienen?','Hola, ¿qué edad tenés?'),
  ('coberturas_medicas','posib','Julián Cardozo Ensayo','Puede ser, mañana lo veo con mi pareja','¿Querés que te llame un asesor?'),
  ('coberturas_medicas','inter','Romina Ledo Ficticia','¿Cuánto sale un plan para dos personas de 30?','Depende del plan, te lo cotiza el asesor.'),
  ('coberturas_medicas','vos8','Esteban Roldán Ejemplo','Te paso las edades: 40, 38 y 7','Pasame las edades de todos.'),
  ('coberturas_medicas','vos12','Silvina Maciel Demo','¿Puedo usar el aporte de mi sueldo?','Sí, contame cuál es tu obra social hoy.'),
  ('coberturas_medicas','sil','Nicolás Ferreira Inventado','Bueno 👍','Cualquier duda, por acá.'),
  ('coberturas_medicas','auto','Consultorio Sonrisa Ficticio','Respuesta automática: estamos fuera del horario de atención.','Hola, te escribimos de Compara Tu Obra Social.'),
  ('coberturas_medicas','rvenc','Carla Benegas Prueba','Tengo que mirar mi recibo','Avisame cuando lo tengas.'),
  ('coberturas_medicas','rhoy','Matías Ocampo Ensayo','Hoy te paso los datos de mi señora','Dale.'),
  ('coberturas_medicas','rprox','Valeria Núñez Ficticia','Cambio de trabajo el mes que viene','Lo vemos antes.'),
  ('coberturas_medicas','llam','Rodrigo Salas Ejemplo','¿Me llaman mañana por el plan?','Te llamamos mañana.'),
  ('coberturas_medicas','cita','Paula Miranda Demo','Quiero la llamada con el asesor para comparar','Queda agendada.'),
  ('coberturas_medicas','confl','Germán Ríos Inventado','Lo pienso y te digo','¿Pudiste pensar lo de la cobertura?'),
  ('coberturas_medicas','prog','Lorena Cabral Prueba','Después te escribo','Quedo atenta.'),
  ('coberturas_medicas','recl','Walter Godoy Ensayo','Me dijeron que cubría y no cubre, quiero reclamar','Lo revisa una persona.'),
  ('coberturas_medicas','retsi','Andrea Lucero Ficticia','¿Tienen planes para dos personas?','Sí, ¿qué edades tienen?'),
  ('coberturas_medicas','arch','Pablo Herrera Ejemplo','Te mando mi recibo de sueldo','Recibido.'),
  ('coberturas_medicas','det','Yanina Vera Demo','No me escriban más, por favor','Listo, no te escribimos más.'),
  ('coberturas_medicas','sinchat','Cristian Agüero Inventado','Necesito que me llame una persona por la cobertura',null),

  ('agencia_0km','cap1','Federico Basualdo Prueba','Sí, que me llame el vendedor por el plan de cuotas','Listo, te contacta el vendedor.'),
  ('agencia_0km','cap2','Natalia Gorosito Ensayo','Dale, quiero coordinar para ver el 0 km','Anotado.'),
  ('agencia_0km','cap3','Ezequiel Arce Ficticio','Acepto, que me contacten por la camioneta','Perfecto.'),
  ('agencia_0km','der1','Soledad Ponce Ejemplo','Sí, entrego mi usado y quiero la visita','Te espera el salón.'),
  ('agencia_0km','der2','Horacio Funes Demo','¿Y los precios nuevos del 0 km? Nadie me llamó','Ya le avisé al vendedor.'),
  ('agencia_0km','pide','Sebastián Alejandro del Carmen Gutiérrez Uriburu de la Fonte','Quiero hablar con un vendedor, no con un mensaje automático','Te paso con un vendedor.'),
  ('agencia_0km','toma','Micaela Rosales Inventada','¿Me toman un 2015 en parte de pago?','Te lo cotizo yo, pasame fotos.'),
  ('agencia_0km','nadie','Oscar Medina Prueba','Hola, busco un 0 km en cuotas, ¿qué tienen?','Hola, ¿qué modelo te interesa?'),
  ('agencia_0km','posib','Jimena Castro Ensayo','Capaz paso el sábado por el salón','¿Querés que coordinemos el sábado?'),
  ('agencia_0km','inter','Lucas Peralta Ficticio','Pasame el precio del utilitario financiado','Te preparo la cuota.'),
  ('agencia_0km','vos8','Agustina Ferro Ejemplo','Ahí te mandé las fotos del usado','Mandame fotos del usado.'),
  ('agencia_0km','vos12','Ricardo Juárez Demo','¿El plan tiene cuota fija?','Te explico las opciones.'),
  ('agencia_0km','sil','Melina Ortiz Inventada','Ok 👍','Estamos a disposición.'),
  ('agencia_0km','auto','Remisería La Rueda Ficticia','Gracias por contactarte. En breve un operador te responderá.','Hola, te escribimos de Automotores Kocos.'),
  ('agencia_0km','rvenc','Tomás Ybarra Prueba','Tengo que juntar el anticipo','Avisame cuando lo tengas.'),
  ('agencia_0km','rhoy','Camila Duarte Ensayo','Hoy te digo qué color quiero','Dale.'),
  ('agencia_0km','rprox','Gabriel Moyano Ficticio','Cobro el aguinaldo y vemos','Lo vemos ahí.'),
  ('agencia_0km','llam','Eliana Suárez Ejemplo','¿Me llaman mañana por el plan?','Te llamamos mañana.'),
  ('agencia_0km','cita','Franco Molinari Demo','Voy a ver el auto al salón','Te esperamos.'),
  ('agencia_0km','confl','Brenda Cáceres Inventada','Lo consulto en casa','¿Seguís buscando auto?'),
  ('agencia_0km','prog','Mariano Luque Prueba','Después te confirmo','Quedo atento.'),
  ('agencia_0km','recl','Antonella Vega Ensayo','Dejé una seña y no me contestan, quiero reclamar','Lo revisa una persona.'),
  ('agencia_0km','retsi','Joaquín Sosa Ficticio','Hola, ¿entregan el 0 km con anticipo?','Sí, según el modelo.'),
  ('agencia_0km','arch','Rocío Paredes Ejemplo','Te mando la cédula del usado','Recibida.'),
  ('agencia_0km','det','Damaris Ojeda Demo','Ya compré en otro lado, no me escriban más','Listo, no te escribimos más.'),
  ('agencia_0km','sinchat','Kevin Arrieta Inventado','Quiero que me atienda una persona por la financiación',null);

-- Envíos fallidos: 15 personas con 6 intentos frenados por la misma causa (90) y 3 con otra.
insert into t_caso
select 'f' || lpad(i::text, 2, '0'), 100 + i, 1 + i, true, 'nuevo', 'ia', null, null from generate_series(1, 18) i;
insert into t_texto
select r.slug, c.caso,
       (array['Amalia','Bruno','Celina','Dario','Elsa','Fermín','Greta','Héctor','Inés','Jonás','Karina','Lisandro','Malena','Nahuel','Olivia','Pedro','Quimey','Renata'])[c.n - 100]
       || ' ' || (array['Envío Uno','Envío Dos','Envío Tres','Envío Cuatro'])[r.qn],
       null, 'Hola, te escribimos para retomar tu consulta. ¿Seguís interesado?'
from t_rubro r cross join t_caso c where c.n > 100;

create temp table t_p on commit drop as
select pg_temp.id(r.slug || ':' || c.caso) as contact_id, r.slug, r.rubro_id,
       case when r.slug = 'juridico' and c.caso in ('cap2', 'toma', 'llam', 'recl', 'sinchat') then 'penal' else r.area end as area,
       '549110000' || (r.base + c.n) as tel, t.nombre, t.dice, t.resp, c.*, c.caso <> 'sinchat' as con_chat
from t_rubro r cross join t_caso c join t_texto t on t.slug = r.slug and t.caso = c.caso;

-- Solo lo que entra en esta corrida se completa después: lo ya sembrado no se toca.
create temp table t_nuevo (contact_id uuid primary key) on commit drop;
with ins as (
  insert into public.contacts (id, area, full_name, phone, phone_original, source, first_channel_id, status, rubro_id, qualification_data, created_at, updated_at)
  select p.contact_id, p.area::public.area_type, p.nombre, p.tel, p.tel,
         (case when p.con_chat then 'organico_whatsapp' else 'landing' end)::public.source_type,
         (select id from public.channels ch where ch.area = p.area::public.area_type and ch.type = (case when p.con_chat then 'whatsapp' else 'landing' end)::public.channel_type limit 1),
         (case when p.captura = 'captado' then 'calificado' when p.atencion = 'requiere_humano' then 'requiere_atencion_humana' else 'calificando' end)::public.conversation_status,
         p.rubro_id, case when p.caso = 'linea' then '{"rama": "penal", "rol_penal": "familiar", "estado_de_la_causa": "citación recibida"}'::jsonb else '{}'::jsonb end,
         pg_temp.hace(p.ult_h + 30), pg_temp.hace(p.ult_h)
  from t_p p order by p.slug, p.n
  on conflict do nothing
  returning id
)
insert into t_nuevo select id from ins;

insert into public.conversations (id, contact_id, channel_id, area, status, ai_enabled, created_at, last_message_at, line_id, human_takeover_at)
select pg_temp.id('chat:' || p.slug || ':' || p.caso), p.contact_id,
       (select id from public.channels ch where ch.area = p.area::public.area_type and ch.type = 'whatsapp' limit 1), p.area::public.area_type,
       (case when p.captura = 'captado' then 'calificado' when p.atencion = 'requiere_humano' then 'requiere_atencion_humana' else 'calificando' end)::public.conversation_status,
       p.ia, pg_temp.hace(p.ult_h + 29), pg_temp.hace(p.ult_h),
       (select id from public.profile_lines l where l.rubro_id = p.rubro_id limit 1),
       case when p.atencion = 'humano_en_curso' then pg_temp.hace(p.ult_h + 20) end
from t_p p join t_nuevo using (contact_id) where p.con_chat
on conflict do nothing;

-- Mensajes: un saludo previo, lo que dice la persona y, si corresponde, lo último que salió.
create temp table t_msg (clave text, contact_id uuid, quien text, cuerpo text, h numeric, meta jsonb default '{}', ext text, error jsonb, origen text) on commit drop;
-- Saludo anterior. En los chats «tuyos» lo escribió alguien del equipo.
insert into t_msg (clave, contact_id, quien, cuerpo, h)
select p.slug || ':' || p.caso || ':0', p.contact_id, case when p.atencion = 'humano_en_curso' then 'admin' else 'prospecto' end,
       case when p.atencion <> 'humano_en_curso' then 'Hola, quería hacer una consulta' when p.caso in ('vos8', 'vos12') then p.resp else 'Hola, te escribe el equipo. Contame.' end,
       p.ult_h + case when p.atencion = 'humano_en_curso' then 2 else 1 end
from t_p p where p.n < 100 and p.con_chat and p.caso <> 'auto';
insert into t_msg (clave, contact_id, quien, cuerpo, h, origen)
select p.slug || ':auto:0', p.contact_id, 'agente_ia', p.resp, p.ult_h + 0.1, 'inicio_campana' from t_p p where p.caso = 'auto';
insert into t_msg (clave, contact_id, quien, cuerpo, h, ext, meta)
select p.slug || ':' || p.caso || ':1', p.contact_id, 'prospecto', p.dice, p.ult_h,
       case when p.caso = 'retsi' then 'wamid.LABCHAT-RET-' || p.slug end,
       case when p.caso = 'retsi' then jsonb_build_object('phone_number_id', 'ID-FALSO-LAB-RET-' || p.slug) else '{}'::jsonb end
from t_p p where p.n < 100 and p.con_chat;
-- En estos la última palabra es nuestra; en el resto queda la de la persona.
insert into t_msg (clave, contact_id, quien, cuerpo, h, origen)
select p.slug || ':' || p.caso || ':2', p.contact_id, 'agente_ia', p.resp, p.ult_h - 0.05, 'respuesta_entrante'
from t_p p where p.n < 100 and p.con_chat and p.caso not in ('der2', 'toma', 'nadie', 'vos8', 'vos12', 'sil', 'auto');
insert into t_msg (clave, contact_id, quien, cuerpo, h, error, origen)
select p.slug || ':' || p.caso || ':x' || k, p.contact_id, 'agente_ia', p.resp, 1 + (p.n - 101) + k * 0.1,
       case when p.n <= 115 then '[{"code":131042,"title":"Business eligibility payment issue"}]'::jsonb
            else '[{"code":131049,"title":"Message not delivered to maintain healthy ecosystem engagement"}]'::jsonb end,
       'inicio_campana'
from t_p p cross join lateral generate_series(1, case when p.n <= 115 then 6 else 1 end) k where p.n > 100;

insert into public.messages (id, conversation_id, sender_type, direction, body, external_message_id, metadata, created_at, delivery_status, delivery_status_at, delivery_error, origin)
select pg_temp.id('msg:' || m.clave), pg_temp.id('chat:' || p.slug || ':' || p.caso), m.quien::public.message_sender_type,
       (case when m.quien = 'prospecto' then 'entrante' else 'saliente' end)::public.message_direction, m.cuerpo, m.ext, m.meta, pg_temp.hace(m.h),
       case when m.error is not null then 'fallido' when m.quien <> 'prospecto' then 'entregado' end,
       case when m.quien <> 'prospecto' then pg_temp.hace(m.h) end, m.error,
       coalesce(m.origen, case when m.quien = 'admin' then 'atencion_humana' end)
from t_msg m join t_p p using (contact_id) join t_nuevo using (contact_id)
order by m.h desc
on conflict do nothing;

update public.opportunities o set
  capture_state = p.captura,
  attention_state = p.atencion, attention_reason = p.motivo, attention_category = p.categoria,
  contact_state = case when p.n > 100 then 'error_contacto' else o.contact_state end,
  followup_state = case when p.caso in ('confl', 'prog') then 'activo' else o.followup_state end,
  captured_at = case when p.captura = 'captado' then pg_temp.hace(p.ult_h - 0.05) end,
  derivation_state = case when p.caso in ('der1', 'der2') then 'derivado' else 'no_derivado' end,
  derived_at = case when p.caso in ('der1', 'der2') then pg_temp.hace(case p.caso when 'der1' then 100 else 72 end) end,
  derived_by = case when p.caso in ('der1', 'der2') then 'operador' end,
  derivation_recipient = case when p.caso in ('der1', 'der2') then (select s.name from public.studios s where s.area = p.area::public.area_type order by s.name limit 1) end,
  posible_captacion = p.caso = 'posib',
  posible_captacion_reason = case when p.caso = 'posib' then 'Habló de un día para conversar, sin confirmar' end,
  interest_state = case when p.caso = 'inter' then 'interesado' end,
  interest_state_reason = case when p.caso = 'inter' then 'pidio_presupuesto' end,
  interest_at = case when p.caso = 'inter' then pg_temp.hace(p.ult_h) end,
  interest_reason = case when p.atencion = 'requiere_humano' then 'Pidió que la atienda una persona' end,
  last_inbound_at = case when p.con_chat then o.last_inbound_at else pg_temp.hace(p.ult_h) end,
  ultima_palabra = case when p.con_chat then o.ultima_palabra else 'persona' end,
  updated_at = pg_temp.hace(p.ult_h)
from t_p p join t_nuevo using (contact_id)
where o.contact_id = p.contact_id;

insert into public.capture_events (id, event_key, rubro_id, opportunity_id, contact_id, conversation_id, actor, evidence, location_zone, created_at, evidence_message_id, call_quote, basis)
select pg_temp.id('captado:' || p.slug || ':' || p.caso), 'labchat:' || p.slug || ':' || p.caso, p.rubro_id, o.id, p.contact_id, o.conversation_id,
       'ia', 'Aceptó el contacto: «' || p.dice || '»', 'amba', pg_temp.hace(p.ult_h - 0.05), pg_temp.id('msg:' || p.slug || ':' || p.caso || ':1'), p.dice, 'cita_textual'
from t_p p join t_nuevo using (contact_id) join public.opportunities o on o.contact_id = p.contact_id
where p.captura = 'captado'
on conflict do nothing;

-- Turnos del asistente: uno falló (nadie le contestó), uno calló a propósito y uno frenó por contestador automático.
insert into public.agent_turn_logs (id, conversation_id, opportunity_id, rubro_id, proveedor, modelo_pedido, resultado, error, created_at)
select pg_temp.id('turno:' || p.slug || ':' || p.caso), o.conversation_id, o.id, p.rubro_id, 'gemini_api', 'laboratorio',
       case p.caso when 'nadie' then 'error' when 'sil' then 'sin_texto' else 'bloqueado' end,
       case p.caso when 'nadie' then 'Laboratorio: el asistente no llegó a contestar'
                   when 'auto' then 'Respuesta automática de otro negocio: el bot no responde ni usa herramientas (regla 24/10).' end,
       pg_temp.hace(p.ult_h - 0.02)
from t_p p join public.opportunities o on o.contact_id = p.contact_id
where p.caso in ('nadie', 'sil', 'auto') and p.contact_id in (select contact_id from t_nuevo)
on conflict do nothing;

-- Seguimiento
insert into public.recordatorios (id, rubro_id, contact_id, conversation_id, texto, vence_at, origen, created_at, updated_at)
select pg_temp.id('recordatorio:' || p.slug || ':' || p.caso), p.rubro_id, p.contact_id, pg_temp.id('chat:' || p.slug || ':' || p.caso),
       case p.caso when 'rvenc' then 'Volver a escribirle: quedó en avisar' when 'rhoy' then 'Confirmar lo que dijo que mandaba hoy' else 'Retomar la charla' end,
       case p.caso when 'rvenc' then now() - interval '2 days'
                   -- «de hoy»: en una hora, sin pasar a mañana en Buenos Aires.
                   when 'rhoy' then least(now() + interval '1 hour', (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') + interval '23 hours 59 minutes') at time zone 'America/Argentina/Buenos_Aires')
                   else now() + interval '3 days' end,
       'chat', pg_temp.hace(p.ult_h), pg_temp.hace(p.ult_h)
from t_p p where p.caso in ('rvenc', 'rhoy', 'rprox')
on conflict do nothing;

insert into public.appointments (id, contact_id, conversation_id, area, studio_id, starts_at, ends_at, status, consultation_type, kind, opportunity_id, llamada_estado)
select pg_temp.id('cita:' || p.slug || ':' || p.caso), p.contact_id, o.conversation_id, p.area::public.area_type,
       (select s.id from public.studios s where s.area = p.area::public.area_type order by s.name limit 1),
       x.ini, x.ini + interval '30 minutes',
       (case p.caso when 'llam' then 'pendiente' else 'confirmada' end)::public.appointment_status,
       case p.caso when 'llam' then 'Llamada con el equipo' else 'Reunión con el equipo' end,
       case p.caso when 'llam' then 'llamada' else 'profesional' end, o.id, case p.caso when 'llam' then 'a_confirmar' end
from t_p p join public.opportunities o on o.contact_id = p.contact_id
cross join lateral (select now() + case p.caso when 'llam' then interval '26 hours' else interval '50 hours' end as ini) x
where p.caso in ('llam', 'cita')
on conflict do nothing;

insert into public.followup_tasks (id, rubro_id, opportunity_id, contact_id, conversation_id, step, base_at, target_hours, scheduled_at, offset_hours, status, status_reason, created_at, updated_at)
select pg_temp.id('tarea:' || p.slug || ':' || p.caso), p.rubro_id, o.id, p.contact_id, o.conversation_id, 2, pg_temp.hace(p.ult_h), 72,
       case p.caso when 'prog' then now() + interval '30 hours' end, 0,
       case p.caso when 'prog' then 'programada' else 'conflicto' end,
       case p.caso when 'confl' then 'El horario cae fuera de la franja de envío' end,
       pg_temp.hace(p.ult_h - 1), pg_temp.hace(p.ult_h - 1)
from t_p p join public.opportunities o on o.contact_id = p.contact_id
where p.caso in ('confl', 'prog') and p.contact_id in (select contact_id from t_nuevo)
on conflict do nothing;

-- Incidencias
insert into public.incidences (id, rubro_id, kind, contact_id, opportunity_id, conversation_id, affected_count, detail, created_at, created_by)
select pg_temp.id('reclamo:' || p.slug), p.rubro_id, 'amenaza_legal', p.contact_id, o.id, o.conversation_id, 1, jsonb_build_object('texto', p.dice), pg_temp.hace(p.ult_h), 'ia'
from t_p p join public.opportunities o on o.contact_id = p.contact_id where p.caso = 'recl'
on conflict do nothing;

-- Dos retenidos por negocio: uno cuyo mensaje ya está en el chat y otro que no se guardó.
insert into public.webhook_quarantine (id, received_at, source, reason, account_id, payload, detail, rubro_id)
overriding system value
select 990000 + r.qn * 10 + v.o, pg_temp.hace(v.h), 'whatsapp', 'error_procesamiento', 'ID-FALSO-LAB-RET-' || r.slug,
       jsonb_build_object('object', 'whatsapp_business_account', 'entry', jsonb_build_array(jsonb_build_object('id', 'WABA-FALSA-LAB', 'changes', jsonb_build_array(jsonb_build_object('field', 'messages', 'value',
         jsonb_build_object('metadata', jsonb_build_object('phone_number_id', 'ID-FALSO-LAB-RET-' || r.slug),
           'contacts', jsonb_build_array(jsonb_build_object('wa_id', v.tel, 'profile', jsonb_build_object('name', v.nombre))),
           'messages', jsonb_build_array(jsonb_build_object('id', v.wamid, 'from', v.tel, 'type', 'text', 'text', jsonb_build_object('body', v.texto))))))))),
       'El bot no pudo responder a tiempo', r.rubro_id
from t_rubro r
cross join lateral (
  select 1 as o, p.ult_h as h, p.tel, p.nombre, p.dice as texto, 'wamid.LABCHAT-RET-' || r.slug as wamid from t_p p where p.slug = r.slug and p.caso = 'retsi'
  union all
  select 2, 3, '549110000' || (r.base + 90), 'Persona Sin Guardar ' || r.qn, 'Hola, escribo por lo que vi en la publicación', 'wamid.LABCHAT-SINGUARDAR-' || r.slug
) v
on conflict do nothing;

insert into public.message_attachments (id, message_id, conversation_id, contact_id, rubro_id, line_id, area, channel_type, kind, file_name, status, attempts, last_error, received_at)
select pg_temp.id('archivo:' || p.slug), pg_temp.id('msg:' || p.slug || ':arch:1'), pg_temp.id('chat:' || p.slug || ':arch'), p.contact_id, p.rubro_id,
       (select id from public.profile_lines l where l.rubro_id = p.rubro_id limit 1), p.area::public.area_type, 'whatsapp', 'imagen', 'foto-de-prueba.jpg', 'error', 3,
       'Laboratorio: no se pudo bajar el archivo', pg_temp.hace(p.ult_h)
from t_p p where p.caso = 'arch'
on conflict do nothing;

insert into public.contact_detentions (id, rubro_id, contact_id, phone_normalized, motive, motives, source, evidence, created_at, created_by)
select pg_temp.id('detencion:' || p.slug), p.rubro_id, p.contact_id, p.tel, 'no_contacto', array['no_contacto'], 'agente', jsonb_build_object('texto', p.dice), pg_temp.hace(p.ult_h), 'ia'
from t_p p where p.caso = 'det'
on conflict do nothing;

commit;
