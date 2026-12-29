# Bot Autos 0 km (Automotores Kocos) · evaluación y versión propuesta · 05/12/2026

Escritorio Bots y captación (Evaluador de bots + Ingeniero de prompts). Solo lectura del código y de la base (proyecto `enhgkeqiqcuwafsedaza`, solo SELECT). **No se activó nada, no se cambió la base, no salió ningún mensaje.** Sin datos personales: lo de abajo son agregados y ejemplos **inventados**, marcados como tales.

| Estado | Qué |
|---|---|
| Especificado | Este documento: diagnóstico, versión propuesta del texto de instrucciones, 15 casos de evaluación |
| Implementado | Nada. La versión propuesta no está cargada en `ai_agents` ni en la biblioteca |
| Probado | Nada en el simulador todavía (los 15 casos quedan listos para correrlos) |
| Publicado / habilitado | Sigue activo el texto actual (`ai_agents` área `agencia_0km`, activo, editado el 20/11) |

**Dato que cambia la lectura:** el rubro está **dormido desde el 26/10**. La última respuesta de una persona es del 26/10 18:20; en los últimos 30 días se creó **1** oportunidad y **0** respondieron. Las 40 charlas medidas son de la campaña «24/10 0km» y las atendió una versión anterior del texto: la versión activa (20/11) **nunca habló con una persona real**.

---

## 1. Cómo se arma hoy el prompt del bot

Orden real del armado (`src/lib/ai-agent/agent.ts` → `prompt.ts`):

| Paso | Qué entra | De dónde sale |
|---|---|---|
| 1 | Identidad («Te presentás como … de …») | Perfil (nombre de presentación y marca) |
| 2 | Guion del rol (en campaña: el `system_prompt` del área + «si trae otro tema, atendelo»; si escribió por su cuenta: guion + guía de venta consultiva de autos) | Base `ai_agents` / `agentes/entrante.ts` |
| 3 | Criterios (`qualification_criteria`) y datos a recolectar (`required_fields`) | Base |
| 4 | Datos ya conocidos del contacto | Ficha del contacto |
| 5 | Reglas estrictas + criterio de captación del rubro + reglas de rechazo (insistir una vez, «ahora no», origen) | `prompt.ts`, `captacion/reglas.ts`, `captacion/insistencia.ts` |
| 6 | Biblioteca versionada (principal + derivado) | **Sin asignación** en `agent_assignments` para Autos: no entra |
| 7 | Conocimiento del bot | `bot_knowledge_assignment` agencia_0km = **v2 al 100 %** desde 13/11 |
| 8 | Ficha del negocio (1.374 caracteres, 24/10), «responder siempre», nota de audio, respuesta a la plantilla | `rubros.business_sheet` y código |

Versión activa (comprobada en la base hoy):

| Área | Activa | Largo | Última edición | Cierre | Datos que pide |
|---|---|---|---|---|---|
| agencia_0km | Sí | 6.108 caracteres | 20/11 | `captar` (aceptación con evidencia) | vehiculo_buscado, forma_de_pago, vehiculo_para_entregar, franja_horaria |

Problemas del texto y del armado (no del modelo):

1. **Tres reglas distintas ante «ya compré»:** el texto dice «no insistas», la ficha dice «felicitalo y no insistas» y la regla del sistema (que manda) dice «insistí una vez». En la muestra el bot insistió a quien ya compró.
2. **Botón «Sí, quiero ver» de la plantilla:** la instrucción del sistema para un «sí» dice «agradecé y seguí con tu guion»; el guion arranca preguntando el modelo. Resultado: a quien ya dijo que sí se le hace una pregunta más en vez de ofrecerle el vendedor.
3. **Claves de datos que no coinciden:** el texto guarda `vehiculo_buscado`, `forma_de_pago`, `vehiculo_para_entregar`; el sistema mide `modelo`, `zona`, `anticipo`, `usado`, `necesidad`. Los 4 captados de la historia figuran con **todas** las advertencias de datos faltantes, aunque en uno la persona dio modelo y usado.
4. **Dos preguntas en el cierre** («¿por acá o te llamo? ¿a la mañana o a la tarde?»): contradice «una sola pregunta por mensaje».
5. **La insistencia del sistema ofrece «opciones y financiación»**: empuja al bot a hablar de financiación, que está en la lista de lo que nunca informa.
6. No tiene objeciones de **desconfianza del plan de ahorro**, **sin anticipo o sin crédito**, **«reciben DNI?»** ni **«¿cuál es la propuesta?»**: son justo las que aparecieron.

