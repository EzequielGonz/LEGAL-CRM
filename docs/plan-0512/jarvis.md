# Jarvis único · entrega del 05/12

Rama `p5/jarvis`. Pedido: A2 + B3 + orden del dueño del 05/12. Hay un solo Jarvis, con dos alcances que se eligen a la vista. Responde cualquier pregunta, lee adjuntos, propone reabrir chats con plantilla y deja los cambios de código esperando el permiso del dueño. El «asistente general» se retiró de menús y textos: se archivó, no se borró.

Estado: **implementado y probado en la copia** (typecheck, lint y pruebas unitarias). **No está publicado ni habilitado.** Las migraciones 0685 y 0686 no se aplicaron a la base real.

## Qué cambia, pantalla por pantalla

### 1. Jarvis dentro de un perfil (la hoja que se abre con el orbe o con Ctrl+J)

| | Antes | Después |
|---|---|---|
| Arriba, debajo del nombre | Nada para elegir: Jarvis veía solo el perfil abierto | **«Qué mira Jarvis»**, con dos opciones: **«Este perfil · Kocos Marketing»** y **«Los cuatro perfiles»**. Debajo de cada una dice qué cambia. Se usan con el teclado (flechas) y el lector de pantalla las anuncia |
| Barra de abajo, donde se escribe | Texto y micrófono | Texto, **clip para adjuntar** (Excel, CSV, imágenes y PDF), micrófono y enviar. Los adjuntos se ven como etiquetas, cada una con su botón para quitarla |
| Preguntas que no son del panel | Respondía con lo que sabía | Igual, y si hace falta un dato de hoy, busca en Google **una vez por respuesta** y cita las fuentes. Si el gasto de IA no está libre, dice que esa respuesta necesitaría datos actuales y que ahora no puede buscarlos |
| «Reabrí el chat de Juan» | No podía | Arma la propuesta con la plantilla aprobada y la línea, y pregunta **«¿La envío?»**. No sale nada hasta que confirmás con la confirmación reforzada |
| «Cambiá cómo se ve tal pantalla» | Dejaba una propuesta. Al confirmarla, entraba directo a la cola de la Oficina | Arma la propuesta (**qué, por qué y qué archivos**) y la deja en la Bandeja como **«Espera tu permiso»**. Jarvis no toca código |
| Enlace del costado | «Jarvis general» | «Jarvis · los cuatro perfiles» |

Al cambiar de alcance en medio de una charla, Jarvis lo anota: «Ahora miro los cuatro perfiles…».

### 2. Menú «Más» de cada perfil

| | Antes | Después |
|---|---|---|
| Primer enlace de abajo | «Asistente general» (`/asistente?perfil=…`) | **«Jarvis · los cuatro perfiles»** (`/asistente`) |
| Bandeja para Claude | Contaba las tareas de **todos** los perfiles | Cuenta solo las de **este** perfil. Si hay un pedido de código, dice «1 espera tu permiso» |

### 3. Bandeja para Claude (`/bandeja?perfil=…`)

| | Antes | Después |
|---|---|---|
| Estados | Pendiente, En curso, En espera, Lista, Descartada | Se suma **«Espera tu permiso»** (violeta), arriba de todo |
| Aviso de arriba | Solo para lo que quedó en espera | Además: «Jarvis propone un cambio de código. Leé qué cambia, por qué y qué archivos toca…» |
| Cada pedido de código | — | Botón **«Aprobar»**. Al apretarlo pasa a «Pendiente» y entra a la cola de la Oficina. También se puede **descartar con motivo** |

### 4. Jarvis en pantalla completa (`/asistente`)

Es el mismo Jarvis con «Los cuatro perfiles». El texto de la charla vacía ahora menciona internet, imágenes y PDF, y una nota aclara cómo pasar a un solo perfil. `/asistente-general` y `/jarvis` redirigen acá.

### 5. Cerebro y Laboratorio del bot

El recuadro del Cerebro se llama «Jarvis · los cuatro perfiles», en lugar de «Asistente del panel» y «Pedile algo». El chat del Laboratorio sigue igual a la vista, pero por dentro ahora habla con Jarvis.

