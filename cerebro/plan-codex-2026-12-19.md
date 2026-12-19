# Plan de Codex (chat «@GitHub…codex/fondo», 12/12 al 17/12) y su estado al 19/12

Fuente: chat compartido por el dueño el 19/12. Lo que sigue es el plan acordado con Codex, las correcciones del dueño y cómo se reparte hoy.

## Correcciones del dueño en ese chat

- Orden: primero todo lo visual y lo armado; la empresa autónoma al final; el arnés presente desde el principio.
- Ingreso con **dos botones: «Panel» y «Empresa autónoma»**. El CRM conserva su organización; la Oficina queda como apoyo para revisar tareas y detectar errores.
- Todo en una sola rama con vista previa antes de publicar.
- Las auditorías del panel se corren **con Gemini**, no con Claude (sin crédito en la API de Claude).
- Campañas: solo se pausan solas por calidad roja de Meta (hecho y publicado por Codex, main `2c46ccf1`).
- Separar «Mi trabajo», «Con IA» y «Empresa»; mostrar quién cerró y si se derivó.
- Nada de diseño «de dibujitos»: UI premium, sobria, institucional, con jerarquía y movimiento cuidado.
- 19/12: la autonomía de la empresa se prendió por pedido del dueño (reemplaza «solo un botón inactivo»).

## Los 8 pasos y su estado

| Paso | Estado 19/12 | Quién |
|---|---|---|
| 1. Terminar la vista previa y los dos botones de ingreso | Rescate sin OpenAI en `fix/preview-rescate-1912`; botones, a Codex con la pantalla de inicio | Claude + Codex |
| 2. Auditoría del CRM con Gemini | Hecha (bandeja `fd43b8ba`, 16/12): 5 prioridades | Gemini |
| 3. Circuito comercial (primer mensaje → captación → derivación → resultado) | En el rescate de la vista previa + contador «Piden hablar con alguien» en Hoy | Claude |
| 4. Diseño de todas las pantallas | Pantalla de inicio estilo «Lit Room» | Codex |
| 5. Oficina, edificio, ciudad | Estilo «Night Garden Path» | Codex |
| 6. Arnés que conecte Cerebro, memoria, Graphify, Jarvis y Oficina | Pendiente | — |
| 7. Cerebro como universo + asistente único | Pendiente | — |
| 8. Empresa autónoma | Prendida; auditar y pulir lo que hace | Claude |

## Prioridades de la auditoría de Gemini (16/12)

1. Pausa solo por calidad roja de Meta → publicada; se verifica en `fix/antibucle-1912`.
2. Antibucle de reintentos → `fix/antibucle-1912`.
3. Botón «Empresa autónoma» inactivo → reemplazado: autonomía prendida el 19/12.
4. Cifras de Autos y Marketing que faltan en la lectura del Cerebro → `fix/cerebro-recorte-1912`.
5. Contador de personas que piden hablar con alguien en Hoy → `fix/hoy-humanos-1912`.

Pendientes de la auditoría de Codex del 12/12 que tocan redes (comité sin `pieza_id`, reel sin video, corte de 20 piezas, Metricool sin id): en espera, porque el dueño pidió no tocar redes todavía.

## Regla del dueño (19/12, tarde)

«El plan de Codex es el que estamos siguiendo ahora, más lo que nos quedó pendiente a nosotros.» Todo lo que traen OpenCode (la sesión «Atlas» y la arena) o las auditorías se encaja en estos 8 pasos o en los pendientes de Claude; no abre un plan paralelo. Antes de decidir, se mira cómo está hoy el panel publicado.
