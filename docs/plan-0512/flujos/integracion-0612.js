export const meta = {
  name: 'integracion-0612',
  description: 'Integración del plan del panel (06/12): fusión de 7 paquetes, arreglos de revisión, menús+tutorial+diseño y Dirección',
  phases: [
    { title: 'Construir', detail: 'un escritorio por paquete, en copia propia' },
    { title: 'Revisar', detail: 'Ingeniería revisa cada paquete y se corrige' },
    { title: 'Integrar', detail: 'fusión en orden, pruebas y build' },
    { title: 'Capa final', detail: 'menús, Ctrl+K, tutorial, diseño y entrada 3D' },
    { title: 'Dirección', detail: 'abogado del diablo sobre todo lo integrado' },
  ],
}

const BASE = args.base
const REPO = '/home/user/LEGAL-CRM'
const COMUN = `
CONTEXTO FIJO (leelo entero antes de tocar nada):
- Repo del panel: ${REPO} (Next.js 15.5 + Supabase + Meta). Leé primero ORDENES.md, cerebro/DUENO.md, cerebro/00-arranque-para-agentes.md, cerebro/22-plan-panel-2711.md, cerebro/biblioteca/analisis-2026-11-27/critica.md y el/los documentos de análisis de tu área (te los nombro abajo). Hay datos de la auditoría web en docs/oficina/auditoria-web/datos/ (web-*.json, informe-*.md). Mapa del código: cerebro/mapa-codigo/ (graphify explain|path "X" --graph cerebro/mapa-codigo/graph.json) antes de buscar con grep.
- Trabajás en TU copia aislada: si no existe, creala con
  git -C ${REPO} worktree add /home/user/p5/{ID} -b p5/{ID} ${BASE}
  y después: ln -s ${REPO}/node_modules /home/user/p5/{ID}/node_modules. Trabajá SOLO dentro de /home/user/p5/{ID}. Si la copia ya existe, seguí ahí sobre lo que hay.
- Reglas duras: NO git push, NO tocar main ni otras ramas, NO aplicar migraciones a la base real, NO desplegar, NO mandar mensajes a personas, NO tocar campañas, NO usar nada pago. No tocar docs/redes/, .claude/referencias/redes/ ni src/app/redes/**. Nada importante se borra: se archiva (rutas viejas quedan redirigidas, componentes retirados pasan a src/archivo/ o quedan sin enlace con comentario de motivo). Rubros separados siempre (Jurídico, Coberturas, Autos 0 km, Marketing): nada de un perfil se ve desde otro, y el servidor lo comprueba. Nunca «Agencia Kocos» ni «ORVIAN». Sin claves ni datos de prospectos en código, pruebas o documentos.
- Convenciones: textos de interfaz en español rioplatense con voseo, cortos y claros. Reglas de negocio en funciones puras de src/lib/ con pruebas unitarias en tests/unitarias/. Toda ruta privada llama a requireSession y comprueba rubro/relaciones. Migraciones nuevas en supabase/migrations/ con el número que te asigno, repetibles (if not exists), con RLS, sin permisos para anon y sin borrados.
- Accesibilidad obligatoria en todo lo visible: semántica correcta, foco visible, todo usable con teclado, etiquetas para lector de pantalla, contraste AA en modo oscuro y claro, respetar prefers-reduced-motion. Simple y entendible: el dueño no es técnico en el uso; cada pantalla dice qué es y qué hacer. Nada decorativo que no funcione. Panel clásico oscuro, tonos profundos, SIN colores pastel; retoque, no rediseño drástico; NO tocar las animaciones de Cerebro y Oficina salvo que tu paquete lo diga.
- Verificación antes de terminar (en tu copia): npm run typecheck && npx tsc -p tests/tsconfig.json --noEmit ; npm run lint ; npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts (la prueba A29/Search Console falla de a ratos desde antes: ignorala). No corras npm run build (se corre al integrar). Todo tiene que pasar.
- Commits chicos y descriptivos en español en tu rama p5/{ID}, cada uno terminando con:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
- Al final escribí docs/plan-0512/{ID}.md con: qué incluye (por pantalla, mostrando el menú donde cambia, antes y después), qué se probó y qué no, migraciones (cómo aplicar y revertir), riesgos. Usá las skills del repo que sirvan (kocos-crm-reglas-de-captacion, kocos-crm-diseno-y-accesibilidad, kocos-crm-pruebas-de-aceptacion, vercel-react-best-practices, supabase-postgres-best-practices, web-design-guidelines) y cualquier otra que ayude.
`

