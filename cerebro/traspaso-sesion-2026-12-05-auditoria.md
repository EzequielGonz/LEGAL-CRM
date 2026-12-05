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
