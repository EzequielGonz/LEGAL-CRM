# Orden del panel: estados de atención, Salud, Cerebro e interfaces (11/12)

Pedido del dueño (11/12): «los cierres caídos, atención de una persona y demás tienen que estar bien; hay algunos que ya resolvieron y aparecen como interesados. La salud del sistema está súper escondida, el cerebro está súper mal hecho, las interfaces y funcionalidad también».

## Lo que se vio (base y capturas reales, main 36bebf4/235edf3)
- Atención: 41 charlas en «requiere humano» (Jurídico 20, Coberturas 11, Marketing 5, Autos 4) y 1 en curso. Entre ellas, últimos mensajes como «No me escriban más» y «Ya lo resolví» marcados «Espera hace 7 h». El cierre automático cerraba charlas sin respuesta (QA B1).
- Cada pantalla (Hoy, Chats, Contactos, Estadísticas, Captados) deriva el estado por su cuenta: por eso las cifras no coinciden.
- Salud: escondida en «Más»; textos contradictorios («0 errores… se terminó el crédito»).
- Cerebro: carrusel 3D de tarjetas pastel (rechazadas por el dueño), cifras en 0 que no coinciden con la Oficina, marcos de selección de editor visibles en el título.

## Opciones
| | A · Una fuente de verdad + reordenar (elegida) | B · Parche por pantalla | C · Rediseño total |
|---|---|---|---|
| Qué | Una función pura de estado de atención usada por todas las pantallas; Salud al menú; Cerebro funcional; retoques de interfaz | Arreglar cada pantalla por separado | Panel nuevo |
| Costo | Medio (3–4 tandas) | Bajo | Alto |
| Riesgo | Bajo: cambia lectura, no datos | Las cifras siguen sin coincidir | Alto; el dueño pidió mejorar, no rehacer |

## Diseño elegido (A)
1. **Estado de atención único** (`src/lib/atencion/estado.ts`, puro, con pruebas): a partir del último entrante, la última respuesta y la marca del bot → `espera_persona` | `atiende_persona` | `bot` | `ya_resuelto` | `baja` | `cerrado`. Lo usan Hoy, Chats, Contactos, Captados y Estadísticas. Cierre: nunca sin respuesta salvo intención de cierre o baja (en curso, agente srv2).
2. **Salud visible**: ítem del menú principal con contador rojo; una sola franja global, compacta, igual en todas las pantallas, que lleva a Salud; textos sin contradicciones.
3. **Cerebro funcional**: fondo oscuro clásico; arriba la caja «Preguntale / Enseñale / Ordenale»; debajo una lista en tarjetas oscuras con cifras reales y enlace (Para decidir, Oficina, Salud, Aprendido, Memoria). El 3D queda como «vista animada» opcional, apagada por defecto.
4. **Interfaces** (crítica naksha 11/12): Jarvis en un lugar, Chats y Contactos abren en lo que hay que atender, búsqueda al escribir, Hoy compacto, velocidad de Hoy/Casos cerrados/Recuperar.

## Fallas y vuelta atrás
Todo es código de lectura y pantalla: si algo falla, se vuelve con el respaldo de main. Ninguna migración nueva salvo que haga falta un índice (se consulta antes).
