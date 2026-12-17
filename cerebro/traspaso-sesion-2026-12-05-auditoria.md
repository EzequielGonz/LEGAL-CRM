---
description: Checkpoint de la auditoría del panel al 5/12 para retomar en otra sesión. Qué quedó hecho, qué falta y el pedido listo para pegar.
actualizado: 2026-12-05
---

# Traspaso · auditoría del panel (5/12)

## Dónde está todo

| Qué | Dónde |
| --- | --- |
| Rama de trabajo | `claude/great-meitner-w1idrk` (PR en borrador 86 de LEGAL-CRM) |
| Informe final | `docs/oficina/2026-11-27-auditoria-web.md` y `.docx`. **Se edita a mano**: los guiones que lo armaban estaban en una carpeta temporal y ya no existen |
| Producción | Sin cambios: sigue en `4b43995` (27/11). Nada publicado |
| Tarea de la Oficina | `3273e5f1-8837-409b-ac65-784d0cd4dadf`, en «lista»; falta actualizarle el resultado |
| Seguridad reservada | 5 hallazgos (K006, K009, K022, K074, K079): el detalle se le mandó al dueño en un Word privado. No va al repo |

## Dos urgentes para los dueños

1. **Gemini sin crédito prepago** desde el 4/12 a las 16:12 (error 402 en el registro de Vercel). Bots, Jarvis y seguimiento de campañas no contestan. Recargar en AI Studio. Al 4/12 21:20 nadie había quedado sin respuesta; no se volvió a mirar después. Hay 1 campaña en curso.
2. **Contacto de la marca**: la prueba de formularios guardó la marca en Autos, Marketing y Coberturas (5/12 00:30 UTC) y hoy `brand_briefs.contacto` de esos tres tiene solo `whatsapp`. No se sabe qué había antes (el registro de cambios no lo guarda). Revisar y recargar, o recuperar de una copia de la base anterior a esa hora.

## Hecho

- Informe con 298 hallazgos (1 crítico, 31 graves); 27 de esos 32 arreglados en la rama; 35 arreglados en total.
- Arreglos del 5/12 en la rama: cartel de «IA sin crédito» (Salud, Jarvis, asistente), «Línea que envía» de campañas (W111), guardado de la marca que conserva el contacto.
- 1.035 pruebas automáticas pasan; tipos bien.
- Prueba con clics de Jarvis y Cerebro: 18 hallazgos, revisada (15 confirmados, 2 falsos, 1 dudoso).
- Prueba con clics de formularios: 16 hallazgos, **sin revisar por un segundo agente**.

## Falta, en este orden

1. ~~Comprobar en la base si Gemini volvió y si quedó algún entrante sin respuesta desde el 4/12 a las 21:20.~~ **Hecho 5/12 12:45 (hora AR):** Gemini volvió. Últimos 402: 4/12 21:38 y 21:41; primera respuesta buena 4/12 23:01; desde ahí 8 turnos sin error y 0 errores 402 en Vercel en las últimas 12 h. Sin respuesta quedó 1 sola charla: Coberturas, entrante del 4/12 21:38 (el turno cayó por el 402), hoy en «cerrado perdido» con IA activa. Civil: 3 charlas, todas contestadas. Contacto de la marca: Autos, Marketing y Coberturas siguen solo con WhatsApp (guardado 5/12 00:30); VITA completo (6 datos). No hay copia en el repo; recuperar solo desde un respaldo de la base, con OK de los dueños.
2. Revisión de la prueba de formularios por un segundo agente.
3. Prueba con clics de Chats y ficha (acciones internas, sin mandar mensajes).
4. Las dos revisiones de seguridad (separación entre rubros; sesión y permisos). Detalle fuera del repo.
5. Segunda opinión de diseño con naksha.
6. Revisión de todos los arreglos de la rama por otro modelo, y ver en la vista previa los tres del 5/12.
7. Sumar todo al informe, regenerar el Word, actualizar la tarea de la Oficina y el cuerpo del PR 86.
8. Publicar la tanda 0 **solo con el OK de los dueños** (respaldo de main antes; mirar campañas antes y después).
9. Después: W021, W070, «Reabrir con plantilla», K001, K003; y recién entonces el plan del 27/11 (A3 a A8).

