# Cómo reparar los mensajes de WhatsApp guardados en hilos de redes

Es un plan. **No se ejecutó nada en la base real.** Los pasos que escriben necesitan el OK de los dueños.

## Qué pasó

Algunas campañas se guardaron con el canal de una red social. El mensaje salió por WhatsApp, pero quedó en un hilo de Instagram o Facebook. Cuando la persona contesta, la respuesta cae en otro hilo, sin ese mensaje.

El código nuevo evita que vuelva a pasar. Lo ya guardado no se mueve solo.

## Antes de empezar

1. Publicar primero el arreglo. Si no, se siguen generando casos.
2. Correr la cuenta del paso 1 y guardar el resultado.
3. Para los pasos que escriben: poner la **pausa general de envíos**. Al quedar en un hilo de WhatsApp, algunas personas vuelven a entrar en el segundo intento por QR o en los seguimientos. Antes de levantar la pausa hay que mirar a quién le saldría algo.

## Paso 1. Contar (solo lectura, sin datos de personas)

```sql
begin transaction read only;

with mal as (          -- hilos que no son de WhatsApp y tienen mensajes que salieron por WhatsApp
  select cv.id as hilo, cv.contact_id, ch.type::text as red, cv.area::text as area_hilo,
         count(*) as mensajes,
         count(*) filter (where m.metadata ? 'campaign_id') as de_campana
  from conversations cv
  join channels ch on ch.id = cv.channel_id and ch.type <> 'whatsapp'
  join messages m on m.conversation_id = cv.id and m.direction = 'saliente'
   and (m.metadata ? 'campaign_id' or m.metadata->>'proveedor' = 'wasender'
        or m.external_message_id like 'wamid.%' or m.external_message_id like 'wasender:%')
  group by 1, 2, 3, 4
), destino as (        -- área cuyo WhatsApp corresponde: la de la línea de la última campaña
  select mal.*, coalesce(
    (select case when camp.proveedor = 'wasender' then wl.area::text
                 when pl.area::text = 'penal' then 'civil' else pl.area::text end
       from messages m
       join campaigns camp on camp.id::text = m.metadata->>'campaign_id'
       left join profile_lines pl on pl.id = camp.line_id
       left join wasender_lineas wl on wl.id = camp.wasender_line_id
      where m.conversation_id = mal.hilo
      order by m.created_at desc limit 1),
    case when mal.area_hilo = 'penal' then 'civil' else mal.area_hilo end) as area_destino
  from mal
), casos as (
  select d.*, case
    when c.area::text <> d.area_destino and exists (
           select 1 from contacts o where o.id <> c.id and o.area::text = d.area_destino
              and public.normalize_phone_ar(o.phone) = public.normalize_phone_ar(c.phone))
      then 'D · otra ficha con el mismo teléfono: revisar a mano'
    when exists (select 1 from mal o where o.contact_id = d.contact_id and o.area_hilo = d.area_hilo and o.hilo <> d.hilo)
      then 'E · dos hilos mal guardados de la misma persona: revisar a mano'
    when exists (select 1 from conversations w join channels wc on wc.id = w.channel_id
                  where w.contact_id = d.contact_id and wc.type = 'whatsapp' and wc.area::text = d.area_destino)
      then 'B · ya tiene hilo de WhatsApp: mover mensajes'
    when exists (select 1 from messages e where e.conversation_id = d.hilo and e.direction = 'entrante')
      then 'C · la red tiene charla propia: separar'
    else 'A · cambiar el canal del hilo'
  end as caso
  from destino d join contacts c on c.id = d.contact_id
)
select caso, red, area_destino, count(*) as hilos, sum(mensajes) as mensajes, sum(de_campana) as de_campana
from casos group by 1, 2, 3 order by 1, 2, 3;

rollback;
```

### Cuenta aparte: hilos de WhatsApp de otra área

La cuenta anterior solo mira redes. También quedó mal lo que salió por la línea de un área y se guardó en el WhatsApp de otra (una base de Penal por la línea de Civil, en el WhatsApp de Penal): la respuesta entra en otro lado. Se compara con la línea que hoy tiene la campaña. Solo lee; estos se revisan a mano.

