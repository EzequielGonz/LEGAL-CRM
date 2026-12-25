# Etapa 0B · Laboratorio aislado

## Cómo se levanta

Hace falta PostgreSQL 16 en 127.0.0.1:55433 (`LAB_PG`), PostgREST (`LAB_POSTGREST`), Node 22 y `npm ci`. Para el recorrido, además, Playwright con Chromium.

```bash
bash tests/laboratorio/levantar.sh todo      # base, api, compilar y panel, en ese orden
```

O paso por paso: `base`, `api` (queda corriendo), `compilar`, `panel` (queda corriendo). Cada paso frena si falta el anterior, si el puerto está ocupado o si hay un archivo `.env` que Next leería.

El PIN inventado es `73195284` y solo sirve acá.

Dos laboratorios a la vez: cada uno con su carpeta de código (`git worktree add`), `LAB_DB` (empieza con `crm_`), `LAB_DIR`, `LAB_PUERTO`, `LAB_API` y `LAB_REST`.

| Variable | Por defecto |
|---|---|
| `LAB_DB` | `crm_pruebas` |
| `LAB_DIR` | `/var/lib/crm-lab` |
| `LAB_PUERTO` / `LAB_API` / `LAB_REST` | 3100 / 54330 / 54331 |

## Qué garantiza

- **Datos inventados.** La base se rehace desde las migraciones del repo. La siembra frena si la base ya tiene contactos o esquemas de producción.
- **Sin claves.** El panel arranca con el entorno vacío y claves de juguete, y marcado como ensayo (`CRM_ENSAYO=1`): los envíos quedan apagados además de la red bloqueada.
- **Sin salidas del panel.** `bloqueo.cjs` corta toda conexión y consulta de nombre que no sea local (fetch, http, TLS, UDP, `dns` y `dns.promises`) y la anota en `LAB_DIR/salidas.log`.
- **Registro comprobable.** `levantar.sh salidas` exige que el archivo exista y esté vacío, y prueba que el bloqueo anote. Cada arranque del panel empieza un registro nuevo y guarda el anterior.
- **Sin tareas automáticas.** En producción las disparan tareas programadas de la base (`campaigns-tick`, `cerebro-informe-semanal`, `oficina-empresa-latido`). En el laboratorio no existen las extensiones que las hacen andar, así que las migraciones las saltean. `levantar.sh tareas` lo comprueba. El repo no tiene `crons` en `vercel.json` ni flujos de GitHub con horario. Nada corre solo: una tarea se dispara solo si alguien llama a su ruta a mano.

## Reloj controlado

`LAB_RELOJ=8h bash tests/laboratorio/levantar.sh panel` corre la hora del proceso del panel. Acepta `s`, `m`, `h`, `d`, combinados y con signo (`1d8h30m`, `-30m`). Un valor mal escrito no arranca. Sirve para correr 8 h, el cambio de día y los vencimientos que calcula el código. La sesión vence a los 30 días, o a los 7 sin uso. El panel corre con hora de Argentina; en Vercel el servidor suele usar UTC.

## Qué no garantiza

- La hora de la base no cambia: `now()`, los valores por defecto y las funciones SQL siguen con la hora real. Lo que decide la base no se simula con este reloj.
- Tampoco cambia la hora del navegador ni la duración de los temporizadores.
- El presupuesto agotado no se simula con el reloj: hay que cargarlo en los datos de ensayo.
- No hay respuestas simuladas de proveedores: una llamada externa falla como bloqueada.
- El bloqueo cubre el proceso de Node del panel, no el navegador ni otros programas. Una prueba controla que el panel no abra otros programas.
- `LAB_MODO=dev` sirve para mirar el código sin compilar. Ahí Next intenta bajar tipografías y consultar npm: se frena y queda anotado, así que `salidas` no da cero.
- Al compilar se permite bajar las tipografías de Google. Si la máquina usa un proxy, lo que pase por él no se frena. El control de cero salidas cubre el panel, no la compilación.
- El recorrido mira la respuesta y los errores de consola, no el contenido: una pantalla que carga con un aviso de lectura fallida cuenta como buena.
- `compilar` (y `ensayo-retorno.sh preparar`) escribe en la carpeta de código donde se corre: no lo corras donde haya otro panel andando.
- No prueba WhatsApp, correo, redes ni modelos de IA reales. No reemplaza una Preview con credenciales de ensayo, que hoy no existe.
- La «vista simple» del plan («Qué pasó», «Qué se comprobó», «Qué falta») no es parte de este lote.
