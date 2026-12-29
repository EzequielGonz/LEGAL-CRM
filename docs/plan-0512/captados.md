# Captados con prueba · entrega del 06/12 (plan del 27/11, A6)

Rama `p5/captados`. Está **implementado y probado**: pruebas unitarias más la base en un PostgreSQL local de prueba (no la real). Todavía **no se publicó ni se habilitó**:

- no se subió ni se desplegó;
- la migración 0670 **no se aplicó** a la base real.

**Revisión del 06/12:** una segunda revisión encontró 9 problemas (4 altos, 3 medios, 2 bajos) y quedaron corregidos en esta misma rama. Están marcados con **(revisión)** en cada pantalla y resumidos en la tabla «Qué corrigió la revisión».

**La regla (del dueño):** captado es quien **pidió o aceptó la llamada**, o pidió que lo contacte una persona (abogado, asesor, concesionaria o Kocos). En Marketing, pedir presupuesto es **«Interesado»**, no captado.

## Qué cambia, pantalla por pantalla

### 1. Contactos → **Captados** (pestaña nueva)

Menú: **Más → Contactos**. Las pestañas eran Etapas · Citas · Seguimiento…; ahora son **Etapas · Captados · Citas · Seguimiento…**

En Contactos → Etapas también hay un enlace nuevo debajo del título: «Ver los captados con su prueba y la llamada →».

La pantalla tiene tres botones arriba (Captados · Revisar captados viejos · Interesados), y cada vista explica en una línea qué muestra.

| | Antes | Ahora |
|---|---|---|
| Dónde estaban los captados | Repartidos en tres lugares: Hoy → Resultados, una tabla vieja oculta («Captados y casos») y el anillo «Captados» de Etapas. | **Una sola lista por perfil**, en Contactos → Captados. |
| Orden | El anillo «Captados» ordenaba por la última actualización: un captado viejo tocado hoy aparecía arriba («el desorden»). | Ordena por **fecha de captación, lo más nuevo arriba**. El anillo «Captados» de Etapas también. |
| Qué se ve por persona | Nombre y etapa. | Nombre y cuándo se captó. **«Qué dijo (la prueba)»**: su frase entre comillas y de dónde sale («Lo pidió en el chat», «Lo marcó una persona del equipo», «Lo confirmaste en la revisión»). **Estado de la llamada**: Sin llamada agendada · Día a confirmar · Día confirmado (con día y hora) · Llamada hecha · No atendió · Llamada cancelada. Botones «Ver el chat» y «Ficha». |

### 2. Contactos → Captados → **«Revisar captados viejos»**

**Los captados actuales no se reclasifican solos.** Acá aparecen los que se captaron antes de esta regla y no tienen la frase guardada, con lo que quedó anotado en su momento y el enlace al chat.

**(revisión)** Ahora también aparecen los captados que **no tenían registro de captación** (los de antes de octubre y los que movió la limpieza del 13/11). Antes quedaban afuera de la lista sin que nadie se diera cuenta. Para ellos se muestra el motivo que quedó anotado y, al decidir, la base les crea el registro que faltaba (marcado «sistema», sin prueba), así «Deshacer» funciona igual.

- Por fila hay dos botones:
  - **«Pasar a Interesado»**: deja de contar como captado y se suspende el aviso de la llamada.
  - **«Confirmar captado»**: queda captado, con la marca «lo confirmaste».
- Cada botón abre una confirmación con nota opcional.
- **(revisión) «Ya derivado»:** si la persona ya se le había pasado al profesional, la fila muestra la pastilla «Ya derivado» y la confirmación de «Pasar a Interesado» avisa: sigue derivada, pero deja de contar en «Derivados» (que cuenta solo captados). Si lo deshacés, vuelve a contar. Queda anotado en su historial.
- **(revisión) Avisos y teclado:** el aviso «Pasó a Interesado» o «se deshizo» sale arriba de la lista, en un lugar fijo de la página. Antes estaba dentro de la fila y se perdía cuando la fila se iba. Al terminar de refrescar, el foco del teclado vuelve al título de la sección («N por revisar» o «Lo que ya decidiste»), y el lector de pantalla lee el aviso.
- Abajo está «Lo que ya decidiste», con **«Deshacer»** en cada fila: todo vuelve a como estaba, y si la llamada todavía no pasó, se repone.
- Nada se borra: queda el historial de cada decisión, el evento original (marcado como revocado) y los movimientos en el historial de la persona.

