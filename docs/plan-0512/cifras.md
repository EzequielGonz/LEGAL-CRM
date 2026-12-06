# Cifras únicas, Hoy compacto, velocidad y recordatorios (05/12)

Escritorio Análisis · Analista de datos. Paquete «cifras» (plan A7 + B2). Rama `p5/cifras`.

**Estado:** especificado, implementado y probado en la copia (pruebas unitarias, tipos y lint). **No publicado ni habilitado:** no se subió nada, no se desplegó y las migraciones 0680 y 0681 **no se aplicaron** a la base.

---

## 1. En tres líneas

1. **Una sola cifra de «Esperan respuesta»** para todo el panel: te escribieron o pidieron una persona, y nadie les contestó, sin repetir a nadie. La usan Resumen (Hoy), el Resumen de todo, Perfiles, Activos, Chats y Salud. «Responder a N» abre una lista con exactamente N.
2. **Hoy compacto y rápido:** «Para decidir» arriba, botones que abren su lista (ninguno recarga Hoy), cada cifra una sola vez con su enlace y el aviso en una línea. Las lecturas pasan de unas 8 esperas en serie a una sola tanda.
3. **Recordatorios por contacto:** «recordame llamar el martes 10 h» desde la ficha o el chat. Se ven en Hoy el día que vencen, con «Hecho» y «Posponer».

---

## 2. Qué cambia, pantalla por pantalla

### 2.1 Menú lateral → **Resumen** (la pantalla «Hoy» de cada perfil, `/hoy?perfil=…`)

**Antes** (de arriba abajo, en 1440×900 «Para decidir» quedaba debajo del primer pantallazo):

```
[franja de estado]
[saludo con montañas y sol]   [tarjeta de vidrio «Para decidir hoy: 3» (no hacía nada)]
[«Ver 3 cosas para decidir»]  [atajos Chats · Contactos · Citas · Seguimiento (repetían el menú)]
«Tu semana, en cajitas»: Captados sin derivar (con anillo) · Escribieron · Captados · Derivados · Contactados
«La semana, paso a paso» (las mismas 4 cifras otra vez, en barras)
Para decidir: Responder a 5 · Atender a 14 que pidieron una persona · Derivar a 19 · …
   (los botones «Responder» y «Derivar» recargaban Hoy con «Ver más» abierto)
[Ver más: chips · motivos · cola «Atención humana» · cola «Captados para derivar» · descartes · bot]
```

**Después:**

```
[lo grave, si hay: una línea en rojo]
Jarvis · VITA   Buen día                                           [Hablar con Jarvis]
«3 personas te esperan para que les respondas. Hay 19 captados para pasar a quien los atiende.»
┌ Para decidir ─────────────────────────────────────────────────────────────────┐
│ Recordatorios de hoy: Llamar · María L. · Hoy 10:00     [Hecho] [Posponer]      │
│ Responder a 3 personas · 2 pidieron hablar con alguien  [Resolver acá] [Responder]
│ Derivar a 19 captados · 15 esperan hace más de 24 horas  [Resolver acá] [Derivar] │
│ Revisar la campaña · Campaña con fallas · 0 de 182, 4 no salieron        [Ver]   │
│ Revisar 2 posibles captaciones                                        [Revisar] │
└───────────────────────────────────────────────────────────────────────────────┘
Esta semana:  318 Contactados · 34 Escribieron · 9 Interesados · 4 Captados · 2 Derivados  (cada una abre su lista)
[Todo en orden / puntos para revisar: una línea]
[Ver más: líneas y campañas · motivos de paro · descartes · lo que hace el bot]
```

| Qué | Antes | Después |
|---|---|---|
| «Responder a N» | N = cola del bot + posibles + pidieron, con repetidos; botón recargaba Hoy | N = lista única «Esperan respuesta»; «Responder» abre `/hoy/responder` con esas N; «Resolver acá» abre la lista corta con acciones en el lugar |
| «Atender a 14 que pidieron una persona» | fila aparte (otra cuenta) | dentro de «Responder a N», con el detalle «2 pidieron hablar con alguien» |
| «Derivar a N» | recargaba Hoy; el botón de cada fila abría la ficha | abre la lista «Captados sin derivar» (exactamente N) o «Resolver acá» para derivar en el lugar |
| «Todo al día» | lo decía con gente que había pedido una persona (Autos) | solo si no hay nadie esperando, ni captados, ni recordatorios, ni posibles |
| Cifras de la semana | 4 veces repetidas, sin enlace | una fila, cada cifra una vez, con enlace a su lista en Resultados |
| Retirado | tarjeta de vidrio, atajos, cajitas, barras, anillo y las dos colas | archivado en `src/archivo/inicio/` (no se borró nada) |

### 2.2 Nueva: **Resumen → «Responder» → «Esperan respuesta»** (`/hoy/responder?perfil=…`)

Lista de quienes esperan, el que más esperó primero, con «Te escribió», «Pidió hablar con una persona» o las dos, y los botones «Responder» (chat) y «Ficha». Es la lista que cuentan todas las pantallas.