```sql
begin transaction read only;

with envios as (
  select cv.id as hilo, ch.area::text as area_hilo, camp.proveedor,
         case when camp.proveedor = 'wasender' then wl.area::text
              when pl.area::text = 'penal' then 'civil' else pl.area::text end as area_linea
  from messages m
  join campaigns camp on camp.id::text = m.metadata->>'campaign_id'
  join conversations cv on cv.id = m.conversation_id
  join channels ch on ch.id = cv.channel_id and ch.type = 'whatsapp'
  left join profile_lines pl on pl.id = camp.line_id
  left join wasender_lineas wl on wl.id = camp.wasender_line_id
  where m.direction = 'saliente'
)
select area_hilo, area_linea, proveedor, count(distinct hilo) as hilos, count(*) as mensajes
from envios where area_hilo <> area_linea
group by 1, 2, 3 order by 1, 2, 3;

rollback;
```

**Efecto en el segundo intento por QR:** el código nuevo busca el chat en el WhatsApp del área de la línea. Para estos casos viejos no lo encuentra y los saltea sin aviso. Antes de mover alguno para que vuelva a entrar, hay que mirar si la persona ya contestó en la otra ficha.

## Paso 2. Reparar, de a un caso y en este orden

Cada caso va en una sola transacción. Antes de cambiar algo se anota el valor viejo en `ops_change_log` con `actor = 'reparacion_hilos'`. No se borra ningún hilo ni mensaje. Probar primero con unos pocos hilos y mirarlos en la bandeja.

Se guarda el resultado de `casos` del paso 1 en una tabla temporal (`create temp table casos as …`, mismo texto) y se usa en la misma sesión.

### Caso A. No tiene hilo de WhatsApp ni charla en la red

El hilo cambia de canal. Mantiene su identificador, así que sus mensajes, seguimientos y oportunidad siguen en su lugar.

```sql
begin;
insert into ops_change_log (actor, action, target, before, after)
select 'reparacion_hilos', 'cambiar_canal_hilo', 'conversations:' || cv.id,
       jsonb_build_object('channel_id', cv.channel_id, 'area', cv.area),
       jsonb_build_object('channel_id', wc.id, 'area', wc.area)
from casos k
join conversations cv on cv.id = k.hilo
join channels wc on wc.type = 'whatsapp' and wc.area::text = k.area_destino
where k.caso like 'A%';

update conversations cv
   set channel_id = (l.after->>'channel_id')::uuid, area = (l.after->>'area')::area_type
  from ops_change_log l
 where l.actor = 'reparacion_hilos' and l.action = 'cambiar_canal_hilo'
   and l.target = 'conversations:' || cv.id and cv.channel_id = (l.before->>'channel_id')::uuid;
commit;
```

### Caso B. La persona ya tiene hilo de WhatsApp

Se mueven al hilo de WhatsApp **solo los mensajes que salieron por WhatsApp**. Quedan ordenados por su fecha, antes de la respuesta. El hilo de la red queda (vacío o con lo suyo).

```sql
begin;
insert into ops_change_log (actor, action, target, before, after)
select 'reparacion_hilos', 'mover_mensaje', 'messages:' || m.id,
       jsonb_build_object('conversation_id', m.conversation_id),
       jsonb_build_object('conversation_id', w.id)
from casos k
join conversations w on w.contact_id = k.contact_id
join channels wc on wc.id = w.channel_id and wc.type = 'whatsapp' and wc.area::text = k.area_destino
join messages m on m.conversation_id = k.hilo
 and (m.metadata ? 'campaign_id' or m.metadata->>'proveedor' = 'wasender'
      or m.external_message_id like 'wamid.%' or m.external_message_id like 'wasender:%')
where k.caso like 'B%';

update messages m set conversation_id = (l.after->>'conversation_id')::uuid
  from ops_change_log l
 where l.actor = 'reparacion_hilos' and l.action = 'mover_mensaje'
   and l.target = 'messages:' || m.id and m.conversation_id = (l.before->>'conversation_id')::uuid;
commit;
```