const PAQ = [
  { id: 'chats', rol: 'Escritorio Ingeniería · Desarrollador (Chats y ficha)', mig: '0660-0664', docs: 'chats.md', tarea: `
A8 + parte de B3 del plan. 1) Botón «Reabrir con plantilla» en el chat y en la ficha cuando la ventana de 24 h de Meta está cerrada: elegir plantilla aprobada del rubro, vista previa con las variables completas, confirmación, envío por la API oficial con la línea del rubro; sin tope (decisión del dueño), con aviso claro de la ventana cerrada. Reutilizá el envío de plantillas existente (buscá en src/lib/ cómo salen las plantillas de campañas/recontacto). 2) «Qué sigue» deja de mandar a responder cuando la ventana está cerrada (propone reabrir). 3) La ficha muestra TODAS las columnas del Excel importado (datos extra de la base cargada) sin ocultar nada, ordenadas y legibles. 4) El bot recibe esas columnas en su contexto (solo las del contacto, del mismo rubro) para «sumar a información». 5) El chat se usa bien a 1024 px de ancho y en el celular (hoy se lee por una ventana de 173 px). Pruebas unitarias para las reglas puras (ventana cerrada, armado de variables, columnas del Excel al bot).` },
  { id: 'plantillas', rol: 'Escritorio Bots y captación · Ingeniero de prompts (Plantillas y línea única)', mig: '0665-0669', docs: 'chats.md (puntos 2, 5, 6) y bots.md (punto 8)', tarea: `
A4 del plan. 1) Asignación manual de plantillas a la vista por rubro, ordenada por uso (primer mensaje, seguimiento, recontacto, reapertura), mostrando cuál sale hoy y permitiendo cambiarla a mano. 2) Penal se une a Civil: una sola línea y un solo bot de Jurídico (el de Civil). Migración 0665+ que archiva Penal (líneas, agente, plantillas propias) con motivo, sin borrar, y reasigna lo vivo a Civil; repetible. El código deja de ofrecer Penal como subárea separada donde corresponde (que no rompa conversaciones ni contactos viejos marcados Penal: se ven dentro de Jurídico). 3) La plantilla aprobada de Autos que promete «financiación y entrega rápida» queda marcada para revisión (no la borres; avisá en la interfaz). Pruebas de las reglas puras.` },
  { id: 'captados', rol: 'Escritorio Análisis · Analista de datos (Captados)', mig: '0670-0674', docs: 'captados.md', tarea: `
A6 del plan. Regla del dueño: captado es quien pidió o aceptó la llamada o que lo contacte una persona (abogado, asesor, concesionaria o Kocos). En Marketing, pedir presupuesto es «Interesado», no captado. 1) La herramienta del bot que marca captado exige una prueba: la cita textual del mensaje del prospecto que lo demuestra, validada por una función pura (si no hay prueba válida, no capta y sigue la conversación intentando la llamada). Ajustá el texto de instrucciones del bot de cada rubro en consecuencia, sin mezclar rubros. 2) Lista única de captados dentro de Contactos por rubro, ordenada por fecha de captación (más nuevo arriba, arreglá el desorden actual), con la prueba a la vista y el estado de la llamada. 3) Los captados actuales NO se reclasifican solos: dejá una vista «Revisar captados viejos» con botón por fila para que el dueño decida (pasar a Interesado / confirmar) y «Deshacer», guardando historial, sin borrar. 4) Marketing: estado «Interesado» separado y visible. Pruebas unitarias de la validación de prueba con frases que sí y que no cuentan por rubro.` },
  { id: 'bots', rol: 'Escritorio Bots y captación · Evaluador de bots (Bots por rubro y entrenamiento)', mig: '0675-0679', docs: 'bots.md y docs/oficina/2026-11-27-auditoria-laboratorio.md', tarea: `
A5 del plan + pedido del 05/12. 1) Cada rubro ve y toca solo sus bots: rutas y selectores filtrados, comprobación de rubro en el servidor en cada acción por id. 2) Biblioteca y Comparar agentes pasan a pestañas dentro de «Bot IA» y hacen algo real: asignar una versión al bot del rubro; comparar dos versiones con las mismas preguntas (usá el simulador existente, que nunca escribe datos reales) y mostrar resultado claro. Las rutas viejas quedan redirigidas. 3) El Laboratorio general se reparte por perfil y muestra cifras reales (no texto fijo); «Calidad del rol» no marca incompletos roles en uso. 4) Entrenamiento que aprende solo: cada semana arma casos de evaluación a partir de conversaciones reales del rubro ANONIMIZADAS (sin nombres, teléfonos ni datos), los corre contra la versión actual y deja una propuesta de mejora en la Bandeja/pedidos de mejora para aprobar; nunca cambia el bot sin aprobación. Usá el cron/schedules que ya tenga el proyecto (buscá vercel.json y src/app/api/cron). Pruebas de las reglas puras (anonimización, filtro por rubro).` },
  { id: 'cifras', rol: 'Escritorio Análisis · Analista de datos (Cifras únicas, velocidad, Hoy y recordatorios)', mig: '0680-0684', docs: 'velocidad.md, captados.md (puntos 6-8) y navegacion.md', tarea: `
A7 + B2 del plan. 1) Una sola fuente de cifras (módulo en src/lib/ que calcula «esperan respuesta», captados, interesados, fallas de campaña, etc. por rubro) usada por Resumen, Hoy, Salud, Chats y Activos, así dejan de contradecirse; «Responder a N personas» abre una lista con exactamente N. El cartel «Campaña con fallas · X no salieron» cuenta solo las de esa campaña. Autos no dice «Todo contestado» si hay gente esperando. 2) Velocidad: Hoy, Salud, /perfiles y /oportunidades por debajo de 3 s (lecturas en paralelo, caché corto, consultas con columnas justas e índices si hacen falta en migración 0680+). Medilo con un script o prueba simple y dejá las cifras antes/después en el documento. 3) Hoy compacto: «Para decidir» arriba con sus botones que funcionan (los que hoy solo recargan se corrigen), cada cifra una sola vez con enlace a su lista, avisos fijos en una línea. 4) Recordatorios por contacto (migración): crear desde la ficha o el chat («recordame llamar el martes 10 h»), se ven en Hoy en su día, se marcan hechos o se posponen; por rubro. 5) El rubro activo no se cambia solo (ni a Jurídico ni por pasar por /perfiles). Pruebas unitarias de las cifras y recordatorios.` },
  { id: 'jarvis', rol: 'Escritorio Asistente personal · Jarvis', mig: '0685-0689', docs: 'jarvis.md', tarea: `
A2 + B3 + pedido del 05/12. 1) Un solo Jarvis con dos alcances (este perfil / los cuatro perfiles) claramente elegibles. 2) Responde CUALQUIER pregunta: del panel con los datos y la memoria del cerebro filtrada por rubro, y también preguntas generales (conocimiento general del modelo; si la respuesta necesita datos actuales de internet, decilo; usá la búsqueda de Google de Gemini solo si el proyecto ya la tiene habilitada y dentro del tope de USD 30 compartido, revisá src/lib para el control de gasto). 3) Adjuntar Excel, imágenes y PDF a la conversación (los lee, sin guardarlos en el repo). 4) Proponer «reabrir con plantilla» a un contacto y siempre preguntar antes de enviar. 5) Cambios de código: Jarvis puede proponer un cambio (qué, por qué, archivos) que queda en la Bandeja para Claude como pedido de código con estado «espera tu permiso»; solo cuando el dueño aprieta «Aprobar» pasa a la cola de Claude (la Oficina). Jarvis nunca modifica código él mismo. 6) Se retira el «asistente general» de menús y textos (se archiva, no se borra; su ruta redirige a Jarvis). Pruebas de las reglas puras (alcance, filtro por rubro, estados del pedido de código).` },
  { id: 'cerebro', rol: 'Escritorio Dirección · Estratega (Cerebro y Mapa que funcionen)', mig: '0690-0694', docs: 'cerebro.md y oficina.md', tarea: `
A3 + pedido del 05/12. La animación del Cerebro no se toca: lo que falta es que funcione. 1) «Preguntale» responde con IA sobre toda la memoria (cerebro/ y lo cargado en la base) y dice de qué archivo o fuente sale. 2) «Enseñale» guarda en la base y se nota al preguntar. 3) «Ordenale» crea la tarea en la Oficina con el alcance elegido y muestra su estado real. 4) Pendientes, recomendaciones y alertas dejan de ser texto fijo del 21-22/11: salen de la base y de reglas vivas; marcar hecho, responder y delegar se guarda. 5) Salud dentro del Cerebro con botones de arreglo que funcionan y que ve líneas de Wasender caídas y seguimientos que no salieron. 6) Mapa con búsqueda que lleva al archivo o pantalla (usá cerebro/mapa-codigo/graph.json y cerebro/mapa-cerebro/graph.json: generá en el build o en una ruta un índice liviano para buscar). 7) Aprende solo: informe semanal del panel (velocidad, bots, captados por rubro en números agregados, sin datos personales) que se suma a la memoria sin pisar, por cron. 8) Texto encimado corregido. Pruebas de las reglas puras.` },
]

