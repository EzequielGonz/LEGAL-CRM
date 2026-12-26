---
description: Diario de sesiones y aprendizajes. Lo más nuevo arriba. Una entrada corta por vuelta de trabajo.
---

# Bitácora

## 25/12 (12:40) — Estado que estaba en AHORA.md, tal cual

**25/12 12:40 AR — siete equipos a la vez (orden 43). Del panel no se publicó nada.** Hubo un corte de cupo de 09:18 a 12:20; el próximo posible llega hasta las 17:20.

| Equipo (sesión) | Rama | En qué está |
| --- | --- | --- |
| **Dirección** (`session_01FuLgniAdapnW5nx2Rao9k5`) | `claude/epic-mendel-0i3lia`, PR 119 | Integra, prueba y manda a revisar cada entrega |
| **Taller**, 9 equipos (`session_01FuLgnkFV6CJSicrYwarvGz`) | la misma | Entregó laboratorio. En corrección: recepción, entorno, memoria del Cerebro, Oficina, Jarvis. En revisión: motor de campañas, ingreso. Construyendo: qué saldría antes de lanzar |
| **Errores confirmados** (`session_01FuLgnmtAW5cx3m5cVR85cs`) | `claude/errores-confirmados-2512` | Tandas 1 y 2 integradas. En la 3: 24 puntos de las revisiones y 43 posibles sin confirmar |
| **Bandeja nueva**, plano 04 (`session_01FuLgnjU2cgYcgpxQZDqf75`) | `claude/bandeja-nueva-2512` | Lotes 4-0, 5-0, 4A y 4B. Dueña de `conversation-list.tsx` |
| **Velocidad, recorridos y accesibilidad** (`session_01FuLgnhRodE9JFNJbcABNwN`) | `claude/velocidad-recorridos-2512` | En marcha |
| **Pruebas y controles** (`session_01FuLgnkrqMB38gTCK3a7Hzp`) | `claude/pruebas-controles-2512` | En marcha; no toca `src/` |
| **Planos de Oficina, Jarvis y aprendizaje** (`session_01FuLgnhnCTZMQUwGG3PVdQf`) | `claude/planos-oficina-jarvis-2512` | Planos 01, 02 y 08, cotejando los borradores de Codex |
| **Diseño** (`session_01FuLgnhpGy8NoxKk3GYuDut`) | `claude/planos-bandeja-derivacion-inicio` | Plano 07. Los 03 a 06 están integrados; el 06 (identidades) espera el cruce con los demás |
| **Codex** | PC del dueño, PUENTE | Volvió 12:30: orquesta y controla. No escribe en la rama ni en main, y avisa antes de publicar. No se lo lanza con créditos |

- **Integrado y probado en la rama, sin publicar:** 2.803 unitarias, 109 de integración, tipos, estilo y compilación en verde; 36 vistas del laboratorio sin errores ni salidas a internet.
  - Seguimiento: la base para campaña manual ya no puede dejar a nadie en dos bases ni escondido si el pedido se corta. En la base real nunca se armó ninguna, así que no afectó a nadie.
  - Freno de la línea de Penal cuando falla la consulta por QR.
  - Errores, tandas 1 y 2: la consulta web de alguien que ya estaba queda en «Hoy»; a un perdido se lo puede volver a captar; perder a alguien cancela su llamada; teléfono, citas, estudio y configuración del bot dicen lo que pasó de verdad.
- **Todavía mal, en arreglo:** «el martes a las 2» se toma como martes a la mañana y «mañana o tarde» como el día siguiente; un derivado que se pierde y se vuelve a captar no aparece en «sin derivar»; en Marketing, aprobar un presupuesto a mano puede aprobar otro de la misma persona.
- **Para poder publicar falta:** recepción, motor y tanda 3 de errores; repetir todos los controles sobre el conjunto; y el OK directo del dueño en Dirección. Las migraciones 0720 en adelante esperan en `docs/ejecucion-plan-2512/migraciones/` y se aplican con su OK.
- **Después:** plano 05 (compradores, derivación y cobro) desde 5A, cuando estén Jarvis y la tanda 3. Migraciones 0736 a 0739 reservadas.
- **Regla del plano 05, contada al dueño (25/12):** al derivar a un comprador, si el día de la llamada estaba confirmado, la llamada sigue y se le pasa; si no, se cancela.

## 25/12 (03:00 a 08:30) — Estado que estaba en AHORA.md, tal cual

**25/12 08:30 AR — dirección tomada por la sesión nueva. Del panel no se publicó nada.**
- **Retoma general 12:30 AR (25/12, pedido del dueño), a la par con Codex.** Codex está sin uso; el cupo de Claude se renueva 12:20. Hay una tarea programada en esta sesión: revisa taller, diseño y errores, hace seguir a la que se haya cortado y mira si Codex ya tiene cupo incluido (sin gastar créditos).
- **Plugins apagados al abrir: en main `f3c23b1b` (08:22, con el OK del dueño: «Pasar ajuste a main»).** Un solo archivo, `.claude/settings.json`. Respaldo: rama `respaldo/main-20261225-1121` (`5fee5e9a`); las etiquetas no suben desde la nube.
- **Supabase ya no aplica cambios solo a la base real (25/12 08:32, pedido del dueño: «hacelo vos»).** Se apagó «Deploy to production» en Integraciones y se comprobó recargando la página. Hasta entonces, cada subida a main lo intentaba; nunca llegó a aplicar nada. Las migraciones se siguen aplicando a mano y con su OK.
- **«Automatic branching» queda prendido (25/12, decisión del dueño: «Dejala prendida»; no volver a preguntarlo).** Crea una base de prueba, que puede cobrarse aparte, por cada pull request que cambie `supabase/`. Como no hay gasto autorizado, las migraciones nuevas van a `docs/ejecucion-plan-2512/migraciones/` hasta aplicarlas con su OK; las pruebas de integración las toman de ahí.
- **Jarvis en la bandeja jurídica (Codex, 0C-01): integrado en la rama.** Huella igual a la de Codex, 2.742 unitarias en verde y tipos en cero.
- **Seguimiento, doble reserva: arreglada en la rama (25/12, 09:00 AR).** Primero se reserva a cada persona y después se arma la lista. Pasa la prueba de Codex más dos casos nuevos. Junto con eso, el freno de la línea de Penal ya no se suelta si falla la lectura del reemplazo por QR. Controles: 2.744 unitarias, 98 de integración, tipos y estilo en verde. Sin publicar.
- **Planos de bandeja (04), derivación (05) e inicio (03): corregidos e integrados (25/12).** 36 de los 37 puntos de la revisión aplicados; el restante no era del plano. Respuesta al final de `docs/ejecucion-plan-2512/planos/REVISION.md`. Nada construido: esperan al taller y a la sesión de errores. Falla real confirmada en Marketing (aprobar un presupuesto a mano puede aprobar otro de la misma persona): la arregla la sesión de errores. El saludo corto lo manda a aprobar el dueño en Plantillas cuando exista el botón.
- **Errores confirmados:** sesión especialista propia, rama `claude/errores-confirmados-2512`, migraciones 0725 a 0729 reservadas (sin aplicar). El detalle es privado.
- **Gasto medido al abrir esta sesión:** 268.000 tokens contra 378.000 de antes (29 % menos). Lo que queda parece venir sobre todo de los conectores de claude.ai (listas e instrucciones que se cargan al abrir), que el ajuste de plugins no apaga; falta comprobarlo apagando algunos. Un agente liviano sigue en 12.000.

