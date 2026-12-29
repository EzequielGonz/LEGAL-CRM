---
description: Traspaso del 11/12 noche. Lo que estaba haciendo Claude Code (sesión de la nube) pasa al agente Claude del panel. Leé esto entero antes de tocar nada.
actualizado: 2026-12-11
---

# Traspaso al agente Claude del panel · 11/12 noche

El dueño, textual: «te estás quedando sin uso, seguí en la api del panel, todo lo que estás haciendo ahora e implementalo».

**Antes de empezar:** leé `ORDENES.md` (manda sobre todo, sobre todo las órdenes 19 a 22), `cerebro/DUENO.md`, `cerebro/AHORA.md` y `cerebro/00-arranque-para-agentes.md`. Hablale al dueño en rioplatense, con voseo, corto y con tablas.

> **Quién sigue:** el dueño eligió el **Claude Code del panel** (`/claude-code`). Necesita el token de GitHub nuevo en Vercel y un deploy (el de este traspaso lo toma si el token ya estaba cargado).
> **Actualización 23:20 UTC:** el token nuevo de GitHub ANDA (prueba real del agente: abrió su rama, clonó el repo y respondió; costó USD 1,46 con Opus, conviene Sonnet por defecto). **La 0705 quedó APLICADA** y comprobada (empresa apagada, 6 pisos, 28 roles, 6 disparadores contra el borrado). Falta solo el latido automático de la empresa: cargar en Supabase › Vault el secreto `crm_cron_secret` (mismo valor que `CRON_SECRET` de Vercel) y volver a correr el bloque final de la 0705. Hasta entonces, «Correr un turno ahora» funciona a mano.
> ~~**Migración 0705:** NO se aplicó todavía. Sin ella la Empresa muestra «falta la migración» y no rompe nada. Para aplicarla: pegar `supabase/migrations/0705_oficina_empresa.sql` en el editor SQL de Supabase, o pedírselo a la próxima sesión de Claude Code de la nube.~~

## 1. Qué está publicado y encendido (comprobado)

| Qué | Versión o estado |
|---|---|
| Main en producción | `c61ccd4e`: el modo Agente de Claude y la preparación sin stackoverflow.com. Respaldos en `respaldo/main-*`. **Con este traspaso se publica además el motor de la empresa y el edificio** (ver el commit en main) |
| Base | 0703 y 0704 aplicadas y comprobadas: tablas `claude_agente_*` y la función `claude_agente_sql_lectura`, de solo lectura |
| Agente en Anthropic | Preparado el 11/12 a las 19:35 (versión 1, Opus, 10 skills), con IDs en `claude_agente_config` |
| Token de GitHub del panel | **Falla con 401.** El dueño lo está renovando en Vercel (`GITHUB_TOKEN_PANEL`). Hace falta un deploy nuevo para que lo tome y, después, tocar otra vez «Preparar agente» para que el vault guarde el token nuevo |

## 2. Qué está en la rama de trabajo `claude/adoring-pascal-y12qrm` y todavía no en main

| Qué | Commit | Falta |
|---|---|---|
| Motor de la empresa de la Oficina (orden 21) | sumado en `8ffb30af…` | Aplicar la migración **0705** (arranca apagada; la tarea programada no gasta si está apagada) |
| Edificio por pisos y su conexión al motor (`src/lib/oficina/edificio-motor.ts`) | `aeb34afa` | Los 5 controles estaban corriendo; si pasan, publicar a main con respaldo y aplicar la 0705 |
| Orden 22 (el Cerebro es el núcleo común) | escrita en `ORDENES.md` | La construye la rama `p7/nucleo` |

## 3. Cinco trabajos a medias, en ramas locales guardadas en el repo

Las ramas `p7/*` no se subieron a GitHub. Están copiadas en `docs/traspaso-1112/`:
- el paquete `p7.bundle`, con lo que ya tenía commit;
- un `.diff` por rama con lo que no tenía commit;
- un `-nuevos.tgz` por rama con los archivos nuevos todavía sin commit.

Para recuperarlas:

```bash
git fetch docs/traspaso-1112/p7.bundle 'refs/heads/p7/*:refs/heads/p7/*'
git switch p7/servidor
git apply docs/traspaso-1112/servidor.diff
tar xzf docs/traspaso-1112/servidor-nuevos.tgz
```

Repetí `switch`, `apply` y `tar` para cada rama.

