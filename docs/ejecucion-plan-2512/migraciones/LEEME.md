# Migraciones pendientes

Acá van las migraciones nuevas (0720 en adelante) **hasta que el dueño dé el OK para aplicarlas**. No van en `supabase/`.

- **Por qué:** Supabase crea una base de prueba, que puede cobrarse aparte, por cada pull request que cambie algo en `supabase/`. El dueño dejó esa opción prendida (25/12) y no autorizó ningún gasto.
- **Las pruebas las usan igual:** `tests/integracion/preparar_base.sh` aplica primero `supabase/migrations/` y después esta carpeta.
- **Cuando se aplique una,** con su OK: se aplica a mano, se comprueba en la base y el archivo pasa a `supabase/migrations/`. Pasarlo ahí por un pull request puede crear la base de prueba: antes se le avisa.
- Mismas reglas de siempre: repetibles, con RLS, sin permisos públicos y sin borrados.

| Migración | En la base real |
| --- | --- |
| 0720 a 0723 | Sin aplicar |
| 0746 (va después de la 0721) | Sin aplicar |
| 0724 | **Aplicada el 26/12 06:01** (orden 50). El archivo se queda acá para no crear una base de prueba paga |
| 0734 | **Aplicada el 26/12 06:44** (orden 54). El archivo se queda acá por lo mismo |

La 0724 y la 0734 se aplicaron a mano, así que **no figuran en el historial de Supabase** (ahí la última es la 0719). No es un pendiente. La 0724 se comprueba por los índices `contacts_rubro_persona_idx` y `opportunities_cifras_idx` y por las dos funciones; la 0734, por la tabla `chat_envios_manuales`.
