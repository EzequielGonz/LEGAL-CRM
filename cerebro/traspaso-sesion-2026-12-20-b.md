---
description: Traspaso a la sesión nueva de las 09:05 AR del 20/12 (pedido del dueño). Todo lo hablado, avanzado y hecho, rama por rama, y el orden exacto para terminar y aplicar la ola 1 y seguir. Manda sobre el checkpoint de las 06:10.
actualizado: 2026-12-20 09:10 AR
---

# Traspaso 20/12 09:10 AR · sesión nueva (Opus 5.5, esfuerzo alto, ultracode)

Pedido textual del dueño (06:10 y 09:05): «ponete un checkpoint y frena unicamente vos… 9 05 am hoy… retoma todo otra vez, termina todo y aplica todo. deja que corra el resto» y «programa para las 09 05 pero iniciando una nueva sesion, deja hasta el ultimo detalle que se hablo y todo actualizado lo que se hablo se avanzo e hizo, retoma 9 05 todo otra vez con opus 5.5 esfuerzo alto + ultracode. y la estrategia de usar muchos subagentes».

## Leer primero (en este orden)
`ORDENES.md` (órdenes 28 a 34) → `cerebro/OBJETIVO.md` → este traspaso → `cerebro/plan-rector-2026-12-20.md` (la **ola 1 nueva**: E visual por pantalla, A inicio 3D, B decisiones, C capa única y velocidad, D laboratorio, cierre) → `cerebro/AHORA.md` → `cerebro/conversaciones/2026-12-20.md` (mensajes textuales de hoy) → `cerebro/estado-real-2026-12-20.md` → `cerebro/propuestas-vendedores-2026-12-20.md`.

## Decisiones del dueño de hoy (todas en ORDENES/OBJETIVO)
| # | Decisión |
|---|---|
| 28-31 | Pausa para entendernos; Astra solo diseño y render; objetivo final en OBJETIVO.md; Oficina = Edificio; siempre al día |
| 32 | **No tocar entrenamiento, prompts, versiones ni configuración de los bots** |
| 33 | Plan rector confirmado; la empresa de agentes por sus líneas **sigue**; vendedores = **propuestas** (objeciones, calidez, entendimiento) a su columna de tilde o cruz |
| 34 | **Mejora visual completa de TODAS las pantallas** sobre lo que hay, sin rehacer, + **una sola capa** (fundir las 12 hojas). Va al frente de la ola 1, a la par del inicio 3D. El dueño se enojó porque se lanzó solo el render de Codex: «como tengo que escribir las cosas para que no te saltes nada?» |
| Forma | Muchos subagentes con roles específicos y tareas cortas, modelo y esfuerzo justos; Codex Astra solo render/diseño; OpenCode solo mecánico (su inventario de botones dijo «nada roto»: no confiable) |

## Estado real (ola 0, comprobado en base y Vercel)
- Migraciones: 0709, 0711, 0712 aplicadas. **Sin aplicar: 0717 (presupuestos), 0691 (cron del informe del Cerebro, necesita `crm_cron_secret` en Vault), 0718 (decisiones), 0719 (índice de Contactos).**
- `WHATSAPP_MARKETING_APP_SECRET` no está en Vercel; 224 firmas inválidas en 24 h de la cuenta 1472187242642262 (no está en channels.config).
- Gemini: último 402 el 11/12; diciembre USD 11,30 de 30. **Claude API: USD 120,16 de 120 (tope superado)** → el respaldo de Jarvis con Haiku no va a poder gastar hasta que el dueño decida (va a la columna).
- Wasender: las 4 líneas en logged_out. 6 amenazas legales abiertas en Jurídico. 131042: 2 eventos en 7 días.
- Empresa autónoma: **apagada** (encendida=false); ayer mandó Coberturas 44, Jurídico 46, Marketing 50. El dueño dijo «sigue»: no se prende ni se apaga sin su pedido.
- Codex: los 5 modelos responden (gpt-6.3-astra, gpt-6.2-sol, gpt-6-luna, gpt-6.1-terra, gpt-6.2-astra).

