# Plano 03 · Inicio y navegación

Etapa 3 del plan de Codex (páginas 11, 12, 25 y 26). Base revisada: rama `claude/epic-mendel-0i3lia`, commit `bd64c40`. Este plano **especifica**; no hay nada implementado. No se consultó la base ni producción, y las alturas de la sección 3 son de diseño: se miden en el lote 3G. Sigue a los planos 04 y 05.

Los números de línea son de ese commit y se van a correr: manda el nombre de la función o del bloque.

**Corregido el 26/12 con la orden 55** (`cerebro/expectativa-diseno.md`). «No me gusta para nada el inicio... no se entiende nada, falta textura, sombra, fondo, 3d, animaciones, todo... esta muy generico». Este plano manda en **qué hay, en qué orden y qué hace cada cosa**. Cómo se ve lo fija la **muestra del Inicio**, que se arma aparte, con su «este sí». Lo que acá pedía sacar la escena o dejar un fondo liso ya no vale.

## 0. En una pantalla

| Tema | Decisión |
|---|---|
| Lugar principal | `/perfiles` es **Inicio** (los cuatro negocios). `/hoy?perfil=` es el **Inicio de cada negocio** |
| Primera pantalla del celular | Barra, lo que sigue con su motivo, dos accesos y los negocios, sin desplazar |
| Orden de los negocios | VITA, Kocos Marketing, Compara Tu Obra Social, Automotores Kocos. Fijo en el código, no en la base |
| Cada negocio muestra | Captados, prioritarios, último mensaje y una alerta. Cada cifra abre su lista exacta |
| Lo que sigue | Uno solo, elegido por reglas escritas. Si no hay nada, retomar la última tarea |
| Editar inicio | Fijar, ocultar, mover, tamaño y restaurar. Se guarda en cada dispositivo |
| Barra superior | Negocio y entorno, búsqueda, Jarvis y la acción de la pantalla |
| Lateral | Siete familias. Salud queda al pie, siempre visible; lo técnico, en «Más» |
| Barra del celular | Inicio, Chats, la acción de la pantalla y Más |
| Accesos rápidos (dock) | Cuatro favoritos y la última tarea. Solo en computadora; se oculta |
| Rutas viejas | Todas siguen andando y llevan el contexto |
| Aspecto | Un lugar con fondo, materiales, luz y una escena 3D que sirve para trabajar. Sale de la muestra del Inicio y del plano 06 |
| Base | **Ninguna migración.** La 0740 queda libre |

## 1. Objetivo, en palabras del dueño

- Entrar y ver al toque qué negocio necesita algo, y resolverlo desde ahí: «resolver todo desde el mismo panel».
- «ves todo esto que depende de mi, deberia estar en un costado apenas entras a los perfiles del panel, yo tocar un tilde o una cruz y listo».
- «simplificalo en uno solo»: un lugar para cada herramienta.
- «la salud del sistema está súper escondida» (11/12): no se vuelve a esconder.
- «te vuelven loco las advertencias»: un aviso con motivo, no una pared.
- Un inicio que sirve sin configurar y se puede personalizar.

## 2. Qué existe hoy

**Medido el 23/12 en 390 × 844:** la portada pasaba los 5.600 px y el primer negocio aparecía a los 1.383. Antes estaban Cerebro, Claude, Oficina, Laboratorio y Jarvis.

| Qué | Dónde | Qué se hace |
|---|---|---|
| Portada: accesos, título, decisiones, centro de trabajo, tarjetas | `src/app/perfiles/page.tsx:56-103` | **Se reconstruye** el orden y el dibujo |
| «Para abrir X elegí con qué perfil» (`?next=`) | `src/app/perfiles/page.tsx`, bloque `destino` | **Se conserva**, primero de todo |
| Consulta única cada 60 s, con tope de 20 s y aviso de datos viejos | `perfil-selector.tsx`: `crearConsultaUnica`, `usePerfilesEnVivo`, `AvisoDatosViejos` | **Se conserva** entera |
| Editar nombre, logo y color; menú de tres puntos | `perfil-selector.tsx`: `EditarPerfil`, `MenuAcciones` | **Se conserva** |
| Tarjeta grande de computadora: semana, última base, últimos captados | `src/components/perfiles/selector-pc.tsx` | **Se archiva**; la semana pasa a Resultados y la última base, al Inicio del negocio |
| Accesos centrales (cinco pastillas y «Resumen de todo») | `accesos-centrales.tsx` | **Se archiva**; van a la familia Oficina y a «Ver todas» |
| Centro de trabajo: «Mi trabajo», «Con IA», «Empresa» | `centro-trabajo.tsx` | «Mi trabajo» **es** el Inicio nuevo; las otras dos vistas pasan a su pantalla |
| Orden de los negocios sacado de `rubros.sort_order` | `src/lib/perfiles-stats.ts:51-63` | **Se reemplaza** por el orden de la orden 1 |
| Cifras de la semana que abren la lista de la semana | `src/lib/perfil-accesos.ts`: `hrefDeCifra` | **Ya resuelto** el 24/12. Se conserva |
| «Citas» de la semana: cuenta por fecha de carga y abre la agenda por fecha de la cita | `resumenCifras`, `hrefDeCifra` | **Se retira** de la portada; las citas van por su día |
| Hoy de cada negocio, con lecturas a la vez y topes | `src/components/inicio/tablero-hoy.tsx`, `hoy-bento.tsx`, `src/lib/hoy/resumen-hoy.ts` | **Se conserva** la lectura; se ordena la pantalla |
| «Todo en orden» solo si se pudo comprobar | `resumen-hoy.ts`: `loSinComprobar`, `franjaDeEstado` | **Ya resuelto** el 24/12. Se conserva |
| Resumen de todo, con filtros y listas que se resuelven ahí | `/resumen`, `resumen-vivo.tsx`, `src/lib/resumen/filas.ts` | **Se simplifica**: pasa a ser «Ver todas» |
| Decisiones con tilde o cruz, sin límite de filas | `lista-decisiones.tsx:97` | **Se amplía**: tres y «Ver todas (N)» |
| Menú: Hoy, Chats, Contactos, Campañas, Resultados, Salud y «Más» | `src/lib/menu.ts`: `seccionesDeFabrica` | **Se reconstruye** en siete familias |
| Barra del celular: Hoy, Chats, Contactos, Campañas y Más | `menu.ts`: `barraCelular`; `menu-perfil.tsx` | **Se reemplaza** |
| Lateral que se pliega sin salto (cookie) | `src/lib/menu-plegado.ts` | **Se conserva**; es el modelo para guardar preferencias |
| Menú a medida por negocio | `src/lib/personalizacion/{menu,servidor}.ts` | **Se conserva** y se completa |
| Búsqueda con Ctrl+K: pantallas, personas y acciones; ya lleva `volver` | `src/lib/paleta-busqueda.ts`, `src/components/ayuda/paleta-busqueda.tsx` | **Se conserva**; se completa |
| Buscador en la portada del celular, al pie | `ayuda-global.tsx`, `ayuda.css:53-54` | **Se sube** a la barra |
| Atajos G y letra, `data-atajo-nuevo` | `src/lib/atajos.ts`, `atajos-globales.tsx:82-86` | **Se conserva**; alimenta la acción de la pantalla |
| Direcciones viejas del teléfono y `/redes/whatsapp` | `next.config.mjs`, `menu-y-direcciones-2412.test.ts` | **Ya resuelto** el 24/12 |
| `/derivar` manda siempre a `/perfiles` | `src/app/derivar/page.tsx` | **Se corrige**: lleva a los captados sin derivar |
| Avisos web: se registran al activarlos en Ajustes (`push-controls.tsx:117`); el registro general quedó en una pantalla que ya no se abre | `src/app/telefono/layout.tsx:26` y la redirección de `/telefono` | **Se corrige** montándolo en el panel y en Inicio |
| Barras y burbuja de Jarvis: solo dentro del marco de un negocio | `marco-perfil.tsx:55,71,94` | **Se suma** un marco general (3.7) |
| Persona en crisis: se cuenta dentro del componente y, si falla, no muestra nada | `cartel-crisis.tsx:13-26` | **Se corrige**: una lectura que distingue «no hay» de «no pude leer» |
| Marca de entorno | `src/components/ui/marca-entorno.tsx` (ola 1) | Se apoya en ella |