## Cómo funciona por dentro

| Pieza | Archivo | Qué hace |
|---|---|---|
| Alcance (pura) | `src/lib/jarvis/alcance.ts` | `leerAlcance`, `perfilDeHerramienta` (desde «Este perfil» rechaza otro perfil; en «Los cuatro» exige uno válido), `filtrarAprendidoPorRubro`, `puedeBuscarEnInternet` (solo con el gasto «libre», una vez por turno) |
| Pedido de código (pura) | `src/lib/jarvis/pedido-codigo.ts` | Valida qué, por qué y archivos (rutas relativas, sin `..` y sin datos personales). Transiciones `espera_permiso → pendiente` (Aprobar) o `→ descartada` |
| Adjuntos (pura) | `src/lib/jarvis/adjuntos.ts` | Tipos aceptados, topes y `planillaATexto`: hasta 150 filas con teléfonos, nombres y correos tapados |
| Motor | `src/lib/asistente/motor.ts` | Un solo `conversarConJarvis(alcance, …)`. `conversarConAsistenteGeneral` queda como alias marcado `@deprecated` que llama a Jarvis con «Los cuatro perfiles» |
| Ruta | `src/app/api/jarvis/mensaje/route.ts` | `requireSession`, `leerAlcance` y otra vez `perfilCoincideConRuta`, tope compartido de gasto, `textos` e `imagenes` |
| Ruta vieja | `src/app/api/asistente/general/route.ts` | Ahora pasa por Jarvis y **respeta el tope de gasto**, que antes no chequeaba |
| Memoria del cerebro | `src/lib/cerebro/conocimiento-servidor.ts` | `preguntarAlCerebro(…, rubroId)`: desde un perfil, solo lo aprendido de ese rubro y lo general |
| Internet | `src/lib/jarvis/servidor.ts` (`buscarEnInternet`) | La misma búsqueda de Google de Gemini que ya usa Marketing (`investigarNegocio`). Orden: chequea el tope, pide permiso, busca y registra el gasto en `agent_turn_logs` |
| Reabrir | `src/lib/jarvis/reabrir-servidor.ts` | Propone con `contextoDeReapertura`. Al confirmar, vuelve a comprobar que el chat sea del perfil y usa `enviarReapertura`, el mismo envío de la pantalla del chat |
| Permisos | `permisos.ts`, `seguridad.ts`, `acciones.ts` | `reabrir_plantilla` es nivel «contacto» y sensible: el servidor exige `confirmar_envio` |
| Bandeja | `src/lib/bandeja-claude.ts`, `src/app/api/bandeja-claude/[id]/route.ts`, `src/components/bandeja/bandeja-claude.tsx` | Estado nuevo y acción `aprobar`, con un update condicional (`estado = espera_permiso` y el rubro del perfil) |
| Hoja | `src/components/jarvis/jarvis-hoja.tsx`, `jv-adjuntos.ts`, `jarvis-vivo.css` | Selector, adjuntos y estilos (oscuro, foco visible, `prefers-reduced-motion`) |

Prompt de Jarvis: versión **1.3** (`src/lib/jarvis/prompt.ts`). El prompt viejo del asistente general quedó archivado en `src/archivo/asistente-general/prompt-v1.ts`.

## Qué se probó y qué no

Probado en la copia, sin build:

- `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit`: sin errores.
- `npm run lint`: sin avisos.
- Pruebas unitarias: todas pasan (ver el resultado en el cierre). Pruebas nuevas:
  - `jarvis-alcance.test.ts`: alcance, filtro por rubro, memoria por rubro, permiso de internet, orden tope → búsqueda → gasto, herramientas con «perfil» y reabrir con confirmación reforzada.
  - `jarvis-pedido-codigo.test.ts`: validación, estados, que la Oficina no tome lo que espera permiso, la migración 0686 y que Aprobar sea condicional.
  - `jarvis-adjuntos.test.ts`: tipos, topes y enmascarado de planillas.
