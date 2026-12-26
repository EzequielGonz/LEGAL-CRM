export const meta = {
  name: 'bots-y-rutas-0512',
  description: 'Bots por rubro (evaluación y propuesta mejorada) y relevamiento de rutas y velocidad para la próxima tanda',
  phases: [{ title: 'Bots por rubro' }, { title: 'Rutas y velocidad' }, { title: 'Repaso' }],
}
const R = '/home/user/LEGAL-CRM'
const REG = `Leé ${R}/ORDENES.md, ${R}/cerebro/DUENO.md y ${R}/.claude/referencias/reglas-comunes.md. Solo LECTURA del código y de la base (Supabase proyecto enhgkeqiqcuwafsedaza, solo SELECT; no cambies nada en la base ni actives versiones de bots). No mandes mensajes ni toques campañas. Sin datos personales en archivos (solo agregados y ejemplos inventados marcados como tales). Rubros separados; nunca «Agencia Kocos» ni «ORVIAN». Rioplatense con voseo, tablas cortas. Usá las skills kocos-agentes-entrenamiento-y-evaluacion y kocos-crm-reglas-de-captacion.`
const BOTS = [['juridico', 'VITA Abogados'], ['marketing', 'Kocos Marketing'], ['coberturas_medicas', 'Compara Tu Obra Social'], ['agencia_0km', 'Automotores Kocos']]
phase('Bots por rubro')
const bots = await parallel(BOTS.map(([s, m]) => () => agent(
  `Sos el Escritorio Bots y captación · Evaluador de bots + Ingeniero de prompts de la Oficina del panel, para ${m} (rubro ${s}). ${REG}
1) Leé cómo se arma el prompt del bot (src/lib/ai-agent/) y la versión activa del rubro en la base. 2) Leé 40 conversaciones recientes del rubro (solo para vos; NO copies datos personales a archivos) y medí: cuántas terminan en captado con prueba real, dónde se cae la conversación, objeciones frecuentes, errores del bot (promesas, insistencia, tono, demoras, marcar captado sin pedido de llamada). 3) Escribí una VERSIÓN PROPUESTA del texto de instrucciones del rubro (no la actives) que lleve siempre a pedir o aceptar la llamada, con regla de captado con prueba (en Marketing: presupuesto = Interesado), manejo de 10 objeciones y cierre. 4) 15 casos de evaluación (inventados, sin datos reales) con la respuesta esperada. Entregá en ${R}/docs/bots-0512/${s}.md. Devolvé un resumen de 10 líneas con números.`,
  { label: `bot:${s}`, phase: 'Bots por rubro', effort: 'high' })))
phase('Rutas y velocidad')
const rutas = await agent(`Sos el Escritorio Ingeniería · Revisor de código (rendimiento y arquitectura) de la Oficina del panel. ${REG}
Relevá TODAS las rutas de src/app (páginas y api): cuáles están duplicadas (VITA con rutas viejas /campanas, /agentes, /configuracion... vs /panel/{rubro}/...), huérfanas, redirecciones viejas, y proponé el mapa simple final (una forma por pantalla, /panel/{rubro}/...), con la lista de redirecciones para no romper enlaces. Medí qué hace lento cada pantalla pesada (consultas en serie, select *, falta de índices, componentes cliente enormes, imágenes, fuentes): leé el código y explicá con archivo y línea, y proponé el arreglo con impacto estimado. No modifiques código. Entregá ${R}/docs/plan-0512/rutas-y-velocidad.md con un plan en orden para aplicar DESPUÉS de la integración del plan (para no pisar los paquetes en curso).`, { label: 'rutas-velocidad', phase: 'Rutas y velocidad', effort: 'high' })
phase('Repaso')
const rev = await agent(`Sos el Escritorio Dirección · Abogado del diablo. Revisá ${R}/docs/bots-0512/*.md y ${R}/docs/plan-0512/rutas-y-velocidad.md: que no haya datos personales (nombres, teléfonos, mails, documentos de prospectos), marcas mezcladas, cifras sin respaldo ni promesas indebidas (en salud, jurídico y autos: nada de garantizar resultados, cuotas o financiación que no se ofrecen). Corregí lo que encuentres en los archivos y devolvé un resumen de qué arreglaste.`, { label: 'repaso', phase: 'Repaso' })
return { bots: bots.map(b => String(b ?? 'sin resultado').slice(0, 1200)), rutas: String(rutas).slice(0, 1500), repaso: rev }