**25/12 08:15 AR — la dirección pasa a una sesión nueva. Leer `cerebro/traspaso-sesion-2026-12-25-b.md` (manda sobre lo de abajo). Nada publicado.**
- La sesión anterior queda de taller hasta que entreguen sus 8 equipos de código. La de diseño hace los planos de bandeja, derivación e inicio.
- Primero: integrar el arreglo de Jarvis de Codex, probar su caso de seguimiento y arreglar los errores confirmados.

**25/12 08:05 AR — Claude dirige, cuatro frentes a la vez (orden 41). Nada publicado.**

| Frente | Equipos | Corrida |
| --- | --- | --- |
| Tanda A: mensajes, motor de campañas, candado de la preview, laboratorio | 4 | `wf_3eba890d-300` |
| Tandas B y C adelantadas: Jarvis, ingreso, Oficina, memoria del Cerebro | 4 | `wf_669cc108-470` |
| Planos: bandeja, derivación e inicio, de a uno | Sesión aparte «Panel · Diseño» | Rama `claude/planos-bandeja-derivacion-inicio`. Los otros cinco esperan (`wf_c61bf773-bac` se frenó sin escribir nada) |
| Caza de errores (solo lectura; el detalle no va al repo, que es público) | 7 | `wf_ee905c2f-ad0` |

- **Esperan a otros:** vista previa de campañas (necesita el motor), velocidad y recorridos (necesitan el panel quieto).
- **Al terminar cada frente:** Claude revisa, integra lo pedido fuera de lote, corre tipos, unitarias, integración, estilo, compilación y laboratorio, y recién ahí guarda.
- **Codex:** `pantallas.ts` (falta su hash final), escena 3D de la Oficina, OpenCode, `node_modules` y cachés del disco C. **Claude:** copia de C a E; el paquete de la nube no se sube.
- **Si se corta:** relanzar cada corrida con su archivo de `docs/ejecucion-plan-2512/flujos/`; lo escrito queda en el árbol sin commitear.

**25/12 07:45 AR — sesión nueva en marcha y Codex activo a la par (orden 38). Nada publicado.**
- **Tanda A en curso:** recepción, motor de campañas, candado de la preview y laboratorio. Siguen B, C, planos y etapas 2 a 6.
- **Reparto con Codex** (en el PUENTE): Codex hace el perfil de Jarvis en la bandeja jurídica (`pantallas.ts` y `alcance.ts`), la Oficina virtual, OpenCode y las campañas de hoy con el dueño. Claude hace las tandas y la copia de C a E.
- **Paquete para la nube: no se sube todavía.** Los textos están tapados, pero los archivos comprimidos y las copias de Git de adentro se copiaron sin revisar. Se está auditando.

**25/12 07:40 AR — traspaso a una sesión nueva. Leer `cerebro/traspaso-sesion-2026-12-25.md` (manda sobre lo de abajo).**
- La ola 1 y los planos se cortaron por el límite de uso: solo habían leído, no dejaron código ni planos. Se relanzan por tandas desde `docs/ejecucion-plan-2512/flujos/`.
- Integración al día: 93 de 93. Se arregló «Base para campaña manual», que no mostraba a quienes agotaron el tercer contacto desde el 13/11. Nada publicado.

**25/12 03:00 AR — el plan de Codex se ejecuta entero, sin Codex y sin preguntar (orden 37). Nada publicado.**
- **Orden del dueño:** «ejecuta el plan de codex aunque no esté activo lee todo», «hace todo automático termina y ejecuta», «Usa todo al maximo», «cargas mil subagentes tuyos». Claude dirige; Codex no se lanza (gasta créditos hasta el 26/12). Main queda estable; todo va a la rama `claude/epic-mendel-0i3lia`.
- **Tablero de la ejecución:** `cerebro/ejecucion-plan-codex.md` (cada punto del plan con su estado y su prueba). Planos de las etapas 2 a 7: `docs/ejecucion-plan-2512/planos/`.
- **Ola 1 en curso (lanzada 02:30 AR):** once equipos, cada uno con revisor y corrector: recepción, campañas (qué saldría antes de lanzar y motor), velocidad, candado de la preview, laboratorio, recorridos en navegador, núcleo de Jarvis, controles de la Oficina, memoria del Cerebro e ingreso con los dos destinos. En paralelo, ocho arquitectos con su crítico escriben los planos de las etapas 2 a 7, y otro equipo pone al día las 20 pruebas de integración que ya fallaban en main.
- **OpenCode ya abre desde el disco E** (02:36 AR, con vuelta atrás). El corredor de revisiones sigue: 77 de 633, esperando cupo gratis.
- **Copia en la nube:** GitHub no dejó crear el repositorio privado desde la sesión; el dueño lo crea con un toque en el formulario. El paquete de 1,9 GB sigue listo en E.
- **Hallazgo:** hay una segunda base de datos vacía en la cuenta (creada el 21/12 desde Vercel, variables `CONNECT_PROYECT_…`). Puede estar sumando costo. Se va a usar como base de ensayo de la preview.
- **Seguimientos en conflicto:** 15 (12 de Jurídico, 3 de Marketing), todos por horario; quedan para revisar uno por uno.

## 29/11 (mañana) — Los controles consultan, no prohíben

- **Pedido del dueño:** borrar lo chico directo y lo grande consultado; subir a main permitido cuando lo pide, con respaldo; lo pago, consultar o proponer, nunca bloqueo total, y buscar lo gratis; herramientas y plugins solo cuando ayudan, sin frenar. Terminar lo que quedó a medias.
- **Hecho:** `ORDENES.md` reglas 5, 8, 9 y 11; `bloqueos.py` sin ningún «negar»; respaldo automático de main (etiqueta `respaldo/main-…`) antes de cada subida; lo pago consulta solo la acción que gasta; freno de superstack apagado por proyecto; memoria que se recarga sola al abrir (solo lo que cambió); `seccion.sh` en lugar de `graphify section`.
- **Probado:** 88 de 88 controles y 37 de 37 tapado; en sesión nueva: borrar chico pasa, borrar `docs` consulta, subir a main pasa con respaldo, `prepare_ai_video` pasa y `generate_media` consulta. Producción del PR #84: lista.
- **Aprendido:** el dueño quiere controles que consulten, no prohibiciones; lo que prohíbe todo también frena lo útil.

## 29/11 — Cerebro vivo aplicado de punta a punta

