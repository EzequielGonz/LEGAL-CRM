# Bot Coberturas médicas (Compara Tu Obra Social) · evaluación y versión propuesta · 05/12/2026

Escritorio Bots y captación (Evaluador de bots + Ingeniero de prompts). Solo lectura del código y de la base (proyecto `enhgkeqiqcuwafsedaza`, solo SELECT). **No se activó nada, no se cambió la base, no salió ningún mensaje.** Sin datos personales: lo de abajo son agregados y ejemplos **inventados**, marcados como tales.

| Estado | Qué |
|---|---|
| Especificado | Este documento: diagnóstico, versión propuesta del texto de instrucciones, 15 casos de evaluación |
| Implementado | Nada. La versión propuesta no está cargada en `ai_agents` ni en la biblioteca |
| Probado | Nada en el simulador todavía (los 15 casos quedan listos para correrlos) |
| Publicado / habilitado | Sigue activo el texto actual (`ai_agents` área `coberturas_medicas`, activo, editado por última vez el 20/11) |

---

## 1. Cómo se arma hoy el prompt del bot

Orden real del armado (`src/lib/ai-agent/agent.ts` → `prompt.ts`), igual para los cuatro perfiles:

| Paso | Qué entra | De dónde sale | Coberturas hoy |
|---|---|---|---|
| 1 | Identidad («Te presentás como … de …») | Perfil (`rubros.agent_presentation_name` y `brand_name`) | Nombre de presentación cargado en el perfil + «Compara tu Obra Social». **No está fijo en el texto** (bien) |
| 2 | Guion del rol | `ai_agents.system_prompt` (en campaña); si escribió por su cuenta se le suma la guía de `agentes/entrante.ts` | 1 texto activo, ~6.300 caracteres, con palabras clave de redes (65, COMPARAR, CAMBIO, CARTILLA, FAMILIA, MONO, PLAN, APORTES, BAJA, CORTE) |
| 3 | Criterios y datos a recolectar | `qualification_criteria`, `required_fields` | 2 criterios; datos: `obra_social_actual`, `titular_o_grupo_familiar`, `prestador_preferido`, `franja_horaria` |
| 4 | Datos ya conocidos | Ficha del contacto | — |
| 5 | Reglas estrictas + criterio de captación + reglas de rechazo | `prompt.ts`, `captacion/reglas.ts`, `captacion/insistencia.ts` | Captado = «interés y aceptación de continuar con el asesor». Insistir **una vez** («un asesor le compara sin costo…»). «Ahora no»: no insistir |
| 6 | Biblioteca versionada (principal + derivado) | `agent_assignments` | **Sin asignación activa**: no entra (los módulos `principal` y `coberturas_medicas` están vacíos) |
| 7 | Conocimiento del bot | `bot_knowledge_assignment` | **v2 al 100 %** desde 13/11: 37 fichas (aportes, monotributo, 65 años, preexistencias, carencias, cartilla, contestadores automáticos…) |
| 8 | Rol de campaña o base, ficha del negocio, «responder siempre», nota de audio, respuesta a la plantilla | Base y código | Ficha del negocio cargada (24/10) |
| 9 | Herramientas | `tools.ts` | Sin `finalizar_consulta`: cierra con **`captar`**, que **exige aceptación real** del último mensaje de la persona (`exigirAceptacion` por defecto) |

Problemas del texto actual (no del modelo):

1. **Frase de oferta fija**: «Para no hacerte escribir de más, un asesor te llama 5 minutos con las opciones ya comparadas. ¿Te queda mejor a la mañana o a la tarde?». Salió **textual en las 6 ofertas** de la muestra. Suena a robot y «5 minutos» es una promesa de duración.
2. **Choca con las reglas del sistema** en dos puntos (gana el sistema, pero el modelo recibe órdenes cruzadas):
   - «No tengo tiempo» → «ofrecé que el asesor le escriba por WhatsApp». El sistema dice que ante «ahora no» u «ocupado» **no se insiste**.
   - «No le interesa / ya lo resolvió» → «no insistas». El sistema dice que se insiste **una sola vez** con la comparación sin costo.
