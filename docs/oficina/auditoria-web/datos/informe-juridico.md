# Auditoría en navegador · Perfil Jurídico (Civil y Penal)

Producción, 27/11/2026, entre las 21:30 y las 22:00 UTC. Solo lectura: el ayudante no registró ningún pedido de escritura ni cortado. Sin datos personales en este informe.

## Lo más importante

1. **El perfil activo cambia solo.** Con Coberturas activo, abrir `/hoy` precarga `/configuracion` y esa precarga deja la cookie de perfil en Jurídico. Al recargar `/hoy`, el panel pasa a Estudio Jurídico VITA sin que nadie haya hecho clic. Reproducido dos veces.
2. **Penal sigue apareciendo como una segunda línea a medio armar**, aunque la orden vigente es una sola línea de Jurídico (la de Civil). Ajustes ofrece «Activar la línea PENAL» y la carga de bases deja elegir «Penal».
3. **El mismo indicador da números distintos según la pantalla**, medidos en el mismo minuto:
   - «Esperan a una persona»: 14 en Estadísticas, 17 en Prospectos, 18 en Citas › Atención humana.
   - «Seguimientos caídos»: 55 en Estadísticas, 50 en su propia lista, en Descartados y en Seguimiento.
   - Respondieron de la base más nueva: 22 en «Por base», 23 en Bases y en Campañas.
4. **«Agendados» en Campañas no son citas.** Cuenta contactos en estado agendado o ganado. La Agenda está vacía y Estadísticas dice «No hay citas próximas», pero las tarjetas muestran 3, 5 y 1 agendados. Un borrador con 0 envíos muestra 1.
5. **A 1024 de ancho el chat no se puede leer.** La columna de la conversación queda en unos 140 px, con una palabra por renglón.

## Qué pasaba en la operación mientras se auditaba

- Meta bajó la calidad de la línea CIVIL y la campaña en curso se pausó sola cerca de las 21:45 UTC. No es una falla del panel.
- Hay personas con estado «Espera a una persona» desde hace una y dos semanas, y 8 seguimientos trabados por «conflicto de horario» desde el 16/11 y el 20/11.

## Hallazgos

### Alto

| # | Ruta | Qué pasa | Dónde nace |
|---|---|---|---|
| A1 | `/hoy` con otro perfil activo | La precarga de `/configuracion` (enlace «Cambiar el código», presente en todas las pantallas) fija la cookie de perfil en Jurídico. La recarga muestra Jurídico. | `src/middleware.ts:66-69` |
| A2 | `/configuracion`, `/bases`, `/agentes`, `/inbox`, `/contactos`, `/estadisticas` | Penal figura como línea desactivada con botón «Activar», con conexión suelta «asignar», 4 canales propios (uno «Landing (Penal) Conectado»), catálogo de plantillas propio, disponibilidad propia de 10 bloques, «Penal: responde la IA», y filtros de Área que dan listas vacías. | — |
| A3 | `/estadisticas`, `/prospectos`, `/agenda`, `/descartados`, `/seguimiento`, `/prospectos-por-base` | Contadores que no coinciden (detalle arriba). | `src/components/estadisticas/estadisticas-perfil.tsx:47`, `src/lib/indicadores.ts:64` |
| A4 | `/campanas` | «Agendados» no son citas y aparece en un borrador sin envíos. En el detalle el mismo número se llama «Cierres». | `src/lib/campaigns.ts:1159`, `src/components/campanas/campanas-list-view.tsx:105` |
| A5 | `/inbox/<id>` a 1024 | La conversación queda ilegible; los dos avisos de arriba ocupan unos 340 px de los 768. | — |

### Medio

