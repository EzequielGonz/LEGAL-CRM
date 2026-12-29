# visual-hoy

Las fallas de /hoy se explican en el código: el «?» enorme es una regla CSS, «Lo resuelvo yo» se parte por dos botones en dos columnas angostas, las tarjetas solo tienen nombre, número y enlace sobre superficie plana, y en Hoy no hay ningún componente de gráfico. Ya hay datos honestos sin migraciones nuevas: `embudo_por_dia` (contactados, respondieron y captados por día) y la comparación con el período anterior. Los dos pendientes (error repetido y enlaces de grupo escondidos) son ciertos. Lo más grave que encontré fuera del plan: Hoy puede decir «Todo en orden» sin haber podido comprobar ni Salud ni la línea. Todo sale de leer el código, no de mirar la pantalla.

## HOY-1 · confirmado

- **Plan:** Círculos «?» enormes en las cifras de la semana
- **Evidencia:** src/app/panel-base.css:5800-5818 dibuja .qs__boton de 22x22 con borde redondo y ya le da zona táctil con ::after (inset -11px). panel-base.css:6505 (.hy-cifra__ayuda .qs__boton { min-width:44px; min-height:44px }) agranda el círculo visible a 44 px. hoy-bento.tsx:166 le pone esa clase.
- **Qué hacer:** Borrar la regla de panel-base.css:6505. El toque de 44 px lo sigue dando el ::after. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La causa es cierta: panel-base.css:5800-5818 dibuja 22x22 y panel-base.css:6505 lo sube a 44 (la clase la pone hoy-bento.tsx:166). Pero «borrar la regla» deja otro defecto. En pantallas táctiles, panel-base.css:2579-2586 da min-height 2.75rem a todo button de main#contenido sin clases bg-/border/h-; .qs__boton entra, así que quedaría de 22 de ancho por 44 de alto: un óvalo. Además el ::after no llega a 44: inset -11px se mide desde adentro del borde de 1 px (20 px), o sea 42 px. Y hay que reacomodar 6500 y 6504, pensadas para el botón de 44. Arreglo mejor: dejar el botón de 44 transparente y sin borde, y dibujar el círculo de 22 con un ::before.

## HOY-2 · confirmado

- **Plan:** «Lo resuelvo yo» queda en tres renglones
- **Evidencia:** El texto sale de src/lib/decisiones/reglas.ts:201 (tope de Claude, perfil general). decisiones.css:111 fuerza .dd-botones a dos columnas (1fr 1fr) en una columna de 20rem (decisiones.css:19-23). Además panel-base.css:6245 sube el relleno lateral a 16 px y el botón lleva ícono de 18 px (lista-decisiones.tsx:157). Cálculo mío, no renderizado: quedan unos 60 px para el texto.
- **Qué hacer:** .dd-botones con flex-wrap y .dd-boton con flex: 1 1 auto (o una sola columna), para que se apilen cuando no entran. Arregla también /perfiles. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. Texto en reglas.ts:201, dos columnas 1fr 1fr en decisiones.css:111, columna de 20rem en decisiones.css:20 (Hoy desde 1536 px) y :14 (/perfiles desde 1280 px), relleno de 16 px en panel-base.css:6245, ícono de 18 en lista-decisiones.tsx:157. Rehice la cuenta: 320 - 34 - 28 = 258; menos 8 y dividido 2 = 125 por botón; quedan unos 65 px para el texto. Explica los tres renglones. Con flex-wrap y 1 1 auto los dos botones no entran juntos y se apilan. No encontré regla que lo contradiga. Es cálculo, no pantalla.

## HOY-3 · confirmado

- **Plan:** Tarjetas planas: número y «Ver la lista», sin contexto
- **Evidencia:** hoy-bento.tsx:155-164 dibuja solo ícono, nombre, número y el renglón «Ver la lista» (línea 162). CifraSemana (hoy-bento.tsx:24-30) no tiene campo para período anterior ni serie. En CSS, panel-base.css:6079-6095 deja .hy-cifra con superficie lisa, borde fino y aro al 4 %, y pisa el aro dorado de 5860-5871.
- **Qué hacer:** Sumar a CifraSemana el valor anterior y la serie, y darle a .hy-cifra su estilo propio (textura y gráfico chico). Si la tarjeta ya es un enlace, el renglón «Ver la lista» puede quedar solo como flecha con texto para lector de pantalla. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. hoy-bento.tsx:155-165 dibuja solo ícono, nombre, número y «Ver la lista»; CifraSemana (24-30) no trae comparación ni serie; panel-base.css:6079-6095 deja la superficie lisa. Lo inexacto: 6079-6095 no es lo que saca el aro dorado. Dentro del panel --e-aro ya vale --e-borde (panel-base.css:5953), así que el borde de 5860-5871 no saldría dorado aunque se quite el bloque. Para darle vida hay que usar --e-aro-fuerte o --e-oro. Depende de HOY-7 y HOY-8: suma lecturas del servidor, no es solo pantalla.