## Ramas (todas subidas a origin) y qué falta en cada una
| Rama | Commit | Estado | Falta |
|---|---|---|---|
| `ola1/visual-guia` | ba1552a | Guía 1.0a lista (`cerebro/diseno-panel.md` + bloque de tokens en globals.css) | Base de todas las visual-* |
| `ola1/visual-perfiles` | e93c146 | Construida | Revisor (se cortó) |
| `ola1/visual-hoy` | 2a0c358 | Construida | Revisor |
| `ola1/visual-resultados` | 460a8b0 | Construida | Revisor |
| `ola1/visual-cerebro` | dcd7de0 | Construida | Revisor |
| `ola1/visual-oficina-jarvis` | e8da78e | Construida | Revisor |
| `ola1/visual-chats` | b218455 (WIP) | Cortada a mitad | Terminar + revisor |
| `ola1/visual-contactos` | dcabbc0 (WIP) | Cortada a mitad | Terminar (incluye devolver funciones) + revisor |
| `ola1/visual-campanas` | 93a5c8a (WIP) | Cortada a mitad | Terminar + revisor |
| `ola1/visual-chat-ia` | bfa2639 (WIP) | Cortada a mitad | Terminar + revisor |
| `ola1/visual-lab-salud-ajustes` | 27ef021 (WIP) | Cortada a mitad | Terminar + revisor |
| `ola1/una-capa` | 3697fde (WIP, 29 archivos, +6565) | Cortada a mitad | Terminar la fusión de las 12 hojas, bajar topes de guardas, build, revisor adversarial. Pendientes de la guía: --mv-instantaneo 100, --mv-rapido 150, --e-radio-control 8 px, `<Cifra>` 300 ms por defecto, cartel.tsx sin serif, animaciones infinitas de tailwind.config, fondo estrellado ::before |
| `ola1/decisiones` / `-revision` | e243021 / 1f094ed (WIP de revisión) | Columna «Depende de vos» + migración 0718 + 23 pruebas | Terminar revisión; aplicar 0718; cargar las 30 propuestas de vendedores y los pendientes del dueño como filas |
| `ola1/velocidad` | bcb64eb | Revisada sin fallas | Aplicar 0719 fuera de horario de campañas; docs de entrega; sale de una base vieja (merge limpio) |
| `ola1/laboratorio-revision` | f04c972 | Revisada | Integrar esta (no `ola1/laboratorio`) |
| `ola1/inicio-ui` | 89d0b1c | Botones Panel / Empresa autónoma, carga liviana, pruebas | Revisor (se cortó); escena.ts línea 84: usar `limitarPixelRatio` de `src/lib/inicio/politica.ts` |
| `origin/codex/inicio-3d` | edc8500 | Render Lit Room de Codex Astra | Chequeos al integrar con `ola1/inicio-ui` |
| `origin/codex/oficina-render` | (subido hoy 09:08) | Render Oficina = Edificio Night Garden de Codex Astra (ola 3 adelantada) | Auditar: que no tenga `/iconos`, que el interruptor de Claude siga, chequeos |
| `ola2/jarvis-respaldo` | 935ae1c | Jarvis con Haiku de respaldo + agente barato | Revisor; ojo: tope de Claude superado |

## Orden para terminar y aplicar (con muchos subagentes, ultracode)
1. Terminar en paralelo: una-capa (Opus alto), las 5 pantallas cortadas (Sonnet medio), y los revisores que faltan (Opus) — cada uno en su copia sobre su rama.
2. Integrar en `claude/laughing-gates-d39826`: una-capa → visual-guia → visual-* → decisiones-revision → velocidad → laboratorio-revision → inicio-ui + codex/inicio-3d → jarvis-respaldo → codex/oficina-render (si pasa la auditoría). En CSS global manda la capa única.
3. Pasada 1.0l (tipografía y textos encimados en todo el panel).
4. Auditoría de bugs (orden 27): `docs/etapa-ola1/auditoria-ola.workflow.js` (cazadores por grupo de archivos → verificador Opus → corrector).
5. Controles: typecheck, tsc de pruebas, lint, build, unitarias (diseno-guardas tiene que bajar).
6. Migraciones (las maneja Claude): 0717, 0718, 0719 en producción y comprobarlas en la base.
7. Respaldo de main (rama `respaldo/main-AAAAMMDD-HHMM`), merge a main, push, Vercel READY.
8. Cargar en `decisiones_dueno` las 30 propuestas de vendedores (tipo propuesta) y los pendientes del dueño. Nada se aplica solo.
9. ORDENES/OBJETIVO/AHORA al día; informe corto (especificado / hecho / probado / publicado / habilitado, con versión).
10. Seguir con la ola 2 (2.1 inventario de botones con Claude, 2.2 Contactos, accesibilidad a fondo) y la ola 3 (Oficina).

## Reglas que no se rompen
Redes no se tocan. Cuentas personales no se tocan. Nada pago. Nada se borra (se archiva). Rubros separados. Bots: orden 32. La vista previa comparte base con producción. Respaldo de main antes de subir. Push: el gancho de superstack pide el barrido `superstack-outward` (secretos e identidad) y su recibo antes de cada push.
