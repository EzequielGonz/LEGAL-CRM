# Arnés de la empresa de agentes (12/12)

Pedido del dueño: los agentes lanzan campañas, recontactan, suben plantillas, publican y mejoran el bot **sin su aprobación**, y aprenden de los resultados (ORDENES 11, 17 y 21). Lo decidió con «POR ESO ES MUY IMPORTANTE EL ARNES».

## Qué dijo el consejo de las 16 mentes (12/12)
Puntajes de 2 a 4 (ninguno 5). Coincidencia total en cinco puntos, que son la base del arnés:
1. Los frenos van en código; ningún agente puede reescribirlos (ni cuando «arregla el panel»).
2. Quien dice «no» queda afuera para siempre.
3. Volumen escalonado por línea según la calidad de Meta; corte automático ante alarma. (19/12: el dueño lo reemplazó por un tope fijo de 100 mensajes por perfil y por día; el corte automático queda solo para la calidad roja.)
4. Se mide en clientes captados contra un grupo de control, no en mensajes ni en respuestas.
5. El 90 % es código determinista; el modelo decide solo en puntos clave (USD 35/mes no alcanzan para más).

## Dónde vive
- Reglas: `src/lib/oficina/empresa/arnes.ts` (puro, con pruebas en `tests/unitarias/oficina-arnes.test.ts`).
- Puerta: `exigirArnes()` en `salidas.ts`. Toda acción hacia afuera pasa por ahí; lo desconocido nunca pasa.
- Base (0710, aplicada 12/12): `empresa_arnes_rubro` (interruptor por rubro, nace apagado), `empresa_arnes_linea` (pausas por alarma), `empresa_arnes_acciones` (registro de cada intento y su decisión).

## Reglas (resumen)
| Regla | Valor |
|---|---|
| Interruptor | Por rubro; apagado hasta que se prende |
| Rubros | Un rol solo actúa sobre su rubro; los de todo el panel no tocan prospectos |
| Línea | Verde o amarilla: cupo completo y se lanzan campañas nuevas (19/12: «solo el rojo frena»). Roja o desconocida: nada |
| Tope por perfil y día (19/12, ORDEN 24) | 100 mensajes de la empresa por día argentino en cada perfil (Jurídico, Coberturas, Autos, Marketing), recontactos y campañas nuevas juntos, desde el primer día. Nunca más que la mitad del límite diario de Meta para el número. Lo usado = lo mayor entre lo autorizado hoy y lo que salió hoy más lo que espera en la cola de las campañas «Cerebro · » en curso. Si en el mismo latido hay recontacto y campaña nueva, la nueva se guarda la mitad y lo que uno no usa lo toma el otro |
| Alarmas | Solo la calidad roja de Meta pausa la línea 72 h. Bajas ≥ 3 % (con 20 envíos o más): aviso. 131049: dato y aviso (≥ 30 %), nunca freno (19/12, ORDEN 23) |
| 131049 (19/12, ORDEN 23) | No frena, no pausa ni baja el cupo. Quien recibió el rechazo vuelve sola a la cola, en su misma campaña, a los 4 días (96 h): máximo 2 reintentos por persona (contados con `attempts`, sin migración), rechazos de hasta 14 días, nunca en campañas archivadas ni de Wasender; las pausadas no se reanudan y las terminadas se reabren solo para esas filas. Etapa del latido cada 10 minutos (`src/lib/envios/reintento-131049*.ts`); cada tanda en `ops_change_log` como `campana_reintento_131049_auto` |
| Personas | Nunca a quien pidió la baja, está con una persona o ya es cliente; 7 días entre mensajes; 3 recontactos sin respuesta y se termina |
| Grupo de control | 10 % fijo por persona, nunca recontactado |
| Horario | Lunes a sábado, 9 a 20 (Argentina) |
| Plantillas | Solo aprobadas por Meta y sin calidad baja; 2 nuevas por día y rubro |
| Redes | 2 publicaciones por día y marca |
| Textos | Sin promesas de resultado (en VITA, nunca), sin cifras sin fuente, sin marcas prohibidas |
| Bot | Una versión nueva se activa solo si gana la evaluación |
| Código | La empresa nunca toca el arnés, los frenos, migraciones, acceso ni configuración |

## Lo que falta (en orden)
1. Ejecutor en el servidor: lee línea, personas y plantillas; llama a `exigirArnes`; crea la campaña en el motor de campañas existente (que ya respeta las detenciones y el tope de 3 por persona); anota en `empresa_arnes_acciones` y en la bitácora del Cerebro.
2. Pantalla del arnés en la Oficina: interruptor por rubro, cupo de hoy por perfil (100), frenos activos y «qué funciona» (captados contra el control).
3. Prender VITA primero; después los demás rubros (19/12: ya no hay escalones, el tope es 100 por perfil desde el primer día).
