# Las cifras lentas · antes y después

26/12/2026. Rama `claude/velocidad-recorridos-2512`. Todo medido en el laboratorio, con datos inventados y el volumen real de producción.

| Estado | |
|---|---|
| Implementado | código de pantallas y migración `0724_cifras_livianas.sql` |
| Probado | en el laboratorio |
| Publicado | los cambios de pantallas de esta rama, no |
| Migración 0724 en la base real | aplicada por Dirección (orden 50) y comprobada: funciones iguales al archivo e índices sanos |

## 1. Las dos consultas pesadas (migración 0724)

Mismo resultado, menos trabajo. Mediana en milisegundos y páginas de la base que toca cada una.

| Cálculo | Tiempo | Páginas leídas |
|---|---|---|
| Campaña de 1.147 personas | 196,8 → 55,5 | 37.092 → 5.116 |
| Campaña de 208 personas | 58,2 → 14,1 | 7.890 → 2.188 |
| Las 75 campañas, una por una | 5.504 → 1.814 | 866.376 → 199.928 |
| Negocio jurídico | 20,5 → 15,5 | 2.253 → 693 |
| Marketing | 11,4 → 8,4 | 1.555 → 617 |
| Coberturas | 9,2 → 7,4 | 1.264 → 607 |
| 0 km | 8,1 → 6,4 | 1.436 → 592 |

Con 12 pedidos a la vez: la mitad tarda 96 → 47 ms, el 95 % menos de 286 → 169 ms, el peor caso 612 → 220 ms.

**Son las mismas cifras.** 75 campañas y 4 negocios: ninguna distinta. Con los datos deformados al azar seis veces: ninguna distinta. La vuelta atrás deja las funciones originales idénticas.

### En la base real (26/12, 06:27 a 06:35, solo lectura, PostgreSQL 17)

| Comprobación | Resultado |
|---|---|
| Cálculo nuevo contra el viejo, con los datos reales | 73 campañas y 4 negocios: todos iguales |
| Las seis campañas más grandes (1.261 a 2.178 personas) | entre 23 y 93 ms; una pasada aislada tardó 2 s con la base ocupada |
| Uso real del panel, negocio | 1.053 ms de media en 3.511 pedidos → 325 ms en los 12 primeros |
| Uso real del panel, campaña | 600 ms de media en 4.671 pedidos → 178 ms en los 61 primeros |

El «después» son pocos pedidos y sin campañas enviando. El «antes» incluye días enteros con envíos.

## 2. Las pantallas (solo código, sin la migración)

Diez pantallas, cada una sin nada guardado. Se cuenta hasta que el contenido queda quieto; en Perfiles, hasta que termina de cargar. Milisegundos, una pasada.

| Pantalla | Base normal | Las cifras se cortan a los 8 s | Casi toda la base se corta a los 8 s |
|---|---|---|---|
| Campañas | 2.217 → 2.061 | **8.449 → 5.630** | 8.048 → 8.043 |
| Una campaña | 1.486 → 1.224 | **8.324 → 5.163** | 8.072 → 8.040 |
| Resultados | 2.150 → 1.373 | **8.695 → 5.107** | 16.099 → 6.144 |
| Agentes | 2.195 → 1.421 | **7.405 → 5.101** | 7.376 → 5.404 |
| Estadísticas | 1.926 → 1.207 | **6.922 → 5.045** | 8.033 → 5.039 |
| Hoy | 2.538 → 1.824 | 2.624 → 2.624 | 16.425 → 16.132 |
| Conversaciones | 2.149 → 1.591 | 2.734 → 2.691 | 16.367 → 11.056 |
| Contactos | 2.457 → 2.076 | 1.995 → 1.267 | 8.381 → 8.373 |
| Perfiles | 1.325 → 1.467 | 5.126 → 5.120 | 21.387 → 10.477 |
| Salud | 1.270 → 1.094 | 909 → 538 | 16.360 → 16.091 |

- Lecturas a la base para las diez pantallas con la base normal: **693 → 368**. Las de destinatarios de campañas: 340 → 8.
- Una parte de esto lo hizo Dirección en `469d309`, `dd9c0cf` y `dd34035`: turnos de a dos, descanso cuando la base no da más y los agendados en una sola consulta. El «antes» es `5ab2ea2`, sin eso.
- Las diez pantallas se abren a la vez. Con casi todo cortado se estorban entre ellas: Hoy, sola, tarda 8 s.
- La lista de quién espera respuesta, en Hoy, sigue sin tope a propósito: es la que no puede faltar.

## 3. Qué dejó de afirmar en falso

En estas pruebas ninguna pantalla cayó entera, ni antes ni después. Pero con la base cortando decían cosas que no eran.

| Pantalla | Antes | Ahora |
|---|---|---|
| Campañas | «Todavía no hay campañas» debajo del error | solo el error |
| Una campaña | «no existe» y «Destinatarios: 0» | «No se pudo leer la campaña», «sin dato» |
| Estadísticas | «Civil: 0 · Penal: 0», «No hay citas próximas» | «sin dato», «No se pudieron leer las citas» |
| Resultados | «0 personas» | «No se pudieron cargar los resultados», con Reintentar |
| Agentes | «0 conversaciones» | «No se pudieron leer las cifras» |
| Salud | «Todavía no entró ningún mensaje», fallas en cero | dice qué no pudo leer |

**Número viejo:** al abrir una campaña o un negocio que nadie miró hace rato, salía el número guardado de la última vez, sin aviso. Ahora se espera 2,5 s el nuevo; si no llega, sale el guardado con su hora («Cifras de las 14:05»).

## 4. Lo que se dejó de pedir