| # | Ruta | Qué pasa | Dónde nace |
|---|---|---|---|
| M1 | `/agentes`, `/campanas/<id>`, `/bases/<id>` | Fechas en hora UTC: una base cargada el 24/11 a las 21:24 figura como 25/11 en Bot IA y en el selector de bases de la campaña; el detalle de la base muestra 04:57:22 donde «Por base» dice 01:57. | `src/components/agentes/roles-por-base.tsx:190`, `src/components/bases/base-detail-view.tsx:182` |
| M2 | `/campanas/<id>` pausada | Dice «no envía nada hasta que la lances y lo confirmes» (ya fue lanzada). El motivo de la pausa sale dos veces. «Línea que envía: CIVIL» lleva tilde verde de «Listo» mientras el bloqueo es esa línea. | `src/components/campanas/campaign-detail-view.tsx:151` |
| M3 | `/bases/<id>` contra `/campanas/<id>` | Misma base y campaña: «146 contactados, 15,8 % respondió» contra «116 con envío, 20 %». 116 + 28 fallidos + 2 contactados antes = 146: parece contar los envíos fallidos como contactados. | `src/components/bases/base-quality-panel.tsx:23` |
| M4 | todas | El aviso global mostraba nombre y apellido de un prospecto y la clave interna «falla_modelo», con doble punto. | — |
| M5 | `/inbox/<id>` | El primer mensaje de campaña se ve como «[Plantilla de campaña …: nombre_interno] Primer contacto automático a …» en vez del texto que recibió la persona. | — |
| M6 | `/inbox/<id>`, `/agentes`, `/prospectos/<id>` | El botón flotante de Jarvis tapa texto y botones abajo a la derecha. | — |
| M7 | `/configuracion`, fichas, `/prospectos-por-base` | Jerga técnica a la vista: nombres de variables del servidor, «Aprobada (APPROVED)», «es_AR · MARKETING», «Etapa 2 (bloque 2.2)», «pregunta 34», «campaigns-tick», «gemini_api», «Prefijo de credenciales»; en fichas «Falta: relato, lesion, … ubicacion sin confirmar»; «mkt» junto a cada base. | — |
| M8 | `/seguimiento` | El paso «Nunca respondió» dice «solo por líneas de Wasender» y esa línea está desconectada: en Jurídico no corre. El título dice «No hay que activar ni cargar nada» y abajo hay ajustes para apagar y un valor para guardar. | — |
| M9 | `/prospectos/<id>` | «Derivar a estudio jurídico» solo ofrece «Sin asignar» (no hay estudios cargados) y no lo explica; hay 24 captados sin derivar. | — |
| M10 | varias | Nombres que no coinciden entre menú, miga, título y pestaña (detalle abajo). | `src/app/(dashboard)/inbox/layout.tsx:4` |
| M11 | `/agentes` y otras | `/agentes` tarda unos 13 s en quedar quieta (3 de 3 veces; el servidor responde en 0,3 s). Otras rutas tardaron 12 a 15 s una vez cada una. En dos corridas hubo respuestas 503 en precargas y la página tardó 39 a 40 s. | `src/middleware.ts` |
| M12 | `/bases/<id>` | La vista de planilla muestra sin enmascarar CUIL, domicilio, diagnóstico médico y fecha de nacimiento, 100 filas por página. Para decidir. | — |

Detalle de M10:

- `/estadisticas`: menú «Resultados», pestaña «Historial», título «Estadísticas».
- `/prospectos`: miga «Contactos», título «Prospectos», pestaña del navegador «Buscar en la base», menú «Más».
- `/configuracion`: «Ajustes» y «Configuración».
- `/oportunidades`: pestaña del navegador «Lista».
- `/inbox` con cualquier filtro: pestaña del navegador «Inbox · Panel central».
- La misma gente se llama contactos, prospectos, oportunidades y personas.

### Bajo

