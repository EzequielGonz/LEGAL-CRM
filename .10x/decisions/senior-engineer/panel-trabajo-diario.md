# Panel · trabajo diario de los dueños (revisión senior, 11/12/2026)

Revisión **solo lectura** de la rama `p6/senior`. No se cambió nada en `src/`, `supabase/` ni `tests/`.
Insumos que ya existían y no se repiten: `reviews/audit-plan-full.md`, `reviews/full-audit/`, `reviews/qa-2026-12-11.md`, `reviews/critica-naksha-2026-12-11.md`, `reviews/diseno-emil-2026-12-11.md`, `.10x/decisions/architect/`, `.10x/decisions/qa/`.
Cada hallazgo se buscó en el código de hoy. Lo que se publicó el 11/12 **no se lista**:
- aviso único;
- Salud en el menú;
- Hoy compacto;
- Chats y Contactos que abren en «esperan»;
- velocidad 0701;
- Claude en el panel;
- `PenalBadge`;
- texto para compartir «Civil · consulta penal».

Estado de cada hallazgo de abajo: **especificado**. Nada está implementado, probado ni publicado.

## 1. Cómo es hoy el día del dueño (pasos contados en el código)

| Tarea | Recorrido de hoy | Clics o pasos | Dónde se traba |
|---|---|---|---|
| Responder a los que esperan | Hoy → «Responder a N» → /hoy/responder → Responder → chat → escribir → Enviar → volver → otro | ~6 por persona | No hay «siguiente que espera». El campo de texto tiene un solo renglón. No hay respuestas rápidas. |
| Derivar un captado (VITA primero) | Ficha → desplegar «Datos para pasarle…» → tildar extras → Copiar o Compartir → WhatsApp a mano → buscar al profesional → pegar → volver → «Marcar como derivado» → escribir el destinatario → confirmar | 10–12 | Compartir no marca como derivado. El destinatario se escribe a mano cada vez. Derivar «en el lugar» (lista) no da el texto ni el teléfono. |
| Revisar chats | Chats (abre en «esperan») → filtrar el área → abrir | 3 | El filtro «Penal» no muestra lo penal que entra por Civil. El sondeo es cada 5 s por chat abierto. |
| Oficina: aprobar o cerrar entregas | Oficina (abre en «Para repasar» o «Entrada») → pestaña «Para tu OK» → Revisar → Aprobar, una por una | 3 + 2 por tarjeta | Nunca abre en «Para tu OK». No se aprueba en lote. Lo que hizo «gemini» sin repaso queda trabado. |
| Ver los 4 rubros | Menú → «Cambiar de perfil» → /perfiles (pantalla pesada, 3D) → tarjeta → Hoy | 3–4 por rubro | El menú no dice cuántos esperan en cada perfil. |
| Después de un corte de crédito de Gemini | Abrir cada chat pasado a persona → «Devolver al bot» | 2 por chat | No hay devolución en lote ni automática. |

## 2. Hallazgos abiertos (ordenados por el tiempo que ahorran)

Minutos por día: estimación para los dos dueños juntos, con el volumen que muestran los tableros (decenas de chats por día). **Supuesto, no medido.**