## Lo aprendido para no repetir

- El límite de uso cortó el flujo de agentes dos veces. Lanzar **de a una tarea por vez**, con notas guardadas en el repo o entregadas, no en la carpeta temporal.
- Ninguna prueba guarda formularios en producción «sin cambios»: un guardado puede no ser neutro. Los guardados se prueban con el servidor simulado.
- Antes de cada `git push`: barrido, recibo en `.superstack/outward-pass` y push, cada uno en un comando aparte.
- La sesión del navegador de la auditoría no se traspasa: hay que volver a entrar con el código, pasado por variable de entorno y sin escribirlo en archivos. Conviene que los dueños lo cambien antes.

## Pedido listo para pegar en la sesión nueva

```text
Retomá la auditoría del panel desde cerebro/traspaso-sesion-2026-12-05-auditoria.md (rama claude/great-meitner-w1idrk, PR 86). Regite por ORDENES.md.
Primero comprobá en la base y en el registro de Vercel si Gemini volvió a tener crédito y si quedó algún mensaje entrante sin respuesta desde el 4/12 a las 21:20, y decime el estado del contacto de la marca en Autos, Marketing y Coberturas.
Después seguí la lista «Falta, en este orden» del traspaso, de a una tarea por vez, sin guardar formularios reales en producción y sin mandar mensajes a nadie.
No publiques nada sin mi OK. Al cerrar cada tarea actualizá el informe docs/oficina/2026-11-27-auditoria-web.md, el Word y el traspaso, y subí la rama.
```

## Sesión del 5/12 por la tarde (punto de retorno para compactar)

**Pedido del dueño (en orden):** 1) comprobar Gemini, entrantes sin respuesta desde 4/12 21:20 y contacto de marca en Autos, Marketing y Coberturas, e informar antes de seguir; 2) seguir «Falta, en este orden» de a una tarea: revisión de formularios por segundo agente → prueba con clics de Chats y ficha → dos revisiones de seguridad → segunda opinión de diseño con naksha → revisión de todos los arreglos por otro modelo; 3) reglas: no guardar formularios reales en producción (los guardados, con servidor simulado), no mandar mensajes ni tocar campañas, **el detalle de seguridad va en un Word aparte y nunca al repo**, no publicar sin su OK, notas de cada tarea en el repo o entregadas (no en carpetas temporales); 4) al cerrar cada tarea: actualizar `docs/oficina/2026-11-27-auditoria-web.md`, su Word, este traspaso, la tarea de la Oficina (`3273e5f1-8837-409b-ac65-784d0cd4dadf`) y subir la rama. El código del panel lo pasa él aparte: nunca escribirlo en archivos.

**Segundo mensaje (5/12 tarde):** «1 ¿qué charla de Coberturas? 2 hacelo vos, pero chequeá que esté todo ok y corresponda cada cosa a cada rubro. Antes de empezar, prepará para compactar sin perder detalle.» → autorizó a Claude a recargar el contacto de marca de los 3 rubros en la base, verificando que cada dato sea del rubro correcto.

**Datos técnicos para no volver a buscar:**

| Qué | Valor |
| --- | --- |
| Supabase | proyecto `enhgkeqiqcuwafsedaza` (legal-crm, sa-east-1) |
| Vercel | proyecto `prj_liUp46HbkMc0lPlhX1hX5CVLwsYt`, equipo `team_DGPKq7VRI79P0koUBcsxu1IH`. El registro sin `group_by` y con ventana larga se corta a los 7 s: usar `group_by` o ventanas cortas |
| Tablas | `agent_turn_logs` (resultado, error, uso, created_at), `messages` (direction es enum `entrante`/`saliente`), `conversations` (area, status, ai_enabled, human_takeover_at), `brand_briefs` (rubro_id, contacto jsonb, web), `rubros` (slug, name) |
| Slugs de rubro | `juridico`, `marketing`, `coberturas_medicas`, `agencia_0km` |
| Gemini | 402 el 5/12 00:38 y 00:41 UTC; primera respuesta buena 02:01:59 UTC; después, sin errores |
| Charla sin respuesta | 1, área `coberturas_medicas`, entrante 5/12 00:38:03 UTC, status `cerrado_perdido`, IA activa, sin humano |
| Contacto de marca | Autos (upd 00:30:02 UTC), Marketing (00:30:33), Coberturas (00:31:05): solo `whatsapp`. VITA: email, horario, facebook, teléfono, whatsapp, instagram (19/10) |

