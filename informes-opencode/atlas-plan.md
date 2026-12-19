SESION ses_d7e9b2ffeffea3BzFuryLNlzVa Atlas - UX y rendimiento 3D de LEGAL-CRM C:/Users/kevin/LEGAL-CRM-preview resultado: succeeded

TIPOS DE PARTES [["reasoning",3],["text",3],["tool",1]]

--- ├ÜLTIMA RESPUESTA (final):
Revis├® el plan contra los extractos provistos. Hay **3 omisiones importantes** y **2 ajustes de precisi├│n**:

---

### ÔØî Omisiones (agregar al plan)

| # | Qu├® falta | Por qu├® importa |
|---|-----------|-----------------|
| 11 | **Limpieza de las 21 hojas de estilo viejas** (gu├¡a ┬º8.1) | `estilo-2211.css` es la base ├║nica; las otras 20 se vac├¡an de a una (lo ├║til ÔåÆ base, resto ÔåÆ borrar). Sin esto, los tokens conviven con 319 `!important` y 518 colores sueltos. |
| 12 | **Atajos de teclado globales** (gu├¡a ┬º5) | `Ctrl+K/J/N`, `GÔåÆH/C/P/O`, `?`, `Esc` deben funcionar en **todas** las pantallas. `centro-trabajo.tsx` no los implementa; falta capa global (provider o layout) que los escuche y exponga tooltips `Ctrl K` en botones. |
| 13 | **`OrbitaCentral` y `prefers-reduced-motion`** | `centro-trabajo.tsx` renderiza `<OrbitaCentral />` en `central-intro`. Si tiene animaci├│n, viola ┬º6 (┬½reducir movimiento respetado┬╗). Hay que auditar ese componente y guardarlo con `useReducedMotion()`. |

---

### ÔÜá´©Å Ajustes de precisi├│n

| Punto | Qu├® cambi├® | Por qu├® |
|-------|------------|---------|
| 1 | Aclarar: `central-negocios` **es el slot** donde van las 4 tarjetas de perfil (Jur├¡dico, Coberturas, Autos, Marketing). La gu├¡a ┬º3: ┬½una tarjeta por perfil, t├¡tulo `--t-lg`, contenido, una acci├│n principal┬╗. | Hoy `CentroTrabajo` recibe `children` y lo mete en `central-negocios`; el plan no lo expl├¡cita y parece que hay que redise├▒ar las tarjetas tambi├®n. |
| 8 | Los tokens `--e-*` **ya existen parcialmente** en `estilo-2211.css` (`--e-oro`, `--e-oro-texto`, `--e-oro-suave`, `--e-aro`, `--e-aro-fuerte`, `--e-sombra`, `--e-brillo`). Faltan: `--e-fondo`, `--e-superficie`, `--e-superficie-2`, `--e-borde`, `--e-texto`, `--e-texto-2`, `--e-ok`, `--e-aviso`, `--e-error`, `--e-info`. | El plan dec├¡a ┬½definir paleta base┬╗, pero la gu├¡a dice ┬½tomar los valores que el panel ya usa┬╗. Hay que **extraer** los hex actuales de componentes y CSS, no inventar. |

---

### Plan corregido (13 puntos, mismo orden + 3 nuevos al final)

1. **Tokens + migraci├│n `CentroTrabajo`** (incluye `central-negocios` ÔåÆ tarjetas perfil con `--t-lg`, `--e-superficie`, gap 16px)
2. **Bot├│n: 3 variantes + 44px** (eliminar `fantasma`/`peligro`, `icono` ÔåÆ `terciario` cuadrado)
3. **Split `CentroTrabajo` en 3 subcomponentes** (`Manual`/`Asistido`/`Empresa`)
4. **Presupuesto 3D + calidades** (alta/media/baja, `prefers-reduced-motion`, matrices en `useMemo`)
5. **Ciudad 3D: geometr├¡as est├íticas + shader agua barato + culling**
6. **Unificar `Canvas` ├║nico en `/oficina`**
7. **Accesibilidad dura** (`aria-live`, `aria-describedby`, focus-trap, `prefers-reduced-motion` en `OrbitaCentral`)
8. **Contraste: extraer hex reales ÔåÆ tokens `--e-*` faltantes en `estilo-2211.css`** (medir con `wcag-contrast`)
9. **Regresi├│n visual: Storybook + Playwright pixelmatch (umbral 0.1%)**
10. **M├│vil: barra inferior 4 + ┬½M├ís┬╗, `central-vistas` scroll-snap, tablasÔåÆtarjetas, safe-area**
11. **Vaciar 20 CSS viejos ÔåÆ `estilo-2211.css`** (una por entrega, tope `!important` baja)
12. **Atajos globales + tooltips `Ctrl K`** (provider en layout, `?` abre modal lista)
13. **Auditar `OrbitaCentral` y guardar con `useReducedMotion()`**

---

┬┐Confirm├ís este plan de 13 puntos o quer├®s que quite/agrupe algo antes de pasar a implementaci├│n?
