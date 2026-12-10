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

---

# Arreglos B (06/12) · hallazgos de Ingeniería de cerebro, plantillas-arreglos, bots y captados

Escritorio Ingeniería · Desarrollador + Seguridad. Detalle por paquete en la sección «Arreglos de la integración (06/12)» de `cerebro.md`, `plantillas-arreglos.md`, `bots.md` y `captados.md`. Sin push, sin base real, sin envíos.

## Qué cambia, por pantalla (con el menú donde cambia)

| Pantalla (dónde) | Antes | Después |
|---|---|---|
| **Perfiles → Jurídico → Ajustes → Líneas** | Penal se ofrecía al crear una línea, y la línea de Penal archivada tenía «Activar». | Penal no se ofrece. La línea archivada muestra «Archivada: motivo», sin «Activar» y con «Campañas» bloqueado. |
| **Campaña nueva** (Teléfono, Bases → una base, Campañas) | Plantillas del perfil de la cookie. | Plantillas del perfil de la pantalla. |
| **Chats → un chat** (escribió al número de Penal) | Parecía ventana abierta. | Cartel «Escribió al número archivado: el texto libre no le llega»; solo plantilla. |
| **Perfil → Bot IA → Comparar** | Ganar alcanzaba para activar. | Además tiene que pasar la evaluación del perfil. |
| **Perfil → Bot IA → Laboratorio** | Acciones sin mirar el perfil. | Lo de otro perfil responde «Eso es de otro perfil: no se cruzan rubros». |
| **Bot IA → Entrenamiento semanal → «Correr ahora»** | Pisaba la corrida anterior; dos clics, dos corridas. | La anterior queda guardada; el segundo clic: «Ya está corriendo». |
| **Cerebro → alertas** | «no envió nada… Ni campañas ni seguimientos». | «no envió campañas… Ninguna campaña envió mensajes». |
| **Cerebro → Pendientes → «Reabrir»** | Podía archivar la regla sin reabrir y dejaba la respuesta vieja. | Reabre primero, después archiva; limpia la respuesta; con la tarea abierta en la Oficina, no deja. |
| **Cerebro → Salud → «Reintentar los que fallaron»** | «(hasta 25)». | Dice cuántos mensajes salen y que se mandan de verdad. |
| **Marketing → Circuitos** y **Marketing → Pide presupuesto** | «presupuesto (captado)»; Interesado no se veía. | «queda como Interesado»; pastilla «Interesado» en cada pedido. |
| **Captación del bot** (en todos los rubros) | «Por favor no», «Mañana viajo», «Ok gracias», «pasame precios por acá», «Lo pienso. Dale» captaban. | No captan. Ver la tabla de `captados.md`. |

Los menús no cambian de lugar ni de nombre.

## Qué se probó y qué no

- Probado en `/home/user/p5/integracion`: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint` (sin avisos), la suite unitaria completa (1422 de 1422) y `npm run build` (salida 0; la primera vez falló al bajar las fuentes de Google por la red y la segunda salió bien, sin cambios en el código).
- `0666` corrida dos veces más en un Postgres 16 local con datos inventados: repetible; identidades, conversaciones movidas con su canal anterior y choques anotados.
- No probado: pantallas en el navegador, Preview con sesión, la base real, envíos reales, Gemini real (entrenamiento semanal), lector de pantalla y zoom.

## Migraciones

| Archivo | Qué cambió | Aplicar | Revertir |
|---|---|---|---|
| `0666_penal_unificado_en_civil.sql` (modificada, sin aplicar) | Identidades solo con su contacto; conversaciones de Civil en canal de Penal pasan al canal de Civil (con `canal_anterior` en el registro); choques anotados. | Con el OK de los dueños y cero campañas enviando, el archivo entero en el editor SQL, después de 0665. | El encabezado del archivo. Las conversaciones movidas: `update conversations set channel_id = canal_anterior where id = …` con la lista de `conversaciones_pasadas_al_canal_de_civil`. |

No hay migraciones nuevas en esta tanda.

## Riesgos

- Captación más estricta: alguna aceptación real con un horario y «tengo/estoy» («mañana estoy en casa, llamame») no cuenta como aceptación de la propuesta. Si dice «llamame», sí cuenta como pedido. Lado seguro: no se capta sin prueba.
- El anonimizador tapa más palabras con mayúscula en medio de la frase: puede tapar una marca o un lugar en las propuestas semanales.
- Activar una versión que ganó una comparación ahora pide evaluación: hasta correrla, el botón responde 409.
- Si `ops_change_log` no deja escribir, «Correr ahora» no vuelve a correr la semana (prefiere no perder la anterior).
