# Prueba del guardado de la marca con servidor simulado (5/12)

Notas completas del subagente, tal como las entregó. Auditadas por Claude por muestreo. Sin datos personales ni claves.

## Resultado: el arreglo de d732608 funciona de punta a punta contra un servidor simulado (13 de 13 comprobaciones pasan)

Corrí la app real (`next dev`, commit d732608) contra un PostgREST falso en memoria. No toqué la base real, producción ni ningún servicio externo, y no modifiqué archivos versionados. `git status` quedó igual que al empezar: solo `cerebro/conversaciones/2026-12-05.md`, que ya venía modificado.

**Estado:** implementado y probado en local con servidor simulado. No está probado contra PostgREST real ni en Preview o producción.

### Tabla de casos

| Caso | Esperado | Obtenido | ¿Pasa? |
|---|---|---|---|
| a. Guardar sin cambios con el cuerpo exacto del formulario (`contacto` solo lleva `whatsapp`) | 200 y contacto idéntico, 6 claves | 200 `{"ok":true,"completo":true,...}`; quedan email, facebook, horario, instagram, telefono y whatsapp con los mismos valores | Pasa |
| a2. El resto de la fila tampoco cambia | ningún campo distinto | ninguno | Pasa |
| b. Cambiar el WhatsApp | cambia solo esa clave | 200; whatsapp `5491199999999`, las otras 5 iguales | Pasa |
| c. WhatsApp vacío (`""`) | se quita solo whatsapp | 200; quedan email, facebook, horario, instagram y telefono | Pasa |
| d1. Fila con `contacto: null`, guardar sin cambios | no rompe | GET 200, PUT 200, contacto `{}` | Pasa |
| d1b. Misma fila, cargar un WhatsApp | contacto `{whatsapp}` | 200, `{"whatsapp":"5491122222222"}` | Pasa |
| d2. Fila inexistente (Marketing) | GET 200, PUT 200, crea la fila | GET 200, PUT 200, contacto `{whatsapp, web}` | Pasa |
| e. Guardar Jurídico, 0 km y Marketing no toca Coberturas | fila de Coberturas idéntica a la inicial | idéntica | Pasa |
| e2. Guardar Coberturas no toca Jurídico | Jurídico idéntico; Coberturas con 6 claves y WhatsApp nuevo | así quedó | Pasa |
| e3. Cantidad de filas al final | 4, sin duplicados | 4 | Pasa |
| x1. Sin cookie | 401 | 401 `sesion_ausente` | Pasa |
| x2. Cookie con firma alterada | 401 | 401 `sesion_invalida` | Pasa |
| x3. Perfil inválido | 400 y nada cambia | 400 «Perfil no válido.», estado igual | Pasa |

**f. Control del error viejo (por lectura de `git show d732608`, sin cambiar de commit).** Antes la ruta leía el previo con `select("colores, logo_panel")`, sin `contacto`, y armaba `contacto = {}` solo con `whatsapp`, `web` y `direccion` del cuerpo. Repliqué esas 5 líneas quitadas en el borrador con el cuerpo del caso a y dan `{"whatsapp":"5491100000000"}`: una clave en vez de seis. El caso a habría fallado con el código viejo, así que la prueba detecta el error.

### Comandos clave

```bash
# Todo en /tmp/claude-0/s/404693554376/scratchpad/simulado/
./arrancar.sh   # con env -i (entorno limpio):
  # node postgrest-falso.mjs → 127.0.0.1:54399
  # NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399, SUPABASE_SERVICE_ROLE_KEY y SESSION_SECRET inventados
  # node node_modules/next/dist/bin/next dev -p 3939 -H 127.0.0.1   (cwd /home/user/LEGAL-CRM)
env -i PATH=... node probar.mjs        # los casos; salida 0
node control-viejo.mjs                 # réplica de las líneas viejas
kill de ambos procesos                 # puertos 3939 y 54399 comprobados cerrados
```

