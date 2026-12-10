# ADR-001: Motor de reels propio y gratis

**Estado:** Aceptada · **Fecha:** 2026-12-10 · **Feature:** redes-diarias

## Contexto
El dueño pidió 3 reels, 1 carrusel, 1 post y 2 historias por marca y por día, sin pagar nada. Rechazó los reels anteriores por genéricos, sin gancho y con voz lenta. ElevenLabs no tiene crédito.

## Decisión
- Motor en HTML, Canvas/SVG y Three.js donde suma, renderizado con Playwright y ffmpeg en la máquina de la nube.
- Voz edge-tts es-AR a 1,15–1,2x, con silencios recortados y subtítulos atados a los tiempos reales del audio.
- Alojamiento en `public/redes/diario/` de cada landing (main, con respaldo).
- Programación en Metricool desde una tarea diaria.

## Alternativas consideradas
| Alternativa | Por qué no |
|---|---|
| Generadores pagos (Kling, Veo, Runway) | El dueño no autoriza pagos |
| ElevenLabs | Le quedan unos 3.200 caracteres en el mes |
| 1 reel por marca por día (lo que recomendaron las 5 mentes) | El dueño pidió 3. Se usan como prueba de ganchos |

## Consecuencias
- WebGL corre por software: hay que medir el tiempo por reel y limitar el 3D a lo que suma.
- Los comentarios de Instagram no llegan a los bots: el cierre manda a WhatsApp hasta conectar Meta.
