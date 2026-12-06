# Informe · paquete «cifras»: qué se probó y qué no (06/12)

## Probado en la copia

| Prueba | Resultado |
|---|---|
| `npm run typecheck` y `npx tsc -p tests/tsconfig.json --noEmit` | Sin errores |
| `npm run lint` | Sin avisos |
| Pruebas unitarias (`tests/unitarias/*.test.ts`) | 1153 de 1153 pasan |

Pruebas del paquete: `cifras-unicas`, `recordatorios` (incluye «a las 3», «31/02», «29/02» de 2027 y 2028 y «dentro de 2 horas»), `velocidad-hoy` y `cifras-revision-0612` (los 9 puntos de la revisión de Ingeniería).

## No probado

| Qué | Por qué | Cómo cerrarlo |
|---|---|---|
| Velocidad «después» | Sin claves ni sesión en la copia | En la Preview, con 0681 y 0682 aplicadas: `BASE_URL=https://<preview>.vercel.app SESION='<cookie crm_sesion>' node tests/velocidad/medir.mjs`. Si Perfiles pasa de 3 s, cambiar la lista por una cuenta liviana |
| `/oportunidades` | Solo tiene un índice nuevo; nunca se midió | Mismo script, agregando la ruta |
| Datos reales (listas, recordatorios) | Sin acceso a la base; la tabla de recordatorios no existe hasta aplicar 0680 | Preview con la base (ojo: comparte base y líneas con producción) |
| Accesibilidad a mano | No hay navegador en la copia | Oscuro y claro, solo teclado, NVDA o VoiceOver, zoom al 200 %: Hoy, `/hoy/responder`, aviso de Chats, recordatorio con «Archivar» |
| `npm run build` | Pedido: no correrlo | Correrlo al integrar |

## Herramientas

Bash, git, TypeScript, ESLint y las pruebas de Node. Sin conectores, servicios pagos ni acceso a la base.
