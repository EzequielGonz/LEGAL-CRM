# Empresa autónoma con auditores (12/12)

Orden del dueño (textual, con captura de «Para tu OK» y «Esperando tu OK»): «en la empresa tienen que si o si ser independientes, tomar decisiones por ellos mismos, que hayan auditores, que sea la estructura completa de una empresa, que funcione solo no que me esten esperando a mi, que me ayuden y tambien me hagan ganar plata, sino es pura decoracion».

## Qué cambia

| Hoy | Después |
|---|---|
| Toda entrega termina en «Para tu OK» y espera al dueño | La entrega pasa por el **comité de auditoría** y, aprobada, la ejecuta la mano que corresponde |
| `ACCIONES_CON_BOTON`: publicar, fusionar, migrar, escribir en la base, enviar, programar en Metricool | Pasan a **acciones con auditoría**: las autoriza el comité + el arnés. Solo quedan para el dueño: gastar fuera de tope, borrar, tocar bio/botón, claves |
| «Esperando tu OK» en el edificio | «En auditoría», «Aprobada por auditoría», «Ejecutada», «Deshecha» |
| Sin medida de plata | Tablero de resultados: captados, derivados, ventas cerradas por rubro y semana, y qué acción de la empresa los movió (grupo de control) |

## Estructura

- **Directorio** (ya existe, orquestador): Director general + jefes de captación, marca y tecnología. Decide lo grande con 2 de 3.
- **Comité de auditoría** (nuevo, independiente del que produce): Auditor de calidad (cumple el pedido, sin errores), Auditor de riesgo (reglas duras, datos personales, rubros separados, arnés, plata), Auditor de marca (tono, sin promesas en VITA, sin cifras sin fuente, marcas prohibidas). Aprueba con 2 de 3 y nunca vota quien produjo. Un «no» vuelve al productor con la corrección (hasta 2 vueltas) y después se archiva con motivo.
- **Manos** que ejecutan lo aprobado: campañas y recontacto (existe), plantillas a Meta, redes (Metricool, solo lo ya hecho), bot (versión candidata reversible), código (agente Claude del panel: rama, 5 controles, publicar con respaldo).
- **Deshacer**: cada ejecución guarda cómo volver atrás; el dueño tiene un botón «Deshacer» en el informe, y la empresa deshace sola si el resultado empeora frente al control.

## Lo que nunca hace sola (reglas duras)

Gastar fuera de los topes (Gemini Oficina USD 5, Claude Oficina USD 30, bots aparte), borrar, tocar bio o botón de las redes, mezclar rubros, publicidad paga, claves y datos de prospectos en archivos.

## Estado

Especificado 12/12 06:55 UTC. **Implementado y probado en código el 12/12** (rama del worktree `worktree-agent-af492f4409c9a9e83`, sin subir). **No publicado ni habilitado**: la migración 0712 no está aplicada, así que en producción el comité no corre todavía y las entregas quedan como informe.

| Pieza | Dónde | Estado |
|---|---|---|
| Plantel: 166 cargos en el Edificio (138 nuevos + los 28 del motor) y 35 en la Oficina, con los departamentos de Redes y viralidad y de Bots | `src/lib/oficina/empresa/cargos.ts` | Implementado y probado |
| Modelos: Opus alto (32 que deciden), Sonnet medio (134 especialistas), Flash/Haiku bajo (35 de la Oficina) | `cargos.ts` | Probado: el peor caso usa USD 26,99 de Claude y USD 1,51 de Gemini por mes (≤ 90 % de los topes 30 y 5) |
| Turnos: el Director despierta por clientes esperados y rubro; el resto duerme | `asignarTurnos` en `cargos.ts` | Implementado y probado; falta enchufarlo al latido |
| Comité de auditoría: calidad, riesgo y marca, 2 de 3, suplente, 2 correcciones y archivo | `auditoria.ts`, `auditoria-servidor.ts`, turno en `servidor.ts` | Implementado y probado (puro); el voto real corre con Claude del panel cuando la 0712 esté aplicada |
| Puerta de ejecución (comité + arnés + interruptor) | `manos.ts` → `decidirEjecucion` / `exigirPuerta` | Implementado y probado |
| Manos: informe (lista), campañas y recontacto (existen en `src/lib/cerebro/manos/`), plantillas, redes, bot y código (enganches) | `MANOS` en `manos.ts` | Enganches: quedan «Aprobada por auditoría» hasta que su mano se conecte |
| Estados «En auditoría», «Aprobada por auditoría», «Ejecutada», «Deshecha» | `manos.ts`, `reglas.ts`, `edificio-datos.ts`, `torre.ts`, `tipos.ts` | Implementado |
| «Informe para el dueño» de solo lectura, con Deshacer | `torre-oficina.tsx`, `informe-empresa.tsx`, `POST /api/oficina/empresa/deshacer` | Implementado; Deshacer necesita la 0712 |
| Tablero de plata y competencia | `resultados.ts`, `ranking.ts`, `resultados-servidor.ts`, `GET /api/oficina/empresa/resultados` | Implementado y probado (puro) |
| Bug del cajón al abrir una tarjeta | `torre-oficina.tsx`, `cajonInforme` en `panel.ts` | Arreglado con prueba |
| Migración | `supabase/migrations/0712_empresa_autonoma.sql` | Aplicada en producción el 12/12 (comprobado en la base el 20/12) |

## Las puertas del arnés (12/12: «MUY IMPORTANTE EL ARNES… SINO ES TODO DECORACION»)