| # | Archivo:línea | Qué pasa | Arreglo concreto | Min/día | Riesgo |
|---|---|---|---|---|---|
| H1 | `src/components/ficha/ficha-actions.tsx:~89` (`share`), `:~255` (botón derivar); `src/components/resumen/lista-en-lugar.tsx:~133` (`confirmarDerivar`) | Derivar lleva 10–12 pasos. Compartir no marca nada y el destinatario se escribe a mano. | Botón «Pasar por WhatsApp». Abre `https://wa.me/?text=` con `buildShareText`, o `navigator.share` en el celular. En el mismo toque guarda `accion:"derivar"` con el destinatario. El destinatario trae un `<datalist>` con los ya usados en el rubro. | 15–25 | Bajo. Usa la ruta y la acción que ya existen. Si el dueño cancela WhatsApp, quedaría marcado: conviene un «Deshacer» de 10 s. |
| H2 | `src/lib/ai-agent/agent.ts:~597–609` y `~1384–1410`; `src/lib/captacion/index.ts:340` (`solicitarAtencion`) | Si Gemini se queda sin crédito (402), cada chat pasa a persona con `ai_enabled:false`. Cuando vuelve el crédito, esos chats siguen apagados. No hay vuelta en lote ni automática (`human_takeover_at` no lo usa ningún cron). | Marcar el motivo (`atencion_motivo:"sin_credito"` o una nota existente). En Salud, botón «Devolver al bot los N que pasaron por falta de crédito». Opcional: devolverlos solos cuando `geminiFrenadoPorCredito` vuelve a false. | 15–20 (los días de corte) | Medio. Devolver un chat que el dueño ya tomó a propósito. Solo se tocan los que tienen ese motivo y ninguna respuesta humana después. |
| H3 | `src/components/inbox/conversation-thread.tsx:405` (input de 1 renglón), `:~393` (apaga la IA al enviar); `src/app/hoy/responder/page.tsx` | El compositor es un `<input>`: no deja escribir varios renglones ni tiene respuestas rápidas. Después de responder hay que volver y elegir otro. | `textarea` (Enter envía, Shift+Enter baja renglón, crece solo). Chips de respuestas rápidas por rubro (constante en `src/lib/`, sin migración). Botón «Enviar y siguiente» que abre el próximo de `leerQuienesEsperan` del mismo perfil. | 10–20 | Bajo. Ojo con Enter en el celular: usar `enterKeyHint="send"`. |
| H4 | `src/components/oficina/tablero-tareas.tsx:32`; `src/lib/oficina/reglas.ts:460` (`puedeAprobar`); `src/lib/oficina/servidor.ts:391` (`ejecutarConGemini`) | La Oficina abre en «Para repasar» o «Entrada», nunca en «Para tu OK». Se aprueba de a una tarjeta. Lo que ejecuta la API queda `ejecutor:"gemini"` sin repasar, aunque lo haya hecho Claude, y queda trabado (10 borradores hoy). | Abrir en «Para tu OK» si tiene algo. «Aprobar los N listos» con confirmación, solo para los que `puedeAprobar` acepta. Guardar el ejecutor real (`claude` cuando `resolverMotor` elige Claude) y repasarlo automático dentro del tope. | 5–10 | Bajo en la pestaña. Medio en el lote, que aprueba sin leer: mostrar los títulos en la confirmación. |
| H5 | `src/components/menu-perfil.tsx:217`, `:290`; `src/components/perfiles/marco-perfil.tsx` | Cambiar de rubro pasa por /perfiles (3D y tarjetas en Suspense). El menú no dice cuántos esperan en cada perfil. | En el menú, un selector compacto con «VITA · 4 esperan», etc. El conteo sale de la misma consulta de `/resumen`. Va directo a `/hoy/responder?perfil=X`. /perfiles queda como portada. | 5–10 | Bajo. Respeta la separación: solo cifras, nunca listas mezcladas. |
| H6 | `src/app/api/inbox/route.ts:94` (`query.eq("area", area)`); `src/components/inbox/conversation-list.tsx:223` | El filtro «Penal» busca `area = penal`. Lo penal que entra por Civil (`qualification_data.rama = penal`, orden 18) no aparece. Se puede perder un caso. | Con `area=penal`: `or(area.eq.penal, qualification_data->>rama.eq.penal)` dentro del perfil jurídico. | 3–5 | Bajo. Es solo lectura y ya existe el criterio de `PenalBadge`. |
| H7 | `src/components/inbox/conversation-thread.tsx:226–234` (`toggleAi`) | Cambia el estado en la pantalla antes de la respuesta y no mira `res.ok`. Si falla, la pantalla dice «IA apagada» y el bot sigue contestando (o al revés). | Si `!res.ok`: volver al estado anterior y mostrar el error con el aviso existente. | 1–3 (y evita errores caros) | Muy bajo. |
| H8 | `src/lib/ia/motor.ts` (`resolverMotor`); `src/lib/jarvis/sin-ia.ts` | Con Gemini sin crédito y el interruptor de Claude apagado, Jarvis contesta «sin IA» aunque hay tope de USD 100 aprobado (orden 19). | Opción «Claude de respaldo automático» si Gemini da 402, dentro del tope y con aviso en Salud. **Gasta: se consulta antes (orden 3).** | 3–5 | Medio (costo). El tope ya existe. |
| H9 | `src/components/inbox/conversation-thread.tsx:65` (`POLL_MS = 5000`) | Sondeo cada 5 s por chat abierto (C8 de la auditoría, sigue abierto). En el celular gasta batería y datos. | Pausar con `document.hidden`. Subir a 10–15 s cuando no hubo mensajes nuevos en 1 min. | — (rendimiento) | Bajo. |
| H10 | `src/components/resumen/lista-en-lugar.tsx:178`; `src/components/ficha/ficha-actions.tsx:314` | `autoFocus` en el campo de derivar o descartar. En el celular abre el teclado y tapa la lista (21st: `a11y-autofocus`). | Sacar `autoFocus` en pantallas táctiles, o enfocar solo con teclado físico. | 1 | Muy bajo. |
| H11 | `src/lib/menu.ts:94`; `src/app/panel/[slug]/page.tsx` | /hoy se llama «Resumen» y choca con «Resumen de todo» (/resumen). Además, /panel/[slug] tiene el texto viejo «todavía no tiene su motor de leads» (solo lo ven slugs desconocidos). | Renombrar /hoy a «Hoy». Cambiar el texto viejo por un 404 limpio. | 1 | Muy bajo. |
| H12 | `ficha-actions.tsx` (3) y `hoy/responder/page.tsx` (3): `text-[13px]` | Tamaño de letra arbitrario, fuera de la escala (21st: `typography-arbitrary-size`). | `text-sm` o el token de la escala. | — | Muy bajo. |

