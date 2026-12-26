# Guardado sin publicar: las llamadas no se agendan en días cerrados

**El dueño dijo que no se publica (26/12, 06:07).** Queda archivado; no se une a la rama ni a `main` sin un pedido suyo.

El cambio está en `llamadas-en-dias-cerrados.patch`, hecho sobre `8f560739`. Pasó los controles, pero la segunda revisión lo frenó. Si algún día se retoma, faltan estos cinco puntos:

1. Si la persona dice «no puedo el lunes, mejor el viernes» y el viernes está cerrado, la llamada del lunes sigue confirmada y con sus recordatorios.
2. Un día con horario reducido se informa como cerrado entero.
3. Puede salir el menú de días además del aviso de día cerrado.
4. Si no se puede leer el calendario, la llamada se agenda igual en el feriado.
5. Con quince días cerrados seguidos, el respaldo puede caer en fin de semana.

Mientras tanto, si alguien elige un día cerrado, el equipo corre la llamada a mano desde Citas.
