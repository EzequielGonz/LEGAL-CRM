# Recorrido con clics · Laboratorio y Bot IA (27/11)

Producción, sesión compartida, `abrir({escribir:true})`. Scripts `01`–`14` y salidas `out-*.json` en esta carpeta. Capturas `shots/acc-laboratorio-*`.
La corrida tuvo dos tramos: 17:25 UTC (recon, primer simulador, alta del rol de prueba) y 21:33–21:56 UTC (el resto). Llamadas a la IA: 12 de 15.

## Veredicto sobre la auditoría de código

- **Confirmado en vivo.** «Probar conversación» (Bot IA → opciones avanzadas) contesta siempre «Entiendo. ¿Me contás un poco más para orientar la consulta?». Lo probé con 4 textos distintos, 2 agentes y un caso de control: misma frase en cada turno. El pedido sale sin `proveedor` y el servidor usa el generador simulado (`servicio.ts:186`).
- **Confirmado en vivo.** «Correr evaluación» evalúa esa misma frase: 16 casos en 6,4 s, sin IA. Dio comercial 13–14/16 por rubro y 4 fallos críticos. Autos 0 km sacó 14/16 y 0 fallos con la frase fija, o sea que el umbral de publicación (14) casi se alcanza sin bot.
- **Confirmado por código y por estado en pantalla, sin publicar.** Publicar solo cambia la etiqueta `publicacion` en `agent_library`. El bot en vivo lee la biblioteca solo si hay una asignación activa (`agent.ts:319`), y los 4 perfiles muestran «Estado actual: sin asignaciones». Los 5 agentes están «Apagado · preparado». No lo ejecuté: pide el código.

## Qué es cada control

| Control | Dónde | Veredicto |
|---|---|---|
| Probar en un toque (chips) | /laboratorio | Real: precarga el simulador, no manda nada |
| Probá el bot (un rol o comparar dos) | /laboratorio | Real: Gemini con el prompt en vivo, herramientas simuladas |
| Calidad del rol | /laboratorio | Real pero superficial: 4 chequeos por palabras |
| Mejorar este rol con Jarvis | /laboratorio | Real: abre /asistente con el texto escrito, no lo envía |
| Crear rol / Archivar rol | /laboratorio | Real, con confirmación, sin doble envío |
| Pedir mejora (rol) | /laboratorio | Decoración: guarda en una tabla que ninguna pantalla muestra |
| Usar en una campaña | /laboratorio | Peligroso (cambia el bot de una campaña). Solo abrí el panel |
| Ficha del negocio | /laboratorio y Bot IA | Peligroso (rige en la próxima respuesta). Probé escribir y deshacer |
| Publicar un agente | /laboratorio | Decoración que se anuncia como peligrosa. Sin probar: pide código |
| Qué cambió | /laboratorio | Real: registró alta y archivo del rol con hora argentina |
| Probar con charlas inventadas | detalle técnico | Real, pero con doble envío |
| Asistente del laboratorio | detalle técnico | Real: el chip manda la pregunta al instante y guarda la charla |
| Usar versión, guardar instrucciones, prueba en campaña, aplicar rol, proveedor | detalle técnico | Peligrosos. Sin tocar |
| Probar el bot real | Bot IA ×4 | Real: simulación, no manda nada (verificado en `probar-real.ts`) |
| Informe de mejoras | Bot IA | Real: IA sobre charlas reales, queda guardado |
| Crear como rol nuevo (propuesta) | Bot IA | Real, con confirmación |
| Sumar al bot del perfil (propuesta) | Bot IA | Peligroso (ficha activa al instante). Sin tocar |
| Pedírselo al asistente / Pedir un cambio al bot | Bot IA | Real: abre Jarvis con el texto, no envía |
| Roles por base: selector de cada base | Bot IA | Peligroso: cambia el bot de esa base al elegir, sin confirmar. Sin tocar |
| Roles por base: Editar / Archivar | Bot IA | Real. Editar guarda sin confirmar |
| Probar conversación | Bot IA avanzado | Decoración (frase fija) |
| Ver resultados / Correr evaluación | Bot IA avanzado | Decoración que habilita o traba la publicación |
| Pedir mejora (agente) | Bot IA avanzado | Decoración, con promesa falsa |
| Crear agente / Asignar versión | Bot IA avanzado | Sin probar: piden código |
| Configuración que responde hoy | Bot IA avanzado | Peligroso (instrucciones y encendido del bot real). Sin tocar |
| /biblioteca-agentes | — | Real pero inerte: editar pide código |
| /comparacion-agentes | — | Redirección a Bot IA |

## Hallazgos

