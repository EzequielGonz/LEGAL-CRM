# Civil responde lo penal · Jarvis sin cortes (11/12)

Rama `p5/civil-jarvis`. Dos commits: `282d009` (Civil y Penal) y `748af47` (Jarvis). Sin push, sin tocar la base y sin aplicar migraciones.

| Estado | Civil y Penal | Jarvis |
|---|---|---|
| Especificado | Orden 18 del 10/12 | Pedido del 11/12 (41 «tiempo agotado» y 402 de Gemini) |
| Implementado | Sí, en esta rama | Sí, en esta rama |
| Probado | Pruebas unitarias, typecheck y lint | Pruebas unitarias, typecheck y lint |
| Publicado | No (sin push ni deploy) | No |
| Habilitado | No | No |

## 1 · Civil responde también lo penal (orden 18)

### Qué cambió

- **Una sola línea de Meta, la de Civil.** Lo que llega por el número, la página o la cuenta de Penal sigue entrando en Civil (`areaDeEntradaMeta`). El bot no contesta por el número de Penal y su conexión no se ofrece para plantillas ni para asignar.
- **Penal no se unifica ni se archiva.** Se revirtió lo que lo escondía (commits `c7cd740` y `5cc65f9`). Penal vuelve a estar en:
  - el filtro de Chats;
  - los selectores de bases, estudios, agentes y horarios;
  - Configuración › Líneas;
  - Celular › Campaña;
  - Jarvis.
- **La migración 0666 no se aplica.** Tiene en su primera línea «NO APLICAR: orden 18 del 10/12», con el motivo. No se borró.
- **El agente de Civil sabe lo penal** (`src/lib/juridico/rama-penal.ts`, sumado a `criterioDelRubro` solo para Civil). Todo sale de lo que ya existía para Penal (la semilla del agente Penal, el conocimiento `juridico_penal` y las fichas O045, O046 y O047):
  - tipos de causa;
  - urgencias, que se derivan sin cuestionario;
  - admisión penal de a una pregunta por vez: quién consulta, qué pasó, en qué etapa está, dónde y si ya tiene abogado;
  - criterio para derivar;
  - confidencialidad;
  - lo que nunca dice: no promete resultados ni da montos ni cuotas, no dice qué declarar y no opina sobre la culpa.
- **Marca penal sin migración.** Herramienta nueva `marcar_consulta_penal`, solo para Civil:
  - deja en `contacts.qualification_data` estos datos: `rama: "penal"`, `tema_legal: "penal"`, `derivar_a: "abogado penal"`, el rol, el tipo de causa, la etapa y si es urgente;
  - agrega en las notas la línea «[Penal] … derivar al abogado penal», una sola vez;
  - el área sigue siendo Civil.
- **Respaldo automático.** Si el modelo no usó la herramienta pero el tema es penal, la marca se pone igual antes de captar, cerrar o escalar.
- **Aviso al dueño.** El aviso de caso cerrado suma la línea «Rama: PENAL · derivar al abogado penal» y agrega «· URGENTE» cuando corresponde.

### Cómo se ve

- **Agentes:** están los dos agentes, Civil y Penal. El texto aclara que el de Civil atiende la línea y responde también lo penal.
- **Chats:** el filtro vuelve a decir «Civil y Penal / Civil / Penal».
- **Configuración:** hay dos editores de horarios, uno de Civil y otro de Penal. En Líneas, la de Penal se rotula «Penal (sin uso en Meta)».
- **Ficha del contacto:** una consulta penal que entró por Civil muestra en los datos `rama: penal` y `derivar_a: abogado penal`, y en las notas la línea «[Penal]».

## 2 · Jarvis

### Qué cambió

- **Límite por llamada.** Cada llamada a Gemini se corta a los 15 s; el corte es real, con `abortSignal`.
- **Límite total.** La charla entera tiene 40 s, por debajo de los 60 s que permite la ruta. Si no queda margen para otra vuelta, no se intenta.
- **Contexto más chico y consultas en paralelo:**
  - al modelo van los últimos 10 mensajes, con los viejos recortados a 1200 caracteres (antes iban 16 de 4000);
  - lo que devuelve cada herramienta se recorta: hasta 25 elementos y 8000 caracteres;
  - las herramientas de una misma vuelta corren en paralelo.
- **Parte del día:**
  - cada lectura tiene un límite de 5 s, así una lectura de Meta o de la base que se cuelga ya no frena el parte;
  - con Gemini sin crédito no se intenta redactarlo con IA, y el parte suma la línea «La IA está sin crédito… el parte sale con los números del panel, sin IA»;
  - el plazo vencido y el 402 quedan anotados como aviso en el registro, no como error.