## 3. La solución

### 3.1 Un lugar para cada cosa

| Dirección | Qué es | Cambia |
|---|---|---|
| `/perfiles` | **Inicio**, los cuatro negocios | Mismo lugar; otra pantalla |
| `/hoy?perfil=` | **Inicio del negocio** | El menú la llama «Inicio» |
| `/resumen` | **Todo lo pendiente**: a dónde lleva «Ver todas» | Se le sacan los bloques de colores y lo repetido. Los materiales y el fondo son los del plano 06 |
| `/centro-de-trabajo` (nueva) | «Con IA» y «Empresa» | Se muda desde la portada |
| `/inicio` | Redirige a `/perfiles` | Igual. Es de la ola 1 y no se toca |
| `/perfiles#central` y `#empresa` | Abren `/centro-de-trabajo` en esa vista | Redirección en el navegador: el ancla no llega al servidor |
| `/telefono` | Va a `/perfiles` | Igual. Es el arranque de la app instalada |
| `/derivar` | Con negocio, `?grupo=captados` de ese negocio; sin negocio, `/perfiles` | Sí |

- **La dirección `/perfiles` no cambia de nombre.** La usan la app instalada, los avisos, el ingreso y la política de destinos de la ola 1. Cambia el título: «Inicio».
- **«Panel»**, el botón de después del PIN, abre `/perfiles`. **«Empresa autónoma»** es de la ola 1 y no aparece en este menú.
- «Volver al Inicio» desde un negocio es la barra superior → «Todos los negocios».

### 3.2 Inicio · primera pantalla

Patrón: tablero de trabajo **adentro de un lugar**, no una grilla de tarjetas iguales. Sin cifras sueltas ni saludo largo. En dos segundos se sabe dónde estás, qué va primero y qué tocar.

Los dos esquemas de abajo son el **mapa de contenidos**: qué va, en qué orden y cuánto lugar necesita. **No son el dibujo.** Si la muestra aprobada acomoda distinto, manda la muestra, mientras se cumplan las reglas de esta sección.

```
Celular 390 × 844                          alto   suma
┌──────────────────────────────────────┐
│ Todos los negocios ▾      ⌕    ◉     │   56     56
├──────────────────────────────────────┤
│ LO QUE SIGUE · VITA                  │
│ Responder a 4 personas               │  124    196   (con 16 de aire)
│ La más vieja espera hace 3 h         │
│ [ Responder ]            Ver todas 9 │
│ [ Chats de VITA ] [ Campañas de VITA]│   44    248   (con 8)
│ Negocios              Leído 14:05    │   28    292   (con 16)
│ ⚖ VITA            ▲ Línea lenta    ⋯ │   44
│ 27 captados · 4 prioritarios · 12 min│   44 + 4
│ ● Kocos Marketing …                  │   92
│ ● Compara Tu Obra Social …           │   92
│ ● Automotores Kocos …                │   92    684   (con 3 × 8)
├──────────────────────────────────────┤
│ Inicio    Chats   Siguiente    Más   │   64    748
└──────────────────────────────────────┘
                     zona segura de abajo  34    782
```

**En 844 entran los cuatro.** En un navegador con sus barras a la vista (unos 664 útiles) se ven lo que sigue y los tres primeros; el cuarto queda a un gesto. En preview, la banda de entorno suma 28. **El título** es un `<h1>` «Inicio», uno solo: visible en computadora, arriba de «Lo que sigue», y solo para lector de pantalla en el celular, donde la barra ya dice dónde estás. Por eso no suma alto. A 360 px de ancho los nombres largos se cortan con «…» y conservan el nombre completo para el lector de pantalla.

```
Computadora 1440 × 900
┌ Barra superior ───────────────────────────────────────────────────────────┐
├ Lateral ┬ Lo que sigue + dos accesos ────────────────┬ Depende de vos 320 ┤
│ 256/72  ├ Negocios (dos por fila, 96 de alto) ───────┤ ✓ ✗  tres filas    │
│         ├ Trabajo de hoy (tres filas) ───────────────┤ Ver todas (N)      │
│         ├ Resultados ─────────┬ Agenda de hoy ───────┤                    │
└─────────┴─────────────────────┴──────────────────────┴────────────────────┘
```

**Más abajo, en el celular:** Depende de vos, Trabajo de hoy, Agenda, Resultados. Meta: menos de 1.900 px con todo cargado.

**Reglas de la pantalla**

- **Una sola acción principal:** la de «Lo que sigue». El resto son enlaces o botones secundarios.
- **Cada negocio son dos renglones de 44 px con zonas separadas**, no un enlace gigante con botones adentro. Arriba, el nombre (abre su Inicio), la alerta (abre dónde se resuelve) y los tres puntos. Abajo, cada cifra abre su lista y la hora abre Todas.
- **Los tres puntos** (`MenuAcciones`, 44 px) conservan lo de hoy: cargar, revisar, pausar y reanudar la campaña, y programar publicaciones. Suman «Editar negocio», que abre el lápiz (`EditarPerfil`). Pausar sigue a dos toques desde la portada.
- **A 360 px** el renglón tiene 328: logo 36, tres puntos 44, alerta hasta 110 y el resto, al menos 130, para el nombre.
- **Una falla general** (la base, la IA) va una sola vez, en un renglón debajo de «Lo que sigue». No se repite en los cuatro negocios.
- **Sin poder leer** se ve «—», nunca 0, y el nombre accesible dice «sin dato».
- **Un negocio lento no frena a los otros:** su fila muestra lo último que se leyó y su hora.
- **Con la dirección `?next=`**, el bloque de elegir negocio va primero y lo demás queda debajo.
- **Fondo y escena:** `escena-oscura sala-perfil` sale **cuando entra la escena nueva, en el mismo cambio**; nunca queda un fondo liso en el medio.
  - Es un lugar con profundidad: materiales con veta y canto, una sola dirección de luz, sombra de contacto y sombra larga.
  - **La escena trabaja:** cada negocio es un objeto que se toca y abre lo suyo, y lo encendido es lo que depende de vos, con los mismos números de la lista. No hay actividad inventada.
  - **La misma tarea se hace sin 3D,** con teclado y con lector: la lista de negocios está siempre, como texto y enlaces.
  - **No tapa ni demora:** «Lo que sigue» y los negocios se usan antes de que cargue. En el celular se ve la escena quieta y baja de alto antes que empujar la acción principal fuera de la pantalla.
- **Un gráfico entra solo si contesta una pregunta** y abre su lista. De adorno, ninguno.
- **Animación:** explica un cambio (entrar a un negocio, resolver, avanzar). Vida suave solo en la escena; se detiene fuera de vista y con «reducir movimiento».
- **La marca del negocio** es logo y nombre, con su acento en un detalle. El lenguaje visual propio de cada uno es del plano 06.

### 3.3 Lo que sigue

Función pura `elegirSiguiente(entradas, ahora)` en `src/lib/portada/siguiente.ts`. Ordena por **nivel**. Dentro de los niveles 1 a 4, que tienen fecha, primero lo que espera hace más de 24 horas y después el orden de los negocios. En el 5, la hora de la cita; en el 6, solo el orden de los negocios.

