---
titulo: Diagnóstico de datos · embudo por rubro, fríos y dónde se pierde la plata
escritorio: Oficina · Análisis (analista de datos)
fecha: 2026-12-05 (lectura de la base a las ~19:30 hora AR)
fuente: Supabase `enhgkeqiqcuwafsedaza`, solo SELECT agregados (sin datos personales)
---

# Diagnóstico de datos (05/12)

**En una línea:** la plata no se pierde arriba del embudo, se pierde abajo. Hay **36 captados sin derivar** (26 de VITA, 20 de ellos de los últimos 30 días), **22 negocios de Kocos Marketing en etapa de venta sin tocar desde fines de octubre** y **1 de cada 3 mensajes de VITA no llega**. Arreglar eso cuesta $0 y vale más que cualquier campaña nueva.

Cómo leer: «llegó» = envío de campaña sin falla; «respondió» = la persona contestó a la campaña; «captado» = `capture_state = captado`; «derivado» = marcado como derivado en el panel. Lo que se deriva sin marcarlo, el panel no lo ve.

## 1. Embudo por rubro

### Últimos 90 días (campañas)

| Paso | VITA (Jurídico) | Kocos Marketing | Coberturas | Autos 0 km |
|---|---|---|---|---|
| Contactos cargados de bases | 8.799 | 1.714 | 1.310 | 1.896 |
| Envíos de campaña (intentos) | 3.424 | 1.191 | 859 | 631 |
| Llegaron | 2.476 (72 %) | 749 (63 %) | 521 (61 %) | 516 (82 %) |
| Leídos | 1.636 (66 % de llegados) | 525 (70 %) | 268 (51 %) | 276 (53 %) |
| Respondieron | 270 (10,9 % de llegados) | 267 (35,6 %)* | 83 (15,9 %) | 65 (12,6 %) |
| Charlas con el bot | 334 | 271 | 97 | 67 |
| Captados | 30 (1,21 % de llegados) | 7 (0,93 %) | 4 (0,77 %) | 4 (0,78 %) |
| Interesados (pidió presupuesto) | — | 7 | — | — |
| Derivados | 2 | 5 | 0 | 0 |
| Citas / llamadas | 2 / 1 | 0 | 0 | 0 |
| Mensajes salientes totales (campaña + bot) | 5.687 | 1.592 | 1.003 | 770 |

\* En Marketing cerca de 1 de cada 4 «respuestas» es el contestador automático de otro negocio (ya medido el 04/12); la tasa real ronda el 26 %.

### Últimos 30 días

| Paso | VITA | Marketing | Coberturas | Autos |
|---|---|---|---|---|
| Cargados de bases | 5.704 | 55 | 0 | 0 |
| Envíos de campaña | 2.251 | 0 | 0 | 0 |
| Llegaron | 1.495 (66 %) | — | — | — |
| Leídos | 1.026 (69 %) | — | — | — |
| Respondieron | 172 (11,5 %) | 2 charlas | 15 charlas (sin campaña) | 0 |
| Captados | 21 (12 % de los que respondieron) | 0 | 2 | 0 |
| Derivados | 2 | 0 | 0 | 0 |
| Citas / llamadas | 2 / 1 | 0 | 0 | 0 |

**Lectura:** solo VITA está trabajando. Marketing, Coberturas y Autos tuvieron **cero envíos de campaña en 30 días**.

## 2. Rendimiento por plantilla (todas las campañas)

| Rubro | Plantilla | Intentos | Falla | Respondió (de llegados) | Captado (de llegados) |
|---|---|---|---|---|---|
| VITA | `contacto_frio_vita` | 1.362 | **19,8 %** | 13,2 % | **1,65 %** |
| VITA | `jur_base_fria_a` | 1.265 | **42,3 %** | 10,5 % | **0,82 %** |
| VITA | `estudio_juridico_vita_asesor` | 512 | 27,3 % | 9,7 % | 0,81 % |
| VITA | `estudio_juridico_vita` | 200 | 0 % | 5,0 % | 0 % |
| Marketing | `mkt_apertura_propuesta` | 509 | 31,8 % | 40,3 %* | 1,15 % |
| Marketing | `mkt_prospeccion_a` | 682 | 41,1 % | 31,6 %* | 0,75 % |
| Coberturas | `cob_recupero_a` | 627 | 26,8 % | 17,4 % | 0,44 % |
| Coberturas | `cob_base_fria_a` | 232 | **73,3 %** | 4,8 % | 0 % |
| Autos | `autos_base_fria_a` | 498 | 23,1 % | 16,4 % | 1,04 % |
| Autos | `autos_recupero_b` | 133 | 0 % | 1,5 % | 0 % |

