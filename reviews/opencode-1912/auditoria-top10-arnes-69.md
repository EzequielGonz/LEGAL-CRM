# Auditoría de la corrida #69 (arnés-mapa, Nemotron, nota 90) contra código y base · 19/12

Única categoría del TOP10 de la arena con resultados (86 corridas, 83 con error). Se contrastó cada afirmación fuerte.

| Afirmación de OpenCode | Veredicto | Prueba |
|---|---|---|
| Faltan aplicar 0709, 0711 y 0712 | **Falso** | Las tablas existen en la base: `cerebro_bitacora`, `cerebro_ordenes`, `cerebro_directorio_votos`, `empresa_arnes_linea_dia`, `oficina_empresa_ejecuciones`, `oficina_empresa_votos`. La única pendiente es 0716. |
| `validarAnotacion` no tapa datos personales ni claves | **Falso** | `bitacora.ts:102` rechaza lo que parece clave; `limpiarTexto` (`:80`) tapa claves y datos personales con `taparDatosPersonales`. |
| El chat de Claude no fuerza `perfil` (`chat/route.ts:197`) | **Cierto, a propósito** | Es el chat general de los dueños (`rubroId: null`), con `requireSession`. Ve los cuatro perfiles por diseño; no es una fuga entre rubros. |
| No hay mano que suba plantillas a Meta | **Cierto** | `orquestador-servidor.ts:393`: la orden `subir_plantilla` va a la cola y a «Para tu OK»; subirla a Meta no está conectado. Pendiente conocido. |

Conclusión: de 4 hallazgos fuertes, 2 son falsos y 2 ya estaban sabidos. No hay arreglo nuevo que salga de esta corrida. La arena tiene que repetir las otras categorías con un modelo que funcione.