### 2.3 Menú lateral → **Conversaciones → Activos** (`/conversaciones`)

| Antes | Después |
|---|---|
| El anillo «Esperando respuesta» contaba solo los chats sin respuesta: en Autos decía «Nadie te está esperando. Todo contestado» con una persona que había pedido hablar | Cuenta la lista única. «Responder ahora» abre `/hoy/responder` (antes recargaba Hoy en un ancla que ya no existe) |
| Contactos vacío: «Derivar a los N captados» iba a la cola de Hoy | Abre la lista «Captados sin derivar» |

### 2.4 **Resumen de todo** (`/resumen`, desde la portada de Perfiles)

| Antes | Después |
|---|---|
| «Esperan respuesta» contaba solo «Esperan a una persona» y su lista abría otra cosa | La misma lista única: la cifra y la lista corta salen de la misma lectura |
| «Captados sin derivar» abría Hoy con «Ver más» | Abre su lista |

### 2.5 **Perfiles** (portada, `/perfiles`)

| Antes | Después |
|---|---|
| Chip «14 piden una persona» (otra cuenta) | «3 esperan respuesta» (la lista única) |
| La pantalla se volvía a pedir cada 20 s y recalculaba todo | Cada 60 s, con memoria de 30-60 s en el servidor |

### 2.6 **Conversaciones → Todos los chats**, filtro «Esperan»

Muestra los chats de la lista única (antes sumaba los captados que volvieron a escribir con otra regla).

### 2.7 Menú lateral → **Salud del sistema**

- «El bot no pudo contestar…» y «audios sin pasar a texto»: el botón dice «Ver quiénes esperan respuesta» y abre la lista única.
- La pantalla ahora comprueba la sesión por sí misma (antes dependía solo del middleware).

### 2.8 **Ficha** y **chat** (panel derecho del chat)

Arriba de todo, un campo **«Recordatorio»**: se escribe como se dice («llamar el martes 10 h», «mañana a la tarde mandar el presupuesto», «en 2 horas»). Antes de guardar se ve cómo se entendió («Se va a anotar: Llamar · Martes 8/12 10:00»). Debajo, los pendientes de ese contacto con «Hecho» y «Posponer» (en una hora, mañana 9 h, en una semana).

### 2.9 Campaña: el cartel «Campaña con fallas · X no salieron»

| Antes | Después |
|---|---|
| X eran los fallidos de **todo el perfil** en 24 h: una campaña sin errores podía decir «17 no salieron» por fallas de un seguimiento | X son solo los de **esa campaña** (`metadata.campaign_id`). Salud sigue mostrando los del perfil, con su nombre |

### 2.10 Rubro activo

| Antes | Después |
|---|---|
| Abrir un chat o una campaña por id en la raíz (`/inbox/<id>`) anotaba Jurídico como activo | No cambia nada: la dirección sola no dice el perfil |
| La pantalla real dentro del video de la Oficina podía cambiar el perfil activo | Dentro de un marco no se anota nada |
| Un enlace fijo a una pantalla de Jurídico (por ejemplo desde una ficha) dejaba Jurídico activo | Solo cuenta si se venía navegando en Jurídico |
| Pasar por `/perfiles` | Ya no cambiaba desde el 04/12; sigue igual (comprobado en las pruebas) |

---

## 3. Velocidad: antes y después

**Cómo se midió.** Esta copia no tiene claves ni acceso a la base, así que **no se pudo medir contra la base real**. Se dejan:
- las cifras de antes, de los informes ya hechos;
- la cuenta de esperas en serie antes y después (lo que manda en el tiempo de servidor);
- un script para medir en la Preview: `BASE_URL=… SESION=… node tests/velocidad/medir.mjs` (solo lectura).

| Pantalla | Antes (medido) | Esperas en serie antes | Esperas en serie después | Estimado después* |
|---|---|---|---|---|
| Hoy (Resumen) | 11,8-12,4 s el 27/11 (con el parte de Jarvis); 0,6-2,7 s de HTML el 04/12 | ~8 tandas + Meta hasta 7 s | 1 tanda; adentro, a lo sumo 4 idas a la base (la lista de quienes esperan) y Meta con tope de 2,5 s, en paralelo | 0,5-1,5 s; peor caso ~2,6 s si Meta tarda |
| Salud | 11,8 s el 27/11 | 2 tandas + Meta en serie + perfiles sin línea + presupuesto | 1 tanda con todo adentro y Meta con tope de 2,5 s | 0,6-1,5 s; peor caso ~2,6 s |
| Perfiles | 0,7-2,5 s; sondeo cada 20 s | 1 tanda por perfil, sin memoria | Igual, con memoria de 30 s (cifras) y 60 s («Esta semana»); sondeo cada 60 s | 2.ª vista en el minuto: < 0,5 s; un tercio de los pedidos |
| Oportunidades | sin medición propia | 1 tanda | 1 tanda + índice para «pidieron una persona» (0681) | igual o mejor |

