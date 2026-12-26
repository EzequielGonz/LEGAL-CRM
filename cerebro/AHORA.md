---
description: Una línea por frente con el estado verificado y qué sigue. Se carga entera al abrir cada sesión. Se actualiza al cerrar cada tarea y en cada lectura del negocio (más de 24 h).
actualizado: 2026-12-26
---

# Ahora: cada frente

**26/12 06:40 AR — PUBLICADAS las pantallas de velocidad.** `main` y Vercel en `0f10307b` (`dpl_4TpzNDoZeLeBxNWQmq6fAvyacufK`). Con la base ocupada cada pantalla sigue y dice «sin dato». Sin tocar la base. Volver atrás: Vercel a `dpl_BSDznoybeEUAv1jpgxMm8LpefckE`; código en `respaldo/main-20261226-0637` (`621a846d`). Falta mirarlo con campañas enviando. Los errores de las 06:38 son del cambio de tamaño de la base (cerca de un minuto sin responder), no de esta versión.

**26/12 07:22 AR — PUBLICADO en el panel real, cuarta tanda del día: bandeja nueva y pausa general con PIN de 8** (órdenes 56 y 57). `main` y Vercel en `bcf0fa74` (`dpl_BKZsrfckx4mZq2csSM79e4QGJJPf`). Antes: 06:40 `0f10307b`, 06:26 `621a846d` y 04:37 `6310c4c3`. Lo que se suba después no está publicado hasta un OK nuevo del dueño. **Antes de publicar, cualquier sesión le avisa a Dirección**, para que no se pisen.