- Dos pedidos iguales a la vez hacen una sola lectura.
- Una cifra que la caché ya da por vencida no se retiene otro minuto en la memoria del servidor.
- Las cifras de una campaña terminada o archivada se guardan 5 minutos en vez de 1.
- La semana de Hoy, si le falta una cifra, ya no vuelve a pedir las cinco.
- **Contar mensajes** (271 ms, 2.392 veces): no lo pedían las pantallas, lo pide el latido cada diez minutos para saber si una línea recibe avisos. Si a la línea le entró algo, dos de los tres conteos no cambian la decisión y ya no se hacen.

## 5. Las otras consultas de la lista

| Consulta | Qué pasó |
|---|---|
| `campaign_contacts` con `contacts` | casi desaparece: era la lista de campañas |
| `followup_candidates` | no se tocó: es del motor de seguimiento, fuera de esta tarea. En el laboratorio tarda 10 ms |
| `personas_que_escribieron`, `embudo_etapa` | no se tocaron: 5 ms y entre 7 y 25 ms en el laboratorio. Su demora en producción parece ser espera, no trabajo propio (no comprobado) |

## 6. Pruebas

| Control | Resultado |
|---|---|
| Unitarias (`8b721b8`) | 4.957: 4.935 pasan, 0 fallan |
| De punta a punta, versión final, con la 0724 | 361, 0 fallan |
| Recorridos en computadora y celular, versión final | 217 pasos en verde |
| Salidas a internet del panel de prueba | ninguna |

## 7. Aplicar y volver atrás

- **Aplicar:** `docs/ejecucion-plan-2512/migraciones/0724_cifras_livianas.sql`, siguiendo los pasos del comienzo del archivo (una sentencia por vez, sin campañas enviando ni bases cargándose). Se puede correr dos veces.
- **Volver atrás:** `docs/ejecucion-plan-2512/migraciones/vuelta-atras/0724_cifras_livianas.sql`. Ninguna de las dos toca datos.
- El panel muestra lo mismo con la migración y sin ella (comprobado en las diez pantallas).

## 8. Lo que no dice esta medición

- El laboratorio usa PostgreSQL 16 y producción 17, y tiene toda la base en memoria. Los milisegundos no se trasladan; las páginas leídas sí orientan.
- El volumen es el real, pero el reparto es supuesto: 70 campañas, 2.400 detenciones y cuánto toca a cada negocio.
- Algunas cifras chicas (la semana de Hoy, los conteos de las listas) no traen hora: si la base tarda, la primera vez puede salir la guardada sin aviso.

## 9. Medir de nuevo

`tests/laboratorio/sembrar-volumen.sql` siembra el volumen en una base `crm_volumen` ya preparada.

## Cortes de las 07:34 y 07:46 del 26/12: no era la base

**Qué se vio.** Siete avisos «la base no contestó a tiempo» o «la base está ocupada» en cinco campañas, con la base ya en Micro y sin campañas enviando.

**Qué pasó (comprobado en los registros).**

| Dato | Valor |
|---|---|
| Entró el pedido de Jurídico | 07:46:11,407 |
| Salieron los cinco avisos | 07:46:11,476 a ,478 (70 ms después; un corte real tarda 12 s) |
| Pedidos de cifras a la base entre 07:37:09 y 07:46:11 | ninguno |
| Cifras que la base contestó entre 07:32 y 07:47 | todas bien, la más lenta 0,7 s |
| Consultas canceladas por la base entre 07:25 y 08:34 | ninguna |

Los avisos eran de la visita anterior. Al navegar dentro del panel, Next contesta con la cifra guardada y no espera a que termine de renovarse (`generateDynamicFlightRenderResult`; al abrir la página entera sí espera). Vercel congela la función apenas contesta; la lectura queda a mitad y, al llegar otra visita, el reloj de 12 s vence de golpe. Que la función se congeló se deduce de estos tiempos: Vercel no lo registra.

**Consecuencias.** La cifra vieja quedaba hasta la visita siguiente, y dos cortes falsos seguidos ponían a descansar 10 s las lecturas buenas.

**Arreglo (en la rama, sin publicar).**
- `seguirHastaGuardar`: la función sigue viva hasta que la cifra nueva queda guardada. Vale para campañas y negocios.
- `turnos.ts`: si el reloj vence mucho después de su hora, se lee de nuevo una vez y no cuenta como base llena.
- Se siguen pidiendo de a dos: no eran muchas juntas, así que bajar a una solo haría más lenta la pantalla.

**Probado:** tipos, estilo y unitarias (5.287, 0 fallan; 2 nuevas para este caso). **Sin probar:** el congelamiento real solo ocurre en Vercel; se confirma después de publicar, mirando que no vuelvan estos avisos. **Sin tocar:** otras lecturas guardadas con `unstable_cache` (conteos, semana, salud) pueden quedar a medias igual, pero no pasan por los turnos ni frenan a otras.

**Velocidad real desde las 06:41 hasta las 08:34:** negocio, 144 pedidos, 114 ms de media (histórica: 1.050); campaña, 243 pedidos, 34 ms de media (histórica: 594).

## Velocidad real del día completo (26/12, 06:41 a 20:40 AR)

| Cifra | Pedidos | Media del día | Media histórica hasta las 06:41 |
|---|---|---|---|
| Negocio | 1.806 | 131 ms | 1.050 ms |
| Campaña | 1.432 | 16 ms | 594 ms |

Entre las 06:45 y las 20:40 la base contestó todos los pedidos de estas dos cifras sin errores; el más lento tardó 0,75 s vistos desde la entrada de la base. Los avisos de corte de las 07:34 y 07:46 no volvieron, aunque el arreglo todavía no está publicado: hubo pocas visitas al panel, así que no prueba nada.