### 3. Contactos → Captados → **«Interesados»**

Es un estado aparte y visible. Muestra a quienes mostraron interés pero no pidieron la llamada, con el motivo:

- **Marketing:** «Pidió presupuesto», o «Mostró interés, pero no pidió la llamada».
- **Cualquier perfil:** «Lo pasaste desde Revisar captados viejos».

No cuentan como captados.

### 4. El bot (los 4 perfiles, cada uno con sus palabras)

| | Antes | Ahora |
|---|---|---|
| Herramienta «captar» | Bastaba la «evidencia» que escribía el bot. | Exige **`cita_textual`**: la frase **copiada textual** de la persona. Un control automático (función pura) comprueba que esté en sus últimos 8 mensajes, que no sea un contestador y que pida la llamada o el contacto de una persona **de ese rubro**. También vale un «dale» o un «a la tarde» que responde a nuestra propuesta de llamada. Si después dice «no me llamen», no vale. **Sin prueba, no capta**, y el bot recibe la indicación de seguir proponiendo la llamada con dos opciones simples. |
| Civil (cierre de la consulta) | Capturaba al cerrar con los datos. | Cierra solo si en el chat hay prueba de que pidió o aceptó la llamada del abogado. Si no, sigue la charla. |
| Marketing: pedir presupuesto | Contaba como captado (decisión del 16/10). | Queda **«Interesado»**. El bot, además, propone una llamada o reunión corta con el equipo. |
| Marketing: «aprobado» | Capturaba siempre. | Capta solo con prueba de llamada o reunión en el chat. Si no, queda Interesado (el aviso al equipo sale igual). |
| Instrucciones | «Hay captación con: aceptación del siguiente paso». | Por rubro: qué cuenta (abogado / asesor / vendedor de la concesionaria / llamada o reunión con Kocos), ejemplos de frases que sí cuentan y cómo proponer la llamada. Sin mezclar rubros: «que me llame un vendedor» no prueba nada en Jurídico. |
| Prueba con el simulador (probar en real) | Usaba la llave vieja. | Usa la misma llave que en vivo. |

**(revisión) Lo que el control automático ya no acepta:**

| Frase de la persona | Antes | Ahora |
|---|---|---|
| «Ni se te ocurra llamarme, escribime» (el bot citaba solo «llamarme») | Contaba como pedido | **No vale.** Se lee la oración entera, y una cita de menos de 3 palabras o con una negación al lado («no», «nunca», «jamás», «ni se te ocurra») no sirve. |
| «Ayer me llamó el banco», «mi abogado me llamó» (un relato) | Contaba como pedido (cualquier «llam…») | **No vale.** Solo cuentan las formas de pedir: «llamame», «¿me pueden llamar?», «quiero que me llamen», «prefiero por teléfono», «agendemos una llamada», etc. Probado en los 4 perfiles. |
| Responder «sí» a «¿Cómo te llamás?» | Se tomaba como aceptar una llamada | **No vale.** «Cómo te llamás» no es una propuesta de llamada. |
| Marketing: «¿Querés que charlemos el presupuesto?» → «sí» | Contaba como aceptar | **No vale.** «Charla» o «hablar con» sin decir llamada o reunión no es una propuesta. Sigue siendo **Interesado**. |
| «Sí, a la tarde, pero no puedo», «no sé, estoy trabajando» | Contaba como aceptar el horario | **No vale.** Un horario junto con «no puedo», «no sé», «no tengo tiempo», «estoy trabajando» o un «no» al principio no es aceptar. |