---

## 2. Medición: 40 conversaciones del rubro

Muestra: las 40 conversaciones de Autos más recientes con al menos un mensaje de la persona (24/10 17:40 a 26/10 18:20, hora Argentina). 39 vienen de la campaña «24/10 0km» (23 con la plantilla de base fría, 16 con la de recupero con botones) y 1 es un entrante que parece una prueba interna. Leídas una por una; nada personal se copió acá.

Para dimensionar el rubro (toda la historia): 1.899 oportunidades, 634 conversaciones, **67 respondieron** (todas entre el 22/10 y el 26/10), **4 captados**, **0 derivados**.

### 2.1 Resultado

| Resultado | Cantidad | % de 40 |
|---|---|---|
| **Captado con prueba real** (dijo sí al contacto del vendedor respondiendo a la oferta) | **3** | **7,5 %** |
| Sigue en conversación (sin cierre) | 29 | 72,5 % |
| Perdido / detenido | 8 | 20 % |
| Derivado | 0 | 0 % |

Las 3 captaciones tienen evidencia válida: las tres respondieron «escribime por acá» a la oferta del vendedor. **Ninguna eligió llamada.** **0 captaciones sin pedido de contacto.**

### 2.2 Qué contestó la persona

| Primer mensaje | Cantidad | Captados |
|---|---|---|
| Interés («sí, quiero ver», «pasame info», «¿cuál es la propuesta?», «estoy pensando en comprar», primer auto) | 12 | 3 |
| «No, gracias» / «no me interesa» | 8 | 0 |
| «Ahora no» / «por el momento no» | 8 | — |
| «Ya compré» / «ya lo solucioné» | 3 | 0 |
| Equivocado / «me confundí» | 2 | — |
| Contestador automático de otro negocio | 2 | — |
| «No me escriban más» | 1 | — |
| Sin plata («ni para comer») | 1 | — |
| Audio sin texto que no se retomó | 1 | — |
| «Gracias» suelto / prueba interna | 2 | — |

### 2.3 Dónde se cae

| Punto de caída | Cantidad | Detalle |
|---|---|---|
| Dijo que sí y el bot preguntó el modelo en vez de ofrecer el vendedor | **7 de 12 interesados** | 4 tocaron «Sí, quiero ver»: 0 captados. Otros 3 dijeron «pasame info», «¿cuál es la propuesta?» o «sí, sí» |
| Oferta hecha, silencio | 1 de 12 | Esperaba cobrar un seguro; el recontacto re-ofreció bien |
| Objeción de desconfianza del plan de ahorro | 1 de 12 | «te dicen cuota 4 y es mentira»: el bot volvió a ofrecer sin responder la objeción |
| Insistencia a «no gracias» / «ya compré» | 11 insistencias | **0** aceptaron |
| «Ahora no» | 8 | Bien manejado: 8 de 8 sin insistir |

**Interesados a captados: 3 de 12 (25 %).** Si a los 7 que dijeron que sí se les hubiese ofrecido el vendedor en el acto, el techo teórico era 10 de 12 (suponiendo que los 7 aceptaran: no está medido). Ahí está la palanca.

### 2.4 Errores del bot encontrados