**Trampas de esta sesión:** en la rama `claude/friendly-euler-c852rq` quedó un stash (stash@{0}) con `cerebro/conversaciones/2026-12-05.md`; ese archivo ya está en esta rama, el stash se puede ignorar (el gancho prohíbe borrarlo). El gancho de superstack pide recibo en `.superstack/outward-pass` antes de subir; escribir el recibo a mano fue rechazado: la subida va sola en su comando y pasa al repetirla (queda registrado). Ningún comando de la terminal puede contener la palabra de subida de git si no es la subida misma: el gancho lo frena entero.

**Hecho después del punto de retorno (5/12 12:54 AR):**

- Charla de Coberturas sin respuesta: era spam (invitación a una tienda en línea con enlace), en una charla de la campaña «Obra Social Frío - Octubre 2026» donde la persona había dicho «Ahora no» el 24/10. No requiere respuesta.
- Contacto de marca recargado en la base (autorizado por el dueño): Autos, Marketing y Coberturas ahora tienen email, teléfono, Instagram, Facebook y el WhatsApp que ya estaba. Fuente: las constantes de cada landing (`0km-kocos-agencia/apps/web/src/constants/brand.ts`, `agencia-kocos-mkt/apps/web/src/constants/site.ts`, `coberturas-sociales-landing/apps/web/src/constants/brand.ts`), cruzadas con `cerebro/01-negocio-y-marcas.md`. El cambio solo se aplicó si el WhatsApp guardado coincidía con el de su rubro (control contra mezclas). Ningún dato se repite entre rubros. Horario: no hay fuente para los 3 rubros; se dejó sin cargar. Ojo: el correo de Marketing es `agenciakocos@…` (así figura en su web).
- Riesgo vigente: en producción, guardar el formulario de Marca vuelve a dejar el contacto solo con WhatsApp (el arreglo `2fc95aa` está en la rama, sin publicar). Hasta publicar, no guardar Marca en producción.

**Tercer y cuarto mensaje del dueño (5/12 tarde):** «son 4 marcas, ¿cuáles tenés como 3?» · «¿con qué te referís a horario?» · «el email de marketing está bien» · «no entiendo lo del formulario de marca» · después: «Horario: atención 24/7 si nos llega un mensaje. ¿Las 4 marcas las arreglaste? 4: sigo sin entender pero hacelo. Respondé, explicame el punto 4 y prepará para compactar.»

**Hecho (5/12 ~13:05 AR):** horario «Atención 24/7 por mensaje» cargado en Autos, Marketing y Coberturas (igual que VITA). Comprobado en la base: **las 4 marcas tienen los mismos 6 campos** (email, facebook, horario, instagram, teléfono, whatsapp), cada uno con datos de su rubro. Email de Marketing (`agenciakocos@…`) confirmado por el dueño.

**PRÓXIMO PASO, AUTORIZADO por el dueño («hacelo»):** publicar en producción SOLO el arreglo `2fc95aa` («Marca: guardar el brief conserva el contacto que el formulario no muestra»; 3 archivos: `src/app/api/contenido/brief/route.ts`, `src/lib/marca-contacto.ts`, `tests/unitarias/marca-contacto.test.ts`). Cómo: etiqueta de respaldo `respaldo/main-<fecha-hora>` sobre main → rama nueva desde main → cherry-pick de `2fc95aa` → typecheck + pruebas unitarias → subir a main → comprobar que Vercel quede en verde y anotar la versión → probar con el servidor simulado (no guardar Marca en producción) → avisar al dueño que ya pueden apretar Guardar. No publicar el resto de la rama (tanda 0 sigue esperando su OK).

**Después:** retomar la lista «Falta, en este orden» desde el punto 2 (revisión de la prueba de formularios por un segundo agente).

