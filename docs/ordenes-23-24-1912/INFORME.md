# Informe · órdenes 23 y 24 (19/12)

| Estado | Qué |
|---|---|
| Especificado | Órdenes 23 y 24 del dueño y el extra del motivo real (`ORDENES.md`, traspaso del 19/12) |
| Implementado | Rama `fix/ordenes-23-24-1912` (ver `ENTREGA.md`) |
| Probado | Tipos, lint, 2203 pruebas unitarias y build, todo en verde en la copia aislada |
| Publicado | No: sin push, sin merge y sin desplegar |
| Habilitado | No: nada se aplicó en la base ni en Vercel |

## Pruebas nuevas o cambiadas
- `tests/unitarias/reintento-131049.test.ts` (nuevo):
  - elegibilidad a las 96 h y tope de 14 días;
  - solo «fallo» con 131049;
  - 2 reintentos como máximo;
  - nota;
  - campaña archivada, pausada, terminada, borrador y de Wasender;
  - rubro por área;
  - cupo por perfil sin mezclar rubros;
  - tope de la tanda;
  - guardas de la etapa (sin borrar, sin reanudar, `ops_change_log`, sin datos de personas);
  - el antibucle no se toca.
- `tests/unitarias/oficina-arnes.test.ts`:
  - 100 por perfil;
  - la amarilla no reduce y deja lanzar;
  - el 131049 no frena aunque sea el 100 %;
  - `consumoDelPerfil`;
  - el motivo real sin línea;
  - solo el rojo y las bajas son alarma.
- `tests/unitarias/cerebro-orquestador.test.ts`:
  - cupo restante de 100;
  - `repartirCupoDelPerfil`;
  - `motivoSinLinea`;
  - órdenes que se reparten el 100;
  - el directorio ya no veta por 131049 y lanza con línea amarilla;
  - el motivo real en una orden con línea roja.
- `tests/unitarias/urgentes-1012.test.ts`: las 4 pruebas que fijaban el freno se reemplazaron por una que fija que ya no existe. Las demás de 131049 siguen igual.
- `tests/unitarias/jarvis-sin-ia-1112.test.ts` y `antibucle-envios.test.ts`: ajustados al texto y a los campos nuevos.

## Lo que no se probó
- La etapa contra la base real: no se escribió nada en producción.
- La lectura de solo consulta del 19/12 a las 15 UTC muestra que hoy entrarían 818 filas:
  - 330 en 3 campañas **pausadas** (Jurídico civil y Coberturas). Quedan pendientes y no se reanudan.
  - 488 en 2 campañas **terminadas**, que se reabrirían: Jurídico civil con 476 (rechazos del 05 al 09/12, límite de 200 por día) y Coberturas con 12.
  - A 60 filas por tanda cada 10 minutos.
  - **Conviene que los dueños sepan esto antes de publicar.**
- `consumoHoyDelPerfil` y la consulta de la etapa con el filtro `campaigns!inner(...)` no se corrieron contra la base. El mismo patrón ya se usa en `en-vivo.ts` y `jarvis/servidor.ts`.
- Hallazgo previo, sin cambio: `npx tsc -p tests/tsconfig.json` no revisa las pruebas, porque hereda `"exclude": ["tests"]` del tsconfig raíz. Con una configuración aparte, las pruebas tocadas acá compilan sin errores; quedan errores de tipos viejos en otras pruebas que no se tocaron.