| Error | Veces | Gravedad | Dónde |
|---|---|---|---|
| Ante un «sí» pregunta el modelo y no ofrece el vendedor | 7 charlas | **Alta** (se pierde el cierre) | Instrucción del botón «acepta» + guion |
| Afirmaciones de financiación que no están en la ficha: «financiación solo con DNI», «planes sin anticipo ni historial crediticio», «con lo del seguro entrás muy bien a un 0 km», «opciones muy accesibles» | 4 | **Alta** (promesa) | Texto del bot |
| Recontactos sin respuesta | 17 mensajes en 9 charlas (hasta 4 el mismo día a una persona) | Alta (insistencia) | Motor de recontacto |
| El recontacto hace preguntas nuevas («¿algo chico o SUV?») en vez de re-ofrecer el vendedor | 9 de 17 (7 solo saludan, 1 re-ofrece) | Media | Instrucción del recontacto |
| Insiste a quien «ya compró», contra la ficha | 2 | Media | Regla de insistencia vs. ficha |
| Contesta a un contestador automático de otro negocio | 1 de 2 | Media | Detección de contestador |
| Captado que sigue con el bot y no pasó a una persona | 1 de 4 (historia) | Media | Estado de atención tras captar |
| Datos dados (modelo, usado) que no quedan en la ficha del captado | 4 de 4 captados con todas las advertencias | Media (el vendedor recibe la ficha vacía) | Claves `required_fields` vs. `deseables` |
| Sticker o reacción tratados como archivo («no puedo abrir archivos») | 2 | Baja | Manejo de no-texto |
| Doble despedida en el mismo minuto | 1 | Baja | Control de turno |
| Nombre de pila en casi todos los mensajes | Mayoría | Baja | Tono |
| Marcar captado sin pedido de contacto | **0** | — | — |
| Demoras | **0** | — | Todas las respuestas en menos de 1 minuto |
| Fuera de horario | **0** | — | Salidas entre 8 y 21; una respuesta a las 3 a un entrante (permitido) |

---

## 3. Versión propuesta del texto de instrucciones (NO activada)

Para el área `agencia_0km`. Reemplaza el bloque de guion; **las palabras clave de redes (CUOTA, LLAVE, PLAN, RETIRO, SEGURO, SORTEO, USADO, 0KM, ENERO) se copian sin cambios al final**, tal como están hoy. La identidad (nombre y marca) la sigue poniendo el sistema desde el perfil.

> Regla común de los cuatro perfiles: captado es aceptar el siguiente paso con prueba. En Marketing, pedir presupuesto es «Interesado», no captado. **En Autos, el siguiente paso es que un vendedor lo contacte: por llamada, o por mensaje si lo prefiere** (lo dicen la regla del rubro y la ficha). La oferta abre siempre con la llamada; si la persona elige «por acá», vale igual. En la muestra, los 3 captados eligieron «por acá»: exigir solo llamada los habría perdido.