## Cierre de la sesión del 5/12 (para abrir una nueva)

- Todo guardado y subido a la rama `claude/great-meitner-w1idrk` (PR 86 en borrador). Nada publicado en producción en esta sesión: el arreglo `2fc95aa` sigue solo en la rama.
- **Lo primero en la sesión nueva:** el «PRÓXIMO PASO, AUTORIZADO» de arriba (publicar solo `2fc95aa`). Hasta que esté publicado, nadie debe apretar Guardar en Configuración → Perfil y marca → «Marca del perfil».
- **Después:** la lista «Falta, en este orden» desde la revisión de la prueba de formularios por un segundo agente, con las reglas del dueño de esta sesión (sección «Sesión del 5/12 por la tarde»).
- Trampas: ver «Trampas de esta sesión» (gancho de subida, stash viejo en otra rama).

## Sesión del 5/12, segunda tarde (punto de retorno para compactar, ~14:35 AR)

**Pedido vigente del dueño:** 1) publicar SOLO `2fc95aa` y avisar cuándo se puede apretar Guardar; 2) seguir «Falta, en este orden» de a una tarea (revisión de formularios → clics de Chats y ficha → dos revisiones de seguridad → naksha → revisión de todos los arreglos por otro modelo); 3) reglas: nada se guarda en producción (guardados, con servidor simulado), sin mensajes ni campañas, seguridad en Word aparte y nunca al repo, nada más se publica sin su OK, notas en el repo o entregadas, el código del panel nunca en archivos; 4) al cerrar cada tarea: informe `.md`, su Word, este traspaso, tarea de la Oficina `3273e5f1-8837-409b-ac65-784d0cd4dadf` y subir la rama. **Nuevo (5/12):** usar subagentes, con modelo y esfuerzo más chicos a criterio de Claude (anotado en `DUENO.md`, punto 10).

**Hecho en esta sesión:**