| Nivel | Qué | Motivo que se muestra | Botón |
|---|---|---|---|
| 1 | Persona en crisis sin resolver | «Alguien necesita ayuda ahora» y desde cuándo | «Abrir el chat» si es una persona con chat; si son varias, «Ver a quién seguir», con la lista de crisis |
| 2 | Bloqueo real: sin línea para responder con gente esperando, campaña frenada por una falla, decisión que frena | Qué está frenado y desde cuándo | El de esa pantalla |
| 3 | Prioritarios del plano 04 | Cuántos y cuánto espera el más viejo | «Responder» |
| 4 | Captados sin derivar hace más de 24 horas | Cuántos llevan más de 24 horas, no el total | «Derivar», que abre el tramo «Por derivar» |
| 5 | Cita en las próximas dos horas | Hora y negocio | «Ver la cita» |
| 6 | Captados sin derivar, propuestas y decisiones que no frenan | Cuántas | El suyo |
| 7 | Nada urgente: la última tarea | «Seguí donde quedaste» | «Retomar» |
| 8 | Nada y sin última tarea | «Todo al día. Leído 14:05» | — |

- **«Todo al día» exige haber leído todo.** Si faltó una fuente: «No pude leer Salud de VITA», con «Reintentar».
- **Una falla técnica que no frena a nadie no sube al nivel 2.** Queda como alerta en la fila del negocio.
- **Sin nombres ni teléfonos en la portada.** Los nombres aparecen al abrir la lista.
- **Dos accesos frecuentes:** los dos primeros favoritos (3.7), siempre con el nombre del negocio escrito. De fábrica, Chats y Campañas del último negocio abierto; sin historial, de VITA.

**La última tarea** se guarda en el navegador, **una por negocio**: dirección interna, sección y hora. Dentro de un negocio, «Lo que sigue» y los accesos rápidos miran solo la suya; si no tiene, no ofrecen la de otro. En «Todos los negocios» se ofrece la más nueva, con su negocio escrito. **Sin nombre de la persona.** Vence a los tres días y se borra al cerrar sesión. Solo cuentan chat, ficha, campaña, base y presupuesto; mirar una lista no es una tarea. Al retomar, si ya no existe, avisa y ofrece la lista. La anota el marco (3E) y la borra el botón de cerrar sesión.

**Las entradas.** `EntradasSiguiente` trae una lectura por fuente y negocio; `null` es «no pude leer».

| Fuente | De dónde |
|---|---|
| Crisis | `leerCrisis(slug)`: la consulta de `cartel-crisis.tsx`, sacada a una función, con la fecha de la más vieja y su chat si es una sola |
| Bloqueos | `motivosDeParo`, `itemsDelPerfil` y las decisiones que frenan (`src/lib/decisiones/reglas.ts`) |
| Prioritarios y captados sin derivar, con el más viejo | La función del lote 4A (3.4) |
| Próxima cita | `appointments` por hora, de ahora a dos horas, sin canceladas |
| Propuestas y decisiones | `contarPropuestas` y la lectura de decisiones, las mismas de hoy |

### 3.4 Los cuatro negocios

| Dato | De dónde sale | Abre |
|---|---|---|
| Captados | Grupo Captados del plano 04 | `?grupo=captados` de ese negocio |
| Prioritarios | Grupo Prioritarios del plano 04 | `?grupo=prioritarios` |
| Último mensaje | `conversations.last_message_at`, la más nueva del negocio (índice `idx_conversations_last_message`) | `?grupo=todas` |
| Alerta | La peor de `itemsDelPerfil`, la campaña y las líneas | Donde se resuelve |

- **La cifra y la lista salen de la misma función.** La portada no cuenta por su lado.
- **Captados es el total del grupo**, incluidos los ya derivados: así lo define el plano 04. Cuando queda alguno, se suma «3 sin derivar», que abre el tramo «Por derivar» del mismo grupo. En el celular ocupa el lugar de la hora del último mensaje.
- **Lo que usa del plano 04,** ya escrito ahí: la dirección `grupo=captados&tramo=por-derivar` (4-0) y `resumenDeGrupos(slug, ["captados", "prioritarios"])` (4A), con `sinDerivar`, `sinDerivarMas24h` y desde cuándo espera el más viejo. Se piden **solo esos dos grupos**: los otros se leen enteros cada vez y la portada no los usa.
- **Orden:** `ORDEN_NEGOCIOS` en `src/lib/portada/orden.ts`. `SLUGS_PERFIL` (`src/lib/marca.ts:15`) no se reordena: lo usan otras cosas.
- **Un negocio inactivo en la base** no se muestra, como hoy.

### 3.5 Trabajo de hoy, agenda, decisiones y resultados

**Trabajo de hoy.** Tres filas y «Ver todas (N)», que abre `/resumen`. Se arma con `filasParaHoy`, sin la que ya está en «Lo que sigue» (se descarta por negocio y clave).

- **Un solo número para la gente que espera.** La fila «Esperan respuesta» pasa a «Prioritarios», la misma cifra de arriba y del negocio. «Espera respuesta» queda como filtro de Todas.
- **Un solo número para los captados sin derivar.** Hoy `/resumen` lo saca de otra cuenta, con otra memoria. La fila del negocio, «Trabajo de hoy» y `/resumen` pasan a usar el mismo `sinDerivar` y a abrir el mismo tramo.
- **Una acción principal por fila.** Captados sin derivar, citas y propuestas abren su lista corta ahí mismo (`ListaEnLugar`) y se resuelven sin salir. Prioritarios abre el grupo de Chats, porque contestar pide el chat.
- **Conversaciones recientes:** un renglón que se despliega al tocarlo, con las dos últimas de cada negocio, agrupadas por negocio y con quién atiende. Se lee recién ahí, de `/api/inbox`; antes no aparece ningún nombre.
- **Al resolver,** el foco pasa a la fila siguiente y la página no salta. Si fue la última, pasa al título, que dice «Listo por hoy».
- **Si no se pudo guardar,** la fila queda donde estaba, con el motivo.

**Agenda de hoy.** Citas por su **día**, de los cuatro negocios, con hora, negocio y estado. Tres y «Ver agenda», que pide elegir negocio si hay de varios.

**Depende de vos.** La columna de hoy, con tilde o cruz. Tres visibles, las que frenan primero, y «Ver todas (N)» que abre el resto ahí mismo. El título dice cuántas frenan aunque estén plegadas. Se conserva el pase de foco al decidir.

**Resultados.** Tabla chica: un renglón por negocio y cuatro columnas. Los números salen de `contarResultados` (lote 5D), que usa las mismas condiciones que la lista que se abre. Se piden aparte, a `GET /api/perfiles/resultados`, después de lo urgente.

| Columna | Abre |
|---|---|
| Respondieron (personas) | `/resultados?perfil=X&ver=respondieron&periodo=semana` |
| Captados | `…&ver=captados&periodo=semana` |
| Derivados | `…&ver=derivados&periodo=semana` |
| Cerrados | `…&ver=ventas&periodo=semana` |

- **Cerrados** es la vista de ventas que ya existe. El plano 05 la mantiene al día, con o sin sus migraciones.
- Arriba: «Esta semana, desde el lunes» y «Leído 14:05». La hora la pone el servidor al terminar de leer, no el navegador.
- **Origen:** el encabezado de la lista que se abre ya lo muestra por persona; la tabla no lo repite.
- **«Respondieron» cuenta personas** y la lista muestra conversaciones: su encabezado dice «12 personas, 14 conversaciones» (5D). La cifra es igual a la primera.

### 3.6 Editar inicio

Un botón al pie de Inicio y en «Más». Es para `/perfiles`; el Inicio de cada negocio se ordena solo.

| Bloque | Se oculta | Se mueve | Tamaños |
|---|---|---|---|
| Lo que sigue | No | No, siempre primero | Uno |
| Negocios | No | Sí | Compacto, normal |
| Trabajo de hoy | Sí | Sí | 3 o 6 filas |
| Depende de vos | Sí | Sí | 3 o 6 filas |
| Agenda de hoy | Sí | Sí | Compacto, normal |
| Resultados | Sí | Sí | Compacto, normal |

