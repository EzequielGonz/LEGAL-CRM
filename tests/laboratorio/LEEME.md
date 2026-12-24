# Laboratorio aislado

El panel entero en la máquina, con base local y datos inventados. No conoce Supabase, Meta, Gemini, Anthropic, Metricool ni Vercel: no puede mandar mensajes, publicar ni gastar.

| Paso | Comando | Qué hace |
|---|---|---|
| 1 | `bash tests/laboratorio/levantar.sh base` | Recrea la base `crm_pruebas` con las migraciones del repo y siembra 420 contactos inventados |
| 2 | `bash tests/laboratorio/levantar.sh api` | PostgREST y un «Supabase» de mentira en el puerto 54330 (dejarlo corriendo) |
| 3 | `bash tests/laboratorio/levantar.sh compilar` | Compila el panel; solo baja las tipografías |
| 4 | `bash tests/laboratorio/levantar.sh panel` | Panel en http://127.0.0.1:3100 (dejarlo corriendo) |
| 5 | `node tests/laboratorio/recorrer.cjs <carpeta> [filtro]` | Entra con el PIN, abre 18 pantallas en PC y celular, captura y mide |

- Hace falta PostgreSQL 16 en el puerto 55433 (`LAB_PG`) y el programa PostgREST (`LAB_POSTGREST`).
- El PIN `73195284` es inventado y solo sirve acá. El panel arranca con el entorno vacío: ninguna clave de la máquina le llega.
- `bloqueo.cjs` corta toda salida que no sea local y la anota en `/var/lib/crm-lab/salidas.log`. No cubre `dns.promises`.
- Si hay un `.env*.local` en la carpeta, Next lo lee: no usarlo con uno.
- Salud muestra rojos a propósito: no hay credenciales de Meta y el latido envejece a los 5 minutos.
- Opciones del recorrido: `LAB_COMPLETA=1` (página entera), `LAB_TEMA=light`, `LAB_ESPERA=3000`.