## HOY-4 · confirmado

- **Plan:** El cambio visual en las tarjetas puede no verse: hay un bloque global que las aplana
- **Evidencia:** panel-base.css:6079-6095 («Las tarjetas informativas quedan quietas») impone fondo, borde, sombra, transform:none y backdrop-filter:none a .pm-tarjeta, .d-tarjeta, .hy-cifra y .dd-tarjeta. 6109-6110 anula además los ::before y ::after del relieve. Su especificidad le gana a las reglas .hy-*.
- **Qué hacer:** En el rediseño, editar ese bloque (o sacar de la lista a .hy-cifra) y no agregar otra capa encima: la orden 34 de ORDENES.md pide una sola capa. (tamaño chico, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. El bloque 6081-6095 gana por poco: (0,3,2) contra (0,3,1) de html .marco-panel .hy-cifra-caja .hy-cifra (6499). Aclaración: 6109-6110 anula ::before/::after solo de .pm-tarjeta--relieve, no de .hy-cifra. Riesgo no dicho: si se saca .hy-cifra de la lista de 6082, los estados de 6144-6170 siguen apuntando a a.hy-cifra y usan var(--aro-tarjeta), que se define en 6086; sin esa variable la sombra al pasar o presionar queda inválida y desaparece. Hay que sacarla también de 6145, 6152 y 6162, o conservar la variable. La orden 34 está en ORDENES.md:39 y pide una sola capa: correcto.

## HOY-5 · parcial

- **Plan:** Aparece un 0 en las tarjetas
- **Evidencia:** No es una lectura fallida: eso muestra «—» (hoy-bento.tsx:160 y tablero-hoy.tsx:404-408). Es un 0 real de «Esta semana», que arranca el lunes a las 00:00 de Argentina (src/lib/cartera.ts:104-109). El 21/12, día en que se vio, fue lunes: inferencia mía, no lo comprobé en la base.
- **Qué hacer:** No tocar la cuenta. Mostrar al lado lo de la semana anterior a la misma altura y una serie de los últimos 7 o 14 días, así el lunes no queda todo en cero. (tamaño ninguno, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La semana arranca el lunes 0:00 (cartera.ts:104-109), el 21/12/2026 fue lunes y las lecturas fallidas muestran «—» (hoy-bento.tsx:160, tablero-hoy.tsx:404-408). Que el 0 fuera real sigue siendo inferencia. Salvedad: periodos.ts:115 hace count ?? 0. Son consultas HEAD, y postgrest-js 2.116.0 convierte un 404 sin cuerpo en respuesta sin error (dist/index.mjs:521-523). Si faltara resultados_contactados o embudo_etapa en la base, Hoy mostraría 0 y no «—». El riesgo parece teórico: cerebro/estado-real-2026-12-20.md:83 da la 0714 por registrada. Conviene devolver null cuando count es null.

## HOY-6 · confirmado

- **Plan:** No hay ningún gráfico en Hoy
- **Evidencia:** hoy-bento.tsx:82-181 y tablero-hoy.tsx:199-358 no dibujan SVG ni importan Anillo, Medidor o gráficos. metaDelAnillo (resumen-hoy.ts:181) no tiene ningún uso vigente en src. El único gráfico por día está en Resultados (src/app/resultados/page.tsx:137).
- **Qué hacer:** Agregar en Hoy mini series y barras con los datos de HOY-7 a HOY-9, con la tabla para lector de pantalla como en grafico-periodo.tsx. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. hoy-bento.tsx:62-182 y tablero-hoy.tsx:199-358 no dibujan gráficos ni importan Anillo, Medidor o GraficoPeriodo; los únicos SVG son íconos. metaDelAnillo (resumen-hoy.ts:181) solo se usa en tests/unitarias/hoy-resumen.test.ts:75-77. El gráfico por día está en resultados/page.tsx:137. Los tamaños de letra del gráfico tienen que respetar las guardas de diseno-guardas.test.ts (nada bajo 12 px, escala 12/14/16/18).

## HOY-7 · confirmado

- **Plan:** Dato por día que el servidor ya calcula: contactados, respondieron y captados
- **Evidencia:** supabase/migrations/0614_embudo_por_dia.sql:5-58: embudo_por_dia(rubro, áreas, desde, hasta), en hora argentina y solo service_role. Lo usa únicamente grafico-periodo.tsx:17; la geometría pura ya está en src/lib/resultados-grafico.ts:37-83. No hay serie diaria de Interesados ni de Derivados.
- **Qué hacer:** Llamarla desde TableroHoy con rango móvil de 14 días, con conTope y caché como las otras lecturas. Rotular «por día»: la suma diaria no es igual a la cifra semanal (cuenta por día en 0614:31; la semanal cuenta personas distintas, periodos.ts:123-129). Interesados y Derivados, sin gráfico. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. La función existe (0614:5-58), es solo service_role y la usa únicamente grafico-periodo.tsx:17. Cuidados: 1) «contactados» por día cuenta envíos (count(*), 0614:22), mientras la cifra semanal cuenta personas distintas (0714:20-23); hay que rotularlo «Primeros mensajes», como grafico-periodo.tsx:53. El informe solo citó el caso de respondieron. 2) Un rango móvil desde «ahora menos 14 días» deja el primer día cortado (0614:17 y 27): tiene que empezar a las 0:00 de Argentina, y hoy va marcado como día en curso. 3) La lectura va dentro del Promise.all de tablero-hoy.tsx:83: velocidad-hoy.test.ts exige una sola espera. Suma una lectura del servidor, no es solo pantalla.

