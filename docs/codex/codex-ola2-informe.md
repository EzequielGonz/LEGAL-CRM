# Ola 2 visual del panel

Base `3ff4262a` en `codex/ola2-visual`.

| Pantalla | Cambios |
|---|---|
| Hoy | Avisos planos con señal de estado, bloque de decisiones con mayor relieve y ayuda semanal separada de los enlaces. Grilla según el ancho disponible, detalle en toda la fila y acciones más livianas en la lista de personas. Revisé las cinco URL semanales y la apertura del detalle en Resultados. |
| Chats | Marco común, selección suave en filtros y chat activo, avatares neutros y vista previa de dos líneas con texto completo. Burbujas de persona, Admin e IA diferenciadas. Compositor flexible y fundido solo para mensajes incorporados al hilo. |
| Contactos | Recorrido de etapas con anillos quietos y raya cuando falta un dato. Selección de etapa separada de las casillas. Acciones de fila más livianas y barra de lote adherente en el flujo, con espacio para la última fila. La confirmación distingue las acciones de peligro. |
| Campañas | Método activo suave, tarjetas más planas, anillos quietos y enlaces de métricas con área de toque ampliada. El primario pasa a la confirmación al lanzar o reanudar. Los destinatarios se agrupan por persona en celular. |
| Resultados | Embudo que ajusta columnas al espacio, foco en el perímetro y etapa activa visible. Gráfico con círculo para respuestas, rombo para captados y barra para primeros mensajes. Se conserva la tabla accesible y el período pedido. |
| Perfiles | Bandas de marca con foco claro, logos en placa de 64 y cuerpo neutro. Cifras ajustadas al ancho de cada tarjeta y entrada simultánea de 300 ms por sesión. La entrada breve de Hoy se activa cuando la escena inicial 3D no corresponde. |

Los estilos nuevos están en `src/app/panel-base.css`. Las guardas siguen cubriendo tipografía, contraste y capas. Se documentaron en el verificador los cambios deliberados de cascada de Chats y Perfiles. La entrega quedó dentro del alcance visual de las órdenes 32 y 34.

## Controles

| Control | Resultado |
|---|---|
| `npm run typecheck` | Verde. |
| `npx tsc -p tests/tsconfig.json --noEmit` | Verde. |
| `npm run lint` | Verde, sin errores ni avisos de ESLint. |
| `npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts` | 2443 aprobadas, 0 fallos. |
| `node docs/archivo-css/verificar-selectores.mjs` | Verde, 0 clases usadas perdidas, 0 selectores perdidos sin explicación y 0 diferencias de cascada sin justificar. |
| `npm run build` | Verde. Compiló y generó 31 páginas estáticas. |

En Windows usé `npm.cmd` y `npx.cmd`, caché temporal y un ajuste local de arranque de `tsx` para la consulta de usuario bloqueada por el entorno. La suite leyó el archivo de órdenes con finales LF, sin diferencia de contenido para Git.

## Revisión pendiente en pantalla

La revisión de recorridos fue por código y pruebas automatizadas. El entorno contiene solo `.env.example`. Queda pendiente verificar en una sesión del panel los cuatro perfiles en claro y oscuro a 375, 768, 1280 y 1536, zoom al 200 %, teclado, tacto y movimiento reducido. También quedan pendientes los casos reales de teclado abierto, ficha superpuesta, selección de la última fila, estados de campañas y logo de respaldo.

## Entrega

Git rechazó el índice del worktree porque está fuera de la raíz escribible. El commit se creó en un repositorio local temporal con la misma base y se entrega como `codex-ola2.bundle` para que Claude lo importe. El bundle contiene el commit de esta entrega y requiere la base indicada. Se mantuvieron locales los dos documentos de entrada que ya estaban sin seguimiento.
