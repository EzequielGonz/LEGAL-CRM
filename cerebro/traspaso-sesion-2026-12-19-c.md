---
description: Traspaso completo de la sesión del 19/12 (cortada a las 16:05 UTC por el dueño) con el estado exacto, las órdenes nuevas 23, 24 y 25, lo que corre en la PC y el prompt para seguir en otra sesión.
actualizado: 2026-12-19
---

# Traspaso 19/12 (c) · para seguir en otra sesión

El dueño cortó la sesión a las 16:05 UTC (13:05 de Argentina): «pará, guardá todo bien a detalle y haceme un prompt para seguir en otra sesión». Antes: `cerebro/traspaso-sesion-2026-12-19-b.md`, `cerebro/plan-codex-2026-12-19.md` y `cerebro/checkpoint-2026-12-19-1150.md` (sección «PAUSA»).

## 1. Dónde está cada cosa

| Qué | Dónde | Estado |
|---|---|---|
| Rama de trabajo | `claude/laughing-gates-d39826` (PR 118, borrador) | 9 arreglos integrados y revisados. 2187/2187 pruebas, tipos, estilo y compilación de producción OK (`b225f205`). Lo de encima es el cerebro. **Nada en main** |
| Main / producción | `2c46ccf1` (17/12) | Sin tocar hoy |
| Migración `0716` (acción doble del chat) | `supabase/migrations/0716_bitacora_accion_chat_unica.sql` | Escrita, **sin aplicar** |
| Auditoría de OpenCode | `reviews/opencode-1912/` | Hecha (ver §4) |
| Codex | PC, `C:\Users\kevin\wt-inicio3d` (rama `codex/inicio-3d`, WIP `b7c52b0f`) y `C:\Users\kevin\wt-oficina` (rama `codex/oficina-render`, WIP `76ce1a3b`) | **Parado** desde el corte por límite de la mañana. Retomar con `C:\Users\kevin\codex-retomar.cmd` |
| Arena de OpenCode | PC, `C:\Users\kevin\arena\` (`arena.js`, `arena.log`, `estado.json`) | Corriendo solo con Nemotron, de a 2, hasta las 15:40 UTC, y después juzga → `TOP10-*.md`. A la mañana rindió muy poco (2 corridas útiles de 22) |

Integrado en la rama (todo revisado por un segundo agente): doble confirmación en el chat de Claude, error del dictamen del comité, límite de 300 en evaluaciones, carrera en la batería del Laboratorio, «Para tu OK» separado, aviso «Piden hablar con alguien» en Hoy, cifras de los 4 rubros a Gemini (recorte del Cerebro), antibucle (un solo reintento; rechazos de Meta no se reintentan en cada latido), rescate de la preview de Codex **sin OpenAI** (quién cerró, botones «Con IA», centro de trabajo), accesibilidad (foco visible, diálogo de ayuda, `scope` en tablas, letra mínima de 12 px).

**Falta verlo en pantalla** (local, PC y celular, oscuro y claro) antes de main con respaldo `respaldo/main-AAAAMMDD-HHMM`.

## 2. Órdenes nuevas del dueño (escritas en `ORDENES.md`)

| # | Orden | Cómo hacerla |
|---|---|---|
| 23 | Sacar el freno de 48 h por el rechazo 131049 de Meta; a quien Meta le rechazó por 131049 se le reintenta **solo a los 4 días** | Freno en `src/lib/envios/freno-131049.ts`, usado en `src/lib/oficina/empresa/arnes.ts` y `src/lib/cerebro/manos/linea-servidor.ts`. Reintento: ya existen `esReintentable131049` y `src/app/api/campaigns/[id]/reintentar-limitados/route.ts`; hace falta que pase solo a los 4 días. Con pruebas |
| 24 | **Tope máximo de 100 mensajes por día a cada perfil** (recontacto y campañas nuevas juntos) | Hoy: escalones `[50, 100, 250, 500, 1000]` por línea (`arnes.ts:54`, `cupoDeHoy` en `arnes.ts:136`) y conteo por línea (`enviadosHoyEnLinea` en `linea-servidor.ts:175`). Pasar a 100 por perfil como máximo, contando por rubro. Con pruebas. Rige desde la próxima vuelta de la empresa (12:00 UTC) |
| 25 | Codex: diseño y render al máximo con las exigencias de su chat y los videos de referencia | Leer el chat compartido https://chatgpt.com/s/cx_6b2686ed13408191a50edd71ee8e96ec (con Opera: `go-to-page` en pestaña nueva y leer el árbol con `tab-content-jq-search-query`). Sumar esas exigencias a `.codex-tarea.md` de `wt-inicio3d` y `wt-oficina`. Que se apoye en el motor del panel, la Oficina, el Edificio y OpenCode. Buscar en la PC los videos de referencia del dueño y los que le pasó Claude, copiarlos a `.referencias\` de cada copia y nombrarlos en la tarea. Que Codex le devuelva a Claude la lista de videos usados para auditar con lo mismo |

Órdenes que siguen vigentes de hoy: autonomía de la empresa prendida en los 4 rubros (auditar y pulir); Marketing «opción B» hecha; **redes no se tocan ni se publica nada**; la llave de captura no se integra; el dueño se encarga de los números de Marketing y de cargar `WHATSAPP_MARKETING_APP_SECRET`; no pedirle permiso para usar Opera, la PC, Codex, OpenCode ni subagentes; el plan de Codex más nuestros pendientes es el único plan.

## 3. Empresa autónoma (auditada a las 12:10 UTC)

Vuelta de las 12:00 UTC: lanzó 2 recontactos que **siguen mandando**.
- Jurídico: campaña `0135ca11-c621-484b-bd1e-173dd6b90f6d`, plantilla `estudio_juridico_vita_asesor`, línea de Jurídico, 50 personas (41 apartadas de control). A las 12:10: 3 entregados, 3 rechazados por Meta (131049), 44 en cola.
- Coberturas: campaña `f49ac1a2-bb8a-40a7-a647-80ce3f309b89`, plantilla `cob_recupero_a`, línea de Coberturas, 50 personas (38 de control). 4 entregados, 1 respondió, 45 en cola.
- Marketing y Autos: frenados («No se pudo leer el estado de la línea»: Marketing apagada, Autos con calidad baja). Campañas nuevas: frenadas porque el recontacto usó el cupo de 50.
- Sin mezcla de rubros. Pendiente pulir: el texto de ese motivo («la línea de Marketing está apagada» / «la línea de Autos tiene calidad baja en Meta»).
- Al retomar: ver cómo terminaron las dos campañas (entregados, rechazados, respuestas) en `campaign_contacts`.

## 4. OpenCode (auditado; detalle en `reviews/opencode-1912/`)

| Informe | Resultado | Qué sigue |
|---|---|---|
| Errores de Supabase ignorados (DeepSeek, 1011 casos) | 134 alta, 323 media, 495 baja, 52 falsos, 7 que ya no existen. **58 ALTA confirmadas por dos revisores** (`altas-confirmadas.md`) | Plan en `plan-errores.md`: T0 helper `src/lib/base/resultado.ts` (`exigir`, `contar`, `contarSiExiste`, `anotar`) y base falsa para pruebas `tests/unitarias/soporte/base-falsa.ts`; T1 envíos y topes; T2 plata de Marketing (Outscraper y Gemini: marcar antes de pagar); T3 webhook y momentos en que el bot tiene que callarse; siguientes. **Sin empezar** |
| Plan «Atlas» de Nemotron (13 puntos, sesión de OpenCode esperando «confirmás») | Leyó la copia vieja del 13/12: 6 de 13 ya hechos o no corresponden (`atlas-evaluado.md`) | **No confirmarlo.** Lo útil, dentro del plan de Codex: atajos que faltan (sin Ctrl+N), corregir la guía §2, §5 y §8.1, una hoja de estilo por entrega archivando, bajar de a poco los 489 colores sueltos. Preguntar al dueño en 3 líneas: qué destino de la barra del celular pasa a «Más» y si da el «dale» para capturas con Playwright |
| Diseño CSS (Nemotron) | Verificado en `diseno-verificado.md` | Sumar lo cierto a la tanda de diseño (fuera de la zona de Codex) |
| Accesibilidad (DeepSeek) | 9 de 9 verificados ciertos → **arreglados e integrados** | Pendiente menor: el gráfico de período achica la letra en pantallas angostas (escala del SVG) |
| Arena | DeepSeek y MiMo sin cupo gratis (pagar no está autorizado); Kimi y GLM sin respuesta de NVIDIA; solo Nemotron | Auditar `C:\Users\kevin\arena\TOP10-*.md` si se generó |

## 5. PC del dueño (DESKTOP-18ERABB)

- Desktop Commander: device `691cf013-d79d-4089-91a4-ecf94fba29c4`, PowerShell; cada llamada espera 3 s (después `read_process_output`).
- Codex CLI: `C:\Users\kevin\AppData\Local\OpenAI\Codex\bin\6345be12207e4cb0\codex.exe`, modelo `gpt-6.3-astra`, esfuerzo `ultra`; necesita `-c approval_policy=never -s danger-full-access`. Git en la PC sin autor: `-c user.name="Codex (PC)" -c user.email="codex@pc.local"`.
- OpenCode CLI: `C:\Users\kevin\AppData\Local\Programs\ai.opencode.desktop\opencode-cli.exe`; lanzarlo desde node con la entrada estándar cerrada (`stdio: ['ignore','pipe','pipe']`) o se queda esperando. Base de sesiones: `C:\Users\kevin\.local\share\opencode\opencode.db` (leer una copia con `C:\Users\kevin\arena\sesiones-opencode*.js` y `sesion-opencode.js`).
- Informes de OpenCode subidos a la rama `opencode/informes-1912` (script `C:\Users\kevin\arena\subir-paquete.ps1`).

## 6. Tareas programadas

- `trig_01WvRUeofgYe1MnJNz6LpBn3` («Retomar todo a las 13:05»): estaba prendida para las 16:05 UTC **en la sesión vieja**. La nueva sesión tiene que comprobarla con `get_trigger` y apagarla (`update_trigger enabled=false`) si sigue prendida, para que no trabajen dos sesiones a la vez.
- `trig_01CdEXDBXfJzMxBEpxwGuDd3` (auditoría de la empresa de las 12:10): ya corrió.

## 7. Orden para retomar

1. Leer `ORDENES.md`, `cerebro/DUENO.md`, `cerebro/AHORA.md` y este archivo. Guardar los mensajes del dueño en `cerebro/conversaciones/`.
2. Apagar la tarea vieja (§6) si sigue prendida.
3. Orden 25: leer el chat de Codex, armar las exigencias de diseño, juntar los videos de referencia y relanzar Codex (inicio 3D y Oficina) con `codex-retomar.cmd`. Comprobar en `C:\Users\kevin\wt-*.err` que arrancó sin límite de uso.
4. Órdenes 23 y 24 en la rama, con pruebas y revisión. Van a producción solo con respaldo de main y controles.
5. Tanda T0+T1 de errores de la base.
6. Auditar el TOP10 de la arena y la entrega de Codex. Ver todo en pantalla y recién ahí a main con respaldo.

## 8. Prompt listo para pegar en la sesión nueva

```
Retomá el panel. Repo EzequielGonz/LEGAL-CRM, rama claude/laughing-gates-d39826 (PR 118, borrador). Antes de responder leé ORDENES.md, cerebro/DUENO.md, cerebro/AHORA.md y cerebro/traspaso-sesion-2026-12-19-c.md: ahí está todo lo de la sesión del 19/12, qué quedó integrado, las órdenes nuevas 23, 24 y 25 y los pendientes en orden. Guardá mis mensajes en cerebro/conversaciones/.

Mi PC está conectada por Desktop Commander y tenés Opera: no me pidas permiso para usarlos, ni para Codex, OpenCode o subagentes. Primero apagá la tarea programada vieja si sigue prendida (§6 del traspaso).

Después, en este orden:
1) Codex: leé su chat https://chatgpt.com/s/cx_6b2686ed13408191a50edd71ee8e96ec, sumá esas exigencias de diseño a sus tareas, juntá los videos de referencia (los míos y los que le pasaste vos) y relanzalo al máximo en el inicio 3D y la Oficina. Que te pase los videos que usa.
2) Orden 23: 131049 sin freno de 48 h, reintento a los 4 días.
3) Orden 24: tope de 100 mensajes por día a cada perfil.
4) Tanda T0 y T1 de reviews/opencode-1912/plan-errores.md.
5) Auditá lo que entregue Codex y el TOP10 de OpenCode.

Redes no se tocan. A main solo lo terminado, auditado y visto, con respaldo. Contestame corto, con tablas.
```