- **B1 · `/casos-cerrados`:** redirige a Chats › Activos › «Para cerrar». El nombre de la ruta dice lo contrario de lo que muestra.
- **B2 · `/configuracion`:** el buscador solo mira títulos; «penal» da 0 secciones aunque aparece en cuatro.
- **B3 · plurales y formatos:** «1 filas», «1 inválidos», «1 oportunidades», «1 eventos retenidos», «1 detenidos»; siete formatos de fecha, algunos con segundos; «1234» y «1.234» para la misma base; «Semana Del 23 Nov Al 29 Nov»; «(Aprobada (APPROVED))».
- **B4 · `/bases`:** tres bases con el mismo nombre (dos con 0 contactos nuevos) sin marca de repetida; «Base guardada. No se envió ningún mensaje.» queda fijo cada vez que se abre una base.
- **B5 · `/campanas/<id>` a 1440:** el formulario de configuración queda desalineado y «Guardar» flota. En las tarjetas, los anillos repiten las cifras de al lado y el «%» casi no se lee.
- **B6 · `/campanas`:** un borrador se llama «Borrador», «Preparada» y «1 preparada» a la vez, con botón «Dejar lista». El anillo de respuesta no cambia al filtrar por método.
- **B7 · restos de prueba:** campaña «testeo», bases «recontacto» y «4», excepción archivada «prueba del asistente» para 2027, plantilla `hello_world`.
- **B8 · `/configuracion`:** «los avisos de cierre llegan con la Etapa 2» (promesa a futuro). La tarea del mensaje de inicio de Fase 2 está apagada y Citas dice «incluidas las de Fase 2 con la IA».

## Lo que anduvo bien

- Ningún error de JavaScript ni de consola propio en las rutas de la zona.
- Sin desborde horizontal a 1440 ni a 1024.
- Foco de teclado visible y enlace «Saltar al contenido».
- Modo claro sin contraste bajo detectado en 7 pantallas (estimación automática).
- Escape cierra «Nueva cita» y «Cargar una base».
- Estados vacíos con texto claro en Agenda, Prospectos, Bases archivadas e inbox filtrado.
- Los totales del detalle de campaña cierran (116 + 61 + 28 = 205) y los de Etapas coinciden con Estadísticas.
- Abrir por dirección recursos de Jurídico con otro perfil activo los muestra dentro de Jurídico, con su marca.

## Sin comprobar (requiere acción)

- Reanudar, lanzar, «Dejar lista», archivar y guardar en campañas.
- Guardar base, activar la línea Penal, cargar una base como Penal.
- «Probar» el bot y «Generar informe».
- Agendar cita, enviar mensaje, derivar, cerrar.
- Reintentar o descartar en Seguimiento.
- Guardar en cualquier sección de Ajustes.

## Cobertura

Abierto con perfil Jurídico:

- `/agenda`: día, semana, semana anterior y siguiente, canceladas, tres pestañas de pendientes y diálogo «Nueva cita».
- `/agentes`.
- `/bases`, archivadas, dos bases y el formulario de carga.
- `/campanas`, filtros por método, archivadas y tres campañas (solo mirar).
- `/casos-cerrados` (redirige).
- `/configuracion` con los 10 grupos abiertos y su buscador.
- `/estadisticas` y 14 listas de `/oportunidades`; `/resultados`.
- `/inbox`, sus filtros, «Más filtros», Área Penal y dos conversaciones.
- `/conversaciones` con sus seis grupos, `/descartados`, `/incidencias`.
- `/prospectos`, sus filtros, búsqueda, última página y una ficha; `/contactos`; `/prospectos-por-base`.
- `/seguimiento`.
- 14 pantallas a 1024 y 7 en modo claro.

No cubierto:

- Vista de teléfono.
- La segunda y tercera campaña y las listas de `/oportunidades`: se abrieron, pero no se leyeron en detalle.
- Todo lo que exige escribir.
- El estado real de las líneas en Meta y en la base.

Herramientas: Playwright con el ayudante `nav.js`, lectura del código del repositorio y de `cerebro/00` y `cerebro/02`. No se usaron conectores ni otras skills.
