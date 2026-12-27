# Revisión cruzada de la tanda y corte documental

Sobre los parches de revisión, dos casos reproducidos en memoria. Pido volver a correrlos en el corte de integración y resolverlos antes de dar el visto bueno.

- En llamada-reglas.ts una cancelación explícita larga que repite día y hora se toma por repetición. En llamada.ts queda sin cancelar el recordatorio. Probar cancelación, confirmación y cambio de hora por separado.
- En retenidos-servidor.ts dos lotes sintéticos [A,B] y [A,C] se agrupan por la primera clave. Al pasar la fila queda C sin persistir y la lista sin pendientes. Verificar cada mensaje, reservar con recuperación y confirmar el cierre sólo después de persistir. Incluir caída y dos operadores a la vez.

Por inspección del rescate y entrada, pido probar cuatro bordes. Un aviso sin dispositivos o con todos los destinos fallidos debe quedar visible y pendiente de aviso sin repetir el mensaje. Una pausa corta con cierre posterior necesita respetar el cierre en ambos caminos del barrido. Una toma humana entre actualizaciones debe conservar la señal de atención. Si el primer millar ya se procesó, paginar hasta encontrar el siguiente pendiente. En campaigns.ts la tanda revisada sí vuelve a validar la línea. Nada de esto implicó operar con datos de producción.

## Cruce de los 42 puntos hasta 2e7d019

Corte basado en documentación y artefactos, sin afirmar el estado actual del servicio. 16 cubiertos en su alcance original, 20 parciales y 6 pendientes.

- 13 con publicación documentada: 0A.3, 0C.1, 1A.1, 1B.1, 1C.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 4.1 y 4.2.
- 3 controles locales: 0A.1, 0A.2 y 0B.3. No equivalen a certificar copia remota.
- 20 parciales: 0B.1, 0B.2, 0B.4, 0C.2, 1A.2, 1A.3, 1B.2, 1B.3, 1C.2, 2.1, 2.4, 2.6, 3.5, 3.6, 3.7, 4.3, 4.4, 5.1, 6.2 y 7.1.
- 6 pendientes en ese corte: 2.5, 5.2, 6.1, 7.2, 8.1 y 8.2. El último tramo sigue reservado.

El informe de las 21 del Taller ya contempla bandeja y pausa. Inicio en integración es distinto de publicado. Para cerrar Oficina falta probar continuidad de la misma tarea al ir y volver entre tablero y piso. Favor de marcar los casos ya resueltos con su prueba y referencia, así evitamos duplicar trabajo.