## 3. Enfoques para los 5 más importantes

### H1 · Derivar en un paso
| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A | «Pasar por WhatsApp» = `wa.me/?text=` o `navigator.share` + marcar derivado en el mismo toque, con datalist de destinatarios ya usados | Sin migración. Usa `buildShareText` y la ruta `derivar` que ya están. De 10–12 pasos baja a 3. | El dueño elige el contacto en WhatsApp. Si cancela, quedó marcado (se resuelve con «Deshacer»). |
| B | Agenda de profesionales por rubro (tabla nueva con nombre y teléfono) + `wa.me/<tel>?text=` | Un toque real: abre el chat del profesional ya escrito. | Migración `01xx` con RLS. Teléfonos de terceros en la base. Más trabajo. |
| C | Mandar el texto por Wasender o Meta desde el servidor al profesional | Cero pasos en el teléfono. | Mezcla líneas (orden: Meta y Wasender separados). Riesgo de bloqueo. Datos del prospecto salen por la línea de marca. **No.** |

**Recomendación: A ahora y B después**, si los dueños derivan siempre a las mismas 3–4 personas. Supuesto: hoy no hay agenda, así que A sugiere los `derivation_recipient` ya usados en ese rubro.

### H2 · Devolver al bot después de un corte de crédito
| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A | Botón en Salud: «Devolver al bot los N que pasaron por falta de crédito» | El dueño decide. Simple. | Hay que acordarse de tocarlo. |
| B | Automático cuando el crédito vuelve (lo detecta el rescate o el cron que ya corre) | Cero toques. Es lo que prefiere el dueño (DUENO.md: «lo automático»). | Puede devolver uno que el dueño quería atender. |
| C | Que la falta de crédito no apague la IA: dejar el chat «en espera de IA» y reintentar con `rescate.ts` | Ataca la causa. | Mientras dura el corte nadie contesta si el dueño no mira. Cambia la regla de «esperan a una persona». |

**Recomendación: A + B combinados.** Automático solo para los chats con motivo «sin crédito» y sin mensaje humano posterior. El botón queda para forzarlo. Supuesto: el motivo se puede guardar en un campo que ya existe (nota o `qualification_data`) sin migración. Si no se puede, va una migración chica `01xx`.

### H3 · Responder más rápido
| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A | `textarea` + «Enviar y siguiente» | Lo que más tiempo ahorra con menos cambio. | — |
| B | A + respuestas rápidas por rubro (constante en `src/lib/respuestas-rapidas.ts`, con pruebas) | Los saludos y pedidos de datos se repiten mucho. | Hay que escribir los textos con el dueño (guía de tono). |
| C | Borrador sugerido por la IA para corregir y enviar | Más ahorro. | Gasta (Gemini sin crédito, Claude con tope). Riesgo de mandar algo mal. |

**Recomendación: A + B.** C queda para cuando haya crédito, y se consulta.

### H4 · Oficina
| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A | Abrir en «Para tu OK» si tiene algo | Una línea (`tablero-tareas.tsx:32`). | — |
| B | A + «Aprobar los N listos», con confirmación que lista los títulos | Cierra la cola en un toque. | Aprueba sin abrir cada una. |
| C | B + ejecutor real y repaso automático por Claude API dentro del tope | Destraba los borradores marcados «gemini». | Gasta (dentro del tope ya aprobado). Requiere tocar `servidor.ts` y `reglas.ts` con pruebas. |