Todas aprobadas por Meta, categoría Marketing. **Las 4 últimas campañas de VITA (13/11 a 04/12) usan `jur_base_fria_a`, la que capta la mitad y falla el doble.** Ojo: bases y fechas distintas; la diferencia es grande pero no es un experimento limpio.

## 3. Rendimiento por campaña (las que movieron algo)

| Campaña (rubro) | Estado | Intentos | Falla | Respondió | Captados | Pendientes |
|---|---|---|---|---|---|---|
| ART Graves - Reactivación (VITA) | pausada | 350 | 4 % | 39 | 5 | 192 |
| ART - Graves - 29/10 (VITA) | terminada | 163 | 10 % | 19 | 5 | 0 |
| ART - Noviembre 2411 (VITA) | pausada (error 131048, spam) | 563 | 29 % | 49 | 5 | 685 |
| Campaña Graves 2711 (VITA, Wasender) | pausada (línea desconectada) | 146 | 20 % | 23 | 3 | 59 |
| GRAVES - META 12/11 (VITA) | terminada | 192 | 12 % | 20 | 3 | 0 |
| ART Grave Diciembre (VITA) | terminada | 353 | 36 % | 42 | 2 | 0 |
| ART 123412 - Frío (VITA) | pausada («domingo») | 352 | **67 %** | 5 | 1 | 629 |
| 24/10 0km (Autos) | pausada | 498 | 23 % | 63 | 4 | 1.265 |
| Aberturas y Carpinterías (Marketing) | pausada | 509 | 32 % | 140* | 4 | 76 |
| Obra Social Frío - Octubre (Coberturas) | terminada | 381 | 25 % | 72 | 2 | 0 |

## 4. Por qué no llegan los mensajes (fallas)

| Código Meta | Qué es | VITA total (30 d) | Marketing | Coberturas | Autos |
|---|---|---|---|---|---|
| 131049 | Meta frena marketing a quien ya recibió muchos | 391 (**377**) | 27 | 219 | 16 |
| 131026 | Número sin WhatsApp o que no se puede entregar | 409 (**343**) | **403** | 111 | 93 |
| 131042 | Problema de pago de la cuenta (viejo) | 99 (0) | — | — | — |
| 130472 | Número en experimento de Meta | 44 (31) | 12 | 6 | 6 |

En Marketing, 403 de 442 fallas son números sin WhatsApp (teléfonos fijos de Google Maps).

## 5. Prospectos fríos por rubro

### Quién está frío y desde cuándo

| Grupo | VITA | Marketing | Coberturas | Autos |
|---|---|---|---|---|
| **Sin contactar nunca** (base cargada, sin envío) | **6.746** (627 de 0-7 d · 2.845 de 8-30 d · 3.274 de 31-90 d) | 523 (55 de 8-30 d) | 451 (31-90 d) | **1.265** (31-90 d) |
| **No respondió** | 4.501 (661 · 1.415 · 2.425) | 924 (31-90 d) | 776 (31-90 d) | 567 (31-90 d) |
| · leyó y no contestó | 1.366 | 258 | 185 | 211 |
| · le llegó sin leer | 840 | 224 | 253 | 240 |
| · nunca le llegó (de esos, sin WhatsApp) | 945 (408) | 442 (403) | 338 (111) | 115 (93) |
| **Respondió y quedó sin cerrar** (no captado, no perdido) | **92** (60 respondieron en 30 d) | 171* | 36 (9 en 30 d) | 43 |
| · de esos, en «caídos» | 71 | 168 | 28 | 39 |
| · ventana de 24 h abierta hoy | 1 | 0 | 0 | 0 |
| Perdidos (dijeron que no o se detuvo) | 214 | 93 | 57 | 20 |