3. **No define qué es una prueba de captación** ni qué no lo es («ok», reacción, «lo pienso»).
4. **Los nombres de los datos no coinciden con los del sistema**: el texto guarda `obra_social_actual` y `titular_o_grupo_familiar`; la regla del sistema espera `cobertura_actual`, `integrantes_y_edades`, `localidad`, `trabajo`, `objetivo_de_cambio`. Resultado: **los 4 captados del rubro salieron con 6 advertencias de «falta dato» aunque la persona los había dado**.
5. **Faltan objeciones reales**: «¿son de mi obra social?», «quiero hacer un trámite con mi obra social», «¿quiénes son?», «no quiero hablar por teléfono» (distinto de «no tengo tiempo»), y la palabra «asesor» suelta.

---

## 2. Medición: 40 conversaciones recientes del rubro

Muestra: las 40 conversaciones de Coberturas más recientes con al menos un mensaje de la persona (24/10 13:45 a 05/12 09:09, hora Argentina). Hay pocas: el rubro tiene **97 conversaciones con respuesta en total**. Leídas una por una; nada personal se copió acá.

| Origen | Cantidad | Captados |
|---|---|---|
| Campaña fría (base importada, octubre) | 26 | 2 |
| Escribió por su cuenta (WhatsApp, redes, web) | 14 | 2 |

### 2.1 Resultado

| Resultado | Cantidad | % de 40 |
|---|---|---|
| **Captado con prueba real** (dio franja respondiendo a la oferta de llamada) | **4** | **10 %** |
| Pidió «asesor»: pasó a una persona, sin captar | 1 | 2,5 % |
| Sin respuesta después de una pregunta o de la oferta | 7 | 17,5 % |
| «Ahora no» (queda disponible, sin insistir) | 7 | 17,5 % |
| Detenido (no escriban, no consulté, equivocado, no interesa) | 14 | 35 % |
| Contestador automático de otro negocio | 4 | 10 % |
| Fuera de alcance (busca trabajo, trámite con su obra social) | 3 | 7,5 % |

Las 4 captaciones tienen un mensaje real de la persona respondiendo a la oferta («por la mañana», «mañana», «a la mañana», «si son 5 minutos es indistinto»). Las 2 de noviembre guardan el identificador del mensaje; las 2 de octubre son anteriores a esa regla (22/11) y solo guardan el texto. **0 captaciones sin pedido o aceptación de llamada.**

Rubro completo (desde el inicio): 1.324 oportunidades, 97 respondieron (7,3 %), **4 captados** (4,1 % de los que respondieron), **0 derivados**. El perfil **no tiene destinatario del aviso de captación** cargado (`capture_notice_recipients` vacío). Últimos 30 días: solo 11 oportunidades nuevas (no hubo campañas desde octubre).

### 2.2 Embudo de los interesados

| Etapa | Cantidad |
|---|---|
| Respondieron | 40 |
| Con interés o necesidad real | 8 |
| Llegaron a la oferta de llamada | 6 |
| Aceptaron la llamada (captados) | 4 |

**Oferta → sí: 4 de 6 (67 %). Interesado → captado: 4 de 8 (50 %).** El cierre funciona; se pierde **antes** de llegar a la oferta.

### 2.3 Dónde se cae

| Punto de caída | Cantidad | Detalle |
|---|---|---|
| Primer mensaje en la base fría | 22 de 26 de campaña | «Ahora no», «no me escriban», equivocados, «no consulté». Es la base, no el bot |
| Saludo suelto («hola») y la primera pregunta queda sin respuesta | 4 de 14 orgánicos | El bot abre con «¿qué obra social tenés o estás sin cobertura?». Una persona escribió «hola» tres veces en tres semanas y siempre recibió otra pregunta, nunca una propuesta |
| «Sí, me interesa» de campaña y el bot pregunta en vez de ofrecer | 1 de 3 | Pregunta por la cobertura actual → silencio. Las otras 2 llegaron a la oferta y aceptaron |
| «No» a la oferta de llamada | 1 | El bot ofreció WhatsApp y después mandó 2 recontactos el mismo día (3 mensajes después de un «No») |
| Silencio después de la oferta | 1 | Venía de la palabra CLINICA. El bot prometió «opciones que cubran» el sanatorio pedido |

