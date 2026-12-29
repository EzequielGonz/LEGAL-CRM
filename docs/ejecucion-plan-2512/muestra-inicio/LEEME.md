# Muestra del inicio nuevo: la sala

Página suelta con datos inventados. No es el panel ni se aplica al panel sin el «este sí» del dueño.

Se abre con `python3 -m http.server 8098 -d docs/ejecucion-plan-2512/muestra-inicio`.

| Parte | Archivos | De quién sale |
|---|---|---|
| Sala 3D: madera, luz, ciudad, escritorios y personas | `sala/escena.js`, `sala/exterior.js`, `sala/interior.js`, `sala/arranque.js` | Oficina V3 de Codex, adaptada a cuatro negocios |
| Cámara, encendido de luces, hora del día, calidad según el equipo | `sala.js` | Claude |
| Pantallas de la pared y de los escritorios | `pantallas.js` | Claude |
| Ingreso, saludo, Jarvis, vista de lista | `index.html`, `inicio.css`, `inicio.js` | Claude |
| Chats con Jarvis adentro | `trabajo.js`, `trabajo.css` | Claude |
| Motor 3D (three.js, licencia MIT) | `sala/three.js` | Terceros |

El contrato entre las partes está en `CONTRATO.md`.