Toda acción que aprueba el comité y sale hacia afuera pasa por estas puertas, en este orden, **en el momento de ejecutar**. No hay otro camino: las manos corren solo después de `exigirPuerta`, y una prueba recorre cada acción ejecutable y falla si alguna no llama al arnés.

1. **Lo solo del dueño** (`ACCIONES_SOLO_DUENO` en `salidas.ts`): gastar fuera de tope, publicidad paga, borrar, tocar bio o botón, claves. Nunca se ejecuta, ni siquiera llega al arnés. Lo desconocido cuenta como del dueño.
2. **Mano existente** (`ACCIONES_EJECUTABLES` en `manos.ts`): sin mano, se archiva con motivo.
3. **Comité a favor** (`resolverAuditoria`): 2 de 3, sin votos de quien produjo.
4. **Arnés** (`evaluarAccion` en `arnes.ts`), con la acción puesta por la puerta (nadie la cambia):
   - interruptor maestro: autonomía del rubro encendida (o del panel, para código) y sin pausa general;
   - rubros separados; línea sana (solo el rojo frena), tope de 100 mensajes por perfil y por día (19/12), el 131049 solo como dato con reintento a los 4 días (19/12) y aviso de bajas, personas protegidas y grupo de control del 10 % (envíos);
   - plantillas aprobadas y como mucho 2 por día; redes: 2 publicaciones por día en CADA red conectada de la marca (no en una red que no esté conectada); reels solo con el «sí» del auditor de marca y del de riesgo y las reglas del dueño (`problemaDeReel`: personajes animados, sin caras reales ni carteles, voz rioplatense, gancho al segundo 1, sin cifras inventadas); el bot solo si ganó la evaluación;
   - código: nunca rutas protegidas (incluye `auditoria.ts`, `manos.ts`, `cargos.ts` y sus pruebas), los 5 controles en verde (tipos, lint, pruebas, build, revisión) y respaldo `respaldo/main-…` guardado antes.
5. **Mano conectada**: si es un enganche, queda «Aprobada por auditoría» sin ejecutarse.
6. **Deshacer**: cada ejecución guarda su plan (`planDeshacer`, solo ids); la base exige que lo ejecutado tenga plan y, si salió hacia afuera, el «sí» del arnés guardado (restricciones de la 0712).

La única acción ejecutable que no sale hacia afuera es `entregar_informe` (el informe mismo).

## Departamentos nuevos (12/12)

- **Redes y viralidad** (sala `viralidad`): «LA IDEA ES QUE TENGAN UN DEPARTAMENTO SOLO PARA REDES Y PRUEBEN TODO PARA HACERNOS VIRALES». Director (Opus), auditor de reels y viralidad (Opus, reporta al presidente del comité), investigador de tendencias, jefe de experimentos (formato, gancho, horario, red; una variable por vez), analista de Metricool, aprendizaje (sube lo que funciona, baja lo que no) y, por marca (VITA primero, con experimentos propios): jefe de viralidad, ganchos, guionista de reels, diseño de piezas y carruseles y productor de reels. Reglas del dueño en el arnés; no toca bio ni botón; ningún generador pago sin autorización. La mano de redes (`src/lib/cerebro/manos/redes.ts` y `redes-servidor.ts`) ya no excluye los reels: los programa solo con su ejecución `publicar_en_redes` «Aprobada por auditoría» (columna `pieza_id` y `chequeo_reel` de la 0712) y el «sí» de marca y riesgo; el cupo es por red.
- **Bots** (sala `bots`): «ARMAR UN DEPARTAMENTO ESPECIFICO PARA EL ENTRENAMIENTO Y ABORDAJE DE LOS BOTS». Gerente de bots, auditor de bots (Opus, independiente), jefe de entrenamiento, abordaje por rubro (primer mensaje, preguntas, cierre y derivación), evaluador con casos del laboratorio, analista de chats perdidos, probador y versionado. Proponen versiones candidatas; la mano del bot (`src/lib/cerebro/manos/bot-servidor.ts`) las activa solo si ganan. La pantalla y el motor del laboratorio son de otro equipo.

## Ecosistema y competencia (12/12: «que se peleen por cerrar ventas y mejorar la empresa»)

- Ranking por agente y por equipo (`armarRanking` en `ranking.ts`): captados y ventas de más frente al grupo de control y mejoras aprobadas por el comité que movieron resultados. Puntos = captados + 3 × ventas + mejoras que movieron. Sin medición: «sin medir» y sin puesto.
- El Director premia y castiga con turnos (`cuposPorRendimiento`): el tercio de arriba dobla su cupo, los medidos en 0 lo bajan a la mitad, los «sin medir» quedan igual; los premios se recortan hasta que el plan entre en los topes.
- Lectura para la escena 3D: `leerRanking()` (servidor) y `GET /api/oficina/empresa/resultados` (`ranking.agentes`, `ranking.equipos`, `etiquetaRanking`).

## Lo que falta

- Aplicar la 0712 (con el OK del dueño) para que corran el comité, las ejecuciones, Deshacer y el ranking.
- Conectar las manos de plantillas, redes y bot (otro equipo) y la de código (agente del panel), cada una llamando a `exigirPuerta` con el contexto del arnés armado en el momento.
- Guardar el resultado contra el control en `oficina_empresa_ejecuciones.resultado` (hoy nadie lo escribe: todo dice «sin medir»).
- Enchufar `asignarTurnos` y `cuposPorRendimiento` al latido del Director (hoy son funciones puras probadas).
- Los votos usan el modelo de Claude configurado en el panel, no Opus fijo.
- La Bandeja para Claude (`src/components/claude`, de otro equipo) todavía muestra los informes de la empresa como pendientes; el PATCH ya rechaza aprobarlos.