Una persona del equipo **sigue pudiendo marcar captado a mano** (ficha, Contactos, asistente). Ahora se le pide «pegá su mensaje pidiendo o aceptando la llamada» y queda como «Lo marcó una persona del equipo».

### 5. «Movidos en la limpieza» (página `/limpieza`, se llega desde Conversaciones; no figura en el menú) **(revisión)**

| | Antes | Ahora |
|---|---|---|
| Grupo «Habían concretado una llamada y nadie les contestó» | La relectura del bot los pasaba **directo a Captados** y apagaba el bot en ese chat. | Van a **«Posible captación»** para que lo decidas vos. Sin la frase guardada como prueba, nadie pasa a Captados solo. El bot sigue en el chat. El texto del grupo lo explica. |

### 6. Textos del panel

Donde decía «aceptaron el siguiente paso», ahora dice **«pidieron o aceptaron la llamada»**: en Hoy, Cartera, Contactos → Etapas y en la acción «Captado».

## Qué se probó y qué no

| Qué | Estado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | Pasan. |
| `npm run lint` | Sin avisos ni errores. |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | **1195 de 1195 pasan** (después de la revisión). Hay nuevas en `captacion-prueba.test.ts` (frases que sí y que no cuentan, por rubro, más los casos borde) y en `captados-lista.test.ts` (orden por fecha de captación, estado de la llamada, captado viejo, textos y errores). **(revisión)** Se sumaron: «ni se te ocurra llamarme» y negaciones en la misma oración en los 4 perfiles, largo mínimo de la cita, relatos de llamadas en los 4 perfiles (también en la búsqueda en el historial), «¿cómo te llamás?» en los 4 perfiles, «charla» y presupuesto en Marketing, horario con «no puedo», y las funciones nuevas de la revisión (captado sin evento, evento vigente, base sin 0670). |
| Migración 0670 en un PostgreSQL 16 local y descartable | Corrieron todas las migraciones del repo en orden, y 0670 una segunda vez (es repetible). Además corrió un recorrido con SQL: pasar a Interesado, rubro equivocado rechazado, deshacer, confirmar y deshacer, volver a captar después de pasar a Interesado, y Deshacer bloqueado si ya volvió a captarse. Se comprobó que la cita y los avisos se suspenden y se reponen (los vencidos no). **(revisión)** Después de los cambios se rearmó la base desde cero con todas las migraciones y se probó: `capture_register` guarda la cita y la base en la misma llamada (y una base inventada no se guarda); un captado **sin registro** pasa a Interesado (se crea el registro «sistema», queda anotado que estaba derivado y sigue derivado), se deshace, se confirma, y desde otro perfil se rechaza. **Todo pasó.** |
| `npm run build` | No se corrió (indicación de la tarea). |
| Pruebas de integración con PostgREST (Docker) | **No se corrieron**: no hay Docker en esta máquina. Las lecturas de la pantalla nueva quedan sin probar contra PostgREST: la lista de captados (con `!inner`) y, desde la revisión, la de «Revisar» (personas captadas con sus registros, sin `!inner`), y el respaldo de `registrarCaptacion` cuando falta 0670. |
| Pantalla en el navegador, modo claro y oscuro, lector de pantalla | **No se miró en vivo.** Se usaron los mismos componentes y clases de Contactos (tabla con roles, diálogo nativo con foco atrapado, foco visible, `aria-live`, sin animaciones con «reducir movimiento»). El foco al título después de refrescar y la región de avisos **(revisión)** tampoco se probaron con teclado ni lector de pantalla reales. |
| Limpieza **(revisión)** | El cambio es el contenido de un movimiento (no hay prueba unitaria del servidor). Las pruebas de las reglas de la limpieza siguen pasando sin cambios. |
| El bot con Gemini de verdad | **No se probó**: no se mandó ningún mensaje a nadie. |

## Base de datos: migración `supabase/migrations/0670_captado_con_prueba.sql`

