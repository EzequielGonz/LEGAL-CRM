# QA del panel completo · 11/12/2026

**Versión:** producción, recorrido sobre main `36bebf4`; Oficina y error #418 revalidados en main `235edf3`.
**Modo:** solo lectura (GET en el navegador, `select` en la base, sin datos de prospectos).
**Informe:** `reviews/qa-2026-12-11.md`.

## Qué decidimos

1. **P0 · VITA (B1):** con Gemini en 402 el chat pasa bien a una persona, pero el cierre automático de descartes lo cierra a las 6 h sin que nadie haya contestado. Hay que impedir que `cerrarDescartesAutomaticos` cierre chats que esperan a una persona sin respuesta saliente, y probarlo.
2. **P0/P1 · Oficina (B2, B5):** la caída «al entrar» se explica por la carga diferida del 3D fuera de toda barrera de errores. Si un trozo no baja, cae a `error.tsx`. Arreglo: barrera afuera del `dynamic`, pasar a «liviano» si falla la carga y manejar `webglcontextlost`.
3. **P1 · Campañas:** el tope diario pausa Meta para siempre (B4). El freno 131049 está sin probar con una tanda real (B3). Hay 18 retenidos del webhook sin revisar (B6).
4. **Compuertas:** typecheck y unitarias en `aplicar.yml`. Además, humo de Playwright contra la Preview con escrituras bloqueadas y la Oficina terminando en «liviano» ante fallas.
5. **Plan recomendado:** opción B (3–4 días). La opción C necesita antes una base de prueba separada de producción.

## Qué no se hizo

- Pruebas de integración con Docker.
- Prueba en un iPhone real o en una GPU real.
- Ningún cambio de código.
