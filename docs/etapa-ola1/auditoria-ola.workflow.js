export const meta = {
  name: 'auditoria-ola',
  description: 'Orden 27: cazadores de bugs por grupo de archivos, verificador adversarial y corrector antes de publicar una ola',
  phases: [
    { title: 'Cazar', detail: 'un cazador por grupo de archivos del diff' },
    { title: 'Verificar', detail: 'un verificador adversarial por lote' },
    { title: 'Corregir', detail: 'un corrector sobre la rama de integración' },
  ],
}

const REPO = '/home/user/LEGAL-CRM'
const { base, rama, grupos } = args
const CTX = `Repo ${REPO}. Rama de integración ${rama}; base publicada ${base}. Mirá git diff ${base}...${rama} -- <tus archivos>. Reglas: ORDENES.md (sobre todo 27, 32 y 33) y cerebro/OBJETIVO.md. ORDEN 32: nada puede cambiar entrenamiento, prompts, versiones ni configuración de los bots. Rubros separados. Rutas privadas con requireSession. Migraciones repetibles, con RLS, sin permisos a anon, sin borrados. Sin claves ni datos de prospectos en archivos. Solo lectura: no cambies archivos.`

const BUGS = {
  type: 'object',
  properties: { bugs: { type: 'array', items: { type: 'object', properties: {
    archivo: { type: 'string' }, linea: { type: 'number' }, gravedad: { type: 'string', enum: ['critico', 'grave', 'menor'] },
    descripcion: { type: 'string' }, escenario: { type: 'string' }, arreglo: { type: 'string' } },
    required: ['archivo', 'gravedad', 'descripcion', 'escenario'] } } },
  required: ['bugs'],
}
const VEREDICTOS = {
  type: 'object',
  properties: { veredictos: { type: 'array', items: { type: 'object', properties: {
    indice: { type: 'number' }, real: { type: 'boolean' }, motivo: { type: 'string' } }, required: ['indice', 'real', 'motivo'] } } },
  required: ['veredictos'],
}

phase('Cazar')
const hallados = await parallel(grupos.map(g => () => agent(`${CTX}
ROL: cazador de bugs del grupo «${g.nombre}». Archivos: ${g.archivos.join(', ')}.
Buscá solo bugs reales que el cambio agrega: errores de lógica, estados que nunca se limpian, errores de la base ignorados, condiciones de carrera, rutas sin requireSession, fugas entre rubros, accesibilidad rota (botón sin nombre, foco perdido), CSS que rompe una pantalla, migración no repetible. Para cada uno: archivo, línea, gravedad, escenario concreto (entrada → resultado malo) y arreglo. Nada de estilo ni gustos.`, { label: `cazar:${g.nombre}`, phase: 'Cazar', schema: BUGS, model: 'sonnet', effort: 'medium' })))

const todos = hallados.filter(Boolean).flatMap(r => r.bugs)
log(`${todos.length} posibles bugs`)
if (!todos.length) return { confirmados: [], descartados: 0 }

phase('Verificar')
const LOTE = 8
const lotes = []
for (let i = 0; i < todos.length; i += LOTE) lotes.push(todos.slice(i, i + LOTE))
const juicios = await parallel(lotes.map((l, n) => () => agent(`${CTX}
ROL: verificador adversarial. Intentá REFUTAR cada posible bug leyendo el código real (no el resumen). Es real solo si podés mostrar el escenario que falla. Devolvé un veredicto por índice.
${l.map((b, i) => `[${i}] ${b.archivo}:${b.linea ?? '?'} (${b.gravedad}) ${b.descripcion} · escenario: ${b.escenario}`).join('\n')}`,
  { label: `verificar:${n}`, phase: 'Verificar', schema: VEREDICTOS, model: 'opus', effort: 'high' })
  .then(v => (v?.veredictos ?? []).filter(x => x.real).map(x => ({ ...l[x.indice], motivo: x.motivo })))))
const confirmados = juicios.filter(Boolean).flat().filter(b => b && b.archivo)
log(`${confirmados.length} confirmados`)
if (!confirmados.length) return { confirmados: [], descartados: todos.length }

phase('Corregir')
const correccion = await agent(`Repo ${REPO}, rama ${rama} (estás en ella en la copia principal: git checkout ${rama}). ROL: corrector. Arreglá estos bugs confirmados, uno por uno, con el arreglo mínimo y una prueba unitaria cuando sea lógica pura. Respetá ORDENES.md (orden 32: no tocar bots). Corré npm run typecheck, npm run lint y las pruebas unitarias; commit «Auditoría ola: bugs confirmados arreglados». Sin push.
${confirmados.map((b, i) => `${i + 1}. ${b.archivo}:${b.linea ?? '?'} (${b.gravedad}) ${b.descripcion} → ${b.arreglo ?? 'arreglo mínimo'}`).join('\n')}
Devolvé qué arreglaste y el resultado de los controles.`, { label: 'corregir', phase: 'Corregir', model: 'opus', effort: 'high' })
return { confirmados, descartados: todos.length - confirmados.length, correccion }