| Qué | Resultado |
| --- | --- |
| Arreglo de la marca en producción | **Publicado.** main = `d732608` (cherry-pick de `2fc95aa` sobre `b2c2e49`). Vercel `dpl_5Vx4wCrnWSoG9ZVGZ61JnTV5xr9X` en READY con alias `legal-crm-nine.vercel.app`. Nada más de la rama se publicó |
| Respaldo de main | Rama `respaldo/main-20261205-135919` → `b2c2e49` (creada justo después de subir; el control automático no corrió porque la sesión abrió fuera de la carpeta, y GitHub rechaza etiquetas desde la nube: 403). Volver atrás = llevar main a esa rama |
| Pruebas antes de subir | Tipos y lint bien. Unitarias: 995 de 996. Falla al azar (1 de 8 corridas, también en main sin el arreglo) «A29/Search Console… firma alterada» en `tests/unitarias/reglas-base-captacion.test.ts`: hallazgo nuevo para el informe (prueba inestable), no es del arreglo |
| Base | Las 4 marcas con 6 datos de contacto (comprobado después de publicar) |
| Producción real | Antes estaba en `b2c2e49` (no en `4b43995` como decía este traspaso: otras sesiones publicaron #96 a #98) |

**Corriendo al compactar (3 subagentes en segundo plano; el resultado llega solo como aviso):**

1. Prueba del guardado de la marca con servidor simulado (app local + base falsa en memoria, en `/home/user/LEGAL-CRM`). **Hasta que termine bien, no decirle al dueño que puede apretar Guardar.**
2. Revisión de los 16 hallazgos de formularios contra el código (solo lectura). Al llegar: pasar el veredicto a la sección «Formularios, filtros y controles» del informe y cambiar su título a «revisado».
3. Prueba con clics de Chats y ficha (modelo intermedio; corta toda escritura antes de salir). Deja guion en `docs/oficina/auditoria-web/flujo-chats-ficha.js` y notas en `docs/oficina/auditoria-web/datos/prueba-clics-chats-ficha.md`. Claude audita antes de sumarlo al informe (que no haya datos personales y que las escrituras reales sean 0).

**Falta después:** dos revisiones de seguridad (detalle solo en Word para el dueño) → naksha → revisión de todos los arreglos por otro modelo → informe, Word, tarea de la Oficina y cuerpo del PR 86.

**Datos para no volver a buscar:** copia de trabajo de esta rama en `/home/user/LEGAL-CRM-auditoria`; `/home/user/LEGAL-CRM` quedó en `claude/trusting-lamport-z3ikbc` = main publicado. Sesión del panel ya iniciada, guardada fuera del repo en la carpeta temporal de la sesión (`sesion/sesion.json`); si se pierde, volver a entrar con `docs/oficina/auditoria-web/entrar.js` y el código por variable de entorno. Subir: el control de superstack frena la primera vez; repetir el mismo comando y pasa. Las etiquetas no se pueden subir desde la nube: el respaldo va como rama.

## Checkpoint del 5/12 (~14:50 AR)

**Cerrado desde el punto anterior:**

- **Prueba con servidor simulado del guardado de la marca: pasó 13 de 13** (app local `next dev` en `d732608` contra una base falsa en memoria; nada real tocado). Guardar sin cambios conserva los 6 datos; cambiar o vaciar el WhatsApp toca solo esa clave; fila sin contacto o inexistente no rompe; un rubro no toca a otro; sin sesión o con firma alterada, 401. Comprobado además en la base real: los valores de contacto de las 4 marcas son todos texto y cortos (máx. 54), así que el primer guardado real no pierde nada.
- **Se le avisó al dueño que ya pueden apretar Guardar** en Configuración → Perfil y marca → «Marca del perfil». No probado: el formulario con clics en navegador ni contra la base real. Ofrecido: mirar la base después del primer guardado real.
- Hallazgos nuevos de esa prueba, **pendientes de sumar al informe** (ninguno afecta al formulario de hoy): (1) un PUT a `/api/contenido/brief` sin la clave `contacto` borra el WhatsApp guardado; (2) valores de contacto que no sean texto se pierden al guardar y los de más de 200 caracteres se cortan; (3) cuerpo que no es JSON devuelve «Perfil no válido.»; (4) el resto del brief (servicios, público) se reemplaza entero en cada guardado; (5) leer y guardar no es atómico: dos guardados simultáneos pueden pisarse. Más la prueba inestable de Search Console (ver punto anterior).
- PR 101 de LEGAL-CRM en borrador (rama `claude/trusting-lamport-z3ikbc`): solo el registro de mensajes del dueño. No fusionar sin OK: subir a main publica.

**Sigue corriendo (2 subagentes; el resultado llega como aviso):** revisión de los 16 hallazgos de formularios contra el código, y prueba con clics de Chats y ficha (su guion `docs/oficina/auditoria-web/flujo-chats-ficha.js` está sin guardar en git a propósito: se audita antes).

**Próximo:** auditar esos dos resultados y sumarlos al informe y al Word → dos revisiones de seguridad (detalle solo en Word al dueño) → naksha → revisión de todos los arreglos por otro modelo → tarea de la Oficina y cuerpo del PR 86.

## Checkpoint del 5/12 (~15:40 AR, después de un corte por límite de uso)

**Cerrado y ya en el informe, el Word (regenerado con pandoc desde el `.md`, usando el Word anterior como plantilla) y la tarea de la Oficina (tabla `bandeja_claude`):**

- Revisión de formularios por otro agente: 20 partes → 15 confirmadas, 2 falsas, 3 dudosas; 4 hallazgos nuevos. Claude comprobó por muestreo 5 de las evidencias.
- Prueba simulada de la marca y sus 5 detalles menores; prueba automática inestable de Search Console.
- **Chats y ficha: BLOQUEADA.** Producción contesta 401 «Llave de captura inválida» a todo pedido privado que sale de este entorno (el proxy agrega `x-captura-key`; el panel, al verla, ignora la cookie). Comprobado por Claude con dos pedidos. No se esquivó. **Pendiente del dueño:** igualar la llave del entorno de Claude con `PANEL_LLAVE_CAPTURA` en Vercel. Mientras no se arregle, desde la nube no se puede mirar ninguna pantalla privada (afecta también a naksha si quiere ver producción y a «ver en la vista previa»: probar si la vista previa también la recibe). Quedaron el guion con corte de escrituras (`flujo-chats-ficha.js`) y 3 hallazgos leídos en el código (casilla «Agente IA activo» y ficha de Jurídico no miran la respuesta: graves; cancelar cita sin confirmar: medio).
- PR 101: se quitó la suscripción a avisos (regla del dueño).

**Próximo:** dos revisiones de seguridad leyendo el código (detalle solo en Word al dueño, fuera del repo) → naksha → revisión de todos los arreglos por otro modelo → cuerpo del PR 86.

## Revisión de los arreglos por otro modelo (5/12, ~16:10 AR): hecha

Resumen en el informe (sección nueva antes de «Plan de arreglos por tandas»). Pendiente de corregir en la rama antes de publicar la tanda 0: `0684c630` (instrucción «ninguna» de `escalar_a_humano`, `src/lib/ai-agent/agent.ts:710` y `respuesta-vacia.ts`: el silencio intencional no debe pedir persona), `2e8db6be` (`perfilesSinLineaActiva` en `src/lib/salud/reglas.ts:196` e `index.ts`: contar `wasender_lineas` habilitadas y conectadas), `da49efcd` (`src/app/api/agentes/pedidos/route.ts`: filtrar por rubro en GET y comprobarlo en PATCH). Decisión del dueño: reintento del primer mensaje del formulario (`748297f1`).

Observaciones menores, por si se retoman: `RecordarPerfil` corre también en /login (POST con 401 en cada navegación) y guarda la cookie después de mostrar la pantalla; `sumarMetadataMensaje` lee y escribe sin bloqueo; anillo de Activos muestra número aunque la cuenta falle; el hilo trae los últimos 300 mensajes y puede decir «todavía no escribió»; el gasto de IA que no se pudo guardar no cuenta para el tope; Salud queda en rojo «IA sin crédito» hasta 24 h después de recargar; el detalle de campaña espera hasta 7 s a Meta y no guarda el fallo en memoria; el texto del pedido de mejora se corta en el primer «]».