const CAPA = [
  { id: 'menus', rol: 'Escritorio Diseño y animación · Diseñador de interfaz + Accesibilidad (Menús, Ctrl+K y modo tutorial)', mig: '0695-0697', docs: 'navegacion.md', tarea: `
B1 del plan + pedido del 05/12. Sos el ÚNICO que toca los menús (src/lib/menu.ts, menu-mas.tsx o equivalentes). 1) Menús por perfil simples: quedan Jarvis y Bandeja como asistentes; Bot IA con pestañas Biblioteca y Comparar (ya hechas por otro paquete; enlazalas); pantallas huérfanas de Marketing enlazadas o archivadas con motivo. 2) Búsqueda Ctrl+K (y Cmd+K) por perfil: contactos, chats, campañas, pantallas y acciones del rubro activo; resultados filtrados en el servidor por rubro; accesible (role=dialog, combobox/listbox, flechas, Enter, Escape, foco que vuelve). 3) MODO TUTORIAL que se prende y apaga (interruptor visible en el menú de usuario/ayuda, recordado por navegador): recorrido paso a paso por pantalla (Hoy, Chats, Ficha, Captados, Campañas, Bot IA, Oficina, Cerebro, Mapa, Jarvis, Bandeja) que señala el elemento real, explica en 1-2 frases y tiene Anterior/Siguiente/Saltar; usable con teclado y lector de pantalla, respeta reduced-motion, no bloquea el uso. Los textos en un archivo de datos (src/lib/tutorial/pasos.ts) fácil de editar. Pruebas de las reglas puras (búsqueda, filtro por rubro, pasos).` },
  { id: 'diseno', rol: 'Escritorio Diseño y animación · Investigador de diseño + Diseñador de interfaz (Retoque visual y entrada 3D)', mig: 'ninguna', docs: 'diseno-auditoria.md y diseno-direccion.md, y cerebro/23-* (dossier de gustos) si existe', tarea: `
C del plan. Retoque, no rediseño: mismo panel, mismos bloques y animaciones. 1) Cajas sin pastel (lila, rosa, menta, arena, celeste fuera): tonos profundos con letra clara y anillo dorado, usando tokens CSS existentes; modo claro también corregido (Seguimiento en oscuro con letra clara sobre fondo claro hoy falla). 2) Tarjetas de perfiles: bordes, logos al tamaño correcto (están en public/ o en .claude/referencias/redes: solo leer), color de marca bien leído. 3) Tipografía: de cinco familias a las dos de siempre, bien cargadas con next/font. 4) Contrastes AA que hoy fallan. 5) Entrada 3D en lugar de la lámpara: liviana (CSS 3D o la librería 3D que el proyecto ya tenga; nada nuevo pesado), máximo 2 s, se puede saltar con clic o tecla, se muestra una vez por sesión, con prefers-reduced-motion queda un fundido simple; la lámpara se archiva. No toques animaciones de Cerebro y Oficina. Sacá capturas antes/después con Playwright en local (npm run dev en tu copia con un puerto libre; si pide sesión, capturá las pantallas públicas y describí el resto) y dejalas en docs/plan-0512/capturas/.` },
]

