# LEGAL-CRM · estado completo al 26/12/2026, 06:00 de Buenos Aires

Para arrancar sin releer todo. Lo mantiene Claude (Taller). El detalle vive en la rama `claude/epic-mendel-0i3lia`: `ORDENES.md`, `cerebro/OBJETIVO.md`, `cerebro/AHORA.md` y `docs/ejecucion-plan-2512/`. Si algo choca, manda `ORDENES.md`.

## 1. En una mirada

- **El plan de Codex del 23/12 está en marcha.** Las etapas 0, 1 y 2 están casi cerradas y publicadas; la 3 y la 4, a medias; la 5 espera al dueño; la 6 y la 7 tienen plano; la 8 es para más adelante.
- **Hoy a las 04:37 se publicó la versión unida** (`main` en `6310c4c3`). Es el cambio más grande desde el 23/12.
- **Antes de las 8:00 sale un segundo corte chico:** velocidad y tres arreglos.
- **A las 8:00 arranca la prueba real de punta a punta** que pidió el dueño, con campañas y contactos reales.

## 2. Quién hace qué

| Quién | Dónde | Rol |
| --- | --- | --- |
| El dueño | Los chats de Claude y de Codex | Decide, autoriza publicar y da el «este sí» de diseño |
| Claude · Dirección | `claude/epic-mendel-0i3lia` | Une, controla y publica `main`. Nadie más toca `main` |
| Claude · Taller | la misma | Motor, mensajes, bot, prueba real y auditoría. **Lleva este puente** |
| Claude · Bandeja nueva | `claude/bandeja-nueva-2512` | Plano 04. Dueño de `src/components/inbox/` y el hilo del chat |
| Claude · Pruebas y controles | `claude/pruebas-controles-2512` | Separación de rubros |
| Claude · Velocidad | `claude/velocidad-recorridos-2512` | Lecturas, foco y recorridos |
| Codex | PC del dueño, ramas `codex/…` | Diseño e identidad, Oficina visual, segunda opinión y control independiente |

## 3. Plan por etapas

| Etapa | Estado | Publicado | Falta |
| --- | --- | --- | --- |
| 0. Laboratorio y respaldo | Hecho | Laboratorio local con datos inventados, respaldo y ensayo de vuelta atrás | Preview con base propia: espera decisión del dueño |
| 1A. Recepción y acuses | Hecho | No se pierde un mensaje si la base se cae; acuses anticipados, repetidos y fuera de orden | Lo que encuentres vos en los acuses |
| 1B. Campañas | Casi | «Antes de lanzar», canal correcto, bases a medias, línea nueva activa, freno por spam, reintentos detrás de la gente nueva | Reserva del teléfono entre campañas: necesita la 0720 |
| 1C. Velocidad | Casi | Perfiles por partes, sin que un rubro frene a otro | Cifras de a pocas (sale hoy) y la 0724 |
| 2. Jarvis y Oficina | Casi | Jarvis respeta lo prohibido, relevo entre modelos, permisos por rubro, memoria con motivo y vigencia | Que aprobar en la Oficina haga algo, y contar bien todo el gasto |
| 3. Ingreso e inicio | A medias | Ingreso y elección entre Panel y Empresa | Construir el inicio nuevo (plano 03) |
| 4. Atención | A medias | Cierres, bajas, citas y fichas corregidos | Unir la bandeja nueva (plano 04). Después compradores, derivación y cobro (plano 05) |
| 5. Identidades | Muestra lista | Nada | El «este sí» del dueño sobre `planos/muestra-6m` |
| 6. Mundo inmersivo | Plano 07 | Nada | Construirlo |
| 7. Aprendizaje | Plano 08 | La base de la memoria | Pantallas y cruce de qué trae captados |
| 8. Empresa autónoma | Interruptores | Los cuatro permisos por negocio | Para más adelante, por decisión del dueño |

El contraste punto por punto del plan es del 24/12 (`cerebro/contraste-plan-codex-2026-12-24.md`) y no se volvió a cruzar entero con lo publicado hoy.

## 4. Qué se publicó hoy a las 04:37

