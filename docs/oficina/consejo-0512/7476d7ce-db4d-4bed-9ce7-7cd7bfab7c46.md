# Consejo de 20 roles · VITA Abogados: SEO y landing (06/12)

- **Arena:** `7476d7ce-db4d-4bed-9ce7-7cd7bfab7c46`
- **Versiones leídas:** las 50 (R1 a R50), todas, sin saltear.
- **Ganador del juez (Gemini):** R44, con 10 sobre 10.

## Hallazgo que decide

R44 es la versión más ordenada y conservadora, pero tiene tres errores graves:

1. **Recorta la oferta real.** Dice que VITA no trabaja «penal, familia» y deja la atención limitada a tránsito y ART. Desde el 20/11, VITA atiende también laboral (despidos, indemnizaciones, liquidación final, aguinaldo, trabajo no registrado) y penal.
2. **Rompe la detección de origen en el CRM.** Sus mensajes precargados («Hola VITA, quiero consultar…») no llevan la frase fija «desde la web de Estudio Jurídico Vita».
3. **Inventa un plazo.** Habla de «las 48 a 72 hs críticas» para el alta de la ART.

Otras versiones también fallan:

- **Cifras inventadas:**
  - R31: «4% y 8%», «menor al 1%».
  - R39: «20% y 35%».
  - R38: «80%».
  - R43: «18%».
  - R10 y R42: «menor al 3%».
  - R18: «2% o 3%».
  - R26: «<2%».
- **Plazos y datos sin respaldo:**
  - R11: «3 días hábiles».
  - R19: «15 días».
  - R32: matrículas sin confirmar.
- **Promesas que el dueño no autorizó:**
  - R14 y R6: «sin adelantos», «sin cargo».
  - R21, R35, R37, R41, R42, R46: «gratis», «sin costo», «en el día».
  - R14 nombra honorarios.
- **Palabras clave de precio:**
  - R14, R19, R37, R40, R41, R43, R45, R47: «cuánto cobra», «honorarios», «gratis».

## Votos de los 20 roles

| # | Rol | Voto | Por qué |
|---|---|---|---|
| 1 | Director | síntesis | R44 deja afuera laboral y penal; con esa base el estudio pierde la mitad de su oferta. |
| 2 | Estratega | síntesis | VITA es prioridad 1 y la oferta real incluye despidos (plan 27/11). R33 y R27 lo ven, R44 no. |
| 3 | Abogado del diablo | R44 | Es el único completo y prudente. Sus errores son corregibles, no de fondo. |
| 4 | Analista de datos | síntesis | Nadie tiene números reales. Sirve la cadena de R26 y R34 (búsquedas → clics → captados), no las cifras de R31, R39 y R43. |
| 5 | Analista de redes | síntesis | El mensaje debe llevar la referencia de canal (IG/FB/TikTok) que ya tiene la rama de medición. |
| 6 | Medios Meta Ads | síntesis | Sin el sufijo de canal y la referencia no se sabe qué anuncio trajo a cada captado. Esto sale de la rama, no de R44. |
| 7 | Community manager | síntesis | La nota del telegrama de despido (R46, R27) es la que más preguntas genera en comentarios. |
| 8 | Redactor publicitario | R33 | El título con «despidos» y las 3 tarjetas Choque/ART/Despido nombran la oferta entera. |
| 9 | Director creativo | síntesis | La idea de «primeras horas, qué no firmar» (R3, R11, R19) es el ancla creativa, no el tono de manual de R44. |
| 10 | Investigador de diseño | R27 | El selector de 3 botones baja la duda antes del chat. |
| 11 | Diseñador de interfaz | síntesis | Selector de R27 y R33, botón fijo en el celular y formulario de 3 campos, en azul marino y dorado. |
| 12 | Accesibilidad | síntesis | Pocos campos, botones con texto claro y nada que dependa solo del color. |
| 13 | Especialista SEO | síntesis | Las palabras de R44 están bien, pero faltan laboral y penal. El schema necesita knowsAbout y areaServed separado (R20), BreadcrumbList (R2) y sin AggregateRating (R36, R44). |
| 14 | CRO | síntesis | Botón a mitad de la nota (R12, R29) y formulario de 3 campos. Ninguna versión sola junta las dos cosas. |
| 15 | Ingeniero de prompts | síntesis | El mensaje precargado tiene que llevar la frase fija del CRM. Casi todas las versiones la rompen. |
| 16 | Evaluador de bots | síntesis | Con el texto de R44 el bot recibe consultas sin origen «Landing». |
| 17 | Vendedor closer | R33 | El despido se cierra rápido. Una landing sin «despido» deja ventas afuera. |
| 18 | Revisor de código | síntesis | Se usa la rama de medición que ya existe (`claude/happy-wozniak-ajfi1z`), no se rehace. |
| 19 | Seguridad | R44 | No pone estrellas falsas ni datos personales, y su tono es prudente. |
| 20 | Jarvis (voz del dueño) | síntesis | El dueño quiere todo VITA, sin cifras inventadas ni «gratis». R44 solo no alcanza. |

