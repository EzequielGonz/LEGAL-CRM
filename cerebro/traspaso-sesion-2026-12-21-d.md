# Traspaso de sesión · 21/12/2026 (d)

Sesión que cierra: `session_01FuLgnic1KKK99TKLKqSPFN` (retomada del traspaso c). Rama del PR: `claude/laughing-gates-d39826` (PR 118). **Main y la rama están al día** (main `250306e`; la rama suma solo documentos del cerebro).

**Leer primero:** `ORDENES.md`, `cerebro/OBJETIVO.md` (tiene los dos pedidos nuevos del 21/12), `cerebro/DUENO.md`, `cerebro/AHORA.md` y **`cerebro/plan-ola3-2026-12-21.md`** (el plan detallado de lo que sigue). Este traspaso manda sobre el c.

**Límite:** el semanal de Claude se renueva el **24/12 22:00 UTC**. Hasta entonces: Codex y OpenCode en la PC del dueño para lo pesado; Claude para criterio, revisión, integración y publicación.

## Lo hecho y verificado en esta sesión

| Qué | Estado | Prueba |
|---|---|---|
| Revisiones de ajustes y campañas | Hechas por Claude (OpenCode: Kimi no respondió, GLM seguía) | Cada cambio leído en el código: sin fallas |
| `toggle-ai` sin control de rubro | **Arreglado** (`e48d415`): exige perfil (pedido o cookie) y filtra por las áreas del perfil | Prueba `tests/unitarias/toggle-ai-rubro.test.ts`; integración ajustada |
| `codex/ola2-visual` | **Integrada** (`b04f8dd`): 5 choques resueltos (clases de Codex + foco, avisos y enlaces de la ola 2); entrada sigue en `/perfiles` | 2464 pruebas, tipos, lint, selectores 0 perdidas, build |
| Respaldo de main | `respaldo/main-20261220-2343` (`6bbfc4c`) | rama remota |
| **Ola 2 publicada** | **main `250306e`** con el OK del dueño al push | Vercel producción **READY** `dpl_9GWdMVqJQNTTfTrviLfF9hoq24tJ`; 0 errores de servidor a los 10 min |
| Referencia Office Designer | Guardada en `docs/referencias/office-designer/office-designer.zip` y analizada (funciones vs. muebles) | Tabla en el plan de ola 3 |

No probado: integración (sin Docker en la nube); el panel en el navegador (hace falta el PIN).

## Pedidos nuevos del dueño (21/12 ~00:00 UTC), textuales en `cerebro/conversaciones/2026-12-20.md`

1. **Ola 3:** tomar recursos de la Office Designer **salvo editar muebles**: que los agentes tengan **un plan de trabajo real**, más funciones en Oficina y Edificio, todo más completo; **sumar lo importante, no replicar**; lo de ahora está bien, seguir mejorando diseño y render.
2. **Lit Room = pantalla del PIN:** la animación es donde se **escribe el PIN** (en el monitor de la escena), no PIN plano y después la animación. Al acertar, la cámara entra al panel.
3. Anotar todo al máximo y **retomar en otra sesión**.

## Lo que falta, en orden

1. **3.0 Entrada con PIN dentro de Lit Room** (detalle en el plan): escena en `/login`, monitor con el PIN (input real accesible), vuelo al acertar, sin 3D con reducir movimiento o sin WebGL, sacar la entrada de `/perfiles` y ajustar `DESTINO_PANEL`/`debeMostrarInicio` y su prueba. Astra diseña el monitor; Sol 6.2 implementa; Claude revisa con adversarial.
2. **3.1** Auditar `codex/oficina-render`.
3. **3.2** Migración del plan de trabajo (reusar tablas existentes de la Oficina; sin borrados; RLS). Se aplica con el OK del dueño.
4. **3.3** Funciones: plan de hoy por piso, armar plan por brief, rearmar respetando fijadas, preguntale al plan (Jarvis/Claude, propuestas a la columna de decisiones), borrador vs. publicado, traspasos, buscador, planta/3D, zonas, exportar.
5. **3.4–3.5** Render y que funcione (Night Garden, interiores, personajes, caminar; Departamento de Bots sin tocar bots, orden 32).
6. Pendientes chicos de Hoy (`?grupo=`, «Se cerraron N», `role=status`).
7. Publicar con el ciclo completo (controles, barrido de secretos, respaldo, Vercel READY, 15 min).

## Herramientas en la PC del dueño (DESKTOP-18ERABB)

- Desktop Commander (dispositivo `691cf013-d79d-4089-91a4-ecf94fba29c4`); en esta sesión las herramientas aparecen como `mcp__Remote_Desktop_Commander__*`.
- Codex: `C:\Users\kevin\AppData\Local\OpenAI\Codex\bin\6345be12207e4cb0\codex.exe`; `gpt-6.3-astra` solo diseño y render; `gpt-6.2-sol` código. `-s workspace-write`, sin push (bundle y lo sube Claude).
- OpenCode: `C:\Users\kevin\AppData\Local\Programs\ai.opencode.desktop\opencode-cli.exe run --agent plan --model <modelo>`; Kimi (`nvidia/moonshotai/kimi-k3.1-pro`) dio timeouts el 20/12; GLM (`nvidia/z-ai/glm-5.3-flash`) responde. Informes en `C:\Users\kevin\opencode-informes\`.
- Procesos de OpenCode de las 20:31 (hora AR) de revisión ola 2 pueden seguir vivos: ya no hacen falta (la revisión la hizo Claude).

## Reglas firmes

No tocar entrenamiento ni configuración de los bots (orden 32). Nada pago sin autorización (solo Gemini en bots, USD 30/mes). Redes y cuentas personales del dueño no se tocan. Nada se borra: se archiva. Claves, PIN y datos de prospectos nunca en chats ni archivos. Barrido de secretos antes de cada push. Main con respaldo previo. Rubros separados. Contestar corto, con tablas, en rioplatense.