- **Pedido:** aplicar `plan-cerebro-vivo.md` entero, sin preguntar entre pasos, con subagentes según la tabla, probar hooks, memoria (5 búsquedas) y los 3 bloqueos, y pasarlo a main con un PR chico.
- **Hecho:** núcleo que arranca solo en dos tandas (ORDENES → DUENO → AHORA, menos de 10.000 caracteres cada una); mensajes del dueño guardados textuales con datos tapados; bloqueos por código (borrar, subir a main, SQL que borra y 90 herramientas pagas); `DUENO.md`, `AHORA.md`, `HISTORIA.md` con lo aprendido del negocio, `herramientas.md` y `25-panel-completo.md`; memoria Cognee cargada y mapa regenerado.
- **Probado:** bloqueos 79 de 79 y tapado 37 de 37; en sesión nueva de verdad (`claude -p` en una copia): arranque completo, borrar frenado, subir a main frenado y herramientas pagas fuera de la sesión (684 → 585); memoria 5 de 5.
- **Aprendido:** un hook solo entra al contexto con menos de 10.000 caracteres; `permissions.deny` se lee al abrir la sesión; los servidores pagos aparecen con dos nombres (conector y plugin); Cognee local se pierde al cerrar el contenedor; el modelo Fable tiene tope propio (Opus lo reemplazó).
- **Quedó:** decidir las piezas programadas en Metricool hasta el 07/12 (la fábrica está en pausa); que el dueño desactive los plugins que meten ruido (lista en `herramientas.md`).

## 22/11 (noche) — Vuelta 6: lo visible

- **Pedido:** «sigue todo igual… súper básico… la oficina nada que ver con el video… el cerebro tiene todo abajo… usá las marcas que te hice (bento de colores, vidrio, neumorfismo, gradient mesh, parallax, carteles), no el fondo».
- **Error de la vuelta 5:** se publicó sin mirar en pantalla. Regla nueva: ningún agente termina sin capturas en Preview con sesión comparadas con la referencia; el orquestador mira producción antes de informar.
- **Publicado (`b625c87`) y mirado en producción:** Oficina edificio 3D con muebles, living con pool y cocina, panel de equipo y canal en vivo, modo «Recorrer»; Cerebro con Preguntale/Enseñale/Ordenale arriba y anillo 3D de pantallas de color; Hoy y Resumen en bento de colores con carteles, parallax y botones neumórficos; Jarvis con bento de gráficos y orbe vivo. Sin errores en 30 pantallas.


## 22/11 (noche) — Graphify en todos lados, verificado

- **Pedido:** «¿lo sumaste a todas las ramas y todo el proyecto?» (la sesión Accesos dijo que en `main` no había mapa: falso, está desde `d56ca67`; su búsqueda cortaba la lista a 10 renglones).
- **Hecho:** mapa del CRM regenerado con las migraciones SQL (6.911 nodos, 12.405 aristas). En los 4 repos de landings Graphify estaba solo en `claude/admiring-euler-ctf4sg`; ahora está en `main` de los cuatro (skill, hook de arranque y mapa en `mapa-codigo/`).
- **Ramas viejas:** de las 109 del CRM, las de trabajo terminadas no se tocan; toda sesión nueva arranca de `main` y lo recibe.


## 22/11 (noche) — Quinta vuelta: todo funcional y pulido de punta a punta

- **Pedido:** «nada tiene función, es todo decoración»; Oficina como edificio 3D del reel; Contactos con lo perdido; Resumen, Jarvis, Laboratorio y Cerebro que hagan cosas; pulido ultra premium; carga más rápida.
- **Hecho (5 agentes en copias separadas, integrados en `integracion/rediseno-2211`):** Oficina edificio 3D con salas por sector y agentes que llevan tareas al Cerebro; Contactos con buscador, filtros, acciones por fila y en lote, CSV; Citas con calendario y crear/mover/cancelar; Resumen accionable; estética nueva en «Más»; Jarvis con acciones por pantalla; Laboratorio con simulador y comparación de roles; Cerebro con «Preguntale» y «Enseñale algo» (tabla `cerebro_conocimiento`, migración 0650 aplicada); sombras, tipografía y chat pulidos.
- **Verificado:** typecheck, lint, 887 pruebas, build. El primer despliegue a producción falló por una caída pasajera de Google Fonts en Vercel (la Preview del mismo commit quedó READY); se republica.
- **Recorrido en producción (`2dc44a9`):** 30 pantallas en 1440 y 390 px, todas 200, sin errores de consola ni desborde horizontal; un chat abierto con sus mensajes sin errores. Resumen bajó de 2,7 s a 0,8–1,3 s de respuesta (la comparación semanal se guarda 2 min); el resto entre 0,2 y 0,8 s.
- **Aprendido:** los agentes no ven el panel con sesión; todo lo visual se confirma en el recorrido posterior.





## 22/11 — Pedido de supercerebro y empresa de agentes

- **Pedido:** cerebro director de agentes por área, Jarvis en el panel, evaluar 5 herramientas y 8 videos, pasar pendientes y preguntas.
- **Hecho:** propuesta en `16-propuesta-empresa-de-agentes.md`; dos agentes en segundo plano (videos y herramientas); traspaso en `traspaso-sesion-2026-11-22.md`.

## 21/11 (noche) — Cerebro dentro del panel

- **Pedido:** «hacé una página aparte como la del panel, vinculala, que lea todo, con bandeja, asistente y laboratorio; terminalo y publicalo».
- **Hecho:** `/cerebro` en el marco del panel; acceso arriba de todo en Perfiles y en el menú lateral. Lee cifras de la semana y salud en vivo, muestra los pedidos a Claude, «Hablale a Claude» crea tareas en la bandeja con la foto de la semana, y suma el asistente general y el laboratorio de bots. Contenido en `src/lib/cerebro/contenido.ts` (actualizarlo en cada vuelta junto con `15-hallazgos`). Entrega en `docs/cerebro-panel/ENTREGA.md`.
- **Ojo:** al cambiar alertas, pendientes o preguntas del cerebro, actualizar también `src/lib/cerebro/contenido.ts`.
- **Corrección del dueño (misma noche):** no lo quería dentro del marco de los perfiles ni con tarjeta en el menú. Quedó como pantalla aparte con la escena animada del cerebro (esfera, frases con cifras vivas, contador), acceso solo en Inicio con una píldora chica que late y abre pestaña nueva. Publicado en producción (`main` 94b5fdc) y revisado en computadora y celular.

## 21/11 (noche) — Relectura completa y cruce de informes

- **Pedido:** «¿leíste todo el contexto de este chat y de las sesiones de CRM COMPLETO?».
- **Hecho:** releí los 69 mensajes del dueño de este chat desde el registro completo; trato en masculino en todo el cerebro (~400 «la responsable»); lectura de las 8 subsesiones de reels y de la cola de «Metricool context»; cruce de H, I, J, K y L en `15-hallazgos-21-11.md`; órdenes que faltaban en `02`; informes en `biblioteca/analisis-2026-11-21/`.
- **Límite honesto:** «Metricool context» no se pudo leer entera (≈600 páginas de eventos); el resto salió de los archivos de su rama. Los 248 mensajes de «Contexto del proyecto» no se recontaron uno por uno.
- **Aprendido:** no confiar en «leído» sin contar mensajes; los volcados de otras sesiones arrastraban el femenino.

