# Arnés del Cerebro y caídas del panel (12/12)

## Problema (leído en código y base)
- El núcleo común existe (`src/lib/cerebro/nucleo`): Jarvis, chat, agente, Claude Code y Oficina LEEN el contexto, pero casi nunca ANOTAN. Bitácora en producción: 1 fila en toda la noche.
- Causa: cada pieza anotaba solo en casos puntuales (Jarvis con propuestas, chat con consultas de datos, Claude Code con herramientas).
- Los bots de WhatsApp no anotaban nada; ante la falla final dejaban a la persona sin respuesta (VITA-02).
- El control de sesión cortaba a 3 s sin respaldo: con la base cargada se caía todo el panel con 503 (PC-01/PO-02).

## Decisión
| Opción | Veredicto |
|---|---|
| A. Anotar siempre en cada respuesta, texto genérico sin datos personales | Elegida: simple, mismo `anotarAlTerminar` (con `after`) |
| B. Resumen diario por proceso programado | Después, si la bitácora queda ruidosa |
| C. Bus de eventos nuevo | Descartada: abstracción de más |

- Sesión: TTL 60 s, tope 4 s con un reintento, y gracia de 10 min con la última versión conocida. Riesgo aceptado: tras «cerrar en todos los dispositivos», otra instancia puede aceptar una cookie vieja hasta 60 s (antes 30 s) o, solo con la base caída, hasta 10 min.
- Bots: tras la derivación por falla, se manda `cierreDeReserva` (como en el tope) y se anota en la bitácora con pieza `panel`.
- Modelo: corte por llamada de 20 s a 30 s; webhook y latido con `maxDuration` 120.

## Pendiente
- Mostrar «Lo que pasó» de la bitácora en Hoy.
- Respaldo de Claude para los bots ante 402 de Gemini: tiene costo, se consulta al dueño.
- Cancelar de verdad la llamada a Gemini al cortar (abortSignal).
