# litroom

El selector Panel / Empresa autónoma se perdió en el ingreso: vive en `inicio-3d.tsx`, que no monta ninguna pantalla, y después del PIN se navega directo. El PIN funciona sin WebGL y con movimiento reducido (formulario plano), pero en ese modo tampoco hay destinos y no siempre vuelve el foco tras un rechazo. «Ingresar» queda angosto en celular horizontal y «Ingresando…» desborda en táctil; en una maqueta aislada se arregla con una línea de CSS. El parche de Codex no hace falta aplicarlo: solo sirven sus dos textos descriptivos. Fuera del plan hay algo grave: `?next=` permite redirigir a un sitio externo después del PIN.

## LIT-1 · confirmado

- **Plan:** El selector de dos destinos se perdió: sigue en la presentación anterior y el ingreso activo navega directo después del PIN (p. 13).
- **Evidencia:** Los dos botones están en src/components/inicio/inicio-3d.tsx:290-299. Solo lo importa entrada-inicio.tsx:28, y a EntradaInicio no lo importa nadie (se sacó de /perfiles en 6da42c8d). El ingreso hace window.location.assign(destino) en src/components/acceso/ingreso-pin.tsx:79-86. inicio-politica.test.ts:61-73 pasa sobre ese código archivado. El dueño pidió los botones el 19/12 (cerebro/conversaciones/2026-12-19.md:310; plan-codex-2026-12-19.md:8). La consigna del PIN los dejó afuera (plan-ola3-2026-12-21.md:55-58).
- **Qué hacer:** Preguntar primero, porque cerebro/OBJETIVO.md:9 (21/12) dice «al acertar, la cámara entra al panel completo». Si siguen, mostrar el selector en ingreso-pin.tsx entre el PIN correcto y la navegación, en Lit Room y en plano. «Panel» respeta `next` (rotulado «Volver a la ficha» si viene de una). No remontar Inicio3D. (tamaño mediano, riesgo medio, toca solo_pantalla)
- **Refutador:** se sostiene. El hecho es cierto. Los botones están en src/components/inicio/inicio-3d.tsx:296-297; a Inicio3D lo carga solo src/components/inicio/entrada-inicio.tsx:28 y a EntradaInicio no lo monta nadie (tests/unitarias/retoque-visual-1012.test.ts:174 incluso exige que /perfiles no la monte). El ingreso activo navega directo: src/components/acceso/ingreso-pin.tsx:77-88. Falta contexto para decidir. Sin `next`, el destino es /inicio, que redirige a /perfiles (src/app/inicio/page.tsx:16). Ahí ya hay «¿Con qué perfil trabajás?» (src/app/perfiles/page.tsx:61), acceso a Oficina (src/components/perfiles/accesos-centrales.tsx:14) y la vista «Empresa» (src/components/perfiles/centro-trabajo.tsx:25 y 295). Un selector después del PIN sumaría una segunda elección seguida, y el objetivo se queja de «demasiados pasos» (cerebro/OBJETIVO.md, sección El panel). «Panel» tampoco tiene un destino único: /hoy en el pedido del 19/12 (cerebro/conversaciones/2026-12-19.md:310), /perfiles en src/lib/inicio/politica.ts:14.

## LIT-2 · parcial

- **Plan:** «Empresa autónoma» tiene que abrir un espacio «En preparación», sin encender nada ni caer en la Oficina de mantenimiento.
- **Evidencia:** No existe src/app/empresa; DESTINO_EMPRESA es '/oficina' (src/lib/inicio/politica.ts:15) y así lo anotó el pedido del 19/12. Entrar a la Oficina no enciende la empresa: empresa-tablero.tsx:88-97 solo refresca con GET, y el POST a latido (línea 125) está en correrTurno. OBJETIVO.md:33-35 define la empresa como algo aparte, a planear más adelante.
- **Qué hacer:** Decidir el destino del segundo botón: /oficina (19/12) o una pantalla de solo lectura «En preparación» (propuesta del 23/12). Va junto con LIT-1. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. «Parcial» es correcto. No existe src/app/empresa y DESTINO_EMPRESA es '/oficina' (src/lib/inicio/politica.ts:15). Entrar a la Oficina solo lee: src/app/oficina/page.tsx:36 llama a leerOficina y estadoEmpresa, y src/components/oficina/empresa-tablero.tsx:80-100 refresca con GET. El PATCH (línea 107) y el POST a latido (línea 125) salen de acciones del usuario. El informe omite un dato en contra de «En preparación»: cerebro/plan-codex-2026-12-19.md:14 y :33 anotan que la autonomía prendida el 19/12 reemplazó la idea de un botón inactivo. A favor de esperar está cerebro/OBJETIVO.md:33, que la deja para planear a futuro. /oficina no es de solo lectura: desde ahí se enciende la empresa y se corre un turno.

