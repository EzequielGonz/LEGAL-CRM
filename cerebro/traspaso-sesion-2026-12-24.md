# Traspaso · 24/12/2026 (22:55 UTC) · salto visual del panel

Rama: `claude/laughing-gates-d39826` (PR 118). El dueño pidió seguir en otro chat.

## Qué quiere el dueño (textual, 21/12)

- «entra a mi opera y fijate, es un desastre el diseño. te di artefactos y referencias»
- «nada de textura. las cartas genéricas, el panel completo genérico, no hay animaciones, no hay vida, no hay gráficos, no hay nada nada nada nada»

Traducción: lo publicado el 21/12 fue orden y prolijidad, no el cambio que pidió. Quiere un salto que se vea en todo el panel: textura, tarjetas con carácter, movimiento y gráficos, a partir de sus referencias. No vender otro retoque como rediseño.

## Estado

| Qué | Estado |
|---|---|
| PIN en Lit Room, universo 3D, botones y tarjetas, Hoy | Publicado el 21/12 en main `ed130cf`; 2493 pruebas en verde, tipos, lint y build; Vercel READY |
| Main de hoy | `5fee5e9` (23/12, otra sesión, Codex: recepción de WhatsApp). No revisado ni comprobado en Vercel en esta sesión. La rama todavía no lo tiene: traerlo antes de tocar código |
| Rediseño visual | **Sin empezar.** No hay código posterior a `ed130cf` en esta rama |
| Pruebas de integración | No se corrieron para la ola 3 |
| Revisión del código del universo y los botones | Solo un barrido del diff, no lectura a fondo |

## Fallas vistas en su Opera (21/12), sin arreglar

Solo se vieron `/perfiles`, `/cerebro` y `/hoy?perfil=juridico`.

| Pantalla | Falla | Dónde mirar |
|---|---|---|
| `/perfiles` | «3 cambios de código esperan tu permiso»: cajas grises planas con texto oscuro sobre fondo oscuro | `src/components/oficina/permisos-codigo.tsx`; usa `cz-card` y `cz-btn`, que parecen definidas solo en `cerebro.css` y `oficina.css` (causa probable, sin confirmar) |
| `/perfiles` | Título de Automotores Kocos subrayado y el de VITA no; «Lo resuelvo yo» en tres renglones; insignias desparejas; números planos | |
| `/cerebro` | Barra «Preguntale / Enseñale / Ordenale» casi sin estilo | `src/components/cerebro/barra-mando.tsx`; las clases `cz-mando` y `cz-neu` aparecen en `funcional.css` (solo bajo `.czf`) y en `archivo/centro.css` (archivado). No se sabe si ya estaba así antes del 21/12 |
| `/cerebro` | Casi todos los nodos dicen «sin dato» (solo Mapa muestra número); el buscador no tiene borde visible | Causa sin investigar |
| `/hoy` | Tarjetas planas con un 0 y «Ver la lista»; círculos «?» enormes; ningún gráfico; «Lo resuelvo yo» en tres renglones | |

Sin mirar: `/login` con la escena nueva, Oficina, Chats, Campañas, Resultados, Laboratorio, Jarvis, Salud.

Pendientes menores de Hoy: `hoy-bento` repite «Lo demás de la pantalla sí se leyó» si fallan dos lecturas; los enlaces de grupo quedan dentro de «Ver más», cerrado.

## Referencias que dio

| Referencia | Dónde |
|---|---|
| Lit Room | PC: `C:\Users\kevin\wt-inicio3d\.referencias\lit-room.html` |
| Night Garden Path | PC: `C:\Users\kevin\Downloads\` («Night Garden Path (Copy).html») y copia en `C:\Users\kevin\wt-oficina` |
| Office Designer | Repo: `docs/referencias/office-designer/office-designer.zip`; PC: `C:\Users\kevin\wt-oficina\.referencias\office-designer.html` |
| Su chat de Codex con exigencias de diseño | Enlace en `cerebro/conversaciones/2026-12-19.md` (no se abrió en esta sesión) |
| «y habia otro artefacto mas» | No identificado |

Gustos: `cerebro/DUENO.md`. Guía: `cerebro/diseno-panel.md`.

## Qué sigue

1. Traer main a la rama.
2. Arreglar las fallas de la tabla (chico, va directo).
3. Mirar en pantalla las tres referencias y las pantallas que faltan.
4. Rediseño: es grande, así que va con las 3 líneas de la regla 3 y su «dale». Propuesta: hacer primero una pantalla real (Hoy) con textura, gráficos con datos reales y movimiento, y mostrarle la captura antes de llevarlo al resto.
5. Mirar capturas antes de publicar. El 21/12 se publicó sin verlo en pantalla.
6. Resto de la ola 3: `cerebro/plan-ola3-2026-12-21.md` (3.1 auditar `codex/oficina-render`, 3.2 migración del plan de obra, 3.3 a 3.5).

La autorización «subi todo a produccion» cubrió la ola 3 ya publicada.

## Quedó suelto

- Ramas remotas ya integradas: `codex/ola3-pin-litroom`, `codex/ola3-universo`, `codex/ola3-botones`. Trabajo parcial: `claude/ola3-universo`, `claude/ola3-botones-tarjetas`.
- PC: copias `wt-pin-litroom`, `wt-universo`, `wt-botones` y 4 informes de OpenCode sin leer en `C:\Users\kevin\opencode-informes\ola3-*.md`.
- La PC no estaba conectada a esta sesión al cerrar.
- Tarea «Redes: contenido diario»: la corrida del 24/12 falló por límite de uso. Su propio texto dice que se apaga después del 23/12, pero sigue encendida porque no llegó a correr.
- Tarea «Oficina · procesar tareas»: la última corrida (21/12) está frenada esperando un permiso o respuesta del dueño en su sesión.