**Ventana de 24 h:** prácticamente toda cerrada. Para volver a escribirles hace falta plantilla de Meta (cada una se cobra según la tarifa de Meta; el valor no está en la base) o Wasender.

Motivos de pérdida más comunes: VITA «ya tiene abogado» (50), «pidió no ser contactado» (32), «número equivocado» (40), «necesidad resuelta» (48). Marketing: 46 eran contestadores automáticos. Coberturas: 39 «pidió no ser contactado».

## 6. Lo que se ganó y no se cobró

| Rubro | Captados (histórico) | Derivados | Sin derivar hace más de 48 h | Captados en 30 d sin derivar |
|---|---|---|---|---|
| VITA | 28 | 2 | **24** | **20** |
| Marketing | 7 | 5 | 2 | 0 |
| Coberturas | 4 | 0 | 4 | 2 |
| Autos | 4 | 0 | 4 | 0 |
| **Total** | **43** | **7** | **34** | **22** |

Ninguno tiene cargado el resultado posterior a la derivación (`post_derivation_state` vacío): hoy no hay forma de saber cuántos se convirtieron en cliente.

**Kocos Marketing, etapa de venta:** 22 negocios abiertos (12 «aceptó», 5 «propuesta», 6 «presupuesto enviado», 1 «presupuesto pedido»; 2 cerrados perdidos aparte). **0 ganados, 0 con seguimiento programado, última actividad entre el 27/10 y el 02/11.** Los 6 con presupuesto enviado llevan 39 días sin mensaje.

## 7. Horarios y días

Tasa de respuesta según la hora de envío (90 días, los 4 rubros, 4.262 llegados):

| Franja AR | 8-10 h | 11-14 h | 15 h | 16-19 h | 20 h |
|---|---|---|---|---|---|
| Respondió | 15-17 % | **17-22 %** | 17 % | **11-12 %** | 19 % |

| Día | Lun | Mar | Mié | Jue | Vie | Sáb |
|---|---|---|---|---|---|---|
| Respondió (todos) | 13,6 % | 9,9 % | 9,7 % | **19,7 %** | 13,9 % | **25,1 %** |
| VITA | 5,9 % | 7,1 % | 9,8 % | **14,2 %** | 12,3 % | 11,2 % |

Los entrantes se concentran de 8 a 18 h, con pico a las 8 y a las 16; el fin de semana pesa de 15 a 17 h. **Cuidado:** día y hora se mezclan con qué campaña y qué base salió ese día; es una tendencia, no una prueba. VITA de 11 a 14 h el jueves respondió 19,9 % contra 8,5 % de 16 a 19 h.

## 8. Gasto de IA

Estimado con el mismo cálculo del panel (USD 0,30 por millón de tokens de entrada y 2,50 de salida, por turnos registrados):

| Mes | Conversación | Análisis | Recontacto | Oficina | Total |
|---|---|---|---|---|---|
| Noviembre | 1,95 | 0,44 | 0,07 | 0,66 | **USD 3,13** |
| Diciembre (1 al 5) | 0,79 | 0,07 | 0,09 | 0,00 | **USD 0,95** |

Tope USD 30: lejos. Lo que no se registra (audios, seguimiento, limpieza, asistente) sigue fuera de la cuenta. **Salud del bot:** hoy 5 de 20 turnos terminaron en error (tiempo agotado; el 04/12 empezó el error 402 de saldo de Gemini). En los últimos 3 días hay **6 charlas donde la persona habló última hace más de 1 h** (VITA 4, Coberturas 2).

## 9. Dónde se pierde más plata (ranking)

