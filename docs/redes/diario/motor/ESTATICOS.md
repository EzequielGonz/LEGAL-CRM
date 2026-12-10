# Motor de estáticos (carrusel, post e historias)

```bash
python3 docs/redes/diario/motor/estaticos.py <ruta>/plan.json [marca]
```

- `marca` es opcional (`vita`, `mkt`, `cob`, `autos`). Si no se pasa, genera las cuatro.
- Tarda unos 5 s por marca (9 piezas).
- Usa Python 3 y Node con Playwright y Chromium, que ya están instalados.
- Las fuentes son locales, en `recursos-estaticos/fuentes/`.

## Qué deja

| Dónde | Qué |
|---|---|
| `<carpeta del plan>/salida/` | Carrusel: `<id>-1.png … <id>-N.png` (1080×1350). Post: `<id>.png` (1080×1350). Historias: `<id>.png` (1080×1920). |
| `<carpeta del plan>/revision/` | `<marca>-telefono.png`, una hoja con todo a tamaño de celular, y `estaticos-informe.json`, con la escala, la variante y los avisos de cada pieza. |

Por consola sale una línea por marca, `OK` o la lista de avisos. **Código 2** significa que algún texto no entra: el motor lo avisa con «NO ENTRA… (acortá el texto)». Nunca corta texto ni suma láminas, porque `publicar.py` espera tantas imágenes como láminas.

## Campos del plan (por marca: `carrusel`, `post`, `historias`)

- **Texto:** `*palabra*` es el énfasis de la marca y `**palabra**` va en negrita.
- **Carrusel:** `{id, palabra, laminas:[…]}`.
  - La lámina 1 es siempre el gancho, con escena ilustrada.
  - La última es siempre el cierre: «Escribinos PALABRA al WhatsApp».
  - Cada lámina del medio lleva `recurso`:
    - `lista`: `cuerpo` con un ítem por renglón, o `items`. «Etiqueta: texto» pone la etiqueta en negrita.
    - `paso`: `numero` es opcional.
    - `contraste`: `cuerpo` con «mal\nbien», o `mal` y `bien`.
    - `dato`: `cifra`, `titulo`, `cuerpo` y `fuente`.
    - `frase`.
- **Post:** `{id, recurso, titulo, cuerpo, palabra}`. Cierra con «Escribinos PALABRA al WhatsApp» en una franja propia.
- **Historias:** `[{id, tipo, titulo, cuerpo, palabra}]`.
  - `tipo` puede ser `pregunta`, `mito` (con `veredicto` opcional, por defecto «Mito.»), `te-paso` o `dato`.
  - Respetan la zona segura: 250 px libres arriba y 280 px abajo.
  - Cierran con «Respondé esta historia con PALABRA».
- **Opcionales:**
  - `objeto` fuerza la ilustración: telegrama, contrato, recibo, celular, llave, auto, calendario, reloj, credencial, ticket, casco, gráfico, velocímetro, sobre, lupa o lista. Si no se indica, se elige por las palabras del texto.
  - `fondo` puede ser `osc` o `cla`.

## Revisión automática (sin mirar no se publica)

- **Ajuste por zona:** si un título no entra, se achica solo ese título. Si aun así no alcanza, la lista pasa a dos columnas o se saca la ilustración.
- **Ilustración:** se saca sola si un renglón la pisa.
- **Avisos:**
  - texto cortado, fuera de la pieza o de la zona segura;
  - textos encimados;
  - texto sobre una ilustración, el logo o el círculo de Marketing;
  - logo deformado;
  - contraste bajo, medido contra el fondo real: 4.5:1, o 3:1 en texto grande.

Antes de programar, mirá igual `revision/<marca>-telefono.png`.
