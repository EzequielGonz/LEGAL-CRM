# Plan 05/12 · A4 · Arreglos de la revisión de Ingeniería (plantillas y línea única)

Rama `p5/plantillas-arreglos`, sobre `de12918`. Sin subir, sin desplegar y sin migraciones aplicadas a la base real.

| Estado | Qué |
|---|---|
| Especificado | Los 8 hallazgos de la revisión de Ingeniería del 06/12 (2 altos, 3 medios, 3 bajos). |
| Implementado | Los 8, en esta rama. |
| Probado | Tipos (`npm run typecheck` y `tsc` de pruebas), `npm run lint` y las 1.125 pruebas unitarias, todas en verde. La 0665 y la 0666 corridas dos veces seguidas sin error en un Postgres 16 local con un esquema mínimo y datos de prueba inventados (sin datos reales). |
| No probado | `npm run build` (se corre al integrar), pruebas de integración y pantallas en el navegador. Nada contra la base real ni contra Meta. |
| Publicado / habilitado | No. Falta integrar la rama y aplicar 0665 → 0666 (→ 0667). |

## Qué cambia, pantalla por pantalla

### 1. Chat › «Reabrir con plantilla» (hallazgo alto)

**Antes:** el diálogo listaba todas las asignaciones activas de la línea, sin mirar si eran de «Reapertura» ni cuál estaba elegida. Elegir una en la fila «5. Reapertura» no cambiaba nada.

**Después:**

```
Reabrir con plantilla
 (•) jur_reapertura_a      ← la elegida en «Plantillas por uso», primera y ya marcada
 ( ) jur_reapertura_b      ← otras de «Reapertura»
 ( ) jur_seguimiento_c     ← asignadas a la línea para otro uso
 ( ) jur_bienvenida        ← del rubro en la cuenta de Meta
 [Confirmar y enviar]      ← sigue igual: nada sale sin confirmar (el servidor exige confirmar: true)
```

La fila «5. Reapertura» dice ahora: «Al reabrir a mano un chat con la ventana de 24 h vencida, aparece primera y ya marcada. No sale sola: se envía recién cuando la persona confirma.»

### 2. Mensajes que llegan al número de Penal (hallazgo alto)

**Antes:** se guardaban en Civil y el bot contestaba con las credenciales de Civil. La ventana de 24 h de Meta es por número de la empresa, así que la respuesta fallaba (reenganche, 131047) o llegaba desde un número desconocido.

**Después:** el mensaje se guarda en Civil igual, pero **el bot no contesta** (tampoco las disculpas automáticas). La conversación pasa a una persona con el motivo «Llegó por un número archivado: responde una persona» y queda un aviso en el panel (`admin_notifications`, sin datos de la persona). Una crisis se sigue atendiendo antes, como siempre.

> **Pedido al dueño antes de publicar:** desconectar o redirigir el número de Penal en Meta. Mientras siga recibiendo, cada mensaje va a necesitar una persona.

### 3. Penal ya no se ofrece para crear nada (hallazgo medio)

| Dónde | Antes | Después |
|---|---|---|
| Celular › Jurídico › Campaña | Se podía cargar una base a «Penal». | Solo Civil. Las listas y estadísticas siguen leyendo lo viejo de Penal. |
| Wasender › Agregar línea (Jurídico) | Se podía elegir el área Penal. | La línea nueva es de Civil (no hay que elegir). |
| /agentes | «Cada área tiene su propio agente»; «Asignar» ofrecía Penal. | «Jurídico tiene un solo agente (Civil)»; «Asignar» no ofrece Penal. |
| API de bases y `upload-url` | Aceptaban `area = 'penal'`. | Lo pasan a Civil. `agents/[area]` y horarios lo rechazan con un 400 claro. |

### 4. Configuración › (perfil) › Plantillas de WhatsApp › «Plantillas por uso»

**Rubros separados (hallazgo medio).** Antes, si dos perfiles compartían la cuenta de Meta, desde Jurídico se podía elegir `autos_base_fria_a` como seguimiento y su aviso de revisión aparecía en Jurídico. Ahora el selector y «Plantillas para revisar» muestran solo las del rubro: las que llevan la marca del perfil (`jur_`, `cob_`, `autos_`, `mkt_`, al principio o al final) o las sin marca que ya están asignadas a una línea del perfil. Una con la marca de otro rubro no aparece nunca, aunque esté asignada por error. El servidor lo comprueba también: elegirla a mano responde 403.

