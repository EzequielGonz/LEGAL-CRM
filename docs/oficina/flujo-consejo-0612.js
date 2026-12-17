export const meta = {
  name: 'consejo-arena-0612',
  description: 'Consejo de 20 roles (económico): un agente por arena lee todas las versiones y simula a los 20 roles; escéptico por tanda',
  phases: [
    { title: 'Consejo', detail: 'un agente por arena, 20 roles simulados + votos de Gemini' },
    { title: 'Escéptico', detail: 'control de reglas y verdad sobre lo guardado' },
  ],
}

const R = '/home/user/LEGAL-CRM'
const PROY = 'enhgkeqiqcuwafsedaza'
const ids = Array.isArray(args?.ids) ? args.ids : [args?.id].filter(Boolean)

const ROLES = [
  ['Dirección · Director', 'qué deja más plata y qué decide el dueño hoy'],
  ['Dirección · Estratega', 'coherencia con el plan del 27/11, prioridades (1 VITA, 2 Marketing, 3 Coberturas y Autos) y orden de ejecución'],
  ['Dirección · Abogado del diablo', 'buscar por qué la versión ganadora está mal o es genérica'],
  ['Análisis · Analista de datos', 'cifras con respaldo, qué se mide y cómo, nada inventado'],
  ['Análisis · Analista de redes', 'qué funciona en redes de cada marca y qué no'],
  ['Análisis · Analista de medios (Meta Ads)', 'impacto en publicidad, píxel, conversiones y reglas de Meta'],
  ['Redes y contenido · Community manager', 'tono, cercanía y respuesta de la comunidad'],
  ['Redes y contenido · Redactor publicitario', 'ganchos, claridad y llamado a la acción'],
  ['Redes y contenido · Director creativo', 'que no sea genérico ni «hecho por IA», que tenga alma'],
  ['Diseño y animación · Investigador de diseño', 'qué hacen los mejores y qué gusta al dueño (panel clásico oscuro, sin pasteles)'],
  ['Diseño y animación · Diseñador de interfaz', 'simpleza, orden y que cada cosa sirva'],
  ['Diseño y animación · Accesibilidad', 'teclado, lector de pantalla, contraste, reducir movimiento, lenguaje simple'],
  ['SEO y landings · Especialista SEO', 'búsqueda, intención de contratar, schema'],
  ['SEO y landings · Conversión (CRO)', 'que más gente escriba por WhatsApp'],
  ['Bots y captación · Ingeniero de prompts', 'instrucciones precisas para los bots'],
  ['Bots y captación · Evaluador de bots', 'captado con prueba, objeciones, errores del bot'],
  ['Bots y captación · Vendedor (closer)', 'que lleve a pedir o aceptar la llamada'],
  ['Ingeniería · Revisor de código', 'factibilidad en el panel actual (Next.js + Supabase + Meta) y costo de hacerlo'],
  ['Ingeniería · Seguridad', 'rubros separados, datos personales, claves, envíos sin confirmación'],
  ['Asistente personal · Jarvis (la voz del dueño)', 'lo que el dueño aprobó y rechazó antes (cerebro/DUENO.md): que lo entienda sin explicar'],
]

const REGLAS = `Leé antes ${R}/ORDENES.md y ${R}/cerebro/DUENO.md (mandan). Reglas: rubros y marcas separados (VITA Abogados, Kocos Marketing, Compara Tu Obra Social, Automotores Kocos; nunca «Agencia Kocos» ni «ORVIAN»); captado = pidió o aceptó la llamada o el contacto de una persona (en Marketing, presupuesto = «Interesado»); sin cifras ni promesas inventadas; sin datos personales; sin caras reales ni carteles en reels; nada pago sin autorización; campañas y publicidad las lanzan los dueños; panel clásico oscuro sin pasteles, retoque y no rediseño. Rioplatense con voseo.`
const LEER = (id) => `Leé la tarea con la herramienta de Supabase (cargala con ToolSearch «select:mcp__Supabase__execute_sql»), proyecto ${PROY}, SOLO LECTURA:
select titulo, pedido, alcance, arena->>'ganadorId' as ganador, arena->>'porque' as porque_del_juez, resultado_gemini, resultado from bandeja_claude where id='${id}';
y las versiones en tandas (son largas): select c->>'id' id, c->>'enfoque' enfoque, c->>'puntaje' puntaje, c->>'texto' texto from bandeja_claude, jsonb_array_elements(arena->'candidatos') c where id='${id}' and c->>'texto' is not null order by (c->>'id') limit 7 offset 0;  y seguí con offset 7, 14, 21, 28, 35, 42… hasta que no vuelva nada (puede haber hasta 50 versiones). Leé TODAS, sin saltear.`


