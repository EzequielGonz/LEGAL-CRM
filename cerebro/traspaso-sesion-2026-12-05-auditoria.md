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