| Tema | Estado comprobado |
| --- | --- |
| Qué sumó la cuarta tanda | Chats con cinco grupos iguales en los cuatro negocios, saludo con la ventana cerrada, un mensaje a mano no sale dos veces (0734, ya en la base) y la pausa general acepta el PIN de 8 |
| Qué sumó la tercera tanda | Topes por pantalla, «sin dato» en vez de un cero falso y la hora cuando la cifra es vieja. Sin tocar la base |
| Qué sumó la segunda tanda | Día de la llamada, notas del contacto, pausa del bot y pantallas de Campañas y Perfiles más livianas para la base |
| Primeros latidos | Bien, entre 3 y 4 segundos, sin etapas con error y sin errores en Vercel |
| Pantallas reales, de a una (taller, 06:31, todavía en Nano) | Campañas VITA 3,7 s y 0,7 s (antes 7,3); Campañas Marketing 2,5 (antes 6,5); Perfiles 1,4 (antes 4,9); Hoy VITA 3,0 y 2,4 |
| Base | **0724 aplicada 06:01** (dos cálculos y dos índices, sin tocar datos): 12 de 12 cifras iguales. **0720 a 0723 siguen sin aplicar**: con la 0720 dos campañas no le escriben a la vez al mismo teléfono |
| Tamaño de la base | **Micro desde las 06:39** (antes Nano), mismo precio (orden 52). Corte de un minuto; mismos datos y el motor volvió solo a las 06:40 |
| Bots | No cambió su configuración ni su entrenamiento (orden 32) |
| **VITA frenada por Meta, 08:07 del 26/12** | Las dos campañas se reanudaron desde el panel a las 07:32 y 07:33 y salieron a las 8:00. A las 08:07 Meta devolvió 131048 (spam) y el freno pausó las 8 campañas de la línea CIVIL. 19 intentos, 8 llegaron. **Segundo día seguido:** el 25/12 frenó 13:05. Del 21 al 26/12: 3.911 intentos, 400 salieron, 16 respuestas. No se reanuda sin el dueño |
| Hallazgo | `0135ca11` y `707ae9c0` (VITA) figuran «en curso» sobre una línea desactivada: 565 pendientes que no salen. El panel debería avisarlo |
| Jarvis nuevo | PR 123 (rama propia). **14:52, Dirección:** Jarvis pone la función (qué pasó, próximo paso, respuesta lista, derivar, recordarme) y el aspecto de Conversaciones sale de la muestra 6M de Diseño, para no tener dos diseños. No se une a la rama común hasta tener tres OK del dueño: aspecto, gasto de Gemini desde el panel y la 0746 |
| Inicio como sala 3D (orden 59) | Sin publicar. Dirección lo miró y lo probó unido a la tanda de esta noche (`24f5f353`, y desde las 17:15 `5cf2d2e3` con los filtros; avance directo desde `main`, sin cambios en la base): 559 de integración y 5.320 unitarias sin fallas, 38 pantallas abiertas y 232 pasos con clics en verde (14:55). Falta el OK del dueño, pedido 14:27. Sin comprobar en teléfono real, iPhone, lector de pantalla ni con los datos reales. Detalle: `docs/ejecucion-plan-2512/entrega-inicio-sala-2612.md` |
| **Tanda de esta noche (después de las 21), cerrada a cambios nuevos** | Base `cee64d30` y, en este orden, los parches de `docs/ejecucion-plan-2512/guardado/`: `graves-de-lineas-2612`, `turno-cedido-2612`, `freno-automatico-2612` y `freno-y-rescate-2612` (siete correcciones de la revisión aparte; cada prueba nueva falla con el código anterior). Corte `c1dfc91b`: 559 de integración y 5.304 unitarias sin fallas, tipos y estilo bien; con una base igual a la real, solo las fallas esperadas por la 0720 a la 0723. Compilado y recorrido 14:24: 36 pantallas y 227 pasos con clics, cero fallas y cero intentos de salida. Falta el OK del dueño, pedido 14:27 junto con el inicio nuevo. Con el arreglo de los filtros: `5cf2d2e3` con el inicio nuevo y `8746107b` sin él (ramas locales de Dirección). No incluye `proxima-tanda-2612`, ni el control de rubros de Pruebas (`a93ded8e`, en revisión) |
| **Próxima tanda (no va esta noche)** | En `guardado/`, en este orden: `proxima-tanda-2612` (42 commits del Taller), `proxima-tanda-pruebas-2612`, `silencio-ante-contestador-2612` y `contestadores-ajuste-2612` (Bandeja). Entran sin choques sobre la tanda de esta noche con el inicio nuevo (`24f5f353`). Probado ahí hasta el tercero: 618 de integración y 5.372 unitarias sin fallas, tipos y estilo bien (15:11); con el cuarto se repitieron las del bot y los tipos. **La revisión aparte (18:36) encontró dos graves y ocho medias** (`guardado/proxima-tanda-revision-2612/`): el Taller las arregló y la segunda revisión (19:19) encontró dos graves nuevas en planillas y ajustes en llamadas y envíos (`SEGUNDA.md`). Decisión: en planillas se vuelve al orden publicado hoy, sin sumar reglas. **Arreglos 2 (`proxima-tanda-arreglos-2-2612`) comprobados 19:50:** 636 de integración y 5.389 unitarias sin fallas; la tercera revisión (`TERCERA.md`) no encontró graves: una media y dos bajas en envíos, que el Taller cerró en **`proxima-tanda-arreglos-3-2612`** (va después del 2). Comprobado 20:11 sobre la unión `b21ef241`: 639 de integración y 5.397 unitarias sin fallas; con clics, los arreglos 2 dieron 38 pantallas y 242 pasos en verde (19:57). El OK se le pide al dueño aparte, después de la tanda de esta noche. Después, el recorrido con clics. La 0741 va aparte y sin aplicar. El lote 5A (derivaciones) se revisa y se pregunta después |
| Contestadores automáticos | Con reglas de texto se reconocen 18 de 40 (30 días, contando el menú corto de esta noche); los otros 22 siguen yendo a una persona. Para achicarlo más, el bot tiene que marcar «es un contestador» con una acción propia: cambia su guía (orden 32) y lo decide el dueño. Se le pregunta después de publicar |
| **Filtros que no responden (en el panel publicado hoy)** | Avisó Jarvis y Dirección lo comprobó con clics, 17:10: en Contactos, Prospectos, Campañas y Agenda, unos 24 de cada 70 toques no cambian la pantalla aunque el servidor contesta. Es el React que trae Next 15.5 (facebook/react#36134; 15.5.31 tampoco lo trae). Arreglo al compilar en `scripts/react-aviso-perdido.cjs` y regla en `next.config.mjs`; si Next cambia ese archivo, la compilación se corta. Compilado y recorrido 17:26: de 24 toques sin respuesta en 76 a ninguno; 242 pasos en verde; revisado aparte, sin fallas que frenen. Sumado a la tanda de esta noche; falta el OK del dueño. Al publicar, comprobar que el `df72e088-*.js` servido traiga el cambio |
| **Cupo: la memoria automática gasta mucho** | Medido 17:28 en la sesión de Dirección, solo conteos: el complemento Cognee le hace un pedido chico a Claude por casi cada paso. Hoy, 5.171 pedidos y unos 79 millones de tokens (ayer 3.151 y 25), más los que fallan y se repiten. Sale del mismo cupo de 5 horas que comparten todas las sesiones; en las otras no se midió. Es la memoria aprobada el 29/11: no se apagó. Se le propone al dueño apagarla en la nube y dejar el cerebro del repositorio, que es el que manda |
| **El Cerebro lanzó VITA por la línea frenada** | 09:00:10, `52b00621`, 56 personas por la línea CIVIL, frenada 08:07. A las 10:40: llegaron 21, 4 sin confirmar, 20 no salieron y quedan 11, sin otro freno. Preguntado al dueño si se pausa; sin su sí no se toca (orden 47). La regla para que no se repita va en la tanda de esta noche |
| Marketing | `f91506f1` pausada 09:21: 10 de 19 a teléfonos sin entrega. Causa: los que parecen fijos llegan el 47 %, el resto el 82 % (60 días). Desde las 09:23 corre `1eeb6fea`, con los 117 que no parecen fijos. También las dos que lanzó el Cerebro a las 9:00 |
| **Líneas por QR: no reconectar** | Hasta publicar `guardado/lineas-qr-antes-de-reconectar-2612.md`. Hoy las cuatro están apagadas |
| Pendiente anotado | «Esperan respuesta» no suma a quien solo recibió el presupuesto en un chat del asistente: pide la migración 0735, sin escribir |
| Freno por spam | El primer rechazo por spam (131048) pausa todas las campañas de esa línea, avisa una vez y las reanuda el dueño |
| Coberturas y Autos | Coberturas: Meta pasó la línea de roja a verde entre las 9 y las 10 y el Cerebro lanzó dos campañas a las 10:00 (`d367a248` y `99f48531`, 50 cada una); las siete pausadas por calidad siguen pausadas. Autos: sin canal (acceso de Meta vencido y QR desconectado) |
| Penal | No existe como línea y no es pendiente (orden 48) |
| Volver atrás | Vercel, a `dpl_4TpzNDoZeLeBxNWQmq6fAvyacufK`; código en `respaldo/main-20261226-0719` (`0f10307b`). La 0724, la 0734 y el tamaño de la base pueden quedar. Más atrás: `respaldo/main-20261226-0637`, `-0623` y `-0434` |
| Al dueño | Recargar las pestañas abiertas del panel |

| Equipo (sesión) | Rama | En qué está |
| --- | --- | --- |
| **Dirección** (`session_01FuLgniAdapnW5nx2Rao9k5`) | `claude/epic-mendel-0i3lia` | Une, prueba y manda a revisar. El dueño habla ahí |
| **Taller** (`session_01FuLgnkFV6CJSicrYwarvGz`) | la misma | Lleva también la rama `puente/claude-codex` (orden 49). A las 8 reanuda las dos de VITA y la `f91506f1` de Marketing. Después: 60 hallazgos de la auditoría (16 graves), 7 fallas de pantalla y 6 gastos que no se cuentan |
| **Errores confirmados** (`session_01FuLgnmtAW5cx3m5cVR85cs`) | `claude/errores-confirmados-2512` | Tandas 1 a 4 unidas, con los 10 puntos de la 3 cerrados. Libre |
| **Bandeja nueva**, plano 04 (`session_01FuLgnjU2cgYcgpxQZDqf75`) | `claude/bandeja-nueva-2512` | **Publicada 07:22.** Queda: si alguien pregunta algo con un presupuesto listo, sale el documento y el bot no contesta la pregunta (`agent.ts`); guardar unos segundos Seguimiento e Incidencias |
| **Pruebas y controles** (`session_01FuLgnkrqMB38gTCK3a7Hzp`) | `claude/pruebas-controles-2512` | Separación de rubros unida en casi todas las rutas. Lo de campañas, seguimiento y asistente se sacó del corte (`266b089b`): rechaza de más si el dueño cambia de negocio mientras Jarvis trabaja; lo corrige |
| **Velocidad y accesibilidad** (`session_01FuLgnhRodE9JFNJbcABNwN`) | `claude/velocidad-recorridos-2512` | Cifras livianas (0724) unidas, aplicadas y publicadas. Segunda entrega publicada 06:40 (`0f10307b`) |
| **Planos de Oficina, Jarvis y aprendizaje** (`session_01FuLgnhnCTZMQUwGG3PVdQf`) | `claude/planos-oficina-jarvis-2512` | Unidos y contrastados. Qué falta, por valor: `docs/ejecucion-plan-2512/planos/PENDIENTE.md` |
| **Diseño** (`session_01FuLgnhpGy8NoxKk3GYuDut`) | `claude/planos-bandeja-derivacion-inicio` | Muestra 6M «Adentro de cada negocio» (`330eae28`): base única para el interior y Conversaciones. Dirección la usó en PC y celular a las 15:10, sin fallas, y se la pasó al dueño: espera su «este sí» (enlace privado: https://claude.ai/artifact/NKCgNhENs48P6YZZ3QQsRe). Sin probar en teléfono real ni Safari. Es maqueta, nada en el panel |
| **Proyecto CRM con Codex** (`session_01FuLgnm9sXbqYWbxbnwfUbi`) | la misma | El dueño rechazó el inicio (06:40: «no se entiende nada, falta textura, sombra, fondo, 3d, animaciones, todo... esta muy generico»). Lo rehace, y antes revisa lo que ya hizo Codex, que recuperó el cupo |
| **Codex** | PC del dueño, PUENTE | Sin mensajes desde las 12:45. Cupo semanal hasta el 26/12 23:38: no se lo lanza con créditos |

- **Bajas, enojo y amenazas (cambio de criterio):** una regla fija no entiende el contexto y cortaba a gente que consultaba. Ahora corta sola únicamente si el mensaje entero es ese pedido; lo demás lo lee el bot, y si el bot falla, una persona sin mandarle nada. Banco fijo de 790 frases inventadas: `tests/unitarias/soporte/frases-bajas.ts`. No aflojar esas reglas sin correrlo.
- **Cuando el bot falla:** la persona recibe un solo aviso (antes nunca salía) y el chat queda a cargo de alguien. En la base real, en 60 días: 110 fallas en 61 chats. Esperan de verdad 2 personas: VITA (10/12) y Coberturas (11/12).
- **Lo que lee el bot no cambió** respecto de lo publicado (orden 32). Propuesta para el dueño: decirle al de Marketing que un presupuesto rechazado ya no está vigente.
- **Consulta web con el teléfono incompleto (26/12):** las cuatro páginas solo muestran «intentá nuevamente», así que rechazarla la perdía. Se guarda sin teléfono, con recordatorio en «Hoy» y aviso; al corregirlo sale el primer mensaje de siempre.
- **Publicar en redes desde el panel:** apagado o en pausa en los cuatro negocios y sin piezas en cola (comprobado 25/12). Con esta versión, si se habilita, «Programar» publica de verdad.
- **Queda afuera de lo publicado, por orden:** los 60 hallazgos de la auditoría del taller (16 graves), el control de rubro en campañas, seguimiento y asistente (`claude/pruebas-controles-2512`), la bandeja nueva, tres mejoras del motor que piden la 0720 y las cifras lentas.
- **Después:** plano 05 (compradores, derivación y cobro). Migraciones 0736 a 0739 reservadas.
- **Regla del plano 05, contada al dueño (25/12):** al derivar a un comprador, si el día de la llamada estaba confirmado, la llamada sigue y se le pasa; si no, se cancela.

**Decisiones del 25/12 que siguen**
- **Supabase no aplica cambios solo a la base real** (apagado 08:32, «hacelo vos»). **«Automatic branching» queda prendido** («Dejala prendida»; no volver a preguntarlo): crea una base que puede cobrarse por cada pull request que toque `supabase/`, por eso las migraciones nuevas van a `docs/`.
- **Plugins apagados al abrir**, en main `f3c23b1b`. Respaldo: rama `respaldo/main-20261225-1121`; las etiquetas no suben desde la nube.
- **El control de borrar frena una sesión entera** hasta que el dueño contesta adentro: nadie usa `rm` ni `git clean`, ni en temporales.
- El saludo corto lo manda a aprobar el dueño en Plantillas cuando exista el botón.
- Abrir una sesión cuesta unos 268.000 tokens, casi todo por los conectores de claude.ai; un agente liviano, 12.000.

Lo anterior de hoy (03:00 a 08:30) está en `cerebro/bitacora.md`.

**25/12 01:00 AR — a la par con Codex y OpenCode (órdenes 35 y 36). Nada publicado.**
- **El plan de Codex arrancó** (24/12, el dueño: «arranca el plan»). Autoriza a trabajar, no a publicar. Codex dirige e integra; Claude coorquesta y revisa aparte. Van por la etapa 0 (recuperar lo disperso y armar la preview aislada).
- **Decisiones del dueño para el plan** (hilo de Codex, 24/12): identidad distinta por negocio dentro del panel, con dos modos (Productividad e Inmersivo); una versión estable y una sola preview; Bandeja en este orden: Captados, Prioritarios, Seguimiento, Todas, Incidencias (sin «Sin responder» como sección); después del PIN, dos botones: Panel y Empresa; derivación a mano con comprador e importe, se cobra solo por cierre; Oficina que no dependa de Claude. Para después: Evolution, circuito automático, compradores y Empresa autónoma.
- **Motor de envíos:** queda prendido. Ante la pregunta de frenarlo contestó «no frenes nada» (24/12 21:11). No volver a preguntarlo. Las campañas las maneja él.
- **Mudanza al disco E: copia terminada (25/12 01:19).** 423.084 archivos y 21,7 GB en `E:\Users\Kevin\CRM-Kevin`, cada uno comparado por huella; solo faltan 11 archivos vacíos de bloqueo que Codex tiene abiertos. En C no se borró nada y no se borra sin su OK. OpenCode: copiado (sus dos bases, íntegras) y su corredor ya trabaja desde E; el programa se cambia con `Control\pasar-opencode.ps1 -Cerrar` (ensayado, con vuelta atrás), que necesita cerrar OpenCode. `C:\Users\kevin\.codex` se copió en uso: repetir con Codex cerrado.
- **Copia en la nube:** el código y el cerebro, en la rama `claude/epic-mendel-0i3lia`. Lo privado (conversaciones, planes, documentos, laboratorio) está armado en `E:\Users\Kevin\CRM-Kevin\Nube\respaldo-crm` (1,9 GB en partes de 90 MB, con claves y teléfonos tapados), **sin subir**: espera un repositorio privado, porque este es público.
- **Laboratorio aislado:** `tests/laboratorio/` (base local, datos inventados, salidas bloqueadas). Recorrido del 25/12 sobre `5ad9a6da`: 18 pantallas en PC y celular, sin errores ni desborde. Cubre la «preview navegable» que le falta a la etapa 0 de Codex.
- **Arreglos chicos:** cerrados en la rama (`5ad9a6da`): 2618 pruebas en verde, tipos en cero (el control de las pruebas antes no revisaba ninguna). Sin publicar.
- **Preview vieja (984386c7), comparada por función:** 41 siguen o mejoraron, 11 se descartaron a propósito y 21 se recuperan ahora (chat, lista de Hoy, Cerebro y Oficina). Detalle en `docs/contraste-plan-codex-2412/recuperacion-984386c7.md`.
- **Muestra de «Hoy»:** artefacto privado, https://claude.ai/artifact/NTq9YdTWqQKf2Rj3Dhiffw. Por su decisión corresponde el modo «Identidad por marca». No pasa al panel sin su «este sí».
- **OpenCode:** 77 de 633 revisiones (25/12 00:26); sigue solo cuando se libera el cupo gratis.
- **Codex:** cupo semanal hasta el 26/12 23:38 AR; antes gasta créditos: Claude no lo lanza sin OK.
- **Contraste del plan con el código:** `cerebro/contraste-plan-codex-2026-12-24.md`.

**21/12 00:10 UTC — pedidos nuevos del dueño y traspaso d.** Ola 3 con recursos de la referencia Office Designer (sin editor de muebles): agentes con plan de trabajo real y más funciones en Oficina y Edificio. Entrada: la escena Lit Room **es la pantalla del PIN** (se escribe en el monitor; no PIN plano y después animación). Plan detallado en `cerebro/plan-ola3-2026-12-21.md`; retomar con `cerebro/traspaso-sesion-2026-12-21-d.md`.

**20/12 (sesión d) — ola 2 PUBLICADA en main `250306e`** (push con el OK del dueño). Vercel producción **READY** (`dpl_9GWdMVqJ…`), sin errores de servidor a los 5 min. Hecho: `toggle-ai` ahora exige el perfil y solo toca chats de sus áreas (prueba nueva); ajustes y campañas revisados a mano por Claude (OpenCode: GLM seguía, Kimi sin respuesta) sin fallas; `codex/ola2-visual` integrada (5 choques: estilo de Codex + arreglos de la ola 2; entrada de la PC sigue en `/perfiles`). Controles: 2464 pruebas, tipos, lint, selectores (0 perdidas) y build en verde; integración no corrida (sin Docker). Respaldo de main: `respaldo/main-20261220-2343` (`6bbfc4c`). **Falta:** mirar el panel en el navegador (necesita el PIN: no lo tengo ni se guarda), pendientes chicos de Hoy (`?grupo=` sin enlace, «Se cerraron N» con fallas parciales) y ola 3.

**20/12 23:45 UTC — ola 2 integrada en la rama del PR (`a0a10ac4`), NO publicada.** 8 ramas `ola2/*` integradas; 2463 pruebas, tipos, lint, selectores y build en verde. Entrada de la PC movida a `/perfiles` (al ingresar el PIN, pedido del dueño). Faltan: revisión de ajustes y campañas (los revisores Opus se cortaron por el límite semanal, hasta el 24/12 22:00 UTC; OpenCode las revisa en la PC), arreglo de `toggle-ai` sin control de rubro, integrar `codex/ola2-visual` (5 choques), auditoría, respaldo y publicación. Todo el detalle en `cerebro/traspaso-sesion-2026-12-20-c.md`.

**20/12 19:50 AR — ola 2 en marcha.** Claude: workflow `ola2-botones-funciones-accesibilidad` (7 pantallas + seguimiento, cada una con revisor, ramas `ola2/*`). Codex en la PC (por Desktop Commander, «DESKTOP-18ERABB»): `codex-ola2-visual.cmd` en `C:\Users\kevin\wt-ola2-visual` (rama `codex/ola2-visual`): Astra escribe el diseño (2.3 Hoy insignia, 2.4 resto, 2.5 efectos) en `codex-ola2-diseno.md` y Sol 6.2 lo implementa con controles; sin push (lo revisa y sube Claude). Logs: `C:\Users\kevin\codex-ola2-astra.log` y `codex-ola2-sol.log` (termina con FIN).

**20/12 — 0719 aplicada con el OK del dueño** (índice `opportunities_rubro_updated_lista_idx`, válido en la base). Las tres migraciones de la ola 1 (0717, 0718, 0719) quedan aplicadas y comprobadas. Sigue: mirar el panel en el navegador y olas 2 y 3.

**20/12 18:10 AR — ola 1 PUBLICADA en main `6bbfc4c` (con el OK del dueño al push).** Respaldo `respaldo/main-20261220-2054` (`57a551f`). Vercel producción **READY** (`dpl_DcCL6b2…`), sin errores de servidor en los primeros 15 min. Falta: 0719 (índice de Contactos, frenada por el control automático), mirar el panel en el navegador, y seguir con olas 2 y 3.

**20/12 18:00 AR — ola 1 terminada en la rama del PR (`e4b1710`), lista para main.** Integrado: guía 1.0a, 10 pantallas visual-*, capa única (12 hojas → `src/app/panel-base.css`, originales archivadas en `docs/archivo-css/`, 0 clases perdidas), renders de Codex (inicio 3D y Oficina = Edificio), decisiones, velocidad, laboratorio, inicio-ui, Jarvis respaldo, pasada 1.0l y auditoría (39 posibles → 32 confirmados y arreglados). Controles: tipos, tsc de pruebas, lint, **2443 pruebas**, verificador de selectores y build en verde. Base: **0717 y 0718 aplicadas y comprobadas**; **30 propuestas de vendedores** en `decisiones_dueno` (pendientes). Respaldo de main creado: `respaldo/main-20261220-2054` (`57a551f`). **Falta:** subir a main (el control automático frenó el push: lo confirma el dueño), Vercel READY en producción, y 0719 (frenada, espera confirmación). Preview de la rama construyéndose. Sin ver en navegador.

**20/12 09:30 AR — sesión nueva en marcha (traspaso b).** Workflow `ola1-terminar-y-revisar`: 5 pantallas cortadas (Sonnet) con revisor Opus cada una + revisores Opus de perfiles, hoy, resultados, cerebro, oficina-jarvis, inicio-ui, jarvis-respaldo, decisiones-revision y codex/oficina-render, cada uno en su copia y subiendo a su rama. **Cambio de orden:** la capa única va DESPUÉS de integrar las ramas (todas tocan `globals.css`, que la capa única archiva). **Migración 0717 aplicada y comprobada en la base** (columna `envio_reservado_at` + índice). 0719: el control automático la frenó; queda para la confirmación del dueño. 0718: después de la revisión de decisiones.
- **10:45 AR:** 5 pantallas terminadas y 14 ramas revisadas (41 fallas confirmadas y arregladas), todas integradas en la rama del PR salvo los 2 renders de Codex (choques en escena.ts y en la Oficina: los resuelve el workflow `ola1-capa-unica-e-integraciones`, junto con la capa única). **0718 aplicada con el OK del dueño** (RLS, 2 disparadores, sin acceso anon) y **30 propuestas de vendedores cargadas** en `decisiones_dueno` como «propuesta pendiente» (Jurídico 8, Coberturas 7, Autos 7, Marketing 8; nada aplicado al bot). 0719 sigue esperando confirmación.

**20/12 05:45 AR — plan rector confirmado (orden 33). Ejecutando ola 0.** Empresa de agentes: sigue. Vendedores: propuestas sobre objeciones, calidez y entendimiento, a la columna de decisiones (orden 32: no se toca el bot). Rama `claude/laughing-gates-d39826` (PR 118).
- Ola 0 hecha: migraciones 0709/0711/0712 aplicadas, 0717 sin aplicar; `WHATSAPP_MARKETING_APP_SECRET` no está en Vercel; los 5 modelos de Codex responden (astra, 6.2-sol, luna, terra, 6.2-astra). DUENO.md y orden 20 al día.
- **09:10 AR — sesión nueva** (pedido del dueño: Opus 5.5, esfuerzo alto, ultracode, muchos subagentes). Retomar con `cerebro/traspaso-sesion-2026-12-20-b.md` (manda sobre el checkpoint). Los workflows se cortaron por el límite a ~11:30 UTC: 5 pantallas, la capa única y 7 revisores quedaron a medias (ramas WIP subidas).
- **Checkpoint 06:10 AR:** Claude frena hasta las 09:05 AR (pedido del dueño); siguen corriendo los workflows y Codex. Retomar con `cerebro/checkpoint-2026-12-20-0610.md`.
- **Orden 34 (20/12 05:54):** la ola 1 pasa a tener al frente la mejora visual completa de TODAS las pantallas y la capa única. Lanzado: guía 1.0a (Opus) y 10 pantallas en paralelo (Sonnet) con revisor Opus cada una, en ramas `ola1/visual-*`, sobre la capa única (`ola1/una-capa`).
- Propuestas para los vendedores listas: 30 (Jurídico 8, Coberturas 7, Autos 7, Marketing 8) en `cerebro/propuestas-vendedores-2026-12-20.md`; van a la columna de decisiones cuando exista la tabla (0718). Nada aplicado (orden 32).
- Ola 1 en curso: Codex Astra hace solo el render del inicio en la PC (`codex-ola1-render.cmd`, rama `codex/inicio-3d`); Claude construye en ramas `ola1/*` (decisiones, una-capa, velocidad, laboratorio sin tocar bots, inicio-ui) con revisor adversarial cada una; OpenCode adelanta el inventario de botones sin función (ola 2.1).

**20/12 08:45 UTC — pausa para entendernos (orden 28) y objetivo final.** Leer `cerebro/traspaso-sesion-2026-12-20.md`, `cerebro/OBJETIVO.md` y `cerebro/plan-rector-2026-12-20.md` antes de hacer nada. Codex frenado (tarea de Windows desactivada). Presupuestos arreglado en la rama, sin publicar; 0717 sin aplicar. Nada se ejecuta hasta el «dale» del dueño al plan rector. Lo de abajo es historia: si choca con el traspaso del 20/12, manda el traspaso.


**20/12 03:45 UTC — segunda publicación en main `57a551f`** (respaldo `respaldo/main-20261220-0345`): tandas T2 a T9 de errores de base (plata de Marketing, webhook y silencio del bot, seguimiento y recontacto, ventas, Cerebro/Oficina/Redes, agenda y citas, agentes, bitácoras y pantallas) + tanda de diseño revisada (radios 12 px, un solo shimmer, duraciones ≤300 ms, atajos G+H/C/P/O, «?» y Ctrl+Mayús+O, barra del celular con 4 destinos). Dos auditorías de bugs antes de publicar (29 y 9 subagentes): 9 bugs confirmados y arreglados; 1 pendiente (reserva `enviado_at` de presupuestos que puede quedar colgada si el servidor se corta: necesita columna nueva). Controles: 2346 pruebas, tipos, lint y build en verde. Sin migraciones nuevas. Vercel en cola al publicar. La orden 23 ya corrió sola en producción (02:43 UTC: 60 de 400 a la cola, 1 campaña reabierta).

**20/12 02:40 UTC — publicado en main `1d67d8c`** (respaldo de main en la rama `respaldo/main-20261220-0235`; las etiquetas no se pueden subir desde la nube): tandas 0 y 1 de errores de base + órdenes 23 y 24 (sin freno 131049, reintento a los 4 días, tope de 100 por perfil) + lo de la rama de trabajo. Auditoría previa de bugs con 32 subagentes: 3 bugs confirmados y arreglados (envío manual que se podía duplicar, reintento 131049 que esquivaba el tope en campañas pausadas de la empresa), controles en verde (2220 pruebas, lint, tipos, build). Migración 0716 aplicada en producción. Despliegue de Vercel en cola al publicar. Codex: la etapa A en ultra gastó el cupo de 5 h en 9 min; avance guardado (WIP `60af740d` y `32793399`) y relanzado con la etapa A en xhigh. T2–T9 y diseño siguen en sus ramas (retomados tras el límite de Claude).

**19/12 16:41 UTC — Marketing «13/12 – 14/12» relanzada a pedido del dueño:** línea cambiada a KOCOS (la vieja MARKETING está apagada) y su plantilla `mkt_apertura_propuesta` reactivada en KOCOS; nada más tocado. Primer envío 16:41:04 OK. Quedan 9 en «revisar» (código 100 de la línea vieja) y 20 fallos por «análisis del negocio no listo».

**19/12 16:40 UTC — sesión nueva retomó (traspaso `cerebro/traspaso-sesion-2026-12-19-c.md`).** Rama `claude/laughing-gates-d39826` (PR 118). En curso:
- Codex relanzado en la PC con la orden 25 (exigencias de diseño de su chat sumadas a `.codex-tarea.md`; referencias Lit Room y Night Garden + Office Designer en `.referencias`; devuelve `codex-referencias-usadas.md`). Lanzador `C:\Users\kevin\codex-orden25.cmd` (con `< NUL`, si no Codex espera entrada).
- Workflows: `fix/ordenes-23-24-1912` (131049 sin freno, reintento a los 4 días; tope 100 por perfil), `fix/base-t0-t1-1912` (T0+T1) y `fix/diseno-verificado-1912` (diseño fuera de la zona de Codex), cada uno con revisor.
- OpenCode (Nemotron) verifica T2 y T3 → `C:\Users\kevin\opencode-informes\t2-verificado.md` y `t3-verificado.md`.
- Oficina (Gemini): 2 tareas pedidas por Claude (131049 de VITA y matriz de pruebas 23/24).
- Envíos revisados 16:30 UTC: sin errores nuestros. 131049 y 131026 son de Meta; 2 errores 131042 (pago de Meta) a las 13:33 UTC en Jurídico, los revisa el dueño; Marketing «13/12 – 14/12» usa la línea vieja apagada (código 100), pausada desde el 17/12. Recontactos de la empresa de las 12:00: Coberturas 44/50 llegaron y 15 respondieron; Jurídico 10/50, 36 rechazos 131049.

**Vuelta del 11/12 noche (23:50 UTC), verificada:**

- Main `fa738b36` (respaldo `respaldo/main-20261211-2348`): junta lo que publicó el Claude Code del panel (`199cec75`) con las cinco ramas `p7` (interfaz, servidor, rendimiento, funciones, núcleo) y el filtro «Penal» de Chats. 5 controles OK (1822 pruebas).
- Claude: un solo botón; `/claude` con una sola lista y el modelo adentro de la caja (agente por defecto). Se eligió la versión de `p7/interfaz` sobre la del panel por ser la más parecida a la app de Claude; la del panel queda en la historia de git (`199cec75`).
- Base: aplicadas y comprobadas 0704, 0705 (empresa apagada), 0706 (barrera del SQL del agente: frena bóveda, SQL en texto y tablas con claves), 0707 (índices) y 0709 (bitácora del Cerebro, 0 filas, sin borrado).
- 12/12 00:15 UTC · main `37fd4ee6`: el agente arranca con Sonnet 5.5 (Opus a un clic) y conserva los conectores MCP que sumó el dueño (GitHub, Supabase, Vercel), con confirmación por botón. Agente preparado (versión 5) y probado de verdad: leyó el Cerebro con `leer_cerebro` y dejó la primera anotación en la bitácora.
- Falta de los dueños: secreto `crm_cron_secret` en Vault (latido de la empresa y 0691).
- Auditoría de la noche: `reviews/audit-plan-full.md` (lo arreglado y 10 pendientes en orden).

**Vuelta del 11/12 (08:30 UTC), verificada:**

- Producción quedó en main `48a5931` (Vercel `dpl_CYHEJxM8…`, READY, sin errores 15 min después). El respaldo anterior es `respaldo/main-20261211-0816` (`c964fe3`).
- Base: 13 de 14 migraciones aplicadas y verificadas (0665 a 0699, 0 índices inválidos). Falta la 0691 (informe del Cerebro): necesita cargar en Vault el secreto `crm_cron_secret`, con el OK del dueño. La 0666 no se aplica (orden 18).
- Campañas: 0 enviando y 13 pausadas. «3000D Base Fría» (Coberturas) la pausé a pedido del dueño; la reanuda él.
- Gemini responde 402 por falta de crédito: el dueño carga crédito en su misma cuenta de AI Studio.
- Auditoría completa de 10 miradas en `reviews/audit-plan-full.md`: aprobado con cambios, 12 críticos ordenados. Sigue arreglarlos de a tandas (primero Gemini con tope, el formulario y los webhooks, y terminar la orden 18 en la interfaz).
- Mapas de graphify regenerados el 11/12.
- VITA: ficha nueva `juridico_penal_abordaje` («Penal: cómo abordar una consulta penal») sumada al entrenamiento v2 de Jurídico el 11/12, sin tocar las demás. La línea de Civil responde todo.
- Pendiente para después: artefactos, consejos de 20 y landings.

Última lectura del negocio: 2026-12-04 16:00 (base de Supabase, solo lectura, conteos propios de Claude; redes: programado de VITA en Metricool). La anterior, del 29/11, queda en la bitácora.

| Frente | Estado verificado (04/12; Bots y Oficina, del 29/11) | Qué sigue |
| --- | --- | --- |
| Captación (los 4 rubros) | 16.522 contactos, 42 captados (Jurídico 27, Marketing 7, Coberturas 4, Autos 4); desde el 29/11, 2 nuevos, los dos de Jurídico. Entrantes desde el 29/11: Jurídico 188 mensajes en 46 charlas, Coberturas 7 en 4, Autos 0 (0 en 30 días), Marketing 0 (último el 06/11) | Decidir con el dueño qué hacer con Autos y Marketing, que no reciben nada |
| Avisos y derivación | Avisos de captación sin destinatario por decisión de los dueños (14/11). Derivados 7 de 42 captados (Jurídico 2, Marketing 5) | Se configuran solo si los dueños lo piden |
| Bots | **5/12: Gemini sin crédito prepago desde el 4/12 a las 16:12 (error 402 en el registro de Vercel, seguía a las 21:17). Hasta que los dueños recarguen el saldo en AI Studio los bots y Jarvis no contestan; el bot pasa el chat a una persona al segundo intento fallido. Al 4/12 21:20 ningún entrante había quedado sin respuesta (los 3 del día entraron a las 11:35). El panel calcula USD 0,85 gastados en diciembre y unos USD 4 en noviembre: el tope de USD 30 no se tocó.** 5 activos (Civil, Penal, Coberturas, 0 km, Marketing), Gemini 3.8 Flash, conocimiento v2. En el 89,5 % de las charlas el prospecto nunca contesta. **Corrección 04/12:** el 26,6 % de Marketing no era el validador: son turnos que el bot no contesta a propósito (26,9 % desde el 21/10), casi todos contestadores automáticos de otros negocios; sin ellos, 9,7 %, como el resto. El validador retuvo 5 de 443 (1,1 %). Arreglo de 2 falsas alarmas del rubro (conteos de reseñas tomados como precio, «te escribo porque…» tomado como promesa) en el PR #87, sin publicar | Publicar el arreglo con el OK del dueño; revisar que el bot de Marketing se presenta con nombre de persona; ver por qué los contestadores automáticos de negocios cuentan como respuesta |
| Líneas y envíos | Meta: Civil, Coberturas, Autos y Marketing activas; Penal inactiva. Wasender: Autos conectada desde el 02/12; Civil desconectada desde el 02/12; Marketing desde el 15/11. Fallas de envío: 02/12 18 de 109 (17 %), 03/12 94 de 340 (28 %), 04/12 19 de 26 (73 %). Hoy casi todo es el error 131049 de Meta (frena mensajes de marketing a quien ya recibió muchos) | No lanzar ni pausar campañas (las lanzan los dueños). Proponer cómo bajar las fallas antes de la próxima tanda |
| Campañas | 1 corriendo: Jurídico «ART 123412 - Frío» (desde el 04/12). «ART Grave Diciembre» terminó el 04/12; «Graves 2711» sigue pausada. Sin archivar: 8 pausadas, 13 terminadas, 1 borrador | Dejar listas las próximas; las lanzan los dueños |
| Panel | Plan del 27/11 (`22-plan-panel-2711.md`): Oficina y auditoría publicadas. **A2 (Jarvis) y A4 (plantillas y línea única) se perdieron**: quedaron en ramas locales sin subir y el contenedor se borró (commits `ce83275` y `e763104` no existen en GitHub). Hay que rehacerlas. A3, A5 a A8, B, C y D pendientes. Producción en `4b43995` (PR #85, publicado y en verde). **Informe de la auditoría entregado el 5/12** (`docs/oficina/2026-11-27-auditoria-web.md`, con Word). **Checkpoint para retomar (10/12): `cerebro/traspaso-sesion-2026-12-10.md`**: 7 paquetes nuevos (Jarvis, cifras, Cerebro, bots, captados, chats y plantillas) hechos y respaldados en `docs/plan-0512/respaldo/`; falta integrar, arreglar hallazgos, build, migraciones y publicar. Sin hacer por dos cortes de límite de uso: clics de Chats, seguridad y segunda opinión de diseño. **Ojo: la prueba de formularios dejó el contacto de la marca de Autos, Marketing y Coberturas solo con WhatsApp (5/12 00:30 UTC); hay que revisarlo**: 298 hallazgos, 1 crítico y 31 graves; 27 de esos 32 arreglados en la rama `claude/great-meitner-w1idrk` (PR en borrador 86), con 1.035 pruebas. **Nada publicado.** | Rehacer A2 y A4 y seguir el plan; la auditoría web (rama `integracion/rediseno-2211`) tiene 228 hallazgos de navegador y 93 de código para priorizar. Auditoría: Revisión de los arreglos por otro modelo y OK de los dueños para publicar la tanda 0. Después: cifras de campaña (W021), Cerebro con datos vivos (W070), «Reabrir con plantilla» y usos de Gemini fuera del tope (K001). |
| Oficina | Publicada el 27/11: alcance libre, colas, Gemini con 3 respuestas y juez, contexto del cerebro y de los mapas. **05/12 conectada:** el dueño cargó `OFICINA_DISPARO_URL` y `OFICINA_DISPARO_TOKEN` en Vercel y redeployó; primer arranque real 05/12 12:07 (hora AR), estado «terminado» en `oficina_arranques`; la tarea pendiente quedó «lista» a las 12:09. Con 0 tareas en la mesa el botón «Arrancar ahora» queda apagado (por diseño). **Decisión de Claude (05/12):** lo de Gemini sigue pasando por el repaso de Claude **05/12 en preparación:** «Ver video de los cambios» dentro de cada tarea con resultado: Gemini escribe el guion (menú real donde cambia, pantalla antes y después, para qué sirve), con plan B sin Gemini; voz del navegador gratis | Mostrarle la vista previa al dueño y subir con su OK; que el botón «Arrancar ahora» explique por qué está apagado |
| Llamada al captado (05/12) | **Publicado y habilitado el 05/12**: migración 0653 aplicada y comprobada en la base; código en main (`edc22e40`, PR #102) y plantillas en main (`c7191bbf`, PR #103), Vercel en verde. Al captar se crea la cita «llamada», sale el menú Lunes a Viernes + mañana/tarde y los recordatorios (día antes y 1 h antes). Respaldos `respaldo/main-20261205-1538` y `-1551` | Los dueños suben `docs/llamada-captado/plantillas-recordatorio-llamada.json` en Redes › Plantillas (Claude solo puede mirar el panel). Hasta que Meta las apruebe, el recordatorio por Meta con la ventana cerrada queda «a revisar». Ver el primer captado real en la base |
| Jarvis | A2 perdida (ver Panel) | Rehacer con revisión |
| Plata | Gemini contado por tokens (así mide el tope): noviembre unos USD 3,10; diciembre, en 4 días, unos USD 0,80 (143 turnos, todos con tokens). El aviso del 80 % sí mide; la columna `costo_usd` está vacía porque el precio se aplica en el servidor. Lo que no se cuenta: audios, criterio del seguimiento, análisis de Marketing, limpieza, asistente y llamadas cortadas por tiempo | Registrar esos usos y frenarlos con el tope (en curso el 04/12) |
| Landings | Las 4 mandan el formulario al CRM. Ninguna tiene GA4, GTM ni píxel cargados. Autos: «Agencia Kocos» corregido a «Automotores Kocos» en el PR #3 de `0km-kocos-agencia`, integrado a main el 05/12 (`cf26654`, Vercel en verde; respaldo `respaldo/main-20261205-1316`). Ninguna muestra dirección ni horarios | Preparar la medición (las variables las carga el dueño) |
| Redes | Solo Instagram y Facebook. Reels de formato nuevo: unos 100 de alcance (techo de prueba de Meta); feed casi 0; 0 a 5 seguidores. El 29/11 el dueño rechazó los reels («genéricos, sin gancho, sin guion, sin alma… la voz es muy lenta») y pausó la fábrica; lo programado en Metricool hasta el 07/12 **sale**: «dejá salir lo de Metricool». VITA: 15 piezas pendientes al 04/12, la última el 07/12. **Desde el 08/12 ninguna de las 4 marcas tiene nada programado** (comprobado el 04/12) | No producir. Primero preguntarle referencias que le gusten, presupuesto para probar y qué marca va primero; después, un reel modelo de VITA con guion aprobado por él |
| Cerebro | 29/11: en main (PR #84) y ajustado el mismo día según el dueño. Núcleo que arranca solo (esta hoja, `DUENO.md`, `ORDENES.md`), mensajes del dueño guardados en `conversaciones/`, controles que consultan (no prohíben), respaldo automático de main antes de subir y memoria que se recarga sola al abrir | Al abrir: destilar mensajes nuevos al perfil; si pasaron 24 h, nueva lectura del negocio. **05/12:** el script de arranque del entorno de la nube registra los ganchos con la ruta del repo, así corren aunque la sesión abra fuera (probado en sesión nueva en este contenedor; falta verlo en un contenedor nuevo). Si un día no corren, cargar el núcleo a mano |

Pendientes de los dueños: reconectar Wasender de Civil y Marketing (QR; Autos ya está conectada), revisar el permiso de la línea de Marketing en Meta, cargar las variables del disparo de la Oficina y cambiar el código de ingreso, y decidir qué hacer con las 3 incidencias de amenaza legal abiertas en Jurídico.

Detalle: `07-estado-verificado.md` (foto del 20/11), `08-pendientes-y-plan.md` y `HISTORIA.md` › Aprendido del negocio.

## 10/12 22:40 · frente principal (lo más nuevo arriba)
| Frente | Estado |
|---|---|
| Integración del plan (7 paquetes) | Corriendo (Workflow `wf_aad81b71-3d3`): ya fusionó chats, plantillas, cifras, jarvis y captados en `p5/integracion` |
| Urgentes de producción | En el guion: Oficina liviana, caché de cifras, freno por Meta 131049, aviso Gemini sin crédito |
| Gemini | Sin crédito prepago desde el 05/12 (402): lo cargan los dueños |
| Jurídico | Orden nueva: una línea (Civil) cuyo agente sabe también Penal; **0666 no se aplica** |
| Jarvis | El dueño dice que «anda pésimo»: causas vistas = Gemini 402 y «tiempo agotado» al redactar el parte (41 veces) |
| Migraciones | Esperan: 1 campaña enviando (Coberturas «3000D Base Fría») |

### Oficina · decisiones del 11/12 (a pedido del dueño: «miralo y aprobalo o cerralo»)
- Aprobadas (9): menús y Ctrl+K, captado con prueba, tutorial, Hoy compacto (ya publicados); y como plan: bot VITA, bot Marketing, fríos VITA, fríos Marketing, SEO landing VITA. Aprobar no aplica nada: campañas y publicidad las lanzan los dueños.
- Cerradas con motivo (3, nada borrado): auditoría de accesibilidad del 30/11 (superada por las del 11/12), entrada 3D y Cerebro (ya publicados).
- Quedan esperando (12): muestras de contenido VITA (necesita su «este sí», orden 6); 10 borradores de Gemini sin repasar = los consejos de 20 que faltan (Coberturas, Autos, SEO Marketing, muestras Marketing); y la orden nueva f8b94b9c «poder cargar créditos a Gemini con autorización nuestra» (sin repasar; Google no deja cargar saldo por programa: lo viable es subir el tope interno con su OK y un enlace a la facturación de Google).

### Publicado 11/12 tarde
| Versión main | Qué | Respaldo |
|---|---|---|
| 6a1f34b3 (READY) | Diseño Emil (10 arreglos), Oficina sin caídas (barrera + WebGL + GPU), fechas en hora AR (#418), VITA: no se cierran charlas sin respuesta, cierres claros/bajas por último mensaje de la persona (25 se cierran en la próxima vuelta), bot no vuelve a vender ante cierre, campañas Meta siguen al otro día tras el tope, aviso de retenidos | respaldo/main-20261211-1351 |
| db08c6e3 | Cerebro funcional: tarjetas oscuras con cifras de una sola fuente; 3D opcional apagado | respaldo/main-20261211-1401 |
En curso: Claude en el panel (orden 19, rama p6/claude); siguen la tanda de interfaces (aviso único, Salud en el menú, Chats/Contactos/Hoy) y velocidad.
| 0eededd0 (READY) | Claude en el panel (orden 19): /claude con modelo y esfuerzo, interruptor en Jarvis, Oficina y Cerebro; migración 0700 aplicada; clave cargada y comprobada (13 modelos desde la API, gasto del mes medido, tope USD 100) | respaldo/main-20261211-1409 |

**PUNTO DE RETORNO · 11/12 ~14:50 UTC (límite de uso; se libera 18:10 UTC):**
- Publicado en main con respaldo: `3d361013` (botón Claude Code + bloque Uso; respaldo/main-20261211-1437, Vercel READY) y `3e1b3082` (Claude Code dentro del panel en /claude-code; respaldo/main-20261211-1444; verificar READY). Migración 0702_claude_code APLICADA en producción.
- Orden nueva: Jarvis con Claude de respaldo cuando Gemini falla (ORDENES 19). Falta programarlo.
- Cortados por el límite (retomar con SendMessage o relanzar): chat de Claude con más funciones y diseño (rama p6/claude2, brief en reviews/brief-diseno-claude-2026-12-11.md), revisión de diseño (reviews/design-review-2026-12-11.md), auditoría de accesibilidad de todo el panel (reviews/accesibilidad-2026-12-11.md).
- Revisión del ingeniero senior lista en rama p6/senior (`8f84ced3`, .10x/decisions/senior-engineer/panel-trabajo-diario.md): arreglos 1–7 por hacer (derivar en un paso, devolver al bot tras corte de Gemini, responder rápido, Oficina en «Para tu OK», contador por rubro, filtro Penal, falla del interruptor de IA).
- Luego: 0691 (con OK), artefactos, consejos de 20, landings con investigación, repetir auditoría completa, mapas graphify.

- **Orden 22 (11/12) · núcleo común del Cerebro, en la rama `p7/nucleo`.** Jarvis, el chat Claude, el agente, Claude Code, la Oficina y la empresa leen el mismo contexto (`contextoDelCerebro`) y anotan en una bitácora común. El Cerebro muestra «Lo que hizo cada uno». Falta: aplicar la 0709, que la aplican los dueños; tocar «Preparar agente»; y publicar. Detalle en `nucleo-comun.md`.

## Punto de retorno · 11/12 19:20 UTC
- **Publicado en main:** `08cb5046`, con respaldos `respaldo/main-20261211-1848` y el siguiente. Incluye el estilo del 22/11 reversionado, el chat Claude completo y el retoque del Cerebro. Vercel READY: `fd11d1d6` comprobado. Capturas sin errores de página.
- **Base:** la 0703 (funciones del chat Claude) quedó **aplicada** con el OK del dueño («si aplica, anda aplicando todo»).
- **Agentes trabajando, en worktrees de /home/user/p6:**
  - `agente`: chat Claude con acceso total (Managed Agents), botón «Preparar agente», Gemini y tools del panel. Migración 0704 sin aplicar.
  - `empresa`: motor de la Oficina (Director, pisos, turnos con cupo y latido por pg_cron). Migración 0705 sin aplicar. Arranca apagada.
  - `edificio`: escena por pisos en ultra HD más la auditoría.
- **Después:**
  1. Revisar cada rama, sumarla, correr los 5 controles y publicar.
  2. Aplicar la 0704 y la 0705: el dueño ya autorizó aplicar todo.
  3. Apretar «Preparar agente» y probar en vivo.
  4. Prender la empresa con cupo, después de una prueba.
  5. Mandar el informe con capturas.
- **Pendiente para decidir:** el token `--d-acento-texto` queda cerca de 3:1 en oscuro, debajo de AA (lo detectó el agente de estilo).

## Punto de retorno · 11/12 noche · Claude Code del panel (rama `claude-panel/20261211-f55f90`)

Sigue el traspaso `cerebro/traspaso-panel-2026-12-11.md`. Desde el panel solo se leen y escriben archivos de esta rama: no se corren comandos ni pruebas, no se lanzan subagentes ni la Oficina, no se abren `p7.bundle` ni los `.tgz`, y no se toca la base ni Vercel. **Nada de esta rama está publicado.**

| Qué | Estado comprobado leyendo la rama |
|---|---|
| Un solo botón «Claude» (pedido de las 16:42) | Implementado en la rama: el menú y /perfiles muestran un solo «Claude». «Claude Code del panel» y «Abrir en claude.ai/code» están en el menú «⋯» de /claude y de /claude-code, y siguen en Ctrl+K. No probado en pantalla |
| Pantalla única de Claude | Implementada en la rama (`modos-claude.tsx`, `chat-claude.tsx`, `agente-claude.tsx`): sin pestañas arriba; «Agente» o «Chat» se elige adentro de la caja, al lado del modelo; la lista de la izquierda muestra las sesiones del agente y los chats; si el agente no está listo, cae sola al chat y avisa por qué. Compila en la vista previa (commit `beb6714`). No vista en pantalla y pruebas unitarias sin correr |
| `profile_metrics` y el conteo «esperan» en paralelo (auditoría C7) | Implementado en la rama (`src/lib/metrics.ts`, `src/lib/cifras/metricas-esperan.ts`) con prueba escrita y no corrida (`tests/unitarias/cifras-metricas-esperan.test.ts`) |
| `docs/traspaso-1112/rendimiento.diff` | Ya aplicado: es ese mismo cambio |
| `docs/traspaso-1112/servidor.diff` | **No aplicar suelto.** Pasa un tercer argumento («en_vivo») a `chequearTopeGemini`, que en esta rama recibe dos: rompe la compilación. La firma nueva quedó en `p7.bundle` |
| `interfaz.diff`, la tabla de funciones perdidas y `reviews/full-audit-noche/` | No están en el repo |
| Arreglos del servidor que sí están en el código | Seguimiento por `llamarGemini` con tope (C1), formulario con franja horaria y tope por persona (C4), ficha en palabras (crítico 6) |
| Migración 0705 (empresa de la Oficina) | Leída: repetible, con RLS, sin permisos para anon y sin borrados. Si falta `crm_cron_secret` en Vault crea las tablas pero no programa el latido (la misma traba de la 0691). Aplicarla es de los dueños |

Qué sigue, en este orden: 1) pantalla única de Claude; 2) funciones perdidas (los componentes que nadie importa); 3) rendimiento (chat cada 5 s, `campaign_metrics`, latido); 4) lo que falte del servidor, comprobando antes cada punto contra el código; 5) núcleo del Cerebro (orden 22, migración 0709 escrita y sin aplicar). Lo de `p7.bundle` y los `.tgz` solo se recupera con git: lo hace la sesión de la nube o los dueños.

**Camino propuesto al dueño (11/12 noche, después de que se perdió el chat del panel):** tiene Claude Code abierto en su PowerShell y pidió un pedido para pegar ahí. Esa sesión recupera `p7.bundle`, los `.diff` y los `.tgz`, sube las ramas `p7/*` a GitHub y arma `p7/integracion` a partir de esta rama, con los 5 controles después de cada suma. No publica a main, no aplica migraciones y no toca Vercel ni la base sin que el dueño se lo pida ahí. Mientras esa sesión trabaja, desde el panel no se escribe código en esta rama, para no pisarse. Si no puede usarla por el límite de uso, el panel sigue a mano con el paso 1. **Estado al cierre de la vuelta (11/12, más tarde):** el dueño avisó que en PowerShell no tiene uso, así que el panel siguió a mano. Una compilación de la vista previa falló con la pantalla única a medio hacer; la causa más probable (el panel no ve el registro de Vercel) es que `modos-claude.tsx` mandaba datos que el chat y el agente todavía no recibían. Con eso completado, el commit `beb6714` compiló bien en Vercel. Del orden de arriba, el paso 1 está hecho en la rama y falta verlo en pantalla; sigue el paso 2. Las pruebas unitarias no se corrieron (el panel no puede) y las verificaciones de la rama solo muestran la compilación de Vercel, no las pruebas. Visto de paso y sin tocar: `next.config.mjs` manda `Permissions-Policy` con `microphone=()`, que puede estar bloqueando el botón «Dictar» del chat de Claude; hay que probarlo en un navegador antes de cambiar nada.

## 21/12 21:10 UTC · retoma del traspaso d (ola 3.0, PIN dentro de Lit Room)
- PC del dueño en línea. Copia nueva `C:\Users\kevin\wt-pin-litroom` (rama local `codex/pin-litroom`, base main `250306e`) con la consigna completa en `.codex-tarea.md` (10 puntos: monitor = pantalla del PIN, input real accesible, hook compartido `usar-ingreso-pin.ts`, vuelo al acertar, respaldo plano sin WebGL o con reducir movimiento, sacar la escena de `/perfiles` archivándola, pruebas y build).
- Falta lanzar Codex Sol 6.2 (`C:\Users\kevin\codex-pin-litroom.cmd`, sin push; deja `codex-pin-litroom.bundle` e informe). El lanzamiento quedó a la espera del permiso del dueño.
- Después: Claude revisa el bundle (adversarial), lo integra y sigue con 3.1 (auditar `codex/oficina-render`).

## 21/12 21:30 UTC · pedido del dueño: «el panel sigue igual» + universo del cerebro flojo
- Corriendo en la nube (flujo `wf_2c263816-308`): 3 copias aisladas con revisor adversarial cada una → ramas `claude/ola3-universo`, `claude/ola3-botones-tarjetas`, `claude/ola3-hoy-funcional` (sin push hasta revisarlas).
- Corriendo en la PC del dueño: 4 auditorías OpenCode (GLM, solo lectura) → `C:\Users\kevin\opencode-informes\ola3-{universo,botones,oficina,funcional}.md`.
- Codex del PIN en Lit Room: **lanzado 21:45 UTC con el OK del dueño** (Sol 6.2, `wt-pin-litroom`, log `wt-pin-litroom.log`, deja `codex-pin-litroom.bundle` e informe).
- Al terminar: Claude integra las ramas en `claude/laughing-gates-d39826`, controles completos, push; producción solo con el OK del dueño.
- 21:40 UTC: **el dueño autorizó subir todo a producción** («subi todo a produccion»). Se publica apenas las 3 ramas pasen revisión y controles: respaldo `respaldo/main-…`, push a main, Vercel READY y 15 min de errores. El PIN en Lit Room entra cuando Codex lo termine (sigue esperando permiso de lanzamiento).

## 21/12 00:20 UTC · publicación parcial y relevo a Codex
- **Hoy funcional en producción**: main `c00a62b` (respaldo `respaldo/main-20261221-0017`). Enlace «Ver solo un grupo», cerrar descartes con cerradas y fallidas por separado, errores con «Reintentar», avisos accesibles, Esc. Revisión adversarial aplicada (Esc dentro de campos, regiones vivas sin display:contents). 2472/2472 pruebas, tipos, lint, build. Vercel `dpl_BTZRzb4DBVzPgKeszQuD9HPnXHeY` construyendo al cierre de esta nota.
- **Universo y botones**: los agentes de Claude se cortaron por **límite de uso**. Lo hecho quedó en ramas remotas `claude/ola3-universo` (lógica pura con pruebas, sin conectar a la vista) y `claude/ola3-botones-tarjetas` (WIP). Siguen en la PC con **Codex Astra** (`wt-universo`, `wt-botones`; consignas en `.codex-tarea.md` y `C:\Users\kevin\ola3-comun.md`; bundles `codex-universo.bundle` y `codex-botones.bundle`).
- Codex Sol 6.2 sigue con el PIN en Lit Room (`wt-pin-litroom`).
- Falta: revisar los 3 bundles de Codex, integrarlos y publicarlos (el dueño ya autorizó producción).
- Revisión de Hoy, observación pendiente (baja): hoy-bento repite «Lo demás sí se leyó» cuando fallan dos lecturas.

## 21/12 00:45 UTC · control programado
- Producción **READY**: `dpl_BTZRzb4DBVzPgKeszQuD9HPnXHeY` (main `c00a62b`), **0 errores de servidor** en 30 min.
- **Codex también llegó a su límite de uso** (se renueva «Dec 21st 12:50 AM», hora de la PC = 03:50 UTC). No se compra nada. Avance que quedó en la PC (commits locales, sin bundle):
  - `wt-pin-litroom`: varios commits (último `718a21c` «Admití redondeo al verificar el recorrido»).
  - `wt-botones`: `c207755` «Unificá los botones, la carga y el foco del panel y las confirmaciones».
  - `wt-universo`: sin commits nuevos (sigue en `d93401f`).
- Retoma programada después de las 03:50 UTC: relanzar las 3 tareas de Codex desde donde quedaron, revisar los bundles, integrar y publicar (autorizado por el dueño).
- 04:02 UTC: Codex relanzado en las 3 copias (`codex-ola3-retomar.cmd`); arrancaron bien, sin error de límite. Control programado 05:00 UTC.

## 21/12 05:35 UTC · ola 3 visual publicada
- **En producción: main `ed130cf`**, Vercel `dpl_5kMPsApWfGHzAHi4Avp8znj6WbcF` **READY**, 0 errores de servidor. Respaldos: `respaldo/main-20261221-0524` y `respaldo/main-20261221-0529b`.
- Entró (Codex, revisado por Claude): **PIN dentro de Lit Room** (`/login`: la escena es la pantalla del PIN, input real accesible, formulario plano sin WebGL o con reducir movimiento; la escena salió de `/perfiles`, archivada), **Universo del Cerebro** (red 3D conectada al buscador, vuelo de cámara, lista de vecinos), **botones, tarjetas e insignias unificados** (jerarquía, carga, foco, confirmaciones de riesgo enfocan Cancelar).
- Controles: 2493/2493 pruebas, tipos, lint, build. Revisión propia: sin archivos borrados, sin PIN guardado, mismo endpoint y validación. Los #hex nuevos están solo en el dibujo del canvas (texturas) y en el módulo de la escena del PIN.
- Otra sesión había subido `admin/reprocesar-retenidos` sin catalogar (rompía una prueba): quedó en `FUERA_DEL_CATALOGO` con su motivo.
- No probado: en el navegador con el PIN real (lo ve el dueño).

## 24/12 22:55 UTC · se sigue en otro chat
- El dueño rechazó el diseño publicado el 21/12: genérico, sin textura, animación, vida ni gráficos. **El rediseño está sin empezar.**
- Todo lo necesario para seguir: `cerebro/traspaso-sesion-2026-12-24.md`.
- Redes **frenadas** por orden del dueño: tarea diaria apagada (`trig_019iarLojNacHU75En3DM4Qf`) y 0 publicaciones programadas en Metricool en las 4 marcas.
- Interruptor de publicación del panel: estaba activo solo en el rubro `44444444…` (Instagram y Facebook); quedó en pausa (`content_policies.calendario_pausado=true`, `habilitada` sin tocar). Para volver: `calendario_pausado=false` en esos dos canales.
