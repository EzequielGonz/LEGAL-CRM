# Lo que entendimos, para que lo confirmes (20/12)

Para armar esto solo se leyó: no se tocó código, base, producción ni la PC. Las fuentes son tus mensajes textuales (`cerebro/conversaciones/`, del 05/12 al 20/12), `ORDENES.md` (hasta la orden 28), `cerebro/plan-codex-2026-12-19.md`, `cerebro/AHORA.md`, el código de main publicado (`57a551f`) y las tareas que tiene Codex en la PC. Nada de esto se miró en pantalla. Las horas van en hora de Argentina.

## 1. El último punto donde quedamos

| Cuándo | Qué pasó | Fuente |
|---|---|---|
| 19/12 13:08 | Diste el plan de relevo en 5 pasos: Codex, orden 23, orden 24, tanda T0 y T1, y auditar Codex y el TOP10 de OpenCode. Dijiste: «Redes no se tocan. A main solo lo terminado, auditado y visto, con respaldo». | conversaciones 19/12 |
| 19/12 13:52 | «ya publica todo, audita bugs o errores antes de publicar solamente» (orden 27) y «pausa esto del aviso de naksha. déjalo programado para cuando termine codex» | conversaciones 19/12 |
| 19/12 23:40 | Main `1d67d8c`: T0 y T1, órdenes 23 y 24, migración 0716 | AHORA |
| 20/12 00:45 | Main `57a551f`: T2 a T9 más la tanda de diseño. Se controló solo con pruebas de código, sin mirar pantallas. Producción en READY. | AHORA y Vercel |
| 20/12 00:50 | «arreglá el bug de presupuestos también». El arreglo quedó en la rama de trabajo (5 commits y la migración 0717). **No está en main ni aplicado.** | conversaciones 20/12 y git |
| 20/12 04:45 | Codex: tercera corrida de la etapa A, cortada por el límite de uso a los 9 minutos. No terminó nada. | registros de Codex en la PC |
| **20/12 04:46** | **Frenaste todo:** «habiamos hecho un plan, te di bien las instrucciones, no sigas aun, entendamonos». Quedó escrito como orden 28. | conversaciones 20/12 |
| 20/12 04:51 | «relee desde el punto uno… ayudame a darte el objetivo final… no vuelvas nada atrás». Lo entendemos como «no revertir lo publicado». Si quisiste decir otra cosa, correginos. | conversaciones 20/12 |

Las lecturas que cerraban el 11/12 y el 12/12 quedan superadas por esta.

Tu queja de que el contexto era de hace un mes cuadra con lo que se usa al arrancar: `DUENO.md` tiene encabezado del 29/11, `25-panel-completo.md` es del 29/11, el README del mapa de código es del 22/11 y la tabla de frentes de `AHORA.md` es del 04/12.

## 2. El plan vigente, con su estado real

Tu regla del 19/12: «El plan de Codex es el que estamos siguiendo ahora, más lo que nos quedó pendiente a nosotros». El estado de abajo se comprobó en el código de main, no sale de lo que se informó.

| Paso | Estado real |
|---|---|
| 1. Vista previa y dos botones de ingreso, «Panel» y «Empresa autónoma» | El rescate de la vista previa está en main. **Los botones no**: solo existen en la rama de Codex `codex/inicio-3d`, marcada «sin chequeos». Tu corrección «todo en una sola rama con vista previa» no se cumplió: hay dos ramas de Codex y ninguna tiene vista previa. |
| 2. Auditoría del CRM con Gemini | Hecha el 16/12. Sus 5 prioridades están en main: la 1 la publicó Codex, la 2 (antibucle), la 4 (cifras de Autos y Marketing) y la 5 (el contador «Piden hablar con alguien») están integradas, y la 3 se reemplazó al prender la autonomía. |
| 3. Circuito comercial | En main, parcial: el contador «Piden hablar con alguien», «quién cerró y si se derivó» y los botones «con IA». No se vio en pantalla. |
| 4. Diseño de todas las pantallas | A medias en el código y sin mirar (ver punto 4). A Codex solo le dieron el inicio, no todas las pantallas. |
| 5. Oficina, Edificio y ciudad estilo «Night Garden» | **No está.** Solo en la rama `codex/oficina-render`, sin chequeos. Main sigue con la Oficina del 12/12. |
| 6. Arnés que conecte Cerebro, memoria, Graphify, Jarvis y Oficina | Pendiente. Lo único nuevo es «Con IA» en `/perfiles`: deja un borrador y no ejecuta nada. |
| 7. Cerebro como universo y asistente único | El universo está desde el 12/12. El asistente único no: Jarvis, Claude y Claude Code siguen separados. |
| 8. Empresa autónoma | Prendida el 19/12. Lanzó recontactos y campañas reales el 19 y el 20/12. Falta auditarla y pulirla. Sus documentos dicen que las migraciones 0711 y 0712 están «sin aplicar»; no se comprobó en la base. |

