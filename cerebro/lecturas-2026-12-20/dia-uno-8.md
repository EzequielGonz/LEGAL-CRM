Informe del laboratorio de bots (VITA, Coberturas, Autos y Marketing). Solo leí código y documentos: no ejecuté nada, no abrí el panel ni consulté la base.

## 1. Qué pidió el dueño sobre el laboratorio, con citas y fechas

Primero leí `cerebro/OBJETIVO.md` (20/12). Lo que pide en general: «Demasiado cerrado, complicado y técnico, difícil de entender, demasiados pasos, demasiados límites»; «funcionalidad en cada botón, sencillez»; «Si algo cambia, pedirlo una sola vez»; que el Cerebro «aprende solo».

Pedidos del laboratorio, en orden:
- **15/11, 07:26** (`cerebro/chats/2026-11-13-code-traspaso-legal-crm.md:72`): «quiero la prueba A/B, pruebas simuladas, pruebas sobre campañas especificas, poder aplicar a todo el perfil o crear un rol, no que rija siempre, sino en casos puntuales tambien.»
- **15/11, 07:32** (misma fuente, :74): «Como rol en cada perfil, no general, tambien que se pueda general… que no haya limites, ni reglas fijas, que pueda hacerse todo». Sobre los proveedores: «que hayan opciones de vincular otro modelo pidiendonos un url». Y: «los bots predeterminados y que rigen de base, nunca se ven alterados por el laboratorio, si no esta especificamente modificado por nosotros.»
- **15/11, 08:40** (:81): «demasiado complicado el tema del laboratorio del bot, la idea era una seccion en la que entres y sea todo mas sencillo hastaa que puedas hablar con el asistente y te ayude a crear una nueva version... esta demasiado tecnico, con funciones que no sirven... no tanta seccion ni detalle, no se ni como usarlo».
- **15/11, 08:41** (:82): «no, lo tecnico tampoco va escondido, simplificalo con graficos sencillos, faciles de leer... que haya forma de cambiar cosas en el laboratorio pero que no sea inentendible».
- **15/11, 08:44** (:83): «se pueden cambiar los bots generales tambien… que se pueda modificar todo en el laboratorio y justamente probar campañas o lo que sea con ese modelo de prueba… los otros proveedores ia que puedan agregarse con un enlace… esta demasiado complicado la organizacion».
- **20/11, 08:05, repetido a las 08:07** (`cerebro/chats/claude-comun/2026-11-20-pedido-asistente-ia.md:111` y `:115`): «el laboratorio que tambien lo guarde, y el diseño del laboratorio y todas las funciones y todo que sea mas sencillo, no tan complicado porfa, termina y publica todo».
  - Tres minutos después dijo «NO TOQUES NI ALTERES NADA DE LO QUE YA EXISTE» (`cerebro/biblioteca/analisis-2026-11-21/K-relectura-total.md:49`). Con eso se descartó el rediseño (`.../2026-11-20-pedido-asistente-ia.md:33`).
- **22/11**: «laboratorio demasiado técnico… Jarvis antes tenía gráficos mejor armados» (`cerebro/23-dossier-de-diseno.md:127`). «súper básico, pura decoración», dicho de Jarvis y del laboratorio simple (`:128`). «demasiado técnico y no tiene ninguna función en la que se pueda hacer algo» aparece solo en comentarios del código (`src/lib/laboratorio/vista-simple.ts:2`, `src/components/laboratorio/laboratorio-simple.tsx:32`). El mensaje original no está en `cerebro/conversaciones/`.
- **27/11**: «está re mal hecho» (`cerebro/traspaso-sesion-2026-11-27-ejecucion.md:80`, `cerebro/14-estilo-del-dueno.md:310`).
- **05/12** (`cerebro/conversaciones/2026-12-05.md:720`): «que sirvan las cosas que tienen que servir y que no esten de decoracion, ejemplo cerebro, mapa, grapifhy, entrenamiento de bots que autoaprenda».
- **11/12** (`2026-12-11.md:502`): «el agente penal tiene que estar unificado con el entrenamiento del bot general de vita, que sea una sola linea que responda todo… sumale sin borrar ni editar nada, como abordar casos penales.»
- **12/12, 09:47** (`2026-12-12.md:962`): «TAMBIEN HAY QUE ARREGLAR MUCHO EL LABORATORIO DE BOTS Y ARMAR UN DEPARTAMENTO ESPECIFICO PARA EL ENTRENAMIENTO Y ABORDAJE DE LOS BOTS».
- **20/12** (`2026-12-20.md:141`): «esta demasiado complicado y complejo ahora, el laboratorio de bots ni siquiera sirve, lo probaste?». Y en `:153`: «entende lo que quiero y busco, lo pedi muchisimas veces».