1. **Alto · Evaluación y prueba de Bot IA son de mentira.** Ver veredicto. La pantalla dice «Modelo activo: gemini-3.8-flash» y «Simulación guardada», sin avisar que respondió un guion fijo.
2. **Alto · Selector «Rol de cada base» cambia el bot en vivo sin confirmar** (`roles-por-base.tsx:197`). Un cambio accidental con el teclado o la rueda alcanza. Hay 16 selectores en Jurídico y 47 en Marketing. «Editar» un rol asignado también guarda directo. No ejecutado sobre datos reales; el guardado directo lo comprobé con mi rol de prueba.
3. **Alto · «Pedir mejora» no llega a nadie.** Dos entradas (Laboratorio y Bot IA) guardan en `agent_requests`; ninguna pantalla lo lista. Los textos prometen «para que una persona lo revise» y «se convierte en una versión nueva en el próximo bloque».
4. **Medio · Doble clic en «Probar con charlas inventadas» lanza dos simulaciones.** Dos POST a 2 ms, los dos aceptados (202). Gasta IA doble y consume dos lugares del tope diario. El candado «ya hay una corriendo» no es atómico.
5. **Medio · «Publicar un agente» dice que «puede cambiar cómo responde el bot» y la Biblioteca dice que «ninguno responde mensajes».** Hoy vale lo segundo.
6. **Medio · «Probar el bot real» no es igual al vivo en su propio mensaje de ejemplo.** Con «¿De dónde sacaste mi número?» en vivo responde una disculpa fija sin IA (`inbound.ts:353`); la prueba fue a Gemini (16.492 tokens) y devolvió otro texto.
7. **Medio · «Probar el bot real» no mira el tope de gasto de IA.** El simulador del Laboratorio sí. Cada prueba consume 16.000–26.000 tokens de entrada.
8. **Medio · Los roles archivados no se ven ni se recuperan desde ninguna pantalla.**
9. **Medio · «Cerrar sesión» no invalida la sesión en el servidor.** Un clic involuntario de mi script cerró la sesión de mi navegador; la misma cookie guardada siguió entrando. Solo se borra la cookie local.
10. **Bajo · Crear un rol desde el informe no refresca «Roles por base»** hasta recargar, y el aviso manda a buscarlo ahí.
11. **Bajo · Listas de modelos con nombres repetidos** («Gemini 4» cuatro veces, «Gemini Rápido» tres): no se distinguen.
12. **Bajo · Estados de campaña en crudo** («pausada», «finalizada») en «Usar en una campaña»; el mapa espera estados en inglés.
13. **Bajo · El comparador tarda 23,7 s** (dos llamadas en serie). Tiene indicador.
14. **Bajo · Bot IA de Coberturas, Autos y Marketing tarda 15–16 s en quedar quieta** la primera vez (5–6 s después); /biblioteca-agentes 14 s.
15. **Bajo · «Evaluación guardada: 4 fallos críticos» sale en verde**, y la tabla muestra rubros como `coberturas_medicas`.
16. **Bajo · /comparacion-agentes?perfil=inexistente termina en 404.**
17. **Bajo · La fecha del informe usa la zona del navegador**, no la de Argentina como el historial.
18. **Bajo · Una base del perfil Autos 0 km se llama «vita».** No pude confirmar si es de prueba o está mal ubicada.
19. **Bajo · El simulador del Laboratorio no muestra herramientas ni conocimiento usado**, aunque la respuesta los trae; «Probar el bot real» sí.

Fuera de mi zona, visto de paso: el cartel de errores de IA en Bot IA muestra nombre y apellido de un prospecto.

## Lo que funcionó bien

- Crear rol: valida vacío y teléfonos, confirma, escapa HTML, un solo POST con doble clic, queda al recargar.
- Archivar rol (dos caminos): confirma, un POST, actualiza lista, tablero, historial y opciones del simulador.
- Simulador y «Probar el bot real»: botón deshabilitado con vacío o espacios, tope de 600 caracteres, indicador de espera, sin doble envío.
- Capa de crisis en la prueba: respuesta fija en 0,5 s, sin IA.
- Informe de mejoras: doble clic → un POST; listo en ~30 s; sin teléfonos ni correos en el texto.
- Separación de rubros: cada Bot IA mostró solo su marca, sus agentes y sus bases.
- Sin errores de JavaScript ni respuestas 5xx en toda la corrida.

## Creado en producción

| Qué | Dónde | Cómo quedó |
|---|---|---|
| Rol «PRUEBA AUDITORÍA 27/11» | Marketing | Archivado (activo y sin asignar entre 17:27 y 21:55 UTC) |
| Rol «PRUEBA AUDITORÍA 27/11 (informe)» | Coberturas | Archivado |
| 2 pedidos de mejora «PRUEBA AUDITORÍA 27/11 … descartar» | `agent_requests` | Pendientes: no hay pantalla para descartarlos |
| 2 simulaciones con un caso propio rotulado | Laboratorio técnico (Jurídico) | Terminadas; cuentan en el tope diario |
| 5 corridas de «Probar conversación» + 16 de la evaluación | `simulation_runs`, `eval_results` | Guardadas, sin IA |
| `ultima_evaluacion` del agente «principal» | Biblioteca | Quedó con 4 fallos y comercial 13 (antes vacía). No se puede revertir desde la pantalla |
| Informe de mejoras de 7 días | Coberturas | Listo; es el que se ve primero. Una propuesta figura «Rol creado ✓» |
| 1 charla con el asistente del laboratorio | Jurídico | Guardada en charlas anteriores |
| 1 registro de «salida» | accesos | Por el clic involuntario en «Cerrar sesión» |

## Sin probar

- Publicar o pausar agente, Crear agente, Asignar versión, editar en Biblioteca: piden el código y cinco intentos fallidos bloquean 15 minutos.
- Usar rol en campaña, selector de rol por base, guardar ficha, sumar propuesta al bot, usar versión, guardar instrucciones, prueba en campaña, cortar prueba, aplicar rol, agregar proveedor, «Configuración que responde hoy», asignar versión del conocimiento: cambian el bot real (límites 1 y 3).
- Mensajes de 8 turnos y textos muy largos en «Probar el bot real»: por el tope de IA.
- Errores 429 (tope de gasto) y 502 del simulador: no se dieron.
- Vista de teléfono y modo claro.