| Relevo del 19/12 13:08 | Estado real |
|---|---|
| 1. Codex: leer su chat, sumar las exigencias, juntar los videos y relanzar | Su chat nunca se leyó entero. Los videos nunca los vio, porque cada corrida de Codex arranca sin ese chat. Hubo 3 corridas, todas cortadas. No entregó nada. |
| 2. Orden 23: sin freno de 48 h y reintento a los 4 días | Publicada en `1d67d8c` y ya corriendo en producción |
| 3. Orden 24: tope de 100 por perfil | Publicada en `1d67d8c` |
| 4. T0 y T1 | Publicadas, y también T2 a T9 en `57a551f`. Queda abierto el bug de presupuestos: está arreglado en la rama, sin publicar. |
| 5. Auditar Codex y el TOP10 de OpenCode | Codex no entregó nada que auditar. Del TOP10 de la arena no hay constancia de cierre. |
| Punto 1 del traspaso: recorrer las 8 pantallas en oscuro y claro, PC y celular | **No se hizo.** Se publicó igual, tomando la orden 27 como permiso para no mirar. |

**Contradicciones entre fuentes (manda la más nueva):**

| Tema | La más vieja | La más nueva |
|---|---|---|
| Cuándo publicar | 19/12 03:25 y 13:08: «a main solo lo terminado, auditado y visto» | 19/12 13:52, orden 27: auditar bugs y publicar. **20/12, orden 28:** nada se publica hasta que confirmes, y lo que se da por mejorado se comprueba en pantalla. |
| Modelo de Codex | `DUENO.md` (19/12): Astra en todo, con el render en ultra, «la interfaz en medio y el cierre y los chequeos en bajo» | 20/12: «tareas de codigo no las orquestes con 6.3 astra». `DUENO.md` todavía tiene la regla vieja. |
| Qué va primero | Chat de Codex (12 al 17/12): «primero todo lo visual y lo armado; la empresa autónoma al final» | 19/12: «primero obvio orquestar y terminar todos los errores y primeros pasos que acordamos en codex» |
| Cuánto cambiar el diseño | 27/11: no tan drástico. 12/12: «manteniendo la elegancia y sobriedad», «sin sumar capa capa capa» | La tarea de Codex (19/12, sacada de su chat) le da «libertad creativa para replantear integralmente». **No está resuelto: es la pregunta 2.** |
| Edificio y Oficina | 12/12 a la madrugada: «NO, solo oficina, que cuando entres sea un edificio» | 12/12 09:13: el edificio es la estructura central (100 agentes más) y la Oficina un complemento (30 más); «agrandar ambos» |
| Codex permitido | Orden 20 (11/12): «Codex (OpenAI) no: es pago» | 12/12: «TENGO USO EN CHATGPT PODEMOS EXPLOTARLO»; 19/12: Codex exclusivo para el render. La orden 20 todavía dice lo viejo. |
| Variable de Marketing | 19/12 03:33, vos: «ya cargue la variable y meta lo reconoció» | La lectura del 20/12 da que sigue faltando `WHATSAPP_MARKETING_APP_SECRET`, con 95 eventos de firma inválida. Se revisa en Vercel, no hace falta preguntarte. |
| Barra del celular | El traspaso (c) decía que había que preguntarte qué destino pasaba a «Más» | Se publicó con Resultados en «Más» sin consultarte |
| Crédito de las IA | 11 y 12/12: la clave de Claude cargada, con tope de USD 120 | Chat de Codex: «sin crédito en la API de Claude»; Gemini dio error 402 el 19/12. Hay que comprobarlo, no preguntarte. |

## 3. Lo que buscás de verdad, por área