**Conteo:** síntesis 15 · R44 2 · R33 2 · R27 1.

## Votos de Gemini (puntajes del juez)

- **Ganador del juez:** R44 (10).
- **Con 9:** R8, R29, R32, R36, R37, R40, R41, R48, R49.
- **Con 8:** R1, R2, R3, R7, R9, R13, R15, R17, R18, R19, R20, R21, R24, R25, R26, R28, R34, R39, R45, R50.
- **Con 7:** R4, R5, R10, R11, R12, R22, R23, R30, R31, R33, R35, R38, R42, R43, R46, R47.
- **Con 6:** R6, R14, R16, R27.

El consejo no sigue al juez: R44 contradice la oferta vigente de VITA y rompe la detección de origen.

## Decisión y base

**Síntesis.** Se toma como base la estructura de R44 (orden, tono prudente y la advertencia sobre AggregateRating) y se le agrega lo que le falta.

## Fuente de cada parte

| Parte de la versión final | Fuente |
|---|---|
| Alcance real (tránsito CABA y GBA, ART en todo el país, laboral, penal) | Cerebro del proyecto (oferta desde el 20/11); corrige a R44 |
| Filtro de expectativas arriba de los botones | R44 y R36, ampliado a las cuatro áreas |
| Palabras de tránsito y ART | R44, R48, R8, R50, R49 |
| Palabras de laboral | R27, R33, R16, R46 |
| Sin palabras de precio | Consejo (regla del bot: no da precios) |
| Nota 1, alta de ART | R44, R41, R49 |
| Nota 2, primeras 24 horas y qué no firmar | R3, R11, R19, R46, R50; idea de herramienta del cerebro (05) |
| Nota 3, in itinere y doble reclamo; repartidores | R4, R35, R44 |
| Nota 4, despido y telegrama | R46, R27, R33, R39 |
| Nota 5, choque sin seguro | R44, R41, R45 |
| Primera oración que responde y nota firmada | Cerebro (05, punto 4) |
| Botón a mitad de la nota | R12, R29 |
| Título principal | Cerebro (05), ampliado con despido (R33) |
| Selector de 3 botones | R27, R33 |
| Mensaje con la frase fija del CRM y referencia | Cerebro (05) y rama de medición |
| Formulario de 3 campos | Cerebro (05) |
| Lista de lo que no se promete | ORDENES, DUENO; corrige a R14, R21, R35, R37, R41, R42, R46 |
| Eventos de GA4 con ubicación y página | Cerebro (05), R25 |
| Cadena Search Console → GA4 → captados | R26, R34 |
| Schema (knowsAbout, areaServed, +549, BreadcrumbList, BlogPosting, sin AggregateRating) | R20, R2, R47, R36, R44; cerebro (pendiente 20) |
| Orden de trabajo por semanas | R29, R37, R45, R5 |
| Qué falta | R44, ampliado (profesional que firma, atención presencial) |

## Resultado previo de Claude (se conserva, no se borra)

Era la versión R44 copiada tal cual, sin repasar:

````
Acá tenés la propuesta para la landing y el contenido de **Estudio Jurídico VITA**, armada con un enfoque conservador: cuidando la reputación legal, evitando sanciones y blindando la captación para no saturar al estudio con consultas que no correspondan.

---

