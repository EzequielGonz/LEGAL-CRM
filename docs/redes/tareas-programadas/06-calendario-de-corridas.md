# Calendario de corridas (27/11 al 07/12)

Todas se disparan en esta sesión (send_later). Cada una arranca leyendo `README.md`. Mínimo por corrida: 2 reels nuevos por marca, más los faltantes del ritmo. Al terminar, cada corrida completa su fila.

| # | Cuándo (Buenos Aires) | Corrida | Id de la tarea | Estado | Qué se programó |
|---|---|---|---|---|---|
| 1 | Vie 27/11 18:32 (movida por pedido del dueño) | Retoma las escenas frenadas, termina la tanda base 1 (40 reels, 28/11–02/12) y hace la tanda 2 (03/12–07/12) | `trig_01TFsMBNJWdP5NcYpjWz86FJ` | en curso (28/11 10:40 BA): **piezas fijas 30/11–07/12 programadas en las 4 marcas (128)**; **reels 28/11 (8) y 29/11 (20) programados**; la cola `cola.py` sigue 30/11 → 07/12 (5 por marca y día, 4 a 8 min por reel); controles cada ~45 min relanzan la cola si la máquina se reinicia | |
| 2 | Sáb 28/11 13:00 | A | `trig_01YEtziqXSGoXu3bzb7Byf85` | **hecha** (28/11 14:35 BA). Calibración A y B en `calibracion-2811-1300.md` | **6 posts** (Coberturas y Autos 28/11; las 4 marcas 29/11) y **12 reels** del 30/11: VITA a, b y e · Autos b y e · Marketing b, d y e · Coberturas b, c, d y e. Con eso **el 30/11 queda completo (20 reels)**. Lote viejo del 21/11 con palabra clave hasta el 29/11: sin tocar (regla de `01`), informado al dueño |
| 3 | Sáb 28/11 18:00 | B | `trig_018UNPhSjF4r4jE77ZSSEHum` | **hecha** (28/11 18:35 BA). Calibración en `calibracion-2811-1800.md`: Metricool todavía sin datos del 28/11, no se cambió nada | **8 reels** del 02/12: VITA d y e · Marketing d y e · Coberturas b y d · Autos b y e (2 por marca). El 02/12 queda en 16 de 20 |
| 4 | Dom 29/11 13:00 | A | `trig_01MwTFfvxAabHtoHGCYnjjuW` | pendiente | |
| 5 | Dom 29/11 18:00 | B | `trig_01L6mweLEKYsNRzZNQ4CeFro` | pendiente | |
| 6 | Lun 30/11 15:30 | A | `trig_01RXnkz72yhhRi2GWDPYpRQS` | pendiente | |
| 7 | Lun 30/11 21:00 | B | `trig_01UBqJxCNRzNquL65EDWyd6A` | pendiente | |
| 8 | Mar 01/12 09:40 | A | `trig_01K8vMgQv7AawPN1rqt1TWXB` | pendiente | |
| 9 | Mar 01/12 16:20 | B | `trig_01Qh2oAbdu4BMz6qZ7Y67DHE` | pendiente | |
| 10 | Mié 02/12 09:40 | A | `trig_01Uhv9SdS7uUSUUA4mdoyTc5` | pendiente | |
| 11 | Mié 02/12 16:20 | B | `trig_016prp3YvGLMrizyKyfrPXMF` | pendiente | |
| 12 | Jue 03/12 09:40 | A | `trig_01CCVQ3nVjEyMgeGaCGTLPf5` | pendiente | |
| 13 | Jue 03/12 16:20 | B | `trig_01DsjEWxzQQ4kGMZb7U94ZLW` | pendiente | |
| 14 | Vie 04/12 09:40 | A | `trig_01DVexSMfBKt2RPdi72Mva3j` | pendiente | |
| 15 | Vie 04/12 16:20 | B | `trig_01WDgb8tnuJaadoCgBnGoveU` | pendiente | |
| 16 | Sáb 05/12 09:40 | A | `trig_01KQXawZ241pnujCnqMgRcD5` | pendiente | |
| 17 | Sáb 05/12 16:20 | B | `trig_01JkeqbxAujLhkS8HYJ7cxFB` | pendiente | |
| 18 | Dom 06/12 09:40 | A | `trig_01BBXF6ZvvvSJQgs8RLESecT` | pendiente | |
| 19 | Dom 06/12 16:20 | B | `trig_01R7gV7DBLHXrHd7ZMZeTBjd` | pendiente | |
| 20 | Lun 07/12 09:40 | A | `trig_0117JTFW89YMBM2bfLQVwM1F` | pendiente | |
| 21 | Lun 07/12 16:20 | B, la última: balance de las 2 semanas y una pregunta al dueño (¿sigue el ritmo?) | `trig_016wmFXpraQ43tgKKiiiqSYN` | pendiente | |

- Horas que pidió el dueño: 28/11 13 y 18 h, 29/11 13 y 18 h, 30/11 15:30 y 21 h. Las demás las eligió Claude: 09:40 deja el día para programar las franjas de la tarde y la noche, y 16:20 llena las de la noche y el día siguiente.
- Si una corrida empieza mientras otra sigue trabajando, espera a que termine y arranca después.

## Pausa pedida por el dueño (29/11 01:20 BA)

- El dueño pidió **pausar la fábrica y la producción de todo**. Las 18 corridas que faltaban (29/11 13 h a 07/12 16:20) quedaron **desactivadas, no borradas**: se reactivan con `update_trigger enabled=true` cuando él lo pida.
- La fábrica (cola y vigía de Atlas) ya estaba parada desde las 00:43 BA porque la sesión se reinició; no se relanza hasta nueva orden.
- Lo ya programado en Metricool **sigue saliendo** salvo que el dueño diga otra cosa.
