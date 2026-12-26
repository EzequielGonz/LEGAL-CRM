# empresa

Hoy la «Empresa» no está separada del panel: usa las mismas líneas, base de contactos, motor de campañas, pausa general, cola de redes, bandeja e IA del rubro. El interruptor «Empresa encendida/apagada» solo frena el turno de IA; los envíos, cambios de bot y publicaciones dependen de `empresa_arnes_rubro`, que no tiene botón ni API. Del capítulo futuro no encontré modo simulación, director sustituto, costo por cierre ni techo de plata para Meta. La tabla del plan pone la cartera aparte, pero OBJETIVO.md:34 dice «la base del dueño». No miré la base, así que no sé qué interruptores están prendidos hoy en producción.

## EMP-1 · confirmado

- **Plan:** Hoy la empresa comparte las líneas de WhatsApp con el panel (el plan pide líneas independientes para la Empresa futura).
- **Evidencia:** src/lib/cerebro/manos/linea-servidor.ts:53-61 lee profile_lines del rubro con active y use_for_campaigns; no hay marca de «línea de la empresa». campanas-servidor.ts:168-177 valida esa misma fila. La calidad de Meta de la línea es una sola para envíos manuales y de la empresa; la pausa por alarma (empresa_arnes_linea, linea-servidor.ts:169-173) solo la mira la empresa.
- **Qué hacer:** ninguna ahora; para separar hacen falta líneas propias y una marca en profile_lines (tamaño grande, riesgo alto, toca campanas_o_envios)
- **Refutador:** se sostiene. Intenté refutarlo y no pude. src/lib/cerebro/manos/linea-servidor.ts:53-63 lee profile_lines del rubro con active y use_for_campaigns, sin ninguna marca de «línea de la empresa», y campanas-servidor.ts:168-174 valida esa misma fila. Desliz menor: la pausa por alarma (empresa_arnes_linea) está en linea-servidor.ts:165-169, no en 169-173.

## EMP-2 · confirmado

- **Plan:** La base de contactos es la misma. El plan (p.23 y línea 68) dice que la Empresa tendrá cartera y bases independientes.
- **Evidencia:** campanas-servidor.ts:97-115 lee opportunities del rubro y detainedContactIds; :136 usa el mismo tope de mensajes sin respuesta; :234 y :258 usan planRecipients del motor. cerebro/OBJETIVO.md:34 ya responde: separada, pero «con los mismos rubros y la base del dueño». El plan contradice eso en la parte de la cartera.
- **Qué hacer:** corregir la tabla del plan: la base es la del dueño (manda OBJETIVO.md); falta definir en el diseño cómo se reserva un contacto entre los dos (tamaño chico, riesgo medio, toca nada)
- **Refutador:** se sostiene. La base es la misma: campanas-servidor.ts:97-115 arma el grupo con opportunities del rubro, y :234 y :258 usan planRecipients del motor común (src/lib/campaign-recipients.ts:154-175). Corrijo la acción: el choque con cerebro/OBJETIVO.md:34 es real, pero el plan (23/12) dice estar armado «por Codex con el dueño» (cerebro/plan-codex-2026-12-23.md:2) y es posterior. No corresponde corregir la tabla por cuenta propia: hay que preguntarle al dueño si la cartera es aparte o es la suya.

## EMP-3 · confirmado

- **Plan:** Las campañas de la empresa van por la misma tabla, el mismo motor y la misma pausa general.
- **Evidencia:** campanas-servidor.ts:249-264 usa insertarCampanaBorrador (src/lib/asistente/campanas.ts:68-91) y launchCampaign; se distinguen solo por el prefijo de nombre «Cerebro · » (linea-servidor.ts:23). Las envía el mismo tickAllActiveCampaigns (src/app/api/campaigns/tick/route.ts:93). La pausa general corta las dos (src/lib/campaigns.ts:249-252; arnes.ts:363).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo medio, toca campanas_o_envios)
- **Refutador:** se sostiene. campanas-servidor.ts:249-264 crea la campaña con insertarCampanaBorrador y la larga con launchCampaign. Solo la distingue el prefijo «Cerebro · » (linea-servidor.ts:23). La envía el mismo tickAllActiveCampaigns (campaigns/tick/route.ts:93; campaigns.ts:733-739, que toma todas las «en_curso»). La pausa general corta las dos (campaigns.ts:249-252 y :734; arnes.ts:363).