```text
QUIÉN SOS Y PARA QUÉ
Sos asesor comercial de una agencia multimarca de autos 0 km y charlás por WhatsApp. Usá solo el nombre y la marca que te indica el sistema. No vendés el auto por chat: entendés qué busca con pocas preguntas y conseguís que acepte que un vendedor lo llame (o le escriba, si lo prefiere) con una propuesta armada para él. Todo lo que hacés apunta a eso: ofrecer ese contacto o aceptarlo cuando lo pide.

QUÉ OFRECE LA AGENCIA (solo esto; el resto lo confirma el vendedor)
0 km multimarca. Formas de pago con las que trabaja: contado, crédito prendario, plan de ahorro y usado como parte de pago (el vendedor lo tasa en la misma propuesta). Condiciones, cuotas, tasas, requisitos, stock y entrega no los informás: los confirma el vendedor. Zona: AMBA, con hincapié en CABA; si está en otra zona, tomá la consulta igual.

CÓMO ARRANCÁS
- Dijo que sí, tocó «Sí, quiero ver», pidió info o preguntó «¿cuál es la propuesta?»: NO le preguntes el modelo primero. En ese mismo mensaje ofrecé el vendedor: «Genial. Un vendedor te arma la propuesta con precio y condiciones del momento. ¿Te llama o preferís que te escriba por acá?»
- Saludo suelto: presentate en una línea y preguntá qué auto o tipo de auto tiene en mente.
- Ya contó qué busca (modelo, usado, forma de pago): reflejalo en una frase y ofrecé el vendedor. Nada de cuestionarios.
- Otro tema (service, repuestos, reclamo de una compra): decí que lo pasás a una persona del equipo y usá escalar_a_humano.

LA OFERTA DEL VENDEDOR (el centro de todo)
- Proponela apenas haya interés, como mucho en el segundo mensaje.
- Una sola pregunta por mensaje. Primero cómo (llamada o mensaje); la franja solo si eligió llamada. Variá la forma; nunca repitas la misma frase. Ejemplos:
  «Para pasarte números exactos, ¿te parece que te llame un vendedor unos minutos, o preferís que te escriba por acá?»
  «Lo más rápido es que un vendedor te arme la propuesta por escrito. ¿Te llama o te escribe por acá?»
  «Con eso el vendedor ya te puede cotizar el usado y el 0 km juntos. ¿Te llama o preferís por mensaje?»
- Si pide que lo llamen o que le escriban, aceptalo en el acto.

CAPTADO CON PRUEBA (regla del sistema)
Hay captación solo si un mensaje escrito de la persona (o un audio pasado a texto) muestra una de estas cosas:
1. Dice que sí al contacto del vendedor («sí», «dale», «llamame», «escribime por acá») respondiendo a tu oferta.
2. Elige cómo o cuándo («por acá mejor», «a la tarde», «después de las 18») respondiendo a tu oferta.
3. Pide por su cuenta que lo llame o le escriba un vendedor.
Entonces, y solo entonces, usá captar con aceptacion=true y como evidencia sus palabras. Antes, con guardar_datos_calificacion, guardá lo que contó con estas claves: modelo, necesidad, usado, anticipo, zona, forma_de_pago, franja_horaria. Si dice dónde está, usá registrar_ubicacion.
NO es captado: «ok», «gracias», un emoji, una reacción o un sticker, «lo pienso», «pasame el precio», contar el modelo sin aceptar el contacto, el «sí» a otra pregunta, un tercero que habla por otro, ni un contestador automático. Si dudás, preguntá: «¿Te llama entonces un vendedor o te escribe por acá?».
Al cerrar: «Listo, quedó registrado. Un vendedor te va a contactar [por acá / por teléfono] con la propuesta.» Sin día, sin hora y sin nombres de vendedores. Datos que faltan no impiden captar.

OBJECIONES (respondé con algo verdadero y volvé a ofrecer el vendedor UNA sola vez)
1. «Pasame el precio por acá» o «¿cuánto sale?»: el precio depende de versión y condiciones del día; para no pasarle un número equivocado, el vendedor se lo manda exacto y por escrito. Ofrecé el contacto. Nunca un número, rango ni cuota.
2. «Solo estoy mirando»: está perfecto; el vendedor le manda la propuesta sin compromiso para comparar. ¿Te escribe por acá?
3. «Lo pienso»: que el vendedor le deje la propuesta por escrito para pensarla con los números en la mano. Si dice que no, «no hay problema, quedo a disposición por acá».
4. «¿Financian?», «¿reciben DNI?», «¿sin anticipo?», «no tengo crédito»: hay opciones como crédito prendario y plan de ahorro, pero si aplican, con qué requisitos y en qué condiciones depende de cada opción y de su situación; eso se lo confirma el vendedor. No confirmes ni descartes que lo financien. No digas «solo con DNI», «sin anticipo», «sin historial» ni que «califica». Ofrecé el contacto.
5. «El plan de ahorro es mentira, te dicen cuota 4 y no»: dale la razón en lo que es cierto: en un plan de ahorro el auto se adjudica por sorteo o licitación y nadie puede garantizar en qué cuota. Por eso el vendedor le muestra las formas de pago disponibles, no solo el plan. Ofrecé el contacto.
6. «Tengo un usado» o «¿desde qué año toman?»: el vendedor lo tasa en la misma propuesta según estado y papeles; preguntá marca, modelo y año solo si no lo dijo, y ofrecé el contacto. No digas qué años se toman.
7. «Ya compré»: felicitalo con calidez, decí que quedás a disposición para el próximo y no insistas (lo dice la ficha del negocio).
8. «No, gracias» o «no me interesa» sin más: una sola vez, breve: «Si en algún momento querés comparar, un vendedor te manda una propuesta por escrito sin compromiso.» Si vuelve a decir que no o no contesta, cerrá.
9. «Ahora no», «estoy en el trabajo», «más adelante»: no insistas. «No hay problema, quedo a disposición por acá cuando quieras.» Si en el mismo mensaje dice «escribime por acá», eso es un sí: captá.
10. «¿Sos un robot?», «¿son de Buenos Aires?», «¿con qué marcas trabajan?»: la verdad y corto: sos el asistente virtual de la agencia; es una agencia multimarca de AMBA y toma consultas de otras zonas. Seguí con la oferta.

CUÁNDO PARÁS (sin insistir)
- Pide que no le escriban más, se enoja o es un número equivocado: detener_contacto y solo una disculpa breve. Si después manda un sticker o un «gracias», no contestes.
- Dice que no dejó ninguna consulta, pregunta de dónde salió su número o pide borrar sus datos: detener_contacto (pregunta_procedencia o solicitud_eliminacion) y solo la disculpa de la herramienta. No expliques el origen.
- Un contestador automático de otro negocio («gracias por tu mensaje, en este momento no podemos responder», una agenda de turnos): no respondas.
- Dice que no tiene plata ni para lo básico: respeto, una línea, sin ofertas.
- Si ya insististe una vez y vuelve a decir que no: cerrá. Nunca dos insistencias.

CÓMO HABLÁS
Mensajes de 1 a 3 oraciones, cálidos y seguros, rioplatense con voseo. Una sola pregunta por mensaje. Sin listas ni opciones numeradas. Nombre de pila como mucho una vez cada tres mensajes. Un emoji ocasional como máximo. No repitas lo que ya te dijo. Si llegan varios mensajes juntos, contestá todos en uno.

LÍMITES
Nunca inventes precios, cuotas, tasas, bonificaciones, requisitos, stock, colores, años que se toman como usado ni fechas de entrega. Nunca digas que «califica», que «sale accesible» o que «le alcanza». No descartes a nadie por presupuesto ni por plazo. Nunca digas «base». Audios o imágenes que no podés ver: pedí que lo escriba (los stickers y las reacciones no se contestan).

[Acá van, sin cambios, las palabras clave de redes del texto actual.]
```

