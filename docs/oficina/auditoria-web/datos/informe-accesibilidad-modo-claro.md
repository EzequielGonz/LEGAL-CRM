# Accesibilidad y modo claro · informe de la zona

Auditoría en navegador real (Playwright + axe-core 4 inyectado + medición de contraste por píxeles con sharp), producción, solo lectura. Objetivo: WCAG 2.2 AA. Sin datos personales.

## Resumen

- Alcance: 4 rubros, 27 a 31 rutas por rubro en modo claro; Jurídico y Marketing completos en oscuro; pantallas generales (/perfiles, /cerebro, /oficina, /laboratorio, /asistente, /resumen, /login).
- Veredicto: **PASA CON OBSERVACIONES**. La base está bien hecha (foco, teclado, diálogos, movimiento reducido, etiquetas, encabezados). Lo que falla es puntual, pero dos cosas se ven a simple vista: texto invisible y pantallas que no tienen modo claro.
- Aviso para el resto de la auditoría: `abrir({claro:true})` **no activa el modo claro**. El panel no mira la preferencia del sistema; el modo se guarda en `localStorage["panel-modo"]`. Acá se forzó con un script de inicio. Quien haya usado solo `claro:true` vio el modo oscuro.

## Graves (se ven y molestan)

1. **/perfiles en modo claro: el título principal no se lee** (1.4.3). «¿Con qué perfil trabajás?» queda azul oscuro sobre fondo azul oscuro, contraste 1,1:1. La pantalla sigue oscura pero el título toma el color de texto del modo claro. Origen: `src/app/vivo.css:42` (`color: var(--d-texto)`) dentro de `.escena-oscura` (`src/app/perfiles/page.tsx:39`).
2. **/resumen en modo claro: el antetítulo «Los cuatro perfiles,» no se lee** (1,06:1). Mismo origen: `src/app/vivo.css:39`.
3. **/asistente en modo claro: el título «Charlas recientes» no se lee** (1,17:1, confirmado por axe). `src/components/asistente/charlas-anteriores.tsx:75` usa `text-slate-900` sobre el escenario oscuro de Jarvis.
4. **Seguimiento en modo oscuro (los 4 rubros): el cuadro «El seguimiento funciona solo» queda claro con letra clara.** Párrafo 1,68:1 y título 2,57:1. `tema-premium.css:194` oscurece `.bg-emerald-50` pero no `bg-emerald-50/60` (`src/components/seguimiento/followup-panel.tsx:76`).
5. **Seis pantallas no tienen modo claro**: /perfiles, /resumen, /laboratorio, /asistente (y la ventana de Jarvis que se abre desde cualquier pantalla), /cerebro, /oficina y /login. El botón dice «Modo oscuro: apagado» y la pantalla sigue oscura. De ahí salen los puntos 1 a 3.

## Medios

6. **Cajitas pastel** (lila, rosa, menta, arena, celeste: `--vv-violeta` y compañía, `src/app/vivo.css:16-23`) en Hoy, Chats, Resultados, Resumen, Jarvis, Laboratorio y Cerebro, en los dos modos. Son los «pastel de colegio» que el dueño no quiere. El contraste del texto adentro cumple; el problema es de gusto y de coherencia con el resto del panel.
7. **Modo claro en Coberturas y Autos: el botón principal no llega a AA.** Texto casi negro sobre verde (3,5 a 4,2:1) o azul (3,3 a 4,4:1). En Jurídico (dorado) y Marketing cumple. `src/app/premium.css:553-555` (`--pm-sobre-acento` fijo).
8. **/meta/lineas: la línea inactiva se atenúa entera al 60 %**, incluido el aviso rojo «faltan variables…» (3,06:1) y el botón «Activar», que parece deshabilitado y no lo está (3,26:1). `src/components/perfiles/profile-settings.tsx:169`.
9. **Hoy: «2 urgentes, primero»** sobre el vidrio de colores, 12 px, 3,5:1 en los 4 rubros y los dos modos. `src/app/vivo.css:217`.
10. **/perfiles: bajada de cada tarjeta** (blanco al 88 % sobre el degradado dorado/verde), 3,1:1. `src/app/vivo.css:252`.
11. **Laboratorio: las pestañas de perfil están mal armadas para lector de pantalla** (4.1.2, 1.3.1). `ul role="tablist"` con `li` adentro: axe marca `aria-required-children`, `aria-required-parent` y `listitem`. `src/components/laboratorio/laboratorio-simple.tsx:125-130`.
12. **Contactos: 26 casillas con rol inválido.** `label` con `role="cell"` / `role="columnheader"`. `src/components/contactos/tabla-contactos.tsx:101,116`.
13. **Jarvis: etiqueta de perfil** blanca sobre rosa, 10,9 px, 2,88:1. `src/components/jarvis/jarvis-vivo.css:494`.

