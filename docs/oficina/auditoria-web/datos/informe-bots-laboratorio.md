# Auditoría web · Bot IA, Laboratorio, Biblioteca y Jarvis (28/11)

Recorrido en navegador real sobre producción, solo lectura. Sin datos de personas.

## Qué se abrió

- `/laboratorio`: las 4 pestañas de rubro a 1440, más 1024, teléfono y modo claro. Cada selector, los ejemplos, «Crear rol nuevo» (con plantilla, sin guardar), «Usar en una campaña», «Pedir mejora», el diálogo de «Archivar» (cerrado con Escape), «Comparar dos roles», «Ver el detalle técnico», «Laboratorio del bot» interno en los 4 perfiles, «Ver comparativa» y «Ver y editar contenido de v2».
- `/agentes` (Jurídico) y `/panel/{coberturas_medicas,agencia_0km,marketing}/agentes` a 1440; Jurídico y Marketing también a 1024 y teléfono. «Más opciones» y sus 5 botones (solo abrir), «Pedir un cambio al bot» (abre Jarvis, cerrado con Escape).
- `/biblioteca-agentes` en los 4 rubros (con y sin `?perfil=`).
- `/comparacion-agentes` sin parámetro, con parámetro válido y con uno inválido.
- `/asistente` a 1440, 1024, teléfono y claro, y con `?pedido=` (no se envió nada).
- Cruces de rubro: `/agentes` con Marketing activo, `/panel/marketing/agentes` con Jurídico activo, `/panel/juridico/agentes`.

## Qué no se pudo cubrir

- Todo lo que escribe: simular (el ayudante corta el POST), guardar ficha, crear o archivar rol, aplicar rol, publicar agente, crear versión, generar informe, correr evaluación, mandar algo a Jarvis, responder la propuesta pendiente.
- No se abrió la base: lo que depende de datos (por ejemplo, de qué rubro es una base) queda marcado «sin comprobar».

## Hallazgos (de mayor a menor)

### Alto
1. **El Laboratorio de verdad está escondido.** Lo que cambia al bot real (instrucciones «El bot de hoy», versiones, modelo, prueba en una campaña, rol por base) está detrás de «Ver el detalle técnico» → «Laboratorio del bot». Arriba queda lo liviano. `src/app/laboratorio/page.tsx:43`.
2. **«Publicar un agente» no llega al bot.** Los agentes de la biblioteca están «v1 · preparado», «Sin evaluación todavía. Sin asignación: no responde». Publicar exige una evaluación que el Laboratorio no ofrece, y aun publicado no responde sin asignación. La fase se cerró el 25/10. `laboratorio-herramientas.tsx:117`, `src/lib/agentes/servicio.ts:108`.
3. **El «Agente principal» (base común de los 4 rubros) se puede publicar o pausar desde la pestaña de cualquier rubro.** `laboratorio-herramientas.tsx:147`.
4. **Dos selectores de rubro en la misma pantalla.** Con la pestaña de arriba en Jurídico, el laboratorio interno puede estar en Marketing: se editan las instrucciones de un rubro mirando las cifras de otro.
5. **«Calidad del rol» da un diagnóstico falso.** Tres de los cuatro roles en uso (uno en 8 campañas) figuran «1 de 4: falta saludo, falta pedir datos, falta no prometer». Busca palabras sueltas solo en el texto del rol; no mira la base general ni la ficha, que es donde está eso. `src/lib/laboratorio/calidad-rol.ts:60-75`.
6. **Las cifras del bot no coinciden entre pantallas.** Bot IA de Marketing: «271 conversaciones · 7 captados»; Laboratorio de Marketing: «12 atendidas · 0 captados». Jurídico 285/26 contra 121/18. El puntaje usa todo el historial y no dice el período. `src/components/agentes/puntaje-bots.tsx:45`.
7. **El selector de modelo tiene unas 40 opciones con nombres repetidos** («Gemini 4» cuatro veces, «Gemini 2.5 Rápido» tres, «Gemini» a secas). No se puede saber cuál se elige.
8. **Siempre abre en Jurídico.** Con Marketing activo, `/laboratorio` abre la pestaña de Jurídico y `/comparacion-agentes` manda a `/agentes` (Jurídico). `laboratorio-simple.tsx:59`, `src/app/comparacion-agentes/page.tsx:7`.
9. **En «Probar conversación» de Marketing aparecen los casos de control de Jurídico, Coberturas y Autos.** `agentes-etapa3.tsx:185`.