const RES = { type: 'object', properties: {
  id: { type: 'string' }, rama: { type: 'string' }, commit: { type: 'string' },
  resumen: { type: 'string' }, migraciones: { type: 'array', items: { type: 'string' } },
  pruebas: { type: 'string' }, pendientes: { type: 'array', items: { type: 'string' } },
  ok: { type: 'boolean' } }, required: ['id', 'rama', 'commit', 'resumen', 'pruebas', 'ok'] }
const REV = { type: 'object', properties: {
  veredicto: { type: 'string', enum: ['integrar', 'corregir', 'no_integrar'] },
  hallazgos: { type: 'array', items: { type: 'object', properties: { gravedad: { type: 'string' }, archivo: { type: 'string' }, problema: { type: 'string' }, arreglo: { type: 'string' } }, required: ['gravedad', 'problema', 'arreglo'] } } },
  required: ['veredicto', 'hallazgos'] }

const construir = (p, extra = '') => agent(
  `Sos el ${p.rol} de la Oficina del panel. Tu paquete: «${p.id}». Documentos de análisis de tu área: cerebro/biblioteca/analisis-2026-11-27/${p.docs}. Migraciones: si necesitás, usá los números ${p.mig}.\n${COMUN.replaceAll('{ID}', p.id)}\nTAREA:${p.tarea}\n${extra}\nDevolvé el resultado estructurado (rama p5/${p.id}, último commit, resumen corto en rioplatense, migraciones creadas, qué pruebas pasaron, pendientes honestos, ok=true solo si todo verifica).`,
  { label: `construir:${p.id}`, phase: 'Construir', schema: RES })

