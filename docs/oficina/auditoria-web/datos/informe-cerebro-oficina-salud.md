# Auditoría en navegador · Cerebro, Oficina y Salud (28-29/11)

Producción, solo lectura, sin datos personales. Scripts 01 a 09 en esta carpeta; capturas `cos-*` en `../shots/`.

## Cobertura
- /salud en los 4 rubros (1440 oscuro): vista simple, «Ver detalle técnico», «Ver más», «Más opciones» y los 8 destinos de las acciones sugeridas.
- /cerebro (es una sola pantalla para los 4 rubros; se comprobó que el texto es idéntico entrando desde cada uno): las 11 pantallas del anillo abiertas, Escape, flechas, 1440, 1024, teléfono y modo claro; animaciones medidas por cuadros.
- /oficina (ídem, una sola): 5 pestañas, detalle de tarea abierta y cerrada, formulario «Dejar una tarea» (abierto y cerrado sin enviar), lista de 43 agentes, sala Ingeniería, chat de un agente (sin escribir), «Recorrer», «Vista», 1024, teléfono, claro.
- /bandeja en Jurídico y Marketing (pedidos a Claude). Sin sesión: las 4 rutas mandan a /login.
- NO cubierto (requiere acción): Preguntale / Enseñale / Ordenale, «Ya lo hice», «Proponer cambio», «Mandar a Claude», «Convertir en pedido», «Arrancar ahora», aprobar o descartar, escribirle a un agente, archivar lo aprendido. Tampoco /salud a 1024 ni en teléfono.

## Hallazgos (de más a menos grave)
1. ALTO · Cerebro: Pendientes, «Recomienda hoy», Alertas, Propuestas y «Lo que tenía mal» son texto fijo del 21-22/11 (`src/lib/cerebro/contenido.ts:57-160`, `recomendaciones.ts:20`). El pie dice «las cifras se leen en vivo». Hay alertas ya vencidas contra lo que muestra el propio panel.
2. ALTO · La barra de salud de cada pantalla y la tarjeta Salud del Cerebro no leen las líneas de Wasender (`barra-salud.tsx:21`, `app/cerebro/page.tsx:60`). En Marketing la barra no aparece aunque su única línea está caída desde el 15/11; el Cerebro dice 3 problemas y son 5.
3. ALTO · Oficina: «43 agentes en línea» es el largo del catálogo (`oficina-visual.tsx:369`) con Claude sin conectar; «hablá con cada agente» devuelve frases armadas, sin IA (`lib/oficina/recorrido.ts:251`).
4. ALTO · Oficina: la única tarea abierta lleva 34 h en la mesa de entrada esperando a Claude (sin conectar), con la barra de avance llena («3 de 3 escritorios»).
5. ALTO · Salud Jurídico: 16 seguimientos que no salieron quedan detrás de «Ver más» mientras la tarjeta dice «Lo demás está en orden».
6. MEDIO · Salud: acciones que no llevan al lugar (calidad de Meta → Campañas; «Configuración › Líneas» → Configuración con todo cerrado).
7. MEDIO · Salud: «Mensajes entrantes: en orden» es de todo el sistema; en Autos figura en verde con la línea sin recibir.
8. MEDIO · Salud Coberturas: «retenido por seguridad» y el detalle técnico dice que el modelo no respondió en 20 s.
9. MEDIO · Cerebro: contadores que no cierran (9 tareas abiertas vs 1; 7 urgentes y lista de 4; «1 cosas aprendidas»).
10. MEDIO · Cerebro: la esfera de contactos se encima con las tarjetas de atrás (1440, 1024, claro).
11. MEDIO · Cerebro: error de React #418 en 3 de 7 cargas.
12. MEDIO · Cerebro Pendientes: 5 preguntas sin lugar para contestarlas.
13. MEDIO · Cerebro Mapa: lista en jerga, sin mapa; tarjeta enorme vacía.
14. MEDIO · Cerebro Jarvis: propuesta con nombre y mensaje de un prospecto de Jurídico visible desde cualquier rubro.
15. MEDIO · Oficina: resultados con markdown crudo y jerga (arena, R1, opus+sonnet).
16. MEDIO · Oficina a 1024 y teléfono: barra de salas pisa el panel; carteles de salas y agentes encimados.
17. MEDIO · /api/jarvis/parte tarda ~9,3 s en cada pantalla con marco (Salud, Bandeja).
18. BAJO · Cerebro y Oficina ignoran el modo claro; pruebas «PRUEBA AUDITORÍA 27/11» a la vista; plurales; instrucciones distintas sobre cuándo toma Claude un pedido; «Para repasar» dice que todo pasó por Claude y hay cerradas «sin repasar»; rótulo «(Meta)» en Marketing; 4.ª tarjeta huérfana en «Ver más».

## Lo que anda bien
Sin 4xx/5xx ni pedidos fallidos en la zona. Los indicadores de Salud salen de la base y cada rubro ve solo lo suyo más lo global. Las animaciones del Cerebro y la Oficina siguen después de abrir y cerrar. Escape cierra y devuelve el foco. Sin desborde horizontal.
