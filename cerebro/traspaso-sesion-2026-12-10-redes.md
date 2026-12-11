# Traspaso · sesión «Plan de contenido para redes» · 10/12/2026 (noche)

Para retomar después de compactar o en una sesión nueva. Rama: `claude/wizardly-fermi-7gul13` (LEGAL-CRM y las 4 landings). PR de cerebro: EzequielGonz/LEGAL-CRM#109 (borrador, sin suscripción a avisos).

## Órdenes del dueño de hoy (ya en ORDENES.md, reglas 16 y 17)

1. Por rubro y por día: 3 reels, 1 carrusel, 1 post y 2 historias. Motor propio, todo gratis. Sin bocetos ni consultas: Claude decide y revisa. Objetivo: clientes orgánicos ya.
2. Una tarea diaria hace el contenido del día y lo programa para el día siguiente, hasta el 23/12.
3. **Primero el motor de reels al máximo** (animación, 3D, guion, retención). Recién después se produce.
4. SEO de las 4 landings sin tocar nada visual, para Buenos Aires. Search Console no le interesa.
5. Usar conectores de diseño, video e imagen (solo los gratis) y las skills de «mentes» (10x-Team, 16-minds).
6. Hay otra sesión trabajando el panel («Panel integration y correcciones»): no pisarla. No subir a main del CRM ni tocar `src/`.

## Hecho y comprobado

| Qué | Estado |
|---|---|
| Guía de producción | `docs/redes/diario/BRIEF.md`: formato del plan, prohibiciones, horarios, cierre «Escribinos PALABRA al WhatsApp» (+ primer comentario con el enlace de la landing) |
| Alojar y programar | `docs/redes/diario/publicar.py`: copia a las landings, respaldo de main, push, espera 200 y arma `programar.json`. **Sin probar con piezas reales** |
| Tarea diaria | Tarea programada «Redes: contenido diario de las 4 marcas», todos los días a las 15:17 (BA); creada el 10/12. Sigue `docs/redes/diario/TAREA-DIARIA.md`. **No produce si no existe `docs/redes/diario/motor/LISTO.md`**. El dueño ya le sumó los conectores (Metricool, Supabase, JurisprudenciaARG) |
| Voz gratis | edge-tts es-AR (Tomás y Elena) anda con el parche de certificado del proxy (ver BRIEF y el encargo del motor). ElevenLabs: 36.828 de 40.000 caracteres usados; no alcanza |
| Metricool | Nada programado del 10/12 al 25/12 en VITA (comprobado) |
| Dato clave | Comentarios y mensajes de IG/FB **no llegan a los bots**: en la base solo hay identidades de WhatsApp. El código ya procesa mensajes de IG y Messenger (`src/lib/webhooks/process.ts`), pero en Vercel solo hay variables de página e IG de Civil y Penal, y los comentarios no se procesan. Falta: permisos y revisión de la app en Meta (dueño), variables por marca (dueño) y código de comentarios (Claude, cuando termine la otra sesión) |
| SEO | Search Console: GSC Wizard pide pago y search-visibility-kit no tiene credenciales. No hace falta (el dueño no lo quiere) |

## En curso (equipos en segundo plano, modelo de primer nivel)

| Equipo | Entrega | Dónde |
|---|---|---|
| Motor de reels v2 | `reel.py <plan> <id>`, render en lote, revisión automática, `GUIONES.md` (guía de guion para retener), 4 reels de prueba con hoja de contactos. No marca LISTO: lo revisa Claude | `docs/redes/diario/motor/` |
| Motor de estáticos v2 | `estaticos.py <plan> [marca]` (carruseles, posts e historias con Playwright), pruebas | `docs/redes/diario/motor/ESTATICOS.md` y `prueba-estaticos/` |
| Calendario y guiones | `SERIES.md` (ya está), `CALENDARIO.md` del 11 al 24/12 y `2026-12-11/plan.json` | `docs/redes/diario/` |
| SEO local | Auditoría, JSON-LD, títulos, sitemap, robots, llms.txt, noindex de `/redes/`. Rama `seo/local-ba-1012` en cada landing, respaldo y main. Informe en `docs/seo/INFORME-2026-12-10.md` | las 4 landings |
| Revisión con mentes (16-minds) | **Hecha.** Plan 4–5/10. Conclusiones aplicadas: cierre a WhatsApp, escena de dolor en el segundo 1, personaje fijo con capítulos, 3 reels como prueba de ganchos, medir el 3D. Ver BRIEF.md › «Revisión de 5 mentes» | `docs/redes/diario/BRIEF.md` |

## Qué sigue (en orden)

1. Al terminar el motor: mirar las 4 hojas de contactos con Read, criticar en serio y, si hace falta, pedir otra vuelta. Recién cuando esté a nivel, crear `docs/redes/diario/motor/LISTO.md` con lo que se revisó.
2. Revisar el SEO en los dominios reales y anotar versiones en AHORA.md.
3. Producir el primer día con el motor listo: plan, render, revisión, `publicar.py` y Metricool (`getScheduledPosts` antes). Lo que quede corto lo hace la tarea diaria.
4. Cuando termine la sesión del panel: código para que comentarios y mensajes de IG/FB lleguen a los bots (respuesta pública y privada), más el prompt para Claude in Chrome con los pasos de Meta.
5. Actualizar `cerebro/AHORA.md` (fila Redes y Landings) y `bitacora.md`.

## Herramientas usadas

Supabase (lectura), Metricool (`getScheduledPosts`), Vercel (variables, solo nombres; logs de build), ElevenLabs (consumo), tareas programadas, subagentes Opus, skills 10x-Team y 16-minds.

## Estado de 10x-Team

`.10x/` (estado, traspaso, ADR-001 y decisión de CTO). El encuadre de 10x-Team pide preguntar y aprobar por fases, pero manda ORDENES.md regla 16: sin bocetos ni consultas.