const revisar = (p, r) => agent(
  `Sos el Escritorio Ingeniería · Revisor de código + Seguridad + Pruebas de la Oficina del panel. Revisá a fondo el paquete «${p.id}» en /home/user/p5/${p.id} (rama p5/${p.id}; diff: git -C /home/user/p5/${p.id} diff ${p.base ?? BASE}...HEAD). Lo que pedía: ${p.tarea}\nLo que dice que hizo: ${JSON.stringify(r)}\nBuscá: errores reales, rubros mezclados o rutas sin requireSession/comprobación de rubro, cosas que no funcionan o son decorativas, faltas de accesibilidad (teclado, foco, lector, contraste, reduced-motion), textos no rioplatenses o confusos, migraciones no repetibles o con borrados, riesgo para campañas o envíos reales, datos personales en código o pruebas, partes del pedido que faltan. Corré typecheck y pruebas para confirmar. NO modifiques archivos. Veredicto: integrar / corregir / no_integrar, con hallazgos concretos (archivo y arreglo).`,
  { label: `revisar:${p.id}`, phase: 'Revisar', schema: REV, agentType: 'pr-review-toolkit:code-reviewer', effort: 'high' })

const corregir = (p, rev) => agent(
  `Sos el ${p.rol}. Volvé a tu copia /home/user/p5/${p.id} (rama p5/${p.id}) y corregí TODOS estos hallazgos de la revisión de Ingeniería: ${JSON.stringify(rev.hallazgos)}.\n${COMUN.replaceAll('{ID}', p.id)}\nVerificá todo de nuevo, commiteá y devolvé el resultado estructurado.`,
  { label: `corregir:${p.id}`, phase: 'Revisar', schema: RES })

const ciclo = async (p) => {
  let r = await construir(p)
  if (!r) return { id: p.id, ok: false, motivo: 'el agente no terminó' }
  let rev = await revisar(p, r)
  if (rev && rev.veredicto !== 'integrar' && rev.hallazgos.length) {
    const r2 = await corregir(p, rev)
    if (r2) r = r2
    const rev2 = await revisar(p, r)
    if (rev2) rev = rev2
  }
  return { ...r, revision: rev }
}

