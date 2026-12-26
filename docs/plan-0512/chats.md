# Chats y ficha · entrega del 05/12 (plan del 27/11, A8 y parte de B3)

Rama `p5/chats`. Está **implementado y probado con pruebas unitarias**. Todavía **no se publicó ni se habilitó**: no se subió, no se desplegó y no se tocó la base real.

## Qué cambia, pantalla por pantalla

### 1. Chat de un prospecto (Chats → abrir una conversación de WhatsApp oficial)

| | Antes | Ahora |
|---|---|---|
| Ventana de 24 h cerrada | Había un aviso amarillo («un texto libre puede no llegar») y no se podía hacer nada desde ahí. | El aviso queda en una franja corta y al lado aparece el botón **«Reabrir con plantilla»**. El campo de texto avisa: «Ventana cerrada: reabrí con una plantilla para que llegue». |
| Al tocar el botón | — | Se abre un diálogo. Avisa que la ventana está cerrada y dice por qué línea sale. Elegís la **plantilla aprobada del rubro**, completás los datos ({{1}} = nombre del contacto y {{2}} = cómo se presenta el asesor ya vienen cargados y se pueden editar), ves **«Así le llega»** con el texto final y tocás **«Confirmar y enviar»**. |
| Después de enviar | — | El mensaje aparece en el chat como «[Plantilla «nombre»] texto» y el bot queda apagado en ese chat, igual que cuando escribís a mano. |
| Panel derecho | Decía «Datos recopilados por la IA», aunque también había datos de la base. | Dice «Datos anotados del prospecto» y aclara de dónde salen. |
| A 1024 px | Lista de chats de 288 px. | Lista de 256 px desde 1024 px: el hilo gana 32 px. Desde 1280 px vuelve a 320 px con la ficha al lado. |

En las líneas por QR (Wasender) no aparece nada de esto, porque ahí no existe la ventana de Meta.

### 2. Ficha del prospecto (Prospectos o Ficha, y la ficha dentro del chat)

| | Antes | Ahora |
|---|---|---|
| «Qué sigue» con la ventana cerrada | «Pidió hablar con una persona: respondé desde la conversación» o «respondele desde la conversación». | «… pasaron más de 24 h de su último mensaje: reabrí el chat con una plantilla». Si la ventana está abierta, dice lo mismo que antes. |
| «Quién atiende este chat» | El botón «Responder» llevaba al chat aunque el texto libre ya no llegara. | Si la ventana está cerrada, avisa que «solo sale una plantilla aprobada» y muestra el botón **«Reabrir con plantilla»** (el mismo diálogo). El enlace pasa a llamarse «Abrir el chat». |
| Datos del Excel | La ficha leía una sola fila de la base y la usaba solo para el barrio. | Hay un bloque nuevo, **«Datos del Excel (N)»**, con **todas las columnas** de las filas del contacto (hasta 10, de bases de su mismo rubro). Están ordenadas en Persona, Contacto, Ubicación, Caso y Otros datos, con rótulos legibles («FECHA DE NACMIENTO» se muestra como «Fecha de nacimiento»). No se esconde nada. Si dos bases traen valores distintos, se ven los dos con su base. En la ficha completa el bloque arranca abierto; dentro del chat, cerrado. |

### 3. Bot (respuestas automáticas)

Antes, el bot no veía las columnas del Excel. Ahora recibe, de las bases del mismo rubro, un bloque que empieza «Datos que trajo la base cargada (no los confirmó la persona)…», con accidente, aseguradora, localidad, provincia, marca, modelo y similares.

- **No recibe** teléfonos, correos, DNI, CUIL o CUIT, nombres, fecha de nacimiento ni domicilio exacto.
- Los datos de salud (diagnóstico, lesión y otros) van marcados para que **no los nombre si la persona no los trae**.
- El bloque tiene tope: 20 datos, 160 caracteres por dato y 1.600 en total.

## Cómo funciona por dentro (resumen)

- **Reglas puras**, en `src/lib/chat/reapertura.ts`:
  - qué deja mandar el chat (texto libre, plantilla o nada) según la ventana, el canal y el proveedor;
  - qué plantillas son del rubro (por la asignación a la línea o por el prefijo o sufijo `jur_`, `cob_`, `autos_`, `mkt_`; con la marca de otro perfil, nunca);
  - cómo se arman las variables (sin vacíos ni saltos de línea, máximo 120 caracteres);
  - la confirmación obligatoria y el freno de doble clic (un minuto).
