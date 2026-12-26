# Ola 1 · Render del inicio 3D

- `.referencias/lit-room.html` (versión completa, local). Consulté el fotograma de portada y las secciones de geometría, materiales, cámara y acabado de la imagen. Tomé como referencia el encuadre del escritorio, la luz del monitor sobre la madera y la caída de luz en los bordes.
- `cerebro/OBJETIVO.md`, `ORDENES.md` (25 a 33) y `cerebro/plan-rector-2026-12-20.md` (sección 3 y ola 1-A). Criterios para la toma, la entrada al código y la continuidad con el panel del 22/11.
- `cerebro/diseno-panel.md` y el render existente en `src/components/inicio/` (base `2875e1ff`). Paleta nocturna, acentos dorados y tipografía del panel.

No usé videos externos ni la copia parcial de Lit Room. La referencia HTML y sus recursos incrustados quedan fuera del commit.


---

# Render Oficina = Edificio (codex/oficina-render)

# Ola 3 · Render de Oficina y Edificio

## Referencias locales consultadas

- **Night Garden Path** (`.referencias/night-garden-path.html`). Tomé del código la combinación de luz lunar fría y balizas cálidas, el color precalculado por vértice para la vegetación y la reducción de detalle en celular.
- **Office Designer & Seating Planner** (`.referencias/office-designer/index.html` y `app.js`). Consulté la estructura de puestos y áreas. Conservé la planta, los muebles y los pasillos del motor del panel.
- **Motor del panel** (`src/components/oficina/` y `src/components/cerebro/oficina-reel-mundo.tsx`). Reutilicé el acceso de la costanera, las posiciones de los autos, los materiales por piso y los modelos locales de Kenney y Quaternius.

## Criterios del proyecto

Seguí las órdenes 21 y 25 a 33 de `ORDENES.md`, `cerebro/OBJETIVO.md`, la sección 3 y la ola 3 de `cerebro/plan-rector-2026-12-20.md` y `cerebro/diseno-panel.md`.

Las referencias visuales se consultaron como código local. No se usaron videos, caras reales ni servicios externos. Queda para la revisión en pantalla comprobar el reingreso, el recorrido a pie y los bordes al cambiar de tamaño.
