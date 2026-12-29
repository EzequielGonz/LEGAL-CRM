{
 "pedidos": [
  {
   "fecha": "06/10, 08/11, 09/11, 20/11, 22/11 (varias veces), 27/11, 05/12, 11/12, 12/12, 19/12 (unas 10 veces en 2 meses)",
   "area": "Visual / diseño premium (todo el panel)",
   "cita": "«necesito un rediseño estetico en todo el panel en general, tanto en funciones como en colores, diseño, tipografia, tiene que ser premium, no una app de colegio [...] necesito algo elegante, premium, caro... de calidad, mas funcional» (27/11 06:38). Antes: «dale un estilo mas premium, mas refinado, como un editor profesional» (08/11); «hay que pulir muchisimo mas los detalles, el realismo, lo realmente premium, detalles que enganchen» (20/11); «agreguen sombras, que no queden cosas pixeladas, hayan animaciones, que sea ultra premium todo el panel completo desde cuando inicias sesion hasta cuandro abris un chat» (22/11 18:47); «en todo el panel, elegante y sobrio pero siempre animaciones y ultra premium» (12/12)",
   "pedido": "Panel completo elegante, sobrio, caro, con sombras, animaciones y detalle fino, de punta a punta (login hasta abrir un chat). Pedido al menos 10 veces entre 06/10 y 19/12; en OBJETIVO.md (20/12) lo resume como «el caos completo… sobre todo lo visual, pedido mil veces con referencias».",
   "se_hizo_segun_fuente": "Parcial. El 22/11 se publicó un rediseño (Jarvis, Oficina 3D, anillo del Cerebro, pasteles) y el dueño lo rechazó el 27/11 por «infantil». El 12/12 se escribió la guía diseno-panel.md (Inter Tight, tokens --e-*, 44 px, atajos Ctrl+K) y el DESIGN.md de movimiento (--mv-*) quedó «especificado, nada implementado». El 11/12 se quejó de que «sacaste animaciones, lo dejaste horrible». Al 19/12 hay un PR 118 con 9 arreglos y 2187/2187 pruebas pero nada integrado en main (2c46ccf1)."
  },
  {
   "fecha": "27/11 (corrección que anula el dossier), 12/12",
   "area": "Visual / criterio de alcance",
   "cita": "«es dejarlo tal cual está ahora pero mejorarlo un poco, no así de drástico el cambio, las animaciones y demás del cerebro me encantan pero no es funcional» (27/11); «no es completamente de un rediseño total, pero si detalles en el diseño actual» (29/11); «dejarlo tal cual está pero mejorarlo» (12/12). En OBJETIVO.md: botones y panel «como están hoy», pero con diseño muy bien hecho",
   "pedido": "Mantener la estética clásica y la estructura actual y sumar detalle fino; no rehacer ni vender retoques como rediseño. Repetido 3 veces (27/11, 29/11, 12/12).",
   "se_hizo_segun_fuente": "Regla incorporada a DUENO.md («Mejorar lo que hay; no rehacer»). No hay evidencia de aplicación completa en producción."
  },
  {
   "fecha": "27/11 06:38",
   "area": "Visual / entrada y perfiles 3D",
   "cita": "«suma efectos 3d WOW en la entrada en vez de la lampara, lo mismo con los perfiles»",
   "pedido": "Entrada 3D con efecto WOW que reemplace la lámpara, y lo mismo en las tarjetas de perfiles. Reaparece el 19/12 (orden 25: inicio 3D estilo «Lit Room») y el 20/12 en OBJETIVO.md («el inicio 3D que hablamos, súper fluido, hecho con nuestro estilo»). Pedido 3 veces (27/11, 19/12, 20/12).",
   "se_hizo_segun_fuente": "No. La entrada 3D figura como pendiente. Codex (inicio-3d y oficina-render) se frenó por límite de uso el 19/12."
  },
  {
   "fecha": "27/11 06:38",
   "area": "Visual / tarjetas de perfiles",
   "cita": "«las tarjetas de perfiles, tienen bordes mal hechos. los logos no coinciden, el color de las tarjetas de los perfiles esta raro»",
   "pedido": "Arreglar bordes, logos (que coincidan con cada marca) y color de las 4 tarjetas de perfil.",
   "se_hizo_segun_fuente": "No verificado como cerrado en las fuentes."
  },
  {
   "fecha": "22/11 07:03, 27/11 06:38, 12/12",
   "area": "Visual / tipografía",
   "cita": "«La tipografia del panel completo tambien hacela mas prolija» (22/11); «la tipografia tambien es rara en TODO el panel» (27/11); «sin errores de espaciado ni tipografía» (11/12)",
   "pedido": "Una sola tipografía prolija en todo el panel, sin errores de espaciado. Pedido 3 veces. En OBJETIVO.md: «sin errores de tipografía ni visuales».",
   "se_hizo_segun_fuente": "Parcial. La guía del 12/12 define Inter Tight como tipografía única, pero no hay confirmación de que esté aplicada en todas las pantallas."
  },
  {
   "fecha": "22/11 (varias), 27/11, 12/12",
   "area": "Visual / colores",
   "cita": "«no lo hagas tan colorido [...] hace colores simples no todo como un juego» (22/11 20:52); «pero colores mas suaves y no llamativos» (22/11 21:17); «con colores suaves, animaciones que le den vida pero no todo llamativo y exhorbitante como esta ahora» (27/11); «esos colores así re contra infantiles y de colegio» (27/11)",
   "pedido": "Colores suaves, simples, tonos profundos y oscuros; nada pastel, nada «de juego», nada llamativo. Pedido 5 o más veces.",
   "se_hizo_segun_fuente": "El 22/11 se aplicó pastel y fue rechazado el 27/11. El reemplazo por tonos profundos aparece como pendiente."
  },
  {
   "fecha": "22/11 cierre, 27/11",
   "area": "Visual / fondo",
   "cita": "«ese fondo raro no, manteniendo la estetica clasica del panel pero sumando detalles»",
   "pedido": "Sin fondo mesh ni fondo raro; mantener la estética clásica. Rechazado 2 veces o más (22/11 y 27/11).",
   "se_hizo_segun_fuente": "Debe retirarse (el dossier lista el mesh y los pasteles entre lo rechazado); sin confirmación de que esté retirado."
  },
  {
   "fecha": "22/11 20:57, 22/11 21:17, 27/11, 12/12",
   "area": "Visual / textos y contraste",
   "cita": "«revisa el panel y vas a ver que hay muchos textos encimados» (22/11 20:57); «el contraste en las letras de la primera foto hay que arreglarlo» (22/11 21:17); «en todo el panel está mal hecho… los tamaños, colores, accesos directos, funciones, accesibilidad» (12/12)",
   "pedido": "Eliminar textos encimados, arreglar contraste, tamaños y accesibilidad. Pedido 4 veces. En OBJETIVO.md: «accesibilidad por sobre todo» y «Una sola capa, no 30 superpuestas».",
   "se_hizo_segun_fuente": "Parcial. El 12/12 se midieron 44 px de objetivo táctil y contraste AA como criterios, pero faltan pruebas de aplicación completa."
  },
  {
   "fecha": "22/11 18:42, 22/11 19:25, 27/11, 11/12, 12/12",
   "area": "Funcionalidad (no decorativo)",
   "cita": "«todo tiene que ser funcional, accesible, todo tiene que servir y cumplir funciones [...] es un sistema enorme que practicamente es todo decorativo» (22/11 18:42); «el cerebro no tiene funciones, esta todo abajo, tiene que ser distinto» (22/11 19:25); «En la sección de hoy entrando a cada perfil no aparece ningun boton ni cartel funcional, se repite mucho todo, estadisticas cifras, de todo, hay que compactar y simplificar» (27/11); «Otra vez hasta perdió funciones» (11/12)",
   "pedido": "Que cada botón y pantalla sirva para algo y que no se pierdan funciones en cada rediseño. Pedido 6 veces o más entre 13/11 y 12/12 (13/11: «las estadisticas que sumaste son basicas, no puedo ver nada»).",
   "se_hizo_segun_fuente": "No. Contactos (pantalla de máxima prioridad) perdió buscar, filtrar, abrir ficha, mover etapa, derivar, exportar y lote en el rediseño; figura como pendiente. También pendiente: «Reabrir con plantilla» y el rework del Laboratorio."
  },
  {
   "fecha": "22/11 cierre, 15/11, 13/11",
   "area": "Simplicidad",
   "cita": "«demasiado extenso, demasiadas funciones, demasiado de todo que no te lleva a nada» (22/11, parafraseado en el cerebro); «que sea facil sencillo, con estadisticas circulares, animaciones simples» (22/11); «demasiado complicado [...] no se ni como usarlo» (15/11, Laboratorio y asistente); «lo tecnico tampoco va escondido, simplificalo con graficos sencillos, faciles de leer» (15/11). OBJETIVO.md (20/12): «demasiado cerrado, complicado y técnico, difícil de entender, demasiados pasos, demasiados límites»",
   "pedido": "Panel fácil, compacto, con gráficos circulares y sencillos, sin jerga técnica escondida ni pasos de más. Pedido 5 veces o más.",
   "se_hizo_segun_fuente": "No cerrado. El dossier y OBJETIVO.md lo siguen listando como queja vigente."
  },
  {
   "fecha": "22/11 20:52, 22/11 20:57, 27/11, 11/12, 12/12",
   "area": "Velocidad",
   "cita": "«lentitud al cargar, no bajes animaciones ni efectos, acelera la pagina» (22/11 20:52); «acelera la carga 3d» (22/11 20:57); «acelera la velocidad» (27/11); «el panel sigue andando lentísimo» y «anda lentísimo» (11/12; medido: Hoy 7,1 s, Chats 4,4 s, Cerebro 5,4 s)",
   "pedido": "Acelerar la carga sin bajar animaciones ni efectos. Pedido 5 veces. En OBJETIVO.md: «súper fluido» y «total fluidez».",
   "se_hizo_segun_fuente": "No resuelto. El 12/12 se midió producción con Contactos en 17 s, Oficina 9 s, Perfiles 7 s y Cerebro en celular 23 s. Se especificaron loading.tsx con esqueleto para 8 pantallas, pero «El movimiento no arregla un servidor lento»; la aceleración del servidor quedó como frente aparte. La rama de rendimiento del 11/12 no se terminó."
  },
  {
   "fecha": "22/11 20:52, 27/11, 11/12, 12/12",
   "area": "Animaciones",
   "cita": "«la animacion que esta perfecta»; «las animaciones estan bien [...] no bajes animaciones ni efectos» (22/11 20:52); «sacaste animaciones, lo dejaste horrible» (11/12); «en todo el panel, elegante y sobrio pero siempre animaciones» (12/12)",
   "pedido": "Conservar y sumar animaciones (Cerebro, Oficina) pero suaves, no exorbitantes. No quitárselas al arreglar velocidad. Pedido 5 veces.",
   "se_hizo_segun_fuente": "Las animaciones se perdieron en la tanda del 11/12 según él. La especificación de movimiento (recetas R1 a R12, topes de 4 bucles por pantalla, 420 ms) está escrita, sin implementar."
  },
  {
   "fecha": "22/11 05:48, 22/11 19:25, 22/11 cierre",
   "area": "Visual / rediseño real (no retoques)",
   "cita": "«el diseño sigue siendo super basico, no tiene animaciones, hd nada [...] no aplicaste nada» (22/11 19:25); «no tiene ningún rediseño gráfico, solo mínimos detalles… más feo y más desorganizado» (22/11 cierre); «no tarjetas y animaciones genericas, basicas, usa sombras» (22/11 05:48)",
   "pedido": "Que se note un trabajo gráfico real, con sombras y animaciones no genéricas. Reclamado 3 veces el mismo día.",
   "se_hizo_segun_fuente": "El rediseño se publicó el 22/11 y fue reevaluado el 27/11."
  },
  {
   "fecha": "22/11 (varias), 12/12, 19/12",
   "area": "Oficina 3D / edificio",
   "cita": "«asi quiero que sea la oficina» (22/11, sobre los reels DfJiHrmipzE y Df2metRMxRX: edificio isométrico de noche en corte, salas, agentes caminando con cartel de nombre, panel lateral, tareas llevadas al Cerebro); «la oficina asi como esta me encanto» (22/11 07:03); «el edificio: faltan mil agentes más, animaciones, diseño, 3D» (12/12)",
   "pedido": "Oficina como el reel: edificio 3D con muchos agentes animados (llegó a pedir mil), con diseño y 3D de calidad. 3 veces (22/11, 12/12, 19/12 con estilo «Night Garden Path»).",
   "se_hizo_segun_fuente": "Parcial. El 22/11 se hizo una Oficina pero «no al nivel del reel» porque requiere un pack 3D pago. El 12/12 se especificó el edificio de 1.001 agentes (50 especialidades × 5 alas × 4 turnos más el Director), con InstancedMesh y topes de gasto sin cambios; nada implementado. Codex oficina-render se detuvo por límite de uso el 19/12."
  },
  {
   "fecha": "22/11 05:43, 27/11, 11/12",
   "area": "Jarvis / Claude único",
   "cita": "«tiene que ser el secretario completo del panel entero, como el asistente que esta ahora pero mejorado nivel 1000» (22/11 05:43); «jarvis y bandeja de claude. nada más.» (27/11); 11/12: prioridad 1, un solo botón «Claude», `/claude-code` redirige a `/claude`, pantalla como la app de Claude",
   "pedido": "Jarvis con control real del panel y un único botón Claude. 3 veces (22/11, 27/11, 11/12). OBJETIVO.md: chat de IA con varios modelos, Claude Code desde el panel y un agente Claude más barato para Jarvis.",
   "se_hizo_segun_fuente": "Parcial. El 12/12 se escribió diseno-claude-inicio.md con la captura de referencia (app que une cuentas de Claude, ChatGPT y Antigravity); el botón único figura como pendiente."
  },
  {
   "fecha": "22/11 (varias), 27/11, 20/12",
   "area": "Cerebro",
   "cita": "«el cerebro no tiene funciones, esta todo abajo, tiene que ser distinto» (22/11 19:25); «el cerebro que estás usando vos acá no está actualizado como el del panel» (27/11). OBJETIVO.md (20/12): el Cerebro «como el de una persona: no es que tu cerebro está moviendo tu mano, sí envía la señal pero no lo hace», que aprende solo. Reel Dero3H8FGxI: esfera de partículas más dinámica y moderna",
   "pedido": "Cerebro funcional, conectado de verdad con la memoria y el arnés, que aprenda solo y sume conocimiento. 3 veces o más.",
   "se_hizo_segun_fuente": "Parcial. Se conservó el anillo 3D y la esfera; la conexión real y el aprendizaje automático figuran como objetivo pendiente (OBJETIVO.md). Se midieron 77 a 83 animaciones vivas en el Cerebro."
  },
  {
   "fecha": "13/11 08:58, estándar vigente",
   "area": "Rubros separados",
   "cita": "«que cada rubro sea separado eso es importante [...] que no se mezcle nada con nada»",
   "pedido": "Cada rubro (VITA, Kocos Marketing, Compara Tu Obra Social, Automotores Kocos) aislado: nada de un perfil se ve ni se abre desde otro. Regla fija en CLAUDE.md. La «Empresa autónoma» paralela debe ir también totalmente separada.",
   "se_hizo_segun_fuente": "Vigente como regla; el edificio de 1.001 agentes lo respeta por diseño (cada ala solo toca lo suyo)."
  },
  {
   "fecha": "22/11 06:16, 27/11",
   "area": "Proceso / calidad antes de publicar",
   "cita": "«antes de publicar todo, repasa y fijate que cumplen con todos los criterios y exigencias, de funcionabilidad, diseño, expectativas, todo» (22/11 06:16); «hagamos una muestra primero. recolecta todo el contexto antes, mis exigencias, referencias de diseño, mis gustos, mis pedidos, relee el cerebro y contexto entero del proyecto...» (27/11 06:51)",
   "pedido": "Revisar contra todos los criterios antes de publicar y mostrar una muestra primero. Pedido 2 veces. OBJETIVO.md (20/12): que se lea el CRM completo y todas las conversaciones desde el día uno para entender lo que el dueño pidió muchas veces.",
   "se_hizo_segun_fuente": "Se creó el dossier 23 como recolección de contexto; la validación previa a producción no está confirmada."
  },
  {
   "fecha": "27/11 (varias), 20/11",
   "area": "Reglas de ejecución",
   "cita": "«NO ME MANDES CAPTURAS, HACE TODO DIRECTO» (27/11); «Ojo que hay campañas corriendo en el panel, que no se pausen ni nada»; «toca todo lo que quieras, solo no lances campañas»; «pausa todo y pone un checkpoint para retomar, programa retomar todo otra vez tal cual como quedo ahora y con las mismas instrucciones a las 6 31 pm de argentina»; «revisa todas las skills plugins y conectores nuevos, podes ayudarte con muchas cosas»",
   "pedido": "Trabajar directo sin mandarle capturas, no pausar campañas, no lanzar campañas (las lanzan los dueños), dejar checkpoint cuando se corta y retomar programado. Pedido de checkpoint y retoma al menos 5 veces (27/11, 29/11, 04/12, 10/12, 19/12).",
   "se_hizo_segun_fuente": "Reglas incorporadas en ORDENES.md y DUENO.md; se programaron retomas."
  },
  {
   "fecha": "27/11, 05/12",
   "area": "Laboratorio de bots / Oficina arena",
   "cita": "«que se peleen muchos modelos» (DeepSeek y otros en la arena de la Oficina); «la idea es que pruebes todos los agentes»; Laboratorio «está re mal hecho» (27/11); 05/12: arena de 50 versiones de Gemini seguida de un consejo de 20, «Usalas para todo lo que tenés que hacer», «mil subagentes», «a fondo»",
   "pedido": "Arena de modelos compitiendo, Laboratorio bien hecho y uso masivo de subagentes. Repetido 2 veces o más.",
   "se_hizo_segun_fuente": "El Laboratorio figura pendiente de rework. El uso de subagentes aparece en DUENO (punto 10: subagentes con modelo y esfuerzo menores)."
  },
  {
   "fecha": "05/12, 29/11, 19/12",
   "area": "Otros pedidos operativos",
   "cita": "«SACA LA LLAVE» (05/12); modo tutorial que se pueda prender y apagar; «son 4 marcas, ¿cuáles tenés como 3?»; «Horario: atención 24/7 si nos llega un mensaje»; «mostrándome el menú donde cambia» (05/12); «la voz es muy lenta» (29/11); «hace una repasada tambien con este naksha sobre la auditoria, para tener una segunda opinión» (29/11); «pará, guardá todo bien a detalle y haceme un prompt para seguir en otra sesión» (19/12); 11/12: «te estás quedando sin uso, seguí en la api del panel, todo lo que estás haciendo ahora e implementalo»",
   "pedido": "Retirar claves expuestas, tutorial opcional, cuatro marcas bien identificadas, atención 24/7, mostrar el cambio de menú, voz más ágil en reels, segunda opinión de auditoría, handoff detallado al cortarse el uso.",
   "se_hizo_segun_fuente": "Parcial; seguridad sigue pendiente: cambiar el código de ingreso al panel (urgente), hacer privado el repo y rotar claves (CRON_SECRET, Supabase, GitHub)."
  },
  {
   "fecha": "12/12",
   "area": "Errores y diagnóstico",
   "cita": "«hay errores catastróficos, leé Claude Code»; «corré varios subagentes, analizá todo»",
   "pedido": "Diagnóstico completo con varios subagentes en paralelo del estado del panel y de Claude Code.",
   "se_hizo_segun_fuente": "Se produjeron traspaso-panel-2026-12-12 y traspaso-2026-12-12; las ramas p7 (interfaz, funciones, rendimiento, servidor, núcleo) no se terminaron el 11/12 y se pasaron al «Claude del panel» el 12/12."
  },
  {
   "fecha": "20/12 (OBJETIVO.md)",
   "area": "Objetivo final (resumen del dueño)",
   "cita": "«el caos completo… sobre todo lo visual, pedido mil veces con referencias»; efectos «WOW» que favorezcan la productividad; decisiones del dueño en una columna lateral al entrar a los perfiles, resueltas con tilde o cruz; «accesibilidad por sobre todo»; Codex solo para diseño con GPT-6.3 Astra; migraciones las maneja Claude; sin verificar con capturas",
   "pedido": "1) Inicio 3D súper fluido con el estilo propio. 2) Luego botones y panel como hoy, pero con diseño muy bien hecho, no genérico. 3) Jarvis con control real, Oficina y Cerebro conectados. 4) Empresa autónoma paralela con la base del dueño; captación, venta y derivación siempre manuales. 5) Leer el CRM y todas las conversaciones para entender lo que pidió muchas veces.",
   "se_hizo_segun_fuente": "Nada integrado en main al 19/12 (main en 2c46ccf1). El PR 118 reúne 9 arreglos."
  }
 ],
 "referencias_visuales": [
  "Reel Instagram Dero3H8FGxI (21/11): esfera de partículas sobre negro con resplandor bordó. Lo quiere para el Cerebro, «más dinámico, moderno atractivo».",
  "Reel Instagram Df_jVF6tEfn «The Zoetrope» (22/11): anillo de pantallas en forma de túnel, títulos serif editoriales. Pidió «ayudarme a lograr animaciones y diseños asi. para aplicar al panel».",
  "Reel Instagram Df_FX4uxE7t «Websites in 2026» (22/11): galería 3D curva. Pidió «Ayudarme a lograr diseños asi, para todo, para el panel».",
  "Reel Instagram Df93dArgY10 (22/11): bento, vidrio sobre círculos, neumorfismo, mesh y parallax. Marcó los componentes en naranja, «NO el fondo»; la aplicación con colores vivos fue rechazada.",
  "Reels Instagram DfJiHrmipzE y Df2metRMxRX (22/11): edificio 3D isométrico de noche, en corte, con salas, agentes caminando con cartel de nombre y panel lateral; las tareas se llevan al Cerebro. Pedido: «asi quiero que sea la oficina».",
  "Reel Instagram Df-EFpbRbN7 «Arena»: no se tomó como referencia.",
  "Instagram code.xr / Topmate (13/11): Glassy Dashboard, Sidebar y Navigation Tabs, «bien llamativo».",
  "Reel julianeaborna (20/11): «efectos wow, que te dejen realmente pensando».",
  "Reel de una app que une cuentas de Claude, ChatGPT y Antigravity en un solo contexto (12/12): modelo de la pantalla /claude; captura en cerebro/referencia-claude-inicio.jpg.",
  "Chat de Codex (19/12, orden 25), con enlace al chat de ChatGPT: estilo «Lit Room» para el inicio 3D y «Night Garden Path» para Oficina/Edificio, más videos de referencia en la PC del dueño (se guarda solo el enlace, no se copian datos).",
  "Brief CRM del 22/11: Stripe, Vercel, Pipedrive, HubSpot, Close, Superhuman, Linear, Polar, Attio, Folk; pidió «referencias de otras paginas, crms». El brief «diseno-premium» lista 11 referencias medidas (Geist, paleta oscura).",
  "Hojas de Automotores Kocos (24/10): «pero si ya tenes logos, paleta de colores, todo».",
  "Estilo aprobado: panel clásico con detalle fino, oscuro, tonos profundos, anillos, sombras suaves, premium «como un editor profesional»; anillos o estadísticas circulares y animaciones simples (22/11).",
  "Estilos del dossier de 12/12 para trabajo de diseño: skills vectorlab-ux-skills e intuitive-software-design; motion de 100/150/200/300 ms, ease-out al entrar y ease-in al salir, solo transform y opacity, sin rebotes ni loops decorativos."
 ],
 "rechazos": [
  {
   "fecha": "06/10",
   "cita": "«Parecen hechas por un niño»"
  },
  {
   "fecha": "24/10",
   "cita": "Rechazó el selector Simple/Avanzado."
  },
  {
   "fecha": "08/11",
   "cita": "«esas palabras chiquitas que agregas arriba del titulo tambien»; «no quiero contenido generico»; «No sirve, no te lleva a nada»"
  },
  {
   "fecha": "09/11",
   "cita": "«muchos detalles asi [...] los hacen parecer muy hechas por ia»"
  },
  {
   "fecha": "13/11",
   "cita": "«las estadisticas que sumaste son basicas, no puedo ver nada»"
  },
  {
   "fecha": "15/11",
   "cita": "«demasiado complicado [...] no se ni como usarlo» (Laboratorio y asistente)"
  },
  {
   "fecha": "21/11 10:53",
   "cita": "«el color del boton se ve mal, esta muy grande sin animaciones»"
  },
  {
   "fecha": "22/11 05:48",
   "cita": "«no tarjetas y animaciones genericas, basicas, usa sombras»"
  },
  {
   "fecha": "22/11 18:20",
   "cita": "«el diseño tampoco esta acorde, las animaciones»"
  },
  {
   "fecha": "22/11 19:25",
   "cita": "«el diseño sigue siendo super basico, no tiene animaciones, hd nada [...] no aplicaste nada»"
  },
  {
   "fecha": "22/11 20:52",
   "cita": "«no lo hagas tan colorido [...] hace colores simples no todo como un juego»"
  },
  {
   "fecha": "22/11 21:17",
   "cita": "«pero colores mas suaves y no llamativos»; «que no se muevan los carteles con el mouse, clickeando los botones de costado»"
  },
  {
   "fecha": "22/11 cierre",
   "cita": "«ese fondo raro no, manteniendo la estetica clasica del panel pero sumando detalles»; «no tiene ningún rediseño gráfico, solo mínimos detalles… más feo y más desorganizado»; «super básico, pura decoración»"
  },
  {
   "fecha": "27/11",
   "cita": "«no una app de colegio»; «no todo llamativo y exhorbitante como esta ahora»; «la tipografia tambien es rara en TODO el panel»; «esos colores así re contra infantiles y de colegio»; rechazó la lámpara de entrada («en vez de la lampara»)"
  },
  {
   "fecha": "29/11",
   "cita": "Los reels en serie del 28/11: «genéricos, no tienen gancho, no tienen guion… no tienen alma… la voz es muy lenta, hay errores»"
  },
  {
   "fecha": "11/12",
   "cita": "«sacaste animaciones, lo dejaste horrible»; «el panel sigue andando lentísimo»; «Otra vez hasta perdió funciones»"
  },
  {
   "fecha": "12/12",
   "cita": "«en todo el panel está mal hecho… los tamaños, colores, accesos directos, funciones, accesibilidad»; «hay errores catastróficos»"
  },
  {
   "fecha": "19/12",
   "cita": "El feed actual de Instagram y Facebook de las marcas como referencia de diseño: «estan horribles»"
  }
 ]
}