## 21/11/2026 · Lectura de «Metricool context», subsesiones de redes y verificación de volcados

- **Pedido:** leer completo el chat de reels y Metricool de las 4 marcas, las 8 subsesiones «Redes · <marca> · reels» y comparar los volcados de 5 chats de Code con los mensajes del dueño. Solo lectura.
- **Hecho:** 2 volcados nuevos en `cerebro/chats/` (`2026-11-20-code-metricool-context-4-brands.md` y `2026-11-20-code-redes-subsesiones-reels.md`) y el análisis de faltantes en `cerebro-privado/analisis/L-sesiones-faltantes.md`. Las 8 subsesiones se leyeron completas: se cortaron juntas por el límite de uso a los 7 minutos y entregaron 6 reels en total (el resto no).
- **Límite:** «Metricool context» tiene unas 600 páginas de eventos (12 páginas cubrían 30 minutos); se leyeron las más nuevas y lo que la propia sesión escribió en su rama. Los 5 chats de verificación se miraron solo en su página más nueva: sin mensajes del dueño después del 21/11 05:55 UTC. La comparación completa quedó pendiente.
- **Falta en el cerebro (ver L):** excepción del «3 %» de Coberturas («deja asi»), 4 PR de landings en borrador hasta probar la medición, órdenes del 20/11 17:15 y 17:20, estado de 392 piezas programadas (25 de 272 reels) y permisos que bloquearon a las sesiones en la nube.


## 21/11/2026 · Análisis completo en curso

- **Pedido:** entender todo a detalle sin tocar nada: código, panel, 5 repos con ramas y PR, Supabase y Vercel; Cowork es historia; preguntas al final.
- **Hecho:** 7 subagentes lanzados (ver `traspaso-sesion-2026-11-21-b.md`); se cortaron por el límite de 5 h y se retomaron; repo LEGAL-CRM comprobado público.
- **Quedó:** cruzar los 7 informes, actualizar el cerebro y armar preguntas.

## 21/11/2026 · Chats volcados y cruzados

- **Pedido:** leer solo los 7 chats de la carpeta «CRM COMPLETO», más lo que pase de Claude común y Cowork; lanzar los reels pendientes.
- **Hecho:** 8 chats de Claude común (exportación de datos), 5 de Cowork y 6 de Code volcados a `cerebro-chats` con subagentes Haiku, sin claves; cruce en `13-lo-aprendido-de-los-chats.md`.
- **Decidido:** los reels los sigue el agente del chat «Metricool context» (tarea «Retomar reels tras el límite»); no se lanzan sesiones paralelas.
- **Quedó:** revisar a fondo los resúmenes, comprobar Metricool por día y marca, actualizar los archivos 01–11 con lo confirmado.

## 21/11/2026 · Chats unificados y traspaso

- **Pedido:** unificar todos los chats en una sola rama (`cerebro-chats`) y releer; cuidar el uso de créditos.
- **Hecho:** plantilla única y prompt para pegar en cada chat; se verificó que los chats de Code cayeron por «se acabó el crédito de uso extra»; 1 chat volcado (Panel Jurídico); traspaso de sesión escrito (`traspaso-sesion-2026-11-21.md`).
- **Aprendido:** leer transcripciones con `list_events` no reanuda el chat ni gasta su crédito; filtrar `user`+`result` evita los bloques de razonamiento, que son lo más caro. Claude común no es accesible desde Code.
- **Quedó:** volcar 19 chats de Code, resolver Claude común, pasar a leer todo.

## 20/11/2026 · 09:00–09:30 · Aprendizaje continuo y preguntas

- **Órdenes nuevas:** releer y entender el negocio en cada sesión, aprender y actualizar el cerebro en el momento, sumar roles/skills/plugins solos. Nombres: Kocos Marketing (sin ORVIAN); autos «Automotores Kocos» o «Autos Kocos», nunca «Agencia Kocos». Pasar a main el cerebro y las ramas de documentos. Por ahora, entender; las instrucciones vienen después.
- **Hecho:** hook de arranque (`.claude/settings.json` + `.claude/hooks/cerebro-al-arrancar.sh`) que carga el cerebro solo; protocolo de aprendizaje continuo en `README.md`; 51 preguntas en `12-preguntas-para-entender.md` y en Word.
- **Aprendido:** un build puede fallar por la descarga de fuentes de Google en el entorno (`next/font`); reintentar antes de culpar al cambio.

## 20/11/2026 · 05:45–06:30 · Armado del cerebro

