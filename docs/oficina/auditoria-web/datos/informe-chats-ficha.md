# Auditoría en navegador · zona «Conversaciones y ficha»

Fecha: 28/11/2026 · producción (legal-crm-nine.vercel.app) · solo lectura · sin datos personales.
Navegador real (Playwright, 1440×900 y 1024×900, modo oscuro y claro). No se envió, guardó ni archivó nada: el registro de pedidos cortados quedó vacío en todas las corridas.

## Cobertura

Abierto en los 4 rubros (Jurídico, Coberturas, 0 km, Marketing):
- `/conversaciones` (y sus 6 grupos en Jurídico), `/contactos`, `/bandeja`, `/derivar`, `/descartados`, `/recuperar`, `/oportunidades`, `/revision`, `/limpieza`, `/prospectos-por-base`, `/incidencias`.
- Un chat activo (captado) y uno caído por rubro (`/conversacion/[id]`, que redirige a `/inbox/[id]` o `/panel/<rubro>/chats/[id]`), y la ficha de cada uno (`/ficha/[id]`). En Jurídico, además `/prospectos/[id]`.

Con más detalle:
- Contactos en Coberturas: las 8 etapas, menú «Más», búsqueda sin resultados, página 2, selección múltiple.
- Jurídico: 4 grupos de Descartados, 4 vistas de Incidencias, Por base, «Todas las listas» y 4 listas de Oportunidades.
- Chat: compositor (escribir y adjuntar sin enviar), «Más opciones», filtros de la lista, audio y foto (solo presencia), en Coberturas, 0 km, Jurídico (1024) y Marketing.
- Ficha en Coberturas: historial, «Más opciones», formulario de «No escribirle más…» (abierto y cancelado).
- Cruce de rubros: 11 casos abriendo ids de un rubro desde otro, e ids inexistentes.
- Modo claro: Chats, chat, ficha, Contactos e Incidencias en Coberturas.

No cubierto:
- Enviar, tomar el chat, marcar captado/derivado/perdido, «Pasar a texto», «Deshacer», «Resuelta/Descartar/Levantar», exportar CSV, «Dejar para Claude»: requieren acción.
- Reproducir el audio y abrir la foto: son pedidos a `/api`.
- Teléfono (375 px), teclado y lector de pantalla.
- La ficha a 1024 y los chats en modo claro de los otros tres rubros solo se capturaron, sin revisar una por una.

## Hallazgos

### Alto

1. **El rubro activo cambia solo por las precargas.** El middleware escribe la cookie del perfil también en los pedidos de precarga de enlaces (`src/middleware.ts:66-69`).
   - En Coberturas y 0 km, al abrir `/conversaciones`, `/descartados`, `/limpieza`, `/incidencias` o `/bandeja`, la página precarga `/configuracion` (ruta de Jurídico) y la cookie pasa a Jurídico. Al recargar `/conversaciones` aparece el panel de Jurídico. Reproducido dos veces en cada uno.
   - En `/perfiles` queda el último rubro precargado (Marketing): `/derivar` → `/perfiles` → `/descartados` mostró Marketing habiendo entrado como Jurídico.
   - Afecta a todo enlace o dirección sin `?perfil=`: `/recuperar`, `/revision`, marcadores, «Cambiar el código».
   - Arreglo: no escribir la cookie si el pedido trae `next-router-prefetch` o `purpose: prefetch`.

2. **A 1024 px el chat queda inutilizable.** La columna de mensajes mide 160 px: el campo para escribir queda de unos 30 px, «Enviar» se lee letra por letra en vertical y la etiqueta «Responde una persona» se sale sobre el panel. Visto en Jurídico.
   - Las tres columnas (lista, hilo, ficha de 320 px) se arman desde `lg` (`src/components/inbox/conversation-thread.tsx:217` y `:362`).
   - Arreglo: tres columnas recién desde 1280 px; por debajo, la ficha como panel que se abre.

3. **A 1440×900 el campo para escribir queda fuera de la pantalla.** El compositor empieza en y=885 (Coberturas), 929 (0 km) o 817 (Marketing, con un solo aviso), sobre 900 de alto. Hay que bajar 110 a 150 px dentro de la página para escribir, y el hilo visible mide 397 px. Antes del chat hay migas, fila de «Más opciones», dos avisos y pestañas.
   - Arreglo: en el chat, avisos en una línea o colapsados y alto del chat = alto de la ventana.

4. **No existe «reabrir con plantilla» ni aviso de ventana de 24 h cerrada** (orden del 27/11). En los chats caídos de los 4 rubros (último mensaje de hace semanas) el compositor es el mismo campo libre con «Enviar». El código tampoco lo tiene (`conversation-thread.tsx:320-357`).
   - Qué pasa al enviar fuera de la ventana: sin comprobar, requiere acción.

5. **La ficha no tiene las columnas del Excel ni los datos del contacto** (orden del 27/11). `/ficha/[id]` muestra etapa, origen, quién atiende, datos para pasar, archivos e historial; no hay email, DNI, notas ni citas.
   - En Jurídico hay dos fichas distintas para la misma persona: `/ficha/[id]` (corta) y `/prospectos/[id]` (con datos del contacto editables, datos de la IA, citas y conversaciones). Las listas llevan a una u otra según la pantalla.
   - Arreglo: una sola ficha común con Resumen, Conversación, Datos (con las columnas del Excel), Archivos e Historial.