// 06/12: versión económica. Un solo agente por arena lee las 50 versiones UNA vez y simula a los 20 roles
// (antes eran 20 agentes leyendo todo: agotó el límite de uso). Los puntajes del juez de Gemini cuentan como votos.
// Un escéptico por tanda revisa los textos finales ya guardados.
const HECHO = { type: 'object', properties: { id: { type: 'string' }, decision: { type: 'string' }, base: { type: 'string' }, conteo: { type: 'string' }, guardado: { type: 'boolean' }, nota: { type: 'string' } }, required: ['id', 'decision', 'guardado', 'nota'] }
const consejo = (id) => agent(
  `Sos la Oficina del panel reunida en CONSEJO DE 20 ROLES sobre una arena de Gemini. Los 20 roles (cada uno con su mirada): ${ROLES.map(([r, m], i) => `${i + 1}) ${r}: ${m}`).join('; ')}.\n${LEER(id)}\n${REGLAS}\n
PASOS: 1) Leé TODAS las versiones (en tandas con offset hasta que no vuelva nada). 2) Para cada uno de los 20 roles, desde su mirada, elegí su voto (id de versión o «sintesis») con una línea de por qué; no te quedes con el ganador del juez por inercia. 3) Sumá como votos de Gemini los puntajes del juez (columna puntaje) y su ganador. 4) Decidí: si una versión gana clara y sin problemas graves, tomala de base y corregí lo marcado; si no, armá UNA versión final combinando lo mejor (citá de qué versión sale cada parte). Final completa, corta, clara, accionable, rioplatense. 5) Guardá:
 a) acta en ${R}/docs/oficina/consejo-0512/${id}.md (creá la carpeta si falta): título, tabla de los 20 votos (rol · voto · por qué), conteo, votos de Gemini, decisión y base, de dónde sale cada parte, el resultado anterior de Claude si había (nada se borra) y la versión final. Sin datos personales.
 b) en la base (Supabase ${PROY}), UNA sentencia con dollar-quoting $c$...$c$: update bandeja_claude set repaso='corregida', resultado=<versión final>, repaso_nota=<'Consejo de 20 roles (06/12): ' || nota de 3-6 líneas>, repaso_at=now() where id='${id}'; NO toques resultado_gemini, arena, estado ni decision. No hagas ningún otro cambio en la base.
Devolvé el resultado estructurado.`,
  { label: `consejo:${id.slice(0, 8)}`, phase: 'Consejo', schema: HECHO, effort: 'high' })

phase('Consejo')
const hechos = (await parallel(ids.map((id) => () => consejo(id)))).filter(Boolean)
log(`Consejo: ${hechos.map((h) => `${h.id.slice(0, 8)}:${h.decision}${h.guardado ? '' : ' (sin guardar)'}`).join(' · ')}`)

phase('Escéptico')
const ESC = { type: 'object', properties: { revisadas: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, aprobada: { type: 'boolean' }, fallas: { type: 'array', items: { type: 'string' } }, corregida: { type: 'boolean' } }, required: ['id', 'aprobada', 'fallas', 'corregida'] } } }, required: ['revisadas'] }
const esc = hechos.length ? await agent(
  `Sos el Escritorio Dirección · Abogado del diablo (escéptico final) de la Oficina. ${REGLAS}\nRevisá la versión final que el consejo guardó en estas tareas: ${hechos.map((h) => h.id).join(', ')}. Leelas con Supabase (${PROY}): select id, titulo, pedido, resultado from bandeja_claude where id in (...). En cada una buscá: reglas violadas, marcas mezcladas o mal nombradas, cifras o promesas inventadas, datos personales, cosas genéricas o que no responden el pedido, partes imposibles en el panel. Si hay fallas, corregí el texto y guardalo con UNA sentencia por tarea: update bandeja_claude set resultado=$c$<texto corregido>$c$, repaso_nota = repaso_nota || $c$ · Escéptico: <fallas>$c$ where id='<id>'; y sumá una línea «Escéptico» al acta en ${R}/docs/oficina/consejo-0512/<id>.md. No toques nada más.`,
  { label: 'esceptico', phase: 'Escéptico', schema: ESC, effort: 'high', agentType: 'agentic-council:Skeptic' }) : null
return { hechos, escéptico: esc }