## LIT-3 · parcial

- **Plan:** Alternativa ligera: mismo PIN y destinos con movimiento reducido, sin WebGL o si falla la escena.
- **Evidencia:** El PIN ya está resuelto. El formulario plano es el render inicial (ingreso-pin.tsx:102-108). La escena no se intenta con movimiento reducido, sin WebGL, GPU por software, ahorro de datos o dentro de un marco (ingreso-pin.tsx:43; politica.ts:47-51). Vuelve al plano si se pierde el contexto, falla la carga o se activa reducir movimiento (ingreso-pin.tsx:53-65). El hook es compartido, así que los dígitos se conservan. Destinos no hay en ningún modo.
- **Qué hacer:** Ninguna para el PIN; los destinos se resuelven con LIT-1. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Verificado: formulario plano por defecto (src/components/acceso/ingreso-pin.tsx:102-108), escena no intentada (línea 43 y src/lib/inicio/politica.ts:47-51), vuelta al plano por pérdida de contexto, falla de carga o reducir movimiento (líneas 53-65). El PIN vive en el hook compartido (línea 16 y usar-ingreso-pin.ts:15), así que los dígitos se conservan. No hay destinos en ningún modo. Es lectura de código, sin prueba en la app levantada.

## LIT-4 · parcial

- **Plan:** Recuperar el foco si hay rechazo (p. 13 y caso «PIN y regreso» de la p. 26).
- **Evidencia:** El foco solo se repone en Lit Room (ingreso-pin.tsx:35, condición enEscena). En el plano, si se envía con el botón, este queda disabled (pin-login-form.tsx:79), tras el error el PIN se vacía y nadie devuelve el foco al campo. Con Enter el foco queda en el campo (readOnly, línea 66). Deducido del código, no probado en navegador.
- **Qué hacer:** En ingreso-pin.tsx:35 sacar `enEscena &&`. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** se sostiene. src/components/acceso/ingreso-pin.tsx:35 exige `enEscena`. En el plano el botón queda disabled al enviar y también tras el error, porque el PIN se vacía (pin-login-form.tsx:79; usar-ingreso-pin.ts:29), y no hay otra llamada a focus. El commit dc302ccb agregó esa condición sin explicar por qué excluye el plano. Sacar solo `enEscena &&` alcanza: el ref `campo` es el mismo en los dos formularios (líneas 103 y 106) y para entonces el campo ya no está readOnly. Efecto a mirar: en celular puede reabrirse el teclado del sistema tras el error. No probado en navegador.

## LIT-5 · ya_resuelto

