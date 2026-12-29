# Integración «a» · 10/12

Rama `p5/integracion`, copia `/home/user/p5/integracion`, desde `de12918`. Sin push, sin main, sin tocar la base real y sin mensajes a personas.

## Qué entró

Se fusionaron las siete ramas, de a una y en el orden pedido. Antes de cada una se comprobó su copia `/home/user/p5/<id>`: sin cambios sin commitear, typecheck y pruebas unitarias en verde. Después de cada fusión se corrieron `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit` y las pruebas unitarias.

| Orden | Rama (commit) | Su copia | Conflictos y cómo se resolvieron | Unitarias después |
|---|---|---|---|---|
| 1 | `p5/chats-arreglos` (9b63fca) | limpia | Entró antes de esta vuelta (`89f3109`). | — |
| 2 | `p5/plantillas-arreglos` (9994612) | limpia · TC ok · 1125/1125 | `src/lib/chat/reapertura-servidor.ts`: un import. Quedaron los dos (`ganaLaReserva` de chats y `marcaReapertura` de plantillas). | 1133 pasan, 1 falla: A29/Search Console, inestable de antes |
| 3 | `p5/cifras` (929f386) | limpia · TC ok · 1153/1153 | Ninguno. | 1173/1173 |
| 4 | `p5/jarvis` (d294840) | limpia · TC ok · 1146/1146 | Ninguno. | 1205/1205 |
| 5 | `p5/captados` (505a603) | limpia · TC ok · 1195/1195 | `src/components/inicio/tablero-hoy.tsx`: decide cifras. Hoy sigue compacto y las colas «Atención humana» y «Captados para derivar» siguen archivadas. Captados solo había cambiado la bajada de esa cola; el texto nuevo («pidieron o aceptaron la llamada») pasó al comentario de `src/lib/hoy/colas.ts`. En `src/lib/asistente/catalogo.ts` quedaron las entradas de los dos paquetes. | 1286/1286 |
| 6 | `p5/cerebro` (1ac5e64) | limpia · TC ok · 1159/1159 | Ninguno. | 1331/1331 |
| 7 | `p5/bots` (f9d9f03) | limpia · TC ok · 1150/1150 | `agentes/page.tsx`: decide plantillas-arreglos (un solo agente Civil con `areasParaElegir`) y se suma la prop `pestana` de bots. `menu-mas.tsx`: decide jarvis (un solo Jarvis, «Jarvis · los cuatro perfiles»); Biblioteca y Comparar usan `enlaceBotIa` de bots. En `catalogo.ts` y `middleware.ts` quedaron las rutas de los dos paquetes (`/api/cerebro/informe-semanal` y `/api/agentes/entrenamiento/latido`). | 1367/1367 |

Al final `npm run lint` no dio avisos ni errores, y `npm run build` terminó bien (salida 0).

## Qué no entró

Entraron las siete ramas. **Ojo:** todas, salvo jarvis, tienen veredicto «corregir» en `/home/user/p5/hallazgos-0612.json`. Esos hallazgos **no se arreglaron en esta vuelta**, que fue solo de integración. Van al paso siguiente del guion («arreglos de lo que marcaron los revisores»). Los de gravedad alta:

| Paquete | Hallazgo pendiente |
|---|---|
| cifras | Jarvis cuenta «esperan» con `metricas.atencion.requiere_humano ?? 0` (`src/lib/jarvis/servidor.ts`), no con `leerQuienesEsperan`. Hoy y Jarvis pueden mostrar dos N distintos para «Responder a N personas». Si la lectura falla, Jarvis dice «Todo al día». |
| chats-arreglos | `taparDatosEnTexto` deja pasar DNI y teléfonos escritos con puntos (`src/lib/bases/datos-excel.ts`). |
| plantillas-arreglos | Penal sigue apareciendo para crear o reactivar líneas en Configuración › Perfil › Líneas. Tres de los cuatro `TemplatePicker` no mandan el perfil a `/api/plantillas/opciones`. |
| bots | El anonimizador deja pasar un nombre que abre la oración. «gana biblioteca:X@N» puede activar una versión sin evaluar (media-alta). |
| captados | El camino «aceptó la propuesta» capta respuestas que rechazan la llamada (`src/lib/captacion/prueba.ts`). |

La lista completa, con los de gravedad media y baja, está en `hallazgos-0612.json`.

## Migraciones, en orden de aplicación

No chocó ningún número y no hubo que renumerar. El prefijo 0511 repetido (cuatro partes) ya estaba así antes. Ninguna está aplicada en la base real. Se aplican con el OK de los dueños y con cero campañas enviando.

| # | Archivo | Paquete | Nota |
|---|---|---|---|
| 1 | `0665_plantilla_preferida_y_revision.sql` | plantillas-arreglos (modificada) | Agrega `elegir_plantilla_preferida`, solo para service_role. |
| 2 | `0666_penal_unificado_en_civil.sql` | plantillas-arreglos (modificada) | Después de 0665. Pendiente de la revisión: las identidades pasan a Civil aunque su contacto quede en Penal. Antes, el dueño redirige o desconecta el número de Penal en Meta. |
| 3 | `0667_civil_line_id.sql` | ya estaba | Opcional, según plantillas-arreglos. |
| 4 | `0670_captado_con_prueba.sql` | captados | Va **antes** de publicar el código de captados. |
| 5 | `0675_bots_por_rubro_y_entrenamiento_semanal.sql` | bots | Repetible (`add column if not exists`). |
| 6 | `0680_recordatorios.sql` | cifras | |
| 7 | `0681_indices_velocidad_hoy.sql` | cifras | Índices. |
| 8 | `0682_indice_fallidos_campana.sql` | cifras | `create index concurrently`: va **fuera de una transacción** y aparte de 0681. |
| 9 | `0685_jarvis_reabrir_plantilla.sql` | jarvis | De la entrega del 05/12, sin cambios. |
| 10 | `0686_bandeja_pedido_codigo.sql` | jarvis | |
| 11 | `0690_cerebro_vivo.sql` | cerebro | |
| 12 | `0691_cerebro_informe_cron.sql` | cerebro | Necesita 0690. Sin ella, la ruta contesta 503. |

## Qué no se probó

- Pruebas de integración con PostgREST (`tests/integracion/correr.sh`): no se corrieron en esta vuelta.
- Las migraciones juntas sobre una base descartable: cada paquete probó las suyas por separado, pero no se corrieron las doce en fila.
- Nada se abrió en la Preview ni contra la base real.