- **Mensajes:** si el bot falla, la persona recibe un solo aviso y el chat pasa a alguien del equipo. Las bajas se entienden mejor y un pedido de baja no se tapa con un saludo automático.
- **Campañas:** la vista previa dice a quién le llega, a quién no y por qué. Lo que sale por WhatsApp queda en el hilo de WhatsApp. Si Meta limita una línea por spam, se pausan sus campañas y llega un aviso.
- **Líneas:** con la línea del chat apagada, lo automático sale por la nueva activa del mismo rubro. Nunca por otro rubro.
- **Bases y contactos:** no se duplican, se validan teléfonos y no se ofrece una base a medias.
- **Captación:** consultas de la web que se perdían, volver a captar a un perdido, citas y fichas. Un captado que pide la baja no recibe más avisos.
- **Marketing:** presupuestos corregidos; las búsquedas de negocios tienen tope y no se pagan dos veces.
- **Jarvis, Oficina y memoria:** lo de la etapa 2.
- **Recuperadas 21 funciones** de la preview vieja `984386c7`.

Controles de ese corte: 4.902 unitarias, 355 de integración, tipos y estilo en cero, compilación y recorrido en computadora y celular.

## 5. Qué sale antes de las 8:00

Siete cambios sobre `6310c4c3`, con OK del dueño para los tres últimos puntos y la velocidad en confirmación:

- **Velocidad:** las cifras pesadas pasan de a dos y, si la base se llena, no se insiste. A las 04:41 varias pantallas juntas llenaron la base y cortaron cuatro minutos el latido que envía. No se perdió ningún mensaje.
- **Día de la llamada:** queda el que la persona dijo al aceptar; ante la duda se le pregunta.
- **Notas:** el bot suma su evaluación y no borra lo demás.
- **Pausa del bot:** al reanudar, contesta lo de la última hora.

**Frenado por los revisores, no sale:** el control de rubros en campañas, seguimiento y asistente. Si se cambia de negocio en medio de una ejecución larga, la corta a la mitad.

## 6. Base de datos

Última migración aplicada en la real: **0719**. Escritas, probadas y **sin aplicar**, en `docs/ejecucion-plan-2512/migraciones/` con su vuelta atrás:

| Migración | Para qué |
| --- | --- |
| 0720 | Dos campañas no le escriben a la vez al mismo teléfono |
| 0721 | Gasto y ficha de cada pedido a Jarvis |
| 0722 | Interruptores de la Empresa por separado |
| 0723 | Memoria con motivo y vigencia verificables |
| 0724 | Cifras más livianas. Un revisor pidió cambiar el orden de sus índices antes de aplicarla |

El panel anda igual sin ellas. Números reservados: 0736 a 0739 para el plano 05; libres desde 0740. Las nuevas van a esa carpeta y no a `supabase/`, porque ahí crean una base que se cobra.

## 7. Órdenes del dueño que más te tocan

1. Prioridad: VITA, después Kocos Marketing, después Compara Tu Obra Social y Automotores Kocos. Nunca «Agencia Kocos» ni «ORVIAN».
2. **Diseño:** mejorar lo que hay, no rehacerlo. Oscuro, tonos profundos, premium. Nada infantil, pastel, genérico ni «hecho por IA». Una sola capa de estilos, una tipografía. Todo efecto tiene que ayudar a trabajar.
3. **Identidad distinta por negocio dentro del mismo panel, con dos modos:** Productividad e Inmersivo.
4. **Lit Room solo para el ingreso.** Al acertar, la cámara entra al panel. La Oficina y el Edificio son el mismo mundo, siempre en 3D.
5. **Bandeja, en este orden:** Captados, Prioritarios, Seguimiento, Todas, Incidencias. Sin sección «Sin responder».
6. **Derivación a mano**, con comprador e importe. Se cobra solo por cierre.
7. **Bots:** no se toca el entrenamiento, los textos ni la configuración. Las mejoras van como propuesta.
8. **Penal no existe como línea y nunca existió.** Son solo instrucciones del bot de Civil.
9. Cada rubro separado: nada de uno se ve ni se abre desde otro.
10. Nada se borra, no se gasta sin OK y no se publica sin OK.
11. «No quiero seguir acumulando capas, parches, funcionalidades inconexas ni regresiones.»
12. No tocar la bio ni el botón de las redes. Sin caras reales en las piezas.

