# Etapa 4 · Chats: qué incluye

Rama `claude/bandeja-nueva-2512`. **Publicada el 26/12 a las 07:21** (`bcf0fa74`). El arreglo del presupuesto con una pregunta está en la rama, sin publicar (`INFORME.md`).

## Qué vas a ver distinto al abrir Chats

| Antes | Ahora |
|---|---|
| Una lista larga con filtros, distinta en cada negocio | Cinco grupos, siempre en este orden y en los cuatro negocios: Captados, Prioritarios, Seguimiento, Todas, Incidencias |
| Abría en la lista completa | Abre en Prioritarios: los que te necesitan a vos, con el motivo escrito en cada fila |
| La misma lista de trabajo en cuatro lugares | Una sola. «Activos» y «Responder» llevan a Chats, ya filtrado |
| Con más de 24 h sin respuesta, había que ir a buscar una plantilla | El saludo aparece en el mismo chat, con vista previa, y elegís al enviarlo: «seguir yo» o «que siga el asistente» |
| Si fallaba una lectura podía parecer que no había nadie | Dice «—» y «Reintentar». Nunca un cero falso |
| Cada número contaba distinto | La cifra de un grupo es la cantidad de filas que tiene |

En el celular se llega a un chat pendiente en dos toques.

## Lotes

| Lote | Qué hace |
|---|---|
| 4A | Los datos de los cinco grupos. La persona es una sola aunque escriba por dos canales |
| 4B | La lista, los filtros y el marco, iguales en los cuatro negocios |
| 4C | Saludo con la ventana cerrada y quién sigue |
| 4D | Un mensaje a mano no sale dos veces; el borrador no se pierde ni pasa de un negocio a otro |
| 4E | El presupuesto no te saca un chat que tomaste. Si no se sabe si salió, queda «Sin confirmar» y no se reenvía solo |
| 4F | Las direcciones viejas llevan a la vista correcta, con el mismo negocio |
| 4G | Recorrido automático de los 25 casos: `tests/laboratorio/recorridos/chats-grupos.cjs` |

## Qué quedó afuera

- **Las pestañas «Activos» e «Incidencias» de arriba.** Siguen a la vista y llevan bien, pero ya sobran. Se sacan con el menú nuevo (plano 03).
- **«Derivar» dentro del chat.** Hoy abre la ficha. La derivación completa es del plano 05.

## Volver atrás

Cada lote es un commit. Volver al anterior devuelve la lista de antes; las direcciones siguen andando.
