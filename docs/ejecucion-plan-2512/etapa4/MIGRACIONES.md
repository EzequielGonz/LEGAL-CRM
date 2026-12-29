# Etapa 4 · Chats: cambios en la base

| Número | Archivo | Para qué | Estado |
|---|---|---|---|
| 0734 | `../migraciones/0734_chat_envios_manuales.sql` | Que un mensaje escrito a mano no salga dos veces por doble clic, corte de red o reintento | **Aplicada el 26/12 06:44**, con su OK. Comprobada: vacía, con RLS, sin permisos públicos y con el freno de borrado |
| 0735 | — | Estaba reservada | No hizo falta |

## Sin la 0734

El chat funciona igual. La pantalla ya frena el doble clic y repite la misma clave al reintentar, pero el servidor no tiene dónde anotarla: si la red se corta justo al enviar y se reintenta, el mensaje puede salir dos veces.

## Aplicar

1. OK del dueño.
2. Correr el archivo entero, una vez. Se puede repetir sin error.
3. Comprobar que existe y que nadie la lee desde afuera:

```sql
select relrowsecurity from pg_class where oid = 'public.chat_envios_manuales'::regclass; -- true
select count(*) from information_schema.role_table_grants
 where table_name = 'chat_envios_manuales' and grantee in ('anon', 'authenticated');      -- 0
```

No cambia tablas que ya existen ni toca datos. No guarda el texto, el adjunto ni el teléfono.

## Volver atrás

Alcanza con volver al código anterior: la tabla queda sin uso. No se borra.