**Cuántas veces lo pidió.** La queja de «demasiado complicado, técnico o inútil» aparece en por lo menos 7 días distintos y 10 mensajes:
- 15/11, en 3 mensajes;
- 20/11, en 2 mensajes con el mismo texto;
- 22/11, al menos 2 veces;
- 27/11, 12/12 y 20/12, una vez cada día.

Lo que repite cada vez:
- **Sencillo, pocas secciones y que funcione:** 5 veces.
- **Crear o mejorar el bot hablando con un asistente:** 15/11 una vez, y 05/12 y 12/12 desde la idea de entrenamiento que aprende solo.
- **Entrenamiento que aprende solo, o un departamento de entrenamiento:** 05/12 y 12/12.
- **Proveedores de IA con un enlace:** 15/11, dos veces.
- **Probar en campañas con A/B:** 15/11, dos veces.

## 2. Qué hay hoy en el código

**Las rutas `/laboratorio` y `/biblioteca-agentes`:**
- `/laboratorio` (`src/app/laboratorio/page.tsx`):
  - Con `?perfil=`, redirige a Bot IA › Laboratorio (:27).
  - Sin perfil, muestra un tablero de 4 tarjetas con cifras (:43, `laboratorio-tablero.tsx:52-104`). Cada tarjeta solo enlaza a su perfil.
  - Detrás de «Ver el detalle técnico», monta otro laboratorio entero, el `LaboratorioBot` técnico (:46-48). El mismo bloque aparece en el Cerebro (`cerebro-vista.tsx:353`).
- `/biblioteca-agentes` es solo una redirección a la pestaña Biblioteca de Bot IA (`src/app/biblioteca-agentes/page.tsx:15`).

**Bot IA de cada perfil tiene 7 pestañas** (`src/components/agentes/agentes-perfil-view.tsx:118-124`): Cómo anda, Probar, Laboratorio, Biblioteca, Comparar, Entrenamiento y Configuración.

**La pestaña Laboratorio** (`laboratorio-simple.tsx:161-185`) apila 9 secciones:
1. Probar en un toque
2. Qué dice el texto del rol
3. Cómo anda
4. Versiones y batería
5. Roles y pedidos de mejora
6. Probá el bot
7. Ficha
8. Publicar agente
9. Qué cambió

**APIs:**
- `/api/perfiles/laboratorio` tiene 19 acciones POST y 10 vistas GET (`route.ts:41-60`).
- `/api/laboratorio/simular`: el simulador rápido.
- `/api/laboratorio/historial`: el historial de cambios.

## 3. Qué funciona, con archivo y línea

- **El bot en vivo sí lee el laboratorio.** Toma las pruebas A/B, las versiones y los roles aplicados cada 60 segundos (`src/lib/laboratorio/en-vivo.ts:21-43`, usado en `src/lib/ai-agent/agent.ts:73`).
- **Simulador rápido.** Responde con las mismas piezas que el bot real, sin escribirle a nadie (`api/laboratorio/simular/route.ts:40`, `probar-real.ts:258-279`).
- **Batería.** Corre casos inventados con la versión nueva y con la que rige. Muestra el costo antes de correr. Aplica la versión solo si gana (`servicio.ts:863-885`, `route.ts:171-185`). Se puede descartar (archivar) y volver atrás.
- **Roles.** Se pueden crear desde plantillas, archivar y usar en una campaña, con confirmación (`laboratorio-simple.tsx:246-536`).
- **Ficha del negocio.** Se puede editar (`laboratorio-simple.tsx:542-606`).
- **Publicar o pausar un agente de la biblioteca** con código (`laboratorio-herramientas.tsx:117-197`).

## 4. Qué está roto, a medias o no se puede usar

**1. Hay demasiados sistemas sueltos que hacen lo mismo.** Es lo que el dueño viene marcando desde el 15/11 («demasiado complicado la organizacion»).
- Hay 4 lugares distintos para cambiar cómo responde el bot, y no se hablan entre sí:
  - las versiones del laboratorio con su batería (`bot_lab_versiones`, `bateria-perfil.tsx`);
  - la Biblioteca de agentes, que se publica con código (`agent_library`, `laboratorio-herramientas.tsx:117`);
  - las instrucciones del «bot de base» (`laboratorio-bot.tsx:187`, `bot-base.ts`);
  - el Entrenamiento semanal, que propone cambios sobre el bot de base (`src/lib/agentes/entrenamiento-servidor.ts:1-12`).
- Para probar hay 3 lugares: la pestaña Probar, «Probá el bot» dentro del Laboratorio y la pestaña Comparar.
- La ficha se edita en 2 lugares: Laboratorio y Configuración.

