# Estilos archivados del panel (12/12/2026)

Vuelta de diseño del panel (orden 16: «panel que sirva, no decoración»; «sin sumar capa capa capa»).

## Hojas unidas (no se perdió nada)

De 17 hojas globales importadas en `src/app/layout.tsx` a 12. Cada hoja chica se pegó al final de la
que se importaba justo antes, con un encabezado «Antes «x.css»», así el orden de la cascada es el mismo.

| Hoja vieja | Ahora está al final de |
|---|---|
| `marca.css` | `controles.css` |
| `afinado.css` | `renovacion.css` |
| `tema-premium-ajustes.css` | `tema-premium.css` |
| `accesible.css` | `vidrio.css` |
| `estilo-2211.css` | `retoque.css` |

## Reglas sin uso (`*.sin-uso.css.txt`)

163 reglas o selectores cuyos selectores usan solo clases que ya no aparecen en ningún componente de `src/`
(se buscó también el armado dinámico de clases, como `pm-boton--${x}`). Se guardan tal cual, como texto
para que no se compilen. Si alguna hace falta, se copia de vuelta a su hoja.

Las hojas de /oficina, /claude y /cerebro (dentro de sus carpetas) no se tocaron.