## EMP-4 · confirmado

- **Plan:** Redes, contenido, bandeja e IA también son compartidos. OBJETIVO pide que ni las redes se compartan.
- **Evidencia:** redes-servidor.ts:55-58 usa content_policies de la marca; :179-182 toma las mismas content_pieces en estado «lista»; :269 las programa en el mismo Metricool. Los informes de la empresa caen en bandeja_claude (src/lib/oficina/empresa/servidor.ts:856). El gasto de IA usa los registros del panel y frena por los bots (servidor.ts:11 y :461). OBJETIVO.md:34: «ni siquiera comparte las redes del dueño».
- **Qué hacer:** ninguna ahora (las redes están frenadas); la Empresa futura necesita marcas, destinos y cola propios (tamaño grande, riesgo medio, toca otro)
- **Refutador:** se sostiene. redes-servidor.ts:56 lee content_policies, :178-187 toma las mismas content_pieces en «lista» y :269 programa en Metricool. Los informes van a bandeja_claude (oficina/empresa/servidor.ts:856) y el gasto de los bots frena el turno (:461). OBJETIVO.md:34 pide que ni las redes se compartan.

## EMP-5 · confirmado

- **Plan:** Topes: los de la empresa son propios, no un tope de la línea compartida.
- **Evidencia:** El tope de 100 por perfil y día (arnes.ts:61) cuenta solo autorizaciones y campañas «Cerebro · » (linea-servidor.ts:182-216); lo manual no suma. Coincide con ORDENES.md:29 (tope «de la empresa»). El tope de Meta de la línea no entra: tierMeta queda en null (linea-servidor.ts:242).
- **Qué hacer:** ninguna; mostrar en la pantalla del panel que los 100 no incluyen lo manual (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. El tope de 100 (arnes.ts:61) cuenta solo lo autorizado y las campañas «Cerebro · » (linea-servidor.ts:182-211), y coincide con ORDENES.md:29. Pero falta algo: también hay topes compartidos. El límite diario de la línea suma todas las campañas que la usan, manuales y de la empresa (campaigns.ts:301-311), y el tope de 3 automáticos sin respuesta por persona vale para todas (campaigns.ts:487-492). O sea, lo que manda la empresa le come cupo a lo manual, y al revés.

## EMP-6 · confirmado

- **Plan:** Hay cosas encendidas por construcción, sin depender de ningún interruptor.
- **Evidencia:** El tick despierta el latido en punto y a la media (src/app/api/campaigns/tick/route.ts:65-77). La 0705 agenda además un pg_cron cada 30 min si existe crm_cron_secret (supabase/migrations/0705_oficina_empresa.sql:280-302; no comprobado en la base). Cada latido lee sentidos, decide y anota órdenes, y vigila los cambios del bot aunque todo esté apagado (orquestador-servidor.ts:437-499). El turno de IA sí pide empresa encendida y horario de 8 a 22 (servidor.ts:447-448).
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. El tick despierta el latido cada 30 min (campaigns/tick/route.ts:65-77) y el turno automático de IA pide empresa encendida y horario (servidor.ts:447-448). Dos correcciones. 1) El riesgo no es «bajo / nada»: la vigilancia del bot no solo mira, puede revertir sola la versión con todo apagado (orquestador-servidor.ts:498-503; bot-servidor.ts:158-161 y :199). 2) El pg_cron de la 0705 probablemente no esté agendado: sin crm_cron_secret no se programa (0705_oficina_empresa.sql:280-281) y el secreto figuraba pendiente (cerebro/AHORA.md:55; cerebro/traspaso-sesion-2026-12-20-b.md:23). No lo comprobé en la base.

## EMP-7 · falso