**2. «Hablar con el asistente para crear una versión»** (pedido del 15/11) existe solo en el laboratorio técnico escondido.
- Está en `laboratorio-bot.tsx:145`, al que se llega por «Ver más» en `/laboratorio` o desde el Cerebro.
- No está en la pestaña Laboratorio de Bot IA: `laboratorio-simple.tsx` no lo importa.
- Ese laboratorio técnico tiene otros problemas:
  - Es una tarjeta blanca (`bg-white text-slate-900`, `laboratorio-bot.tsx:118`) dentro de la escena oscura.
  - Trae un selector de los 4 perfiles (:128), y eso choca con la regla de rubros separados.

**3. Crear una versión candidata pide redactar a mano.** Hay que escribir una «guía de abordaje» en campos de texto (`bateria-perfil.tsx:340-357`). Es justo lo que el dueño llama «técnico».

**4. La batería usa casos fijos e inventados, no charlas reales.**
- Son 5 casos comunes y entre 2 y 4 por rubro (`src/lib/laboratorio/casos.ts:33-52`). Autos, Marketing y Coberturas tienen solo 2 casos propios cada uno.
- Las charlas reales anonimizadas solo las usa el Entrenamiento semanal (otra pestaña), que no alimenta la batería.

**5. «Pedir mejora» no hace nada.**
- Solo anota el pedido: «No cambia el bot por sí solo» (`laboratorio-simple.tsx:449`).
- Ningún proceso toma esos pedidos (`agent_requests`) para convertirlos en un cambio. El entrenamiento semanal solo los escribe o los cierra (`entrenamiento-servidor.ts:236,274,405`).

**6. «Mejorar este rol con Jarvis» no mejora el rol.**
- Lleva a `/asistente`, el Jarvis de los cuatro perfiles, con el pedido escrito (`calidad-rol.ts:123-125`, `laboratorio-tablero.tsx:164`). O sea, sale del perfil.
- No hay un botón «aplicar la mejora» con el antes y el después. Ya estaba señalado el 27/11 (`cerebro/biblioteca/analisis-2026-11-27/bots.md:108-118`) y sigue sin hacerse.

**7. No se puede editar un rol existente.**
- La acción `rol_copia_editada` existe (`route.ts:208-211`), pero ninguna pantalla la llama.
- Tampoco tienen botón: `copiar_rol`, `rol_general` (el rol general que pidió el 15/11), `modelo_version`, `archivar_version` y `archivar_proveedor`. Lo comprobé con grep: 0 usos en `src/components`.

**8. El simulador acepta un solo mensaje y no prueba versiones.**
- Manda un solo mensaje (`laboratorio-herramientas.tsx:46`, `mensajes: [mensaje.trim()]`), aunque la API acepta hasta 4 (`simular/route.ts:25`). No se puede conversar con el bot como lo haría un cliente.
- Prueba roles, pero no versiones candidatas.

**9. El tope de gasto se revisa en el modo equivocado.**
- Antes de simular, el simulador revisa el tope de gasto de IA en modo «en_vivo» (`simular/route.ts:30`), pero la llamada corre en otro modo.
- Ya estaba anotado como pendiente el 12/12 (`cerebro/conversaciones/2026-12-12.md:1410`).

**10. Hay candados globales para todos los perfiles.**
- Una sola simulación a la vez entre los 4 perfiles (`servicio.ts:623`).
- Un tope de 20 por día, compartido con Jarvis y el Cerebro (`servicio.ts:625`).
- La batería lee las últimas 40 corridas de todos los perfiles y después filtra (`servicio.ts:826`). Si hay mucha actividad, el veredicto de una candidata puede no aparecer.

**11. Jarvis puede saltearse la regla de la batería.**
- Desde la API del laboratorio, una versión solo se aplica si ganó la batería (`route.ts:171-177`).
- Pero la propuesta de Jarvis `version_bot_usar` la aplica directo con `aplicarVersionAPerfil` (`src/lib/asistente/acciones.ts:90-93`, `src/lib/laboratorio/asistente.ts:146-153`).

**12. «Qué cambió» no muestra lo importante.**
- Solo arma roles, ficha y agentes de la biblioteca (`src/lib/laboratorio/historial.ts:10,20-33`). Quedan afuera:
  - las versiones aplicadas o vueltas atrás;
  - las baterías;
  - los cambios en las instrucciones del bot de base;
  - las pruebas A/B;
  - las aprobaciones del entrenamiento.
- Además lee las últimas 60 versiones de agentes de todos los perfiles antes de filtrar (`api/laboratorio/historial/route.ts:71-74`).

**13. Los proveedores con enlace están a medias.** La sección dice «Para más adelante: se guardan preparados, todavía sin conectar» (`laboratorio-bot.tsx:203`).

**14. El botón «Usar en este perfil si ganó» aparece aunque la versión haya perdido** (`laboratorio-bot.tsx:233-240`). Recién lo frena el servidor.

