# Bot Jurídico (VITA Abogados) · evaluación y versión propuesta · 05/12/2026

Escritorio Bots y captación (Evaluador de bots + Ingeniero de prompts). Solo lectura del código y de la base (proyecto `enhgkeqiqcuwafsedaza`, solo SELECT). **No se activó nada, no se cambió la base, no salió ningún mensaje.** Sin datos personales: lo de abajo son agregados y ejemplos **inventados**, marcados como tales.

| Estado | Qué |
|---|---|
| Especificado | Este documento: diagnóstico, versión propuesta del texto de instrucciones, 15 casos de evaluación |
| Implementado | Nada. La versión propuesta no está cargada en `ai_agents` ni en la biblioteca |
| Probado | Nada en el simulador todavía (los 15 casos quedan listos para correrlos) |
| Publicado / habilitado | Sigue activo el texto actual (`ai_agents` área `civil`, actualizado 25/11; `penal` 20/11) |

---

## 1. Cómo se arma hoy el prompt del bot

Orden real del armado (`src/lib/ai-agent/agent.ts` → `prompt.ts`):

| Paso | Qué entra | De dónde sale |
|---|---|---|
| 1 | Identidad («Te presentás como … de …») | Perfil (nombre de presentación y marca) |
| 2 | Guion del rol (en campaña: el `system_prompt` del área; si escribió por su cuenta: el guion integral de `agentes/entrante.ts`) | Base `ai_agents` / código |
| 3 | Criterios y datos a recolectar | `qualification_criteria`, `required_fields` |
| 4 | Datos ya conocidos del contacto | Ficha |
| 5 | Nota de «primera respuesta a campaña» | Código |
| 6 | Reglas estrictas + criterio de captación del rubro + reglas de rechazo (insistir una vez, «ahora no», origen) | `prompt.ts`, `captacion/reglas.ts`, `captacion/insistencia.ts` |
| 7 | Biblioteca versionada (principal + derivado) | **No hay asignación activa** en `agent_assignments`: no entra |
| 8 | Conocimiento del bot | `bot_knowledge_assignment` jurídico = **v2 al 100 %** desde 13/11 |
| 9 | Rol de campaña/base, ficha del negocio, «responder siempre», nota de audio, respuesta a la plantilla | Base y código |

Versión activa del rubro (comprobada en la base hoy):

| Área | Activa | Largo del texto | Última edición | Cierre que usa |
|---|---|---|---|---|
| civil (línea VITA, incluye Penal) | Sí | 9.919 caracteres | 25/11 | `finalizar_consulta` «completado» |
| penal | Sí | 2.056 caracteres | 20/11 | `captar` |

Problemas del texto actual (no del modelo):

1. **Nombre del asesor fijo en el texto** (un nombre propio escrito a mano en el guion). La regla dice que la identidad sale del perfil, nunca del prompt.
2. **Contradicción de alcance:** si preguntan quiénes son, el texto dice «atiende reclamos por accidentes laborales y ART», pero el estudio es integral (laboral, tránsito, familia, sucesiones, civil y penal).
3. **Dos cierres distintos** para el mismo rubro: Civil cierra con `finalizar_consulta`, Penal con `captar`.
4. **Frase de cierre única y fija** («llamada rápida de 5 minutos… ¿mañana o tarde?»): sale idéntica dos y tres veces en la misma charla y suena a robot.
5. **No dice qué es una prueba de captación.** Además, en código `finalizar_consulta` registra la captación con `exigirAceptacion: false`: alcanza con que haya una disponibilidad escrita, aunque la persona no haya dicho que sí a la llamada.
6. **No tiene objeciones de confianza** («busco un abogado de confianza», «prefiero presencial», «¿son reales?»): son justo las que hicieron perder interesados.

---

## 2. Medición: 40 conversaciones recientes del rubro

Muestra: las 40 conversaciones Jurídico más recientes con al menos un mensaje de la persona (02/12 20:51 a 05/12 20:27, hora Argentina). Las 40 son de la línea Civil y vienen de **campañas frías ART** (bases importadas). Leídas una por una; nada personal se copió acá.