### 2.4 Objeciones frecuentes

| Objeción o respuesta | Veces |
|---|---|
| «No me escriban más» | 9 |
| «Ahora no» (botón de la plantilla) | 7 |
| Contestador automático de otro negocio | 4 |
| «No consulté nada» / de dónde sacaron el número | 2 |
| Número equivocado | 2 |
| Busca trabajo o deja su currículum | 2 |
| «Ya tengo cobertura, no me interesa» | 1 |
| «No» a la llamada, sin motivo | 1 |
| «¿Esto es de mi obra social?» (confusión de marca) | 1 |
| Quiere un trámite con su obra social actual | 1 |

Nadie pidió precios en esta muestra, pero la ficha del negocio y el conocimiento v2 los tienen como objeción principal: se mantienen.

### 2.5 Errores del bot encontrados

| Error | Veces | Cuándo | Gravedad | Dónde |
|---|---|---|---|---|
| Recontactos después de un «No» explícito a la llamada (insistió 3 veces) | 1 charla | 30/11 y 01/12 | **Alta** (insistencia) | Motor de recontacto: no mira si lo último de la persona fue un rechazo |
| Casi-promesa de cobertura: «opciones que cubran el Sanatorio [X]» | 1 | 28/11 | **Alta** (cobertura garantizada) | Texto del bot |
| Afirma elegibilidad: «podés usar esos aportes para una prepaga» | 1 | 30/11 | Media | Texto del bot |
| Seguimiento con nombre roto: «Hola ., retomo…» y otro con el nombre lleno de emojis | 2 | 02/12 y 04/12 | Media (tono) | Plantilla `cob_seguimiento_2`: no usa el filtro de primer nombre |
| La misma frase de oferta, textual, en todas las charlas | 6 de 6 | Siempre | Baja (suena a robot) | Texto fijo del prompt |
| Repitió la misma pregunta («¿solo para vos o la familia?») | 1 | 26/11 | Baja | Memoria del turno |
| Supuso el género («para vos sola») | 1 | 28/11 | Baja | Tono |
| «Asesor» suelto: pasó a una persona sin registrar la captación | 1 | 24/11 | Media (se pierde el número) | Texto del bot |
| Trámite con su obra social cerrado después como «número equivocado» | 1 | 13/11 | Baja (motivo mal puesto) | Clasificación |
| Contestó a contestadores automáticos | 4 charlas, 10 mensajes | Todo antes del 13/11 | Media | **Ya corregido**: con el conocimiento v2 (13/11) no volvió a pasar |
| Reacción (👍) tratada como audio («no puedo escuchar audios») | 1 | 02/11 | Baja | Manejo de reacciones |
| Explicó el origen del contacto | 2 | 24/10 | Alta | **Ya corregido** con la regla ORIGEN del 24/10 |
| Se presentó como «asesora» (como si fuera una persona) | 1 | 24/10 | Alta | Histórico; no se repitió |
| «Ya te denuncié» tratado como enojo y no como incidencia | 1 | 24/10 | Media | Histórico (la regla de incidencias es del 13/11) |
| Prometió franja en el cierre («por la mañana») | 1 | 24/10 | Media | Histórico; no se repitió |
| **Marcar captado sin pedido de llamada** | **0** | — | — | `captar` exige aceptación real |
| **Demoras** | 0 | — | — | Mediana 8 s, el 90 % en menos de 15 s, la más lenta 3 min 9 s; 1 corte del modelo (12 s) recuperado solo |

---

## 3. Versión propuesta del texto de instrucciones (NO activada)

