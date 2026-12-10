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
