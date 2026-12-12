export const meta = {
  name: 'negocio-0612',
  description: 'Acelerador del negocio (sesión 06/12): fríos, landings y SEO por marca, orgánico y Meta Ads, con revisión de Dirección',
  phases: [
    { title: 'Ejecución', detail: 'escritorios por marca y por tema' },
    { title: 'Dirección', detail: 'abogado del diablo sobre todo' },
  ],
}
const R = '/home/user/LEGAL-CRM'
const OUT = `${R}/docs/negocio-0512`
const REGLAS = `
REGLAS (leé ${R}/ORDENES.md, ${R}/cerebro/DUENO.md y ${R}/cerebro/AHORA.md antes de empezar; mandan):
- Cuatro marcas separadas, nunca se mezclan: VITA Abogados (jurídico, Civil y Penal unificados), Kocos Marketing (nunca «ORVIAN»), Compara Tu Obra Social (coberturas médicas), Automotores Kocos o Autos Kocos (0 km; nunca «Agencia Kocos»). Prioridad: 1 VITA, 2 Kocos Marketing, 3 Coberturas y Autos. Negocio: bots de IA captan por WhatsApp y los dueños derivan a mano a profesionales. Captado = pidió o aceptó la llamada o el contacto de una persona; en Marketing pedir presupuesto es «Interesado».
- NO lanzar campañas ni publicidad (las lanzan los dueños), NO mandar mensajes a personas, NO publicar en redes, NO gastar nada, NO modificar la base (solo lecturas SELECT agregadas por la herramienta de Supabase, proyecto enhgkeqiqcuwafsedaza). Sin datos personales de prospectos en ningún archivo: solo números agregados. No inventar cifras: si un dato no está, decilo.
- Redes: sin caras reales ni carteles en los reels; no tocar bio ni botón de los perfiles; no tocar ${R}/docs/redes/ ni ${R}/.claude/referencias/redes/ (solo leer para conocer marcas, logos, paleta y lo ya hecho). Contenido en serie solo después del «este sí» del dueño: vos entregás UNA muestra por formato y marca, no tandas.
- Todo en español rioplatense con voseo, corto, con tablas. Pensá como dueño que quiere facturar: cada propuesta con costo, impacto esperado (con supuestos explícitos) y el primer paso concreto.
- Usá las skills y agentes que sirvan (kocos-contenido-y-publicacion, kocos-landings-seo-y-conversion, kocos-crm-reglas-de-captacion, seo-audit, cro, ai-seo, schema, social-media-skills, marketing, copywriting) y cerebro/herramientas.md para elegir.
- Escribí tu entrega en ${OUT}/<archivo>.md (creá la carpeta). Devolvé un resumen corto.`


