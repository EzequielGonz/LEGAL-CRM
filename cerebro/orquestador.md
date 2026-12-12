# Orquestador: el Cerebro decide, el resto es el cuerpo (12/12)

Pedido del dueño (12/12): «claramente necesitamos un orquestador para ese arnés, como un cerebro y el resto es el cuerpo, literalmente».

## La idea en una tabla

| Parte | Qué es | Dónde vive |
|---|---|---|
| **Cerebro (orquestador)** | Un solo lugar que en cada latido mira todo, decide qué hacer y a quién se lo da | `src/lib/cerebro/orquestador.ts` (puro) + `orquestador-servidor.ts` |
| **Sentidos** | Señales del panel: salud, errores, captados, prospectos fríos, campañas, líneas, plantillas, chats esperando, métricas de redes y landings | Fuentes de la empresa (`fuentes.ts`) más las de captación nuevas |
| **Memoria** | Órdenes, perfil del dueño, AHORA, bitácora común, mapa | Núcleo del Cerebro (orden 22) |
| **Reflejos** | Frenos que actúan sin pensar: 131049, bajas, calidad de línea, pausa general, topes | `arnes.ts` + motor de campañas (nadie los puede tocar) |
| **Manos** | Quien ejecuta | Roles de la empresa (texto, análisis), motor de campañas, Meta (plantillas), Metricool (redes), versión del bot, agente Claude Code (código) |
| **Voz** | Lo que le cuenta al dueño | Hoy, Oficina, Jarvis y la bitácora: qué hizo, qué aprendió y qué espera |

## Un latido (cada 30 minutos, 24 h)

1. **Mirar:** junta señales de todos los sentidos (sin datos personales; conteos e ids).
2. **Recordar:** lee el núcleo y la bitácora reciente; descarta lo que ya está en marcha.
3. **Decidir:** arma una lista de órdenes con prioridad (1 VITA, 2 Marketing, 3 Coberturas y Autos; lo grave del panel primero). Cada orden dice qué órgano la hace, por qué y cuánto puede costar.
4. **Pasar por los reflejos:** toda orden hacia afuera pasa por `exigirArnes`. Si el arnés dice que no, queda anotado el motivo y no se hace.
5. **Ejecutar:** cada mano hace su parte dentro de su cupo (gasto y envíos).
6. **Aprender:** al día siguiente compara lo tratado contra el grupo de control (clientes captados) y ajusta qué tipo de orden repetir.
7. **Contar:** anota en la bitácora común y en la Oficina.

## Órdenes que puede dar

| Orden | Mano | Freno |
|---|---|---|
| Recontactar prospectos fríos de un rubro | Motor de campañas | Arnés: cupo por línea, personas, horario, control |
| Lanzar campaña con una base | Motor de campañas | Arnés + calidad verde |
| Escribir y subir una plantilla | Rol de redes/captación + Meta | Arnés: 2 por día por rubro, texto sin promesas |
| Publicar contenido | Rol de redes + Metricool | Arnés: 2 por día por marca |
| Mejorar el bot | Rol de cerebro + evaluación | Solo si gana la evaluación |
| Arreglar un bug o mejorar una pantalla | Agente Claude Code (rama propia) | Rutas protegidas; publica Claude después de los 5 controles |
| Avisar al dueño | Voz | Solo lo que necesita una decisión suya |

## Estado (12/12, rama del orquestador; sin publicar)

| Pieza | Archivo | Estado |
|---|---|---|
| Orquestador puro: sentidos → órdenes priorizadas con órgano, motivo, costo y si va al directorio | `src/lib/cerebro/orquestador.ts` | Hecho, con pruebas (`tests/unitarias/cerebro-orquestador.test.ts`) |
| Directorio: el Director general preside; votan los jefes de captación, marca y tecnología; 2 de 3 y nunca contra el arnés (el arnés va primero) | `orquestador.ts` (`votarDirectorio`, `planConDirectorio`) | Hecho. El planificador del Director sigue armando el plan; lo grande se vota antes de entrar a la cola |
| Sentidos de captación (solo conteos) | `src/lib/cerebro/orquestador-servidor.ts` (`leerSentidos`) | Hecho: fríos 14+ días, sin contactar, campañas en pausa y por qué, líneas (calidad, escalón, pausa, cupo), plantillas aprobadas, chats esperando persona, fallas del bot, landings bajas |
| Mano sobre el motor de campañas | `src/lib/cerebro/manos/campanas-servidor.ts` | Hecho: interruptor leído en el momento, `exigirArnes`, `filtrarDestinatarios`, campaña con `insertarCampanaBorrador` (la misma de Jarvis) y `launchCampaign` |
| Latido: mirar, recordar, decidir, frenos, ejecutar, aprender, contar | `latidoDelCerebro`, llamado por `/api/oficina/empresa/latido` | Conectado. Después corre el turno de la empresa con sus topes (Gemini USD 5, Claude USD 30) y su horario |
| Memoria de órdenes, votos e historia diaria de líneas | `supabase/migrations/0711_cerebro_orquestador.sql` | Escrita, **sin aplicar**. Sin ella el latido funciona, pero no recuerda órdenes y toda línea queda en el escalón 0 |
| Plantillas | Orden aprobada → tarea de texto en la cola de la empresa | Subirla a Meta no está conectado: queda en «Para tu OK» |
| Cambiar el bot | Orden grande con voto | Sin sentido ni mano conectados (nunca hay versión candidata) |
| Publicar en redes | — | Sin conectar |

Los interruptores por rubro siguen apagados: con todo apagado, el latido solo mira, anota una vez por día por qué no actuó y corre el turno de la empresa como antes.

## Qué falta construir (orden)

1. Aplicar 0711 (con el pedido de los dueños).
2. Pantalla: en la Oficina, el Cerebro arriba con lo que decidió en el último latido y por qué; cada órgano con su estado y las actas del directorio.
3. Manos que faltan: subir plantillas a Meta, activar versiones del bot (con su sentido de evaluación), publicar en redes.
4. Prender: VITA primero (una línea, escalón 0), después Marketing, después Coberturas y Autos.