| Área | Tus palabras |
|---|---|
| El panel como base | «el diseño, tipografia, colores raros, demasiado texto o 0 funcionalidades, sigue igual… tocas una tarjeta y no hace nada… ese deberia ser el "acceso directo"» (12/12). «diseño acorde, fino, pulido, lindo, sin sumar capa capa capa capa... mejorar la velocidad» (12/12). «que sirvan las cosas que tienen que servir y que no esten de decoracion» (05/12). «la salud del sistema esta super escondida» (11/12). |
| Diseño | «manteniendo la elegancia y sobriedad pero siempre animaciones y todo ultra premium» (12/12). «fondo quieto muy superpuesto y generico, todos los botones muy iguales… una animacion muy sutil» (12/12). Sobre el estilo del 22/11: «reversionalo, dale mas vida funciones mas prolijidad, mas accesibilidad, mas entendible, didactico» (11/12). |
| Inicio 3D | «que clickees la pantalla y te sumerja en el codigo de inicio» (19/12), con estilo Lit Room y dos botones, Panel y Empresa autónoma |
| Oficina y Edificio | «ANTES PODIAS ENTRAR, CAMINAR, BAJARON DEMASIADA CALIDAD EN TODO» (12/12). «el poder recorrer, hablar con los agentes… y bien renderizado» (12/12). Puerto Madero, cartel de Grupo Kocos, el lago y dos Ferrari 458 (12/12). «cada area con interior de oficina de otro estilo» (12/12). «TIENE UN BORDE NEGRO… EL MOUSE ES RARO» (12/12). Night Garden «incluso mas realista» (19/12). |
| Empresa autónoma | «que funcione solo no que me esten esperando a mi, que me ayuden y tambien me hagan ganar plata, sino es pura decoracion» (12/12). «QUE TRABAJEN 247» (12/12). |
| Cerebro, arnés y orquestador | «es como que nada se conecta con nada ni al mismo panel» (12/12). «un orquestador para ese arnes, como un cerebro y el resto es el cuerpo, literalmente» (12/12). «MUY IMPORTANTE EL ARNES… SINO ES TODO DECORACION» (12/12). |
| Claude en el panel | «que sea literalmente como este chat… acceso a todo, y pueda hacer cambios, no solo lectura» (11/12). «simplificalo en uno solo» (11/12). «te limita con presupuesto… no podes simplificar con pasar a otra sesion desde un boton» (12/12). «agregarle gemini y que se fusionen, piensen y razonen juntos» (12/12). |
| Jarvis | «que jarvis pueda responder CUALQUIER pregunta no solo relacionado al panel» (05/12). Sobre usar Claude de respaldo: «si sumalo.» (11/12). |
| Bots | «una sola linea que responda todo… sumale sin borrar ni editar nada, como abordar casos penales» (11/12). «arreglar mucho el laboratorio de bots y armar un departamento especifico para el entrenamiento» (12/12). |
| Campañas | «ese freno sacalo… que se vuelva a intentar en 4 dias» y «100 mensajes de tope maximo a cada perfil» (19/12). «no pauses las campañas… relanzalas sin tocar parametros» (19/12). El seguimiento de captados con cita y avisos el día antes y una hora antes: «ESTO ES PARA TODOS LOS RUBROS» (05/12). |
| Redes | «no publiquemos nada de lo que esta armado, redes despues nos encargamos» (19/12). «no tomes como referencia el feed actual… estan horribles» (19/12). Más adelante: «UN DEPARTAMENTO SOLO PARA REDES… PARA HACERNOS VIRALES» (12/12). |
| Forma de trabajar | «leyeras todo y buscaras el ultimo punto donde nos quedamos» (20/12). «dales tareas cortas y roles súper especificos» (19/12). «no me hagas tareas larguisimas» (12/12). «Contestame corto, con tablas» (19/12). «por que publicaste si no habia terminado?» (12/12). |

## 4. Lo que se dio por hecho y no está en main

| Lo que se dijo | Lo que hay de verdad |
|---|---|
| Dos botones de ingreso | No están: solo en la rama de Codex, sin chequeos |
| Inicio 3D Lit Room. `AHORA.md` dice «Codex relanzado» | No está. Codex corrió 9 minutos, se cortó y nunca terminó. |
| Oficina estilo Night Garden | No está: solo en la rama de Codex |
| Radio único de 12 px | A medias: quedan más de 130 radios sueltos en el CSS y 74 `rounded-2xl` |
| Movimiento de 300 ms como máximo | A medias: quedan decenas de duraciones de 0,4 a 8 s. Una parte son escenas 3D y bucles que se dejaron a propósito. |
| Un solo brillo | A medias: siguen `m-brillo-pasa` y `czBrillo` |
| El Cerebro como núcleo de «TODO el panel» | A medias: la bitácora la escriben 4 archivos; Hoy, Chats y Campañas no la usan |
| Arnés y asistente único | No están |
| Jarvis con Claude de respaldo (orden 19) | No está: si Gemini no tiene crédito, Jarvis devuelve 503. Los bots sí tienen el respaldo. |
| Recorrido visual antes de main | No se hizo |
| Escena «Edificio ultra HD» del 11/12 | Probablemente no se ve: el archivo solo lo importa otro archivo que no se monta |
| Documentos de estado al día | No: `AHORA.md`, `07-estado-verificado.md`, `DUENO.md`, `25-panel-completo.md` y los mapas de Graphify son viejos |