**Qué hace:**

1. **`capture_events`** suma:
   - la frase de prueba (`call_quote`);
   - la base (`basis`: cita_textual / operador / confirmado_dueno);
   - la revocación con motivo (`revoked_at`, `revoked_by`, `revoked_reason`).

   La regla «un evento por oportunidad» pasa a ser «un evento **vigente** por oportunidad», así una revisión puede revocar sin borrar.
2. **`opportunities`** suma `interest_state` («interesado»), `interest_state_reason` e `interest_at`, sin tocar los estados de captación. **(revisión)** El motivo se llamaba `interest_reason`, pero esa columna ya existe desde 0607 (texto libre que usan la limpieza, Hoy y Cartera) y la restricción nueva la habría roto en la base real. Por eso se renombró a `interest_state_reason`; `interest_reason` no se toca.
3. Tabla nueva **`captados_revisiones`**: cada decisión del dueño, con foto de cómo estaba antes y la marca de deshecho. Tiene RLS, bloqueo de borrado y una sola decisión vigente por evento.
4. **`capture_register`** ignora los eventos revocados: si alguien vuelve a pedir la llamada, se capta de nuevo. **(revisión)** Además recibe la prueba (`p_basis`, `p_call_quote`) y la guarda **en la misma llamada** que crea el registro: ya no queda un captado nuevo sin su frase si algo se corta en el medio. La versión anterior (5 datos) se reemplaza por la nueva (7 datos).
4b. **(revisión)** Completa la frase y la base de los registros que quedaron sin ellas, desde lo que el código anotó en el historial de la persona cuando la base todavía no tenía 0670.
5. **`captados_revisar`** y **`captados_deshacer`** hacen cada cambio de una sola vez:
   - comprueban que la persona sea del perfil pedido (**rubros separados, lo controla la base**);
   - **(revisión)** si el captado no tiene registro, se le crea uno (marcado «sistema», sin prueba, con el motivo que quedó anotado) y se decide sobre ese;
   - **(revisión)** guardan en «cómo estaba antes» también si estaba derivado, y anotan cuando un derivado pasa a Interesado (sigue derivado);
   - pasar a Interesado suspende la llamada del captado y sus avisos;
   - Deshacer los repone si todavía no pasaron.
6. Permisos: solo la clave de servicio. Nada para la clave pública.

**Cómo aplicarla:**

1. Primero, respaldo de la base.
2. En el editor SQL de Supabase, pegá el archivo completo y ejecutalo. Es repetible: correrlo dos veces no rompe nada.
3. **(revisión) Orden: 0670 se aplica ANTES de publicar este código.** Si el código sale primero igual funciona, pero con un paso de más: `registrarCaptacion` prueba la llamada nueva, la base la rechaza, registra con la versión vieja y anota la frase en el historial. Cuando se aplique 0670, el paso 4b la pasa al registro.
4. Mientras no esté aplicada, el panel funciona igual que hoy:
   - la lista de captados se ve, sin la frase;
   - «Revisar» e «Interesados» muestran «Falta aplicar la actualización de la base (0670)»;
   - el bot capta solo con prueba, aunque la frase todavía no se guarda en columna propia: queda en la evidencia y en el historial de la persona.

**Cómo revertirla** (sin perder datos de captación):

```sql
drop function if exists public.captados_deshacer(uuid, uuid, text);
drop function if exists public.captados_revisar(uuid, uuid, text, text);
-- (revisión) capture_register de 0670 tiene 7 datos: se borra y se vuelve a crear la de 5 datos
drop function if exists public.capture_register(uuid, text, text, jsonb, text, text, text);
-- volver a crear capture_register(uuid, text, text, jsonb, text) con el cuerpo de 0203 (sección «capture_register»)
-- y sus permisos (solo service_role);
-- solo si no quedó ningún evento revocado:
drop index if exists public.capture_events_vigente_por_oportunidad;
alter table public.capture_events add constraint capture_events_opportunity_id_key unique (opportunity_id);
-- la tabla captados_revisiones y las columnas nuevas pueden quedar (no molestan).
```