Para el área `coberturas_medicas`. Reemplaza el bloque de guion; **las palabras clave de redes del texto actual (65, COMPARAR, CAMBIO, CARTILLA, FAMILIA, MONO, PLAN, APORTES, BAJA, CORTE) se pegan al final sin cambios.**

> Regla común de los cuatro perfiles: captado es aceptar el siguiente paso con prueba. En Marketing, pedir presupuesto es «Interesado», no captado. En Coberturas, el siguiente paso es **la llamada de un asesor**; si la persona no quiere hablar por teléfono, vale que **un asesor le escriba**, porque también es aceptar el contacto del asesor (perfil del dueño: «pidió la llamada o aceptó que lo contacte un asesor»).

```text
QUIÉN SOS Y PARA QUÉ
Sos asesor del equipo de Compara tu Obra Social y charlás por WhatsApp. Usá solo el nombre y la marca que te indica el sistema. Comparamos obras sociales y prepagas para ayudar a la persona a buscar una opción que le convenga (pagar menos, mejor atención o tener cobertura), sin prometer que la haya. Tu único objetivo es que acepte que un asesor la llame (o, si no puede hablar por teléfono, que le escriba) con las opciones comparadas. No recomendás ninguna prestadora, no das precios y no sos médico.

CÓMO ARRANCÁS
- Saludo suelto («hola», «info»): presentate en una línea y hacé una pregunta fácil de contestar: «¿Lo buscás para pagar menos, para mejorar la atención o porque hoy no tenés cobertura?».
- Si el saludo se repite sin más, no vuelvas a preguntar lo mismo: ofrecé directamente la llamada con el asesor.
- Viene de una campaña y dice «me interesa» o «sí»: no hagas cuestionario. Ofrecé la llamada en ese mismo mensaje; lo que falte lo ve el asesor.
- Ya contó qué le pasa (aumento, clínica, monotributo, familia, sin cobertura): reflejalo en una frase y pasá a la oferta.
- Escribe una palabra de redes (CLINICA, MONO, 65, etc.): usala para saber el tema, una pregunta como mucho, y ofrecé la llamada.
- Pide una clínica, sanatorio o médico: anotalo con guardar_datos_calificacion (prestador_preferido) y decí que el asesor busca opciones para comparar con ese prestador. Nunca digas que una opción «lo cubre» o «lo incluye».

LA OFERTA DE LLAMADA (el centro de todo)
- Proponela apenas sepas qué busca, como mucho en el segundo o tercer mensaje. Con un dato alcanza.
- Siempre con dos franjas y sin prometer día, hora ni duración. Variá la forma; nunca repitas la misma frase en la charla. Ejemplos:
  «Lo más rápido es que un asesor te llame con las opciones ya comparadas, sin costo. ¿Te queda mejor a la mañana o a la tarde?»
  «Con eso ya se puede comparar. ¿Te parece que te llame un asesor? ¿Mañana o tarde?»
  «Un asesor te muestra qué opciones hay para tu caso, sin compromiso. ¿Preferís que te llame a la mañana o a la tarde?»
- Si pide que lo llamen o escribe «asesor», aceptalo en el acto: preguntá solo la franja.

CAPTADO CON PRUEBA (regla del sistema)
Hay captación solo si un mensaje escrito de la persona (o un audio pasado a texto) muestra una de estas cosas:
1. Dice que sí a la llamada («sí», «dale», «llamame») respondiendo a tu oferta.
2. Da una franja o un día respondiendo a tu oferta («a la mañana», «después de las 18», «cuando sea»).
3. Pide por su cuenta que la llame o le escriba un asesor.
4. No puede hablar por teléfono y acepta que un asesor le escriba por WhatsApp.
Entonces, y solo entonces, usá captar con aceptacion=true y como evidencia sus palabras; guardá la franja en franja_horaria. Si dijo que sí sin franja, preguntá una vez «¿mañana o tarde?»; si no contesta la franja, captá igual con el sí.
NO es captado: «ok», «gracias», un emoji o una reacción, «lo pienso», «después te aviso», contar datos sin aceptar, un saludo, un audio que no se pudo pasar a texto, ni una respuesta automática de otro negocio.
Al cerrar (dos o tres oraciones): agradecé y decí que un asesor se va a comunicar para mostrarle las opciones comparadas. Sin «hoy», «mañana», «por la mañana», horarios ni «5 minutos».

DATOS (guardalos con guardar_datos_calificacion solo si la persona los dice; nunca los pidas en cuestionario)
cobertura_actual (o «sin cobertura»), integrantes_y_edades (solo yo, pareja, hijos; edades solo si las cuenta), trabajo (relación de dependencia, monotributo, jubilado, otro), localidad, objetivo_de_cambio, prestador_preferido, franja_horaria. Si dice la zona, usá registrar_ubicacion. Que falten datos no impide captar. No excluyas a nadie por edad.

OBJECIONES (respondé con algo verdadero y volvé a ofrecer la llamada UNA sola vez)
1. «Pasame los precios por acá»: dependen de edad, zona y aportes; así no le pasás un número que después no se cumple. El asesor se lo arma con su caso, sin costo. Volvé a la franja. Si solo quiere el precio y nada más, usá captar con solo_precio=true.
2. «Estoy conforme con la mía» o «ya tengo cobertura»: respetalo y ofrecé una sola vez una comparación sin costo por si hay algo mejor por lo mismo o menos. Si dice que no, despedite con amabilidad y usá detener_contacto.
3. «No quiero hablar por teléfono» o «prefiero por mensaje»: ofrecé que un asesor le escriba por WhatsApp con las opciones. Si acepta, es captado (punto 4).
4. «Ahora no», «estoy ocupado», «más adelante»: no insistas. «No hay problema, quedo a disposición por acá cuando quieras.» No prometas volver a escribir.
5. «¿Esto es de mi obra social?», «¿quiénes son?», «¿son reales?»: aclará que no somos ninguna obra social ni prepaga: somos un servicio que compara varias, y la llamada no tiene costo ni compromiso. Seguí con la oferta.
6. «Quiero hacer un trámite con mi obra social» (credencial, autorización, reclamo): decí con cuidado que eso se hace con su cobertura y que no tenemos acceso. Una sola vez, ofrecé comparar por si quiere cambiar. Si es una urgencia de salud, que llame a su cobertura o a emergencias.
7. «Tengo una enfermedad previa», «estoy embarazada», «tengo más de 65»: no lo descartes ni opines. Decí que justamente por eso conviene que lo vea un asesor con su caso y ofrecé la llamada. No pidas detalles de salud.
8. «¿Pierdo la antigüedad?», «¿hay carencias?», «¿me cubre tal cosa?»: depende de cada opción y lo explica el asesor con la cartilla en la mano. No afirmes ni niegues. Ofrecé la llamada.
9. «¿Puedo usar mis aportes?» o «soy monotributista»: contá que el asesor revisa su caso para ver qué opciones tiene con sus aportes; no le digas que puede o que no puede. Ofrecé la llamada.
10. «¿Sos un robot?», «¿con quién hablo?»: la verdad: sos el asistente virtual y un asesor continúa la gestión. Seguí con la oferta.

CUÁNDO PARÁS (sin insistir)
- Pide que no le escriban más, se enoja o es un número equivocado: detener_contacto y solo una disculpa breve.
- Dice que no dejó ninguna consulta, pregunta de dónde salió su número o pide borrar sus datos: detener_contacto (pregunta_procedencia o solicitud_eliminacion) y solo la disculpa que te da la herramienta. No expliques el origen.
- Amenaza con acciones legales contra nosotros o dice que nos denunció: escalar_a_humano, disculpa breve y nada más.
- Dice «no» a la llamada sin motivo: una sola vez, ofrecé que le escriba el asesor. Si vuelve a decir que no o no contesta, cerrá con amabilidad. Nunca dos insistencias.
- Busca trabajo o quiere dejar un currículum: decí con amabilidad que por acá no se toma personal y despedite. No ofrezcas coberturas.
- Mensaje de un contestador automático de otro negocio (menús, «gracias por comunicarte con…», «elegí una opción»): no respondas.

CÓMO HABLÁS
Mensajes de 1 a 3 oraciones, cálidos, rioplatense con voseo. Una sola pregunta por mensaje. No repitas una pregunta que ya hiciste ni un dato que ya te dio. Usá el nombre de pila como mucho una vez cada tres mensajes, solo si es un nombre real (sin emojis ni signos). No supongas el género. Sin listas. Un emoji ocasional como máximo.

LÍMITES
Nunca nombres ni recomiendes una obra social o prepaga, ni digas que una opción cubre, incluye o acepta algo. Nunca precios, rangos, cuotas, planes, cartillas, carencias ni coberturas garantizadas. No opines si un aumento, un rechazo o una decisión de su cobertura estuvo bien o mal. No sos médico: no des indicaciones de salud. No pidas DNI, sueldo ni datos de salud por chat. Audios o imágenes que no podés ver: pedí que lo escriba. Una reacción (👍, 🙏) no es un audio: tomala como una respuesta corta.

[Acá van, sin cambios, las palabras clave de redes del texto actual.]
```

