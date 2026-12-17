# Auditoría en navegador · zona Teléfono (390 × 664, iPhone 13, modo oscuro)

Solo lectura. Sin datos de personas. Producción, 28–29/11.

## Lo más importante

1. **Chat en el celular casi no se puede leer** (alto). En los 4 rubros el hilo de mensajes queda en una ventana de unos 173 px de alto (entra un globo y medio) dentro de otra caja que también se desplaza. Arriba, la cabecera pegajosa del chat es translúcida y el texto de los globos se ve por detrás. `src/components/inbox/conversation-thread.tsx:236`, `src/app/vivo.css:428-433`.
2. **Antes del chat hay una pantalla entera de avisos** (alto). Al abrir un chat o una ficha, los primeros ~500 px son: barra de marca, «Más opciones», aviso del código de ingreso, aviso «Un problema frena la operación», pestañas y «Volver». El nombre de la persona aparece al borde inferior, tapado por la barra de abajo.
3. **El último perfil usado se pisa con Jurídico** (alto, no es solo del celular). Estando en Coberturas, abrir `/hoy` o `/conversaciones` sin `?perfil=` muestra Coberturas, pero la precarga del enlace «Cambiar el código» (`/configuracion#acceso`) hace que el servidor guarde `perfil_activo=juridico`. La siguiente pantalla sin `?perfil=` abre Jurídico. Reproducido 2 veces. `src/middleware.ts:66-68` + `src/lib/perfil-ruta.ts:59`.
4. **Hoy y Jarvis dan cifras distintas en la misma pantalla** (medio). Jurídico: Hoy dice «2 personas te esperan para que les respondas»; Jarvis dice «14 personas esperan que le respondan» y «Esperan respuesta 14». Reproducido 2 veces. Además «que le respondan» va en plural («les»). `src/lib/jarvis/parte.ts:93`.
5. **La flecha «‹» tapa la pestaña activa** (medio). En chat (los 4 rubros) la barra de pestañas se corre sola y la flecha izquierda (x 16–48) queda encima del inicio de «Todos los chats» (x 16–142): se lee «dos los chats». `src/components/perfiles/encabezado-panel.tsx:115`.
6. **El orbe de Jarvis tapa texto** (medio). Fijo, 68 × 68, sobre la barra de abajo: tapa el final de las frases del saludo de Hoy, el pie «…con de dónde…», etiquetas de la cabecera del chat y el botón dorado de Salud. `src/components/jarvis/jarvis-vivo.css:45-49`.
7. **Dentro de Jarvis, las sugerencias pisan las tarjetas** (medio). La fila «¿Qué tengo que decidir hoy? / Resumime el día» queda fija con fondo transparente arriba y se encima con los títulos «Captados» y «Esperan respuesta». `src/components/jarvis/jarvis-vivo.css:160`.
8. **Oficina: carteles del mapa encimados** (medio). En vista aérea «Landings y SEO», «Marketing y análisis» y «Cerebro (dirección)» quedan tapados por otros carteles. La fila de salas se corta a la derecha sin señal de que se desliza (776 px en 356).
9. **`/telefono` y sus 12 subrutas llevan a `/perfiles`** (bajo). Es la decisión del 24/10, pero quedan 4 páginas y componentes sin uso, y la app instalada arranca en `/telefono` (`public/manifest.webmanifest`), o sea con una redirección de más en cada apertura.

## Medidas generales

- Desborde horizontal de página: **ninguno** en las 40 cargas. Único elemento fuera: una tarjeta de métricas de una campaña de Marketing, 3 px (`src/app/chats-campanas.css:324`).
- Errores de JS, de consola, 4xx/5xx o pedidos fallidos: **ninguno**.
- Menú «Más»: abre, cierra con ✕, Escape y tocando afuera; filas de 44 px. El fondo sigue desplazándose con el menú abierto.
- Jarvis: abre a pantalla completa, cierra con ✕ y Escape; botones de 44 px o más.
- Anillos y cifras en 0 en las capturas: es la animación; al desplazar muestran el valor (Salud 75 %, campañas 20 %).

## Botones y textos chicos

- Barra de abajo: nombres a 10,5 px; «Campañas» y «Resultados» se tocan (`src/app/panel-premium.css:365`).
- Aviso rojo: «Ver qué hacer» mide 106 × 27 px, en todas las pantallas.
- Detalle de campaña: días «Lun…Sáb» 39 × 33; «Ver ritmo y configuración completa» 17 px de alto; 100 enlaces de la tabla de 49 × 29; la página mide entre 10.000 y 15.000 px de alto.
- Lista de campañas: el nombre de cada campaña es un enlace de 21 px de alto; el sufijo «%» de los anillos mide 7,2 px.
- Activos: «Posible captación a revisar», «Agendaron», «Te escribieron» son enlaces de 16 px de alto.
- Resultados: enlaces de 16–17 px de alto; rótulos del gráfico a 11 px.
- Chat y ficha: casillas de 13–16 px.
- Laboratorio: 9 campos a 14–14,4 px (el iPhone hace zoom al tocarlos); botones de 16 px de alto.
- Cerebro: muestra la tecla «Enter para seguir», que en el celular no existe.

## Lento

`/hoy` tarda unos 14 s en quedar quieta en los 4 rubros y `/salud` de Jurídico también; el servidor responde en 1–1,4 s. No encontré el pedido que la demora; puede ser la máquina de prueba. `/oficina` 4,7 s hasta el primer contenido.

## Cobertura

Abierto en teléfono: `/telefono` y las 12 `/telefono/[slug]/…`; `/perfiles`; por cada rubro: Hoy, Activos, un chat, una ficha, lista de campañas, una campaña, Salud y Resultados; solo en Jurídico: Contactos, Bot IA, Configuración; comunes: Oficina, Cerebro, Laboratorio. Modo claro: el panel sigue oscuro (es lo pedido).

No cubierto: nada que escriba (enviar, derivar, guardar, lanzar); teclado en pantalla y zonas seguras de un iPhone real; giro a horizontal; Android; `/redes`, `/wasender`, `/asistente`, `/bandeja`, agenda y seguimiento en teléfono.