- **En computadora hay dos columnas,** centro y costado. «Subir» y «Bajar» mueven dentro de la columna; «Pasar al costado» o «al centro» la cambia. «Compacto» ocupa media columna del centro. De fábrica solo «Depende de vos» va al costado. En el celular es una sola lista.
- **Mover:** arrastre desde la manija; con teclado, espacio toma, flechas mueven, espacio suelta y Esc cancela. Al lado, «Subir» y «Bajar», que sirven en el celular y para quien no puede arrastrar. Cada movimiento se anuncia: «Agenda, lugar 3 de 6».
- **Fijar:** el bloque no se mueve de su lugar. Los que no están fijados bajan solos cuando no tienen nada para mostrar y quedan en un renglón: «Sin citas hoy».
- **Se ve en el momento.** «Listo» guarda; «Cancelar» deja lo anterior; «Restaurar» vuelve al de fábrica y ofrece «Deshacer».
- **Ocultar «Depende de vos» no oculta un bloqueo:** si algo frena, sigue apareciendo en «Lo que sigue».
- **En menos de un minuto:** ocultar uno, subir otro y guardar son cinco toques.

**Dónde se guarda.** En una cookie de este dispositivo, `inicio-a-medida`, como el lateral plegado: el servidor la lee y pinta el orden sin salto.

- Formato: versión, y por bloque columna, lugar, tamaño, fijo y oculto. Menos de 400 letras. Sin datos personales.
- Se valida al leer (`leerAjustes`): lo que no se entiende se descarta y un bloque nuevo aparece en su lugar de fábrica.
- **Por eso no hace falta migración.** El plan pide preferencias por dispositivo mientras el acceso sea compartido. Si algún día hay usuarios separados, la 0740 queda reservada para eso.

### 3.7 Navegación

**Barra superior.** Un solo componente, `src/components/navegacion/barra-superior.tsx`, reemplaza el encabezado de computadora y la barra del celular.

| Zona | Qué hace |
|---|---|
| Negocio ▾ | Abre los cuatro y «Todos los negocios». Siempre a la vista, también en el chat |
| Entorno | La marca de la ola 1, solo fuera de producción |
| Búsqueda | Abre la misma de Ctrl+K |
| Jarvis | Abre el mismo de Ctrl+J (`abrirAsistente`) |
| Salud | Solo en el celular y dentro de un negocio: el ícono con su contador |
| Estrella | Solo en computadora: suma o saca la pantalla de los accesos rápidos. Botón con nombre y `aria-pressed` |
| Acción de la pantalla | «Siguiente», «Nueva cita»… En el celular va en la barra de abajo |

- **Cambiar de negocio lleva a la misma pantalla del otro** cuando existe (`mismaPantallaEn(slug, dirección)`), sin filtros, búsqueda ni elemento abierto: no se arrastra nada. Desde un chat o una ficha va a la lista de Chats del otro.
- **Con un texto sin enviar,** el borrador queda guardado en su chat y no viaja.
- **Jarvis queda en un solo lugar** (orden del 11/12). Dentro de un negocio, el botón de la barra aparece recién cuando el plano 02, dueño de `src/components/jarvis/**`, retira la burbuja; hasta entonces sigue la burbuja. En Inicio no hay burbuja: ahí el botón va desde el primer día y abre `/asistente`.
- **Marco general** (`src/components/navegacion/marco-general.tsx`): las mismas barras, sin negocio. Lo usan Inicio, Todo lo pendiente y Centro de trabajo. **Oficina, Cerebro, Claude, Laboratorio y la pantalla completa de Jarvis siguen con su encabezado y su «Volver» de hoy** hasta que los planos 01, 02 y 07, sus dueños, adopten este marco.
- **Mientras tanto, en esas cinco hay un botón «Pendientes»** en el grupo flotante que ya existe (`ayuda-global.tsx`, con «Buscar»), que se suma a Claude y Laboratorio. Abre la hoja de pendientes de abajo. En Claude va arriba, para no tapar el cuadro de escribir.
- **Hoja de pendientes.** La abren ese botón y «Chats» del marco general. Muestra los cuatro negocios en su orden, cada uno con su título, su cifra y **sus personas prioritarias**, hasta 20 por negocio; después, «Ver las N». Se lee al abrirla, un pedido por negocio (`grupo=prioritarios`), y antes no aparece ningún nombre. Así, desde cualquier pantalla: un toque para abrir y otro en la persona.
- A 360 px entran el negocio y tres íconos de 44.
- «Ver cómo se usa» y la fecha salen de la barra: el recorrido pasa a «Más» y a la búsqueda.

**La acción de la pantalla** sale de una marca propia, `data-accion-pantalla`, con el nombre que se muestra, y `data-accion-href` si lleva a un lugar.

- **`data-atajo-nuevo` queda solo para crear:** Ctrl+Mayús+O no cambia de sentido. Si una pantalla no tiene marca propia y sí un botón de crear, la barra muestra ese, con su texto. Si lo que marca es un formulario (`"campo"`), no se inventa un nombre.
- **«Siguiente» en Chats:** la pone 4B con el próximo prioritario, también cuando el grupo abierto es otro.
- **«Siguiente» en el marco general:** está en las tres pantallas y hace lo mismo que el botón de «Lo que sigue», con la misma consulta de cada 60 s. Si es una persona, abre **su chat**, no la lista.
- Dentro de un chat abierto no hay acción en la barra: la principal es «Enviar».
- Si no hay ninguna, el lugar lo ocupa «Buscar».

**Lateral plegable: siete familias**

| Familia | Clave | Abre | Pestañas |
|---|---|---|---|
| Inicio | `inicio` | `/hoy?perfil=` | — |
| Conversaciones | `conversaciones` | Chats, con sus cinco grupos | Chats, Consultas directas (Marketing), Descartados |
| Contactos | `contactos` | Contactos | Contactos, Captados, Seguimiento automático, Por base y las de Marketing |
| Campañas | `captacion` | Campañas | Campañas, Bases, Extraer negocios (Marketing) |
| Agenda | `agenda` (nueva) | Citas del negocio | — |
| Resultados | `resultados` | Resultados | Resultados, Derivaciones, Compradores, Historial |
| Oficina | `oficina` (nueva) | `/oficina` | Oficina, Centro de trabajo, Cerebro, Claude, Laboratorio de bots |

- **Oficina se despliega en el lateral:** al tocarla muestra ahí sus entradas, sin depender de la pantalla que se abre, porque Oficina, Cerebro, Claude y Laboratorio no dibujan pestañas. Con el lateral plegado abre «Más» en su tarjeta. Cerebro y Claude dejan el pie: están en un solo lugar.
- **Sin negocio elegido** (marco general) el lateral es el mismo. Inicio, Oficina y Todo lo pendiente abren directo; las otras familias y Salud **preguntan de cuál negocio**, con los cuatro. Nunca usan el último sin avisar. La función es `seccionesGenerales()`, en `src/lib/menu.ts`.
- **Salud** queda al pie del lateral, siempre visible, con su contador; en el celular, arriba. Respeta el pedido del 11/12 y deja las siete familias limpias.
- **«Más»** lleva lo técnico: Bot IA, WhatsApp oficial, WhatsApp por QR, Redes, Ajustes, **Bandeja para Claude con su aviso de permisos** (`EntradaBandeja`, como hoy), recorrido, modo de color y Salir. **En el celular, además y primero, todas las familias que no entran en la barra:** Contactos, Campañas, Agenda, Resultados y Oficina con sus entradas.
- **Laboratorio de bots** se suma a la búsqueda (`pantallasGenerales`), donde hoy falta.
- **Cambios que pidieron los planos 04 y 05:** salen de la vista «Activos» (redirige) e «Incidencias» (es un grupo; `/incidencias` sigue siendo donde se resuelven). Las dos quedan con `oculto: true`, así la pantalla sigue marcando Conversaciones; «Prioritarios» de Marketing pasa a «Negocios a contactar»; entran «Derivaciones» y «Compradores» en Resultados. Cada pestaña entra **después** de su pantalla, en el lote 3F, también «Centro de trabajo».
- **«Seguimiento» de Contactos** pasa a llamarse «Seguimiento automático», para no confundirlo con el grupo Seguimiento de Chats.
- **Menú a medida guardado:** `aplicarMenuPersonal` ubica las familias nuevas en su lugar de fábrica y no al final; los nombres puestos a mano se conservan con una tabla de equivalencias: «Citas» pasa a Agenda, «Seguimiento» a «Seguimiento automático» y «Prioritarios» a «Negocios a contactar». Salud se suma a `SECCIONES_FIJAS`: un guardado viejo que la tenía oculta la vuelve a mostrar.
- **El recorrido guiado** (`src/lib/tutorial/**`) y el menú del video de la Oficina (`menu-video.ts`, que suma Oficina y Cerebro aparte) se actualizan junto con el menú.