**Sí está en main**, en el código y sin mirar en pantalla:
- el contador «Piden hablar con alguien»;
- «Mi trabajo», «Con IA» y «Empresa»;
- quién cerró y si se derivó;
- los botones «con IA»;
- los atajos;
- foco visible y letra de 12 px como mínimo;
- «Para tu OK» de la Oficina;
- un solo botón de Claude;
- el modo tutorial;
- las órdenes 23 y 24.

## 5. Qué contexto tenía Codex y qué le faltaba

- **Contexto viejo.** Sus tareas parten del 19/12 a la mañana (última edición 19/12 18:30). Leen un `ORDENES.md` que llega hasta la orden 25, sin la 26, la 27 ni la 28, y un `DUENO.md` con encabezado del 29/11. La tarea de la Oficina arrastra pedidos del 12/12.
- **Lo que nunca le pasamos:**
  - el plan de 8 pasos;
  - `AHORA.md`;
  - tus mensajes de `conversaciones/`;
  - el traspaso (c) (la última corrida lo leyó por su cuenta);
  - `referencias-DESIGN-1212.md`;
  - el dossier de diseño con tu corrección del 27/11;
  - las skills de diseño que pide `DUENO.md`.
- **Lo que le falta del plan y de tus pedidos:**
  - una sola rama con vista previa;
  - el diseño de todas las pantallas;
  - el arnés;
  - el Cerebro;
  - la empresa;
  - el motor de publicaciones «desde el conocimiento sobre diseño 3d motion, 4d» (19/12);
  - los videos de referencia: está roto, nunca los vio.
- **Lo que hizo mal:**
  - Nunca cerró una tarea: no corrió tipos, lint, build ni pruebas, y no escribió informe.
  - Las etapas B (botones, teclado, accesibilidad, celular) y C (chequeos e informe) también se lanzaron con Astra.
  - Armó dos páginas de prueba bajo `/iconos/`, que **no piden login**. No pueden llegar a main.
  - En la Oficina escondió el interruptor de Claude, aunque la tarea decía «solo lo visual».
  - Cambió la lógica del vuelo de cámara sin prueba que lo cubra.

## 6. Reparto de modelos según vos

| Tarea | Modelo |
|---|---|
| Render, 3D y diseño visual: inicio, Oficina, Edificio, motor de publicaciones | Codex con GPT-6.3 Astra. «no todos en ultra, solo para las tareas más necesarias quizás renderizado» (19/12). |
| Código: lógica, botones, teclado, accesibilidad, pruebas, chequeos e informe | **Nunca Astra.** «esas tareas correlas con otro modelo» (20/12). Cuál, ver la pregunta 3. |
| Criterio, decisiones, código importante y auditoría | Modelo de primer nivel con un segundo revisor (orden 4) |
| Lo mecánico y el texto simple | Modelo chico o los gratis de OpenCode, con auditoría. «subi algunos mas para texto… bajando el modelo segun lo que se necesite» (11/12). Ojo: el 19/12, en OpenCode, Nemotron dio 2 respuestas útiles de 22, y DeepSeek y MiMo no tenían cupo. |
| Tareas livianas de la Oficina | Gemini (12/12) |
| La regla general | «usa lo grande para lo grande y lo chico para lo chico» (20/12). Muchos subagentes, con tareas cortas y rol, modelo y esfuerzo justos (19/12). |

## 7. Preguntas que solo vos podés contestar

1. **El objetivo final en una frase.** Nuestra propuesta: «Un panel que capte y venda solo en los 4 rubros, simple y rápido de usar, con la empresa de agentes como mano derecha que ejecuta sin esperarte, todo conectado por el Cerebro, y con un inicio y una Oficina 3D de nivel premium». ¿Es eso? ¿Qué le cambiás y qué va primero?
2. **Diseño:** ¿lo mejoramos fuerte sobre lo que hay (27/11 y 12/12, con elegancia y sin capas) o le das libertad para replantearlo entero, como tiene Codex desde su chat?
3. **El «otro modelo» para código:** ¿Claude con subagentes (grande para criterio, chico para lo mecánico), otro modelo dentro de Codex (¿cuál?) o los gratis de OpenCode para lo básico?
4. **Videos de referencia, incluido «Interview Scope»:** Codex nunca los vio y acá no hay copia. ¿Los podés dejar como archivos en una carpeta de la PC?
5. **Cómo vamos a medir «bien hecho»:** ¿qué 3 pantallas o funciones mirás primero para decir «ahora sí»? Todavía no hay capturas de lo publicado el 20/12.

No se propone ejecutar nada hasta que confirmes (orden 28).

