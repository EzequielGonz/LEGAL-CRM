# Menús, búsqueda Ctrl+K y modo tutorial (B1 · 10/12)

Rama `p5/menus`, que sale de `p5/integracion`. No se publicó, no se aplicó nada a la base y no se mandaron mensajes.

## 1. Qué cambia en la barra del menú

Los cuatro perfiles tienen la misma barra. El de abajo es Marketing; en Jurídico las direcciones son las de siempre (`/inbox`, `/agentes`, `/campanas`).

**Antes (del 22/11):**

```
Barra:  Hoy · Chats · Campañas · Resultados · Salud · Más
Más:    Contactos · Bot IA · WhatsApp oficial (Meta) · WhatsApp por QR (Wasender) · Redes · Ajustes
        + Bandeja para Claude · Jarvis · los cuatro perfiles · Biblioteca de agentes · Comparar agentes · Cambiar de perfil
```

**Después:**

```
Barra:  Hoy · Chats · Contactos · Campañas · Resultados · Más
Más:    Bot IA (con atajos: Probar · Biblioteca · Comparar · Entrenamiento)
        WhatsApp oficial (Meta) · WhatsApp por QR (Wasender) · Redes · Salud · Ajustes
        + Bandeja para Claude · Jarvis · los cuatro perfiles · Cambiar de perfil · Buscar (Ctrl+K) · Modo tutorial [interruptor]
Encabezado (arriba a la derecha):  [Buscar Ctrl K]  [Hablar con Jarvis]
Pie del menú (computadora):        Cerebro · Modo oscuro · Modo tutorial [interruptor] · Cambiar de perfil · Salir
Barra de arriba (celular):         logo y nombre ·········· [lupa] [Jarvis]
```

| Pantalla o lugar | Antes | Después | Por qué |
|---|---|---|---|
| Barra | Salud ocupaba un lugar | Contactos ocupa ese lugar y abre en **Captados** | A Contactos se entra todos los días; a Salud no. Si algo se traba, la franja roja de salud sigue apareciendo arriba de cada pantalla. |
| Contactos · pestañas | Etapas · Citas · Seguimiento · … | **Captados** · Etapas · Citas · Seguimiento · … | Lo primero que hay que mirar es quién está para derivar. |
| Bot IA · pestañas de arriba | Bot IA | Bot IA (sin cambio) | Las pestañas internas del bot (Probar, Biblioteca, Comparar) son de la pantalla del bot. |
| Más · tarjeta Bot IA | Solo el título | Título y atajos: Probar · Biblioteca · Comparar · Entrenamiento | Biblioteca y Comparar quedan dentro de Bot IA, como se pidió. |
| Más · otros accesos | «Biblioteca de agentes» y «Comparar agentes» sueltos | Ya no están sueltos; se suman «Buscar» y «Modo tutorial» | Eran los mismos destinos que la tarjeta Bot IA. |
| Asistentes | Jarvis y Bandeja | Jarvis (encabezado y Ctrl+J) y Bandeja (en «Más»), sin cambio | Quedan como los dos asistentes. |
| Marketing · Extraer negocios | El buscador viejo de Google Maps solo se abría desde una pestaña oculta | Debajo del formulario: «Ver búsquedas anteriores» | La pantalla no tenía cómo abrirse. Se enlazó; no se borró nada. |

Revisé las demás pantallas de Marketing y todas tienen cómo abrirse. `lead/[id]` se abre desde la lista de leads; `casos-cerrados` sigue como pestaña oculta, igual que antes, porque Captados la reemplazó el 06/12.

## 2. Búsqueda con Ctrl+K o Cmd+K

- **Cómo se abre:** con Ctrl+K (Cmd+K en Mac), con el botón «Buscar» del encabezado, con la lupa del celular o desde «Más». En las pantallas que no son de un perfil (Cerebro, Oficina, Jarvis, Bandeja, Perfiles) hay un botón «Buscar» abajo a la derecha.
- **Qué encuentra:**
  - Pantallas del menú del perfil, con sus vistas.
  - Cerebro, Mapa, Oficina, Jarvis, la Bandeja de ese perfil y Cambiar de perfil.
  - Acciones: hablar con Jarvis, prender o apagar el modo tutorial, ver el recorrido de la pantalla y cambiar entre modo oscuro y claro.
  - Desde dos letras: contactos, chats y campañas del perfil.
