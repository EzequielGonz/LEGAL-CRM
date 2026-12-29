# Órdenes 23 y 24 del dueño (19/12) · entrega

Rama `fix/ordenes-23-24-1912`. Sin migraciones.

## Orden 23 · «ese freno sacalo. que automaticamente se vuelva a intentar en 4 dias»

**1. El 131049 ya no frena nada.**
- `src/lib/envios/freno-131049.ts`: fuera `FRENO_131049`, `TEXTO_FRENO_131049`, `desdeFreno131049` y `evaluarFreno131049`. Quedan `es131049`, `esReintentable131049`, `puedeReintentarLimitados` y la nota del botón.
- `src/lib/oficina/empresa/arnes.ts`: el 131049 deja de ser alarma (`alarmaDeDia` mira solo el rojo y las bajas). Queda un aviso informativo (`avisoDeLimitados`, 30 % o más) que no frena, no pausa ni baja el cupo.
- `src/lib/cerebro/orquestador.ts`: el jefe de captación ya no veta por «campañas frenadas por Meta»; la orden de campaña nueva ya no lo menciona; el aviso de pausas viejas por 131049 dice que ese freno ya no existe y que se pueden reanudar.
- Lo único que frena solo una campaña sigue siendo la calidad roja de la línea en Meta.

**2. Reintento automático a los 4 días.**
- Reglas puras en `src/lib/envios/reintento-131049.ts` y etapa del latido en `src/lib/envios/reintento-131049-servidor.ts`. Se llama desde `/api/campaigns/tick` cada 10 minutos (minuto `% 10 === 3`).
- Elige filas de `campaign_contacts` en «fallo» con 131049, rechazadas hace 96 h o más y como mucho 14 días. Las vuelve a «pendiente» **en su misma campaña**, así que salen por la misma línea y el mismo rubro. La nota dice «Vuelto a la cola solo a los 4 días: Meta lo había limitado (131049). Reintento automático N de 2. Antes: …».
- Límite: como mucho 2 reintentos por persona en cada campaña, sin migración, contados con `attempts` (las llamadas reales a Meta). Con 3 llamadas ya no se reintenta. Encima sigue el tope de 3 mensajes sin respuesta por persona del motor.
- Campañas:
  - Archivadas y de Wasender: nunca.
  - Pausadas (por los dueños o por calidad roja): la fila vuelve a la cola pero la campaña **no** se reanuda.
  - Terminadas: se reabren a «en curso» solo para esas filas. El resto ya no está pendiente, y el motor las vuelve a cerrar solo al terminar.
- Ventana, calendario, topes diarios de la campaña y de la línea, calidad roja y pausa general: los aplica el motor al enviar. Con la pausa general puesta, la etapa no toca nada.
- Campañas de la empresa («Cerebro · »): lo que vuelve a la cola sale del mismo cupo de 100 del perfil, cada rubro por su lado.
- Cada tanda queda en `ops_change_log` (`actor: latido`, `action: campana_reintento_131049_auto`), solo con conteos e ids de campañas.
- Antibucle: no toca `segundo-intento.ts` ni `MAX_TRANSIENT_ATTEMPTS`.

## Orden 24 · «dale 100 mensajes de tope maximo a cada perfil»
- `ARNES.topePorPerfilDia = 100` reemplaza los escalones `[50, 100, 250, 500, 1000]` por línea. Se eliminan `escalonDeLinea`, `historiaDeLinea` y `enviadosHoyEnLinea`; la historia diaria se sigue guardando como dato.
- `cupoDeHoy(calidad, tierMeta)`:
  - roja o desconocida: 0;
  - verde o amarilla: 100 (la amarilla ya no reduce ni frena campañas nuevas);
  - nunca más que la mitad del límite de Meta para el número, si se conoce.
- Lo usado hoy por el perfil (`consumoHoyDelPerfil` + `consumoDelPerfil`) es lo mayor entre lo que el arnés autorizó hoy y lo que salió hoy más lo que espera en la cola de las campañas «Cerebro · » en curso del rubro. Así cuentan las campañas de días anteriores y los reintentos automáticos. Si no se puede leer, se toma como agotado y no sale nada.
- Recontacto y campaña nueva comparten el mismo 100 (`repartirCupoDelPerfil`): si los dos tienen a quién escribir, la nueva se guarda la mitad y lo que uno no usa lo toma el otro.
- Se actualizaron los textos: «El perfil ya usó sus 100 mensajes de hoy», los cargos de la Oficina y el cerebro.

## Extra · el motivo real cuando ninguna línea sirve
`motivoSinLinea` (orquestador) reemplaza «No se pudo leer el estado de la línea». Ejemplos:
- «La línea de Kocos Marketing está apagada (Meta: …).»
- «La línea de Automotores Kocos tiene calidad roja en Meta.»

También cubre el perfil sin líneas, la calidad que Meta todavía no informa, la pausa, la falta de plantilla y el cupo usado. Lo usan el arnés (`motivoSinLinea` en la entrada), la mano de campañas y los votos del directorio.
