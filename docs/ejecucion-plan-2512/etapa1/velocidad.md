# Etapa 1C · Velocidad

## Línea de base (antes de tocar el código)

- **Versión medida:** commit `e3cfd94`, compilada, en el panel de laboratorio (datos inventados).
- **Fecha y hora:** 25/12/2026, 12:31 a 12:47 (AR).
- **Muestras:** 20 por fila. Tiempos en milisegundos.
- **Máquina:** 4 núcleos compartidos con otros programas; carga 3,7 al empezar y 2,3 al terminar.
- **Vistas:** computadora (1440x900), celular (390x844) y celular frenado (390x844, procesador 4 veces más lento, red de 150 ms y 4 Mb/s). El frenado hace de «celular de referencia»: el plan no define uno.

| Vista | Qué | Caché | n | p50 | p75 | p95 | Peor | Lentos | Fallidos |
|---|---|---|---|---|---|---|---|---|---|
| pc | inicio | fría | 20 | 376 | 574 | 934 | 1028 | 0 | 0 |
| pc | inicio | caliente | 20 | 310 | 462 | 554 | 912 | 0 | 0 |
| pc | chat | fría | 20 | 896 | 923 | 976 | 991 | 0 | 0 |
| pc | chat | caliente | 20 | 210 | 260 | 895 | 941 | 0 | 0 |
| pc | salir de Perfiles | fría | 20 | 1430 | 1796 | 1843 | 1845 | — | 0 |
| pc | salir de Perfiles | caliente | 20 | 941 | 980 | 1066 | 1083 | — | 0 |
| pc | salir de un chat | fría | 15 | 818 | 1132 | 1212 | 1212 | — | 0 |
| pc | salir de un chat | caliente | 15 | 502 | 668 | 722 | 722 | — | 0 |
| celular | inicio | fría | 20 | 334 | 591 | 917 | 934 | 0 | 0 |
| celular | inicio | caliente | 20 | 191 | 277 | 520 | 524 | 0 | 0 |
| celular | chat | fría | 20 | 883 | 914 | 970 | 975 | 0 | 0 |
| celular | chat | caliente | 20 | 218 | 256 | 326 | 905 | 0 | 0 |
| celular | salir de Perfiles | fría | 20 | 1830 | 2258 | 2292 | 2306 | — | 0 |
| celular | salir de Perfiles | caliente | 20 | 895 | 919 | 950 | 988 | — | 0 |
| celular | salir de un chat | fría | 15 | 868 | 916 | 1016 | 1016 | — | 0 |
| celular | salir de un chat | caliente | 15 | 224 | 632 | 932 | 932 | — | 0 |
| frenado | inicio | fría | 20 | 1626 | 1652 | 1668 | 1670 | 0 | 0 |
| frenado | inicio | caliente | 20 | 780 | 809 | 831 | 859 | 0 | 0 |
| frenado | chat | fría | 20 | 1128 | 1154 | 1235 | 1258 | 0 | 0 |
| frenado | chat | caliente | 20 | 597 | 718 | 1052 | 1078 | 0 | 0 |
| frenado | salir de Perfiles | fría | 20 | 1065 | 1087 | 1120 | 1130 | — | 0 |
| frenado | salir de Perfiles | caliente | 20 | 605 | 664 | 1107 | 1159 | — | 0 |
| frenado | salir de un chat | fría | 15 | 1174 | 1193 | 1254 | 1254 | — | 0 |
| frenado | salir de un chat | caliente | 15 | 614 | 667 | 704 | 704 | — | 0 |

«Lentos» cuenta los que llegaron a la meta del plan: inicio 2,5 s y chat 1,5 s.

En `e3cfd94` las cifras de las tarjetas llegaban junto con los enlaces: la fila «inicio» vale también como tiempo de «cifras».

### Lo que falló al medir

- La primera corrida dio 30 «fallidos». Eran del script, no del panel: buscaba un quinto chat en una lista de cuatro. Por eso «salir de un chat» tiene 15 muestras y no 20, y de «chat» se sacaron las 30 fallas repetidas (los 20 tiempos de cada fila son reales). El script ya está corregido.
- No hubo respuestas 500, errores de pantalla ni actualizaciones de Perfiles con error.

### Lo que se vio además

- En el celular, el primer perfil casi nunca entra sin desplazar (2 de 40 cargas; frenado, 0 de 40): arriba van los accesos y las decisiones. El tiempo mide hasta que el enlace existe, no hasta que se ve.

## Qué se cambió (sobre esa versión)

| Punto | Qué hace ahora |
|---|---|
| Medir cada lectura (VEL-4) | Cada pedido de Perfiles deja una sola línea en el registro, con identificador, milisegundos por lectura y cuáles fallaron. |
| Consulta vencida (VEL-6) | Ya no se repetía; quedó comprobado con pruebas. |
| Un rubro lento (VEL-10) | Cada rubro se lee y se guarda por separado, con 5 s de tope por fuera de la memoria. Si no llega, se muestra lo último leído, con su hora. El tope es solo de Perfiles y su actualización: Resumen y el teléfono esperan la lectura entera al abrir. |
| Lo incompleto (VEL-9) | Las tarjetas y «esperan» se guardan 5 s. «Esta semana» todavía guarda los huecos 60 s (falta un cambio en `cartera-servidor.ts`). La pantalla conserva el dato anterior y dice de qué hora es. |
| Lo urgente primero | Nombre, logo y «Entrar al panel» de cada perfil aparecen antes que las cifras. |
| Derivar | Renueva las cifras del perfil sin esperar los 60 s. |

**Índices y base:** no se agregó ninguno ni hay migración: con los datos del laboratorio no se puede medir un plan de consulta que lo justifique.

**Límites conocidos:**

- Lo último leído vive en la memoria de cada instancia del servidor: una recién arrancada puede mostrar «sin dato» hasta que termine su primera lectura.
- El foco del teclado se conserva al cargar la pantalla; no se probó en un navegador con la versión compilada.

**El «después» no está medido:** el panel de laboratorio corre la versión anterior. Lo mide la dirección al volver a compilar. Ojo al comparar: «inicio» ahora termina cuando se puede elegir un perfil, y las cifras tienen su propia fila.

**En el registro del servidor:** buscá `"evento":"perfiles"`. Contá incidentes por `pedido`, no por renglón. El navegador recibe ese identificador en el encabezado `x-pedido`.

## Cómo se mide de nuevo

```bash
LAB_VERSION=<commit que corre el panel> node tests/laboratorio/medir-velocidad.cjs /tmp/despues.json
```

Tarda unos 10 minutos. Conviene correrlo con la máquina quieta.

Desde esta versión, una tarjeta con «—» cuenta como fallida en la fila «cifras».

## Qué no dice esta medición

- Es una máquina local con pocos datos: no predice los tiempos de producción. Sirve para comparar antes y después.
- Las metas del plan son un criterio, no una promesa. No hay medición de usuarios reales.
- «Fría» es el navegador sin nada guardado. Las memorias del servidor (20 a 60 s) no se vaciaron.
