# Archivo del Cerebro (no se usa; no se borra)

12/12 · Pedido del dueño: «la pantalla del cerebro tiene que ser wow, como un universo con muchísimas
animaciones, ese efecto ultra wow», y que muestre lo que el Cerebro decidió.

El universo (`universo-cerebro.tsx` + `universo-escena.tsx`) reemplazó a la «Vista animada» del 11/12
(el anillo de pantallas con la esfera de puntos). Lo que hacía el anillo sigue en la pantalla:

- Cada función con su cifra en vivo → la lista «Todas las funciones» (mismas anclas: #aprendido, #mapa…)
  y el panel lateral de cada astro, que lleva a su función.
- La esfera de puntos → el núcleo del universo.
- Prendida o apagada → vista «Universo» o «Lista» (se recuerda en el navegador).

Archivados acá, con sus importaciones apuntando a esta carpeta para que sigan compilando:

| Archivo | Era | Motivo |
|---|---|---|
| `vista-animada.tsx` | Interruptor y carga diferida del anillo | Lo reemplaza `universo-cerebro.tsx` |
| `centro-cerebro.tsx` | Anillo 3D de pantallas | Lo reemplaza el universo |
| `escena-cerebro.tsx` | Esfera de puntos (lienzo 2D) | Lo reemplaza el núcleo 3D |
| `bento-cerebro.tsx` | Carteles y círculos del anillo | Solo los usaba el anillo |
| `centro.css` | Estilos del anillo (`.cz-centro`) y de la barra de mando | El anillo ya no se usa; lo que sigue vivo (barra, avisos, enlaces) está en `src/app/cerebro/funcional.css` |

Para volver atrás: mover los archivos a `src/components/cerebro/` (y `centro.css` a `src/app/cerebro/`),
importar `VistaAnimada` en `cerebro-vista.tsx` y la hoja en `src/app/cerebro/page.tsx`.
