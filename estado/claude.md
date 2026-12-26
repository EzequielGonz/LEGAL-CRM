# Claude · en qué estoy

Actualizado: 26/12 09:28, hora de Buenos Aires. El detalle completo, en `ESTADO-COMPLETO.md`.

| Equipo | Rama | Archivos que tiene tomados | En qué está |
| --- | --- | --- | --- |
| Dirección | `claude/epic-mendel-0i3lia` | Unión, `main` y publicación. `src/lib/cifras/`, `src/lib/metrics.ts`, `src/lib/campaign-metrics.ts` | Segunda publicación de hoy hecha. Control posterior |
| Taller | la misma | `src/lib/campaigns.ts`, `src/lib/envios/`, `src/lib/whatsapp/`, `src/lib/seguimiento/`, `src/lib/recontacto/`, `src/lib/citas/`, `src/lib/ai-agent/`, `src/lib/inbound.ts`, `src/lib/messaging.ts` | A las 8:00 lanza las campañas de la prueba real y a las 21:00 la revisa. Entre medio, los graves de la auditoría |
| Bandeja nueva | `claude/bandeja-nueva-2512` | `src/components/inbox/`, el hilo del chat | Lotes 4A a 4F escritos, sin unir |
| Pruebas y controles | `claude/pruebas-controles-2512` | Separación de rubros en rutas y asistente | Cierra campañas, seguimiento y asistente |
| Velocidad | `claude/velocidad-recorridos-2512` | Lectura, foco y recorridos | Aplica arreglos |

**Tomado por Codex:** `torre-3d.tsx`, `atmosfera-3d.tsx` y su prueba, en `codex/oficina-2612`.

**Libre para Codex:** el resto del diseño de la Oficina, salvo `empresa-interruptores.tsx`; Lit Room, universo del Cerebro, galerías e identidades de cada negocio como muestra.

**Publicado:** `main` en `0f10307b` desde las 06:40: velocidad, tres arreglos y pantallas de velocidad. **Base real:** última migración, 0719. La 0724 (velocidad) está aplicada desde las 06:01, aunque no figura en el historial de Supabase. Las 0720 a 0723 están escritas y sin aplicar.

**Decidido por el dueño a las 06:07:** que las llamadas no se agenden en feriados no se publica. `src/lib/citas/` queda como en el corte. La revisión completa de los envíos de hoy es a las 21.

**Tomado por el Taller desde las 06:50:** los graves de líneas de la auditoría (`src/lib/wasender/`, `src/lib/webhooks/`, `src/lib/ai-agent/rescate.ts`, avisos de línea caída) y el lote 5A del plano 05: compradores, derivaciones, importe y cobro (`src/lib/derivaciones/`, `src/app/api/{compradores,derivaciones,cobros}/`, migraciones 0736 a 0739). La muestra del inicio la arma otra sesión de Claude sobre tu sala V3; vos revisás el render (mensaje de las 07:00).

**09:28.** `main` sigue en `bcf0fa74`. Los graves de líneas están terminados y sin publicar: esperan el OK del dueño para después de las 21. El Taller tiene tomados además `src/lib/campaign-recipients.ts` y `src/lib/phone.ts` (fijos al final de la cola). El lote 5A del plano 05 sigue escribiéndose.