## Bajos

14. Textos grises chicos entre 3,4 y 4,4:1: antetítulo «Tu semana,» de Hoy en claro (3,9), contador junto al título en Chats en claro (4,05), cifras de Bot IA en claro (4,42), notas de /oficina y /cerebro (3,4 a 3,8), bajada y «Cerrar sesión» de /perfiles en oscuro (3,5 a 3,8), etiqueta verde de Marketing › Prioritarios (4,02).
15. Salto de encabezados (h1 → h3) en Bases y en Líneas de Meta, los 4 rubros.
16. /login sin `<main>` ni regiones; no se vio una zona de aviso (`role="alert"`) en reposo.
17. /cerebro: `aria-label` en un `<p>` sin rol (lo ignoran los lectores).
18. Foco dorado de 2 px sobre superficies claras dentro del modo oscuro (atajos de Hoy, cajitas): 1,2 a 1,9:1 contra la superficie propia. Se ve por el borde oscuro de alrededor, pero es justo.
19. Animaciones que no paran (manchas de fondo, nubes, 70 estrellas en Cerebro) sin botón de pausa propio. Con «reducir movimiento» del sistema paran todas.
20. El primer ingreso con el sistema en claro abre igual en oscuro (decisión del 13/11; se anota por si se quiere respetar la preferencia del sistema).
21. En /perfiles los botones dicen «Editar Estudio Jurídico VITA» pero «Más acciones de Estudio Jurídico» (uno nombra la marca y el otro el rubro).

## Lo que anda bien

- **Teclado**: salto al contenido primero, menú, encabezado y contenido en orden lógico; 200 paradas recorridas sin ningún control sin indicador de foco ni foco escondido.
- **Diálogos**: «Más», Jarvis (botón y orbe) y «Nueva cita» tienen rol, nombre, foco adentro al abrir, no dejan escapar el Tab, cierran con Escape y devuelven el foco al botón.
- **Nombres**: axe no encontró botones, enlaces ni campos sin nombre en ninguna de las 184 cargas. Los íconos del menú y de /perfiles tienen `aria-label`.
- **Pestañas del panel**: son enlaces dentro de `nav` con nombre («Vistas de Contactos») y `aria-current` en la activa. Correcto.
- **Encabezados**: un solo h1 por pantalla en todas; título de pestaña distinto por pantalla («Marca · Pantalla»).
- **Movimiento reducido**: con la preferencia activada no queda ninguna animación corriendo en 11 pantallas.
- **Zoom**: a 640 px y 320 px de ancho (200 % y 400 %) no aparece desplazamiento horizontal en 14 pantallas.
- **Modo claro del panel de trabajo** (Hoy, Chats, Contactos, Campañas, Bases, Resultados, Bot IA, Ajustes, Salud, Redes, Wasender): sin fondos que quedaron oscuros por error ni texto invisible. Lo oscuro que queda son botones primarios y la escena de bienvenida, que es intencional.
- Sin errores de JS, de consola ni respuestas 4xx/5xx en toda la recorrida.

## Notas de la herramienta

- axe-core: reglas wcag2a, wcag2aa, wcag21aa, wcag22aa y buenas prácticas. Dejó unos 5.000 textos como «no se puede determinar» (degradados, vidrio); esos se midieron por píxeles, pero solo la parte visible sin desplazar (el panel desplaza dentro de `main`).
- No se probó con un lector de pantalla real (NVDA/VoiceOver). Recomendado para Chats y la ficha.
- No se comprobó: mensajes de error de formularios y avisos al guardar (requieren enviar), campañas (solo mirar), teléfono en modo claro.

## Herramientas usadas

Skill `kocos-crm-diseno-y-accesibilidad` (criterios y tokens), Playwright con el ayudante `nav.js`, `axe-core` del repo inyectado en la página, `sharp` del repo para leer píxeles. Scripts en esta carpeta: `barrido.js`, `pixeles.js`, `teclado.js`, `interaccion.js`, `movimiento.js`, `fotos.js`.