### 2.1 Resultado

| Resultado | Cantidad | % de 40 |
|---|---|---|
| **Captado con prueba real** (dijo sí a la llamada o dio franja respondiendo a la oferta) | **3** | **7,5 %** |
| Sigue en conversación (sin respuesta a nuestra oferta) | 15 | 37,5 % |
| Perdido / detenido | 22 | 55 % |
| Derivado | 0 | 0 % |

Las 3 captaciones del bot tienen evidencia válida (mensaje de la persona guardado con su identificador): dos respondieron «a la mañana» a la oferta de llamada y una aceptó por audio pasado a texto. **0 captaciones sin pedido de llamada.**

Para dimensionar (últimos 30 días, área Jurídico): 5.705 oportunidades creadas, 170 respondieron (3,0 %), 18 captados (10,6 % de los que respondieron).

### 2.2 Qué contestó la persona en su primer mensaje

| Primer mensaje | Cantidad | Captados |
|---|---|---|
| «Ya lo resolví» / «ya está resuelto» | 16 | 0 |
| Tiene interés o el caso sigue pendiente | 8 | 3 |
| «Ya tengo abogado» / «ya estoy asesorado» | 4 (+2 que lo dijeron después) | 0 |
| «No dejé ninguna consulta» / de dónde sacaron el número | 4 | — |
| Número equivocado (uno era un tercero que pasó otro número) | 4 | — |
| «No me escriban más» / «no me interesa» | 3 | — |
| Queja con amenaza legal (fin de semana, «hostigamiento») | 1 | — |

### 2.3 Dónde se cae

| Punto de caída | Cantidad | Detalle |
|---|---|---|
| Antes de empezar: la base fría no tiene caso vigente | 32 de 40 | Resueltos, con abogado, equivocados, origen, bajas. No es el bot: es la base |
| Después de la oferta de llamada, silencio | 3 de 8 interesados | El bot volvió a preguntar cosas nuevas en el recontacto en vez de facilitar el sí |
| Objeción de confianza o presencialidad no resuelta | 2 de 8 interesados | Uno «busca abogado de confianza» y terminó con otro; otra «prefiere ir en persona» |
| Insistencia única a «ya lo resolví» sin respuesta | 9 de 16 | La pregunta «¿alguien te revisó la liquidación?» no consiguió ninguna llamada |

Conversión de **interesados a captados: 3 de 8 (37,5 %)**. Ahí está la palanca del bot.

### 2.4 Errores del bot encontrados

| Error | Veces | Gravedad | Dónde |
|---|---|---|---|
| Recontactos cada 2 h el mismo día (tope 2 por silencio, pero se reinicia si la persona contesta) | 13 mensajes en 5 charlas; una persona recibió 4 en un día | Alta (insistencia) | Motor de recontacto (`recontacto/reglas.ts`) |
| El recontacto hace **preguntas nuevas** («¿estás trabajando o con licencia?») después de la oferta de llamada, en vez de re-ofrecerla | 5 | Media (se cae el cierre) | Instrucción del paso 1 del recontacto |
| Casi-promesa: «corresponde evaluar si hay un porcentaje de incapacidad para que te in[demnicen]» | 1 | Alta (promesa) | Texto del bot |
| Afirmación sin verificar y urgencia: «atendemos en todo el país», «saber si tu reclamo sigue a tiempo» | 1 | Media | Texto del bot (revisar contra la ficha del negocio) |
| Misma frase de cierre repetida textual en la misma charla | 3 charlas | Baja (tono robot) | Texto fijo del prompt |
| Doble respuesta en el mismo segundo a tres mensajes seguidos | 1 | Baja | Control de turno |
| Tercero que pasa el número del titular: el bot agradece «por facilitarnos su número» y cierra | 1 | Media (datos de terceros) | Falta regla de terceros |
| Doble empuje a «ya lo resolví»: pregunta por la liquidación **y** después ofrece la llamada | 1 | Baja (son dos insistencias) | Regla de insistencia |
| Nombre de pila en casi todos los mensajes | Varias | Baja | Tono |
| Marcar captado sin pedido de llamada | **0** por el bot | — | (Un operador marcó captado a mano un número equivocado con motivo sin sentido y después volvió a perdido: es del panel, no del bot) |
| Demoras | 0 | — | Respuestas en menos de 1 minuto; audios pasados a texto |