**Accesos rápidos (dock).** Computadora, desde 1280 px. Franja al pie del contenido, centrada, de 52 px, con reserva de lugar: no flota sobre los textos ni tapa un botón.

- Hasta cuatro favoritos y «Retomar», si **ese negocio** tiene una última tarea.
- De fábrica: Chats, Captados, Campañas y Agenda del negocio abierto.
- Se eligen con la estrella de la barra superior, en computadora, o en «Más» → «Editar accesos», en los dos. Con cuatro, la quinta pregunta cuál reemplaza.
- Un favorito guarda la **pantalla**, no la dirección con un negocio: siempre abre en el negocio activo, así no se mezclan. **Si esa pantalla no existe ahí** (Piden presupuesto solo está en Marketing), no se muestra y ocupa su lugar el siguiente de fábrica; al volver a Marketing reaparece. Vale también para los dos accesos de Inicio.
- Dentro de un chat abierto no se muestra. Se oculta con un botón y vuelve desde «Más». Se guarda por dispositivo, en la cookie `accesos-rapidos`.

**Barra del celular:** Inicio, Chats, acción de la pantalla y Más.

- Contactos y Campañas pasan a **«Más», primeros y grandes**, con los favoritos arriba y después Agenda, Resultados y Oficina. Es un toque más para Campañas; por eso Campañas está entre los dos accesos de Inicio.
- «Inicio» abre el del negocio activo; tocarlo estando ahí abre «Todos los negocios».
- **En el marco general,** «Chats» abre la hoja de pendientes: nunca entra solo a un negocio. «Más» muestra Todo lo pendiente, las familias, Oficina con sus entradas, Editar inicio, modo de color y Salir.
- **Con el teclado abierto la barra se esconde.** Se detecta con `visualViewport` cuando el foco está en un campo de texto. «Enviar» queda pegado arriba del teclado.
- «Volver» y «Siguiente» quedan en la mitad de abajo de la pantalla.

**Búsqueda**

- Encuentra personas, pantallas, acciones y ayuda del negocio abierto. En la portada, primero pide de qué negocio son las personas.
- **Lleva y no ejecuta.** Una acción con efecto abre su pantalla o su confirmación; nunca se cumple con un Enter.
- Usa los nombres y el orden del menú a medida. Una pantalla oculta se encuentra igual y dice «Oculta en tu menú».
- Una sola entrada por pantalla, aunque esté en una familia y en las generales.
- Se conserva el `volver` que ya agrega.

### 3.8 Inicio de cada negocio

Es `/hoy?perfil=`. Se conserva lo que lee `TableroHoy` y se ordena así:

1. Lo que sigue **de ese negocio**, con la misma función y el mismo componente que Inicio, sin los otros tres y sin ofrecer la última tarea de otro.
2. «Para decidir», con su acción y su lista ahí mismo. Tres y «Ver todas».
3. Agenda del día.
4. Lo que lleva adelante el asistente: enviados, en conversación, última base.
5. Marketing suma sus circuitos, del lote 5E.

- **Un solo aviso.** La franja de estado y «Lo que sigue» no repiten lo mismo: si el bloqueo ya está arriba, la franja lo calla.
- **Los grupos que había** («Esperan tu respuesta», «Piden una persona») abren los grupos del plano 04.
- Lo visual que se corrige acá: el «?» gigante, «Lo resuelvo yo» partido en dos renglones y las insignias desparejas.

### 3.9 Volver al mismo lugar

- **Filtros, página y grupo** viajan en la dirección, como hoy.
- **Posición:** en Chats la guarda el plano 04. En las demás listas la guarda el marco, por dirección completa, y la devuelve solo al volver atrás (`src/lib/portada/posicion.ts` y `src/components/navegacion/recordar-posicion.tsx`). No hace falta tocar cada lista.
- **Borrador:** es del plano 04.
- **Otro negocio no recibe nada:** la clave incluye el negocio y la pantalla descarta la que no es suya.

### 3.10 Avisos web

El registro general (`PwaRegister`) quedó en una pantalla que ya no se abre: hoy el equipo se registra solo si alguien activa los avisos en Ajustes. Se monta en los dos marcos, porque la app instalada abre en Inicio. **Solo registra:** no pide permiso, no enciende avisos nuevos y no cambia qué se avisa.

### 3.11 Contratos

```ts
// src/lib/portada/tipos.ts
export interface NegocioInicio {
  slug: SlugPerfil;
  captados: number | null;          // null = no se pudo leer
  sinDerivar: number | null;
  sinDerivarMas24h: number | null;
  sinDerivarDesde: string | null;   // ISO del que más espera
  prioritarios: number | null;
  masViejoDesde: string | null;     // ISO del prioritario que más espera
  proximoHref: string | null;       // chat del primer prioritario
  ultimoMensaje: string | null;     // ISO
  alerta: { texto: string; tono: "rojo" | "amarillo"; frena: boolean; href: string } | null;
  sinLeer: string[];                // fuentes que faltaron
  leidoEn: string;                  // ISO, puesto por el servidor
}
export interface EntradasSiguiente {
  negocios: NegocioInicio[];
  crisis: Record<SlugPerfil, { cantidad: number; desde: string | null; href: string } | null>;   // chat si es una; lista si son varias
  bloqueos: { slug: SlugPerfil | null; motivo: string; desde: string | null; accion: { texto: string; href: string } }[] | null;
  proximaCita: { slug: SlugPerfil; hora: string; href: string } | "ninguna" | null;
  propuestas: Record<SlugPerfil, number | null>;
  decisiones: number | null;
  ultimasTareas: Partial<Record<SlugPerfil, { href: string; seccion: string; cuando: string }>>;   // las agrega el navegador
  negocioActivo: SlugPerfil | null;   // null en «Todos los negocios»
}
export interface Siguiente {
  nivel: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  slug: SlugPerfil | null;
  titulo: string;
  motivo: string;
  accion: { texto: string; href: string } | null;
}
```

- Funciones puras: `elegirSiguiente`, `ordenarBloques(ajustes, conContenido)`, `leerAjustes`, `cookieAjustes`, `leerFavoritos`, `mismaPantallaEn`, `seccionesGenerales`, `validarUltimaTarea(tarea, negocioActivo)`.
- El servidor calcula niveles 1 a 6; el navegador agrega 7 y 8, porque la última tarea vive ahí.
- `NegocioInicio` se suma a la respuesta de la consulta que ya existe en `src/app/api/perfiles/estado`: un solo pedido cada 60 s, no dos.
- **Topes:** 2,5 s por fuente secundaria. Lo que no llegó queda en `sinLeer`.
- **Costo:** por negocio, dos conteos que ya tienen memoria de 20 s (Captados y Prioritarios; no se leen Seguimiento ni Incidencias), la crisis, la próxima cita y una fila de `conversations`. Se retiran de la portada las cifras de la semana de la tarjeta grande; Resultados se pide aparte y después.

## 4. Lotes

Ningún archivo está en dos lotes a la vez. **3-0 va primero;** después 3A y 3E a la vez; 3C y 3D a la vez; 3B; 3F, que es una segunda pasada, y 3G.