### 1. Riesgos a evitar en el rubro jurídico (Mirada conservadora)
* **Sanciones del Colegio Público de Abogados:** No podemos prometer resultados garantizados, indemnizaciones millonarias ni usar términos como «los mejores abogados».
* **Contenido clasificado como YMYL (Tu plata o tu vida) por Google:** Si publicamos información legal imprecisa, Google penaliza el sitio entero.
* **Leads no calificados:** Si las palabras clave son muy genéricas («ley de tránsito», «qué es la ART»), el WhatsApp se llena de personas buscando información teórica o ramas que no trabajamos (penal, familia), gastando tiempo operativo.

---

### 2. 20 Palabras clave prioritarias (Intención de contratación en Argentina)

Están pensadas para captar a quien ya tiene el problema y busca patrocinio letrado en **Accidentes de tránsito (AMBA)** y **ART / Laboral (Nacional)**:

1. abogado accidente de transito amba
2. abogado especialista en art
3. iniciar reclamo art con abogado
4. abogado lesiones accidente transito
5. alta medica art disconformidad abogado
6. rechazo de siniestro art abogado
7. abogado comisiones medicas art
8. abogado choque sin seguro tercero
9. abogado por accidente in itinere
10. consultar abogado indemnizacion art
11. estudio juridico reclamos compania de seguros
12. mediacion por accidente de transito abogado
13. demanda a aseguradora por choque abogado
14. abogado accidente laboral buenos aires
15. reclamo legal por secuelas art
16. abogado para juicio por accidente automotor
17. que hacer si la art no paga abogado
18. asesoramiento legal choque moto lesiones
19. estudio juridico especialista en accidentes
20. abogado laboral reclamo de indemnizacion art

---

### 3. 5 Notas de blog priorizadas (Estructura y enfoque preventivo)

Cada nota responde una duda puntual y deriva la consulta a WhatsApp sin prometer números ni victorias automáticas.

* **Nota 1: La ART te dio el alta médica pero seguís con dolor: pasos legales**
  * *H1:* Alta médica de la ART con dolor: cómo presentar la disconformidad legalmente.
  * *Estructura:* Plazos legales para apelar (las 48 a 72 hs críticas) · Trámite ante Comisión Médica · Importancia de los estudios médicos particulares · Por qué necesitás patrocinio letrado obligatorio · *CTA a WhatsApp*.
* **Nota 2: Accidente in itinere: qué cubre la ley y cómo probar el trayecto**
  * *H1:* Accidente de camino al trabajo (in itinere): guía y derechos laborales.
  * *Estructura:* Qué considera la ley trayecto habitual · Desvíos justificados vs. no justificados · Pruebas necesarias (denuncia policial, testigos, SUBE) · Rechazos habituales de la ART · *CTA a WhatsApp*.
* **Nota 3: Rechazo del siniestro por parte de la ART: motivos y cómo actuar**
  * *H1:* Qué hacer si la ART rechaza tu accidente de trabajo o enfermedad.
  * *Estructura:* Motivos comunes de rechazo (enfermedad inculpable, preexistencia) · Vías legales para revertir la postura · Pasos formales y plazos de intimación · *CTA a WhatsApp*.
* **Nota 4: Choque con lesiones en AMBA: pasos frente a la aseguradora**
  * *H1:* Accidente de tránsito con lesiones: cómo reclamar a la compañía de seguros.
  * *Estructura:* Denuncia del siniestro y certificados médicos · La trampa de los acuerdos rápidos de las aseguradoras · Etapa de mediación prejudicial · *CTA a WhatsApp*.
* **Nota 5: Reclamo a terceros si el conductor que te chocó no tiene seguro**
  * *H1:* Me chocaron y el otro conductor no tiene seguro: opciones legales.
  * *Estructura:* Responsabilidad civil del titular y conductor · Demanda civil y embargo · Cuándo es viable iniciar acciones y cuándo no · *CTA a WhatsApp*.

---

### 4. Mejoras de conversión hacia WhatsApp (CRO sin riesgos)
* **Texto predeterminado por canal y tema:** El botón debe disparar un texto claro según la página visitada (ej.: *«Hola VITA, quiero consultar por un accidente de tránsito»* o *«Hola VITA, tengo un problema con el alta de la ART»*). Esto identifica el origen del contacto y le ahorra preguntas al bot.
* **Filtro de expectativas en la landing:** Aclarar que la atención legal está enfocada en Accidentes de Tránsito y ART/Laboral. Esto frena consultas de otras materias antes de que toquen el botón.
* **Sin botones engañosos:** Evitar textos como «Calculá tu indemnización ya» (el bot no da precios ni cifras). Usar llamados directos y profesionales: *«Consultá tu caso con el equipo legal»*.

