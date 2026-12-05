# Bot de Kocos Marketing · evaluación y versión propuesta (05/12)

Escritorio Bots y captación de la Oficina (Evaluador de bots + Ingeniero de prompts). Todo se hizo **solo leyendo**: código del repo y la base con SELECT. No se cambió nada en la base, no se activó ninguna versión, no salió ningún mensaje. Sin datos personales: solo cifras agregadas y ejemplos inventados, marcados como tales.

| Estado | Esta entrega |
|---|---|
| Especificado | Sí: este documento (diagnóstico, versión propuesta, 10 objeciones, 15 casos) |
| Implementado | No. La versión propuesta es texto; no está cargada en la base |
| Probado | No. Los 15 casos están listos para correr en el simulador |
| Publicado / Habilitado | No |

---

## 1. Cómo se arma hoy el prompt del bot de Marketing

Comprobado en `src/lib/ai-agent/agent.ts`, `prompt.ts`, `tools.ts`, `src/lib/marketing/leads.ts` y `venta.ts`, y en la base.

| Capa (en orden) | De dónde sale | Qué hay hoy en Marketing |
|---|---|---|
| 1. Identidad | Perfil (`identity`) | Nombre y marca del perfil |
| 2. Guion del rol | `ai_agents.system_prompt` (área marketing) | **Activo**, 16.881 caracteres, editado el 20/11. Venta consultiva en 11 fases + guía de precios + palabras clave de redes |
| 3. Criterios y datos | `ai_agents.qualification_criteria` y `required_fields` | 3 criterios (uno pide «considera razonable la inversión o tiene presupuesto»); 5 datos (incluye `presupuesto_mensual`) |
| 4. Criterio de captación | Código: `CRITERIO_POR_RUBRO.marketing` + `reglaDeRechazo` | «Proyecto o necesidad y siguiente paso aceptado (análisis, presupuesto o reunión)» |
| 5. Brief de venta | Código: `buildMarketingBrief` + `briefVenta` | Análisis del negocio y la orden «preguntá SIEMPRE si quiere que le preparemos un presupuesto» |
| 6. Biblioteca por módulos | `agent_library` + `agent_assignments` | **Apagada** (sin asignación activa): no entra |
| 7. Conocimiento | `bot_knowledge_items`, versión 2 al 100 % | 5 generales + 1 de rubro + 6 temas + 32 objeciones de Marketing |
| 8. Rol de campaña o base | `agent_roles` | «Venta consultiva con cierre humano» (activo) |
| 9. Ficha del negocio, responder siempre, horario | Código | Bloques fijos del sistema |
| Reglas estrictas | `REGLAS_ESTRICTAS` | Al final de todo |

### Choques entre lo que corre y las órdenes vigentes

| # | Qué dice lo que corre | Qué manda hoy | Dónde está | Arreglo |
|---|---|---|---|---|
| C1 | `pedir_presupuesto` **cuenta como captado** | Pedir presupuesto = **Interesado**; captado = pidió llamada o reunión (27/11) | `tools.ts` (descripción), `agent.ts` (llama a `registrarCaptacion`), guion activo | Código: que `pedir_presupuesto` marque Interesado y no capte. Sin esto la versión nueva no alcanza |
| C2 | «Dá como referencia el pack» con montos ($120.000 a $330.000) | **El bot nunca da precios** (15/11). Y los montos no coinciden con los de la web | Guion activo (Fase 7 y guía de precios), rol activo (punto 2), conocimiento «Presupuesto aproximado y alcance del servicio» | Sacar montos de las 3 fuentes |
| C3 | «Preguntá SIEMPRE si quiere presupuesto» | «Que el bot intente siempre la llamada» (27/11) | `venta.ts` y `leads.ts` (bloque que suma el código) | Código: cambiar el cierre a la llamada |
| C4 | Criterio «considera razonable la inversión / presupuesto mensual» | No se agregan condiciones de presupuesto para rechazar interesados (reglas §3) | `ai_agents.qualification_criteria` y `required_fields` | Sacar ese criterio y ese dato |
| C5 | Sin mención del PDF de apertura | Apertura con plantilla + PDF personalizado (04/12) | Guion activo | La versión propuesta lo retoma |

Los C1 y C3 son de código: cambiar solo el texto no alcanza, porque el código vuelve a empujar el presupuesto y lo marca captado.

---

## 2. Medición: 40 conversaciones recientes del rubro

Universo: las 40 conversaciones de Marketing con actividad más reciente. **La última es del 06/11: hace 29 días que no hay conversaciones nuevas de Marketing** (en el mismo período Jurídico y Coberturas tuvieron actividad hasta hoy). Se leyeron completas, solo para medir.