| Rama | Encargo completo | Qué tiene que dejar |
|---|---|---|
| `p7/servidor` | Auditoría con las miradas de backend, producción, repo y desarrollador, más los arreglos | Todo Gemini por el punto único con tope (`criterio-servidor.ts`, `marketing/analysis.ts`, `limpieza/servidor.ts`); el formulario con franja horaria, tope por persona y sin pegar el formulario a un contacto existente por su teléfono; webhooks con límite de tamaño; sin teléfonos en los registros; SVG limpio en `contenido-etapa3.tsx` y `creador-guiado.tsx`; `npm test` y el flujo de GitHub con tipos y pruebas; rutas nuevas de Claude y de la empresa con `requireSession` y sin fugas. Migración **0706** si hace falta. Informe en `reviews/full-audit-noche/B-servidor.md` |
| `p7/interfaz` | **Prioridad 1:** UN SOLO botón «Claude» (menú y /perfiles); `/claude-code` redirige a `/claude`; adentro, una sola pantalla como la app de Claude (lista de conversaciones a la izquierda, una caja, modelo adentro de la caja, sin pestañas; trabaja el agente y, si no está listo, cae al chat). «Abrir en claude.ai/code» va en el menú «⋯». No se pierde ninguna función. Después, la auditoría de diseño, uso, front-end y accesibilidad | Penal visible y filtrable en Chats cuando entra por Civil (`qualification_data.rama`); nada de «Penal archivado»; la ficha sin claves crudas; contraste AA de `--d-acento-texto`; teclado en la Oficina. Informe en `reviews/full-audit-noche/A-interfaz.md` |
| `p7/rendimiento` | Rendimiento y estructura. El dueño: «anda lentísimo» (Hoy 7,1 s, Chats 4,4 s, Cerebro 5,4 s) | `profile_metrics` y `campaign_metrics` con caché por rubro; el chat sin consultar cada 5 s (solo lo nuevo y pausa con la pestaña oculta); el latido de campañas sin N+1; Hoy y Chats con consultas en paralelo y `Suspense`. Migración **0707**. Informe en `reviews/full-audit-noche/C-rendimiento.md` |
| `p7/nucleo` | Orden 22: el Cerebro como núcleo común | `src/lib/cerebro/nucleo/` con `contextoDelCerebro({ para, perfil })`, la tabla `cerebro_bitacora` (migración **0709**), `anotarEnCerebro()` y `leerBitacora()`; Jarvis, el chat y el agente Claude, Claude Code, la Oficina y la empresa leen de ahí y anotan ahí; el bloque «Lo que hizo cada uno» en el Cerebro; `cerebro/nucleo-comun.md` |
| `p7/funciones` | «Otra vez hasta perdió funciones» | La tabla `reviews/full-audit-noche/D-funciones-perdidas.md`. Hay 21 componentes que nadie importa (paneles y recomendaciones del Cerebro, resumen semanal de Jarvis, «En vivo por rubro», avisos de crédito de IA y de retenidos en Salud, refresco automático, editor de la biblioteca de agentes, y el recorrido, el canal y las sugerencias de la Oficina). Cada uno vuelve a su lugar con el estilo actual. El fondo mesh NO vuelve. Comparar con `f238025f` (22/11, aprobado) |

Para cada rama, al terminar:
1. Revisar el diff.
2. Sumarla a la rama de trabajo.
3. Correr los 5 controles: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint`, `npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts` y `npm run build`.
4. Buscar claves.
5. Publicar a main con respaldo (`respaldo/main-AAAAMMDD-HHMM`).
6. Revisar y aplicar su migración: que solo agregue, tenga RLS, no dé permisos a anon y no borre.
7. Mirar la pantalla en producción.

Al final, juntar los cuatro informes de `reviews/full-audit-noche/` en `reviews/audit-plan-full.md`. Antes, archivar la versión de la mañana como `reviews/audit-plan-full-1112-manana.md`.

## 4. Orden para seguir

1. Confirmar con el dueño que cargó el token nuevo. Publicar, que es el deploy que lo toma, y tocar «Preparar agente».
2. Publicar el motor y el edificio y aplicar la 0705.
3. `p7/interfaz`: el botón único de Claude, que es lo que más le molesta.
4. `p7/funciones`.
5. `p7/rendimiento`.
6. `p7/servidor`.
7. `p7/nucleo`.
8. Actualizar `cerebro/AHORA.md`, la memoria y el graphify (`cerebro/mapa-codigo/`, `cerebro/mapa-cerebro/`) y mandarle al dueño un informe corto con tablas: qué se hizo, qué está publicado y encendido (con versión) y qué no se pudo ver.

## 5. Reglas que no se rompen

- Nada pago sin su OK (tope de Claude: USD 100 por mes; Gemini: USD 30).
- Las campañas y la publicidad las lanzan los dueños.
- Nada importante se borra: se archiva.
- Rubros separados.
- Ninguna clave ni dato de prospecto en archivos ni en el chat.
- Sin identificadores de modelo en el código.
- La Preview comparte base con producción.
- Lo que se informa como encendido se comprueba en la base.