**Recomendación: A y B ya. C, con el OK del dueño por el gasto.** Antes de C, guardar `ejecutor` con el motor que de verdad corrió (`resolverMotor`), que es gratis y corrige una mentira del registro.

### H5 · Cambiar de rubro
| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| A | Selector en el menú con «N esperan» por perfil y salto a `/hoy/responder?perfil=X` | Ahorra /perfiles. Muestra cifras por rubro (DUENO.md). | Otra consulta. Se reusa la de /resumen, con caché corta. |
| B | Que /resumen sea la portada de los dueños | Ya existe. | Sigue lejos del chat. |
| C | Bandeja única de los 4 rubros | La más rápida. | **Rompe la orden de rubros separados. No.** |

**Recomendación: A.**

## 4. Cómo probar cada uno

| # | Prueba unitaria (`tests/unitarias/`) | Prueba a mano (Preview: **comparte la base con producción**, usar contactos de prueba) |
|---|---|---|
| H1 | `destinatariosSugeridos(rubro)`: sin repetidos, solo del rubro, máximo 8. `textoDerivacion` sin datos no tildados. | Ficha de prueba → «Pasar por WhatsApp» → abre WhatsApp con el texto → la ficha queda «Derivado a X» → «Deshacer» vuelve atrás. |
| H2 | `chatsParaDevolver(lista)`: solo motivo «sin crédito» y sin mensaje humano posterior. | Simular 402 con una variable de prueba → el chat pasa a persona → apagar la simulación → el chat vuelve al bot (B) o aparece en el botón de Salud (A). |
| H3 | `siguienteQueEspera(lista, actual)`: respeta el perfil y el orden por antigüedad. El último devuelve null. | Escribir 3 renglones con Shift+Enter, enviar → llega en un mensaje. «Enviar y siguiente» abre el próximo. En el celular, Enter no manda por error. |
| H4 | `pestanaInicial(colas)`: «ok» si tiene algo. `aprobablesEnLote` = filtro con `puedeAprobar`. | Oficina con 2 en «Para tu OK» → abre ahí. «Aprobar los 2» → la confirmación lista los títulos → quedan en «cerradas». |
| H5 | `conteoEsperanPorPerfil`: un número por perfil, sin ids ni nombres. | Menú → «Marketing · 2 esperan» → abre /hoy/responder de Marketing sin pasar por /perfiles. |
| H6 | `filtroArea("penal")` arma el `or` correcto. | Chat de prueba en Civil con rama penal → filtro Penal → aparece. |
| H7 | — (es de interfaz) | Cortar la red, tocar el interruptor → vuelve al estado anterior y avisa. |

Antes de publicar cualquiera: `npm run typecheck && npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint`, las unitarias y `npm run build`.

## 5. Control de diseño con 21st (`mcp__21st__check`, gratis)

Se mandaron extractos de 7 archivos: hoy-bento, hoy/responder, conversation-thread, ficha-actions, lista-en-lugar, tablero-tareas y tarea-oficina.

| Resultado | Dónde | Lectura |
|---|---|---|
| 1 error `focus-outline-none` | Compositor de conversation-thread | Falso positivo parcial: `focus-gold` (globals.css:233) da foco visible. Revisar el contraste del anillo sobre el fondo oscuro. |
| 1 aviso `a11y-autofocus` | lista-en-lugar | Va como H10. |
| 6 sugerencias `typography-arbitrary-size` | ficha-actions (3) y hoy/responder (3) | Van como H12. |
| Sin hallazgos | tablero-tareas, hoy-bento, tarea-oficina | — |

No se usó `mcp__21st__create` (gasta créditos).

## 6. Supuestos anotados (no había a quién preguntar)

1. No hay agenda de profesionales. Lo más simple es sugerir los destinatarios ya usados (H1-A).
2. Los minutos por día son estimados y no medidos. Para medirlos, contar clics con el registro de eventos que ya existe antes y después.
3. Nada mezcla listas de rubros. Solo se muestran cifras por perfil (H5).
4. Lo que gasta (H4-C, H8, H3-C) queda para consultar con el dueño (orden 3).

## 7. Herramientas usadas

- skill `10x-Team:senior-engineer`;
- `mcp__21st__check`;
- Bash, grep y lectura de código;
- `git log` para descartar lo publicado el 11/12.
