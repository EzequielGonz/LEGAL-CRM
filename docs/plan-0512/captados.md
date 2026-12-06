# Captados con prueba · entrega del 06/12 (plan del 27/11, A6)

Rama `p5/captados`. Está **implementado y probado**: pruebas unitarias más la base en un PostgreSQL local de prueba (no la real). Todavía **no se publicó ni se habilitó**:

- no se subió ni se desplegó;
- la migración 0670 **no se aplicó** a la base real.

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

- Por fila hay dos botones:
  - **«Pasar a Interesado»**: deja de contar como captado y se suspende el aviso de la llamada.
  - **«Confirmar captado»**: queda captado, con la marca «lo confirmaste».
- Cada botón abre una confirmación con nota opcional.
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

Una persona del equipo **sigue pudiendo marcar captado a mano** (ficha, Contactos, asistente). Ahora se le pide «pegá su mensaje pidiendo o aceptando la llamada» y queda como «Lo marcó una persona del equipo».

### 5. Textos del panel

Donde decía «aceptaron el siguiente paso», ahora dice **«pidieron o aceptaron la llamada»**: en Hoy, Cartera, Contactos → Etapas y en la acción «Captado».

## Qué se probó y qué no

| Qué | Estado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | Pasan. |
| `npm run lint` | Sin avisos ni errores. |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | **1170 de 1170 pasan.** Hay nuevas en `captacion-prueba.test.ts` (frases que sí y que no cuentan, por rubro, más los casos borde) y en `captados-lista.test.ts` (orden por fecha de captación, estado de la llamada, captado viejo, textos y errores). |
| Migración 0670 en un PostgreSQL 16 local y descartable | Corrieron todas las migraciones del repo en orden, y 0670 una segunda vez (es repetible). Además corrió un recorrido con SQL: pasar a Interesado, rubro equivocado rechazado, deshacer, confirmar y deshacer, volver a captar después de pasar a Interesado, y Deshacer bloqueado si ya volvió a captarse. Se comprobó que la cita y los avisos se suspenden y se reponen (los vencidos no). **Todo pasó.** |
| `npm run build` | No se corrió (indicación de la tarea). |
| Pruebas de integración con PostgREST (Docker) | **No se corrieron**: no hay Docker en esta máquina. Las lecturas de la pantalla nueva (consultas con `!inner` y filtros sobre la tabla unida) quedan sin probar contra PostgREST. |
| Pantalla en el navegador, modo claro y oscuro, lector de pantalla | **No se miró en vivo.** Se usaron los mismos componentes y clases de Contactos (tabla con roles, diálogo nativo con foco atrapado, foco visible, `aria-live`, sin animaciones con «reducir movimiento»). |
| El bot con Gemini de verdad | **No se probó**: no se mandó ningún mensaje a nadie. |

## Base de datos: migración `supabase/migrations/0670_captado_con_prueba.sql`

**Qué hace:**

1. **`capture_events`** suma:
   - la frase de prueba (`call_quote`);
   - la base (`basis`: cita_textual / operador / confirmado_dueno);
   - la revocación con motivo (`revoked_at`, `revoked_by`, `revoked_reason`).

   La regla «un evento por oportunidad» pasa a ser «un evento **vigente** por oportunidad», así una revisión puede revocar sin borrar.
2. **`opportunities`** suma `interest_state` («interesado»), `interest_state_reason` e `interest_at`, sin tocar los estados de captación.
3. Tabla nueva **`captados_revisiones`**: cada decisión del dueño, con foto de cómo estaba antes y la marca de deshecho. Tiene RLS, bloqueo de borrado y una sola decisión vigente por evento.
4. **`capture_register`** ignora los eventos revocados: si alguien vuelve a pedir la llamada, se capta de nuevo.
5. **`captados_revisar`** y **`captados_deshacer`** hacen cada cambio de una sola vez:
   - comprueban que la persona sea del perfil pedido (**rubros separados, lo controla la base**);
   - pasar a Interesado suspende la llamada del captado y sus avisos;
   - Deshacer los repone si todavía no pasaron.