- **Pedido:** cruzar el contexto de Fase 1 (Cowork) y Fase 2 (Code), armar memoria/cerebro, preguntar lo necesario, recorrer el panel, conectar repos y ramas, quitar restricciones salvo pagos.
- **Hecho:** cerebro en `cerebro/` (12 archivos); cruce con 19 contradicciones resueltas; estado verificado en base, Vercel, Metricool y DNS; CLAUDE.md actualizado a «única restricción: pagos».
- **Respuestas del dueño:** destacadas ya armadas a mano; campañas las lanza él siempre; cerebro en LEGAL-CRM; Search Console «no sé» → comprobado por DNS: verificadas.
- **Aprendido:** la doc del 20/11 coincidía con la base en los 9 puntos chequeados, pero no decía que la campaña en curso no había enviado nada, que el calendario se corta el 24/11 en 3 marcas, ni el 26 % de fallas de entrega en Jurídico.
- **Recorrido del panel (105 pantallas, solo lectura):** todo responde; línea de Meta de Marketing «sin acceso al número»; 11 bugs anotados en el pendiente 15. `/telefono` ya redirige.
- **Inventario de ramas:** 82 integradas, 6 con trabajo propio (rescatar `gracious-volta`, publicar `pensive-galileo` como 0635, PR #40 de Resend); adjuntar PDF ya estaba en producción; main 585/586 pruebas (falla el catálogo del asistente).
- **Documentos viejos** con aviso arriba que remite al cerebro.
- **Quedó:** producción del cronograma doble (P0), línea de Marketing, integrar ramas de documentos a main, rama del 19/11, medición. Ver `08-pendientes-y-plan.md`.

## Aprendizajes permanentes

- Antes de informar «encendido», mirar la base: la documentación puede estar bien y aun así omitir lo importante.
- Una campaña creada fuera de la franja 8–21 queda «en curso» sin enviar hasta la próxima ventana.
- Metricool muestra Europe/Madrid: siempre consultar y programar en Buenos Aires.
- La rama de trabajo asignada a cada sesión puede venir muy atrasada respecto de main (43 commits el 20/11): integrar main antes de tocar código o migraciones.
- El dueño prefiere decisiones tomadas con una recomendación clara, no menús largos.
- Salud del panel puede decir «en orden» con una línea sin acceso: para saber si una línea anda, mirar `/meta/lineas` (consulta en vivo a Meta), no solo Salud.
- El clon de la sesión puede venir superficial (10 commits): `git fetch --unshallow` antes de comparar ramas.

## 21/11 — Preguntas respondidas y análisis exhaustivo
- El dueño respondió las 55 preguntas. Correcciones: es hombre; son dos dueños y desarrolladores; derivan a mano; Wasender y Meta ya están integrados para enviar; el recorrido anterior del panel había sido superficial.
- Lancé un análisis exhaustivo con agentes (H, I, J, K y el estilo). J confirmó en el código el error de las 72 h, la causa de los retenidos que aparecen en todos los perfiles y las 5 consultas distintas detrás de «esperan a una persona».
- La página del cerebro está en su versión 4, con estilo de esfera de partículas, tablero de pendientes y respuestas.
- Las tareas programadas del cerebro se eliminaron a pedido del dueño. La propuesta del cerebro como software con API quedó anotada sin aplicar.
- Aprendizaje: leer el código antes de afirmar que algo falta; recorrer el panel como usuario, leyendo chats y configuración.

## 2026-11-22 (tarde) · Oficina de agentes, sesión «accesos» y mapa de plugins

- El dueño eligió: Gemini en el panel más Claude para lo complejo; los agentes trabajan solo cuando toca «Arrancar ahora»; hasta borrador.
- Hecho: la Oficina en `/cerebro` (escritorios por área, mesa de entrada ordenada por Gemini, recorrido por sectores, «Esperando tu OK» con aprobar, pedir cambios o descartar). Migración `0636_oficina_agentes.sql` (solo suma columnas y la tabla `oficina_arranques`). 11 pruebas nuevas; 603 en total pasan.
- Skill `oficina` (cómo procesa Claude cada vuelta) y skill `accesos` (el dueño escribe «accesos» en un chat del proyecto). Lista en `17-accesos-y-pendientes.md`.
- Mapa de los 275 plugins por escritorio en `18-mapa-de-skills-y-plugins.md` (167 en el núcleo, 51 con aporte mínimo y 57 que no aplican).
- Instalados por el dueño: claude-code-setup, PostHog, Firecrawl, skill-creator y Claude Code Cost. PostHog y Firecrawl se usan solo con OK. No activar la captura de sesiones de PostHog.
- La API de Claude no está en el panel: no hay clave en Vercel. Claude trabaja con el plan de claude.ai.
- Falta para que el botón dispare solo: el token de la tarea programada (A1 en `17`).

## 2026-11-22 (noche) · Seguridad, captación y operación

- **Seguridad:** el agente de captación avisó de una «instrucción» dentro de `15-hallazgos-21-11.md`. Era un fragmento de un comando de Claude, pegado por error al final del archivo en una sesión anterior, y traía el código de acceso del panel. Además el código estaba como ejemplo en `tests/unitarias/acceso-y-webhooks.test.ts` desde el 11/10. Se sacó de `main` y `cerebro-chats` (071f646e / 052819b). Sigue en el historial y en ramas viejas: cambiar el código pasó a urgente (P7 en `17`).
- **Lección:** antes de cada commit del cerebro, revisar que ningún archivo termine con restos de llamadas de herramientas (`</content>`, `<parameter`) y buscar el código y teléfonos con grep.
- Terminaron los frentes de operación (tope de Gemini, tiempos del latido y job versionado) y de captación (72 h, rubros, evidencia, cifras, Hoy, Salud). Un integrador los junta y los revisa. El freno diario de Gemini queda solo como aviso, porque los precios por token no están verificados; el del mes (USD 30) sí frena.
- Sesión «memoria» creada (skill). Un agente reescribe `19` con todo el historial y arma `20`, el conocimiento completo para el proyecto de claude.ai.

## 2026-11-22 (noche, cierre) · Publicado: rediseño del panel, captación, cifras y operación

- **Publicado en producción** (`main` 8c1a94c, Vercel READY). Junta tres frentes, revisados por un integrador:
  - rediseño visual de todo el panel (tipografía y estilo del cerebro, bento, animaciones, celular, contraste);
  - captación y cifras (72 h, rubros separados, evidencia de captación, una definición por cifra, por qué para cada perfil, Salud);
  - operación (tope de Gemini: el mes frena en USD 30, el día solo avisa; tiempos máximos en recontacto y campañas; aviso si el latido se atrasa).
- **Migraciones aplicadas:** 0636 (Oficina), 0637, 0638 y 0639. La 0639 quedó en espera porque falta el secreto en Vault (A12 en `17`); el latido sigue como estaba y anda.
- **Verificado en producción** (computadora y celular, 390 px): Perfiles, Salud, Resultados, Bot IA, Bandeja y Cerebro abren con 200 y sin desborde. Apareció el error de React #418 (hidratación) en Perfiles, Salud, Bot IA y Bandeja: lo arregla un agente en `arreglos/hidratacion-2211`.
- **Pendiente de decisión del dueño:** precios reales por token de Gemini; si el asistente, el Laboratorio y los audios cuentan para el tope; la etiqueta de gravedad conectada a las campañas.
- **Memoria completa** lista: `19` (147 recuerdos), `20` (conocimiento completo) y el prompt para Claude in Chrome en `biblioteca/`.

## 22/11 cierre: biblioteca complementaria (extra)
- El dueño subió la «Biblioteca complementaria CRM 4 rubros» (Word y paquete). Se guardó tal cual en `biblioteca/complementaria-2211/` como material extra de consulta. No se cambió ni se pisó nada del cerebro, las fichas, los prompts ni los bots. Las 135 fichas propuestas siguen inactivas: el mecanismo de alta las crearía activas, así que no se usa hasta hacer la comparación y tener el OK.

## 22/11 cierre: rediseño, Jarvis, Oficina 3D, recontacto y regla de arranque
- Publicados en main: el recontacto de las 72 h (con la 0640 aplicada y solo Jurídico encendido), la Oficina 3D y la regla número uno (`00-arranque-para-agentes.md`).
- En ramas: la fundación visual, Jarvis, el menú con Hoy, Chats y Campañas, y Resultados, Salud y Cerebro. Falta integrarlas, pasar la revisión final con agentes especialistas y publicar si cumplen. Detalle en `traspaso-sesion-2026-11-22-c.md`.
- Correcciones del dueño: «ese fondo raro no» (estética clásica más detalles); «usá TODAS las herramientas y agentes personalizados, el cerebro completo para todos».
## 22/11 noche: repaso de la Oficina 3D
- Festeja el escritorio que terminó su parte (no siempre Dirección). Fondo neutro del panel, sin colores raros. Detalle en `docs/oficina-3d-2211/`. Pendiente: pasar la revisión por `fairmind-design:fairmind-accessibility-orchestrator` (no estuvo disponible en la copia aislada).

## 22/11 · Rediseño publicado (commit 823d77c en main)

- **Integrado:** marco-hoy + Jarvis repaso + chats-campañas + resultados-salud-cerebro + oficina-3d-repaso en `integracion/rediseno-2211`. Conflictos: Jarvis quedó con la versión del repaso; `VerMas` con una sola prop (`abiertoAlInicio`). Las piezas premium usan las fuentes clásicas del panel (no se cargan Geist ni Instrument).
- **Revisión independiente (5 agentes en paralelo):** Artisan (diseño), accessibility-specialist, code-reviewer, Skeptic (producto) y perf-forensics. Arreglado antes de publicar:
  - Seguridad: Jarvis vetaba solo por palabras («lanzar», «enviar»); `marketing_ejecutar_base` y otras que hacen salir mensajes pasaban. Ahora están vedadas, hay prueba sobre todo el catálogo y la ruta de confirmación devuelve 403 si la confirmación viene de Jarvis.
  - Jarvis en oscuro: el tema invierte la escala slate y la hoja salía clara con textos pastel ilegibles. Hoja oscura de verdad, botón principal con texto oscuro, foco dorado 700, foco devuelto al cerrar, tope de 20 turnos.
  - Hoy: anillos con el color de cada perfil (estaba Jurídico fijo) y atajos a Contactos, Citas y Seguimiento (pasaron a «Más»).
  - Resultados y Salud: sin dato muestra «—» (no 0 ni 100 %).
  - Claro: dorado 600/700 en arcos e íconos; pista del anillo sin sombra negra. Oficina: sin blur sobre el canvas.
- **Verificado:** typecheck, 824 pruebas, build; humo con sesión en 10 pantallas a 1440 y 390 en Preview y en producción: todo 200, sin desborde, consola limpia, Jarvis presente, canvas 3D en /cerebro, sin fondo mesh.
- **Queda para otra vuelta (no bloquea):** unificar los 3 CSS de mapeo (`.pp`, `.cc`, `.pm-clasico`); sacar de `premium.css` el mesh que ya no se monta; Cerebro todavía largo (11 pestañas detrás de «Ver más»); textos técnicos en Salud («Meta», «Wasender»); conteo «Responder a N» de Hoy mezcla posibles captaciones; Jarvis carga su hoja completa en todas las pantallas (cargar perezosa); probar la Oficina 3D en un celular real; lector de pantalla a mano.

## 22/11 · Tercera vuelta publicada (main 98b2bb6+)
- Jarvis puede hacer TODO con confirmación (ver `02`); lo que envía o publica pide confirmación reforzada o código.
- `/asistente` (Jarvis general): mismo aspecto que el Jarvis del panel, gráficos de la semana (anillos y barras por perfil), chips de pedidos y `?pedido=` precargado.
- `/laboratorio`: pestañas por rubro, «Cómo anda el bot» en anillos y lenguaje simple, roles por rubro (crear con plantillas, pedir mejora, archivar, usar en campaña) y ficha del negocio, todo con confirmación. Lo técnico quedó detrás de «Ver más». Falta: publicar agentes de la biblioteca (pide PIN).
- `/cerebro`: «Lo que el cerebro recomienda hoy» (botón Hacerlo → Jarvis), «Reglas vigentes» con proponer cambio a la Bandeja.
- `/resumen`: anillo total, comparación semanal, «Pedile a Jarvis que lo haga» por fila, propuestas por confirmar.
- Humo en producción con sesión a 1440 y 390: 6 pantallas 200, consola limpia.

## 22/11 · Cuarta vuelta
- Oficina 3D por sectores, Jarvis con `consultar_cerebro`, Graphify en los 5 repos y en el entorno, propuesta de granja de teléfonos. Recorrido real: Resumen, Contactos y Citas casi sin acciones (ver `traspaso-sesion-2026-11-22-d.md`).

## 22/11 · Vuelta 6 · Cerebro como centro de mando (rama `rediseno5/parte7`)
- Pedido del dueño: «el cerebro no tiene funciones, está todo abajo, tiene que ser distinto».
- Arriba de todo, barra para hablarle con tres modos en botones en relieve: **Preguntale** (respuesta en el lugar, con fuente de cada parte), **Enseñale** (guarda en la memoria, con confirmación) y **Ordenale** (crea el pedido en la Oficina, Gemini lo reparte por escritorios; después «Arrancar ahora» o «Mejor que lo haga Jarvis», todo con confirmación).
- Debajo, anillo 3D de 11 pantallas de colores alrededor del núcleo (la esfera, que late cuando piensa): Pendientes, Oficina, Jarvis, Recomienda, Aprendido, Decisiones, Semana, Salud, Laboratorio, Mapa del código (Graphify) y Pedidos a Claude. Se gira arrastrando, con rueda o flechas; la de adelante se abre a pantalla completa como bento de colores y vidrio con su función operable. Celular y «menos movimiento»: bento en lista.
- Piezas del video marcado: carteles con la palabra clave en serif itálica recuadrada, bento de colores vivos, vidrio sobre círculos de color dentro de la tarjeta, degradé de nubes por marca, capas en parallax y botones neumórficos. Fondo de la página oscuro y limpio.
- No se perdió nada: las secciones viejas (`#alertas`, `#preguntas`, `#corregi`…) abren su pantalla nueva. Código: `src/lib/cerebro/anillo.ts` (con pruebas), `src/components/cerebro/centro-cerebro.tsx`, `barra-mando.tsx`, `pantallas-cerebro.tsx`, `bento-cerebro.tsx`, `src/app/cerebro/centro.css`.

## 22/11 · Revisión de accesos (Google y Meta)
- Vercel (solo nombres): Resend y remitente, Gemini, Wasender, Outscraper, Meta (app, verificación), WhatsApp de los 4 perfiles, página y cuenta de Instagram solo de Civil y Penal. Faltan `OFICINA_DISPARO_*`.
- Metricool: 4 marcas, lectura de métricas de reels funcionando. Mejor pieza de VITA en noviembre: «Choque: nunca digas esto» (1.575 vistas, 74 % de tasa de vista); la mayoría de los reels dio 0 de alcance.
- Windsor: GA4 y Search Console conectados pero con lecturas pausadas por el plan gratis (1 cuenta). AdCopilot sin Google conectado.

## 23/11 · Graphify también en el cerebro y la memoria
- Nuevo mapa de los documentos en `cerebro/mapa-cerebro/` (cerebro, bitácora, traspasos, chats volcados, biblioteca, `CLAUDE.md` y `.claude/referencias/`). El del código sigue en `cerebro/mapa-codigo/`. El arranque de cada sesión avisa de los dos.
- Se arma sin modelo de lenguaje (títulos y secciones); no contiene claves ni datos de prospectos.

## 27/11 · Recorrido propio del panel, propuesta de reorganización y muestra de diseño
- Claude recorrió el panel publicado como dueño: 148 pantallas de las cuatro cuentas más una segunda pasada abriendo formularios, sin enviar ni guardar nada.
- Hallazgos: el embudo aparece en seis lugares, hay nueve listas de las mismas personas, tres pantallas del bot y cinco lugares para pedir algo; las cifras se contradicen entre pantallas; Hoy tarda de 11 a 14 segundos en frío.
- Propuesta en `cerebro/24-reorganizacion-y-muestra-2711.md`: cuatro secciones por perfil (Bandeja, Campañas, Contactos, Resultados) más Configuración; afuera, Inicio, Jarvis, Cerebro y Oficina.
- Colores: el dueño rechazó los pasteles («infantiles y de colegio»). Propuesta «grafito y latón», dos tipografías. Muestra enviada en siete imágenes (pidió fotos, no una muestra navegable). Espera su OK.

## 27/11 · El dueño rechaza la muestra drástica; plan por tandas escrito
- La muestra «grafito y latón» (pantallas nuevas, planas) fue rechazada: quiere el panel como está, mejorado un poco, y que funcione. Asentado en `02`, `23` y `24`.
- Lección: antes de proponer diseño, leer el dossier entero; lo único que aprobó en voz alta fue la estética clásica con detalles finos, la Oficina 3D y las animaciones.
- Plan del pedido en `22-plan-panel-2711.md`, con el análisis completo por área en `biblioteca/analisis-2026-11-27/` (111 hallazgos).
- Al momento de escribir esto no hay código cambiado del pedido del 27/11.

## 27/11 · Terminó el análisis del panel
- Trece subagentes: doce áreas y una revisión final de completitud. Informes en `biblioteca/analisis-2026-11-27/` (incluye `seguridad.md` y `critica.md`).
- El plan `22` suma el orden por fases con dueño único por archivo y tres correcciones de la revisión. Sigue sin código: el dueño pidió aprobar primero el paso a paso.

## 27/11 · El dueño aprueba el plan y deja sus decisiones
- Plan `22` aprobado. Decisiones nuevas en `02` (Oficina sin límite y con competencia tipo arena, plantilla directa desde el chat, ficha sin ocultar datos, sin código para enviar, internet del Cerebro encendido, captados actuales a su decisión).
- Corrección de proceso: Claude había inventado «ver datos sensibles» en la ficha; no estaba en ninguna orden. Antes de decidir algo no dicho, buscar en el cerebro o preguntar.
- Ejecución programada para las 9:00 (Argentina) del 27/11.

## 27/11 · Arranca la ejecución del plan (9:00)
- Flujo en segundo plano con fase 0 y fases A1 a A8, cada una en su copia (`/home/user/p27/`) y con revisor de otro modelo. Nada publicado todavía.
- Regla del dueño: hay campañas corriendo, no se pausan ni se tocan. Traspaso en `traspaso-sesion-2026-11-27-ejecucion.md`.

## 27/11 · Oficina publicada (tanda A1)

- Publicado en producción (commit `c3c60b4` y el ajuste de textos siguiente): alcance sin límites al dejar una tarea, tablero de colas, «Que lo haga Gemini» con arena (3 respuestas y un juez por defecto) y «Arrancar ahora» que usa Gemini cuando Claude no tiene disparo (orden del dueño).
- Migraciones 0651 y 0652 aplicadas. Campañas comprobadas antes y después: 2 en curso y enviando.
- Comprobado en producción en solo lectura: la Oficina carga, Claude figura sin conectar y Gemini lleva USD 1,87 de 30. No se probó una corrida real de Gemini (gasta del tope y lo pide el dueño).
- Sigue en segundo plano el resto de las tandas (A2 a A8), de a dos por vez.

## 27/11 · Vuelta de la Oficina por chat (el dueño pidió arrancar)

- Claude tomó la tarea «analiza el panel completo»: 4 agentes (fallas de código, carga, accesibilidad, uso diario), 54 fallas nuevas. Con el OK del dueño se aplicaron y publicaron dos tandas (`e62efd8`, `cce6664`, `feb5d4f`). Informe en `docs/oficina/2026-11-27-auditoria-panel.md`.
- Repaso de 9 tareas hechas por Gemini: 3 sirven tal cual y 6 se corrigieron. Aprendido: Gemini no ve el código ni las pantallas, así que inventa nombres de botones, estados y secciones; y en Autos 0 km escribió respuestas con cuotas, créditos y usados, contra la regla. Todo lo de Gemini sobre el panel o sobre el bot necesita repaso antes de usarse.
- Fallas de la Oficina encontradas en la prueba real y corregidas: el juez leía respuestas cortadas, la ruta por Ingeniería marcaba «código», la escena no se refrescaba sola, «Para tu OK» listaba lo no aprobable.
- Las dos campañas de la línea Civil se pausaron solas a las 11:19 por calidad baja en Meta. No se tocaron; la decisión de retomarlas es del dueño.
- Pendiente de la auditoría: chats y ficha, resto de Hoy, Cerebro, perfiles, resultados (con las tandas del plan). Sin medir: la causa de los 12 segundos de Hoy y Salud.

## 21/12 · Arranque Oficina · Checkpoint por límite de tokens

- Arranque disparado a 01:44 UTC (tarea programada "Oficina · procesar tareas").
- **5 tareas tomadas**, 2 completadas exitosamente, 8 interrumpidas por alcance de límite semanal.
- **Completadas:** T2 «Registrar ventas cerradas de otra forma» (R2 Sonnet: especificado, alternativa C elegida, plan de 8 archivos sin migración, 6 decisiones del dueño). T3 «Ajustes del panel 19/11: archivar prospectos» (R2 Sonnet: pendiente vigente, 570 descartados por primera pasada, dónde botón, 3 decisiones del dueño).
- **Interrumpidas (límite 24/12 22h UTC):** T1 línea CIVIL (2 candidatos), T2 ventas R1, T3 archivar R1, T4 panel conectado (2×), T5 reinyectar (2×), repaso de Gemini. Se retoman cuando se resetee el límite o por indicación del dueño.
- **Próxima:** revisar los 2 completos como Dirección, marcar decisiones, hacer bitácora de aprendizajes por área.
- **Herramientas usadas:** Bash, Read, Grep, `mcp__Supabase__execute_sql`. Skills: ninguna (ningún subagente los alcanzó a llamar).

## 26/12 · Cuarta tanda: bandeja nueva y pausa general (07:22 AR)

- **OK del dueño:** «dale publicá la bandeja nueva» (06:45, en Bandeja) y «Publicar el arreglo» (06:58, en Dirección). Versión `bcf0fa74`; respaldo `respaldo/main-20261226-0719`.
- **Pausa general:** cortaba el PIN en 6 números y el ingreso acepta 6 u 8. Con uno de 8 no se podía frenar desde el panel. Probado en navegador: frena y reanuda.
- **Probado sobre esa versión:** 485 de integración en el orden de GitHub, unitarias, tipos y estilo; los 25 casos de Chats; carga con proporciones reales y la base achicada (3,0 s como máximo, el latido no se corta); auditoría independiente de los tres últimos ajustes.
- **Aprendido:** una rama que no tiene PR no pasa por GitHub: la de Bandeja falló ahí recién al unirse (tres pruebas, ninguna del panel). Y cada subida a la rama cancela la corrida en marcha: antes de publicar se pide que nadie suba.

## 26/12 · Segunda tanda: tres arreglos y velocidad (06:26 AR)

- **OK del dueño:** «Publicar todo junto», 05:58 en Dirección (orden 50); en el taller, «dale publica tambien esos tres arreglos antes de las 8» y «publica velocidad» (órdenes 48 y 51).
- **Versión:** `621a846d` (mismo código que `37295e04`), `dpl_BSDznoybeEUAv1jpgxMm8LpefckE`. Antes: `6310c4c3`. Respaldo: `respaldo/main-20261226-0623`.
- **Base:** 0724 aplicada a mano, sentencia por sentencia, 06:01. Doce cifras comparadas antes y después: iguales. Vuelta atrás en `docs/ejecucion-plan-2512/migraciones/vuelta-atras/`.
- **Probado:** 361 de integración y 4.923 unitarias, tipos y estilo en cero, GitHub en verde; laboratorio, 217 pasos, 36 pantallas e ingreso; carga con una base achicada: Campañas pasó de 461 a 91 consultas.
- **De dónde salió:** entre 04:41 y 04:45 el control posterior abrió varias pantallas pesadas a la vez, con todo sin guardar; la base se llenó y se cortaron dos latidos. Era de noche: ningún envío perdido. Desde ahora los controles abren de a una pantalla.
- **Falla falsa de GitHub:** la prueba del inicio de cita leía cualquiera de las dos tareas de la cita (el inicio y su reagendamiento). Corregida: exige las dos.
- **Base de Nano a Micro, 06:39** (orden 52): el panel no respondió entre 06:37:56 y 06:39, faltaron los latidos de 06:38 y 06:39, no salía nada y ningún aviso de Meta falló. Conteos iguales antes y después. Se hace desde Supabase, Project Settings, Infrastructure.
- **Aprendido:** apagar el panel del laboratorio por la carpeta del proceso, no por el número guardado: quedó uno viejo sirviendo archivos nuevos y dio fallas que no existían.

## 26/12 · Se publicó todo lo unido (04:37 AR)

- **OK del dueño:** «dale» del 25/12 23:02 en Dirección (orden 46). Se cumplieron las condiciones: orden 44 adentro, freno por spam, respaldo, sin tocar la base.
- **Versión:** `6310c4c3` (código de `b15ba5d3`), `dpl_9P7Lz6NZgBuo2nfdtJQNxaVc7GUB`. Antes: `f3c23b1b`. Respaldo: `respaldo/main-20261226-0434`.
- **Probado sobre esa versión:** 355 de integración y 4.902 unitarias, tipos y estilo en cero, GitHub en verde; sobre una base igual a la real, solo las 55 fallas que piden tablas nuevas; laboratorio, 217 pasos en computadora y celular y 36 pantallas; vuelta atrás ensayada.
- **Comprobado en la base real al publicar:** latidos sin error y los mismos conteos que antes. Sin envíos: era de noche.
- **Última carrera encontrada y arreglada:** dos pedidos de base a la vez se cruzaban y el segundo terminaba en error en vez de avisar que ya había otro (`7dd1aa3d`). Los datos nunca quedaban mal.
- **Aprendido:** las bases de prueba usadas dos veces dan fallas falsas; los puertos 54xxx a veces están tomados por el sistema: usar menores a 32768.

### Cómo se llegó (tablero del corte, 25/12 23:00 a 26/12 04:30)

**25/12 23:00 AR — los equipos ya están unidos en una sola versión (`claude/epic-mendel-0i3lia`, PR 119). Del panel no se publicó nada.** Cortes de cupo: 09:18 a 12:20, 18:50 a 22:20 y 23:35 a 03:20. El de ahora dura hasta las 08:20: nada de auditorías ni tandas grandes de agentes antes de publicar.

**Corte antes de las 8 del 26/12.** El dueño pidió en el taller una prueba real de punta a punta desde las 8:00, con campañas y contactos reales (orden 45): la lanza el taller. **El dueño dio el OK en Dirección a las 23:02 («dale») para publicar esta noche lo unido si todo da bien** (orden 46): con respaldo, sin tocar la base y con la orden 44 adentro. Publica Dirección; el taller no toca main. **Y VITA se lanza (orden 47): no se pausa.** Meta la frenó por spam el 25/12 a las 13:05, así que el freno automático del taller tiene que ir en el corte. Tope para las entregas: 05:30; publicar, cerca de las 07:00.

| Paso del corte | Estado |
| --- | --- |
| Errores tanda 3 (10 puntos) y formulario web que no pierde consultas | Unido (`bd638c35`): 310 de integración y 4.810 unitarias sin fallas |
| Línea apagada: sale por la línea nueva activa del mismo rubro (orden 44) | Unido (`61fd9177`). En la base real no hay ningún seguimiento atado a una línea apagada: publicar no dispara una tanda. Un chat de Penal espera: necesita una migración |
| Campañas de Jurídico guardadas en el hilo de Instagram desde el 22/12 | Unido (`85e38aec`): lo que sale por WhatsApp queda en el chat de WhatsApp, y las campañas mal guardadas se corrigen solas al reanudarlas. Reparar los chats viejos espera el OK del dueño: `docs/ejecucion-plan-2512/reparar-hilos-instagram.md` |
| Un captado que pide que no le escriban | Unido (`15f11ea0`): queda de baja y se frenan los avisos de la llamada |
| Controles sobre todo lo unido (`b15ba5d3`, 04:24) | 355 de integración y 4.902 unitarias sin fallas, tipos y estilo en cero. Volver atrás, ensayado |
| Base real contra la copia de pruebas | Idénticas: 134 tablas y las funciones de envío (solo lectura, 25/12 22:55). `PRUEBAS_SIN_PENDIENTES=1` arma una base igual |
| Qué pasa en el panel real al publicar (primer latido, gente, gasto, vuelta atrás, accesos) | Revisado contra una base igual y con conteos de la real: no dispara campañas, formularios ni citas viejas, no suma gasto y el latido pesa menos (180 consultas contra 250). Encontró y ya se arregló: iba a cerrar de golpe 38 chats que dijeron «ahora no», y «no tengo abogado» se leía como «tengo abogado» (también en lo publicado; en la base real, ningún caso en 120 días). Un segundo revisor sumó: «ya tengo abogado, dejen de escribirme» queda como baja y «tengo un abogado y no me contesta» no se cierra |
| La misma persona en dos campañas con la misma plantilla: 127 de VITA, 159 de Coberturas y 258 de Marketing | Arreglado en el motor, sin tocar la base: no se repite antes de 14 días |
| Freno automático cuando Meta frena una línea por spam | Unido (`e8821983`): el primer rechazo por spam pausa todas las campañas de esa línea, avisa una vez y las reanuda el dueño. Quien chocó vuelve a la cola sin gastar intento |
| Integración completa sobre una base igual a la real | Solo fallan las 55 que exigen las tablas nuevas, revisadas una por una. Ninguna rotura (repetido sobre `b15ba5d3`) |
| Carga de bases: el 25/12 a las 10:00 una de 1.502 filas de Jurídico se cortó dos veces por tiempo | Arreglado: tandas que se achican solas, plazo propio y un archivo cortado ya no queda trabado. Las dos bases a medias (`89b28041` y `efeab4d7`) son el mismo archivo, que entró entero en el tercer intento: sus 1.502 personas están cargadas. No falta cargar nada. Se lanza reanudando `5041d032` (1.321 pendientes) y `59a3a1d1` (1.170), pausadas por el error del canal, después de publicar ese arreglo |
| Tres mejoras del motor (solo actúan con la 0720) | En curso, no frenan |
| Bandeja nueva | Fuera de este corte |
