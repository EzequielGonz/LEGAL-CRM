# Cuarta vuelta de arreglos de la próxima tanda (26/12)

`proxima-tanda-arreglos-4-2612.patch`: un commit. Se aplica con `git am` después de `proxima-tanda-revision-codex-2612.patch`. **No está publicado ni encendido.** No trae migraciones.

Son los bordes que marcó Codex en su revisión del rescate, contrastados por Dirección.

| # | Qué pasaba | Cómo queda | Prueba (falla sin el arreglo) |
| --- | --- | --- | --- |
| 1 | Al volver de un corte de línea, si una persona tomaba el chat justo cuando se lo devolvía al bot, el chat dejaba de figurar esperando a esa persona | La segunda escritura exige que el bot lo siga teniendo | `integracion/lineas-qr-2612` |
| 2 | Un chat cerrado por el bot durante una pausa se respetaba en las pausas largas, pero no si el mensaje todavía estaba dentro de la hora | Se respeta en los dos casos | `integracion/bot-linea-y-pausa` |
| 3 | Quien estaba cerrado y volvía a escribir durante una pausa solo se avisaba al celular. Si ningún dispositivo recibe avisos, no se veía en ningún lado | Queda en Incidencias, como «Último mensaje sin respuesta». Si ya había tenido una, se reabre y conserva cómo se había resuelto | la misma |
| 4 | Con más de mil mensajes en una pausa, los primeros ya contestados tapaban a los que seguían esperando | Se lee de a páginas, hasta 10.000 | la misma |

## Controles, sobre la próxima tanda con los diez parches

| Control | Resultado |
| --- | --- |
| Unitarias | 5.379 bien, 0 fallas |
| Integración completa | 653 bien, 0 fallas |
| Tipos, estilo y compilación | bien |

El lote 5A entra encima sin conflictos y con los tipos bien. Sus pruebas no se repitieron con estos parches abajo.

## Orden completo sobre la tanda cerrada

`proxima-tanda` · `proxima-tanda-pruebas` · `silencio-ante-contestador` · `contestadores-ajuste` · `proxima-tanda-arreglos` · `-arreglos-2` · `-arreglos-3` · `proxima-tanda-captado-marketing` · `proxima-tanda-revision-codex` · `-arreglos-4` · `lote-05a-en-curso`