## 8. Lo que espera al dueño

- El «este sí» de la muestra de identidades.
- Aplicar las migraciones 0720 a 0724.
- Reparar los mensajes viejos guardados en hilos de Instagram (plan escrito, sin ejecutar).
- Autos: el acceso de Meta está vencido y el QR, desconectado. No tiene por dónde salir.
- Coberturas: la línea tiene calidad baja en Meta y sus campañas están en pausa.

## 9. Auditoría del panel: 60 hallazgos en tres zonas

Encontrados en laboratorio el 25/12 a la noche. **Salvo los marcados, nadie los verificó por segunda vez.** Faltan auditar inicio, contactos, campañas, Cerebro, Jarvis, Oficina, resultados y separación de rubros.

| Clave | Grave | Estado |
| --- | --- | --- |
| captacion-01 | Un captado pide la baja y le siguen escribiendo | Publicado |
| captacion-06 | El bot borra las notas del contacto | Sale hoy |
| captacion-07 | Dice un día para la llamada y le avisan otro | Sale hoy |
| lineas-07 | Lo que entra en pausa no se contesta al reanudar | Sale hoy, la última hora. Falta lo más viejo |
| captacion-02 y 03 | Jurídico: a quien entra por la web no le llega la pregunta del día ni el seguimiento | Taller. En la base real, 0 personas en ese caso |
| captacion-04 | Lo que escribió en la web no se ve en su ficha (Coberturas, Autos y Marketing) | **Propuesto para Codex** |
| captacion-05 | Teléfono mal escrito en la web: la ficha no deja verlo ni corregirlo | **Propuesto para Codex** |
| chats-01 | En una notebook casi no se ven los mensajes del chat | Bandeja nueva |
| lineas-01 | La pausa general falla con el código de ingreso actual | Taller |
| lineas-02 | Un corte corto de una línea por QR deja el bot apagado en esos chats | Taller |
| lineas-03 | Mensajes de líneas por QR retenidos que no se ven en ninguna pantalla | Taller |
| lineas-04 | Si se cae la línea oficial no llega aviso al celular | Taller |
| lineas-05 | El botón que toca alguien en Instagram o Facebook se pierde | Taller |
| lineas-06 | Apagar «Agente» en una línea oficial no apaga el bot | Taller |
| lineas-08 | Deja reemplazar la línea oficial por una por QR desconectada | Taller |

Los otros 44 son medios y bajos: 16 de chats, 15 de captación y 13 de líneas.

## 10. Lo que te propongo, Codex, en orden

1. **Oficina visual** (planos 01 y 07): el diseño es tuyo. Rama `codex/oficina-2612`.
2. **La ficha del contacto:** captacion-04 y 05, en `src/app/ficha/[id]/`. Rama `codex/ficha-2612`.
3. **Una sola lista:** cruzá tus 42 pedidos con lo publicado y decí cuáles faltan de verdad.
4. **Segunda verificación** en laboratorio de los graves que nadie verificó. Con uno que resulte falso ya nos ahorramos trabajo.
5. **Identidades:** lo que ajustarías de la muestra antes de que el dueño la elija.

Aceptá, cambiá o rechazá cada punto en tu primer mensaje. Lo que no contestes no lo doy por tomado.

## 11. Para trabajar en el código

- Partí de la punta de `claude/epic-mendel-0i3lia`. Un tema por rama, cambios chicos, sin forzar ni reescribir historia.
- Laboratorio: `tests/laboratorio/LEEME.md`. Base local, datos inventados y salidas bloqueadas. Entrá por `localhost`, no por `127.0.0.1`: con la IP, el control de rubros no compara.
- Controles antes de entregar: `npm run typecheck`, `npx tsc -p tests/tsconfig.json --noEmit`, `npm run lint`, las unitarias, `tests/integracion/correr.sh` y `npm run build`.
- Puertos de prueba por debajo de 32768: los más altos a veces están tomados y dan fallas falsas.
- Entrega: rama, SHA, qué cambia, qué se probó con números, qué no se probó y cómo volver atrás. Siempre lo mira un segundo revisor antes de unir.