### Medio
10. Todo está duplicado: cinco probadores, tres lugares para roles, dos para la ficha, dos para las instrucciones, dos asistentes, tres «pedir mejora» que van a lugares distintos.
11. «Pedir mejora» del rol queda anotado en una lista que ninguna pantalla muestra. `laboratorio-simple.tsx:395`.
12. La frase «Todavía hay pocas charlas con alguna de las dos versiones…» sale en los 4 rubros y no va a cambiar: la v1 ya no atiende.
13. «Otros proveedores de IA»: «para más adelante, todavía sin conectar», con el nombre de una variable del servidor en pantalla.
14. «Comparar dos roles» arranca con A y B iguales («Bot general»); con un solo rol por rubro casi no hay qué comparar.
15. «Usar en una campaña» ofrece campañas finalizadas.
16. La Biblioteca dice que nada responde «hasta levantar la pausa general», que no existe desde el 15/11. En «Últimos cambios» lista los 4 rubros dentro de cada perfil.
17. Jarvis: «Mensajes de la semana 513» y, al lado, Jurídico 514 y Enviados 514.
18. Jarvis: «Chats que piden una persona», nombre que se cambió el 13/11 por «Oportunidades reales».
19. `/api/jarvis/parte` tarda unos 9 s en cada pantalla del perfil (el globo de Jarvis).
20. En Marketing, «Roles por base» lista 47 bases, cada una con su selector. En Jurídico hay tres bases con el mismo nombre.
21. En el teléfono el Laboratorio mide unas 16 pantallas de alto solo en la parte simple.
22. Jerga: «gemini-3.8-flash (gemini_api)», «Clave (minúsculas, números y guion bajo)», «PIN», «W01…C18», «Agente Civil (civil)», «Agente «agencia_0km» v1», «migracion».

### Bajo
23. Si falla la red, el error sale en inglés («Failed to fetch»).
24. Horas en dos formatos («10:21 p. m.» y «21:30»); «Lo creó panel.», «Lo creó asistente.».
25. Quedaron en el historial dos roles «PRUEBA AUDITORÍA 27/11» archivados.
26. El orden de rubros cambia entre las pestañas y el detalle técnico.
27. En Autos hay una base llamada «vita» (sin comprobar si es de ese rubro).
28. Rutas: `/panel/juridico/agentes` y `/comparacion-agentes?perfil=x` dan 404.
29. «5 personas esperan que le respondan» (va «les»).

## Cómo debería quedar el Laboratorio

Una pantalla por rubro, dentro del perfil, con cuatro bloques y nada más:

1. **Cómo viene** — una sola cifra por período, la misma que en Bot IA y Resultados, con el período a la vista.
2. **Qué sabe y cómo habla** — instrucciones, ficha y roles, cada uno en un solo lugar, con «rige hoy» marcado.
3. **Probar** — un solo probador: mensaje, rol opcional, versión opcional. Muestra la respuesta y con qué piezas se armó.
4. **Cambiar** — versión nueva, probarla, usarla. Un solo historial que diga quién cambió qué y permita volver atrás.

Sacar de la vista (archivar, no borrar): publicar agentes de la biblioteca, otros proveedores, casos de control, selector de 40 modelos (dejar 2 o 3 con nombre claro). «Calidad del rol» tiene que evaluar el bot completo (base + ficha + rol) o salir. «Pedir mejora» tiene que tener una bandeja visible o ir directo a Jarvis.

---

## Segunda pasada (29/11, 00:44 UTC): se repitió todo el recorrido

Se volvieron a correr `lab1`, `lab2`, `lab3`, `ag1`, `ag2` y `as1` (las salidas del 28/11 quedaron como `*-2811.json`). Sin errores de JS ni 5xx. Los hallazgos 1 a 29 se vieron otra vez igual, con estas precisiones:

- **5 (Calidad del rol):** hoy Jurídico, Coberturas y Autos dan «1 de 4» y Marketing «4 de 4». Los tres primeros son los roles que usan las campañas.
- **8 (abre en Jurídico):** la pestaña se recuerda en el navegador (`laboratorio-simple.tsx:72`), no sigue al perfil activo. La primera vez abre en Jurídico aunque el perfil activo sea Marketing.
- **6 (cifras):** Bot IA de Jurídico 285 conversaciones y 26 captados (sin período); Laboratorio 119 atendidas y 18 captados (30 días); tablero de arriba 66 (esta semana). Tres números para lo mismo en dos pantallas.

### Hallazgos nuevos

30. **(Alto) El simulador simple de Jurídico prueba siempre el bot Civil.** No hay selector de área y el servidor toma la primera (`src/app/api/laboratorio/simular/route.ts:35`). Penal no se puede probar desde ahí; sí desde «Probar el bot real» de Bot IA.
31. **(Medio) Jarvis general muestra una propuesta pendiente de mandar un mensaje real a un prospecto de Jurídico, sin fecha.** Está el nombre de la persona y el texto a la vista en la pantalla de los cuatro perfiles. No se tocó. Sin comprobar desde cuándo espera.
32. **(Medio) Informe de mejoras de Marketing:** el último es del 14/11 y dice «60 conversaciones leídas · 119 con respuesta de la persona», que no cierra.
33. **(Medio) Cajas pastel** en el tablero del Laboratorio y en Jarvis general: es lo que el dueño rechazó el 27/11. El Laboratorio además se ve distinto a Bot IA (otro fondo, otros botones, sin menú del perfil).
34. **(Medio) Carga:** `/laboratorio` tarda 6 a 7 s y hace 11 pedidos al abrir (los 3 períodos del conocimiento y el historial de los 4 rubros, aunque el detalle esté cerrado); ninguno pasa de 1,6 s. Bot IA tarda 15 s en quedar quieta la primera vez por `/api/jarvis/parte` (9,3 s).
35. **(Bajo) En el teléfono** hay botones de 16 px y 38 px de alto y una casilla de 20 px en el detalle técnico.