- **Reglas puras** en `src/lib/bases/datos-excel.ts`: unir las filas, normalizar los títulos, agrupar, filtrar por rubro y armar el bloque del bot.
- **Ruta** `GET/POST /api/conversations/[id]/plantilla`, con `requireSession`. El servidor vuelve a comprobar todo con datos de la base:
  - el canal es WhatsApp y sale por Meta;
  - la ventana está cerrada de verdad;
  - la línea es la de la conversación (o la única activa del perfil para esa área), del mismo rubro y activa;
  - la plantilla es de esa línea y ese rubro, está aprobada, sigue en Meta en ese momento (`confirmTemplateLive`) y lleva solo texto;
  - toma el chat (`claim_manual_send`) y respeta las detenciones (`manualContactCheck`).
  
  Después envía con `sendWhatsAppTemplate`, que es el mismo código de envío de plantillas del seguimiento. Guarda el mensaje con `metadata.reapertura` y deja una línea en `ops_change_log` sin datos personales.
- **Sin tope diario**, por decisión del dueño (27/11). Fuera del horario de 8 a 21 el diálogo lo avisa, pero la plantilla sale igual, porque la manda una persona (política «manual»).

## Herramientas que se usaron

- Lectura del código y del análisis `cerebro/biblioteca/analisis-2026-11-27/chats.md`.
- Reutilización de las piezas existentes: `channelWindow`, `rubroDeNombre`, `previewBody`, `templateProblems`, `confirmTemplateLive`, `sendWhatsAppTemplate`, `classifySendFailure`, `salidaDeConversacion` y `manualContactCheck`.
- Pruebas con `node:test`.
- No se usó nada pago, ningún conector externo y ninguna skill de terceros.

## Qué se probó y qué no

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | OK |
| `npm run lint` | OK, sin avisos |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | 1.101 de 1.101 pasan. En la primera corrida falló una (la ruta nueva no estaba en el catálogo de Jarvis): se sumó con su motivo y pasa. |
| Pruebas nuevas | `reapertura-plantilla.test.ts`: ventana cerrada, rubros, variables, pedido, «Qué sigue» y pantallas conectadas. `datos-excel.test.ts`: títulos, grupos, unión de bases, filtro por rubro y bloque del bot. Usan filas ficticias. |
| `npm run build` | **No se corrió** (pedido del encargo). |
| Prueba con Meta real, en Preview o en producción | **No se hizo**: la Preview comparte base y líneas con producción, y mandar una plantilla le escribe a una persona real. |
| Vista en el navegador a 1024 px y en el celular | **No se miró en pantalla**: el panel pide sesión y base. El tamaño del diálogo y de la franja se revisó en el código: alto máximo de la pantalla con desplazamiento, botones de 44 px y acciones a lo ancho en pantallas de menos de 420 px. |
| Prueba de evaluación del bot con una fila ficticia (sugerida en el análisis) | **No se hizo**: queda pendiente. |

## Migraciones

**Ninguna.** El índice `imported_base_rows(contact_id)` ya existe (0112), la marca de reapertura va en `messages.metadata` (jsonb) y no hizo falta un propósito nuevo en `template_assignments`. No se usaron los números 0660 a 0664.

**Para volver atrás:** se revierten los commits de la rama `p5/chats`. No hay nada que revertir en la base.

## Riesgos y cosas a mirar

1. **Le escribe a personas reales.** Cada «Confirmar y enviar» manda una plantilla por la línea oficial. No tiene tope diario (decisión del dueño). Lo frenan la confirmación con vista previa y el freno de doble clic de un minuto. Las plantillas de marketing tienen costo de Meta por conversación.
2. **Fuera de horario.** Sale igual si la manda una persona; el diálogo lo avisa. Si el dueño quiere que de noche no salga, es un cambio de una línea.
3. **Plantillas que aparecen en la lista:** las asignadas a la línea y las aprobadas de la cuenta de Meta de la línea que llevan el prefijo o sufijo del rubro. Una plantilla sin prefijo y sin asignar no aparece. Se carga o asigna en Configuración → Plantillas.
4. **{{1}} y {{2}} propuestos** siguen la convención del panel: nombre del contacto y presentación del asesor. Si una plantilla usa otro orden y no está asignada, hay que corregir el valor en el diálogo antes de confirmar (la vista previa lo muestra).
5. **Datos de salud en la ficha:** se ven sin esconderse (orden del dueño) y solo con sesión. Al bot le llegan marcados para que no los nombre.
6. **Bases de otro rubro** asociadas al mismo contacto no se muestran ni van al bot (rubros separados).
7. **La ficha hace hasta 2 consultas más** (último mensaje entrante y proveedor de salida) cuando hay chat. Están dentro del mismo `Promise.all` o solo corren con la ventana cerrada.
