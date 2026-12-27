# Muestra local de materiales y navegación

Sólo para evaluación visual. No forma parte de la aplicación desplegada. El generador reutiliza las muestras ficticias de identidades e inicio y la tipografía existente del repositorio. Los modelos geométricos se construyen localmente. No se publican exportaciones, imágenes de la interfaz ni datos de prueba.

Desde esta carpeta, con Node, Three del proyecto, esbuild, GSAP 3 y Playwright con Chromium disponibles localmente, ejecutar `node crear.cjs /ruta/fuera-del-repositorio/Panel.html`. Si las dependencias están en otra carpeta se puede usar NODE_PATH. Para elegir un navegador instalado usar CHROME. PW admite la ruta del módulo Playwright.

Abrir el archivo generado. En cada identidad, «Ver en 3D» abre el objeto y los accesos a pendientes. Hay giro por arrastre y por botones, y una vista fija cuando no hay WebGL. La sala es un ensayo separado dentro del mismo archivo. Al volver se conserva la vista anterior y se desmonta la escena. No hay sincronización de datos entre las dos demostraciones.

Para la prueba aislada, ejecutar `node probar.cjs /ruta/fuera-del-repositorio/Panel.html`. Incluye controles de movimiento reducido, navegación, borradores, modos, cambios de luz y alternativa sin aceleración gráfica. La simulación de celular usa el navegador de escritorio.
