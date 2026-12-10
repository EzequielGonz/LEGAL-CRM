# Integración p5 · paquete «Urgentes 10/12» (Escritorio Ingeniería)

Lo que entró antes en esta rama (fusión, conflictos, orden de migraciones) está en `INTEGRACION-a.md`.
El detalle completo de este paquete está en `URGENTES-1012.md`. Acá va lo que pide el guion de integración.

## Qué incluye, por pantalla

| Pantalla | Menú | Antes | Después |
|---|---|---|---|
| Oficina (Cerebro → Oficina) | sin cambios | La lista traía la arena completa cada 8 s; vencía la base y frenaba todo el panel. | Lista liviana cada 20–30 s, quieta con la pestaña oculta; la arena se carga al abrir la tarea (con aviso «Cargando…» y error accesible si falla). |
| Perfiles (/perfiles y su estado) | sin cambios | Cada consulta recalculaba las cifras (276 ms cada vez). | Cifras guardadas 60 s. |
| Campaña (Campañas → una campaña) | sin cambios | Con 131049 seguía mandando y quemaba la base. | Se pausa sola con motivo claro; botón «Volver a la cola los limitados por Meta» en el grupo del error 131049. |
| Hoy | sin cambios | Sin aviso de bots caídos. | Cartel rojo de Gemini sin crédito mientras dure. |
| Salud | sin cambios | Ítem técnico. | El mismo cartel rojo arriba. |

Los menús no cambian en este paquete.

## Qué se probó y qué no

- Probado: `typecheck`, `tsc` de pruebas, `lint` y las 1386 pruebas unitarias (19 nuevas en `tests/unitarias/urgentes-1012.test.ts`).
- No probado: `npm run build` (se corre al integrar), pantallas en el navegador, EXPLAIN en la base real, envíos reales.

## Migraciones

| Archivo | Qué hace | Aplicar | Revertir |
|---|---|---|---|
| `0699_indices_urgentes_1012.sql` | `campaigns.reanudada_at` (nula) + 2 índices `concurrently` | Con cero campañas enviando, cada sentencia sola en el editor SQL | `drop index concurrently if exists` de los dos índices; la columna se deja |

## Riesgos

Ver `URGENTES-1012.md` → «Riesgos» (cifras hasta 60 s atrasadas, freno por mayoría simple, marca de crédito solo en memoria si la base no deja escribir).

---

# Arreglos A (06/12) · hallazgos de Ingeniería de cifras, jarvis y chats-arreglos

Escritorio Ingeniería · Desarrollador + Seguridad. Detalle por paquete en la sección «Arreglos de la integración (06/12)» de `cifras.md`, `jarvis.md` y `chats-arreglos.md`. Sin push, sin base real, sin envíos.

## Qué cambia, por pantalla (con el menú donde cambia)

| Pantalla (dónde) | Antes | Después |
|---|---|---|
| **Hoy → Jarvis** (botón de Jarvis, tarjeta del parte del día) | Anillo «Chats»; la cifra salía de otra cuenta y podía no coincidir con «Responder a N personas» de Hoy. Botón «Ver chats». Si fallaba la lectura: «Está todo al día». | Anillo **«Esperan respuesta»** con la misma N que Hoy. Botón **«Ver quiénes»** → la lista de Hoy de ese perfil. Si no se pudo leer: «—» y «No pude leer quiénes esperan respuesta». |
| **Hoy** (cifra «Esperan respuesta» y lista /hoy/responder) | Cortada en 150; un envío fallido contaba como respondido. | Completa; un envío fallido no cuenta. |
| **Perfiles** (tarjeta del perfil → «Pausar») | Después de pausar, la tarjeta seguía «enviando» hasta 30 s. | Se actualiza enseguida. |
| **Perfiles** (tarjeta de Jurídico → «Campañas» / «Historial») | Abrían sin perfil. | Abren Jurídico. |
| **Hoy → Para decidir** (recordatorios: Hecho, Posponer, Archivar) | El foco del teclado se perdía. | Pasa a la fila siguiente. |
| **Bandeja para Claude** (menú Más → Bandeja) | Tarjeta violeta con el texto plano del pedido. | Muestra **Qué cambia · Por qué · Pantalla · Archivos que toca · Cómo se comprueba**, y después «Aprobado el …». |
| **Oficina** (Cerebro → Oficina) | Los pedidos de código de todo el panel no tenían dónde aprobarse. | Bloque nuevo arriba: **«N cambios de código esperan tu permiso»**, con la propuesta y el botón «Aprobar». Solo aparece si hay alguno. La escena 3D no se tocó. |
| **Chats → un chat → «Reabrir con plantilla»** | Tras un error dudoso el interruptor del bot quedaba al revés; si no salía nada, el bot quedaba apagado; «Taller Demo Srl». | El interruptor lee el estado real; si no salió nada el bot vuelve a como estaba; «Taller Demo SRL». |
| **Jarvis con planillas** (adjuntar Excel/CSV) | Fechas de nacimiento en claro; el servidor confiaba en el navegador. | Solo el rango de edad; el servidor vuelve a tapar correos, teléfonos y documentos. |

Los menús no cambian de lugar ni de nombre: solo el botón de la tarjeta de Jarvis («Ver chats» → «Ver quiénes») y el bloque nuevo de la Oficina.

## Qué se probó y qué no

- Probado: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint` (sin avisos) y las pruebas unitarias completas (ver resultado en el resumen de la entrega). Nuevas: `arreglos-integracion-1012.test.ts` (9), `arreglos-jarvis-0612.test.ts` (8) y casos sumados en `datos-excel`, `reapertura-plantilla`, `jarvis-parte`, `jarvis-revision-0612` y `cifras-revision-0612`.
- No probado: `npm run build` (va al integrar), pantallas en el navegador, Preview con sesión, medición de velocidad, consultas contra la base real (paginado, `!inner`), revisión manual de accesibilidad (teclado, lector, zoom 200 %, claro y oscuro).

## Migraciones

| Archivo | Qué hace | Aplicar | Revertir |
|---|---|---|---|
| `0698_indice_registro_reaperturas.sql` | Índice `idx_ops_change_log_target_at` en `ops_change_log (target, at desc)`. Repetible, sin datos ni permisos nuevos. | Con OK del dueño y cero campañas enviando, la sentencia sola en el editor SQL (es `concurrently`). | `drop index concurrently if exists public.idx_ops_change_log_target_at;` |

Las columnas de la propuesta de código son de la 0686 (ya en la rama); sin ella todo se lee como antes.

## Riesgos

- La lectura completa de «Esperan respuesta» trae más filas: con miles de pendientes tarda más (tope 5000; pasado el tope, «—» en vez de una cifra corta).
- El bloqueo de búsquedas por nombre puede frenar una búsqueda legítima que comparta una palabra de 4 letras o más con un contacto del turno (lado seguro).
- Tapar números en el servidor puede tapar también montos largos sin «$» en una planilla.
- Olvidar las cifras vale en la instancia que atendió el pedido; en otras puede tardar 20–30 s.
- El costo fijo de la búsqueda en internet (USD 0,035) es una estimación a confirmar en la factura.