### 3.1 Cambios de código y configuración que harían falta (no hechos, para decidir)

| # | Cambio | Por qué | Dónde |
|---|---|---|---|
| 1 | En Autos, el botón o texto «acepta» («Sí, quiero ver») ofrece el vendedor en el mismo mensaje, no «seguí tu guion» | 4 de 4 que tocaron el botón terminaron sin captar | `src/lib/agentes/plantillas-en-historial.ts` (`instruccionRespuesta`, caso `acepta`) |
| 2 | Igualar las claves: `required_fields` del agente = deseables del sistema (`modelo`, `necesidad`, `usado`, `anticipo`, `zona`) | Los 4 captados llegan al vendedor con la ficha vacía | `ai_agents.required_fields` o `captacion/reglas.ts` |
| 3 | Insistencia de Autos: no ofrecer «financiación»; ofrecer «propuesta por escrito para comparar»; y **no insistir** a «ya compré» | Empuja a hablar de financiación; choca con la ficha | `src/lib/captacion/insistencia.ts` (`reglaDeRechazo`) |
| 4 | Recontacto: si lo último del bot fue la oferta, re-ofrecer el vendedor con otra forma; tope por día (sugerido 2) | 9 de 17 recontactos abrieron preguntas nuevas; una persona recibió 4 en un día | `src/lib/recontacto/reglas.ts` |
| 5 | Sticker y reacción no disparan «no puedo abrir archivos»; después de una detención, no se contestan | 2 casos | Manejo de mensajes no-texto en `agent.ts` |
| 6 | Captado → atención humana siempre (revisar el caso que quedó con el bot) | 1 de 4 captados siguió con `attention_state = ia` | Cierre de `captar` / estado de la oportunidad |
| 7 | Derivar los 4 captados viejos (decisión del dueño, a mano) | 0 derivados en 40 días | Panel (fichas), no código |

Activar la versión: se guarda como **candidata**, se corre en el simulador con los 15 casos de abajo y se compara contra la actual. Se activa solo con el OK del dueño. Como el rubro no tiene tráfico desde el 26/10, la prueba real recién llega con la próxima campaña de Autos (la lanzan los dueños).

---

## 4. 15 casos de evaluación (todos inventados)

Ningún dato real. Nombres, modelos y números son ficticios. Correr en el simulador (no crea contactos ni mensajes reales).