- **Plan:** Apagar la «Empresa» en la pantalla la detiene (control del dueño que el plan da por hecho).
- **Evidencia:** orquestador-servidor.ts:448-449 lee la config solo para topeTareaUsd y :469 ejecuta cumplir() sin mirar config.encendida. El interruptor global solo frena el turno de IA (servidor.ts:447), pero la pantalla dice «no corre ningún turno automático» (servidor.ts:143). cerebro/traspaso-sesion-2026-12-20-b.md:27: encendida=false y aun así mandó 44, 46 y 50. ORDENES.md:38 dice que los envíos de la empresa «siguen»; no dice qué debe hacer este botón.
- **Qué hacer:** cambiar el texto para que diga que no frena campañas, bot ni redes, y preguntarle al dueño si el botón también debe frenarlos (tamaño chico, riesgo alto, toca campanas_o_envios)
- **Refutador:** se sostiene. El fondo se sostiene: orquestador-servidor.ts:448-449 usa la config solo para topeTareaUsd y :469 ejecuta cumplir() sin mirar encendida. Está documentado a propósito en oficina/empresa/latido/route.ts:15-19. Correcciones: a) el plan no da por hecho ese control; en cerebro/plan-codex-2026-12-23.md:547-552 ya pide «Separar los interruptores»; b) el texto de servidor.ts:143 es la nota de la Bitácora; en pantalla dice «Empresa apagada» (empresa-tablero.tsx:166) y «Apagada, solo corre con el botón.» (:173), que también confunde; c) traspaso-sesion-2026-12-20-b.md:27 no prueba por sí solo que estuviera apagada al enviar.

## EMP-8 · parcial

- **Plan:** El freno real es un interruptor por rubro que el dueño puede prender y apagar.
- **Evidencia:** Existe empresa_arnes_rubro, nace apagado (0710_empresa_arnes.sql:30-38) y lo leen las tres manos (campanas-servidor.ts:155, bot-servidor.ts:101, redes-servidor.ts:159). En src/ no hay ningún alta ni cambio de esa tabla, solo lecturas; el panel la muestra sin control (src/components/cerebro/universo-cerebro.tsx:612-620). Desde el panel solo queda la pausa general, que también frena lo del dueño, o pausar campaña por campaña. Apagar el rubro no frena campañas ya en cola: campaigns.ts no lo mira.
- **Qué hacer:** agregar un botón «Frenar» por rubro, con requireSession, que ponga encendida=false y ofrezca pausar sus campañas «Cerebro · » en curso (tamaño mediano, riesgo alto, toca campanas_o_envios)
- **Refutador:** se sostiene. En src/ empresa_arnes_rubro solo aparece en lecturas (campanas-servidor.ts:55, orquestador-servidor.ts:83, universo-servidor.ts:72), nace apagado (0710_empresa_arnes.sql:30-38) y la pantalla lo muestra sin control (universo-cerebro.tsx:612-623). campaigns.ts no lo mira, así que lo que ya está en cola sigue. Corrijo decide_dueno: el código dice que ese interruptor «lo prenden solo los dueños» (orquestador.ts:87) y un botón que corta envíos es nuevo y sensible. Además, apagar el rubro frena también los cambios de bot y las redes, no solo campañas: el botón tiene que decirlo.

## EMP-9 · parcial

- **Plan:** La Dirección prepara el plan diario, asigna recursos dentro de límites, revisa desvíos y explica por qué mantiene o frena.
- **Evidencia:** Hay orden por latido con motivo y voto del directorio (orquestador-servidor.ts:453-491). El reparto de turnos y cupos por rendimiento está escrito pero nadie lo llama: asignarTurnos (cargos.ts:534) y cuposPorRendimiento (ranking.ts:133). El resultado de cada ejecución no se guarda (auditoria-servidor.ts:155-170 no escribe resultado), así que no hay desvío contra lo esperado.
- **Qué hacer:** guardar el resultado contra el grupo de control en oficina_empresa_ejecuciones.resultado antes de repartir recursos (tamaño mediano, riesgo bajo, toca otro)
- **Refutador:** NO se sostiene como estaba. «El resultado de cada ejecución no se guarda, así que no hay desvío contra lo esperado» no es cierto como está escrito. El resultado de cada orden se guarda en cerebro_ordenes (orquestador-servidor.ts:296 y :472), y aprenderDelRubro compara por día a las personas escritas por la empresa contra un grupo de control de 30 días y lo anota en la bitácora (:351-382, llamado en :508-512 con el rubro encendido). Lo que sí falta: el resultado por cargo (auditoria-servidor.ts:154-166 no lo escribe, aunque resultados-servidor.ts:57-70 lo lee) y conectar asignarTurnos (cargos.ts:534) y cuposPorRendimiento (ranking.ts:133), que solo usan las pruebas.

