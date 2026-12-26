# Líneas por QR: qué arreglar antes de volver a conectarlas (26/12)

Lo encontró la revisión independiente de la tanda del 26/12. Las cuatro líneas por QR están sin sesión y apagadas (comprobado en la base 09:33), así que hoy no afecta a nadie. **No reconectarlas hasta que esto esté publicado.** Los cambios de 1 a 3 se probaron en una copia; falta escribir sus pruebas y revisarlos.

| # | Qué pasa | Dónde | Arreglo |
| --- | --- | --- | --- |
| 1 | Marketing, tras un corte: con el presupuesto listo, el bot dice que está en preparación y no lo manda | `src/lib/ai-agent/rescate.ts`, antes de `runAgentTurn` | Si es Marketing y no está cerrado, `entregarPresupuestoPendiente` primero. Ojo: toca también el rescate de la línea oficial |
| 2 | Con la IA sin crédito, al volver la línea los chats pasan a un bot que no puede contestar | `src/lib/wasender/entrada.ts`, `botContesta` | Exigir también `!(await geminiFrenadoPorCredito())` |
| 3 | Si vuelven varias líneas juntas se devuelven más chats de los que se contestan: quedan sin respuesta los que más esperaron | `src/lib/wasender/entrada.ts`, `retomarCortesPendientes` | Cortar la vuelta cuando una línea ya usó el lugar de ese latido |
| 4 | Modo prueba, dos mensajes seguidos mientras sale el presupuesto: sale el documento y ninguna respuesta | `src/lib/wasender/entrada.ts` con `agent.ts` (el turno que cede el lugar) | No tomar el chat si ya entró un mensaje más nuevo. Sin probar |
