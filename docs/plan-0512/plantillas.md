# Plan 05/12 · A4 · Plantillas y línea única de Jurídico

Rama `p5/plantillas`. Sin subir, sin desplegar y sin migraciones aplicadas a la base real.

| Estado | Qué |
|---|---|
| Especificado | Plantillas por uso con elección a mano; Penal unido a Civil; plantilla de Autos marcada para revisión; pruebas de las reglas puras. |
| Implementado | Todo lo de abajo, en esta rama. |
| Probado | Tipos, lint, pruebas unitarias (1.084, todas en verde) y las tres migraciones en un Postgres local, dos veces seguidas. |
| Publicado / habilitado | No. Falta subir la rama y aplicar 0665–0667. |

## Qué cambia, pantalla por pantalla

### 1. Configuración › (perfil) › Plantillas de WhatsApp

**Antes:** una lista de líneas y el catálogo entero. Para saber qué mensaje salía en un seguimiento había que abrir plantilla por plantilla. Si había dos asignadas para lo mismo, salía la más nueva sin avisar (en Civil, hoy, hay dos de «seguimiento»).

**Después:** arriba aparece **«Plantillas por uso»**, en el orden en que le llegan al prospecto:

```
Plantillas por uso
 1. Primer mensaje            Sale hoy: jur_base_fria_a (es_AR)   [Ver el texto]
                              Hay 4 y ninguna elegida: sale la más nueva que se puede usar.
                              Cambiar la que sale [ Elegí una plantilla… ▾ ] [Usar esta]
 2. Seguimiento (contacto 2)  Sale hoy: jur_recupero_laboral_c · Elegida a mano  [Quitar la elección]
 3. Seguimiento (contacto 3)  …
 4. Recontacto (72 h)         …
 5. Reapertura                No sale nada. Sin esta, para reabrir un chat hay que elegir la plantilla cada vez.
```

- Cada fila dice cuándo sale y qué pasa si falta.
- Si el perfil tiene más de una línea, se ve una columna por línea. La línea de Penal (archivada) no aparece.
- El selector ofrece las plantillas aprobadas de la cuenta de esa línea. Si una todavía no estaba asignada a ese uso, pide con qué dato se completa cada variable (sugiere nombre, presentación y marca) y muestra el texto armado.
- **Cambiar no envía nada:** solo elige cuál usa el panel la próxima vez.
- Arriba de todo, si hay plantillas para revisar, un recuadro **«Plantillas para revisar»** con el motivo.
- En el catálogo de abajo, cada plantilla marcada lleva la insignia **«En revisión»** y el motivo.

### 2. Campañas › elegir plantilla

**Antes:** lista por orden de alta. **Después:** primero la elegida a mano (dice «la elegida»), y las marcadas dicen «en revisión» con el motivo debajo. No se bloquea: las campañas las lanzan los dueños.

### 3. Jurídico: una sola línea y un solo bot

| Dónde | Antes | Después |
|---|---|---|
| Bandeja (Jurídico) | Filtro «Civil y Penal / Civil / Penal» | Sin filtro: todo Jurídico junto |
| Bases › importar | Elegir «Civil» o «Penal» | Sin selector: entra a Jurídico (Civil) |
| Configuración › Horarios | Dos editores (Civil y Penal) | Uno solo: «Jurídico» |
| Configuración › Estudio | Opción Civil o Penal | Solo «Civil (Jurídico)» |
| Contactos (Jurídico) | Selector de área con Penal | Sin selector; los contactos viejos marcados Penal siguen apareciendo |
| Líneas y conexiones | Se ofrecía la conexión de Penal | No se ofrece; si existe, dice «Penal (archivada)» |
| Landing de Jurídico | «Consulta Penal» creaba un caso Penal | Es el tipo de consulta: entra a Civil con «Tipo: Consulta penal» |
| Mensajes que llegan al número de Penal | Iban a Penal | Entran a Civil, marcados `llego_por_linea_archivada: penal` |
| Envíos por WhatsApp de Jurídico | Credenciales de Penal para Penal | Siempre las de Civil |

«Penal» sigue existiendo como **tema** de consulta (conocimiento del bot, laboratorio, insistencia): eso no se tocó.

### 4. Plantilla de Autos que promete