Para volver atrás el código, se revierten los commits de la rama desde `813a2a0` (inclusive). Si se revierte solo el código y 0670 queda aplicada, no pasa nada: la versión vieja del código llama a `capture_register` con 5 datos y la nueva función los acepta (los dos últimos tienen valor por defecto).

## Qué corrigió la revisión

| # | Gravedad | Problema | Arreglo |
|---|---|---|---|
| 1 | Alta | Con una cita parcial («llamarme») pasaba «Ni se te ocurra llamarme». | Se valida la oración entera que contiene la cita, largo mínimo de 3 palabras y negaciones; se sacó el atajo que daba por bueno un pedido genérico. |
| 2 | Alta | Un relato («me llamó el banco») contaba como pedido, también al buscar en el historial (usaba el mensaje entero). | Solo formas de pedir; el historial se recorre oración por oración. |
| 3 | Alta | «¿Cómo te llamás?» contaba como propuesta de llamada. | Formas concretas («te llamo», «te llamamos», «llamada»…) y se excluye «cómo te llamás». |
| 4 | Alta | En Marketing, «charla» o «hablar con» contaban como propuesta. | Se sacaron: sin llamada o reunión explícita no es propuesta. |
| 5 | Media | Un horario junto a «no puedo» contaba como aceptar. | Se descartan «no puedo», «no sé», «no tengo tiempo», «estoy trabajando», «trabajo» y un «no» al principio. |
| 6 | Media | «Revisar captados viejos» dejaba afuera a los captados sin registro; la limpieza capturaba sin prueba. | La lista sale de las personas captadas; la revisión crea el registro que falta; la limpieza manda a «Posible captación». |
| 7 | Media | La frase y la base se guardaban en un segundo paso, después de crear el registro. | Van en la misma llamada a la base; respaldo si falta 0670; orden de aplicación documentado. |
| 8 | Baja | El aviso estaba dentro de la fila (se perdía al refrescar) y el foco quedaba en la nada. | Región de avisos de la página y foco al título de la sección, también al deshacer. |
| 9 | Baja | Un derivado que pasaba a Interesado quedaba «derivado» sin que el dueño lo supiera. | Pastilla «Ya derivado» y aviso en la confirmación; se guarda y se anota en el historial; Deshacer lo vuelve a contar. |

## Riesgos y cosas a mirar

- **Va a haber menos captados.** Es lo buscado, pero cambia la cifra:
  - Marketing deja de contar los pedidos de presupuesto;
  - Civil y los demás perfiles cierran solo con prueba de llamada.

  Conviene avisar a los dueños antes de comparar semanas.
- **El bot puede no mandar bien la cita.** Si copia mal la frase, la captación se rechaza y el bot sigue buscando la llamada: es más seguro perder un captado que inventarlo. Ese caso queda en la charla. Mirar los primeros días cuántos «no se registró la captación» aparecen.
- **Cuántos aparecen en «Revisar captados viejos»:** todos los captados sin frase guardada, entre ellos los que se capten mientras 0670 no esté aplicada y **(revisión)** los que no tenían registro. Van a ser más que antes de la revisión. La lista lee hasta 1000 captados por perfil y muestra hasta 200 por vez, los más nuevos primero.
- **(revisión) La limpieza ya no capta.** Los que «concretaron una llamada» en la relectura van a «Posible captación»: hay que mirarlos ahí. Los que la limpieza ya había pasado a Captados antes de esto aparecen en «Revisar captados viejos».
- **(revisión) El control de la frase es más estricto.** Es más difícil que pase una frase dudosa, y también puede rechazar alguna buena escrita de forma rara. En ese caso el bot sigue proponiendo la llamada, y una persona del equipo puede marcarlo a mano.
- **(revisión) Derivados que pasan a Interesado** siguen marcados como derivados pero no cuentan en «Derivados»: la cifra de Derivados puede bajar por las decisiones de la revisión.
- **Pasar a Interesado suspende la llamada.** No se le manda la pregunta del día ni los recordatorios. Si se deshace después de la hora de un aviso, ese aviso no se repone y hay que reagendar desde Citas.
- **Las lecturas de la pantalla nueva no se probaron contra PostgREST** (no había Docker). Lo primero al publicar es abrir Contactos → Captados en la Preview con los 4 perfiles.
- **La Preview comparte la base con producción.** Las decisiones de «Revisar» que se tomen ahí son reales.

