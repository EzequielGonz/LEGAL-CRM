# Revisión de la prueba de formularios por un segundo agente (5/12)

Notas completas del subagente, tal como las entregó. Auditadas por Claude por muestreo. Sin datos personales ni claves.

## Segunda revisión: «Formularios, filtros y controles» contra el código

Trabajé solo leyendo en `/home/user/LEGAL-CRM-auditoria`. No toqué archivos, base ni producción.

**Sobre main y la rama:** `origin/main` está en `d732608` (5/12 16:55 UTC). De todos los archivos de esta sección, lo único que difiere entre main y la rama es el arreglo del rubro activo. El resto es idéntico en los dos lados. No pude comprobar si `d732608` ya está desplegado en Vercel.

Separé las filas agrupadas: quedan 20 partes (el informe dice 16).

### 1. Tabla

| N.º | Hallazgo | Veredicto | Main | Rama | Evidencia | ¿Gravedad correcta? |
|---|---|---|---|---|---|---|
| 1 | Guardar marca borra el contacto que el formulario no muestra | **Confirmado** | Arreglado (`d732608`, posterior a la prueba) | Arreglado (`2fc95aa`) | Antes: `git show d732608^:src/app/api/contenido/brief/route.ts` L61-65 armaba `contacto` de cero con 3 claves y hacía `upsert`. El formulario solo manda esas 3: `src/components/contenido/contenido-etapa3.tsx:90`. Hoy: `src/app/api/contenido/brief/route.ts:60-63` + `src/lib/marca-contacto.ts` | Sí, grave |
| 2 | El rubro activo cambia solo | **Confirmado** | Sigue | Arreglado (`6b63e3f`) | Main: `src/middleware.ts:76-78` graba la cookie `perfil_activo` en cualquier GET de página, también en precargas de enlaces. Las pantallas comunes la leen en `src/lib/perfil-activo.ts:15`. Rama: `src/middleware.ts:68-71`, `src/lib/perfil-ruta.ts:27-30`, `src/components/perfiles/recordar-perfil.tsx` | Sí, grave |
| 3 | La pausa general solo acepta PIN de 6 | **Confirmado** | Sigue | Sigue | `src/components/configuracion/pause-control.tsx:120-125`: `maxLength={6}`, recorta a 6 y el botón exige `pin.length !== 6`. El servidor acepta 6 u 8 (`src/lib/acceso/pin.ts:36`) y el PIN nuevo es obligatorio de 8 (`pin.ts:41`, `src/app/api/acceso/pin/route.ts:65`). Es solo de pantalla | Grave si el PIN ya es de 8; si sigue el de 6, es un riesgo latente |
| 4 | Exportar CSV da 1.000 de 11.581 sin avisar | **Confirmado por código** (las cifras no se pueden medir) | Sigue | Sigue | `src/lib/contactos/servidor.ts:109` pide `.range(0, 2000)` en una sola consulta. Si la API corta en 1.000, `truncado = todas.length > 2000` (L114) da falso. Además el aviso es solo la cabecera `X-Truncado` (`src/app/api/contactos/exportar/route.ts:32`) y el enlace es un `<a download>` (`src/components/contactos/tabla-contactos.tsx:185`): nadie la lee. Aun sin el corte de 1.000, el tope es 2.000 (`src/lib/contactos/consulta.ts:15`) | Medio, o grave si se usa como respaldo |
| 5a | «+ Agregar número» se cierra como si guardara cuando falla | **Confirmado** | Sigue | Sigue | `src/components/configuracion/notification-phones-form.tsx:23-32`: no mira `res.ok`; limpia, cierra y refresca siempre | Sí, medio |
| 5b | «+ Agregar estudio», igual | **Confirmado** | Sigue | Sigue | `src/components/configuracion/studio-form.tsx:18-28`: mismo patrón | Sí, medio |
| 6 | «Quitar» número de aviso sin confirmar | **Confirmado en parte** | Sigue | Sigue | Sin confirmación: `notification-phones-form.tsx:35-40, 52`. Pero no se borra: el servidor archiva con fecha y motivo (`src/app/api/notification-phones/[id]/route.ts:13-17`). No hay pantalla para volver a activarlo | Bajaría a menor: no choca con «nada se borra» |
| 7a | Importador: con acentos de Windows no encuentra la columna de teléfono | **Confirmado** | Sigue | Sigue | `src/lib/bases/parse-file.ts:113-118`: `Papa.parse(file, {header:true…})` sin `encoding`, lee como UTF-8. «Teléfono» queda con un carácter roto y `normalizeHeader` (`src/lib/bases/mapping.ts:1-7`) da «telfono», que no está en los alias ni en las palabras clave (L20-38, 75). Con «Celular» o «Telefono» sin tilde sí anda | Sí, medio |
| 7b | Importador: no lee el punto y coma | **Dudoso** | — | — | No se fija separador, así que Papaparse lo detecta solo, y por su documentación el «;» está entre los que prueba. No lo ejecuté (no hay `node_modules`). La causa real parece ser solo 7a | — |
| 8a | Nueva campaña: nombre de solo espacios pasa | **Confirmado** | Sigue | Sigue | `src/app/api/campaigns/route.ts:47` valida con `!name` (los espacios pasan) y L130 lo guarda sin recortar. En pantalla solo hay `required` (`src/components/campanas/new-campaign-form.tsx:222`) | Menor, no medio |
| 8b | Nueva campaña: ritmo sin tope | **Confirmado** | Sigue | Sigue | `src/components/campanas/send-limits-fields.tsx:46-106`: solo `min={1}`, sin máximo. Servidor `route.ts:145-159`: acepta cualquier número positivo y no comprueba mínimo ≤ máximo. Atenuante: en líneas Wasender el motor aplica el cupo de la línea (`src/lib/campaigns.ts:234-245`) | Sí, medio |
| 9 | Chats muestra «0 conversaciones» si falla la consulta | **Confirmado** | Sigue | Sigue | `src/components/inbox/conversation-list.tsx:86`: `if (!res.ok) return;` sin mensaje; no hay `catch`. Quedan `total=0` e `items=[]` → L289 «No hay conversaciones con estos filtros» y L294 «0 conversaciones». Sin botón de reintento (sí reintenta solo por intervalo) | Sí, medio |
| 10 | Pantallas que tardan más de 10 s | **Dudoso (no comprobable leyendo)** | — | — | El informe de rendimiento atribuye 9-10 s al parte de Jarvis (`docs/oficina/auditoria-web/datos/informe-rendimiento.md:53`). La rama tiene un arreglo para eso (`8146bf7`), main no. No medí nada | No evaluable |
| 11a | Teléfono del administrador: errores genéricos | **Confirmado** | Sigue | Sigue | `src/components/configuracion/admin-phone-form.tsx:19`: siempre «No se pudo guardar el teléfono. Reintentá.», aunque el servidor mande el motivo (`src/app/api/profile/phone/route.ts:17, 26-28`) | Sí, menor |
| 11b | Teléfono del administrador: sin validar | **Falso** | — | — | El servidor valida formato y largo: `src/lib/rutas/comprobar.ts:55`. Lo que falta es validar en pantalla y mostrar el motivo (eso es 11a) | — |
| 12 | Paginado fuera de rango muestra textos falsos | **Confirmado** | Sigue | Sigue | `src/components/ui/pager.tsx:22-24, 49`: `page` no se acota a `pages`. `src/app/(dashboard)/prospectos/page.tsx:57, 67` pide el rango tal cual; L276 muestra «No hay prospectos todavía» porque `hasFilters` ignora `pagina` (L92); L215 muestra además el mensaje técnico del error | Sí, menor |
| 13a | Importador: obligatorios sin marcar | **Confirmado** | Sigue | Sigue | `src/components/bases/import-flow.tsx:178`: `canSave` exige nombre y fuente; los campos (L366-385) no llevan marca ni `required`, y el botón queda apagado sin decir por qué (L413) | Sí, menor |
| 13b | Errores en inglés | **Dudoso** | Sigue | Sigue | En el importador hay base: `import-flow.tsx:100` muestra el mensaje crudo de la librería, y `prospectos/page.tsx:215` el de la base. En «Nueva cita» no encontré ninguno: `src/components/agenda/formulario-cita.tsx:54-71` valida en castellano. El informe no dice en qué pantalla lo vio | Menor |
| 13c | Cambiar PIN: «nuevo» y «repetir» sin comparar | **Falso** | — | — | El servidor compara y responde «La confirmación no coincide con el PIN nuevo» (`src/app/api/acceso/pin/route.ts:68-70`), y la pantalla lo muestra (`src/components/configuracion/access-settings.tsx:71`). Solo falta comparar antes de enviar; el probador no hizo el cambio real | — |
| 13d | «1 movimientos» | **Confirmado** | Sigue | Sigue | `src/components/ui/pager.tsx:38` usa `unit` fijo en plural; `src/app/limpieza/page.tsx:100` pasa `unit="movimientos"` | Sí, menor |