**Textos (hallazgo bajo).**

```
Antes:  Cambiar la que sale [ jur_x (es_AR) · no se puede usar        ▾ ]
Después: Cambiar la que sale [ jur_x (es_AR) — no disponible: Está pausada ▾ ]
         1 no se puede elegir: el motivo está al lado del nombre.   ← asociado al selector para el lector de pantalla
```

- Sin plantillas: antes «Leelas de Meta más abajo»; ahora «No hay plantillas aprobadas de este perfil en la cuenta de esta línea: sincronizalas desde Meta con «Leer plantillas de Meta», más abajo en esta misma sección.»
- «1. Primer mensaje» aclara: «No envía nada por sí sola: la elegida aparece primera, con la marca «la elegida», al armar una campaña, que se lanza a mano.»

**Elegir a mano (hallazgo bajo).**
- Si falta la 0665, responde «Falta aplicar la migración 0665…» (409) **antes** de crear ninguna asignación: lo demás sigue como hoy.
- Quitar la elegida anterior y marcar la nueva van en un solo paso (función `elegir_plantilla_preferida` de la 0665, con candado por línea y uso). Dos pedidos a la vez no dan un 500: el segundo espera, y si choca igual responde «Alguien cambió la elección de esta línea al mismo tiempo. Recargá la página y probá de nuevo.»
- Rechaza usos deshabilitados y líneas desactivadas, también cuando la asignación ya existía.

### 5. Campañas › selector de plantilla (hallazgo bajo)

`GET /api/plantillas/opciones` pide el perfil (el de la pantalla, o el perfil activo) y responde 403 si la línea es de otro perfil; tampoco devuelve plantillas con la marca de otro rubro. El selector manda el perfil cuando lo sabe y, si el servidor rechaza, muestra el motivo.

## Qué se probó y qué no

- **Pruebas unitarias nuevas o ampliadas:** `plantillas-por-uso.test.ts` (cuenta compartida, plantilla de otro rubro asignada por error, motivo de cada opción, `motivoOtroRubro`, texto de «Primer mensaje»), `reapertura-orden.test.ts` (orden y preselección del diálogo), `linea-unica-juridico.test.ts` (el número de Penal no dispara al bot; Penal fuera de lo que se ofrece).
- **Migraciones en Postgres local** (esquema mínimo, datos inventados): la 0666 con una base de Penal con el mismo archivo que una de Civil (se archivó con motivo y no abortó), un contacto de Penal con el teléfono de uno de Civil (quedó en Penal con su conversación y su oportunidad, anotadas en el registro) y otro sin choque (pasó a Civil con lo suyo). Segunda corrida: sin errores y sin registro duplicado. La función de la 0665: cambia la elegida, quita la elección, rechaza una asignación de otro uso y no la pueden ejecutar `anon` ni `authenticated`.
- **No probado:** build, integración, navegador, base real, Meta.

## Migraciones

Orden: **0665 → 0666** (0667 se puede saltear). Las dos son repetibles, en una transacción, sin borrados y sin permisos para la clave pública.

| Archivo | Qué cambió en este paquete | Cómo revertir |
|---|---|---|
| `0665_plantilla_preferida_y_revision.sql` | Suma `elegir_plantilla_preferida(line, purpose, assignment)`: quita la elegida anterior y marca la nueva en una transacción con candado; solo `service_role`. | `update template_assignments set preferida = false where preferida;` La función puede quedar: sin llamadas no hace nada (el panel vuelve a dos pasos con vuelta atrás si no la encuentra). |
| `0666_penal_unificado_en_civil.sql` | Bases: una de Penal con el mismo archivo que una de Civil no archivada se archiva con motivo antes de pasar (el índice único ya no aborta todo). Contactos primero; conversaciones y oportunidades de un contacto que queda en Penal por choque se quedan con él. Todo con ids en `ops_change_log`. | Los `update` del encabezado. Bases archivadas por archivo repetido: `update imported_bases set archived_at = null, archived_note = null, area = 'penal' where id in (<bases_archivadas_por_archivo_repetido_en_civil>)`. |

