# Traspaso de sesión · 20/12/2026 noche (c)

Sesión que cierra: `session_01FuLgnjWUxPTXHrj5hpdHe7` (retomada del traspaso b). Rama del PR: `claude/laughing-gates-d39826` (PR 118), al día y subida en `a0a10ac4`.
Pedido del dueño al cerrar (20/12, 20:30 AR): «cuando termines eso, guardá todo el contexto y chat a detalle y retomá en un nuevo chat. La entrada de la PC era al ingresar el PIN del panel apenas iniciás, no entrando a cada perfil por separado, al panel completo. Usá OpenCode también.»

**Ojo con el límite:** a las 23:20 UTC los revisores Opus de la ola 2 se cortaron con «límite semanal, se renueva el 24/12 22:00 UTC». Hasta esa hora, cuidar el consumo: usar Codex y OpenCode en la PC del dueño (no gastan Claude) y dejar a Claude la revisión y la integración.

## Lo hecho y verificado en esta sesión

| Qué | Estado | Prueba |
|---|---|---|
| Ola 1 completa | **Publicada en main `6bbfc4c`**, Vercel producción READY (`dpl_DcCL6b2…`), sin errores de servidor 15 min | Respaldo `respaldo/main-20261220-2054` (`57a551f`) |
| Migraciones 0717, 0718, 0719 | **Aplicadas y comprobadas en la base** (0718 y 0719 con OK del dueño) | columna + índice; tabla `decisiones_dueno` con RLS y sin acceso anon; índice `opportunities_rubro_updated_lista_idx` válido |
| 30 propuestas de vendedores | Cargadas en `decisiones_dueno` como propuesta pendiente (Jurídico 8, Coberturas 7, Autos 7, Marketing 8) | origen `vendedores-2026-12-20`; nada aplicado a los bots |
| Ola 2 funcional (workflow `wf_dd316560-664`) | **Integrada en la rama del PR, NO publicada** | 2463 pruebas, tipos, lint, verificador de selectores (0 perdidas sin explicar) y build en verde |
| Entrada de la PC (pedido del dueño) | **Hecha en la rama, NO publicada** (`a0a10ac4`): la entrada 3D sale de Hoy y va a `/perfiles`, apenas se ingresa el PIN; cada ingreso la vuelve a mostrar | `DESTINO_PANEL = "/perfiles"`, prueba `inicio-politica` actualizada; tipos y lint en verde |
| Codex ola 2 visual | Diseño de Astra + implementación de Sol en rama **`codex/ola2-visual` (`26a5c37d`)**, subida desde la PC | Informe en la PC: `C:\Users\kevin\wt-ola2-visual\codex-ola2-informe.md`; diseño: `codex-ola2-diseno.md` |

### Ola 2: ramas integradas (todas en la rama del PR)

| Rama | Commit | Revisor | Nota |
|---|---|---|---|
| `ola2/hoy` | `2dce05eb` | Opus ✔ | 2 fallas arregladas (44 px reales con `.tactil`, «probá de nuevo» repetido) |
| `ola2/chats` | `372feb7b` | Opus ✔ | 3 fallas arregladas (enlace «Esperando respuesta», «Detenidos» sin enlace, casillero del agente al cortarse la red) |
| `ola2/contactos` | `17956825` | Opus ✔ | 4 fallas arregladas (texto de reversa, cifra de Captados, «200+», pestañas) + 2.2 funciones |
| `ola2/perfiles` | `54ad90a7` | Opus ✔ | |
| `ola2/resultados` | `ef6e04e9` | Opus ✔ | |
| `ola2/seguimiento` | `961094bc` | Opus ✔ | Recordatorios en Captados; choque resuelto conservando las dos partes. **Sin migración nueva** |
| `ola2/ajustes` | `ef3d23ca` | **✘ se cortó** | Falta revisión: OpenCode la está haciendo en la PC (abajo) |
| `ola2/campanas` | `8cd2b974` | **✘ se cortó** | Falta revisión: OpenCode la está haciendo en la PC (abajo) |

