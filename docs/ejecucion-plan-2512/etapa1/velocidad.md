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

**En el registro del servidor:** buscá `"evento":"perfiles"`. Contá incidentes por `pedido`, no por renglón. El navegador recibe ese identificador en el encabezado `x-pedido`.

## Antes y después

Medido el 25/12/2026, 17:27 a 17:45 (AR), en la misma máquina y con la misma base: `e3cfd94` contra `88a76dd`, en tandas alternadas (antes, después, después, antes). 20 muestras por fila y versión, 0 fallidos, 0 errores y 0 salidas. No se compara con la línea de base de arriba: se midió a otra hora.

### Con un negocio lento (para esto se hizo el cambio)

Se demoró 12 s, a propósito y solo en la base de laboratorio, una lectura de Marketing. Dos vueltas por versión, en computadora.

| Qué | Antes | Después |
|---|---|---|
| Poder elegir un perfil | 12,2 y 12,5 s | **1,0 y 0,4 s** |
| Ver las cifras de los perfiles | 12,2 y 12,5 s | **5,6 y 5,2 s** |
| Tarjeta del negocio lento | completa, a los 12 s | con el dato anterior y su hora |

### Con la base sana: sin mejora clara

p50 y p75 en milisegundos, antes → después.

| Vista | Caché | Inicio p50 | Inicio p75 | Cifras p50 | Cifras p75 | Chat p95 |
|---|---|---|---|---|---|---|
| pc | fría | 248 → 261 | 520 → 472 | 327 → 390 | 608 → 536 | 898 → 910 |
| pc | caliente | 168 → 164 | 430 → 186 | 273 → 254 | 492 → 487 | 843 → 861 |
| celular | fría | 238 → 245 | 881 → 274 | 339 → 330 | 907 → 498 | 915 → 920 |
| celular | caliente | 158 → 167 | **192 → 407** | 200 → 254 | **246 → 457** | 868 → 870 |
| frenado | fría | 1645 → 1641 | **1667 → 1727** | 1914 → 1924 | **1956 → 2027** | 1232 → 1279 |
| frenado | caliente | 792 → 818 | **821 → 905** | 926 → 968 | **966 → 1048** | 684 → 717 |

- En negrita, los p75 de inicio y cifras que empeoraron. En el celular frenado son entre 60 y 84 ms; puede ser el costo de dibujar primero el esqueleto (no está comprobado).
- Los saltos grandes del p75, para bien y para mal, dependen de qué carga encuentra vencida la memoria de 30 s del servidor. No son una mejora ni una pérdida demostrada.
- Las dos metas del plan se cumplen en las dos versiones.
- «Salir de Perfiles» quedó igual (p75 en frío: pc 1780 → 1780, celular 2258 → 2263). Esa fila está inflada: el script espera que el botón deje de moverse antes de tocarlo, hasta 1,4 s más. Con un toque directo, la lista apareció en 0,84 y 0,87 s (2 pruebas, versión anterior).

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