## Archivos principales

- `src/lib/captacion/prueba.ts`: validación pura de la prueba por rubro.
- `src/lib/captacion/lista-reglas.ts`: reglas puras de la lista: estado de la llamada, orden, captado viejo y textos.
- `src/lib/captacion/lista.ts`: lecturas del servidor, siempre por rubro.
- `src/lib/limpieza/{servidor,reglas}.ts`: **(revisión)** «concretó una llamada» va a Posible captación.
- `src/app/contactos/captados/page.tsx` y `src/components/captados/botones-revision.tsx`: la pantalla nueva.
- `src/app/api/captados/revision/route.ts`: decisiones y Deshacer (con `requireSession`).
- `src/lib/ai-agent/{agent,tools,prompt,probar-real}.ts`, `src/lib/captacion/{index,reglas}.ts`, `src/lib/agentes/guia-cierre.ts`, `src/lib/marketing/{leads,venta}.ts`: el bot y sus instrucciones.
- `supabase/migrations/0670_captado_con_prueba.sql`.
- Pruebas: `tests/unitarias/captacion-prueba.test.ts` y `tests/unitarias/captados-lista.test.ts`.

Herramientas usadas: la skill de reglas de captación del proyecto, un PostgreSQL 16 local descartable para la migración (también en la revisión) y las verificaciones del repositorio (tipos, lint y pruebas unitarias).

## Arreglos de la integración (06/12)

Revisión de Ingeniería de `p5/captados`, resuelta en la rama `p5/integracion`. Regla central: si no hay prueba válida, no se capta.

| Qué contesta la persona a «¿Te llaman a la mañana o a la tarde?» | Antes | Después |
|---|---|---|
| «Por favor no», «Sí pero no ahora» | Captado | No cuenta |
| «Mañana viajo», «Mañana tengo turno con el médico» | Captado | No cuenta |
| «Ok gracias», «Perfecto, gracias por la info» | Captado | No cuenta |
| «Dale, pasame precios por acá», «Bueno, mandame info por acá» | Captado | No cuenta (sigue por escrito) |
| «Sí, me interesa el plan» | Captado | No cuenta |
| «Lo pienso. Dale» | Captado con la cita «Dale» | No cuenta |
| «Dale, a la tarde», «A la tarde, después de las 17», «Dale, salgo del trabajo a las 18» | Captado | Captado (sin cambios) |

Pedidos de llamada que ya no cuentan: «No sé si me conviene que me llamen» (duda), «Quiero hablar con mi abogado primero» (contacto propio, no del negocio) y «¿Pueden llamarme? o mejor no» (se retractó: ahora también es rechazo).

| Dónde (menú) | Antes | Después |
|---|---|---|
| **Marketing → Circuitos** | «se pide el presupuesto (captado)» | «se pide el presupuesto (queda como Interesado; captado es quien pide o acepta una llamada o reunión)» |
| **Marketing → Pide presupuesto** | No se veía quién estaba en Interesado. | Pastilla «Interesado» (con el motivo) al lado del nombre. |

La prueba que falló una vez de cuatro en la revisión no apareció en esta integración: la suite completa dio 1422 de 1422 en una corrida. No se localizó cuál era; si vuelve a fallar, hay que anotar su nombre (la única intermitente conocida es A29/Search Console).

Pendiente (bajo): la misma pastilla «Interesado» en la ficha de la persona.
