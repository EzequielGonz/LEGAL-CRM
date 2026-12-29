# Crítica de diseño (naksha:design-critique, modo captura) · 11/12

Capturas reales de VITA en escritorio (main 36bebf4, recorrido QA). Sin datos de prospectos en este archivo.

## Heurísticas (Nielsen)
| # | Heurística | Nota | Qué se ve |
|---|---|---|---|
| 1 | Estado del sistema | ⚠ | Hoy tarda 16,8 s en la primera entrada; Casos cerrados 15,9 s y Recuperar 16,4 s; el resto 2,5–5 s sin aviso de carga claro |
| 2 | Lenguaje del usuario | ⚠ | Menú «Contactos» abre una pantalla titulada «Prospectos»; error «131042» a la vista |
| 3 | Control y libertad | ⚠ | Dos franjas de aviso fijas arriba de cada pantalla, sin cerrar |
| 4 | Consistencia | ✗ | Las franjas cambian de ancho y estilo entre pantallas (Chats centradas y angostas; Hoy y Contactos a lo ancho). Jarvis aparece 3 veces en Hoy (barra, botón grande y burbuja) |
| 5 | Prevención de errores | ⚠ | En «Para decidir» cada fila tiene dos acciones parecidas («Resolver acá» y el botón) |
| 6 | Reconocer antes que recordar | ⚠ | Pestañas de Contactos sin ninguna marcada mientras se ve la lista general |
| 7 | Flexibilidad y eficiencia | ✗ | Chats abre en «Todos los chats», no en «Esperan tu respuesta»; Contactos abre en «Todos» (12.942) ordenados por «Sin contactar»; buscar pide botón |
| 8 | Estético y minimalista | ✗ | Saludo enorme, avisos repetidos, columna de chats angosta con filtros en tres renglones y media pantalla vacía |
| 9 | Recuperarse de errores | ⚠ | «3 problemas frenan la operación» sin decir cuáles en la franja; texto cortado («Entrar a») |
| 10 | Ayuda | ✓ | «Ver cómo se usa», modo tutorial y Ctrl+K a la vista |

## Arreglos propuestos, en orden
1. Un solo aviso del sistema por pantalla, compacto, igual en todas, que se pueda cerrar por el día y que diga cuál es el problema.
2. Jarvis en un solo lugar (burbuja + Ctrl+K); fuera el botón grande de Hoy.
3. Chats: abre en «Esperan tu respuesta», filtros en una línea, lista más ancha, pestañas alineadas.
4. Contactos: título igual al menú, pestaña marcada, abre en «Esperan a una persona», buscar al escribir, teléfono legible.
5. Hoy: saludo chico, una acción por fila, sin textos cortados, cifras que no se contradigan.
6. Velocidad: primera entrada a Hoy, Casos cerrados y Recuperar (más de 15 s) y el corte de /api/inbox.