- **Rubros separados:** el servidor (`/api/buscar`) pide sesión (`requireSession`) y toma el perfil activo. Busca los contactos con `rubro_id` del perfil y los chats y campañas con las áreas del perfil. Antes de responder vuelve a filtrar (`resultadosDelServidor`), así que si la consulta se equivocara igual no saldría nada de otro rubro. Fuera de un perfil no se busca ninguna persona.
- **Datos personales:** del teléfono se muestran solo los últimos 4 dígitos («termina en 1234»), para distinguir a dos personas con el mismo nombre.
- **Teclado y lector de pantalla:**
  - Es un diálogo con un campo `combobox` y una lista `listbox`.
  - Las flechas mueven la opción activa y el lector la anuncia (`aria-activedescendant`).
  - Enter abre la opción, Escape cierra y el foco vuelve al lugar donde estaba.
  - El resto de la página queda inerte mientras está abierta.
  - La cantidad de resultados se anuncia con `role="status"`.

Archivos:
- `src/lib/paleta-busqueda.ts` (reglas puras)
- `src/app/api/buscar/route.ts`
- `src/components/ayuda/paleta-busqueda.tsx`

## 3. Modo tutorial

- **Cómo se prende:** con el interruptor «Modo tutorial» del pie del menú o de «Más». Es un `role="switch"`, así que el lector dice si está prendido. También se prende desde la búsqueda («Prender el modo tutorial»). El navegador lo recuerda.
- **Qué hace:**
  - La primera vez que entrás a cada pantalla con el modo prendido, aparece una tarjeta chica.
  - La tarjeta marca con un borde dorado el elemento real de la pantalla y lo explica en una o dos frases.
  - Tiene Anterior, Siguiente y Saltar (o Listo / Cerrar en el último paso) y un botón para apagar el tutorial.
  - Después, el recorrido se vuelve a ver con «Recorrido» o con «Ver el recorrido de esta pantalla» en Ctrl+K.
- **Pantallas con recorrido:** Hoy, Chats, Ficha, Captados, Campañas, Bot IA, Oficina, Cerebro, Mapa, Jarvis y Bandeja.
- **No bloquea el panel:**
  - La tarjeta no es modal y el borde no captura clics, así que se puede seguir usando todo.
  - Escape cierra la tarjeta y el foco vuelve a donde estaba.
  - Con «reducir movimiento» no hay desplazamiento suave ni transiciones.
- **Si un elemento no está** (por ejemplo, una lista vacía), el paso se muestra igual, centrado abajo y sin marcar nada.
- **Textos editables:** están en `src/lib/tutorial/pasos.ts`. Es un archivo de datos: cada paso tiene dónde señalar (selectores CSS en orden de preferencia), un título y un texto.

Archivos:
- `src/lib/tutorial/pasos.ts`
- `src/lib/tutorial/reglas.ts`
- `src/components/ayuda/recorrido-tutorial.tsx`
- `src/components/ayuda/interruptor-tutorial.tsx`
- `src/components/ayuda/ayuda-global.tsx`, montado una vez en `src/app/layout.tsx` (no en /login, /landing ni /recuperar)
- `src/components/ayuda/ayuda.css`: oscuro de tonos profundos con acento dorado, modo claro con contraste AA, sin pasteles

## 4. Qué se probó y qué no

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | Pasan |
| `npm run lint` | Sin avisos ni errores |
| Pruebas unitarias (todas) | 1434 de 1434 |
| Pruebas nuevas: `tests/unitarias/menus-paleta-tutorial.test.ts` | 12 |
| Pruebas actualizadas al menú nuevo | `menu-y-marca`, `menu-a-medida` y `cartera-y-horario` |