**15. Nunca se probó de punta a punta.**
- El informe del 12/12 lo dice: «none of this has been opened in a browser… Nothing has been run against production» (`2026-12-12.md:1378`).
- También quedaron sin revisar los «9 botones sin nombre accesible» en `/laboratorio` (:1407).
- El «departamento de bots» de la Oficina existe como puestos (`src/lib/oficina/sectores.ts:110-117`), pero ninguno llama a `correrBateria`, `crearVersion` ni `prepararSimulacion`. El único que aplica versiones es el Cerebro (`cerebro/manos/bot-servidor.ts:119`).

## 5. Qué debería hacer, según lo que pidió el dueño

- **Un solo laboratorio por perfil, en una sola pantalla y con un camino.** Se le dice al asistente qué cambiar (o se toca «Mejorar»). El asistente arma la versión y la prueba sola contra la que rige, con charlas reales anonimizadas más los casos de seguridad. Se muestra el antes y el después con un gráfico simple, y se aplica o descarta con un tilde o una cruz, con vuelta atrás.
- **Fusionar** versiones, biblioteca, bot de base y entrenamiento semanal en una misma línea de versiones. Que la batería use las charlas reales del entrenamiento. Sacar los duplicados (Probar, Comparar, la ficha repetida) y el laboratorio técnico escondido. Lo técnico, a la vista pero en gráficos (15/11).
- **Que aprenda solo:** el entrenamiento semanal genera candidatas, corre la batería y deja la decisión del dueño en un costado (OBJETIVO 20/12). Los «Pedidos de mejora» se convierten en candidatas en vez de quedar anotados.
- **Simulador como chat de varios turnos**, que también pruebe candidatas.
- **Botones que hoy faltan:** editar un rol, rol general, copiar un rol y elegir el modelo. Que «Mejorar» aplique de verdad, con confirmación, y no solo mande a Jarvis.
- **Una sola regla para aplicar**, también para Jarvis: gana la batería o no se aplica.
- **El historial completo** en «Qué cambió».
- **Candados por perfil**, no globales.
- **Proveedores de IA conectables con un enlace**, como pidió el 15/11.
- **El «departamento de entrenamiento y abordaje» de la Oficina** (12/12) conectado a estas acciones, no solo como puestos de adorno.

## Lo que no se verificó

No abrí el panel ni consulté la base, así que no sé si hay versiones candidatas, baterías corridas o pedidos guardados en producción. Los puntos 4, 9 y 10 son lectura de código. No usé datos personales.

**Herramientas usadas:** Bash (grep, sed y cat) en modo solo lectura. No usé skills, conectores ni memoria del usuario.

**Archivos clave:**
- /home/user/LEGAL-CRM/src/app/laboratorio/page.tsx
- /home/user/LEGAL-CRM/src/app/biblioteca-agentes/page.tsx
- /home/user/LEGAL-CRM/src/app/api/perfiles/laboratorio/route.ts
- /home/user/LEGAL-CRM/src/app/api/laboratorio/simular/route.ts
- /home/user/LEGAL-CRM/src/app/api/laboratorio/historial/route.ts
- /home/user/LEGAL-CRM/src/components/laboratorio/laboratorio-simple.tsx
- /home/user/LEGAL-CRM/src/components/laboratorio/laboratorio-herramientas.tsx
- /home/user/LEGAL-CRM/src/components/laboratorio/laboratorio-tablero.tsx
- /home/user/LEGAL-CRM/src/components/laboratorio/bateria-perfil.tsx
- /home/user/LEGAL-CRM/src/components/perfiles/laboratorio/laboratorio-bot.tsx
- /home/user/LEGAL-CRM/src/components/agentes/agentes-perfil-view.tsx
- /home/user/LEGAL-CRM/src/lib/laboratorio/servicio.ts
- /home/user/LEGAL-CRM/src/lib/laboratorio/casos.ts
- /home/user/LEGAL-CRM/src/lib/laboratorio/historial.ts
- /home/user/LEGAL-CRM/src/lib/laboratorio/en-vivo.ts
- /home/user/LEGAL-CRM/src/lib/laboratorio/asistente.ts
- /home/user/LEGAL-CRM/src/lib/asistente/acciones.ts
- /home/user/LEGAL-CRM/src/lib/agentes/entrenamiento-servidor.ts
- /home/user/LEGAL-CRM/cerebro/OBJETIVO.md
- /home/user/LEGAL-CRM/cerebro/chats/2026-11-13-code-traspaso-legal-crm.md
- /home/user/LEGAL-CRM/cerebro/conversaciones/2026-12-12.md
- /home/user/LEGAL-CRM/cerebro/conversaciones/2026-12-20.md
- /home/user/LEGAL-CRM/cerebro/biblioteca/analisis-2026-11-27/bots.md