| Lote | Objetivo | Depende de | Tamaño |
|---|---|---|---|
| 3-0 Contrato | Reglas puras, menú y pruebas separadas | 4-0, 4B y 4F integrados | Grande |
| 3A Datos | Una lectura por negocio | 3-0, 4A, 5D y velocidad de la ola 1 | Mediano |
| 3C Inicio del negocio | «Lo que sigue» y ordenar Hoy | 3-0 y 3A | Mediano |
| 3D Pendientes | «Ver todas» y decisiones | 3-0, 3E, 5F y cerebro-memoria de la ola 1 | Mediano |
| 3E Navegación | Barras, marcos, lateral, accesos y búsqueda | 3-0; entorno, velocidad e ingreso de la ola 1 | Grande |
| 3B Inicio | La portada y editarla | 3A, 3C, 3D, 3E e ingreso de la ola 1 | Grande |
| 3F Segunda pasada | Pestañas nuevas y estilos sin uso | 3B, 3E, 5C y 5D | Chico |
| 3G Recorridos | Navegador y documentos | Todos | Mediano |

### Orden de construcción

Es el mismo en los planos 03, 04 y 05.

| Paso | Qué | Espera |
|---|---|---|
| 0 | Ola 1 integrada: recepción, Jarvis, entorno, velocidad, ingreso, cerebro-memoria y laboratorio | — |
| 1 | 4-0 y 5-0, a la vez | — |
| 2 | 4A, 4B, 4C, 4D, 4E y 5A, a la vez | 4C y 4D, entorno; 4E, recepción; 5A, Jarvis y la entrega de la sesión de errores |
| 3 | 5B, 5C, 5D, 5E, 5F y 4F, a la vez | 5B: 4C, 4D y 5A · 5C y 5D: 5A · 5E: 5A y 4E · 5F: 5A y 4A · 4F: 4A y 4B |
| 4 | 4G y después 5G. En paralelo, 3-0 | 3-0: 4-0, 4B y 4F |
| 5 | 3A y 3E, a la vez | 3A: 4A y 5D |
| 6 | 3C y 3D, a la vez | 3C: 3A · 3D: 3E y 5F |
| 7 | 3B | 3A, 3C, 3D y 3E |
| 8 | 3F | 3B, 3E, 5C y 5D |
| 9 | 3G | Todos |

### 3-0 · Contrato

- **Archivos nuevos:** `src/lib/portada/{tipos,orden,siguiente,ajustes,favoritos,ultima-tarea,posicion,misma-pantalla}.ts`, `tests/unitarias/etapa3-{siguiente,ajustes,menu}.test.ts`.
- **Archivos que cambia:** `src/lib/menu.ts`, `src/lib/personalizacion/menu.ts`, `src/lib/tutorial/{pasos,reglas}.ts`, `src/lib/oficina/menu-video.ts`; de `tests/unitarias/`, las del menú: `atajos-y-barra-celular`, `menu-y-marca`, `menu-a-medida`, `cartera-y-horario`, `wasender`, `tutorial-cobertura-1112` y `oficina-video`; y las cruzadas de abajo (`.test.ts`).
- **Hace:** los contratos de 3.11, la tabla de niveles, las siete familias y la barra del celular.
- **Separa las pruebas cruzadas.** Miran archivos de varios lotes. Sin cambiar qué comprueban, lo que toca este plano se muda a una prueba por lote; en la original queda lo que no toca nadie. Por eso espera a 4-0, 4B y 4F, que también usan algunas.

| Prueba nueva | Lote | Recibe partes de |
|---|---|---|
| `etapa3-previas-datos` | 3A | `velocidad-hoy`, `urgentes-1012`, `verdad-perfiles-2412`, `cifras-revision-0612`, `cifras-unicas` |
| `etapa3-previas-inicio` | 3B | `decisiones-dueno`, `velocidad-hoy`, `verdad-perfiles-2412`, `centro-trabajo`, `retoque-visual-1012` |
| `etapa3-previas-negocio` | 3C | `decisiones-dueno`, `velocidad-hoy`, `velocidad-1112`, `urgentes-1012`, `revision-direccion-1112`, `cifras-revision-0612`, `cifras-unicas`, `hoy-piden-persona-1912`, `pantallas-1112` |
| `etapa3-previas-pendientes` | 3D | `decisiones-dueno` |
| `etapa3-previas-navegacion` | 3E | `diseno-emil-1112`, `rendimiento-1112-noche`, `revision-direccion-1112`, `centro-trabajo`, `menu-y-direcciones-2412`, `menus-paleta-tutorial` |

- **No agrega** todavía Derivaciones, Compradores ni Centro de trabajo: es el lote 3F. La búsqueda sigue llevando a `/perfiles#central`.
- **Prueba:** cada nivel y sus empates; un bloqueo le gana a una sugerencia; sin leer una fuente nunca dice «Todo al día»; un ajuste roto da el de fábrica; menú a medida viejo con las dos familias nuevas en su lugar, los tres nombres conservados y Salud a la vista; un paso del recorrido por cada ruta; el menú sin negocio pregunta de cuál en todo lo que es de uno; un favorito que no existe en el negocio activo cede su lugar; la última tarea de VITA no se ofrece en Marketing; con 10 sin derivar y uno de ayer, el nivel 4 dice 1; Oficina una sola vez en el menú del video; siete familias en los cuatro negocios, sin rutas de otro.

### 3A · Datos

- **Archivos:** `src/lib/portada/servidor.ts` y `src/app/api/perfiles/resultados/route.ts` (nuevos), `src/lib/perfiles-stats.ts`, `src/app/api/perfiles/estado/**`, `src/lib/resumen/filas.ts`, `src/lib/resumen/servidor.ts`, `src/lib/perfil-accesos.ts`, `src/components/perfiles/cartel-crisis.tsx`, `tests/unitarias/etapa3-datos.test.ts`, `tests/integracion/inicio-negocios.int.test.ts` (nuevos), `etapa3-previas-datos`, `perfil-accesos`, `resumen-lista`, `resumen-filas` y `resumen-pedidos` (`.test.ts` en `tests/unitarias/`).
- **Usa** `resumenDeGrupos` de 4A (3.4) y `contarResultados` de 5D (3.5).
- **`resumen/servidor.ts`** toma `sinDerivar` de `resumenDeGrupos` y `hrefsDePerfil` abre `grupo=captados&tramo=por-derivar`.
- **La consulta de crisis** pasa a `leerCrisis`; si falla, el cartel del negocio lo dice en vez de callarse.
- **Prueba:** «sin derivar» es el mismo número en la fila del negocio, en Trabajo de hoy, en `/resumen` y en su lista; las cuatro columnas de Resultados son iguales al total de lo que abren; no se leen Seguimiento ni Incidencias; una crisis lleva al chat y dos, a la lista; cifra igual a lista en los cuatro negocios y para cada grupo; una fuente que tarda no frena a las otras; un negocio con error no toca a los demás; una falla general sale una sola vez; una crisis que no se pudo leer no es «no hay».

### 3B · Inicio

- **Archivos:** `src/app/perfiles/**`, `src/app/centro-de-trabajo/page.tsx` (nuevo), `src/components/portada/**` (nuevo, salvo `lo-que-sigue`, que es de 3C: `fila-negocio`, `trabajo-de-hoy`, `agenda-de-hoy`, `conversaciones-recientes`, `resultados-semana`, `editar-inicio`), `src/lib/cerebro/central.ts`, `src/components/perfiles/{perfil-selector,centro-trabajo,accesos-centrales,selector-pc}.tsx`, `src/components/perfiles/{accesos-centrales,centro-trabajo}.css`, `src/app/telefono/page.tsx`, `src/archivo/perfiles/**` (nuevo), `tests/unitarias/etapa3-portada.test.ts` (nuevo), `etapa3-previas-inicio` y `verdad-ultima-base-2412` (`.test.ts` en `tests/unitarias/`).
- **Hace:** 3.2, 3.3, 3.5 y 3.6. `selector-pc` y `accesos-centrales` se archivan. `src/app/telefono/page.tsx` importa `perfil-selector` y tiene que seguir compilando.
- **Cuidado:** `verdad-ultima-base-2412` comprueba que la última base no mienta. 3C ya creó la misma garantía donde vive ahora el dato; recién con esa en verde, la vieja pasa a mirar lo archivado. **Empieza con el «este sí» de la muestra del Inicio:** hasta ahí se puede adelantar lo que no se ve (lecturas y reglas), no el dibujo. Las filas nuevas conservan la clase `perfil-pc`, que lleva la animación de entrada. `accesos-centrales.css` también la usan `/resumen` y `/laboratorio`: solo salen las reglas de las pastillas, el resto queda.
- **Prueba:** un solo `<h1>`; pausar una campaña y editar un negocio desde los tres puntos; 3 y 6 filas en «Depende de vos»; cuatro negocios en su orden; una sola acción principal; ninguna fila con un botón dentro de un enlace; tomar, mover, cancelar y restaurar con teclado; ajuste leído en el servidor, sin salto; `?next=` primero; `#central` y `#empresa` llegan a la pantalla nueva; ningún nombre de persona antes de abrir una lista.