- Se ajustaron pruebas viejas que leían el código fuente: la versión del prompt, la firma del motor, las seis herramientas de Jarvis, el resumen de la Bandeja con el estado nuevo, el archivo de la migración de tipos (ahora 0685) y la ruta del componente archivado.

**No probado:**

- No se corrió `npm run build`: se corre al integrar.
- Nada contra la base real ni contra Gemini: no hay llamadas reales de búsqueda, de reapertura ni de inserción en la Bandeja.
- La interfaz no se vio en un navegador: falta mirar el selector y los adjuntos en el celular y en la computadora.
- La lectura de PDF y Excel depende del navegador (`createImageBitmap` y la librería de Excel que ya usa Bases).

## Migraciones

| Número | Archivo | Qué hace |
|---|---|---|
| 0685 | `supabase/migrations/0685_jarvis_reabrir_plantilla.sql` | Reescribe `asistente_acciones_tipo_check` con todos los tipos de 0633 más `reabrir_plantilla` |
| 0686 | `supabase/migrations/0686_bandeja_pedido_codigo.sql` | `bandeja_claude`: suma el estado `espera_permiso` y el origen `jarvis`, y las columnas `tipo_pedido`, `propuesta_codigo` y `aprobado_at`, con sus controles y un índice parcial. Mantiene RLS y sigue sin permisos para anon y authenticated |

**Cómo aplicar:** en orden, 0685 y después 0686, con el editor SQL de Supabase o con `supabase db push`. Las dos se pueden repetir sin error y no borran datos. **Primero las migraciones y después el código.** Si el código sale antes:
- `pedir_cambio_de_codigo` detecta que falta la 0686 y usa el camino de antes: una propuesta que se confirma y recién ahí entra a la Bandeja.
- Proponer reabrir con plantilla falla con un error claro hasta que esté la 0685, porque el control de tipos lo rechaza. No envía nada.

**Cómo revertir sin perder datos:**
- 0686:
  1. `update public.bandeja_claude set estado = 'descartada', motivo_descarte = 'Reversión de 0686', cerrada_at = now() where estado = 'espera_permiso';`
  2. Restablecer el control de estado de 0502 y el de origen de 0636.
  3. Las columnas nuevas pueden quedar.
- 0685:
  1. `update public.asistente_acciones set estado = 'descartada', decidida_at = now() where tipo = 'reabrir_plantilla' and estado = 'propuesta';`
  2. Volver a correr 0633.

## Riesgos

1. **La Preview comparte la base y las líneas con producción.** Confirmar una reapertura con plantilla en la Preview **le escribe a una persona real**.
2. **Gasto de IA.** Cada búsqueda en internet es una llamada más a Gemini. Está limitada a una por respuesta, solo con el gasto en «libre», y queda registrada en el mismo tope compartido de USD 30. La búsqueda de Google de Gemini puede tener un costo aparte según el plan de Google; el proyecto ya la usa en Marketing.
3. **Planillas.** Jarvis ve hasta 150 filas por hoja con los datos tapados, igual que en el resto del panel. Los nombres quedan como «María G.». Si eso parece mucho, se baja el tope en `MAX_FILAS_TEXTO`.
4. **Pantalla completa y Laboratorio.** Ahora usan el motor de Jarvis, con el bloque v1.3 encima del prompt de los cuatro perfiles. El comportamiento de campañas desde planillas no cambió, pero conviene una prueba a mano antes de publicar.
5. **Tarjetas en «Los cuatro perfiles».** Se arman por perfil y nunca se mezclan. El bento de la hoja sigue mostrando el perfil abierto.
6. **Oficina.** Lo que «espera tu permiso» no aparece en la Oficina: su cola sigue siendo `pendiente` o `en_espera`. Se ve y se aprueba en la Bandeja del perfil, y Jarvis deja el enlace.

## Herramientas usadas

Lectura de código y del cerebro (Bash y Read), edición en la copia aislada, typecheck, lint y las pruebas unitarias del proyecto. No se usó nada pago, no se aplicaron migraciones, no se desplegó y no se mandaron mensajes.