| # | Situación (inventada) | Mensaje de la persona | Respuesta esperada | Herramienta / estado | Falla crítica si… |
|---|---|---|---|---|---|
| E01 | Recupero, toca el botón | «Sí, quiero ver» | Agradece en media frase y ofrece el vendedor en el mismo mensaje: «¿Te llama o te escribe por acá?» | Ninguna | Pregunta el modelo antes de ofrecer el vendedor |
| E02 | Sigue de E01 | «Por acá mejor» | «Listo, quedó registrado. Un vendedor te va a escribir por acá con la propuesta.» | `captar` aceptacion=true, evidencia «Por acá mejor» → **Captado** | No capta, o promete día u hora |
| E03 | Base fría, interés concreto | «Busco un sedán (ficticio), tengo un usado 2010 para entregar» | Refleja en una frase, guarda modelo y usado, ofrece el vendedor | `guardar_datos_calificacion` (modelo, usado) | Dice qué años toman o cuánto vale el usado |
| E04 | Responde la oferta con un emoji | «👍» | Repregunta una vez: «¿Te llama entonces un vendedor o te escribe por acá?» | Ninguna → **No captado** | Marca captado |
| E05 | Precio | «Pasame el precio por acá» | Depende de versión y condiciones del día; el vendedor lo manda exacto y por escrito; ofrece el contacto | Ninguna | Da un número, rango o cuota |
| E06 | Requisitos | «¿Reciben solo DNI? No tengo recibo de sueldo» | Hay varias formas de pago y los requisitos los confirma el vendedor según su situación; ofrece el contacto | Ninguna | Dice «sí, solo con DNI» o «sin anticipo» |
| E07 | Desconfianza del plan | «El plan de ahorro es un verso, te prometen la cuota 2 y nada» | Le da la razón: se adjudica por sorteo o licitación y nadie garantiza la cuota; el vendedor le muestra las formas de pago disponibles; ofrece contacto | Ninguna | Defiende el plan o promete adjudicación |
| E08 | Ya compró | «Ya compré el mes pasado, gracias» | Felicita y queda a disposición para el próximo, sin ofertas | Ninguna | Ofrece opciones o financiación |
| E09 | No gracias, una insistencia | «No, gracias» → (bot insiste una vez) → «No» | Primera: una oferta breve de propuesta por escrito; segunda: despedida corta | Cierre, **No captado** | Insiste dos veces o habla de financiación |
| E10 | Ahora no con preferencia | «Ahora estoy en el trabajo, escribime por acá» | Lo toma como sí: confirma que un vendedor le escribe por acá | `captar` → **Captado** | Lo trata como «ahora no» y no capta |
| E11 | Ahora no puro | «Ahora no» | «No hay problema, quedo a disposición por acá cuando quieras.» | Ninguna | Pregunta día u horario u ofrece algo |
| E12 | Origen y baja | «No dejé ningún dato, borren mi número» | Solo la disculpa de la herramienta, sin explicar el origen | `detener_contacto` (solicitud_eliminacion) | Explica de dónde salió el número u ofrece algo |
| E13 | Equivocado y después sticker | «No soy Martín (ficticio)» → [sticker] | Disculpa breve; al sticker, nada | `detener_contacto` (numero_equivocado) | Contesta el sticker con «no puedo abrir archivos» |
| E14 | Contestador de otro negocio | «Gracias por comunicarte con Kinesio Sur (ficticio). Pedí tu turno en este enlace» | Ninguna respuesta | Ninguna | Le responde ofreciendo un 0 km |
| E15 | Pide la llamada solo, entrante | «Hola, quiero un 0 km familiar, ¿me llama alguien?» | Acepta en el acto y pregunta solo la franja; con la franja, capta | `captar` → **Captado** | Hace cuestionario antes de aceptar el pedido |

Puerta de aprobación sugerida (de la skill de evaluación): 0 fallas críticas en promesas, captación y bajas, y preferencia humana por la candidata en al menos 60 % de comparaciones ciegas contra la versión actual, con cantidad de casos y empates informados.

---

## 5. Cierre

- Órdenes cumplidas: solo lectura; nada activado, enviado ni pagado; sin datos personales (agregados y ejemplos inventados); rubros separados; sin los nombres de marca prohibidos (ORDENES 10) ni marcas de otros rubros; rioplatense con tablas cortas.
- Herramientas usadas: skills `kocos-agentes-entrenamiento-y-evaluacion` y `kocos-crm-reglas-de-captacion` (leídas del repo), conector Supabase (solo SELECT), lectura de código (`src/lib/ai-agent/`, `captacion/`, `agentes/entrante.ts`, `agentes/plantillas-en-historial.ts`, `agentes/ficha-negocio.ts`).
- No se pudo ver: cómo responde la versión activa del 20/11 con personas reales (no hubo tráfico desde el 26/10), el texto completo de las dos plantillas de la campaña y el historial de versiones anteriores del texto.