### 3C · Inicio del negocio

- **Archivos:** `src/components/portada/lo-que-sigue.tsx` (nuevo; 3B lo reutiliza), `src/app/hoy/page.tsx`, `src/components/inicio/{tablero-hoy,hoy-bento,resolver-aca,cerrar-descartes,reintentar-hoy}.tsx`, `src/lib/hoy/resumen-hoy.ts`, `tests/unitarias/etapa3-inicio-negocio.test.ts` (nuevo), `etapa3-ultima-base` (nuevo), `etapa3-previas-negocio`, `hoy-verdad-2412`, `hoy-funcional-2112`, `hoy-resumen`, `hoy-accesos-directos` y `qa-1112-b1-b4-b6` (`.test.ts` en `tests/unitarias/`).
- **Hace:** 3.8. Recibe la última base, con su prueba de que no dice «sin base» cuando no la pudo leer.
- **No toca** `src/lib/hoy/colas.ts` (4A), `src/app/hoy/responder/page.tsx` (4F) ni `circuitos-marketing.tsx` (5E).
- **Prueba:** con una última tarea de VITA, el Inicio de Marketing no la muestra; sin repetir un bloqueo; las lecturas siguen en una sola tanda; sin poder comprobar, no dice «Todo en orden».

### 3D · Pendientes y decisiones

- **Archivos:** `src/app/resumen/page.tsx`, `src/app/resumen/resumen.css`, `src/components/resumen/resumen-vivo.tsx`, `src/components/decisiones/**`, `tests/unitarias/etapa3-pendientes.test.ts` (nuevo), `etapa3-previas-pendientes` y `resumen-en-lugar-2412` (`.test.ts` en `tests/unitarias/`).
- **Hace:** `/resumen` pasa a «Todo lo pendiente»: filtros por negocio y urgencia, filas, propuestas y **«Mis pendientes»**, que se conserva con su anotador y el enlace a la Bandeja de cada negocio. Usa el marco general. Salen los bloques de colores y la comparación de la semana, que está en Resultados. Decisiones muestra tres y «Ver todas (N)»; `ColumnaDecisiones` y `ListaDecisiones` reciben `filas` (3 o 6; 3 por defecto) para «Editar inicio».
- **Cuidado:** `resumen-en-lugar-2412` exige reglas de `resumen.css` para la escena oscura. La escena vieja sale recién cuando entra el fondo del plano 06; ahí esas reglas se reemplazan por las suyas y la prueba pasa a comprobar el contraste sobre la textura, en claro y oscuro; no se saca. También mira `lista-en-lugar.tsx`, de 5F: por eso va después.
- **No toca** `lista-en-lugar.tsx` ni `lista-reglas.ts` (5F).
- **Prueba:** cuántas frenan se ve plegado; decidir la tercera trae la cuarta con el foco; «Volver» deja en Inicio, en la misma fila.

### 3E · Navegación

- **Archivos:** `src/components/navegacion/**` (nuevo: `barra-superior`, `selector-negocio`, `barra-celular`, `accesos-rapidos`, `accion-pantalla`, `hoja-pendientes`, `marco-general`, `recordar-posicion`, `recordar-tarea`), `src/components/{menu-perfil,menu-mas}.tsx`, `src/components/perfiles/{encabezado-panel,marco-perfil}.tsx`, `src/components/ayuda/**`, `src/lib/{paleta-busqueda,atajos}.ts`, `src/app/panel-base.css`, `src/app/derivar/page.tsx`, `src/components/acceso/logout-button.tsx` (solo borrar la última tarea al salir), `tests/unitarias/etapa3-navegacion.test.ts` (nuevo), `etapa3-previas-navegacion`, `hallazgos` y `aceptacion-accesibilidad` (`.test.ts` en `tests/unitarias/`).
- **Hace:** 3.7, 3.9 y 3.10. Los estilos van en `panel-base.css` con las variables que ya existen: **ninguna hoja nueva**, y lo que se reemplaza sale en el mismo cambio.
- **Cuidado:** `panel-base.css` es de todo el panel. Solo se tocan las reglas del menú, las barras y los accesos; las de `.perfil-pc` quedan para 3F. `PestanasSeccion` vive en `encabezado-panel.tsx` y sigue ahí.
- **Prueba:** toda entrada visible del menú se alcanza desde el lateral o desde «Más», sin depender de la pantalla que abre; Laboratorio aparece en la búsqueda; la Bandeja para Claude y su aviso siguen en «Más»; Ctrl+Mayús+O no abre un chat; la hoja de pendientes agrupa por negocio y no lee nada hasta abrirse; cambiar de negocio no arrastra filtros ni elemento; con el teclado abierto no se ve la barra; Enter en la búsqueda no ejecuta nada con efecto; un favorito abre en el negocio activo; Salud siempre visible dentro de un negocio; al salir no queda la última tarea; las barras andan en los dos marcos; el registro del aviso web no pide permiso; `diseno-guardas` no empeora.

### 3F · Segunda pasada

- **Archivos:** `src/lib/menu.ts`, `src/lib/tutorial/{pasos,reglas}.ts`, `src/app/panel-base.css`, `src/lib/paleta-busqueda.ts`, `tests/unitarias/etapa3-menu.test.ts` y `retoque-visual-1012.test.ts`. Son de 3-0 y 3E: va **después** de los dos, nunca a la vez.
- **Hace:** suma «Derivaciones», «Compradores» y «Centro de trabajo» cuando sus pantallas existen, con su paso en el recorrido; la búsqueda apunta a `/centro-de-trabajo`; salen las reglas de la tarjeta grande que ya nadie usa, sin tocar su animación.
- Si 5C y 5D se demoran, entra solo «Centro de trabajo» y las otras dos después.

### 3G · Recorridos

- **Archivos nuevos:** `tests/laboratorio/recorridos/{inicio,navegacion}.cjs`, `tests/laboratorio/sembrar-inicio.sql`, `docs/ejecucion-plan-2512/etapa3/{ENTREGA,INFORME}.md`.
- **Hace:** los casos de la sección 5 en 1440 × 900, 1366 × 768, 390 × 844, 390 × 664 y 360 × 740, con datos inventados.
- **Pide a quien dirige** actualizar `cerebro/diseno-panel.md`: la línea 109, que fija la barra del celular en Hoy, Chats, Contactos y Campañas, y en la 107 «Hoy», que pasa a «Inicio» (G y H abre el mismo lugar). Ctrl+Mayús+O no cambia.

## 5. Pruebas de aceptación

La condición del plan para esta etapa: «Toda cifra abre la selección exacta» y todo funciona con teclado y en el celular.