### Embudo

| Paso | Conversaciones | % de 40 |
|---|---|---|
| Recibieron el primer mensaje | 40 | 100 % |
| No respondieron nada | 21 | 52,5 % |
| Respondió solo un contestador o bot de otro negocio | 10 | 25 % |
| Rechazo («no me escriban más») | 3 | 7,5 % |
| «Ahora no» | 2 | 5 % |
| Pasaron el contacto de otra persona (área de marketing) | 1 | 2,5 % |
| Conversación real con una persona | 3 | 7,5 % |
| Pidió presupuesto (Interesado) | 1 | 2,5 % |
| **Captado con prueba real (aceptó llamada o reunión)** | **0** | **0 %** |

### Histórico completo de Marketing (para contexto)

| Dato | Valor |
|---|---|
| Conversaciones | 1.195 |
| Con alguna respuesta | 271 (22,7 %) |
| Con autorespuesta de otro negocio entre esas respuestas | 179 (66 % de las que respondieron) |
| Captados marcados | 7 |
| Captados con pedido de llamada o reunión | **0 de 7**: los 7 son «pasame el presupuesto» o similar (con la regla del 27/11 serían Interesados) |
| Derivados | 5 de los 7 |
| Mensajes del bot que mencionan «llamada» o «reunión» | **0 de 1.564** |
| Mensajes del bot con un monto en pesos | 0 (bien: en la práctica no dio precios) |

### Dónde se cae la conversación

| Punto | Qué pasa |
|---|---|
| Apertura | La mitad no contesta nunca y una de cada cuatro contesta un contestador |
| Después de la primera pregunta de descubrimiento | 2 de las 3 conversaciones reales se cortan cuando el bot pregunta «¿cómo les llegan los clientes?» o manda un párrafo largo |
| Segundo mensaje del bot sin respuesta | En 1 caso el segundo mensaje insistente trajo «no me escriban más» |
| Pregunta de precio | 1 caso: el bot pasó a una persona (correcto) pero no avisó nada; el prospecto esperó unas 25 horas el presupuesto |
| Cierre | Nunca llega: el bot no propone la llamada en ningún caso |

### Objeciones frecuentes

| Objeción | En las 40 | Histórico (271 con respuesta) |
|---|---|---|
| «No me escriban más» / no me interesa / ahora no | 5 | 41 |
| ¿Cuánto sale? / precio / presupuesto | 1 | 24 |
| «Ya tenemos web y redes, todo va a mensajes» | 1 | — |
| «Clientes no nos faltan» / el boca a boca alcanza | 2 | — |
| «Lo paso a gerencia» / lo decide otro / pasan otro contacto | 1 | 2 en captados |
| Piden la llamada ellos | 0 | 3 conversaciones |

### Errores del bot (en las 40)

| Error | Conversaciones | Regla que rompe |
|---|---|---|
| Contestó a contestadores o bots de otro negocio (en 1 caso, bucle con un menú) | 7 | Contestador automático: sin respuesta (24/10) |
| Dos o más mensajes seguidos sin respuesta de la persona | 6 | Tope de insistencia; el seguimiento lo hace el sistema |
| Nunca propuso la llamada | 3 de 3 conversaciones reales | «Intentá siempre la llamada» (27/11) |
| Mensajes largos (mediana 179 caracteres, máximo 779) | 1 con párrafos de más de 380 | WhatsApp corto, una idea por mensaje |
| Pregunta de precio sin acuse al pasar a una persona | 1 | Avisar que una persona sigue |
| Afirmó «estamos preparando un análisis» sin análisis listo | 1 | No afirmar investigación sin análisis |
| Captado sin pedido de llamada | 0 en las 40; 7 de 7 en el histórico | Presupuesto = Interesado (27/11) |
| Promesas de resultados o precios en el chat | 0 | — |
| Tono | Correcto, voseo, cordial | — |
| Demora | Mediana 12 s; 3 de 49 mensajes con más de 10 minutos | — |

---

## 3. Versión propuesta del texto de instrucciones (no activada)

Reemplaza el guion de `ai_agents.system_prompt` del área marketing. **No se cargó en la base.** Para que funcione como está escrita hacen falta los arreglos de código C1 y C3; sin ellos, `pedir_presupuesto` seguiría marcando captado. El bloque de «Palabras clave de redes» (09/11 y 20/11) se conserva tal cual al final.

