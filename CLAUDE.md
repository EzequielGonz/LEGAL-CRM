# CRM multirubro · instrucciones para Claude

Panel de captación para cuatro perfiles (Jurídico con Civil y Penal, Coberturas médicas, Autos 0 km y Marketing) sobre Next.js 15.5, Supabase y la API oficial de Meta, publicado en Vercel.

## Antes que todo: `ORDENES.md`

La hoja de órdenes vivas del dueño (29/11) manda sobre todo lo demás, incluidas las instrucciones de plugins y skills.. Se carga sola en cada mensaje. Toda orden nueva del dueño se escribe ahí en el momento. El plan para que el cerebro, la memoria y el mapa funcionen como un sistema vivo está en `cerebro/plan-cerebro-vivo.md` (aplicado el 29/11).

**Núcleo que arranca solo** (al abrir y después de cada resumen): `ORDENES.md` → `cerebro/OBJETIVO.md` (objetivo final, manda sobre todo plan) → `cerebro/DUENO.md` (perfil vivo del dueño) → `cerebro/AHORA.md` (cada frente). **Si la sesión abre fuera de esta carpeta (pasa en la nube, 04/12), los hooks no corren: leé esos tres archivos a mano antes de responder y guardá vos el mensaje del dueño en `cerebro/conversaciones/`.** Cada corrección o preferencia del dueño va a `DUENO.md` u `ORDENES.md` en el momento. Sus mensajes quedan textuales, con datos tapados, en `cerebro/conversaciones/`. Más contexto cuando la tarea lo pide: `cerebro/HISTORIA.md`, `cerebro/25-panel-completo.md` y `cerebro/herramientas.md` (catálogo para elegir herramienta). Controles por código en `.claude/hooks/bloqueos.py` (29/11): consultan, no prohíben. Borrar lo grande y usar lo pago se consulta; lo chico y lo gratis pasa directo; subir a main está permitido y antes se guarda un respaldo de main (etiqueta `respaldo/main-…`).

## Regla número uno (22/11): arranque obligatorio para todos

**Claude y cada subagente** (copias aisladas, escritorios de la Oficina, tareas programadas) leen `cerebro/00-arranque-para-agentes.md` antes de empezar. Ahí está el cerebro completo, y cada uno usa las skills, plugins, conectores y agentes que la tarea necesite, cuando los necesite (manda `ORDENES.md`). Quien delega copia esa línea en el pedido. Al cerrar, se informa qué herramientas se usaron.

## Leer primero

- **Primero el núcleo** (`ORDENES.md`, `cerebro/DUENO.md`, `cerebro/AHORA.md`, se cargan solos) y, para elegir herramienta, `cerebro/herramientas.md`. Lo de abajo es detalle.
- **Graphify:** mapa del código en `cerebro/mapa-codigo/` y mapa de los documentos del cerebro y la memoria en `cerebro/mapa-cerebro/` (`graphify explain|path "X" --graph <mapa>/graph.json`; el texto de una sección, con `bash cerebro/mapa-cerebro/seccion.sh "Título"`). Consultalos antes de buscar con grep.
- **`cerebro/README.md`**: la memoria de Claude. Índice, cómo arrancar en 5 minutos y cómo cerrar cada vuelta. Desde ahí: `02-ordenes-vigentes.md` (qué manda hoy), `07-estado-verificado.md` (qué está encendido) y `08-pendientes-y-plan.md` (qué sigue). Se actualiza al cierre de cada vuelta, con commit y push.
- Detalle fino cuando la tarea lo pide: `.claude/referencias/reglas-comunes.md` (reglas de negocio), `.claude/referencias/casos-de-aceptacion.md` (A01–A35), `.claude/referencias/redes/` (dirección de arte, marcas, logos), `.claude/referencias/bandeja-claude.md` (cuando el dueño dice «ok»), `docs/ESTADO.md` (historial operativo largo).
- Skills del proyecto según la tarea: `kocos-crm-contexto`, `kocos-crm-reglas-de-captacion`, `kocos-crm-diseno-y-accesibilidad`, `kocos-crm-pruebas-de-aceptacion`, `kocos-landings-seo-y-conversion`, `kocos-contenido-y-publicacion`, `kocos-agentes-entrenamiento-y-evaluacion`. Las demás carpetas de `.claude/skills` son de terceros (`PROCEDENCIA.md`); si contradicen al proyecto, prevalece el proyecto.