### 2. Totales (20 partes)

- **Confirmado: 15** — 1, 2, 3, 4, 5a, 5b, 6 (en parte), 7a, 8a, 8b, 9, 11a, 12, 13a, 13d.
- **Falso: 2** — 11b y 13c.
- **Dudoso: 3** — 7b, 10 y 13b.

Hoy quedan sin arreglar en main 14 de los 15 confirmados (todos menos el 1). En la rama, 13 (todos menos el 1 y el 2).

### 3. Hallazgos nuevos

1. **Números de aviso: el servidor no valida el teléfono.** `src/app/api/notification-phones/route.ts:31-38` guarda cualquier texto no vacío. Sumado a 5a, un número mal escrito queda como destino de avisos sin ningún error.
2. **Estudios: el servidor no valida nada.** `src/app/api/studios/route.ts:9-17` inserta `body.name` y `body.area` tal cual (nombre de espacios, área arbitraria), y un cuerpo que no es JSON hace fallar la ruta.
3. **«Guardar» puede quedar trabado en esos dos formularios.** No hay `try/finally` (`notification-phones-form.tsx:22-28`, `studio-form.tsx:17-23`): si se corta la conexión, el botón queda deshabilitado hasta recargar. «Quitar» tampoco avisa si falla (L37).
4. **Teléfono del administrador: guardar el campo vacío borra el número y dice «guardado».** `src/lib/rutas/comprobar.ts:54` devuelve `telefono: null` y `admin-phone-form.tsx:19` muestra éxito, sin confirmar. Es el teléfono principal de avisos.
5. **El aviso de corte del CSV no puede dispararse nunca**, ni con el tope propio de 2.000: nada lee la cabecera `X-Truncado`. Amplía el hallazgo 4.

### 4. Qué no pude comprobar leyendo

- Si `d732608` está desplegado en producción.
- Las cifras del CSV (1.000 de 11.581) y que el corte venga del límite de filas de la API: no hay `max_rows` en el repo, es configuración del proyecto de Supabase.
- Los tiempos de carga (hallazgo 10).
- El comportamiento real de Papaparse con «;» (7b).
- Qué largo tiene hoy el PIN, que define si el 3 ya bloquea la pausa.
- Qué contacto tenían las tres marcas antes del guardado de prueba.
- En qué pantalla se vieron los «errores en inglés» (13b).
- El efecto del arreglo del rubro activo en el navegador: solo leí la lógica.

Herramientas usadas: git, búsqueda y lectura de archivos. Ninguna skill, plugin ni conector.
