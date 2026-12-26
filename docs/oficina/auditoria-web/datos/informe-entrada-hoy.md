# Auditoría en navegador · zona «Entrada y día a día»

Producción, 28/11/2026, 1440×900 y 1024×800, modo oscuro y claro. Solo lectura. Sin datos de personas.

## Cobertura
- /login (sin sesión, oscuro y claro), /inicio (redirige a /perfiles), /perfiles (tarjetas, lápiz, tres puntos, 1024).
- /hoy en los 4 rubros: bento, «Para decidir», franja de estado, «Ver más», las dos colas con `todo=1`, anclas, Jarvis (3 botones), tema, menú plegado. Clics reales solo en Jurídico; en los demás, lectura.
- /resumen (cifras, «Resolver acá» abierto y cerrado, anillos, 1024).
- /resultados en los 4 rubros: 5 períodos y las 8 vistas (11 combinaciones por rubro).
- Menú superior y «Más» de los 4 rubros: 40 a 43 destinos por rubro abiertos uno por uno (166 cargas), sin errores de JS, consola ni 4xx/5xx.
- Cruces de rubro, perfil inválido y 404.
- Sin cubrir: escribir en el login, cerrar sesión, guardar en el lápiz, «Ocultar por hoy», «Anotar», «Sí, confirmar», «Tomar el chat», «Descartar», «Cerrar descartes» (son acciones). Modo teléfono. Estado «Todo al día» de Hoy (ningún rubro lo tiene hoy).

## Hallazgos (por gravedad)
### Alto
1. «Esperan respuesta» no coincide entre pantallas. Jurídico: Perfiles 14, Resumen 14, Jarvis 14, Hoy 2, lista de Chats «Te escribieron» 4, lista «Esperan a una persona» 14. Coberturas 2 contra 1, Autos 4 contra 1, Marketing 5 contra 3. Reproducido.
2. En /resumen, «Resolver acá · Responder a 14 personas» abre 4; «Responder a 4» (Autos) abre 0; «Responder a 5» (Marketing) abre 0; «Responder a 2» (Coberturas) abre 1. Reproducido dos veces.
3. El aviso «Cambiar el código» (arriba de todas las pantallas) lleva a /configuracion#acceso, que es de Jurídico: desde Coberturas, Autos o Marketing se termina en Ajustes de Jurídico y el perfil activo queda cambiado a Jurídico. Además el grupo «Acceso, PIN y sesiones» queda cerrado.
4. Estado de Marketing contradictorio: Resumen «0 alertas de Salud», Hoy «3 líneas con problema. Sin línea de WhatsApp», Salud «Un problema frena el trabajo» (una línea por QR desconectada).
5. «Comparar agentes» (Más) no existe: redirige a Bot IA. La orden del 27/11 pide que funcione dentro de Bot IA.

### Medio
6. Hoy sigue siendo decoración arriba y trabajo abajo: cifras repetidas (24 aparece 4 veces, 72 y 514 tres), «Tu semana, en cajitas» con las cajas pastel que el dueño rechazó, tres botones de Jarvis, y las listas quedan detrás de «Ver más».
7. «Ver las 24 personas» de Captados lleva al ancla de la otra lista (#hoy-cola).
8. La esfera de Jarvis tapa el texto de la caja «Captados» («de 72 que escribieron»).
9. Chips de pendientes en /perfiles sin enlace; «(26 en total)» junto a «24 sin derivar» sin explicar.
10. «Más» conserva «Asistente general» (orden 27/11: sale del menú) y Biblioteca/Comparar fuera de Bot IA; tarjetas «Bot IA» y «Ajustes» vacías; «Cambiar de perfil» repetido.
11. Resultados: «0 de 1» cuando no hubo contactados; chip «Primer mensaje» en las cuatro tarjetas.
12. Hoy: «Escribieron 4 de 0 contactados» (Coberturas).
13. /api/jarvis/parte tarda 9,2 a 9,7 s al entrar a cada perfil (4 de 4).
14. «Atención humana» incluye a quien solo mandó una reacción o un gracias.
15. A 1024 las filas de las colas quedan apretadas: nombres cortados y texto en columna angosta.
16. Login todavía con la lámpara y dice «PIN»; el aviso dice «código de ingreso».

### Bajo
17. Entrar directo a /hoy?…&todo=1#hoy-cola no baja hasta la lista (Jurídico, lista a 1.991 px).
18. ?perfil inválido muestra Jurídico sin avisar.
19. «Derivar» abre la ficha (no deriva); en Perfiles, los captados de Jurídico abren /prospectos/ID y los demás /ficha/ID.
20. «Mensajes enviados 514» (Resumen) y «Contactados 514» (Hoy) para el mismo dato; la nota de pausa de campaña a mano se muestra tal cual («ad», «domingo»); base de Marketing con la fecha dos veces; última base de Autos se llama «vita».
21. /bandeja y /biblioteca-agentes sin título de pestaña propio ni ítem activo en el menú.

## Lo que anda bien
Sin errores de JS ni 4xx/5xx en 166 cargas; Hoy pinta los datos en 1,4 a 1,6 s; Resultados coincide cifra contra lista en las 44 combinaciones; modo claro y oscuro se guardan; Escape cierra Jarvis, «Más», lápiz y tres puntos; sin desbordes a 1440 ni 1024; 404 con salida.
