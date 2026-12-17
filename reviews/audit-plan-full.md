# Auditoría completa · noche del 11/12 (`/audit-suite:full-audit`)

Junta los cuatro informes de `reviews/full-audit-noche/` (A interfaz, B servidor, C rendimiento, D funciones perdidas). La de la mañana quedó archivada en `audit-plan-full-1112-manana.md`.

## Arreglado y sumado a la rama de trabajo (11/12 noche)

| Área | Qué | Dónde |
|---|---|---|
| Claude | Un solo botón «Claude» (menú, /perfiles, Ctrl+K); `/claude-code` lleva a `/claude`; una sola lista y una caja donde el modelo elige quién trabaja | A §2 |
| VITA (orden 18) | Filtro «Penal» de Chats trae también las penales que entraron por Civil | `api/inbox/route.ts` |
| Seguridad | La consulta SQL del agente no se puede esquivar (servidor + base, migración 0706 aplicada y probada) | B «Crítico nuevo» |
| Gasto | Tope de Gemini no deja pasar todo si no puede leer el gasto (C1) | B |
| Webhooks | Máximo de cuerpos sin firma por hora; «Reprocesar» sin error crudo (C4) | B |
| SVG | Se limpia con lista de lo permitido antes de pintarlo (C10) | B |
| CI | `npm test`, `verificar` y flujo `verificar.yml` en cada PR (C12) | B |
| Velocidad | Cifras del perfil en paralelo, caché de campañas, sondeos más lentos cuando no hay cambios, latido sin N+1, menú que prepara al pasar el mouse, Cerebro con topes | C |
| Funciones perdidas | Vuelven: preguntas rápidas a cada agente de la Oficina, «Abrir en Jarvis», canal del equipo, editar nombre y objetivo de un bot | D |
| Accesibilidad | Ficha sin claves crudas y con contraste; Cerebro y Oficina sin fallas de axe; objetivos de 44 px en Empresa | A |
| Cerebro (orden 22) | Núcleo común: todas las piezas leen el mismo contexto y anotan en la bitácora (migración 0709 aplicada) | `cerebro/nucleo-comun.md` |

## Pendiente, en orden

| # | Qué | Por qué no se hizo | Informe |
|---|---|---|---|
| 1 | `profile_metrics` cuesta ~280 ms: tabla de totales actualizada por el latido | Cambio de base y de latido | C7c |
| 2 | `/api/inbox` con 3–4 lecturas en cadena: una sola función en la base | Pide RPC nueva | C T4 |
| 3 | Latido: saltar pasos sin campañas activas | Toca el orden de envíos | C9c |
| 4 | Rol propio de solo lectura para el agente | Decisión + base | B-R4 |
| 5 | Tipos de la base generados y fuera los `as any` | Trabajo largo | B C11 |
| 6 | `text-slate-400` en el resto del panel; tres dorados distintos; serif mezclada en Empresa | Barrido amplio | A D3, D4, A3 |
| 7 | Error React #418 en la Oficina en claro | Hay que reproducirlo | A §3 |
| 8 | «Restaurar» una sesión archivada del agente | La API solo archiva | A §2 |
| 9 | CSS global de ~330 kB por pantalla | Cambio grande de estructura | C T6 |
| 10 | Latido automático de la empresa | Falta el secreto `crm_cron_secret` en Vault (lo cargan los dueños) | 0705 |