\* Estimado con 120-260 ms por ida a la base (`profile_metrics` tiene 262 ms de media, `docs/plan-0512/rutas-y-velocidad.md`). **Hay que confirmarlo** corriendo el script en la Preview después de aplicar 0681.

Otros cambios de velocidad:
- La cola de Hoy toma el último mensaje de cada chat con `conversation_last_messages` (una fila por chat). Antes traía hasta 1500 mensajes y la base corta en 1000: con chats largos, algunos quedaban afuera de la cuenta.
- Las cifras de la semana de Hoy piden solo las cinco que se muestran (antes 8, con 3 llamadas a `embudo_etapa`) y se guardan 60 s.
- Lo que lleva nombres se guarda solo en la memoria de la instancia, nunca en la caché de datos de Vercel.

---

## 4. Qué se probó y qué no

**Probado en la copia:**
- `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit`: sin errores.
- `npm run lint`: sin avisos.
- Pruebas unitarias: toda la suite pasa (ver el número en el informe de cierre). Nuevas:
  - `cifras-unicas.test.ts`: la unión sin repetidos, los descartes, «sin leer» en vez de cero, la memoria corta, el tope y que todas las pantallas lean la misma lista.
  - `recordatorios.test.ts`: frases («martes 10 h», «mañana a la tarde», «en 2 horas», «el 12/12», «próximo viernes»), fechas pasadas, posponer, los del día y la fecha en palabras.
  - `velocidad-hoy.test.ts`: una sola tanda en Hoy, Meta con tope, cartel de campaña con sus fallas, Salud en paralelo, sondeo a 60 s.
  - Se actualizaron `hoy-resumen`, `resumen-lista` y `separacion-perfiles` (con el motivo en cada prueba).

**No probado:**
- Contra la base real ni en la Preview: ni la velocidad, ni las listas con datos reales, ni los recordatorios (la tabla no existe hasta aplicar 0680).
- `npm run build` (pedido: no correrlo).
- A ojo en el navegador: el nuevo Hoy, la lista `/hoy/responder` y el campo de recordatorio no se vieron en pantalla. Falta una pasada visual en oscuro y claro, con teclado y lector de pantalla.

---

## 5. Migraciones (no aplicadas)

| Número | Qué hace | Cómo aplicar | Cómo revertir |
|---|---|---|---|
| `0680_recordatorios.sql` | Tabla `recordatorios` (perfil, contacto, chat, texto, vence, estado, pospuesto, archivado con motivo), dos índices, RLS activa y sin permisos para la clave pública | En el editor SQL de Supabase o `supabase db push`, después de aprobar la rama. Repetible (`if not exists`) | No hace falta borrar nada: sin la tabla, Hoy dice «No se pudieron leer los recordatorios» y la ficha no muestra pendientes. Para sacarla del todo, a mano y con respaldo: `alter table public.recordatorios rename to recordatorios_archivo_0680;` |
| `0681_indices_velocidad_hoy.sql` | Cuatro índices: captados y derivados por fecha, «pidieron una persona» por perfil, y fallidos por campaña y fecha | Igual. Repetible. En tablas grandes conviene crearlos a mano con `concurrently` | `drop index concurrently if exists <nombre>;` (no toca datos) |

**Orden:** primero 0680 y 0681; después se publica el código. Si el código sale antes, Hoy funciona igual (los recordatorios figuran como «no se pudieron leer»).

---

## 6. Riesgos

1. **La cifra cambia de valor** en Perfiles y Resumen: antes contaba solo a los que pidieron una persona; ahora también a quienes escribieron y nadie les contestó. Va a ser igual o mayor. Es a propósito (una sola cuenta), pero conviene avisarle al dueño.
2. **«Esperan respuesta» depende de dos lecturas.** Si una falla, la cifra figura «—» (no se muestra un número a medias).
3. **Meta con tope de 2,5 s:** si Meta tarda, la línea figura «sin comprobar» en Hoy y Salud omite esa vez el acceso de las líneas (no inventa una alarma). La memoria de 2 minutos lo completa en la vista siguiente.
4. **Memoria corta (20-60 s):** después de responder o derivar, una cifra puede tardar hasta 20 s en bajar en otra pantalla.
5. **Recordatorios:** la frase la vuelve a interpretar el servidor; si una frase rara se entiende mal, se ve antes de guardar. Horario fijo de Buenos Aires (UTC−3).
6. **Hoy cambia de forma:** se retiraron bloques que el dueño veía (cajitas, anillo, barras). Quedan archivados en `src/archivo/inicio/` para volver atrás si no le gusta.
7. **Commits intermedios:** el cambio de nombre del bento viejo quedó en el commit de recordatorios; la rama compila al final, no necesariamente en cada commit intermedio.

---

## 7. Herramientas usadas

Lectura del cerebro (`ORDENES.md`, `cerebro/DUENO.md`, `cerebro/00-arranque-para-agentes.md`, plan 27/11 y análisis del 27/11), los informes de rendimiento de la Oficina y `docs/plan-0512/rutas-y-velocidad.md`. Bash, git, TypeScript, ESLint y las pruebas de Node. Sin conectores, sin servicios pagos, sin acceso a la base.
