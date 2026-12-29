# Traspaso 19/12 (b) · orquestación con la PC, Codex y la empresa

Rama de trabajo: `claude/laughing-gates-d39826` (borrador [PR 118](https://github.com/EzequielGonz/LEGAL-CRM/pull/118)). Producción sigue en main `2c46ccf1`, sin tocar.

## Decisiones del dueño de hoy

| Tema | Decisión |
|---|---|
| Render, diseño, 3D y motion | Solo Codex (GPT-6.3 Astra «Muy alto»). Claude orquesta y audita |
| Autonomía de la empresa (4 rubros) | Prendida con su permiso. Después: auditar y pulir lo que hace |
| Marketing opción B | Hecha: orden 15 actualizada; la campaña ya usaba `mkt_apertura_propuesta` desde el 17/12 |
| Líneas y clave de Marketing | Las resuelve el dueño (`WHATSAPP_MARKETING_APP_SECRET` sigue faltando en Vercel) |
| Redes | No se toca ni se publica nada hasta nuevo aviso |
| Llave de captura | **No se integra.** Rama local `rescate/llave-captura-1912` revisada y aprobada en seguridad, sin subir |
| Movimiento (`--mv-*`) | Integrado en la rama de trabajo. Falta verlo en pantalla antes de main |

## Conexiones

| Herramienta | Estado |
|---|---|
| PC del dueño (Desktop Commander remoto) | En línea. Repos: `C:\Users\kevin\LEGAL-CRM` y `C:\Users\kevin\LEGAL-CRM-preview` (copia de Codex) |
| Codex CLI | `C:\Users\kevin\AppData\Local\OpenAI\Codex\bin\6345be12207e4cb0\codex.exe` (0.179), con sesión de ChatGPT. Claude le pasa tareas con `codex exec` |
| OpenCode (modelos gratis) | `...\ai.opencode.desktop\resources\opencode-cli.exe`, DeepSeek Flash y Nemotron gratis |
| Opera | Solo lectura (no escribe ni hace clic) |

## Base (comprobado)

- `empresa_arnes_rubro.encendida = true` en jurídico, coberturas, 0 km y marketing (19/12 08:45 UTC).
- Marketing: 6 líneas, 5 «MARKETING» apagadas y 1 «KOCOS» prendida. La campaña «13/12 - 14/12» está pausada y asignada a una línea apagada.
- `webhook_quarantine` sigue recibiendo `firma_invalida` de Marketing.

## Auditoría de ramas (detalle en `reviews/auditoria-ramas-2026-12-19.md`)

- `codex/panel-conectado-preview`: rescatar partes sin `openai-servidor.ts` ni `preview.ts` (pago no autorizado); arreglar la prueba de paleta.
- `claude/wizardly-fermi-7gul13` (redes): no tocar.
- Para rescatar de las 21 viejas: mensajes del dueño 05/12 y 11/12, regla 10 de DUENO (AutosMix/Física/Trading), `cerebro/areas/ingenieria.md`, `DESIGN.md` como referencia, CSS de la Oficina en celular. El resto se archiva (nunca se borra).

## Sesiones de Codex importadas

8 archivos, casi todo ruido. Una tarea quedó sin resultado visible: «recuperar los 5 trabajos a medias de las ramas p7/*». En una sesión aparece pegada una clave de la API de Anthropic: **recomendar al dueño rotarla** (no se copia en ningún lado).

## Pendientes en orden

1. Codex: `codex/inicio-3d` (pantalla de inicio estilo «Lit Room») y `codex/oficina-render` (Oficina y Edificio estilo «Night Garden Path»), como borradores hacia esta rama. Claude audita y mira capturas.
2. Auditar lo que hace la empresa autónoma (`empresa_arnes_acciones`) y pulir.
3. Rescates chicos de las ramas viejas (agente barato + auditoría).
4. Rescate de `codex/panel-conectado-preview` sin OpenAI.
5. Ver el panel en local con base de mentira (8 pantallas, oscuro/claro, PC/celular), incluido el movimiento, antes de main con respaldo.