Para aplicar: en el editor SQL de Supabase, pegar cada archivo entero en ese orden (lo hace el dueño). Después, leer el registro: `select after from ops_change_log where action = 'penal_a_civil' order by created_at desc limit 1;` y unir a mano lo que figure en `conversaciones_que_quedan_en_penal_con_su_contacto` y `oportunidades_que_quedan_en_penal_con_su_contacto` (al 05/12 no había nada vivo en Penal).

## Riesgos

1. **Número de Penal todavía conectado en Meta.** Hasta que el dueño lo desconecte o redirija, lo que llegue ahí espera a una persona (no lo contesta el bot). Ver el aviso del punto 2.
2. **Plantillas sin marca de rubro.** Una plantilla aprobada sin prefijo ni sufijo de perfil y sin asignar no aparece para elegir en «Plantillas por uso» (antes sí). Se asigna desde el catálogo de abajo o se renombra con la marca. Es a propósito: con la cuenta de Meta compartida no hay otra forma de saber de qué rubro es.
3. **Selector de campañas sin perfil activo.** Si una pantalla no manda el perfil y no hay perfil activo recordado, el selector muestra «Falta indicar el perfil.» en vez de la lista. Las pantallas de cada perfil lo recuerdan solas al abrirlas.
4. **0665 en una versión vieja.** Si se aplicara una copia anterior de la 0665 sin la función, elegir a mano funciona en dos pasos con vuelta atrás si el segundo falla.
5. **La Preview comparte base y líneas con producción:** probar «Reabrir con plantilla» o elegir a mano ahí tiene efectos reales.

## Herramientas usadas

Mapa del código y búsquedas en el repositorio, Postgres 16 local para las migraciones, las pruebas unitarias del proyecto. Criterios de las skills del repo: reglas de captación (rubros separados, nada sin confirmar), diseño y accesibilidad (motivo legible por lector de pantalla, textos cortos con voseo) y buenas prácticas de Postgres (transacción, candado, permisos de la función).

## Arreglos de la integración (06/12)

Revisión de Ingeniería de `p5/plantillas-arreglos`, resuelta en la rama `p5/integracion`.

| Dónde (menú) | Antes | Después |
|---|---|---|
| **Perfiles → Jurídico → Ajustes → Líneas** | Se podía crear una línea nueva de Penal y volver a activar la línea de Penal archivada. | Penal no aparece al crear una línea (las líneas nuevas de Jurídico van por Civil). La línea archivada muestra «Archivada: motivo» en vez de «Activar», y el casillero «Campañas» queda bloqueado. El servidor también lo frena (400 y 409). |
| **Campaña nueva** (desde el teléfono, desde una base y desde Campañas) | El selector de plantillas tomaba el perfil de la cookie, no el de la pantalla. | Manda el perfil de la pantalla: no se mezclan plantillas de otro rubro. |
| **Chats → un chat** de alguien que escribió al número de Penal | El chat parecía con la ventana abierta; el texto libre se intentaba mandar y no llegaba. | Cartel «Escribió al número archivado: el texto libre no le llega»; el panel ofrece solo reabrir con plantilla y el servidor rechaza el texto libre (409). |
| **Hoy → cola de atención** | Además se guardaba un aviso en una tabla que nadie leía. | El aviso queda solo en la cola de Hoy (motivo «llegó por línea archivada») y en el cartel del chat. |

Migración `0666_penal_unificado_en_civil.sql` (sigue sin aplicar a la base real):

- Las identidades pasan a Civil solo si su contacto pasó; las que quedan en Penal se anotan con su contacto.
- Las conversaciones de Civil que seguían en un canal de Penal pasan al canal de Civil del mismo tipo. Si eso choca con otra conversación del mismo contacto en ese canal, no se toca y se anota para unir a mano.
- El registro (`ops_change_log`, acción `penal_a_civil`) guarda cada conversación movida con su `canal_anterior`. Para volver atrás: `update conversations set channel_id = canal_anterior where id = id`, una por una.
- Probada dos veces seguidas en un Postgres 16 local con datos inventados: repetible y sin errores.

Pruebas nuevas: `tests/unitarias/arreglos-0612-plantillas-integracion.test.ts`.
