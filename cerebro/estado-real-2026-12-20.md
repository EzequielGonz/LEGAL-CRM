# Estado real comprobado en la base · 20/12/2026 (ola 0.4, solo lectura)

Fuente: Supabase `enhgkeqiqcuwafsedaza` (solo SELECT), leído ~09:00 UTC del 20/12. Sin claves ni datos de personas.

## 1) Firmas inválidas del webhook de Meta (`webhook_quarantine`, motivo `firma_invalida`)

| Cuenta/línea (id Meta que firma) | Últimas 24 h | Últimos 7 días | Última |
|---|---|---|---|
| 1472187242642262 (no está en `channels.config`; sin mapear a perfil) | 220 | 359 | 20/12 00:15 UTC |
| Sin cuenta identificable | 4 | 10 | 20/12 06:19 UTC |
| 1756679192480638 | 0 | 2 | 17/12 17:37 UTC |
| Total | 224 | 371 | |

- Además hay `error_procesamiento` en 1338803379313688 (rubro 1111…) 2 en 7 d y en 1387640714436905 (rubro 3333…) 1 en 24 h.
- Sin `WHATSAPP_MARKETING_APP_SECRET` (`src/lib/webhooks/security.ts`): la clave propia de Marketing solo se suma si están las cuatro variables (secreto, phone_number_id, WABA id y lote 100 % de esa línea). Sin ella, los lotes de Marketing se verifican solo con `META_APP_SECRET`/`META_APP_SECRETS`; si Marketing es otra app de Meta, su firma da `invalida` y el lote va a cuarentena sin procesarse (mensajes y estados de Marketing se pierden hasta revisarlos). Si no hubiera ningún secreto, el resultado es `sin_secreto`.
- Nota: `avisos_meta` dice que Marketing (app KOCOS MKT) tiene la cuenta suscripta pero "falta verificar la recepción". Coincide con el pico de firmas inválidas del 19-20/12.

## 2) Gemini y Claude

| Dato | Valor |
|---|---|
| Último 402 de Gemini (`agent_turn_logs`, error 402/crédito) | 11/12 10:41 UTC |
| Último uso OK de Gemini | 20/12 08:30 UTC (`enviado`) |
| Marca `ia_sin_credito` en `system_settings` | no existe (limpia) |
| Gemini, gasto de diciembre (`agent_turn_logs.costo_usd`) | USD 11,30 de 1.973 turnos (tope USD 30: 38 %) |
| Gemini en Oficina (`oficina_empresa_registro`) | USD 0,02 |
| Claude, gasto de diciembre (`claude_gasto`, 755 filas) | USD 120,16 contra tope USD 120: 100,1 %, superado por USD 0,16 |
| Último gasto de Claude registrado | 16/12 19:54 UTC |
| Topes guardados en `oficina_empresa_config` | Gemini USD 5, Claude USD 30 al mes (no coinciden con 30/120; ver abajo) |

Aviso: los topes de la empresa autónoma en la base (5 y 30) son otros que los USD 30/120 del pedido; la empresa está apagada (`encendida=false`).

## 3) Wasender (`wasender_lineas`)

| Línea | Perfil | Estado | Desde | Habilitada |
|---|---|---|---|---|
| Asesoria Vita - 2 | civil | logged_out | 14/12 | no |
| Asesoria Vita | civil | logged_out | 13/11 | no |
| Línea principal | agencia_0km | logged_out | 11/12 | no |
| LINEA - KOCOS MARKETING | marketing | logged_out | 16/11 | no |

Las 4 están desconectadas y deshabilitadas.

## 4) Amenazas legales y avisos de pago

| Tema | Abiertas | Desde |
|---|---|---|
| `incidences` tipo `amenaza_legal` abierta (Jurídico) | 6 | 18/11/2026 (la más nueva 18/12) |
| Eventos de estado con error 131042 (total histórico) | 200 | 20/10/2026; último 19/12 13:35 UTC; 2 en las últimas 24 h y 7 d |
| Campañas pausadas con motivo 131042/pago | 0 de 8 pausadas | las 8 pausas son del 27/10 en adelante, por otros motivos |

No hay forma en la base de marcar un 131042 como "abierto/cerrado": se informa el conteo de eventos.

## 5) Oficina y empresa autónoma

| Tabla | Filas | Último movimiento |
|---|---|---|
| `oficina_arranques` | 21 | 13/12 12:04 |
| `oficina_empresa_turnos` | 10 | 13/12 11:30 (origen cron, gasto 0) |
| `oficina_empresa_ejecuciones` | 1 | 13/12 09:31 |
| `oficina_empresa_registro` | 71 | 17/12 00:37 |
| `oficina_empresa_tareas` | 15 | 13/12 11:30 |
| `oficina_empresa_cargos` / pisos / roles / votos | 201 / 6 / 28 / 3 | cargos 12/12 |

Empresa autónoma `encendida=false`. Envíos de hoy (20/12, `empresa_arnes_linea_dia`) contra el tope de 100:

| Perfil | Hoy | Ayer (19/12) | Calidad línea |
|---|---|---|---|
| agencia_0km | 0 | 0 | sin dato |
| coberturas_medicas | 0 | 44 (11 bajas) | verde |
| juridico | 0 | 46 (36 con 131049) | verde |
| marketing | 0 | 50 | verde |

`empresa_arnes_acciones` no tiene filas de hoy.

## 6) Migraciones del repo que no figuran en `supabase_migrations.schema_migrations`

| Archivo | Estado real |
|---|---|
| `0717_presupuestos_reserva_envio` | NO aplicada (falta la columna `marketing_budgets.envio_reservado_at`) |
| `0691_cerebro_informe_cron` | NO aplicada (no existe el cron `cerebro-informe-semanal`; solo hay 2 jobs) |
| `0701_indices_velocidad_hoy`, `0707_indices_latido_y_fk` | índices existen (aplicadas a mano, sin registro) |
| `0713`, `0714`, `0715` | registradas como una sola, `0713_0715_marca_y_resultados` |
| `0712_empresa_autonoma` | registrada como `0712_empresa_autonoma_tablas` |
| `0001`-`0005`, `0100`-`0114`, `0199`-`0207`, `0300` | sin registro con ese nombre; las tablas existen (se aplicaron antes con otros nombres, p. ej. `etapa1_*`) |
| `no-aplicar/0666_penal_unificado_en_civil` | carpeta aparte, no corresponde aplicar |