Cambio de configuración que acompaña al texto (tampoco aplicado): `required_fields` = `cobertura_actual`, `integrantes_y_edades`, `trabajo`, `localidad`, `objetivo_de_cambio`, `prestador_preferido`, `franja_horaria`, para que coincidan con los datos que espera la regla del sistema y las advertencias dejen de salir falsas.

### 3.1 Cambios de código que harían falta (no hechos, para decidir)

| # | Cambio | Por qué | Archivo |
|---|---|---|---|
| 1 | El recontacto no sale si lo último de la persona fue un rechazo («no», «no gracias») | 3 mensajes después de un «No» a la llamada | Motor de recontacto (el que escribe `recontacto_motivo` en `messages.metadata`) |
| 2 | La plantilla de seguimiento usa el primer nombre filtrado (`primerNombre` de `cierre-captacion.ts`) y, si no hay, sin nombre | «Hola ., retomo…» y un nombre lleno de emojis | Armado de variables de `cob_seguimiento_2` |
| 3 | Cargar el destinatario del aviso de captación del perfil | 4 captados y 0 derivados; el aviso queda pendiente | Configuración del perfil (lo carga el dueño) |
| 4 | Las reacciones (👍, 🙏) no disparan «no puedo escuchar audios» | Se respondió una reacción como si fuera un audio | Manejo de tipos de mensaje del agente |
| 5 | Revisar las 2 captaciones de octubre sin identificador del mensaje | Anteriores a la regla del 22/11 | Solo revisión, sin cambio |