En la misma transacción, con la misma forma (anotar y después cambiar):

- `message_attachments` de los mensajes movidos.
- `conversations.last_message_at` de los dos hilos (el más nuevo de lo que le quedó).
- La línea del hilo de WhatsApp (`line_id` o `wasender_line_id`), solo si estaba vacía.
- Si el hilo de la red **no** tiene mensajes de la persona, también lo que lo apuntaba: `opportunities`, `followup_tasks` sin resolver, `wasender_segundos_intentos`, `appointments`, `cita_tareas`, `recordatorios` y `marketing_budgets`. Si los tiene, eso se revisa a mano.

### Caso C. La red tiene charla propia y no hay hilo de WhatsApp

Se crea el hilo de WhatsApp de esa persona y después se corre el caso B con `k.caso like 'C%'`, moviendo solo lo de WhatsApp. La charla de la red no se toca.

```sql
begin;
with nuevos as (
  insert into conversations (contact_id, channel_id, area)
  select k.contact_id, wc.id, wc.area
    from casos k
    join channels wc on wc.type = 'whatsapp' and wc.area::text = k.area_destino
   where k.caso like 'C%'
  on conflict (contact_id, channel_id) do nothing
  returning id
)
insert into ops_change_log (actor, action, target, after)
select 'reparacion_hilos', 'crear_hilo', 'conversations:' || id, jsonb_build_object('conversation_id', id) from nuevos;
commit;
```

### Caso D. La respuesta quedó en otra ficha

Pasa con bases de Penal que salieron por la línea de Civil: hay dos fichas con el mismo teléfono. **No se mueve nada automático.** Se revisan una por una y los dueños deciden si se unen.

## Paso 3. Comprobar

- Correr de nuevo la cuenta: A, B y C tienen que dar cero. D y E se revisan a mano.
- Abrir algunos hilos reparados en la bandeja: el mensaje de campaña se ve antes de la respuesta.
- Con la pausa todavía puesta, revisar los seguimientos programados de esos hilos.

## Cómo volver atrás

Todo sale de `ops_change_log`. Solo se revierte lo que sigue como lo dejó la reparación.

```sql
begin;
update messages m set conversation_id = (l.before->>'conversation_id')::uuid
  from ops_change_log l
 where l.actor = 'reparacion_hilos' and l.action = 'mover_mensaje'
   and l.target = 'messages:' || m.id and m.conversation_id = (l.after->>'conversation_id')::uuid;

update conversations cv
   set channel_id = (l.before->>'channel_id')::uuid, area = (l.before->>'area')::area_type
  from ops_change_log l
 where l.actor = 'reparacion_hilos' and l.action = 'cambiar_canal_hilo'
   and l.target = 'conversations:' || cv.id and cv.channel_id = (l.after->>'channel_id')::uuid;
commit;
```

Lo demás que se haya movido en el caso B se revierte igual, con su acción anotada. Un hilo creado en el caso C queda vacío; no se borra.

## Pendiente de decisión: el bot y los hilos sin reparar

Hoy, a quien contesta por WhatsApp, el bot ya le reconoce la campaña (la busca por la persona, no por el hilo): sabe el nombre, el rol y que es la primera respuesta. **No ve el texto que se le mandó**, ni puede leer un botón de la plantilla, porque el historial sale solo del hilo de WhatsApp.

La excepción es el caso D: la respuesta entra en otra ficha, así que el bot **tampoco sabe que venía de una campaña**. Eso sigue pasando con las bases de Penal que salgan por la línea de Civil, también con el arreglo publicado.

La forma más chica de resolver lo ya guardado es este plan (casos A y B): mueve datos, sin tocar instrucciones ni entrenamiento. La otra opción sería que el bot lea también los mensajes de campaña de otros hilos de la persona. Eso cambia lo que lee el bot y no se hizo.