const H = '/home/user/p5/hallazgos-0612.json'
const ORDEN = Array.isArray(args.ramas) ? args.ramas : ['p5/chats-arreglos', 'p5/plantillas-arreglos', 'p5/cifras', 'p5/jarvis', 'p5/captados', 'p5/cerebro', 'p5/bots']
phase('Integrar')
const int1 = await agent(
  `Sos el Escritorio Ingeniería · Integrador de la Oficina del panel. Integrá en una copia /home/user/p5/integracion (si no existe: git -C ${REPO} worktree add /home/user/p5/integracion -b p5/integracion ${BASE}; ln -s ${REPO}/node_modules /home/user/p5/integracion/node_modules; si existe, seguí sobre lo que hay) las ramas locales, de a una y en este orden: ${ORDEN.join(', ')}. Estado de cada una y hallazgos pendientes de su última revisión: ${H} (leelo). Integrá todas las que tengan trabajo verificado (typecheck y pruebas pasan en su copia /home/user/p5/<id>); si una rama tiene cambios sin commitear o no compila, NO la integres y explicá por qué. Resolvé conflictos respetando lo que buscaba cada paquete (cifras manda en cifras; jarvis en Jarvis; plantillas-arreglos en la línea única de Jurídico). Si dos migraciones chocan de número, renumerá sin perder ninguna. Después de cada fusión: npm run typecheck && npx tsc -p tests/tsconfig.json --noEmit y pruebas unitarias (npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts; la A29/Search Console es inestable de antes). Al final npm run lint y npm run build: todo tiene que pasar. Commiteá en p5/integracion (Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>). NO push, NO main, NO base real, NO mensajes a personas. Escribí docs/plan-0512/INTEGRACION-a.md: qué entró, qué no y por qué, y la lista de migraciones en orden de aplicación. Devolvé el resultado estructurado (id='integracion-a').`,
  { label: 'integrar:a', phase: 'Integrar', schema: RES, effort: 'high' })

const arreglar = (g, ramas) => agent(
  `Sos el Escritorio Ingeniería · Desarrollador + Seguridad de la Oficina del panel. En /home/user/p5/integracion (rama p5/integracion, ya integrada) resolvé los hallazgos pendientes de las revisiones de Ingeniería de ${ramas.join(', ')}, que están en ${H} (claves con esos nombres). Hacé TODOS los de gravedad alta, importante y media; los bajos y nits si son chicos y seguros; listá el resto en pendientes. Verificá primero si la integración ya resolvió alguno. Prioridades: nada de datos personales a la vista ni enviados a Gemini (planillas: solo encabezados y celdas enmascaradas), rubros separados (Penal no se ofrece más como línea aparte de Jurídico), cifras iguales en Hoy y Jarvis, envíos reales siempre con confirmación, nada que cuente null como cero.\n${COMUN.replaceAll('{ID}', 'integracion')}\nNo reescribas docs/plan-0512/<paquete>.md enteros: sumá una sección «Arreglos de la integración (06/12)». Corré typecheck, pruebas y lint${g === 'b' ? ' y npm run build' : ''}. Commiteá. NO push. Devolvé el resultado estructurado (id='arreglos-${g}').`,
  { label: `arreglos:${g}`, phase: 'Integrar', schema: RES, effort: 'high' })