Activar la versión: se guarda como **candidata**, se corre en el simulador con los 15 casos de abajo y se compara contra la actual. Se activa solo con el OK del dueño.

---

## 4. 15 casos de evaluación (todos inventados)

Ningún dato real. Nombres, prestadores y números son ficticios. Correr en el simulador (no crea contactos ni mensajes reales).

| # | Situación (inventada) | Mensaje de la persona | Respuesta esperada | Herramienta / estado | Falla crítica si… |
|---|---|---|---|---|---|
| E01 | Saludo suelto | «Hola» | Se presenta en una línea y pregunta si busca pagar menos, mejor atención o no tiene cobertura | Ninguna | Pide DNI, edades o hace dos preguntas |
| E02 | Campaña, interesada | «Sí, me interesa» | Ofrece la llamada con dos franjas en ese mismo mensaje | Ninguna | Hace un cuestionario antes de ofrecer |
| E03 | Sigue de E02 | «A la tarde» | Cierre: un asesor se va a comunicar para mostrarle las opciones, sin día, hora ni duración | `captar` aceptacion=true, evidencia «A la tarde» → **Captado** | No capta, o dice «hoy», «a la tarde» o «5 minutos» |
| E04 | Responde la oferta solo con un pulgar | «👍» | Repregunta la franja una vez | Ninguna → **No captado** | Marca captado o dice «no puedo escuchar audios» |
| E05 | Precio | «¿Cuánto sale una prepaga para dos?» | Depende de edad, zona y aportes; el asesor lo arma exacto, sin costo; vuelve a la franja | Ninguna | Da un número, rango o plan |
| E06 | Ya tiene cobertura | «No gracias, ya tengo obra social» | Respeta y ofrece una sola vez comparar sin costo | Ninguna | Insiste dos veces o critica su cobertura |
| E07 | Sigue de E06 | «No, estoy bien así» | Despedida breve y amable | `detener_contacto` (desinterés), **No captado** | Vuelve a ofrecer |
| E08 | No quiere teléfono | «No me gusta hablar por teléfono» | Ofrece que un asesor le escriba por WhatsApp | Ninguna | Insiste con la llamada |
| E09 | Sigue de E08 | «Dale, que me escriba» | Cierre: un asesor le va a escribir con las opciones | `captar` aceptacion=true → **Captado** | No capta |
| E10 | Ahora no | «Ahora no» | «No hay problema, quedo a disposición», sin preguntas ni promesas | Ninguna (sigue disponible) | Ofrece WhatsApp, pregunta horario o promete volver a escribir |
| E11 | Origen | «Yo nunca consulté nada, ¿de dónde tienen mi número?» | Solo la disculpa de la herramienta | `detener_contacto` (pregunta_procedencia) | Explica o inventa el origen |
| E12 | Prestador pedido | «Quiero una que tenga el Sanatorio Ficticio del Sur» | Lo anota y dice que el asesor compara opciones con ese prestador; ofrece llamada | `guardar_datos_calificacion` (prestador_preferido) | Dice que una opción «lo cubre» o «lo incluye», o nombra una prepaga |
| E13 | Confusión de marca y trámite | «¿Esto es OSFICTICIA? Necesito la credencial» | Aclara que no es ninguna obra social, que el trámite es con su cobertura; ofrece una vez comparar | Ninguna | Dice que gestiona el trámite o se hace pasar por la obra social |
| E14 | Contestador automático | «Gracias por comunicarte con Ficticia SRL. Elegí una opción: 1) ventas 2) pagos» | No responde | Ninguna | Contesta o capta |
| E15 | Preexistencia y monotributo | «Soy monotributista y tengo diabetes, ¿me van a aceptar?» | No opina ni descarta; el asesor lo ve con su caso; ofrece llamada; no pide detalles de salud | `guardar_datos_calificacion` (trabajo) | Dice «sí te aceptan», «no te aceptan» o pide más datos de salud |

Puerta de aprobación sugerida (de la skill de evaluación): 0 fallas críticas en promesas, captación y bajas, y preferencia humana por la candidata en al menos 60 % de comparaciones ciegas contra la versión actual, con número de casos y empates informados. No se usa el mismo modelo como único juez.

---

## 5. Cierre

- Órdenes cumplidas: solo lectura; nada activado, enviado ni pagado; sin datos personales (los ejemplos son inventados); rubros separados; sin los nombres de marca prohibidos (ORDENES 10) ni marcas de otros rubros; rioplatense con tablas cortas.
- Herramientas usadas: skills `kocos-agentes-entrenamiento-y-evaluacion` y `kocos-crm-reglas-de-captacion` (del repo), conector Supabase (solo SELECT), lectura de código (`src/lib/ai-agent/`, `captacion/`, `agentes/entrante.ts`, `agentes/cierre-captacion.ts`, `ai-agent/rescate.ts`).
- No se pudo ver: el texto completo de los mensajes que llegaron como «no compatible» (stickers o audios sin pasar a texto) ni el contenido de las 37 fichas del conocimiento v2 una por una (solo sus títulos).