`autos_base_fria_a` dice «Ayudamos a conseguir 0 km **con financiación y entrega rápida**». Autos no promete financiación, cuotas, stock ni entrega. Queda **marcada para revisión** (insignia y motivo en las pantallas de arriba). No se borra ni se bloquea. `autos_sb_costo_total` habla de financiación como consejo, no como promesa: no se marca.

## Reglas puras y pruebas

| Archivo | Qué decide | Pruebas |
|---|---|---|
| `src/lib/plantillas/por-uso.ts` | Orden de usos, cuál sale hoy (elegida, única, más nueva, reemplazo, ninguna), fuentes sugeridas, motivo de revisión por rubro, matriz de la pantalla | `tests/unitarias/plantillas-por-uso.test.ts` (8) |
| `src/lib/juridico/linea-unica.ts` | Área vigente (Penal → Civil), áreas para elegir, si una línea es la de Penal, Penal como tema | `tests/unitarias/linea-unica-juridico.test.ts` (4) |
| `src/lib/landing-lead.ts`, `src/lib/definiciones/lineas.ts` | Landing y conexiones ofrecibles | pruebas existentes actualizadas |

El motor (`purposeTemplateCheck`) usa la misma regla que la pantalla: primero la elegida a mano y, si no sirve o no hay, la más nueva que se pueda mandar.

Servidor: `POST /api/plantillas/por-uso` llama a `requireSession` y comprueba que la línea sea del perfil pedido (403 si es de otro).

## Qué se probó y qué no

- **Probado:** `npm run typecheck`, `tsc` de pruebas, `npm run lint`, las 1.084 pruebas unitarias. Las migraciones 0665–0667 corridas sobre una base local armada con todas las migraciones del repositorio, dos veces seguidas sin error; en la 0666, un contacto Penal con el mismo teléfono que uno de Civil quedó en Penal (se cuenta en el registro) y el otro pasó a Civil.
- **No probado:** la pantalla en el navegador (no se corrió `npm run build` ni el panel), el envío real de una plantilla, las migraciones sobre la base real (prohibido en esta tarea) y las pruebas de integración con Docker.

## Migraciones (sin aplicar)

| Archivo | Qué hace | Cómo revertir |
|---|---|---|
| `0665_plantilla_preferida_y_revision.sql` | Columna `preferida` (una por línea y uso), propósito `reapertura`, columnas de revisión y marca de `autos_base_fria_a`, con registro. Nadie queda elegido: el envío sigue igual hasta que alguien elija. | `update template_assignments set preferida = false where preferida;` y limpiar `revision_motivo` de `autos_base_fria_a` (detalle en el archivo). |
| `0666_penal_unificado_en_civil.sql` | Archiva con motivo la línea, el agente (el prompt queda guardado), los 4 canales y los 10 horarios de Penal; desactiva sus asignaciones; pasa a Civil lo vivo (hoy no hay nada vivo en Penal). Contactos e identidades solo si no chocan. Registro en `ops_change_log` con los ids. | Los `update` del encabezado del archivo, con los ids del registro. |
| `0667_civil_line_id.sql` (opcional) | Carga la línea de Civil en las 1.610 conversaciones de Meta de Civil sin línea. Las 86 de Wasender no se tocan. | `update conversations set line_id = null where id in (<ids del registro>)`. |

Orden: 0665 → 0666 → 0667 (la última se puede saltear). El código anda antes y después de aplicarlas: si falta la 0665, elegir a mano devuelve «Falta aplicar la migración 0665» y lo demás sigue como hoy.

## Riesgos

1. **El número de Penal en Meta sigue existiendo:** si alguien escribe ahí, el mensaje entra a Civil pero la respuesta sale por el número de Civil (otro número). Conviene que el dueño desconecte o redirija el número de Penal en Meta.
2. **Plantillas de otra cuenta:** se ofrecen solo las de la cuenta de WhatsApp Business de cada línea. Si la línea no tiene cargada su cuenta, no hay opciones.
3. **La plantilla en revisión no se bloquea:** si una campaña ya la usa, sigue saliendo hasta que alguien elija otra.
4. **Antes de la 0665** no se puede elegir a mano; la pantalla igual muestra cuál sale.
5. **Archivos compartidos:** se sumó una línea en `src/lib/asistente/catalogo.ts` (lista de rutas fuera del catálogo de Jarvis) para que pase su prueba; puede chocar al unir con la rama de Jarvis.
6. `GET /api/plantillas/opciones` sigue sin comprobar el perfil de la línea (solo lee); queda pendiente.