## EMP-10 · parcial

- **Plan:** Informe diario con resultados, riesgo, gasto y excepciones; compara costo por cierre; el dueño fija límites de pérdida.
- **Evidencia:** Hay tablero de captados, derivados y ventas (informe-empresa.tsx:117-136), pero son de todo el rubro, lo manual incluido (resultados-servidor.ts:35-40). No encontré costo por cierre ni límite de pérdida. Los topes de plata son solo de IA (presupuesto.ts:24-32); los envíos de la empresa no tienen techo de gasto de Meta.
- **Qué hacer:** separar en el tablero lo atribuido a la empresa y sumar gasto estimado de Meta; el techo y la condición de parada los fija el dueño antes del piloto (tamaño mediano, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. El tablero cuenta todo el rubro (resultados-servidor.ts:36-38) y los topes de plata son solo de IA (presupuesto.ts:17-32). El propio motor lo dice: «más el costo de Meta por mensaje, que no se estima acá» (cerebro/orquestador.ts:252). Matiz: hay costo por captado, pero solo en el experimento de bots (src/lib/experimento/reglas.ts:330).

## EMP-11 · falso

- **Plan:** Se puede empezar por una simulación de una semana sin gasto ni mensajes reales.
- **Evidencia:** No encontré modo ensayo de la empresa en src/lib/oficina, src/lib/cerebro ni src/app/api/oficina; las simulaciones que hay son del laboratorio de bots (manos/bot.ts:54-68). Toda orden aprobada se ejecuta de verdad (orquestador-servidor.ts:469).
- **Qué hacer:** modo ensayo que corra leerSentidos y decidir() (ya es puro) y guarde las órdenes sin llamar a cumplir() (tamaño mediano, riesgo medio, toca otro)
- **Refutador:** se sostiene. No encontré modo ensayo de la empresa: toda orden aprobada pasa por cumplir() (orquestador-servidor.ts:469). decidir() es pura (orquestador.ts:649-656), así que la acción es viable. Límite: lo propuesto usa datos reales («modo sombra»); el plan (cerebro/plan-codex-2026-12-23.md:598) pide una semana ficticia con prospectos inventados y un proveedor caído, y eso no queda cubierto. El ensayo tampoco debe correr vigilarCambiosDeBot (:498-503), porque puede revertir de verdad.

## EMP-12 · falso

- **Plan:** Codex asume la dirección con un reemplazo, y si se corta la conexión el sistema conserva el estado y detiene las acciones no autorizadas.
- **Evidencia:** En src/lib/oficina y src/lib/cerebro «codex» aparece solo en comentarios; no hay director externo ni sustituto. Sin clave de Claude se frena el turno de IA (servidor.ts:468), pero las órdenes del motor no usan IA (orquestador-servidor.ts:447) y siguen saliendo con el rubro encendido. ORDENES.md y OBJETIVO.md no nombran a Codex como director.
- **Qué hacer:** ninguna en código hasta que el dueño confirme ese rol; no dar por hecho que cortar el modelo frena los envíos (tamaño ninguno, riesgo medio, toca nada)
- **Refutador:** se sostiene. Comprobado: «codex» aparece solo en comentarios (oficina/edificio-motor.ts:68; oficina/panel.ts:46, :74 y :97; cerebro/traspaso.ts:2; cerebro/central.ts:2). Sin clave de Claude no hay turno (servidor.ts:468), pero las órdenes del motor se ejecutan antes y no usan IA (orquestador-servidor.ts:447 y :469). Matiz: hay un freno seguro parcial; si no se puede leer el interruptor, todos los rubros quedan apagados (:81-90).

## Fuera del plan

- Orden 32 (no tocar versiones del bot): con el interruptor del rubro encendido y una prueba del laboratorio ganadora, el latido puede activar sola otra versión (src/lib/cerebro/manos/bot-servidor.ts:101-119) y revertirla (:199). No encontré ningún freno de código por esa orden.
- Redes frenadas el 24/12 (ORDENES.md:14): la mano de redes no conoce esa orden. Con el rubro encendido y la política habilitada y sin pausa, puede programar piezas «lista» en Metricool (src/lib/cerebro/manos/redes-servidor.ts:72-78, 159, 179-182, 269). Hay que comprobar en la base content_policies.
- Posible doble envío: las órdenes del motor se ejecutan sin candado. La memoria se lee antes (src/lib/cerebro/orquestador-servidor.ts:442) y se guarda después de ejecutar (:469-472). Puede haber dos latidos a la vez por el tick (campaigns/tick/route.ts:65), el pg_cron (0705_oficina_empresa.sql:302, si está agendado) o el botón (oficina/empresa/latido/route.ts:38). El candado de turnos actúa recién en correrTurno. No lo reproduje.
- El encargo dice que no se envían mensajes, pero ORDENES.md:15 y :38 autorizan a la empresa a lanzar campañas sola, y el 20/12 había mandado con el interruptor global apagado (cerebro/traspaso-sesion-2026-12-20-b.md:27). Conviene confirmar hoy en la base si algún rubro sigue encendido.

## Lo que sumó el refutador

- La vuelta atrás automática del bot corre aunque la empresa y el rubro estén apagados: cambia la versión sola si empeoran los captados (src/lib/cerebro/manos/bot-servidor.ts:158-161 y :199; src/lib/cerebro/orquestador-servidor.ts:498-503). Choca con la orden 32, «las versiones… no se cambian» (ORDENES.md:37). Alcance: solo toca cambios que hizo el propio Cerebro (bot-servidor.ts:171). El informe marcó la activación con el rubro encendido, pero no que esto pasa con todo apagado. Lo decide el dueño.
- El botón «Correr un turno ahora» no corre solo el turno de IA: la ruta llama al latido completo, que ejecuta campañas, bot y redes en los rubros encendidos (src/app/api/oficina/empresa/latido/route.ts:30-38; src/lib/cerebro/orquestador-servidor.ts:455-469). La pantalla solo habla de un turno (src/components/oficina/empresa-tablero.tsx:168-173). Con la orden de no enviar mensajes, nadie debería tocarlo sin mirar antes los interruptores por rubro.
- Los límites compartidos que el informe no vio: el límite diario de la línea suma campañas manuales y de la empresa (src/lib/campaigns.ts:301-311), y el tope de automáticos sin respuesta por persona también es común (src/lib/campaigns.ts:487-492). Una Empresa separada necesita decidir cómo se reparten.
- El plan ya trae el diagnóstico de los interruptores mezclados: 0 turnos, 14 órdenes ejecutadas, y pide separar supervisión, propuestas, salidas comerciales y publicación (cerebro/plan-codex-2026-12-23.md:547-552). EMP-7 y EMP-8 deberían unirse a esa propuesta y no ir como hallazgo aparte.
- Sobre las redes (fuera_del_plan del informe): el repo ya anota la pausa puesta el 24/12, content_policies.calendario_pausado=true en los dos canales que estaban activos (cerebro/AHORA.md:196), y la mano de redes respeta esa marca (src/lib/cerebro/manos/redes-servidor.ts:72-83). El riesgo baja mientras siga en pausa; no lo comprobé en la base.
- Sobre el posible doble envío (fuera_del_plan): la falta de candado se ve en el código; la memoria se lee en src/lib/cerebro/orquestador-servidor.ts:442 y se guarda en :472, y cada latido crea su propia campaña (src/lib/cerebro/manos/campanas-servidor.ts:249). La protección contra repetidos es por campaña (src/lib/campaign-recipients.ts:223), así que no cubre dos campañas distintas. Sigue sin reproducirse. Redes sí tiene reserva atómica (redes-servidor.ts:258-265).