Seguridad, separación entre rubros: hecha (0 críticos, 0 graves, 2 medios, 4 menores). Detalle fuera del repo. Falta la de sesión y permisos y armar el Word.

## Checkpoint del 5/12 (~16:50 AR): seguridad entregada

- **Las dos revisiones de seguridad: hechas** (lectura de código). Sesión y permisos: 0 críticos, 3 graves, 6 medios, 3 menores. Rubros: 0, 0, 2, 4. **Word privado entregado al dueño por el chat** (no está en el repo; los borradores quedaron en la carpeta temporal y se pierden al cerrar). En el informe público solo van los totales.
- **Trampa nueva y seria:** el gancho `conversaciones.py` anota los informes de los subagentes como si fueran mensajes del dueño en `cerebro/conversaciones/AAAA-MM-DD.md` de `/home/user/LEGAL-CRM` (repo público). El de seguridad se frenó antes de subir. **Antes de cada commit de ese archivo, revisar que no tenga bloques `<agent-message`.** Arreglo propuesto al dueño (pendiente de su OK): que el gancho ignore lo que empieza con el aviso de subagente. En main quedaron cinco informes viejos de otras sesiones (PR 98), sin tocar.
- **main se movió por otras sesiones:** después de `d732608` entraron #100 (video de la Oficina) y #102 (llamada al captado). Producción ya no es `d732608`; el arreglo de la marca sigue adentro. La rama de la auditoría diverge de main: hay que traer main antes de publicar la tanda 0 (ojo `X-Frame-Options`: main `SAMEORIGIN` por el video, la rama `DENY`).
- **Pendiente del dueño:** igualar la llave de solo mirar (opción A: mismo valor en Vercel y en el entorno; B: quitarla del entorno un rato); decidir el reintento del primer mensaje del formulario; OK para arreglar el gancho; cambiar el código del panel (quedó en el chat).
- **Falta:** Chats y ficha con clics y naksha (bloqueados por la llave) → corregir en la rama los 3 puntos de la revisión cruzada → cuerpo del PR 86 → publicar la tanda 0 solo con OK.