Pendientes que dejaron los revisores (no tocados): panel `?grupo=` de Hoy sin enlace que lo genere; `/api/hoy/descartar` dice «Se cerraron N» aunque algunos fallen; aviso `role=status` de cerrar-descartes; **`/api/conversations/[id]/toggle-ai` no comprueba que la conversación sea del rubro** (riesgo de mezcla de rubros: prioridad alta).

## Lo que falta, en orden

1. **Leer las revisiones de OpenCode** de ajustes y campañas (`C:\Users\kevin\opencode-informes\revision-ola2-ajustes.md` y `revision-ola2-campanas.md`, lanzadas 23:40 UTC con `C:\Users\kevin\opencode-ola2-revision.cmd`, modelos gratis kimi-k3.1-pro y glm-5.3-flash). Verificar cada falla en el código antes de arreglarla (son modelos baratos: orden 4).
2. **Arreglar `toggle-ai` sin control de rubro** y lo confirmado del punto 1.
3. **Integrar `codex/ola2-visual`**: un `git merge` de prueba choca en 5 archivos (`src/app/panel-base.css`, `campaign-controls.tsx`, `conversation-thread.tsx`, `tablero-hoy.tsx`, `selector-pc.tsx`) porque Codex partió de `3ff4262a`, antes de la ola 2. Resolver conservando los arreglos funcionales de la ola 2 y el estilo de Codex; Codex también tocó `entrada-inicio.tsx`, `perfiles/page.tsx` y `verificar-selectores.mjs`: revisar que no pise la entrada movida a `/perfiles`. Revisor adversarial del resultado (orden 4).
4. Auditoría de bugs sobre todo lo de la ola 2 (cazadores + verificadores), controles completos (`CLAUDE.md`), barrido de secretos, **respaldo de main** y publicar en main (subir a main está permitido con respaldo, orden 11), Vercel READY, errores de servidor 15 min.
5. Mirar el panel en el navegador (nadie lo miró todavía): `/naksha:design-review` y `/naksha:accessibility-audit` sobre producción; comprobar la entrada de la PC después del PIN.
6. Ola 3 (Oficina = Edificio) según `cerebro/plan-rector-2026-12-20.md`.

## Herramientas en la PC del dueño (DESKTOP-18ERABB)

- Se entra por **Desktop Commander** (dispositivo `691cf013-d79d-4089-91a4-ecf94fba29c4`). Remote Control (`list_computer_folders`) no muestra carpetas: no depender de eso.
- **Codex**: `C:\Users\kevin\AppData\Local\OpenAI\Codex\bin\6345be12207e4cb0\codex.exe`, modelos `gpt-6.3-astra` (solo diseño y render, orden 28) y `gpt-6.2-sol` (código). Siempre `-s workspace-write`, sin push (lo sube Claude). Copias: `C:\Users\kevin\wt-ola2-visual` (índice fuera de la zona escribible: Codex deja un bundle `codex-ola2.bundle` y Claude lo sube con `git push origin <hash>:refs/heads/codex/…`).
- **OpenCode**: `C:\Users\kevin\AppData\Local\Programs\ai.opencode.desktop\opencode-cli.exe run --agent plan --model <modelo>`; modelos gratis: `nvidia/moonshotai/kimi-k3.1-pro`, `nvidia/z-ai/glm-5.3-flash`, `nvidia/nvidia/nemotron-3-ultra-550b-a55b`, `opencode/deepseek-v4.1-flash-free`. Informes en `C:\Users\kevin\opencode-informes\`. Repo de trabajo `C:\Users\kevin\LEGAL-CRM` (detached en la rama del PR).
- Procesos viejos de Codex de las 08:44 (7428, 16328) siguen vivos: no son nuestros de esta tanda, no tocarlos.

## Reglas que siguen firmes

No tocar entrenamiento ni configuración de los bots (orden 32). Nada pago sin autorización (API de Claude en su tope de USD 120; solo Gemini en bots, USD 30/mes). Redes y cuentas personales del dueño no se tocan. Nada se borra: se archiva. Claves y datos de prospectos nunca en chats ni archivos. Barrido de secretos antes de cada push. Producción solo con su pedido; main con respaldo previo. Rubros separados. Contestar corto, con tablas.