| # | Caso | Resultado exigido |
|---|---|---|
| 1 | Abrir Inicio en 390 × 844 y en 390 × 664 | Lo que sigue y los cuatro negocios sin desplazar; en 664, al menos los tres primeros. Se mide y se anota la altura total |
| 2 | Lo mismo con el nombre más largo y zoom al 200 % | Nada se corta ni se encima; se puede desplazar solo hacia abajo |
| 3 | 66 personas repartidas 20, 30, 14 y 2 (VITA, Marketing, Coberturas y Autos) | Total, lista y negocio coinciden en los cuatro, y al volver también |
| 4 | Contestar a una persona desde la lista y volver | La cifra y la fila cambian juntas |
| 5 | Chat pendiente desde Inicio, en celular | Dos toques: la cifra de prioritarios y la persona |
| 6 | Chat pendiente desde cualquier pantalla del negocio | Dos toques: «Chats» y la persona |
| 6b | Lo mismo desde Todo lo pendiente, Centro de trabajo, Oficina, Cerebro, Claude, Laboratorio y Jarvis | Dos toques: «Chats» o «Pendientes», y la persona |
| 7 | Una línea caída con gente esperando y una sugerencia | Arriba está la línea, con su motivo |
| 8 | Una falla que no frena a nadie | No sube a «Lo que sigue» |
| 9 | Una fuente no responde | «—» y su nombre; nunca «Todo al día» |
| 10 | Un negocio lento, tres rápidos | Los tres se usan igual |
| 11 | Sin nada urgente, con un chat a medio atender ayer | Ofrece retomarlo, sin decir el nombre |
| 12 | Resolver la primera fila de Trabajo de hoy | El foco pasa a la siguiente y la página no salta |
| 13 | Editar: ocultar Agenda, subir Resultados, guardar | Menos de un minuto; al recargar aparece así, sin salto |
| 14 | Lo mismo solo con teclado y con lector de pantalla | Se anuncia cada lugar; Esc cancela |
| 15 | Mismo acceso en la computadora y en el celular | Cada uno conserva lo suyo |
| 16 | Restaurar | Vuelve al de fábrica y se puede deshacer |
| 17 | Cambiar de negocio con un filtro y un chat abiertos | Misma pantalla del otro, limpia. Al volver, el borrador sigue |
| 18 | Escribir en un chat en el celular | El teclado no tapa «Enviar»; la barra no estorba |
| 19 | Abrir una campaña desde la búsqueda y volver | Vuelve a donde estaba, con sus filtros |
| 20 | Enter sobre una acción con efecto en la búsqueda | Abre la confirmación; no ejecuta |
| 21 | Direcciones viejas: `/inicio`, `/telefono`, `/telefono/marketing/clientes`, `/derivar`, `/conversaciones?perfil=`, `/hoy/responder?perfil=`, `/perfiles#central`, `/perfiles#empresa`, `/resumen` | Llegan al lugar nuevo del mismo negocio |
| 22 | `/perfiles?next=/campanas` | Pregunta el negocio y sigue |
| 23 | Menú a medida guardado antes del cambio | Conserva nombres, orden y ocultos; Agenda y Oficina en su lugar |
| 24 | Teléfono girado, movimiento reducido y red lenta | La tarea principal se puede hacer |
| 25 | Después del PIN, «Panel» | Inicio, sin una animación que haga esperar: se puede tocar enseguida |
| 26 | «Chats» en la barra, desde «Todos los negocios» y sin historial | Muestra los pendientes por negocio; no entra solo a ninguno |
| 27 | Tocar «3 sin derivar» | La lista muestra esas 3 y solo esas |
| 28 | Atender un chat de VITA y pasar a Marketing | «Retomar» y «Lo que sigue» no ofrecen ese chat |
| 29 | Diez captados sin derivar y uno solo de ayer | «Lo que sigue» dice 1; la fila del negocio, 10 |
| 30 | Un favorito de Marketing, mirado desde VITA | No aparece ni salta de negocio |
| 31 | Desde un negocio, en computadora y en celular | Se llega a Cerebro, Claude, Laboratorio, Agenda, Resultados y Oficina desde el lateral o «Más» |
| 32 | Falla general de la IA | Un renglón, no cuatro |
| 33 | Abrir y volver desde Oficina, Cerebro y Claude | Se sale con su «Volver» y Jarvis tiene una sola entrada |
| 34 | Captura del Inicio al lado de una plantilla de panel oscuro | No se parecen. La mira un revisor distinto del que la hizo |
| 35 | Alguien que no vio la pantalla la mira dos segundos | Dice dónde está, qué va primero y qué tocaría |
| 36 | Sin 3D, con la escena fallada, con teclado y con movimiento reducido | Se hace todo, con los mismos números |

**Velocidad.** Se compara contra la medición de la ola 1 (`docs/ejecucion-plan-2512/etapa1/velocidad.md`), con la misma versión, equipo y datos. La meta del plan es 2,5 s para poder elegir negocio en 75 de 100 aperturas. Si no se llega, se informa el número. La escena carga después de lo útil y no cuenta para esa meta; si hace lento el equipo, **baja de resolución antes que perder una función**.

## 6. Riesgos y vuelta atrás

| Riesgo | Cómo se evita |
|---|---|
| Cambiar la barra del celular confunde a quien ya la usa | Contactos y Campañas quedan primeros en «Más» y Campañas en Inicio |
| La cifra de la portada y la del grupo se separan | Una sola función; el caso 3 queda como prueba permanente |
| Un menú a medida viejo pierde lugares | Pruebas con guardados reales de forma, inventados de contenido |
| `panel-base.css` rompe otra pantalla | Un solo lote la toca; fotos de antes y después en 3G |
| Pisarse con la ola 1 | 3A, 3B, 3D y 3E esperan su integración |
| Pisarse con los planos que faltan | Jarvis es del 02, la identidad del 06 y las pantallas de Oficina y Cerebro del 01 y el 07. Acá solo se deja su lugar. Esos planos no existían al escribir este: el cruce de archivos se hace cuando estén |
| La escena hace lento el Inicio | Carga después, se pausa fuera de vista, baja de resolución sola y tiene una imagen quieta del mismo lugar |
| «Lo que sigue» manda a algo ya resuelto | Se vuelve a leer al volver a la pestaña; si no queda nada, la lista lo dice y muestra lo siguiente |
| Una última tarea guardada en un equipo ajeno | Sin nombres, vence en tres días y se borra al salir |

**Volver atrás.** No hay base: se revierte el cambio y listo. Las cookies `inicio-a-medida` y `accesos-rapidos` quedan sin uso y no molestan al código anterior. Cada lote se puede revertir solo, salvo 3-0, que se revierte último. Las pantallas viejas quedan en `src/archivo/perfiles/`.

**Si se frena a mitad de camino:** con 3-0 y 3E listos el panel ya anda completo con la portada de hoy; con 3A, 3C, 3D y 3B, también.

## 7. Decisiones del dueño

**Una frena el dibujo de 3B y 3C:** el «este sí» sobre la muestra del Inicio. Las de abajo no frenan.

| # | Decisión | Recomendación y valor por defecto |
|---|---|---|
| 1 | En el celular, «Depende de vos» baja debajo de los negocios. Hoy va primero | Sí: lo que frena igual sube a «Lo que sigue», y se puede subir con «Editar inicio». En la computadora sigue al costado |
| 2 | Contactos y Campañas salen de la barra del celular | Sí, como dice el plan. Campañas queda a un toque en Inicio |
| 3 | Jarvis: botón en la barra de arriba en lugar de la burbuja | Sí, cuando entre el plano 02. Nunca los dos |

**Ya decidido, no se pregunta:** el orden de los negocios, el inicio que sirve solo y se personaliza, las cuatro barras, Salud siempre a la vista, las decisiones a un costado con tilde o cruz y los dos destinos después del PIN.

## 8. Qué no entra

Usuarios separados · preferencias en la base · el dibujo del Inicio (su muestra) · identidad visual por negocio y modos Productivo e Inmersivo (plano 06) · Jarvis por dentro (plano 02) · grupos de Chats y borrador (plano 04) · Derivaciones y Compradores (plano 05) · el contenido de la Oficina (plano 01) · la Empresa autónoma · avisos nuevos al teléfono.