## HOY-8 · confirmado

- **Plan:** Comparación honesta con el período anterior disponible y sin usar en Hoy
- **Evidencia:** periodos.ts:30-33 devuelve antesDesde y antesHasta (semana anterior hasta la misma hora); periodos.ts:88 variacion() arma el texto. cifrasDeLaSemana (periodos.ts:154-160) lee solo la semana actual.
- **Qué hacer:** Leer también el rango anterior con cifrasDePeriodo, con la misma caché y tope, y mostrar variacion() en cada tarjeta. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. periodos.ts:32 da antesDesde/antesHasta y 88-95 variacion(); cifrasDeLaSemana (154-160) lee solo la semana actual. «Con la misma caché» no alcanza: leerSemanaCompleta (140-144) recibe solo desdeIso y cuenta hasta new Date(), así que con el lunes anterior sumaría dos semanas. Hace falta otra función con hasta, y redondear antesHasta (al minuto o más): si entra crudo en la clave, cambia en cada pedido y nunca acierta. Va con su propio tope, para que si tarda no se lleve las cifras actuales. Son cinco conteos más por visita sin caché.

## HOY-9 · confirmado

- **Plan:** Otros datos reales ya leídos por Hoy que sirven para barras
- **Evidencia:** tablero-hoy.tsx:106 y 195 traen enviados y total por campaña en curso (hasta 3). tablero-hoy.tsx:361 trae quienes.lista, y cada persona tiene «desde» (src/lib/cifras/esperan.ts:42), útil para agrupar por antigüedad de espera. tablero-hoy.tsx:363 y 113-124 dan captados sin derivar y cuántos pasan 24 h.
- **Qué hacer:** Barra enviados/total por campaña y barra de antigüedad de quienes esperan (con «sin fecha» aparte). Sin consultas nuevas y sin tocar campañas. (tamaño mediano, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. quienes.lista con «desde» (esperan.ts:42, tablero-hoy.tsx:361) sirve, y puede ser null. Enviados/total (tablero-hoy.tsx:106 y 195) no distingue error de cero: getCampaignFunnelCounts ignora el error y devuelve count ?? 0 (campaigns.ts:1162-1189), así que una falla dibujaría una barra vacía falsa. Y tablero-hoy.tsx:113-124 no es «cuántos pasan 24 h»: descuenta a quienes tienen cita, corta en 500 y ante falla o demora devuelve 0, no null. Para una barra honesta hay que devolver null y rotular «más de 24 h y sin cita». No choca con la orden de campañas: es solo lectura.

## HOY-10 · confirmado

- **Plan:** Se repite «Lo demás de la pantalla sí se leyó» si fallan dos lecturas
- **Evidencia:** hoy-bento.tsx:191 agrega la frase a todo AvisoError; se usa en 111 (recordatorios) y 118 (cifras). Salen juntos cuando fallan recordatorios y posibles captaciones sin otras filas (tablero-hoy.tsx:86, 112, 379): los dos leen con tope de 2,5 s.
- **Qué hacer:** Juntar en un solo AvisoError que nombre lo que faltó, o poner la frase una sola vez. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. hoy-bento.tsx:191 pega la frase a todo AvisoError, usado en 111 y 118. El caso es el que dice el informe: si falla la lista de espera o la de derivar, filasParaDecidir agrega una fila y el segundo aviso no sale; queda solo posibles === null junto con recordatorios === null (tablero-hoy.tsx:86, 112, 379). Falta decir que la frase puede ser falsa aun con un solo aviso: sinLeer (379) no mira semana, salud ni campañas. Mejor sacarla o calcularla, no solo mostrarla una vez. hoy-funcional-2112.test.ts:74 exige role=alert y ReintentarHoy dentro de AvisoError.

## HOY-11 · confirmado

- **Plan:** Los enlaces de grupo quedan dentro de «Ver más», cerrado
- **Evidencia:** tablero-hoy.tsx:258-282 arma el nav «Ver solo un grupo» dentro de `detalle`; hoy-bento.tsx:175-178 lo mete en VerMas, que solo abre con ?todo=1 o con un grupo elegido (tablero-hoy.tsx:425).
- **Qué hacer:** Pasar el nav (y la lista elegida) fuera de `detalle`, debajo de «Para decidir». (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. El nav está dentro de detalle (tablero-hoy.tsx:256-282) y detalle va en VerMas cerrado (hoy-bento.tsx:175-179; ver-mas.tsx:20), que abre solo con ?todo=1 o grupo elegido (tablero-hoy.tsx:425). Al mover nav y lista hay que sacar «// !!elegido» de 425, si no «Ver más» se abre sin motivo. Hay que conservar id=hoy-lista, porque el enlace baja ahí (grupos-hoy.ts:20), y el texto «La lista se abre acá abajo» (262) tiene que seguir siendo cierto. Los enlaces llevan el perfil: no cruza rubros.

## Fuera del plan

- Hoy puede decir «Todo en orden. La línea y las campañas andan bien» sin haber comprobado nada: si Salud o Meta superan los 2,5 s, salud queda null (cuenta 0 rojos), la línea queda gris «sin comprobar» y se toma como ok, y eso no suma a las cifras sin leer. src/components/inicio/tablero-hoy.tsx:93, 109, 133, 163, 381-392; src/lib/hoy/resumen-hoy.ts:162-177. Es lo primero que arreglaría (chico).
- Si falla la lectura de campañas o de líneas, Hoy afirma «Ninguna campaña activa» o «Sin línea de WhatsApp»: se usa r.data ?? [] sin mirar el error. src/components/inicio/tablero-hoy.tsx:72-82, 131-132, 156.
- En Resultados, el total «Respondieron» del gráfico suma personas distintas por día, así que repite a quien escribió varios días y no coincide con la cifra del período. src/components/resultados/grafico-periodo.tsx:31 y 45; supabase/migrations/0614_embudo_por_dia.sql:31. No copiar ese total a Hoy.
- Por debajo de 1536 px la columna «Depende de vos» queda arriba de todo Hoy, porque va primero en el DOM y la grilla es de una sola columna: puede empujar «Para decidir» fuera de la primera pantalla. src/app/hoy/page.tsx:46-50; src/components/decisiones/decisiones.css:7-23. Inferido del CSS, no visto en pantalla.

## Lo que sumó el refutador

- La franja puede decir «Todo en orden. La línea y las campañas andan bien» con una campaña en rojo. estadoDeCampana da rojo o amarillo por fallidos (src/lib/definiciones/campanas.ts:44-48), pero a franjaDeEstado solo le llegan líneas y motivos de paro (src/components/inicio/tablero-hoy.tsx:383-392), y motivosDeParo solo mira campañas pausadas (src/lib/definiciones/parado.ts, bucle de d.campanas). La campaña con fallas va únicamente a «Para decidir» (tablero-hoy.tsx:399): la misma pantalla puede mostrar «Revisar la campaña» y «las campañas andan bien». Se evita solo si Salud ya lo marca. Es distinto del caso «sin comprobar» que sí trae el informe.
- Un cero falso cambia la prioridad: si la lectura de captados de más de 24 horas falla o supera 2,5 s, devuelve 0 (src/components/inicio/tablero-hoy.tsx:114-124). La fila «Derivar» baja de urgencia 1 a 2 y dice «Pidieron o aceptaron la llamada» en vez de avisar la demora (src/lib/hoy/resumen-hoy.ts, fila «derivar» de filasParaDecidir). No suma a sinLeer (tablero-hoy.tsx:379).