---

### 5. Marcado de datos estructurados (Schema) recomendado
* **`LegalService`:** Para la landing principal. Identifica a VITA como estudio jurídico formal, indicando áreas de servicio (`areaServed`: AMBA para tránsito, Argentina para ART) y horarios de atención.
* **`FAQPage`:** En las notas de blog donde haya preguntas frecuentes reales. 
* **Prevención:** No agregar Schema de opiniones o estrellas (`AggregateRating`) si no están verificadas en una plataforma pública, para evitar sanciones manuales de Google por spam estructurado.

---

### Qué falta para aplicarlo
1. **Aprobación del dueño:** Confirmar que las 20 palabras clave y los 5 temas de blog representan las consultas que el estudio quiere recibir.
2. **Revisión de Claude:** Dejarle la redacción final de los 5 artículos y el armado técnico del Schema `LegalService` para no tocar el código ni la web directamente sin autorización.

— Arena: ganó R44 entre 50 respuestas (puntaje 10 de 10). Hecho por Gemini, sin repasar.
````

## Versión final

**VITA Abogados · SEO y landing: propuesta final (borrador para tu OK)**

Esto queda listo para aprobar. No se toca la web ni se publica nada sin tu «dale».

### 1. Qué cubre VITA (la base de todo)
- **Accidentes de tránsito:** CABA y GBA.
- **Accidentes laborales y reclamos a la ART:** todo el país.
- **Laboral:** despidos, indemnizaciones, liquidación final, aguinaldo y trabajo no registrado.
- **Penal:** está en la oferta, pero no tiene nota propia hasta que el profesional defina qué casos toma.

Arriba de los botones va un filtro: «Atendemos tránsito, ART, laboral y penal». Así las consultas de otras ramas no llegan al chat.

### 2. 20 palabras clave con intención de contratar

**Tránsito, CABA y GBA**
1. abogado accidente de tránsito
2. abogado choque con lesiones
3. me chocaron y no tienen seguro
4. me chocaron y el seguro no paga
5. abogado choque de moto
6. me chocó un colectivo qué hago
7. mediación por accidente de tránsito

**ART, todo el país**

8. abogado ART
9. la ART me dio el alta y sigo con dolor
10. rechazo de siniestro ART qué hacer
11. abogado comisión médica ART
12. accidente in itinere qué hacer
13. abogado accidente de trabajo

**Laboral**

14. abogado despido sin causa
15. me despidieron qué hago
16. telegrama de despido qué responder
17. trabajo no registrado reclamo
18. liquidación final mal calculada

**Penal**

19. abogado penal
20. me denunciaron qué hago

Quedan afuera a propósito las búsquedas de precio («cuánto cobra un abogado», «consulta gratis»). El bot nunca da precios y esas búsquedas traen consultas que no cierran.

### 3. Cinco notas priorizadas

Reglas para las cinco notas:
- La primera oración responde la pregunta.
- La firma el profesional que la revisa, que también confirma cada plazo.
- Lleva preguntas frecuentes reales.
- Lleva un botón a WhatsApp a mitad de la nota y otro al final.

**Nota 1. «La ART te dio el alta y seguís con dolor: qué hacer»**
1. Qué es el alta.
2. Qué no firmar.
3. Cómo se presenta la disconformidad ante la Comisión Médica.
4. Qué estudios guardar.
5. Por qué ir con abogado.
6. Botón: «Contanos tu caso de ART».

**Nota 2. «Te chocaron: qué hacer en las primeras 24 horas y qué no firmar»**

Funciona como guía rápida.
1. Atención médica y constancias.
2. Fotos, testigos y póliza.
3. Denuncia.
4. Cuidado con la oferta rápida del seguro antes de asesorarte.
5. Botón: «Contanos tu choque».

**Nota 3. «Accidente in itinere: qué cubre la ART y cuándo podés reclamarle también al otro»**
1. Qué trayecto cuenta.
2. Desvíos.
3. Pruebas (denuncia, testigos, SUBE).
4. El doble reclamo: a la ART y al tercero.
5. Si sos repartidor o cadete.
6. Botón.