Las 12 pruebas nuevas cubren:
- coincidencia sin tildes;
- que cada perfil vea solo sus pantallas y nunca rutas de otro;
- el filtro por rubro y área del servidor;
- las direcciones de Jurídico;
- el teléfono acortado;
- grupos y flechas;
- Ctrl+K y Cmd+K;
- que cada pantalla tenga pasos cortos;
- reconocer la pantalla por la dirección en los cuatro perfiles;
- arranque, progreso y lectura segura de lo guardado.

**No se probó:**
- `npm run build`: se corre al integrar.
- Navegador real: no se vio la paleta ni la tarjeta del tutorial en pantalla, ni con lector de pantalla. Queda para la revisión visual de la integración.
- `/api/buscar` contra la base real: solo se probaron sus reglas puras. La consulta usa las mismas columnas que `buscarPersonas` y el Inbox.
- Que todos los selectores del tutorial existan en cada pantalla con datos reales. Revisé que existan en el código (`#hoy-lista`, `#conv-semana`, `#cp-resultado`, `#camp`, `.bot-pestanas__lista`, `#oficina`, `#cz-mapa-q`, `#asistente-chat`, `#bandeja-abiertas` y otros). Si alguno falta, el paso se muestra centrado.

## 5. Migraciones

`supabase/migrations/0695_busqueda_paleta.sql` es **opcional**: el código funciona sin ella. Habilita `pg_trgm` y crea dos índices GIN de trigramas sobre `contacts.full_name` y `contacts.phone`, para que buscar por nombre o teléfono siga rápido cuando la tabla crece. No cambia datos, no toca la RLS y no da permisos a la clave pública. Los números 0696 y 0697 no se usaron.

- **Aplicar:**
  - Cada sentencia sola, en el editor SQL de Supabase o con psql. `create index concurrently` no corre dentro de una transacción.
  - Con cero campañas enviando: `select count(*) from campaigns where status = 'en_curso';` tiene que dar 0.
  - Comparar el plan de una búsqueda con `EXPLAIN (ANALYZE, BUFFERS)` antes y después.
- **Revertir:**
  - `drop index concurrently if exists public.contacts_nombre_trgm_idx;`
  - `drop index concurrently if exists public.contacts_telefono_trgm_idx;`
  - La extensión se deja.
- **Si una sentencia se corta:** queda un índice «invalid». Se borra con el `drop` y se vuelve a correr.

## 6. Riesgos

- **Pantallas comunes:** cambió el orden de la barra en los cuatro perfiles y quien tenga el menú personalizado verá su versión. Los menús guardados se aplican por clave, así que un perfil con «Campañas» movido sigue igual.
- **Ctrl+K del navegador:** en Chrome, Ctrl+K enfoca la barra de búsqueda. La paleta lo intercepta solo dentro del panel. Firefox se comporta igual.
- **Consultas por tecla:** cada tecla (con 200 ms de pausa) hace hasta 3 consultas chicas, cada una con tope de 10 filas. Sin la migración 0695, buscar con `%texto%` en contactos recorre las filas del rubro. Si la búsqueda se nota lenta, aplicar 0695.
- **Primer commit sin compilar solo:** el primer commit (`c4edb49`) ya importa `src/components/ayuda/*`, que entra en el commit siguiente. La rama completa compila. Si se elige un solo commit con cherry-pick, hay que llevar los tres.
- **Conflictos al integrar:** este paquete toca `encabezado-panel.tsx`, `menu-mas.tsx`, `menu-perfil.tsx` y `layout.tsx`. Si otro paquete tocó los mismos archivos (retoque de diseño), puede haber choque al fusionar; en ese caso, sumar las dos partes.

## Herramientas usadas

- Mapa del código para ubicar menú, marco y anclas.
- Las reglas del proyecto sobre rubros separados, accesibilidad y pruebas (skills `kocos-crm-reglas-de-captacion`, `kocos-crm-diseno-y-accesibilidad` y `kocos-crm-pruebas-de-aceptacion`, aplicadas a mano).
- Prácticas de Next y Supabase para la ruta e índices concurrentes.
