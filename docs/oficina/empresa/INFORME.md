# Oficina · Empresa de agentes · Informe (11/12)

| Estado | Qué |
| --- | --- |
| Especificado | Pedido del dueño y decisión del jurado: turnos con cupo, presupuesto por tarea antes de arrancar, corte duro, revisor distinto, todo por el botón del dueño. |
| Implementado | Motor, rutas, tablero y migración 0705, en la rama `p6/empresa` (ver `ENTREGA.md`). |
| Probado | Controles de abajo. Sin llamadas reales a ninguna API ni a la base de producción. |
| Publicado | No. Commit en la rama, sin push. |
| Habilitado | No. La migración no está aplicada y la empresa arranca apagada. |

## Qué se probó

- `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit` y `npm run lint`: sin errores.
- Pruebas unitarias: 1714 de 1714, con 20 nuevas de la empresa (topes, pausa por los bots, cupo diario, prioridad por rubro, revisor distinto en cada piso y tipo, «nada sale sin botón», lectura de fuentes con los archivos reales de `reviews/` y `cerebro/08`).
- `npm run build`: compila, con las dos rutas nuevas.
- Migración 0705 en una base local de prueba: ver `MIGRACIONES.md`.

## Qué no se probó

- Ningún turno de punta a punta: `correrTurno()` y las rutas no se corrieron contra Gemini, Claude, GitHub ni Supabase.
- La tarea programada (la base local no tiene pg_cron).
- El tablero no se miró en un navegador.
- La ruta de Claude Code después de extraer el agente: compila y las pruebas pasan, pero no se usó en pantalla.

## Costo con los topes por defecto

| | Por mes | Por día (mes / 30) |
| --- | --- | --- |
| Gemini | hasta USD 5 | hasta USD 0,17 |
| Claude | hasta USD 30 | hasta USD 1,00 |
| Total | hasta USD 35 | hasta USD 1,17 |

Por tarea, estimado: texto o análisis, unos USD 0,003 de Gemini más unos USD 0,05 de la revisión de Claude; código, hasta el tope de USD 0,40. Con 2 tareas por turno y 29 latidos por día, el cupo diario corta mucho antes de que se usen todos los turnos.

## Qué falta para encenderla

1. Aplicar 0705 (ver `MIGRACIONES.md`).
2. Tener en Vercel la clave de la API de Claude, la de Gemini y `CRON_SECRET`. Para las tareas de código, además, el token de GitHub del panel.
3. Probar con «Correr un turno ahora» una vez, con la empresa apagada (el botón corre igual), y mirar la Bitácora y «Para tu OK».
4. Si está bien, prender el interruptor.