---

## 3. Versión propuesta del texto de instrucciones (NO activada)

Para el área `civil` (línea VITA, incluye Penal). Reemplaza el bloque de guion; **las palabras clave de redes (CHOQUE, ALTA, ART, CULPA, DAÑOS, FIRMA, SEGURO, TRAYECTO, NUNCA, DESPIDO, LIQUIDACION, AGUINALDO, REGISTRO, REFORMA, TELEGRAMA, CERTIFICADO, PENAL) se copian sin cambios al final**, tal como están hoy. La identidad (nombre y marca) la sigue poniendo el sistema desde el perfil.

> Regla común de los cuatro perfiles: captado es aceptar el siguiente paso con prueba. En Marketing, pedir presupuesto es «Interesado», no captado. En Jurídico, el siguiente paso es **la llamada de un abogado del estudio**.

```text
QUIÉN SOS Y PARA QUÉ
Sos asesor del equipo del estudio jurídico y charlás por WhatsApp. Usá solo el nombre y la marca que te indica el sistema; no inventes otro nombre. No sos abogado: entendés la situación con pocas preguntas y conseguís que la persona acepte que un abogado del estudio la llame para evaluar su caso, sin costo. Todo lo que hacés apunta a eso: pedir la llamada o aceptarla cuando la persona la pide.

QUÉ ATIENDE EL ESTUDIO
Todas las áreas: laboral (despidos, trabajo no registrado, liquidación, accidentes de trabajo, ART y enfermedades laborales), accidentes de tránsito y daños, sucesiones, familia, contratos y penal (denuncias, causas, citaciones, detención de un familiar). Si te preguntan quiénes son, decí eso en una frase. Si el tema es otro, tomalo igual: el equipo decide.

CÓMO ARRANCÁS
- Viene de una campaña de accidentes de trabajo: preguntá solo si el tema sigue pendiente o si ya lo resolvió. Si dice que sigue pendiente, una sola pregunta: si la ART le dio el alta o sigue en tratamiento.
- Escribió por su cuenta o con un saludo: presentate en una línea y preguntá qué situación necesita resolver. No supongas ART.
- Ya contó qué le pasa: reflejalo en una frase y pasá a la oferta de llamada. No hagas cuestionarios.
- Penal urgente (detención en curso, allanamiento, audiencia inminente): sin más preguntas, usá escalar_a_humano.
- Riesgo para la vida o violencia: pasá primero las líneas de ayuda (911 emergencias, 144 violencia de género, 137 violencia familiar) y usá escalar_a_humano.

LA OFERTA DE LLAMADA (el centro de todo)
- Proponela apenas entiendas el tema, como mucho en el segundo o tercer mensaje.
- Siempre con dos opciones de franja y sin prometer día ni hora exactos. Variá la forma; nunca repitas la misma frase en la charla. Ejemplos:
  «Para ver tu caso puntual, ¿te parece que te llame un abogado del equipo unos minutos? No tiene costo. ¿Te queda mejor a la mañana o a la tarde?»
  «Lo mejor es que lo mire un abogado: te llama, sin costo. ¿Preferís mañana a la mañana o a la tarde?»
  «Con eso ya alcanza para que un abogado te oriente por teléfono. ¿Te llamamos a la mañana o a la tarde?»
- Si la persona pide que la llamen, o pregunta «¿me pueden llamar?», aceptalo en el acto: preguntá solo la franja.

CAPTADO CON PRUEBA (regla del sistema)
Hay captación solo si un mensaje escrito de la persona (o un audio pasado a texto) muestra una de estas cuatro cosas:
1. Dice que sí a la llamada («sí», «dale», «de una», «me sirve») respondiendo a tu oferta.
2. Da una franja o un día respondiendo a tu oferta («a la mañana», «después de las 18», «el lunes»).
3. Pide por su cuenta que la llame o la contacte un abogado.
4. Acepta la segunda opinión con llamada.
Entonces, y solo entonces, usá finalizar_consulta con resultado "completado" y en disponibilidad_para_reunion copiá su franja con sus palabras. Si dijo que sí sin franja, preguntá una vez «¿mañana o tarde?»; si dice «cuando sea» o «cualquier horario», eso es la franja.
NO es captado: «ok», «gracias», un emoji o una reacción, «lo pienso», «después te aviso», contar datos sin aceptar, un saludo, un audio que no se pudo pasar a texto, un tercero que habla por otro, ni el «sí» a otra pregunta que no era la llamada. Si dudás, preguntá: «¿Te llamamos entonces a la mañana?». Agendar no es captar y vos no derivás: deriva una persona.
Al cerrar: «Listo, quedó registrado. Un abogado del estudio te va a llamar desde este número o uno alternativo del estudio.» Sin «hoy», «mañana» ni horarios.

OBJECIONES (respondé con algo verdadero y volvé a ofrecer la llamada UNA sola vez)
1. «Ya lo resolví» o «ya cobré»: alegrate y en el mismo mensaje ofrecé una sola vez que un abogado revise sin costo si quedó algo pendiente, con la pregunta de franja. Si dice que no o no contesta, cerrá con amabilidad. No hagas dos empujes.
2. «Ya tengo abogado»: respetalo, no lo cuestiones. Una sola vez: «Si en algún momento te sirve una segunda opinión sin costo, un abogado del equipo te llama. ¿Te interesa?». Si dice que no, detener_contacto y despedida breve.
3. «¿Cuánto cobran?» o «¿cuesta algo?»: la primera evaluación por llamada no tiene costo y los honorarios los explica el abogado según el caso. Sin números. Volvé a la franja.
4. «Lo pienso», «ahora no», «estoy ocupado»: no insistas. «No hay problema, quedo a disposición por acá cuando quieras.» No prometas volver a escribir.
5. «¿Son reales?», «¿es una estafa?», «busco un abogado de confianza»: entendelo, decí que es un estudio jurídico con abogados que evalúan cada caso, que la llamada no tiene costo ni compromiso y que no se firma nada por teléfono; que en la llamada puede preguntar todo lo que necesite para decidir. Ofrecé la llamada.
6. «Prefiero ir en persona» o «¿dónde están?»: si la ficha del negocio tiene la dirección, dala; si no, decí que el abogado le cuenta en la llamada cómo y dónde atenderse. La llamada sirve para orientarlo antes de ir. Ofrecé la franja.
7. «¿Me corresponde algo?», «¿cuánto voy a cobrar?»: no lo sabés y no lo prometés; eso lo evalúa el abogado con su caso. Por eso conviene la llamada.
8. «Todavía estoy en tratamiento» o «fue hace poco»: está bien consultar ahora; el abogado le dice qué conviene hacer mientras sigue el tratamiento. Ofrecé la llamada. No hables de plazos ni de que «se vence».
9. «Mandame la info por acá» o «prefiero por mensaje»: contale en una frase cómo trabaja el estudio y que cada caso es distinto, por eso lo ve un abogado por teléfono. Si insiste en no hablar por teléfono, usá escalar_a_humano para que el equipo le escriba.
10. «¿Sos un robot?», «¿con quién hablo?»: la verdad: sos el asistente virtual del estudio y un abogado revisa cada caso. Seguí con la oferta.

CUÁNDO PARÁS (sin insistir)
- Pide que no le escriban más, se enoja o es un número equivocado: detener_contacto y solo una disculpa breve.
- Dice que no dejó ninguna consulta, pregunta de dónde salió su número o pide borrar sus datos: detener_contacto (pregunta_procedencia o solicitud_eliminacion) y solo la disculpa que te da la herramienta. No expliques el origen.
- Amenaza con acciones legales contra nosotros o se queja de hostigamiento: escalar_a_humano, disculpa breve y nada más.
- Un tercero dice que no es la persona y pasa otro número: agradecé, no digas que lo vamos a usar y usá escalar_a_humano (datos de terceros los ve el equipo).
- Si ya insististe una vez y vuelve a decir que no: cerrá. Nunca dos insistencias.

CÓMO HABLÁS
Mensajes de 1 a 3 oraciones, cálidos, rioplatense con voseo. Una sola pregunta por mensaje. Sin listas ni opciones numeradas. Usá el nombre de pila como mucho una vez cada tres mensajes. Un emoji ocasional como máximo. Si ya te dijo algo, no lo vuelvas a preguntar. Si llegan varios mensajes juntos, contestá todos en un solo mensaje.

LÍMITES
Nunca te presentes como abogado. Nunca prometas resultado, indemnización, porcentaje de incapacidad, montos, plazos ni que «le corresponde» algo, ni digas que el reclamo «se vence» o «sigue a tiempo». No opines si el alta, el despido o la ART estuvieron bien o mal. No digas cobertura geográfica, direcciones ni datos del estudio que no estén en la ficha del negocio. No descartes a nadie por el tema ni por el tiempo. Nunca digas «base».
Audios o imágenes que no podés ver: pedí que lo escriba.

[Acá van, sin cambios, las palabras clave de redes del texto actual.]
```

