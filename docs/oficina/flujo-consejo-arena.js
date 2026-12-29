export const meta = {
  name: 'consejo-arena',
  description: 'Consejo de 20 subagentes (roles de la Oficina) que discute todas las versiones de una arena de la Oficina y decide o arma la versión final',
  phases: [
    { title: 'Consejo', detail: '20 roles leen todas las versiones y votan' },
    { title: 'Síntesis', detail: 'una versión final con lo mejor de todas' },
    { title: 'Escéptico', detail: 'control de reglas y verdad' },
    { title: 'Guardar', detail: 'repaso en la Oficina y acta en el repo' },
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

const VOTO = { type: 'object', properties: {
  voto: { type: 'string', description: 'id de la versión que elegís (ej. R7) o "sintesis" si la mejor sale de combinar' },
  coincide_con_juez: { type: 'boolean' },
  top3: { type: 'array', items: { type: 'string' } },
  mejores_ideas: { type: 'array', items: { type: 'object', properties: { de: { type: 'string' }, idea: { type: 'string' } }, required: ['de', 'idea'] } },
  problemas_del_ganador: { type: 'array', items: { type: 'string' } },
  argumento: { type: 'string' } },
  required: ['voto', 'coincide_con_juez', 'top3', 'mejores_ideas', 'problemas_del_ganador', 'argumento'] }
const FINAL = { type: 'object', properties: {
  decision: { type: 'string', enum: ['gana_una', 'sintesis'] },
  base: { type: 'string' },
  texto_final: { type: 'string', description: 'la versión final completa, lista para el dueño' },
  de_donde_sale: { type: 'array', items: { type: 'string' } },
  nota: { type: 'string', description: 'qué se cambió respecto del ganador del juez y por qué, 3-6 líneas' } },
  required: ['decision', 'base', 'texto_final', 'de_donde_sale', 'nota'] }

const resultados = []
for (const id of ids) {
  phase('Consejo')
  const votos = (await parallel(ROLES.map(([rol, mira], i) => () => agent(
    `Sos el ${rol} de la Oficina del panel, en un consejo de 20 que discute una arena de Gemini. Tu mirada: ${mira}.\n${LEER(id)}\n${REGLAS}\nNo te quedes con el ganador del juez por inercia: compará TODAS las versiones desde tu mirada. Votá una versión o "sintesis", decí tu top 3, las mejores ideas sueltas de cualquier versión (con su id) y los problemas del ganador del juez. No escribas ni modifiques nada en la base ni en archivos.`,
    { label: `consejo:${i + 1}`, phase: 'Consejo', schema: VOTO })))).filter(Boolean)
  const conteo = {}
  for (const v of votos) conteo[v.voto] = (conteo[v.voto] ?? 0) + 1
  log(`${id}: ${votos.length} votos · ${Object.entries(conteo).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join(' ')}`)
  if (!votos.length) { resultados.push({ id, error: 'sin votos' }); continue }

  phase('Síntesis')
  let final = await agent(
    `Sos el Escritorio Dirección · Director, cerrando el consejo de 20 roles sobre una arena de la Oficina.\n${LEER(id)}\n${REGLAS}\nVotos del consejo (conteo ${JSON.stringify(conteo)}): ${JSON.stringify(votos)}\nSumá también la voz de Gemini: el puntaje que el juez de la arena le dio a cada una de sus versiones (columna puntaje) y su ganador cuentan como votos adicionales; las 20 opiniones de Claude y las de Gemini pesan juntas.\nDecidí: si una versión gana con claridad y sin problemas graves, tomala como base y corregí lo que el consejo marcó; si no, armá UNA versión final combinando lo mejor de todas (citá de qué versión sale cada parte). La versión final tiene que estar completa y lista para el dueño, corta, clara, en rioplatense, accionable. No escribas en la base.`,
    { label: 'sintesis', phase: 'Síntesis', schema: FINAL, effort: 'high' })
  if (!final) { resultados.push({ id, conteo, error: 'sin síntesis' }); continue }

  phase('Escéptico')
  const ESC = { type: 'object', properties: { aprobada: { type: 'boolean' }, fallas: { type: 'array', items: { type: 'string' } }, texto_corregido: { type: 'string' } }, required: ['aprobada', 'fallas'] }
  const esc = await agent(
    `Sos el Escritorio Dirección · Abogado del diablo (escéptico final). ${REGLAS}\nPedido original: leelo con: select pedido from bandeja_claude where id='${id}'; (Supabase ${PROY}, solo lectura).\nVersión final propuesta: ${final.texto_final}\nBuscá: reglas violadas, marcas mezcladas, cifras o promesas inventadas, datos personales, cosas genéricas o que no responden el pedido, partes imposibles de aplicar en el panel. Si hay fallas, devolvé texto_corregido completo con todo arreglado; si no, aprobada=true.`,
    { label: 'esceptico', phase: 'Escéptico', schema: ESC, effort: 'high', agentType: 'agentic-council:Skeptic' })
  if (esc && !esc.aprobada && esc.texto_corregido) final = { ...final, texto_final: esc.texto_corregido, nota: `${final.nota} · Escéptico: ${esc.fallas.join('; ')}` }

  phase('Guardar')
  const guardado = await agent(
    `Sos el Escritorio Ingeniería · Integrador. Guardá el resultado del consejo de 20 para la tarea ${id} de la Oficina del panel.
1) Leé con Supabase (${PROY}): select titulo, repaso, resultado from bandeja_claude where id='${id}';
2) Escribí el acta en ${R}/docs/oficina/consejo-0512/${id}.md (creá la carpeta) con: título, conteo de votos ${JSON.stringify(conteo)}, decisión (${final.decision}, base ${final.base}), de dónde sale cada parte ${JSON.stringify(final.de_donde_sale)}, la nota, un resumen de los 20 votos (rol → voto → argumento en una línea; los roles en este orden: ${ROLES.map((r) => r[0]).join(' | ')}), el resultado anterior de Claude si había uno (para no perderlo: nada se borra) y la versión final completa. Sin datos personales.
3) Actualizá la tarea (una sola sentencia, con dollar-quoting $c$...$c$ para los textos):
   - si repaso es null o 'sin_repasar': update bandeja_claude set repaso='corregida', resultado=<texto final>, repaso_nota=<'Consejo de 20 roles (05/12): ' || nota>, repaso_at=now() where id='${id}';
   - si ya estaba 'repasada' o 'corregida': lo mismo (el resultado anterior quedó en el acta).
   NO toques resultado_gemini, arena, estado ni decision.
Texto final: ${JSON.stringify(final.texto_final)}
Nota: ${JSON.stringify(final.nota)}
Devolvé una línea: OK o el error.`,
    { label: 'guardar', phase: 'Guardar' })
  resultados.push({ id, conteo, decision: final.decision, base: final.base, nota: final.nota, guardado })
}
return resultados