- **Plan:** El ingreso funcional no espera al 3D, hace una sola solicitud y el viaje se puede saltear.
- **Evidencia:** El plano sirve hasta que la escena pinta, y no cambia de vista si hay un envío en curso (ingreso-pin.tsx:69-75). El ref `ocupado` evita el doble envío (usar-ingreso-pin.ts:34-44 aprox., fetch en línea 46). El vuelo dura 280 ms (src/components/inicio/recorrido.ts:8), así que un botón de saltear casi no aporta.
- **Qué hacer:** ninguna (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Verificado: cambio de vista frenado si hay envío (ingreso-pin.tsx:72), `ocupado` evita el doble envío (usar-ingreso-pin.ts:36 y 42, fetch en 46), vuelo de 280 ms (src/components/inicio/recorrido.ts:8). Matiz: el modo plano espera más que el 3D, 480 ms antes de navegar, y 0 con movimiento reducido (ingreso-pin.tsx:84-86). El botón de saltear que pide el plan (p. 13) no existe; no agregarlo es un criterio razonable, no algo ya hecho.

## LIT-6 · falso

- **Plan:** Después del PIN nunca se reenvía a un destino externo indicado por el enlace.
- **Evidencia:** safeNextPath (src/lib/acceso/pin.ts:404-409) solo rechaza lo que no empieza con '/', y '//', '/api' y '/login'. Deja pasar '/\\sitio' y '/<tab>/sitio'. Comprobé con new URL() en Node que ambos resuelven a https://sitio/. La ruta lo devuelve (api/acceso/ingresar/route.ts:102) y el cliente hace window.location.assign (ingreso-pin.tsx:79). La prueba actual (acceso-y-webhooks.test.ts:62-63) no cubre esos casos. src/ es igual a producción.
- **Qué hacer:** En safeNextPath, rechazar barras invertidas y caracteres de control, resolver contra un origen ficticio y exigir el mismo origen; sumar los casos a la prueba. (tamaño chico, riesgo alto, toca permisos)
- **Refutador:** se sostiene. Confirmado. src/lib/acceso/pin.ts:404-409 no filtra barra invertida ni caracteres de control. Repetí la prueba con new URL() en Node: '/\\ej.invalid', '/<tab>/ej.invalid' y '/<salto>/ej.invalid' resuelven a https://ej.invalid/. No hay otra guardia: login/page.tsx:31 pasa `next` crudo, route.ts:102 lo devuelve e ingreso-pin.tsx:79 lo asigna. Solo se dispara con un PIN correcto. Dos correcciones a la acción. 1) Tiene que devolver el texto original y no la ruta normalizada: '/.//ej.invalid' pasa la prueba de mismo origen, pero su pathname es '//ej.invalid', que reabre el agujero. 2) El proyecto ya rechaza la barra invertida en destinoSeguro (src/lib/perfil-ruta.ts:145-149) y volverSeguro (src/lib/navegacion.ts:11-13), pero ninguna filtra tabulación ni salto de línea: no sirve copiarlas tal cual. Además no está fuera del plan: la p. 13 dice «Nunca reenviar a un destino externo indicado por el enlace».

## LIT-7 · confirmado

- **Plan:** «Ingresar» pide 61 px y mide 42 px en 568×320, y 52 px en 667×375 (p. 5 y 13).
- **Evidencia:** ingreso-pin.module.css:94-99 limita el teclado horizontal a min(230px, 29%) en 3 columnas (:72-77), e Ingresar ocupa una. Maqueta aislada con ese CSS en Chrome táctil: 42,9 px en 568 y 52,5 en 667, alto 48, y el texto pide 66 px con la tipografía de Linux (61 según el plan). En 844×390 mide 64,7 y queda justo. En vertical mide 84 a 95 y entra.
- **Qué hacer:** Dentro de @media (any-pointer: coarse), agregar `grid-column: 1 / -1` a `.acciones .ingresar`. En la maqueta queda entre 145 y 300 px sin desbordes. El teclado crece 56 px y en 568×320 queda a 4 px del borde superior: mirarlo en un celular real y ver que no tape el monitor. (tamaño chico, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. El diagnóstico es correcto, la acción propuesta rompe algo. Medí en Chrome táctil con el CSS real (ingreso-pin.module.css:72-99): Ingresar mide 42,9 px en 568×320, 52,5 en 667×375 y 64,7 en 844×390, y el contenido pide 66, así que en 844×390 también desborda por poco. Con `grid-column: 1 / -1` el panel pasa de 236 a 292 px de alto. Es position: fixed con 24 px abajo (líneas 37-40), sin desplazamiento: necesita 316 px de alto visible. En 640×280, alto posible en un celular de 360 px con barras del navegador, hoy entra (borde en +20 px) y con el cambio queda en -36 px, con la fila 1-2-3 cortada en -26 px. En 568×320 queda a 4 px, sin margen para esas barras.

## LIT-8 · confirmado

- **Plan:** En las seis vistas táctiles «Ingresando…» desborda el botón.
- **Evidencia:** formulario-lit-room.tsx:67-68 pone la palabra entera en el botón de una columna. En la maqueta pide 102,5 px contra 84-95 en vertical y 43-65 en horizontal. El formulario plano usa ancho completo (pin-login-form.tsx:79).
- **Qué hacer:** Alcanza con la fila completa de LIT-7 (en la maqueta el mínimo es 143 px); no hace falta acortar la etiqueta. (tamaño ninguno, riesgo bajo, toca solo_pantalla)
- **Refutador:** NO se sostiene como estaba. El desborde es cierto: «Ingresando…» (formulario-lit-room.tsx:67-68) pide 104 px contra 82 a 93 disponibles en vertical y 41 a 63 en horizontal, en la misma medición. No se sostiene que «alcanza con la fila completa de LIT-7» ni el tamaño «ninguno»: en horizontal esa fila corta el teclado en pantallas bajas. Si ahí se conserva una columna, el estado ocupado sigue sin entrar. El plan (p. 13) pide probar una etiqueta breve con indicador y nombre accesible estable.

## LIT-9 · parcial

- **Plan:** El parche de Codex (docs/rescate-pc-2412/inicio-3d-codex-2012.patch) nunca llegó a GitHub: ¿qué aporta y sigue haciendo falta?
- **Evidencia:** Toca solo Inicio3D, hoy sin montar. `git apply --check`: el CSS aplica y el TSX no. Su paso a selector sin escena ante fallo o pérdida de WebGL ya está cubierto por pasarALiviano (inicio-3d.tsx:149-159) y la sonda (:252-256). Lo único nuevo son las descripciones bajo cada botón («Tu trabajo diario, chats y campañas.» y «Oficina, tareas y decisiones de los agentes.»), su aria-labelledby/aria-describedby y el ajuste de texto en el CSS.
- **Qué hacer:** No aplicarlo y conservarlo archivado. Si se rehace el selector (LIT-1), copiar las descripciones y el patrón aria. El segundo texto presupone /oficina: ajustarlo según LIT-2. (tamaño ninguno, riesgo bajo, toca nada)
- **Refutador:** se sostiene. Repetí `git apply --check -v`: el CSS aplica con 4 líneas de corrimiento y el TSX falla en la línea 97. Lo funcional del parche ya está en src/components/inicio/inicio-3d.tsx:149-159 (pasarALiviano), 252-256 (sonda) y 257-262 (carga con catch). Si montarEscena falla al vuelo, la limpieza posterior de elegir() (líneas 143-147) libera la escena, así que ese caso también está cubierto. Quedan como novedad las dos descripciones, sus aria y el ajuste de texto en el CSS. El componente está archivado (línea 54).

## LIT-10 · confirmado

- **Plan:** Convertir el recorrido del PIN (error, segundo intento, pérdida gráfica, foco, destinos) en pruebas repetibles (0C).
- **Evidencia:** tests/unitarias/ingreso-pin.test.ts solo prueba limpiarPin y pinValido. retoque-visual-1012.test.ts:167-179 compara texto del código fuente, e inicio-politica.test.ts:9 prueba la elección de modo. Nada cubre foco, pérdida de contexto ni navegación posterior.
- **Qué hacer:** Sumar un recorrido en navegador con la API de ingreso simulada, sin PIN real, que cubra LIT-3, LIT-4, LIT-7 y los destinos. (tamaño mediano, riesgo bajo, toca otro)
- **Refutador:** se sostiene. tests/unitarias/ingreso-pin.test.ts solo prueba pinValido y limpiarPin; retoque-visual-1012.test.ts:167-179 compara texto del código; inicio-politica.test.ts:9 prueba la elección de modo y :61-73 los destinos de la presentación archivada. No encontré prueba de foco, pérdida de contexto ni navegación. Dos ajustes: el recorrido debe incluir altos visibles reducidos en horizontal (LIT-7), y el caso de los destinos espera la decisión de LIT-1.

## Fuera del plan

- Redirección abierta después del PIN: src/lib/acceso/pin.ts:404-409 acepta `next` como '/\\sitio' o '/<tab>/sitio', que el navegador resuelve como sitio externo; llega por api/acceso/ingresar/route.ts:102 y se navega en src/components/acceso/ingreso-pin.tsx:79. Un enlace /login?next=/%5Csitio puede llevar a una pantalla falsa que vuelva a pedir el PIN (detalle en LIT-6).

## Lo que sumó el refutador

- El arreglo de LIT-7 introduce una regresión: el teclado es position: fixed y sin desplazamiento (src/components/acceso/ingreso-pin.module.css:37-43 y 72-99). Al pasar de 236 a 292 px, con menos de 316 px de alto visible se corta arriba. En 640×280 hoy entra completo y con el cambio pierde la fila 1-2-3.
- Con 232 px de alto visible (568×232) el teclado actual ya se corta: la primera fila empieza en -18 px. Lo medí con el CSS real en una maqueta, no en un celular. El problema en horizontal es también de alto, no solo de ancho (ingreso-pin.module.css:37-43).
- La pantalla a la que se llega después del PIN ya cubre buena parte de los dos destinos: /inicio redirige a /perfiles (src/app/inicio/page.tsx:16), que muestra la elección de perfil (src/app/perfiles/page.tsx:61), «Oficina» (src/components/perfiles/accesos-centrales.tsx:14) y la vista «Empresa» con enlace a la Oficina (src/components/perfiles/centro-trabajo.tsx:25 y 295). Hay que decírselo al dueño antes de sumar otro paso.
- Hay cuatro validadores de rutas internas con reglas distintas: src/lib/acceso/pin.ts:404, src/lib/perfil-ruta.ts:145, src/lib/navegacion.ts:11 y src/lib/indicadores.ts:178. Los tres últimos rechazan la barra invertida, pero ninguno los caracteres de control. Conviene una sola función compartida con sus pruebas. No comprobé si en esos tres se puede explotar.
