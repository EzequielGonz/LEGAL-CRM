# Entrega · paquete «cifras» (05/12, revisado el 06/12)

Rama `p5/cifras`. Documento largo, pantalla por pantalla: [`../cifras.md`](../cifras.md).

**Estado:** especificado e implementado; probado solo en la copia (ver [`INFORME.md`](INFORME.md)). **No publicado ni habilitado.** Migraciones sin aplicar (ver [`MIGRACIONES.md`](MIGRACIONES.md)).

## Qué incluye

| Dónde se ve | Qué cambia |
|---|---|
| Menú lateral → Resumen (Hoy) | «Para decidir» arriba; «Responder a N» y «Derivar a N» abren una lista con exactamente N. Si una cifra no se pudo leer, queda una fila «No se pudo contar…» con su botón y nunca dice «Todo al día» |
| Resumen → «Responder» (`/hoy/responder`) | Lista única de quienes esperan: te escribieron o pidieron una persona, y nadie del equipo les contestó después |
| Perfiles, Resumen de todo, Activos, Chats, Salud, teléfono | Todas cuentan la misma lista. Si no se pudo leer: «—», nunca cero ni otra cuenta |
| Chats → filtro «Esperan» | Aviso de las personas que esperan y no tienen chat, con enlace a la lista completa |
| Ficha y chat → «Recordatorio» | Anotar con frases («martes 10 h», «a las 3», «dentro de 2 horas»), «Hecho», «Posponer» y «Archivar» con motivo |
| Cartel de campaña | Cuenta solo las fallas de esa campaña |
| Después de responder, mandar plantilla, apagar el bot, descartar o derivar | Las cifras se vuelven a leer (en la instancia que atendió el pedido) |

## Qué no incluye

- Medición de velocidad después del cambio (falta acceso a la Preview).
- Cambios de código en `/oportunidades` (solo un índice).
- La revisión manual de accesibilidad.
