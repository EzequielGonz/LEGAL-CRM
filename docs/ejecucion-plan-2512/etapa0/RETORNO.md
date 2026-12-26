# Etapa 0B.4 · Ensayo de vuelta atrás

## Resultado (25/12/2026, 08:55 AR, versión c7bc7f7)

Pasó, en el laboratorio. No se tocó Vercel ni la base de producción.

1. Versión buena recorrida: 36 pantallas (18 en PC y 18 en celular) sin fallas.
2. Copia de la base guardada y restaurada en otra base: 6740 filas en 75 tablas, todas iguales.
3. Versión fallada (la pantalla Contactos se rompe): el recorrido la detectó, Contactos pasó de 200 a 500 en PC y celular.
4. Vuelta a la versión buena en 10 segundos, sin compilar.
5. Navegación igual en las 36 pantallas.
6. Datos: ninguna fila perdida. Solo cambió lo propio de entrar (registro de accesos) y la tarea anotada.
7. La tarea anotada mientras estaba la versión fallada siguió pendiente después de volver.
8. Cero intentos de salida en las tres versiones.

Para repetirlo:

```bash
bash tests/laboratorio/ensayo-retorno.sh preparar   # una compilación
bash tests/laboratorio/ensayo-retorno.sh            # el ensayo; detalle en LAB_DIR/retorno/FECHA
```

## Pasos de retorno del proyecto

Antes de publicar:

1. Guardar el respaldo de main: etiqueta `respaldo/main-AAAAMMDD-HHMMSS` sobre la versión que está publicada. Comprobar que llegó al repositorio remoto.
2. Anotar el despliegue de producción vigente en Vercel, la configuración que cambia y las migraciones que entran.
3. Si hay migración: copia de los datos que toca y comprobar que la versión anterior anda con la base nueva.

Si la versión publicada falla (producción se toca con el OK del dueño):

1. Si la falla puede mandar mensajes o gastar, avisar primero para frenar los envíos. La pausa la decide el dueño.
2. En Vercel, volver al despliegue anterior que estaba bien (Instant Rollback o «Promote»).
3. Ojo: según Vercel, después de un rollback lo que subas a main no se publica solo hasta que vuelvas a promover un despliegue.
4. Dejar main igual a lo publicado con un commit que revierta (`git revert`). Sin reescribir la historia. El respaldo sirve para comparar.
5. La base no se vuelve atrás borrando: las migraciones se quedan. Lo cargado mientras tanto se conserva.
6. Comprobar: versión publicada, pantallas principales, tareas pendientes y errores de Vercel.

Volver el código atrás **no retira un mensaje enviado**, ni una publicación, ni un cobro. Eso se corrige aparte, caso por caso.

## Qué no probó el ensayo

- El recorrido mira la respuesta y los errores de consola, no el contenido: una pantalla que carga con un aviso de lectura fallida cuenta como buena.
- El rollback real de Vercel ni el respaldo de la base de producción.
- La compatibilidad de la versión anterior con una migración nueva: las dos versiones usaron la misma base.
- Una falla que dañe datos. La falla del ensayo rompe una pantalla y se mete en la compilación ya hecha, no en un commit.