**Nota 4. «Te despidieron o te llegó un telegrama: qué hacer antes de contestar»**
1. No firmar ni responder en caliente.
2. Despido sin causa.
3. Qué entra en la liquidación final y el aguinaldo.
4. Trabajo no registrado.
5. Botón: «Mandanos tu telegrama».

**Nota 5. «Me chocaron y el otro no tiene seguro: qué opciones hay»**
1. Responsabilidad del titular y del conductor.
2. Qué datos conseguir.
3. Mediación.
4. Cuándo conviene avanzar y cuándo no.
5. Botón.

### 4. Conversión hacia WhatsApp

**Título principal:** «¿Te chocaron, te accidentaste trabajando o te despidieron? Antes de firmar nada, consultanos.»

**Selector de 3 botones arriba:** [Choque] [ART] [Despido], más el enlace «Otra consulta (penal)».

**Botón fijo en el celular:** «Consultá tu caso por WhatsApp».

**Mensaje precargado.** Siempre lleva la frase fija «desde la web de Estudio Jurídico Vita», porque con esa frase el CRM marca el origen «Landing». Ejemplo: «Hola, les escribo desde la web de Estudio Jurídico Vita. Tuve un choque y quiero consultar.» Después va el sufijo de canal, si lo hay (llegué desde Instagram/Facebook/Google/TikTok), y la referencia de campaña.

**Formulario:** 3 campos (nombre, teléfono y tema). Hoy tiene de 6 a 9.

**Sin promesas:**
- Nada de «gratis», «sin adelantos», «respondemos en el día» ni «calculá tu indemnización».
- No se mencionan honorarios.
- No se ataca a aseguradoras con nombre.
- No se usan cifras inventadas.

### 5. Medición

**GA4.** El ID existe pero no está en el código. Hay que cargarlo y medir tres eventos:
- `clic_whatsapp`, con la ubicación del botón y la página de origen.
- `clic_cta_formulario`.
- `formulario_enviado`.

**UTM y referencias.** Se usa la rama de medición que ya está hecha (`claude/happy-wozniak-ajfi1z`). No se rehace.

**Cadena de lectura:**
1. Search Console dice qué búsquedas traen visitas.
2. GA4 dice cuántos tocaron WhatsApp.
3. El panel dice cuántos quedaron captados.

Captado es quien pidió o aceptó que lo contacte una persona. Hoy no hay números de base, así que se juntan durante 4 semanas antes de sacar conclusiones.

### 6. Datos estructurados (schema)

**LegalService:**
- Nombre: «Estudio Jurídico VITA».
- Áreas (knowsAbout): tránsito, ART, laboral y penal.
- Zona (areaServed): CABA y GBA para tránsito, Argentina para ART y laboral.
- Teléfono con el formato +549.
- Dirección solo si atiende en forma presencial.

**Por página:**
- FAQPage en las notas y en la landing.
- BlogPosting con el profesional como autor.
- BreadcrumbList.

**AggregateRating:** no se usa (estrellas sin reseñas verificadas = sanción de Google).

### 7. Orden de trabajo
1. **Semana 1:** medición (GA4, eventos y rama UTM) y schema corregido.
2. **Semana 2:** título principal, selector de 3 botones, formulario de 3 campos y mensajes precargados.
3. **Semanas 3 a 5:** las 5 notas, una por vez, cada una firmada y revisada.
4. **Desde la semana 6:** lectura semanal de búsquedas → clics → captados, y ajuste de títulos.

### Qué falta para aplicarlo
1. Tu OK a las palabras clave, las notas y el texto principal.
2. El nombre del profesional que firma y revisa las notas, con los plazos legales.
3. Saber si VITA atiende en forma presencial (define la dirección y el Perfil de Empresa de Google).
4. Unir la rama de medición. La web de VITA está en otra cuenta de Vercel: lo publicás vos, o Claude con tu OK.

**Escéptico (06/12):** el filtro para que «las consultas de otras ramas no lleguen al chat» contradice al bot vigente, que toma cualquier tema (familia, sucesiones) y no descarta a nadie: se perdían consultas. Ahora la línea invita a consultar igual y «Otra consulta» abarca todo. Lo de AggregateRating («sanción») exageraba: reescrito. Comprobado: frase fija de la landing, ID de GA4 y rama de medición.