| # | Fuga | Tamaño | Costo de arreglarlo | Impacto esperado (supuestos) | Primer paso |
|---|---|---|---|---|---|
| 1 | **Captados de VITA sin derivar** | 24 (20 de este mes) | $0 | Si el abogado cierra 1 de cada 4 derivados (supuesto, no hay dato), son ~6 casos que hoy no entran. Cada día que pasa el captado se enfría | Los dueños derivan hoy los 20 captados de diciembre/noviembre desde la ficha y lo marcan; Claude deja la lista lista en Resultados › Captados |
| 2 | **Kocos Marketing abandonado en etapa de venta** | 22 abiertos, 6 con presupuesto | $0 si se escribe dentro de 24 h; si no, 1 plantilla por negocio | Cerrar 2 de 22 a los precios de la web ($299.000 a $699.000) = **$0,6 a 1,4 millones** | Mensaje a mano de un dueño a los 6 con presupuesto enviado («¿lo pudiste ver? te lo ajusto») |
| 3 | **1 de cada 3 envíos de VITA falla** | 756 fallas en 30 d | $0 | Con 1,40 % de captados por mensaje que llega: **~10 captados perdidos por mes**. Bajar la falla de 34 % a 20 % suma ~315 llegados = **+4 captados/mes** | Volver a `contacto_frio_vita` en la próxima campaña y no repetir a quien ya recibió 2 plantillas (frena el 131049) |
| 4 | **Bases cargadas sin usar** | VITA 6.746 · Autos 1.265 · Mkt 523 · Coberturas 451 | Cada plantilla entregada la cobra Meta (tarifa no está en la base) | A las tasas medidas: VITA ~59 captados, Autos ~8, Coberturas ~2-3, Marketing ~3 | Los dueños lanzan: reanudar «ART Graves - Reactivación» (192 pendientes, la mejor: 4 % de falla) y «24/10 0km» (1.265 pendientes) |
| 5 | **Números sin WhatsApp en las bases** | 1.015 fallas 131026 (403 de Marketing) | $0 (filtrar antes) | Cada número muerto ensucia la calidad de la línea y acerca el freno por spam (131048 ya pausó «Noviembre 2411») | Limpiar fijos de Google Maps antes de importar en Marketing |
| 6 | **Horario de envío** | 34 % de los envíos salen de 16 a 19 h | $0 | Si esos pasan a 11-14 h y se mantiene la diferencia (+6 puntos): ~+30 respuestas y **+3 a 4 captados/mes en VITA** | Ventana de las próximas campañas de 9 a 15 h, jueves a sábado primero |
| 7 | **Tibios sin cerrar** | VITA 92 (60 de este mes) · Coberturas 36 · Autos 43 | 1 plantilla de recontacto por persona | Supuesto: vuelve 15 % y se capta 11 % de esos → ~1-2 captados en VITA | Recontacto con plantilla solo a los 60 de VITA que respondieron en 30 días |
| 8 | **Orgánico y landings sin resultado** | 0 contactos de landing o redes en 90 días | $0 para medir | Hoy no se puede saber qué rinde: ninguna landing tiene GA4 ni píxel | Cargar GA4 y píxel (variables las carga el dueño) |

## Qué no se pudo ver

- Cuánto vale un captado de VITA, Coberturas o Autos para el negocio (no está en la base ni en el cerebro). Marketing usa los precios de la web.
- Qué pasó después de derivar: no hay ningún resultado cargado.
- Cuánto cobró Meta por las plantillas entregadas.
- Si se derivó alguno sin marcarlo en el panel.
- Estado actual del saldo de Gemini (solo se ven los errores en los turnos).

## Informe

- **Especificado:** embudo 30/90 días por rubro, plantillas, campañas, fríos, horarios, gasto de IA y fugas.
- **Hecho y probado:** unas 20 consultas SELECT agregadas en la base; ninguna escritura. Sin datos personales en este archivo.
- **Publicado / habilitado:** nada (es un documento).
- **Órdenes cumplidas:** 1 (rubros separados, voseo, tablas), 8 (nada pago), 11 (no se lanzó ni pausó nada), 12 (sin datos de prospectos), 14 (lo que no se vio está arriba).
- **Herramientas:** conector Supabase (`execute_sql`, solo lectura). No hizo falta ninguna skill: era trabajo de consulta.