- **Sesión:** fabriqué la cookie `crm_sesion` con el `SESSION_SECRET` inventado, copiando `signSession()`. No usé la ruta de ingreso ni configuré `ACCESS_PIN`, porque esa ruta usa scrypt y varias funciones de la base que habría que simular.
- **Validación de sesión:** la app la hizo de verdad contra el falso (`access_pin.session_version = 1`).
- **Cuerpo del PUT:** el script hace GET y arma el cuerpo igual que `BriefMarca` en `src/components/contenido/contenido-etapa3.tsx`.
- **Pedidos al falso:** llegaron 31 pedidos y ninguno fue a una tabla o ruta no simulada. Las formas vistas fueron dos `GET brand_briefs` (`select=*` y `select=colores,logo_panel,contacto`, con `rubro_id=eq.…`) y `POST brand_briefs?on_conflict=rubro_id` con `Prefer: resolution=merge-duplicates`.

### Comportamientos raros (no son fallas del arreglo)

1. **Un PUT sin la clave `contacto` borra el WhatsApp guardado** (o1: 200, quedan 5 claves). Pasa igual con `contacto` como arreglo (o4). La función trata «no vino» como «vaciado a propósito» para `whatsapp`, `web` y `direccion`. El formulario siempre manda `contacto`, así que hoy no se dispara; cualquier otro cliente de la ruta sí lo dispararía.
2. **Los valores previos de contacto que no son texto se pierden en silencio al guardar** (o2). Un `telefono` numérico y un objeto anidado `redes: {…}` desaparecieron, y un `horario` de 260 caracteres quedó en 200. Si en la base real algún `contacto` tiene números u objetos, el primer guardado los borra. No lo pude comprobar porque la base real estaba prohibida; conviene mirarlo con una consulta de solo lectura.
3. **Un cuerpo que no es JSON devuelve 400 «Perfil no válido.»** (o3). El mensaje confunde, pero no cambia nada.
4. **El resto del brief se sigue reemplazando entero** (ya existía): en o1 `servicios` quedó `[]` y `publico` `null`. Coincide con lo que dice `src/lib/asistente/catalogo.ts`.
5. **Leer y después guardar no es atómico:** dos guardados simultáneos del mismo perfil podrían pisarse. No lo probé.
6. Mandar `contacto.email` desde el cuerpo se ignora y se conserva el guardado (o5). Es coherente con el diseño; hoy no hay pantalla para editar esas claves.

### Qué no pude probar

- **PostgREST y Postgres reales:** el falso imita el upsert por lectura del código. No valida tipos de columna, RLS, restricciones ni el `jsonb` real. `tests/integracion/correr.sh` con Docker sí lo haría; no lo corrí.
- **Ingreso con el código** (`/api/acceso/ingresar`).
- **El formulario en un navegador:** repliqué su cuerpo por lectura del componente, no con clics. Tampoco probé `revalidateTag("marca-perfil")` ni que las pantallas muestren la marca actualizada.
- **Build de producción** (`next build && next start`): usé `next dev`.
- **Contenido real de `brand_briefs.contacto`** en producción.

### Archivos (todos fuera del repo)

- /tmp/claude-0/s/404693554376/scratchpad/simulado/postgrest-falso.mjs
- /tmp/claude-0/s/404693554376/scratchpad/simulado/cookie.mjs
- /tmp/claude-0/s/404693554376/scratchpad/simulado/arrancar.sh
- /tmp/claude-0/s/404693554376/scratchpad/simulado/probar.mjs
- /tmp/claude-0/s/404693554376/scratchpad/simulado/control-viejo.mjs
- /tmp/claude-0/s/404693554376/scratchpad/simulado/salida-probar.txt (salida completa de la corrida final)
- /tmp/claude-0/s/404693554376/scratchpad/simulado/app.log

Código leído: `src/app/api/contenido/brief/route.ts`, `src/lib/marca-contacto.ts`, `src/lib/acceso/session.ts`, `src/lib/acceso/autorizacion.ts`, `src/middleware.ts`, `src/lib/supabase/admin.ts` y `src/components/contenido/contenido-etapa3.tsx`, todos bajo /home/user/LEGAL-CRM.

**Herramientas usadas:** solo Bash (Node, `next dev`, curl, git en lectura) y lectura de `cerebro/00-arranque-para-agentes.md`. No usé skills, plugins ni conectores. Trabajé en /home/user/LEGAL-CRM como pedía la tarea, porque la copia /home/user/LEGAL-CRM-auditoria está en otro commit (1719a8f) y sin `node_modules`. `next dev` escribió en `.next/`, que está ignorado por git.