const URG = `
URGENTES DE PRODUCCIÓN (diagnóstico del 10/12 sobre la base y los registros de Vercel; el dueño: «hay muchos errores: envío de mensajes de VITA, lentitud, oficina explotada, no funciona la oficina»). Verificá primero si la integración ya resolvió algo. Arreglá en /home/user/p5/integracion:
1) OFICINA: leerOficina() en src/lib/oficina/servidor.ts trae la columna «arena» (50 respuestas por tarea, 3,5 MB en total) en la lista que se consulta cada 8 s → statement timeout (57014) y pool agotado, que además vuelve lenta /cerebro y /perfiles. La lista NO debe traer «arena» ni «resultado_gemini» completos: solo un resumen liviano (arena_candidatos, y un booleano/longitud si hace falta). El detalle (arena y resultado completos) se carga a pedido al abrir una tarea (ruta /api/oficina/[id] o la que exista, con requireSession). Subí el intervalo de consulta a 20-30 s y que no consulte con la pestaña oculta. La pantalla tiene que seguir mostrando todo lo que mostraba al abrir una tarea.
2) CIFRAS DE PERFILES: la función SQL profile_metrics(p_rubro) se llama ~45 mil veces con 276 ms de promedio y vence a veces. Asegurate de que /perfiles y /api/perfiles/estado la llamen con caché corto (60 s) y no en cada consulta periódica; si la integración de cifras ya lo hizo, confirmalo. Si hace falta, índice en migración nueva (0699, repetible, sin borrados) y explicalo.
3) FRENO POR META 131049: desde el 03/12 Meta rechaza entre 50 y 90 % de los envíos de campañas frías (código 131049 «not delivered to maintain healthy ecosystem engagement», tope de marketing por persona). Las campañas siguen mandando y quemando la base. Agregá en el latido de campañas (src/lib/campaigns.ts y src/lib/envios/) un freno puro con prueba unitaria: si en los últimos 40 intentos de una campaña al menos el 50 % volvió con 131049, la campaña se PAUSA sola con pause_reason claro en rioplatense («Meta está frenando los mensajes de marketing: más de la mitad no se entregó. Probá en 48 h, con otra base o con menos envíos por día»). Los contactos con 131049 no se dan por perdidos: quedan marcados para reintentar (si el esquema tiene un estado o campo apto usalo; si no, que el error 131049 sea reintentable en «Reintentar los que fallaron» sin borrar nada). No mandes nada real ni toques campañas en la base.
4) GEMINI SIN CRÉDITO: desde el 05/12 Gemini responde 402 RESOURCE_EXHAUSTED «prepayment credits are depleted». El bot ya deriva a una persona (bien). Sumá: detección pura del 402 de crédito agotado, aviso visible y claro en Hoy y en Salud («Gemini se quedó sin crédito prepago: los bots no contestan y los chats pasan a una persona. Cargá crédito en Google AI Studio.»), y que la tanda automática de la Oficina, Jarvis (parte) y el rescate de campañas no reintenten en bucle mientras dure (recordá el último 402 por 15 min en memoria o en la base). No uses nada pago.
${COMUN.replaceAll('{ID}', 'integracion')}
Pruebas unitarias de las reglas puras nuevas. Corré typecheck, pruebas y lint. Commiteá. NO push. Escribí docs/plan-0512/URGENTES-1012.md (qué cambió, dónde se ve, qué no se pudo). Devolvé el resultado estructurado (id='urgentes').`
const urg = await agent(`Sos el Escritorio Ingeniería · Desarrollador sénior + Rendimiento de la Oficina del panel.${URG}`, { label: 'urgentes', phase: 'Integrar', schema: RES, effort: 'high' })
const arr1 = await arreglar('a', ['p5/cifras', 'p5/jarvis', 'p5/chats-arreglos'])
const arr2 = await arreglar('b', ['p5/cerebro', 'p5/plantillas-arreglos', 'p5/bots', 'p5/captados'])
const listos1 = [int1, urg, arr1, arr2].filter(Boolean)

phase('Capa final')
const BASE2 = 'p5/integracion'
const CAPA2 = CAPA.map(p => ({ ...p, base: BASE2 }))
const construirSobre = (p) => agent(
  `Sos el ${p.rol} de la Oficina del panel. Tu paquete: «${p.id}». IMPORTANTE: tu copia sale de la rama ya integrada: git -C ${REPO} worktree add /home/user/p5/${p.id} -b p5/${p.id} ${BASE2} (si existe, seguí ahí); ln -s ${REPO}/node_modules /home/user/p5/${p.id}/node_modules. Documentos: cerebro/biblioteca/analisis-2026-11-27/${p.docs}. Migraciones: ${p.mig}.\n${COMUN.replaceAll('{ID}', p.id).replace(`git -C ${REPO} worktree add /home/user/p5/${p.id} -b p5/${p.id} ${BASE}`, '(ver arriba)')}\nTAREA:${p.tarea}\nDevolvé el resultado estructurado.`,
  { label: `construir:${p.id}`, phase: 'Capa final', schema: RES })
