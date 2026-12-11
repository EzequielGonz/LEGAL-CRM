# Etapa 7 · Informe del 11/12

## Estado por punto

| Punto | Especificado | Implementado | Probado | Publicado | Habilitado |
| --- | --- | --- | --- | --- | --- |
| Diseño, VITA y Oficina (6a1f34b3) | Sí | Sí | Sí | Sí, READY | Sí |
| Cerebro nuevo (db08c6e3) | Sí | Sí | Sí | Sí, READY | Sí |
| Claude en el panel (0eededd0) | Sí (orden 19) | Sí | Sí | Sí, READY | Interruptor presente; uso en navegador no comprobado |
| Pantallas y velocidad (ff773100) | Sí | Sí | Sí | Sí, READY | Sí, no vistas en navegador real |
| Claude Code en el panel (orden 20) | Sí | En curso | No | No | No |

## Qué se probó

- 1.637 pruebas unitarias en verde.
- Typecheck, lint y build en verde.
- Base: migraciones 0700 y 0701 aplicadas; 13 de 14 del plan (falta la 0691).
- Clave de API de Claude cargada; 13 modelos listados desde la API; gasto del mes en USD 0 al comprobar.

## Qué no se vio

- Las pantallas nuevas en un navegador real.
- La Oficina en un equipo real.
- El interruptor «Usar Claude» en uso real (no se probó una respuesta de punta a punta desde el panel).


---

## Claude Code dentro del panel (rama p6/code)

### Etapa 7 · Informe (Claude Code en el panel)

| Estado | Qué |
|---|---|
| Especificado | Pedido del 11/12 (ORDENES 20), parte B |
| Implementado | Pantalla `/claude-code`, rutas, agente con herramientas de GitHub, publicar con respaldo, descartar, historial, migración 0701 |
| Probado | Typecheck de la app y de las pruebas, lint, 1637 pruebas unitarias (21 nuevas en `tests/unitarias/claude-code.test.ts`), build de producción |
| Publicado | No (commits locales en la rama p6/code) |
| Habilitado | No: falta aplicar 0701 y cargar `GITHUB_TOKEN_PANEL` |

## Pruebas nuevas (sin llamadas reales a APIs)

Rutas del repo (fuera del repo, claves, zonas protegidas), detección de claves, nombres de rama y respaldo en hora argentina, diff (patch de GitHub, diferencia entre textos, contexto, comparación), validación de entradas de herramientas (incluidas las cortadas por el streaming anticipado), reemplazo único, lectura numerada, confirmación de publicar, fila de gasto con origen `code`, instrucciones del agente y forma de la migración.

## Qué no se pudo probar

- Llamadas reales a Claude y a GitHub (sin claves en este entorno, y por regla).
- La migración 0701 contra una base (no se aplica).
- La pantalla en un navegador real (solo build).
- Fusión con main protegido y estados de Vercel reales.

## Costo esperado

Lo que gaste cada pedido según el modelo elegido: cada paso del agente es una llamada (lee el contexto acumulado de ese pedido, con caché del prompt). Un pedido chico (leer 3-5 archivos y editar uno) suele quedar en centavos a decenas de centavos de dólar con un modelo de primer nivel; uno grande puede pasar el dólar. Todo cuenta contra el mismo tope de USD 100 por mes de Claude y se ve por mensaje en la charla.


---

## Modo «Agente» de Claude (rama p6/agente)

| Estado | Qué |
|---|---|
| Especificado | Pedido del 11/12 (ORDENES 19 y 20) y sus dos ampliaciones (preparar desde el panel, Gemini, todo el panel, SQL de lectura; letra del saludo, modelo equilibrado, subtítulo) |
| Implementado | Pestañas Agente / Chat simple, ruta «Preparar agente», sesiones de Managed Agents con el repo montado, canal en vivo, confirmación con botón, herramientas propias y del panel, presupuesto por sesión, migración 0704 |
| Probado | Typecheck de la app y de las pruebas, lint, pruebas unitarias (22 nuevas en `tests/unitarias/claude-agente.test.ts`), build de producción, revisión de la pantalla con 21st check |
| Publicado | No (commit local en la rama p6/agente) |
| Habilitado | No: falta aplicar 0704 y tocar «Preparar agente» |

## Pruebas nuevas (sin llamadas reales a APIs)

Confirmación obligatoria (comandos comunes pasan; base, mensajes, campañas, borrar y gastar esperan el botón; claves y main se bloquean; push solo a la rama de la sesión), definición del agente (bash con `always_ask`, herramientas propias, skills, red limitada, sin IDs de modelo en las instrucciones), tope de gasto (presupuesto por sesión acotado por lo que queda del mes, montos en centavos, delta para `claude_gasto`, modelo equilibrado por familia), tapado (claves, datos personales, filas de SQL con columnas personales, pasos que se muestran), validación del SQL de lectura y armado de pasos desde los eventos.

## Qué no se pudo probar

- Llamadas reales a Anthropic: preparar (agente, entorno, bóveda, subida de skills), sesiones, canal en vivo, presupuesto alcanzado.
- La inyección del token por la bóveda y el push a GitHub desde el contenedor.
- La migración 0704 y la función de SQL de lectura contra una base.
- Duración real del canal en vivo en Vercel (se reconecta cada ~4,5 min).
- Pruebas de integración con Docker dentro del contenedor.
- La pantalla en un navegador real (solo build y revisión estática).

## Riesgo que queda

El clasificador mira el texto del comando: un script escrito y después ejecutado puede saltearlo. Lo acotan la red limitada del contenedor, que el contenedor no tiene claves de la base ni de Meta, las instrucciones del agente y que publicar en main solo existe por el botón. El token de GitHub puede subir a cualquier rama que su permiso alcance.

## Costo esperado (lista de Anthropic)

Tiempo de sesión USD 0,08 por hora activa, tokens al precio del modelo y búsquedas web a USD 10 cada 1000. Una sesión de código de 20 a 30 minutos: unos USD 0,04 de tiempo más entre USD 0,50 y 3 de tokens con Opus (menos con Sonnet). Cada sesión corta en su presupuesto (USD 5 por defecto) y todo suma al tope de USD 100 por mes.
