# Ingeniería · aprendido

- 05/12: lo de Gemini sobre el panel repite cifras viejas del cerebro (tiempos del 20/11) y da por huérfanas pantallas que sí están enlazadas. Repasarlo siempre contra el código con `archivo:línea` y contra la última auditoría (`docs/oficina/`).
- 05/12: fallas de accesibilidad reales y abiertas: puestos de la Oficina 3D sin teclado (`src/components/cerebro/oficina-diorama.tsx:91`, `oficina-edificio-3d.tsx:511`), `canvas{outline:none}` en `src/app/cerebro/cerebro.css`, `<th>` sin `scope`. El modo «telefono» de `perfil-selector.tsx` es código muerto (la ruta redirige en `next.config.mjs:59`).