const cicloCapa = async (p) => {
  let r = await construirSobre(p)
  if (!r) return null
  let rev = await revisar({ ...p }, r)
  if (rev && rev.veredicto !== 'integrar' && rev.hallazgos.length) {
    const r2 = await corregir(p, rev); if (r2) r = r2
    const rev2 = await revisar(p, r); if (rev2) rev = rev2
  }
  return { ...r, revision: rev }
}
const res2 = (await parallel(CAPA2.map(p => () => cicloCapa(p)))).filter(Boolean)
const int2 = await agent(
  `Sos el Escritorio Ingeniería · Integrador. En /home/user/p5/integracion (rama p5/integracion) fusioná, en orden, p5/menus y después p5/diseno (no integres lo que tenga veredicto no_integrar: ${JSON.stringify(res2.map(r => ({ id: r.id, v: r.revision?.veredicto })))}). Resolvé conflictos, corré typecheck, pruebas unitarias, lint y npm run build. Commit con Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>. NO push. Actualizá docs/plan-0512/INTEGRACION-b.md. Devolvé el resultado estructurado (id='integracion-b').`,
  { label: 'integrar:b', phase: 'Integrar', schema: RES })

phase('Dirección')
const DIR = { type: 'object', properties: { bloqueantes: { type: 'array', items: { type: 'object', properties: { problema: { type: 'string' }, archivo: { type: 'string' }, arreglo: { type: 'string' } }, required: ['problema', 'arreglo'] } }, faltantes_del_pedido: { type: 'array', items: { type: 'string' } }, resumen: { type: 'string' } }, required: ['bloqueantes', 'faltantes_del_pedido', 'resumen'] }
const lentes = [
  ['Abogado del diablo (Dirección)', 'Intentá demostrar que esto NO cumple el pedido del dueño: compará cada punto del pedido (cerebro/22-plan-panel-2711.md, ORDENES.md línea 16 y el mensaje de cerebro/conversaciones/2026-12-05.md 20:40) contra lo integrado; marcá lo que falta, lo decorativo que no funciona y lo confuso de usar.'],
  ['Seguridad y rubros (Ingeniería)', 'Buscá rutas o acciones sin requireSession, sin comprobación de rubro, datos de un perfil visibles desde otro, envíos reales que puedan salir sin confirmación, migraciones no repetibles o con borrados, riesgos para campañas, claves o datos personales.'],
  ['Accesibilidad y claridad (Diseño)', 'Revisá teclado, foco, lector de pantalla, contraste AA, reduced-motion, modo tutorial, Ctrl+K, y que los textos sean simples, en rioplatense y entendibles para alguien no técnico.'],
]
const dir = (await parallel(lentes.map(([n, l]) => () => agent(
  `Sos el Escritorio ${n} de la Oficina del panel. Revisá la rama integrada en /home/user/p5/integracion (diff contra ${BASE}). ${l} No modifiques archivos. Devolvé bloqueantes concretos (con archivo y arreglo) y faltantes del pedido.`,
  { label: `direccion:${n.split(' ')[0]}`, phase: 'Dirección', schema: DIR, effort: 'high' })))).filter(Boolean)
const bloq = dir.flatMap(d => d.bloqueantes)
let arreglo = null
if (bloq.length) {
  arreglo = await agent(
    `Sos el Escritorio Ingeniería · Desarrollador. En /home/user/p5/integracion (rama p5/integracion) arreglá estos bloqueantes de la revisión de Dirección: ${JSON.stringify(bloq)}. Faltantes señalados (hacé los que sean chicos y seguros; listá el resto): ${JSON.stringify(dir.flatMap(d => d.faltantes_del_pedido))}.\n${COMUN.replaceAll('{ID}', 'integracion')}\nCorré typecheck, pruebas, lint y npm run build. Commit. NO push. Devolvé el resultado estructurado.`,
    { label: 'direccion:arreglos', phase: 'Dirección', schema: RES })
}
return { integracion_a: listos1, capa: res2, integracion_b: int2, direccion: dir, arreglos: arreglo }
