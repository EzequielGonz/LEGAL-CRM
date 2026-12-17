# Auditoría en navegador · Perfil Marketing (28/11)

Producción, solo lectura, 1440 y 1024 de ancho, modo oscuro. Sin errores de JS, de consola ni 4xx/5xx en ninguna ruta real de la zona. Ningún pedido de escritura salió del navegador.

## Lo más grave

1. **Marketing está apagado y la interfaz dice que anda.** Configuración muestra dos líneas «MARKETING» iguales, las dos desactivadas, y avisa que envíos y respuestas automáticas quedan deshabilitados; el detalle de campaña dice «Token inválido o vencido» y «la línea no figura en la cuenta». Al mismo tiempo: Canales dice «WhatsApp Marketing · Conectado» y «2 de 4 canales conectados», los chats muestran «Atiende el agente IA» en verde y «Agente IA activo», Seguimiento dice «funciona solo» y el detalle de campaña tilda «✓ Línea que envía: MARKETING» mientras el selector de abajo dice «Sin asignar». Último movimiento de chats: 6/11.
2. **Gente esperando hace 21 a 31 días, con cinco números distintos.** Activos: «Nadie te está esperando · 0 de 5». Hoy: «3 personas te esperan». Estadísticas y Jarvis: 5. Filtro «Esperan tu respuesta»: 1. Etiquetas «Espera hace N d» en la primera página de Todos: 6. Reproducido dos veces. Uno de los que esperan pidió que le manden la propuesta.
3. **La regla del 27/11 no está aplicada.** Quien pide presupuesto figura como «Captado: falta derivar» en Activos (grupo «Para cerrar»), no como «Interesado»; no existe la etapa «Interesado» ni ninguna mención a llamada o reunión en Presupuestos, Prioritarios, la ficha ni Estadísticas. En el código la herramienta del bot dice «Cuenta como captado» y le ordena prometer el presupuesto en 24 h, sin proponer la llamada (src/lib/ai-agent/tools.ts:175, agent.ts:1041-1061, presupuestos/page.tsx:27-30). Si el bot propone la llamada en vivo: sin comprobar, requiere probarlo escribiendo.
4. **Presupuestos enviados hace más de un mes siguen «Abiertos»** con «Enviado (la IA retoma para cerrar)»; la antigüedad sale en horas («pedido hace 897 h»). Nadie los retomó (ver punto 1).

## Contadores y listas que engañan

- Seguimiento: «Soltados 50» es el tope de la consulta; Estadísticas y Citas muestran 168 (src/lib/seguimiento/panel.ts:74). En Citas esos 168 soltados figuran como «Seguimientos · pendientes».
- Prioritarios: muestra 300 filas y corta, sin total ni paginado (prospectos/page.tsx:29). La bajada dice que alta y media «reciben el primer mensaje» con el envío automático «apagado» y casi todos «Sin contactar».
- Campaña: «Cierres 4 de 140» contra «0 proyectos aprobados» en Estadísticas y «Agendados 0» en la lista.
- Charlas: 1.195 (Chats), 271 (Bot IA), 171 (Jarvis) sin aclarar qué cuenta cada uno.

## Rutas y navegación

- `/panel/marketing/captacion` no tiene enlace desde ningún menú, pero abre con el buscador viejo de Google Maps, barrido masivo y una casilla «Enviar el primer mensaje de WhatsApp automáticamente». Duplica a «Extraer negocios» y se contradice sola («API oficial de Google Maps» y «créditos de Outscraper»).
- `/panel/marketing/casos-cerrados` redirige a Chats → Activos (grupo captados): el nombre no coincide con lo que abre.
- Con el perfil activo en Jurídico, Coberturas o Autos, cualquier URL de `/panel/marketing/...` abre completa (el marco pasa a Marketing, sin aviso). No vi datos de otros rubros dentro de Marketing.
- Ids inexistentes devuelven «No encontramos esta página» con estado 200.
- Extraer: «Antes de "Ejecutar base"» nombra un botón que no existe en la pantalla (extraer-negocios.tsx:222) y manda a «Configuración → Líneas», que no se llama así. El detalle de campaña manda a «Configuración → Perfil, nombres y líneas».

## Textos, jerga y pulido

- Ficha del prospecto: historial con claves crudas (`etapa_acepto`, `etapa_presupuesto_pedido`), datos con «rating», «sales intent score», «sitio web: null» (lead/[id]/page.tsx:10-24, 215).
- Jerga: «Fase 2 con la IA», «Etapa 2», «repesca», «(Outscraper)», «cargarlo en Vercel», «PREFIJO_ACCESS_TOKEN», «Aprobada (APPROVED)», «UTILITY», «leads», «Nombre de referencia de la plantilla» (campo que según su propia ayuda «no alcanza»).
- Plurales: «1 conversaciones», «Ver las otras 1 campañas», «1 filas», «1 contactos nuevos», «1 requieren corrección», «1 eventos retenidos».
- Mayúsculas: «Semana Del 23 Nov Al 29 Nov», «Sábado, 28 De Noviembre».
- «Pasalos al profesional» en Marketing (texto de otros rubros, src/lib/cartera.ts:42).
- Título «Estadísticas» bajo la pestaña «Historial»; migas «Contactos» sobre «Citas»; la ficha del prospecto queda sin miga ni menú marcado.
- Presupuestos: estado «Listo (espera que la persona escriba)» con el formulario de carga abierto debajo.
- Bot IA: la pantalla lista las ~50 bases dos veces (desplegable y bloque de roles); el informe de mejoras es del 14/11 y elogia que «deriva en solicitudes de presupuesto».
- Bases: ~47 tarjetas sin buscador ni agrupado (41 son de 11 filas).
- A 1024: la tabla de Prioritarios corta la columna «Última respuesta».
- Botones «‹» «›» sin nombre accesible en casi todas las pantallas.

## Cobertura

Abierto en Marketing: inicio (redirige a /hoy), agenda (día, semana, canceladas, otra semana, pestañas de pendientes, diálogo Nueva cita), agentes (panel Jarvis, Más opciones), bases (lista, archivadas, un detalle, formulario de carga), campanas (lista, filtros Meta y Wasender, archivadas, un detalle, Preparar y Preparar con IA abiertos), captacion (lista, archivadas, un detalle, formularios abiertos), casos-cerrados, chats (filtros, búsqueda, vacío, dos chats), configuracion (cinco grupos del perfil), consultas-directas, estadisticas, extraer, lead (tres fichas), presupuestos (abiertos y todos), prospectos (ocho etapas, filtro), seguimiento. Las 14 rutas también con el perfil activo en los otros tres rubros.

Sin cubrir: modo claro (el ayudante no lo cambia: el panel usa su propio interruptor); teléfono; todo lo que escribe (probar el bot, generar informe, cargar presupuesto, activar envío automático, extraer, lanzar o reanudar); grupos generales de Configuración (otra zona); paginado de chats más allá de la primera página.