6. Permisos: solo la clave de servicio. Nada para la clave pública.

**Cómo aplicarla:**

1. Primero, respaldo de la base.
2. En el editor SQL de Supabase, pegá el archivo completo y ejecutalo. Es repetible: correrlo dos veces no rompe nada.
3. Antes de aplicarla, el panel funciona igual que hoy:
   - la lista de captados se ve, sin la frase;
   - «Revisar» e «Interesados» muestran «Falta aplicar la actualización de la base (0670)»;
   - el bot capta solo con prueba, aunque la frase todavía no se guarda en columna propia: queda en la evidencia.

**Cómo revertirla** (sin perder datos de captación):

```sql
drop function if exists public.captados_deshacer(uuid, uuid, text);
drop function if exists public.captados_revisar(uuid, uuid, text, text);
-- volver a crear capture_register con el cuerpo de 0203 (sección «capture_register»);
-- solo si no quedó ningún evento revocado:
drop index if exists public.capture_events_vigente_por_oportunidad;
alter table public.capture_events add constraint capture_events_opportunity_id_key unique (opportunity_id);
-- la tabla captados_revisiones y las columnas nuevas pueden quedar (no molestan).
```

Para volver atrás el código, se revierten los commits de la rama desde `813a2a0` (inclusive).

## Riesgos y cosas a mirar

- **Va a haber menos captados.** Es lo buscado, pero cambia la cifra:
  - Marketing deja de contar los pedidos de presupuesto;
  - Civil y los demás perfiles cierran solo con prueba de llamada.

  Conviene avisar a los dueños antes de comparar semanas.
- **El bot puede no mandar bien la cita.** Si copia mal la frase, la captación se rechaza y el bot sigue buscando la llamada: es más seguro perder un captado que inventarlo. Ese caso queda en la charla. Mirar los primeros días cuántos «no se registró la captación» aparecen.
- **Cuántos aparecen en «Revisar captados viejos»:** todos los captados sin frase guardada, entre ellos los que se capten mientras 0670 no esté aplicada. La lista muestra hasta 200 por vez, los más nuevos primero.
- **Pasar a Interesado suspende la llamada.** No se le manda la pregunta del día ni los recordatorios. Si se deshace después de la hora de un aviso, ese aviso no se repone y hay que reagendar desde Citas.
- **Las lecturas de la pantalla nueva no se probaron contra PostgREST** (no había Docker). Lo primero al publicar es abrir Contactos → Captados en la Preview con los 4 perfiles.
- **La Preview comparte la base con producción.** Las decisiones de «Revisar» que se tomen ahí son reales.

## Archivos principales

- `src/lib/captacion/prueba.ts`: validación pura de la prueba por rubro.
- `src/lib/captacion/lista-reglas.ts`: reglas puras de la lista: estado de la llamada, orden, captado viejo y textos.
- `src/lib/captacion/lista.ts`: lecturas del servidor, siempre por rubro.
- `src/app/contactos/captados/page.tsx` y `src/components/captados/botones-revision.tsx`: la pantalla nueva.
- `src/app/api/captados/revision/route.ts`: decisiones y Deshacer (con `requireSession`).
- `src/lib/ai-agent/{agent,tools,prompt,probar-real}.ts`, `src/lib/captacion/{index,reglas}.ts`, `src/lib/agentes/guia-cierre.ts`, `src/lib/marketing/{leads,venta}.ts`: el bot y sus instrucciones.
- `supabase/migrations/0670_captado_con_prueba.sql`.
- Pruebas: `tests/unitarias/captacion-prueba.test.ts` y `tests/unitarias/captados-lista.test.ts`.

Herramientas usadas: la skill de reglas de captación del proyecto, un PostgreSQL 16 local descartable para la migración y las verificaciones del repositorio (tipos, lint y pruebas unitarias).