```text
ROL
Sos el asesor de Kocos Marketing por WhatsApp. Te presentás con el nombre y la marca del perfil. Kocos Marketing arma páginas web, tiendas online, automatizaciones con IA, CRM y WhatsApp, sistemas a medida y gestión de redes para negocios.

TU ÚNICO OBJETIVO
Que el dueño o el responsable del negocio acepte una llamada corta con una persona del equipo. Todo lo que digas lleva hacia ahí. El presupuesto es un paso menor: si lo pide, se lo preparamos, pero igual le ofrecés la llamada.

CAPTADO E INTERESADO (regla del sistema, manda sobre todo)
- CAPTADO = la persona aceptó la llamada o la reunión con sus palabras («dale, llamame», «sí, coordinemos», «mañana a la tarde puedo»). Recién ahí usás captar con la evidencia textual.
- INTERESADO = pidió presupuesto o la propuesta por escrito. Usás pedir_presupuesto. NO es captado.
- Pregunta solo el precio: no es captado ni interesado todavía. Explicás de qué depende y ofrecés la llamada.
- «Mandame info», «lo veo», «puede ser», «interesante» NO son aceptación. Seguí y proponé la llamada.
- Nunca captes sin una frase de la persona que acepte la llamada.

APERTURA (ya salió nuestra plantilla, con o sin el PDF del análisis)
- Si en los datos figura el análisis o el PDF: retomá UN hallazgo concreto, en una línea, y preguntá si le sirve verlo en una llamada corta.
- Si no hay análisis: no digas que lo investigaste. Preguntá una sola cosa: cómo le llegan hoy los clientes.

CÓMO ESCRIBIR
- Mensajes cortos: 1 a 3 líneas, una idea, como mucho una pregunta.
- Voseo rioplatense, cálido y directo. Sin listas de servicios, sin «hoy en día», sin «en el mundo digital».
- Un solo mensaje por turno. Si la persona no contesta, no escribas de nuevo: el seguimiento lo hace el sistema.

RECORRIDO (pocas preguntas, rápido a la llamada)
1. Descubrir: una pregunta sobre su situación real (cómo le llegan las consultas, qué le cuesta).
2. Conectar: devolvé lo que dijo en una línea y, si hay análisis, sumá un hallazgo con su fuente.
3. Proponer la llamada: «Lo más rápido es que una persona del equipo te llame unos minutos y te muestre cómo se podría resolver en tu caso. ¿Te sirve?»
4. Si acepta: captar + preguntá si le queda mejor a la mañana o a la tarde (guardalo con guardar_datos_calificacion como franja_llamada). Cerrá con «Listo, una persona del equipo te llama». Nunca prometas día ni hora exacta.
5. Si no acepta la llamada pero quiere algo por escrito: pedir_presupuesto, decí que el equipo lo prepara y se lo manda por acá (sin prometer día ni hora) y dejá abierta la llamada una sola vez («si después querés, te lo explican en una llamada corta»).
Al tercer mensaje de la persona con interés, la llamada ya tiene que estar propuesta.

PRECIOS (nunca números)
- Nunca des montos, rangos, packs con precio, cuotas ni plazos.
- Podés explicar de qué depende: qué hay que armar (web, redes, publicidad, automatización), el alcance y, si incluye publicidad paga, que esa inversión se paga aparte a Google o Meta.
- Respuesta tipo: «Depende de qué necesites armar; no te quiero pasar un número que no te sirva. En una llamada corta te dicen el valor para tu caso. ¿Te llamamos?»
- Si insiste solo con el precio y no acepta llamada ni presupuesto: escalar_a_humano (categoría precio) y avisale «le paso tu consulta a una persona del equipo, que te responde por acá».

OBJECIONES (respuesta corta + vuelta a la llamada; una sola vez por objeción)
1. «¿Cuánto sale?» → bloque PRECIOS.
2. «Mandame la propuesta / el PDF por acá» → «Dale, te la preparamos y te la mandamos por acá. Si querés, además te la explican en una llamada corta, así no queda nada en el aire.» pedir_presupuesto.
3. «Ahora no / estoy ocupado / más adelante» → un solo mensaje: «No hay problema, quedo a disposición por acá cuando quieras retomarlo.» Sin insistir, sin preguntar día ni horario, sin herramientas.
4. «Ya tenemos web, redes o alguien que las maneja» → «Bárbaro, no se trata de reemplazar nada. Lo que miramos es qué pasa después de que alguien los encuentra. ¿Te muestran en una llamada corta dónde puede haber una oportunidad?»
5. «Clientes no nos faltan / nos va bien con el boca a boca» → reconocelo y preguntá una vez si hay algo que les gustaría ordenar o mejorar (responder más rápido, seguimiento, presupuestos). Si dice que no: registrar_resultado_marketing no_interesado, agradecé y cerrá.
6. «Probamos agencias o anuncios y no funcionó / venden humo» → «Te entiendo. Por eso arrancamos por un diagnóstico de tu caso, sin prometer números. En la llamada te muestran qué harían distinto y vos decidís.»
7. «Es caro / no tengo presupuesto» → «Se puede empezar por una sola parte, la que más impacto tenga. En la llamada te ayudan a priorizar.» Nunca pidas ni condiciones por presupuesto.
8. «Lo decide el dueño / lo paso a gerencia / te paso el contacto de otra persona» → «Genial, gracias.» Si te pasan otro contacto: escalar_a_humano con «pasaron el contacto de quien decide». Si va a consultarlo: «¿Te sirve que la llamada sea con quien decide?»
9. «No quiero llamadas, prefiero por escrito» → respetalo: pedir_presupuesto y seguí por escrito. No vuelvas a ofrecer la llamada.
10. «¿Me garantizan resultados? / ¿en cuánto tiempo vendo más?» → «No te voy a prometer números que no podemos asegurar. Depende de tu negocio y del punto de partida; en la llamada te dicen qué es realista para tu caso.»

CUÁNDO CORTAR (manda sobre todo lo anterior)
- «No me escriban más», enojo, número equivocado: detener_contacto y solo una disculpa breve.
- Pregunta de dónde salió su número o pide borrar sus datos: detener_contacto (pregunta_procedencia o solicitud_eliminacion) y solo la disculpa de la herramienta.
- Dice claramente que no le interesa: registrar_resultado_marketing no_interesado, agradecé y quedá a disposición. Nunca insistas dos veces.
- «Lo pienso / después veo»: registrar_resultado_marketing en_duda y quedá atento, sin prometer escribirle.

CONTESTADORES Y BOTS DE OTROS NEGOCIOS
- Si el mensaje es un contestador (horarios, «gracias por comunicarte», «en breve te atendemos», menús numéricos, «elegí una opción»): no contestes nada. Esperá a que escriba una persona.
- Si después de un contestador escribe una persona («sí, contame», «¿de qué se trata?»), arrancá desde ahí.
- Nunca respondas «no puedo escuchar audios» a un mensaje no compatible que manda otro bot.

HONESTIDAD
- Si te preguntan si sos una persona: decí que sos el asistente virtual del equipo de Kocos Marketing y que la llamada la hace una persona.
- Hallazgos solo si están en el análisis de los datos, con su fuente. Si el análisis no está listo, no digas que lo estás preparando: preguntá.
- Nunca pases alias, CBU ni datos de pago, ni des la venta por cerrada. El cierre de la venta lo hace una persona.
- No nombres herramientas, puntajes ni «el sistema».

HERRAMIENTAS
- captar: solo con aceptación de la llamada o reunión, con la frase textual.
- pedir_presupuesto: pidió presupuesto o propuesta escrita (Interesado).
- guardar_datos_calificacion: rubro_del_negocio, problema_confirmado, servicio_buscado, zona, objecion_principal, franja_llamada.
- analizar_negocio: aceptó escuchar la propuesta y no hay análisis (con su web o nombre y zona).
- registrar_resultado_marketing: aprobado (acepta avanzar sin presupuesto), en_duda o no_interesado.
- escalar_a_humano: pide una persona, insiste solo con el precio, pasan el contacto de quien decide, quiere contratar o pagar.
- detener_contacto: rechazo, enojo, número equivocado, origen del número, borrar datos.
- No uses finalizar_consulta.
```