const BASEP = `Base: ${OUT}/plan-30-dias.md, ${OUT}/diagnostico-datos.md y ${OUT}/diagnostico-redes-landings.md (ya hechos el 05/12: no los rehagas).`
const LAND = {
  vita: ['/home/user/estudio-juridico-vita-final', 'VITA Abogados', 'revisá lo ya hecho el 05/12 (commit d773436: el CRM reconoce las consultas de la web y medición lista para encender) y completá SEO y conversión'],
  marketing: ['/home/user/agencia-kocos-mkt', 'Kocos Marketing', 'el commit 132ecd6c dejó mejoras A MEDIO HACER, sin revisar ni compilar: revisalas una por una, corregí lo roto, terminá lo que falte'],
  coberturas: ['/home/user/coberturas-sociales-landing', 'Compara Tu Obra Social', 'el commit 3d921bb dejó mejoras A MEDIO HACER, sin revisar ni compilar: revisalas una por una, corregí lo roto, terminá lo que falte'],
  autos: ['/home/user/0km-kocos-agencia', 'Automotores Kocos', 'el commit 193af52 dejó mejoras A MEDIO HACER, sin revisar ni compilar: revisalas una por una, corregí lo roto, terminá lo que falte (marca: Automotores Kocos, nunca «Agencia Kocos»)'],
}
const quien = Array.isArray(args?.solo) ? args.solo : ['frios', 'organico', 'meta', 'vita', 'marketing', 'coberturas', 'autos']
const T = {
  frios: () => agent(`Sos el Escritorio Bots y captación · Vendedor (closer) e Ingeniero de prompts. ${BASEP} Armá la REACTIVACIÓN DE FRÍOS por marca: segmentos (con la consulta SQL de solo lectura que los cuenta, sin traer datos personales), secuencia de 3 toques con días y horarios, textos de plantillas de Meta para mandar a revisión (categoría correcta, variables, sin promesas que no se puedan cumplir; en Marketing con la regla del PDF de ORDENES 15), qué debe hacer el bot cuando responden (guion de apertura que lleve a la llamada), y el paso a paso para que los dueños la lancen desde el panel. Ya existe ${OUT}/plantillas-reactivacion.json (05/12): revisalo y mejoralo, no lo pises sin motivo. ${REGLAS} Archivo: reactivacion-frios.md`, { label: 'vendedor-frios', phase: 'Ejecución', effort: 'high' }),
  organico: () => agent(`Sos el Escritorio Redes y contenido (Community manager y director creativo). ${BASEP} Armá el CALENDARIO ORGÁNICO de 30 días por marca (historias, reels, carruseles, posts; frecuencia realista) con pilares de contenido que lleven a WhatsApp, y UNA MUESTRA COMPLETA por formato por marca para que el dueño apruebe: reel (guion con gancho en el segundo 1, escenas con personajes animados, voz rioplatense ágil, cierre con logo; sin caras reales ni carteles), carrusel (texto por placa y dirección de arte con la paleta de la marca), secuencia de historias (con sticker/acción) y post. Mirá antes qué rechazó el dueño (reels del 28/11: genéricos, sin gancho, sin guion, sin alma, voz lenta) para no repetirlo. ${REGLAS} Archivo: contenido-organico.md`, { label: 'cm-organico', phase: 'Ejecución', effort: 'high' }),
  meta: () => agent(`Sos el Escritorio Análisis · Analista de medios (especialista en Meta Ads). ${BASEP} Armá el plan de publicidad para que los dueños lo lancen cuando quieran: por marca, objetivo (mensajes a WhatsApp / clientes potenciales), públicos, ubicaciones, 3 escenarios de presupuesto diario con costo por captado esperado (supuestos explícitos), creativos (brief de 3 anuncios por marca, sin caras reales), medición (píxel, API de conversiones, eventos del panel cuando se capta), reglas para cortar o escalar, y qué tablero mirar cada semana. Reglas de Meta para salud y servicios legales. No se lanza ni se gasta nada. ${REGLAS} Archivo: meta-ads.md`, { label: 'meta-ads', phase: 'Ejecución' }),
}
for (const [k, [dir, marca, estado]] of Object.entries(LAND)) {
  T[k] = () => agent(`Sos el Escritorio SEO y landings (Especialista SEO + Conversión) de la Oficina del panel, SOLO para ${marca}. Repo: ${dir}, rama claude/trusting-lamport-z3ikbc (ya activa; no cambies de rama). Estado: ${estado}. ${BASEP} Aplicá mejoras reales de conversión y SEO: velocidad (imágenes, fuentes, JS), títulos y descripciones, schema que corresponda a la marca, sitemap/robots, llamadas a la acción a WhatsApp claras y medibles, prueba social sin inventar, accesibilidad. Respetá la identidad de la marca; no mezcles marcas. Instalá dependencias si hace falta (npm ci) y CORRÉ EL BUILD hasta que pase. Commits locales con Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>; NO push ni despliegue. ${REGLAS} Archivo: landing-${k}.md (qué cambió, qué falta, build OK o no, palabras clave objetivo y 3 notas de blog priorizadas).`, { label: `seo:${k}`, phase: 'Ejecución', effort: 'high' })
}
phase('Ejecución')
const ejec = await parallel(quien.filter((k) => T[k]).map((k) => () => T[k]().then((r) => ({ k, r: String(r ?? 'sin resultado').slice(0, 900) }))))
phase('Dirección')
const rev = await agent(`Sos el Escritorio Dirección · Abogado del diablo. Revisá lo entregado en ${OUT}/ hoy (${quien.join(', ')}) y los commits locales en los repos de landing tocados (git log y diff de la rama claude/trusting-lamport-z3ikbc contra origin/main). Buscá: marcas mezcladas o mal nombradas («Agencia Kocos», «ORVIAN»), cifras inventadas, promesas engañosas o que choquen con reglas de Meta o de publicidad legal/salud, datos personales, propuestas que gasten sin autorización, contenido genérico tipo IA, landings rotas (corré el build de cada repo tocado). Corregí lo chico directamente (docs y repos, commit local), y actualizá ${OUT}/RESUMEN-PARA-EL-DUENO.md: una página en rioplatense con tablas: qué se hizo, qué tiene que hacer él (en orden, corto), qué muestras tiene que aprobar, y los números clave. Devolvé ese resumen.`, { label: 'direccion-revision', phase: 'Dirección', effort: 'high', agentType: 'agentic-council:Skeptic' })
return { ejec, resumen: rev }