### Medio

6. **Las etapas de Contactos no suman.** En Coberturas: 451+776+93+33+4+0+56+59 = 1.472 contra «1.320 personas». Al abrir «93 Respondieron», las filas dicen «Etapa: Captados / No contactar / En conversación / Perdidos»; «Perdidos» incluye «No contactar». Los anillos usan indicadores que se pisan y la fila usa una etapa excluyente (`src/lib/contactos/consulta.ts:18-27` y `:187-196`).
   - Arreglo: contar los anillos con la misma regla que el rótulo de la fila.

7. **Oportunidades repite Contactos y le dice «oportunidad» a toda la base.** «1.320 oportunidades» en Coberturas y «1.718» en Marketing (casi todas «Sin contactar»). Son 36 listas que repiten los grupos de Chats, las etapas de Contactos y Descartados. La miga dice «Contactos» y ninguna pestaña queda activa.

8. **Tres vocabularios de estado en el mismo chat.** Etiqueta «Calificado», «Nuevo» o «Cerrado (ganado)» en el encabezado; al lado, Etapa «Captado: falta derivar», «Respondió» o «Espera a una persona»; con «Más opciones», otros cinco (Contacto, Captación, Seguimiento, Atención, Derivación). Un caído figura «Nuevo»; un captado sin derivar, «Cerrado (ganado)».

9. **Jerga y claves internas a la vista.**
   - «Datos recopilados por la IA» y «Datos para pasarle…» muestran la clave cruda: «sales intent score», «rating», «problema confirmado», «Direccion», «Diagnostico», «Situacion actual», «DOMICILIO» (`conversation-thread.tsx:371-377`).
   - El historial dice «Etapa: en conversacion», «Contacto: respondio», «El sistema» y un identificador interno entre paréntesis.
   - «ubicacion sin confirmar» sin tilde y repetido en la misma línea.

10. **«Más opciones ▾» no es un menú.** Cambia toda la pantalla a un modo avanzado (más estados, un filtro, detalle del aviso) y pasa a «Ocultar opciones avanzadas».

11. **El globo de Jarvis tapa controles.** Fijo abajo a la derecha (68 px): tapa «No escribirle más…» en el chat, la columna «Acciones» en Contactos, el botón «Ficha» en Oportunidades y «Siguiente» en Incidencias.

12. **Captado con seguimiento automático activo.** Una persona captada y atendida por una persona figura «Seguimiento activo» y el historial dice «Contacto 2 programado» para hoy. Si el bot le escribe o no: sin comprobar, requiere mirar la base.

13. **Tarjetas pastel en Chats.** Lila, rosa y beige sobre fondo oscuro, contra el pedido del dueño del 27/11.

### Bajo

- `/derivar` lleva a la portada de perfiles (y dispara el hallazgo 1): `src/app/derivar/page.tsx:17`.
- Dentro del chat, «Abrir el chat» o «Responder» lleva al mismo chat y pierde el «volver».
- `/api/jarvis/parte` tarda unos 10 s; lo pide cada pantalla si no está guardado (10 min por rubro). No traba la pantalla (`src/components/jarvis/jarvis.tsx:121`).
- Incidencias repite los cuatro contadores dos veces (tarjetas y pestañas); el pie «0 incidencias» va en letra de código.
- Una ficha inexistente responde 200 con «No encontramos esta página»; la conversación inexistente responde 404.
- Las acciones de fila cambian de nombre según la pantalla («Ficha/Chat/Más», «Ficha/Conversación», «Abrir ficha/Ver chat», «Derivar/Chat»); en Por base no hay acceso al chat.
- Contactos, Prospectos y Oportunidades son tres nombres para la misma zona.
- El teléfono no es un enlace para llamar ni para abrir WhatsApp.
- «Modo oscuro» dice lo mismo en claro y en oscuro.
- Bandeja: «1 listas»; el ejemplo del campo nombra Coberturas en todos los rubros.
- En modo claro, las burbujas del bot y de la persona son las dos blancas.
- Hay un título `h2` vacío en Chats.
- En 0 km el filtro «Base» ofrece una base llamada «vita»: sin comprobar si es una base de Jurídico.
- El aviso de salud de 0 km cambió entre cargas (rojo «token vencido», después amarillo «no se pudo comprobar»): visto una vez.

## Lo que anduvo bien

- Sin errores de JavaScript, de consola ni respuestas 4xx/5xx en ninguna pantalla (salvo el 404 esperado).
- Abrir un chat o ficha de un rubro desde otro lleva al panel de su propio rubro (11 casos).
- Los contadores coinciden con las listas en Chats (Jurídico: 24+4+23 = 51), Descartados, Limpieza e Incidencias.
- Búsqueda sin resultados, paginación y selección múltiple de Contactos responden bien.
- Adjuntar muestra el archivo y permite quitarlo.
- El tiempo de servidor de las páginas es de 0,4 a 1,8 s.