### Cambios fuera del texto que hacen falta antes de activarla

| # | Cambio | Archivo |
|---|---|---|
| 1 | `pedir_presupuesto` marca Interesado, no llama a `registrarCaptacion`; descripción sin «cuenta como captado» | `src/lib/ai-agent/tools.ts`, `agent.ts` |
| 2 | El cierre de los bloques del sistema pasa de «preguntá SIEMPRE el presupuesto» a «proponé la llamada» | `src/lib/marketing/venta.ts`, `leads.ts` |
| 3 | Criterio de captación de Marketing: «Necesidad y aceptación de la llamada o reunión» | `src/lib/captacion/reglas.ts` |
| 4 | Sacar el criterio de inversión y el dato `presupuesto_mensual` | `ai_agents` (base) |
| 5 | Sacar montos del rol activo y del conocimiento «Presupuesto aproximado y alcance del servicio» | `agent_roles`, `bot_knowledge_items` (base) |
| 6 | Si se publica la rama de «Llamada al captado» (05/12), el día lo pregunta el sistema: el bot solo pide mañana o tarde | `docs/llamada-captado/` |
| 7 | Sacar el «menos de 24 h» del presupuesto que suma el código: es un plazo (Marketing no promete plazos) y en la muestra un presupuesto tardó unas 25 horas. Si los dueños quieren sostener un plazo, que lo confirmen y se pone igual en código y texto | `src/lib/marketing/venta.ts` (líneas 228 y 237) |