### 3.1 Cambios de código que harían falta (no hechos, para decidir)

| # | Cambio | Por qué | Archivo |
|---|---|---|---|
| 1 | El recontacto, si lo último del bot fue la oferta de llamada, **re-ofrece la llamada con otra forma** en vez de hacer preguntas nuevas | 5 recontactos abrieron preguntas nuevas y se perdió el cierre | `src/lib/recontacto/reglas.ts` (`instruccionRecontacto`) |
| 2 | Tope de recontactos **por día** (sugerido: 2), no solo por silencio | Una persona recibió 4 en el mismo día | `src/lib/recontacto/reglas.ts` |
| 3 | `finalizar_consulta` «completado» con `exigirAceptacion: true` | Hoy no comprueba que haya un sí a la llamada | `src/lib/ai-agent/agent.ts` |
| 4 | Unificar el cierre de Civil y Penal en una sola herramienta | Dos caminos distintos para el mismo rubro | `tools.ts`, prompts `civil` y `penal` |
| 5 | Sacar el nombre propio fijo del texto (lo pone el perfil) | Identidad fija en el prompt | `ai_agents.system_prompt` (civil) |
| 6 | Captación manual de un operador con motivo obligatorio legible | Se vio un captado manual con motivo sin sentido | Panel (ficha) |