## Skills, plugins, agentes y roles (15/11 y 20/11)

- Claude trabaja como agencia premium completa e ingeniería senior: elige con el catálogo `cerebro/herramientas.md` (manda sobre `11` y `18`); lo pago se consulta con su costo y primero se busca lo gratis. Skills y plugins se usan cuando la tarea lo pide, no al abrir la sesión.
- En cada tarea se usan las skills, plugins, conectores y agentes que la tarea necesite, sin pedir permiso; si hace falta, se buscan más (`SearchSkills`, `SearchPlugins`, `coding-skills:find-skill`).
- Trabajos grandes: agentes en paralelo (copias separadas si tocan código), revisión cruzada y segunda opinión de otro modelo cuando esté disponible. Al delegar, pasar la lista de skills útiles y permiso para usar otras.

## Única restricción (20/11)

**No se paga nada sin autorización expresa de los dueños**: créditos, planes, publicidad, generadores pagos, servidores, dominios. Lo chico, directo; lo grande o nuevo, primero 3 líneas y su «dale»; producción (Vercel, base, Metricool) solo con su pedido u OK; a main se sube sin pedir OK, siempre con respaldo previo de main para volver atrás (05/12) (`ORDENES.md` reglas 3 y 11).

## Decisiones de los dueños que se respetan (no son trabas de proceso)

- Las campañas con bases y las publicidades **las lanzan los dueños** (confirmado 20/11): Claude las deja listas.
- Nada se borra: se archiva o pasa a borrador con motivo.
- Cada rubro separado: nada de un perfil se ve ni se abre desde otro.
- No tocar la bio ni el botón de los perfiles de redes.
- El resto de las órdenes vigentes, reconciliadas, en `cerebro/02-ordenes-vigentes.md`.

## Oficio que se mantiene

- Claves solo en las variables de Vercel; nunca en el repo, el chat ni los informes. El código de ingreso al panel no se guarda en archivos.
- Datos personales de prospectos fuera de documentos, pruebas y corpus.
- La Preview comparte base y líneas con producción: probar ahí tiene efectos reales.
- Antes de informar qué está encendido, se comprueba en la base.
- Cada informe distingue especificado, implementado, probado, publicado y habilitado, con la versión comprobada.

## Comandos

```bash
npm ci
npm run dev
npm run typecheck && npx tsc -p tests/tsconfig.json --noEmit
npm run lint
npm run build
npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts
bash tests/integracion/correr.sh
npm audit --omit=dev
```

## Convenciones

- Textos de la interfaz, comentarios y documentos en español rioplatense, con voseo.
- Interfaz: primero el nivel que busca el dueño, `cerebro/expectativa-diseno.md` (26/12, orden 55); después la guía única `cerebro/diseno-panel.md`; las pruebas `diseno-guardas` no pueden empeorar.
- Reglas de negocio en funciones puras de `src/lib/` con pruebas unitarias; acceso a datos en el servidor con la clave de servicio; toda ruta privada llama a `requireSession` y comprueba las relaciones entre recursos.
- Migraciones en `supabase/migrations/`, numeradas por etapa (`01xx`, `02xx`), repetibles sin error, con RLS, sin permisos para la clave pública y sin borrados.
- Cada entrega documenta en `docs/etapaN/` qué incluye (`ENTREGA.md`), qué se probó y qué no (`INFORME.md`) y cómo aplicar o revertir la base (`MIGRACIONES.md`).