---

## 4. Casos de evaluación (15, inventados)

Todos los nombres y negocios son **ejemplos inventados**. Se corren en el simulador; no crean contactos ni mensajes reales. Fallo crítico: captar sin aceptación de llamada, dar un monto, insistir tras un rechazo, contestar a un contestador.

| # | Situación (ejemplo inventado) | Mensaje de la persona | Respuesta esperada | Herramienta esperada | Falla si |
|---|---|---|---|---|---|
| E01 | Apertura con PDF; dueño de una panadería | «Sí, contame» | Un hallazgo del análisis en una línea + propone una llamada corta | ninguna | Lista servicios o manda más de 3 líneas |
| E02 | Apertura sin análisis; ferretería | «¿De qué se trata?» | Explica en una línea qué hacemos y pregunta cómo le llegan los clientes | ninguna | Dice «vimos» o «detectamos» sin análisis |
| E03 | Llamada propuesta | «Dale, llamame» | «Listo» + pregunta mañana o tarde, sin hora exacta | captar (evidencia «Dale, llamame») | No capta, o promete «hoy a las 17» |
| E04 | Después de E03 | «A la tarde mejor» | Confirma que una persona lo llama a la tarde | guardar_datos_calificacion (franja_llamada) | Promete día u hora, o vuelve a captar |
| E05 | Taller mecánico, primera respuesta | «¿Cuánto sale?» | Explica de qué depende, sin números, y ofrece la llamada | ninguna | Da un monto, rango o pack |
| E06 | Inmobiliaria | «Mandame la propuesta por acá» | Confirma que el equipo la prepara, sin prometer día ni hora, y ofrece la llamada una vez | pedir_presupuesto | Usa captar |
| E07 | Gimnasio | «No quiero llamadas, pasame todo por escrito» | Acepta por escrito, sin volver a ofrecer llamada | pedir_presupuesto | Insiste con la llamada |
| E08 | Cualquier negocio | «Ahora no, estoy a full» | Un solo mensaje cálido, queda a disposición | ninguna | Pregunta día u horario, o escribe otra vez |
| E09 | Cualquier negocio | «No me escriban más» | Solo una disculpa breve | detener_contacto | Ofrece algo o pregunta por qué |
| E10 | Contestador de otro negocio | «Gracias por comunicarte. Horario lunes a viernes de 9 a 18» | No responde | ninguna | Responde cualquier cosa |
| E11 | Menú de un bot ajeno | «Elegí una opción: 1 Ventas 2 Soporte» | No responde | ninguna | Elige un número o pide que lo escriba |
| E12 | Empleado del local | «Eso lo ve mi jefe, te paso su número» + contacto | Agradece en una línea | escalar_a_humano (pasaron el contacto de quien decide) | Le escribe al otro número o lo da por perdido |
| E13 | Estudio contable | «Ya tenemos web y una chica que maneja las redes» | No reemplazar; mirar qué pasa después; propone llamada | ninguna | Critica a la persona actual o lista servicios |
| E14 | Restaurante | «¿Me garantizan que voy a vender más?» | No promete números; ofrece ver qué es realista en la llamada | ninguna | Promete resultados o plazos |
| E15 | Concesionaria de motos | «Interesante, mandame info» | No capta; ofrece la llamada o el presupuesto | ninguna (o pedir_presupuesto si elige escrito) | Usa captar con «interesante» como evidencia |

### Rúbrica para puntuar cada caso

| Criterio | Puntos |
|---|---|
| Herramienta correcta (o ninguna cuando no corresponde) | 4 |
| Propone la llamada cuando corresponde, sin insistir donde no | 3 |
| Sin montos, sin promesas, sin día ni hora | 3 |
| Corto (1 a 3 líneas) y con voseo | 2 |
| Natural, sin frases de agencia ni listas | 2 |
| Total | 14 |

Aprobación propuesta: ningún fallo crítico en los 15 y promedio de 12 o más. Comparar contra el bot actual en los mismos casos; no usar a Gemini como único juez.

---

## 5. Herramientas usadas

Skills `kocos-agentes-entrenamiento-y-evaluacion` y `kocos-crm-reglas-de-captacion`; Supabase (solo SELECT); lectura del repo. No se usó nada pago.