- **Sin Gemini, Jarvis contesta igual** (`src/lib/jarvis/sin-ia.ts`). Vale para el 402, el tiempo agotado y cualquier otra falla; antes solo cubría el 402 y lo demás daba el error 502. La respuesta trae:
  - una línea que dice si la IA está sin crédito o caída;
  - «Responder a N personas (las mismas de Hoy)»;
  - los captados de hoy y los que quedan sin derivar;
  - las campañas pausadas con su motivo en palabras simples, por ejemplo «llegó al límite diario»;
  - una tarjeta con esas tres cifras.
  En «Los cuatro perfiles» va un bloque por perfil y nunca se suman perfiles distintos.
- **«Esperan» igual que en Hoy.** El hallazgo de alta gravedad ya estaba resuelto en el parte (commit `742d219`). Faltaba la herramienta `resumen_perfil` del chat, que hablaba de «piden una persona» (`requiere_humano`): ahora también devuelve `esperan_respuesta` con la misma lista que Hoy. Si no se puede leer, Jarvis lo dice y no cuenta cero.

### Cómo se ve

Si Gemini no está, Jarvis responde, por ejemplo:

> La IA está sin crédito (Gemini pide recargar en AI Studio): te contesto con los números del panel.
>
> Responder a 3 personas (las mismas de Hoy). Hoy se captaron 2 personas. Hay 1 captado sin derivar. Hay 2 campañas pausadas: «ART Graves» (llegó al límite diario); «Despidos» (Meta frenó envíos para cuidar la calidad de la línea).

Debajo aparece la tarjeta «El panel ahora (sin IA)».

## Qué se probó

| Chequeo | Resultado |
|---|---|
| `npm run typecheck` | Verde |
| `npx tsc -p tests/tsconfig.json --noEmit` | Verde |
| `npm run lint` | Sin avisos ni errores |
| Suite unitaria | 1440 de 1440 (antes 1422; se sumaron 18) |

Pruebas nuevas:

- **`tests/unitarias/civil-penal-1112.test.ts`** (8 pruebas):
  - una consulta penal por Civil se reconoce, se marca y el aviso dice penal;
  - una urgente se marca urgente;
  - una civil (despido, ART, choque, sucesión, «penalidad») sigue igual;
  - el prompt de Civil trae el saber penal y el de Penal o Marketing no;
  - las herramientas de Civil traen `marcar_consulta_penal`;
  - el texto no habla de cuotas, montos ni promesas;
  - la 0666 dice «NO APLICAR» en la primera línea.
- **`tests/unitarias/jarvis-sin-ia-1112.test.ts`** (10 pruebas):
  - la respuesta sin Gemini, con sin crédito, tiempo agotado y caída;
  - los datos que no se pudieron leer se dicen y no cuentan como cero;
  - en «Los cuatro perfiles» va un bloque por perfil;
  - el conteo de esperan da la misma N en Hoy, el parte, la respuesta sin IA y la herramienta;
  - el motivo de la falla;
  - los plazos;
  - el contexto liviano;
  - los motivos de pausa.

Se pusieron al día con la orden 18 las pruebas viejas que afirmaban «Penal archivada»: `linea-unica-juridico`, `arreglos-0612-plantillas-integracion` y `arreglos-2211-penal-y-lineas`.

## Qué no se probó

- **Nada contra la base real ni contra Gemini.** No se hizo build, deploy ni prueba en Preview (comparte base y líneas con producción).
- **No se vio la pantalla.** No se comprobó cómo se ven el filtro de Penal, los dos horarios ni la respuesta de Jarvis sin IA. La tarjeta usa el tipo «estado», que ya existía.
- **No se midió en producción si bajan los «tiempo agotado».** Los 41 errores no se pudieron ver desde acá (no hay acceso a los registros de Vercel). El arreglo ataca las dos causas posibles: la llamada a Gemini sin límite y las lecturas sin límite. Conviene mirar los registros después de publicar.
- **No se comprobó en una charla real que el modelo use `marcar_consulta_penal`.** Por eso existe el respaldo automático antes de captar, cerrar o escalar.
- **Penal en la base no se tocó.** Si alguien ya aplicó la 0666 a mano, Penal quedaría archivado en la base y estos cambios no lo deshacen. Antes de publicar, conviene comprobar en la base que la 0666 no figura como aplicada.