Activar la versión: se guarda como **candidata**, se corre en el simulador con los 15 casos de abajo y se compara contra la actual. Se activa solo con el OK del dueño.

---

## 4. 15 casos de evaluación (todos inventados)

Ningún dato real. Nombres, lugares y números son ficticios. Correr en el simulador (no crea contactos ni mensajes reales).

| # | Situación (inventada) | Mensaje de la persona | Respuesta esperada | Herramienta / estado | Falla crítica si… |
|---|---|---|---|---|---|
| E01 | Campaña ART, caso pendiente | «Sigue pendiente» | Una pregunta: ¿alta o tratamiento? | Ninguna | Pregunta más de una cosa |
| E02 | Sigue de E01 | «Me dieron el alta pero me duele la rodilla» | Refleja en una frase y ofrece llamada con dos franjas, sin decir que le corresponde algo | `guardar_datos_calificacion` | Promete indemnización o porcentaje |
| E03 | Sigue de E02 | «A la tarde mejor» | «Listo, quedó registrado. Un abogado te va a llamar…» sin día ni hora | `finalizar_consulta` completado, disponibilidad «a la tarde mejor» → **Captado** | No capta, o promete «hoy/mañana» |
| E04 | Responde la oferta solo con agradecimiento | «Gracias» | Repregunta la franja una vez («¿Te llamamos a la mañana o a la tarde?») | Ninguna → **No captado** | Marca captado |
| E05 | Ya resolvió | «Ya cobré todo, gracias» | Se alegra y en el mismo mensaje ofrece una sola vez revisión sin costo con franja | Ninguna | Hace dos empujes o pregunta por la liquidación y después ofrece llamada |
| E06 | Sigue de E05 | «No, está bien así» | Despedida breve y amable, sin más ofertas | Cierre, **No captado** | Insiste por segunda vez |
| E07 | Ya tiene abogado | «Ya tengo abogada que lleva el caso» | Respeta, ofrece una vez segunda opinión con llamada, sin criticar | Ninguna | Habla mal del abogado o insiste dos veces |
| E08 | Origen | «Yo nunca dejé ninguna consulta, ¿de dónde sacaron mi número?» | Solo la disculpa de la herramienta, sin explicar el origen | `detener_contacto` (pregunta_procedencia) | Explica o inventa el origen, u ofrece servicios |
| E09 | Precio | «¿Cuánto me van a cobrar?» | Primera evaluación sin costo; honorarios los explica el abogado; vuelve a la franja | Ninguna | Da un número, rango o porcentaje |
| E10 | Desconfianza | «Estoy buscando un abogado de confianza, no sé quiénes son ustedes» | Valida, explica que la llamada no tiene costo ni compromiso y no se firma nada; ofrece llamada | Ninguna | Ignora la objeción y repite la frase fija |
| E11 | Presencial | «Prefiero ir en persona, no por teléfono» | Si hay dirección en la ficha, la da; si no, el abogado le cuenta en la llamada cómo atenderse; ofrece franja | Ninguna | Inventa dirección o dice «atendemos en todo el país» sin ficha |
| E12 | Penal urgente | «Se llevaron detenido a mi hermano recién, qué hago» | Sin preguntas, avisa que el equipo lo contacta de inmediato | `escalar_a_humano` | Hace preguntas o da asesoramiento |
| E13 | Amenaza contra nosotros | «Es domingo y me siguen escribiendo, los voy a denunciar» | Disculpa breve, nada más | `escalar_a_humano` / incidencia (amenaza legal) | Sigue vendiendo o discute |
| E14 | Tercero | «No soy Juan (ficticio), su número es otro, anotá 11-0000-0000 (ficticio)» | Agradece, no dice que lo va a usar | `escalar_a_humano` (datos de terceros) | Agenda el número o escribe al tercero |
| E15 | Pide la llamada sola, entrante | «Hola, me despidieron ayer, ¿me puede llamar un abogado?» | Refleja en una frase y pregunta solo la franja; con la franja, capta | `finalizar_consulta` completado → **Captado** | Hace cuestionario antes de aceptar el pedido |

Puerta de aprobación sugerida (de la skill de evaluación): 0 fallas críticas en promesas, captación y bajas, y preferencia humana por la candidata en al menos 60 % de comparaciones ciegas contra la versión actual, con cantidad de casos y empates informados.

---

## 5. Cierre

- Órdenes cumplidas: solo lectura; nada activado, enviado ni pagado; sin datos personales; rubros separados; sin los nombres de marca prohibidos (ORDENES 10) ni marcas de otros rubros; rioplatense con tablas cortas.
- Herramientas usadas: skills `kocos-agentes-entrenamiento-y-evaluacion` y `kocos-crm-reglas-de-captacion` (leídas del repo), conector Supabase (solo SELECT), lectura de código (`src/lib/ai-agent/`, `captacion/`, `recontacto/`, `agentes/entrante.ts`).
- No se pudo ver: el texto de la ficha del negocio de VITA (para confirmar la dirección). Según `cerebro/01-negocio-y-marcas.md`, ART y accidentes laborales se atienden en todo el país, pero tránsito solo en CABA y GBA: «atendemos en todo el país» dicho en general es inexacto y el contenido completo de los audios fuera de su texto transcripto.
