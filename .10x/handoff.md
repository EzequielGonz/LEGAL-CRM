# Traspaso

## Actual · senior-engineer → SDE (11/12/2026)

Leer `.10x/decisions/senior-engineer/panel-trabajo-diario.md`: tabla H1–H12, enfoques y pruebas.

Orden sugerido y puntos de entrada:

1. **H7** `src/components/inbox/conversation-thread.tsx:226–234`, `toggleAi()`: revisar `res.ok` y volver atrás si falla.
2. **H6** `src/app/api/inbox/route.ts:94`: con `area=penal`, sumar `qualification_data->>rama = penal`, siempre dentro del perfil jurídico.
3. **H4-A** `src/components/oficina/tablero-tareas.tsx:32`: la pestaña inicial es «ok» si `colas.ok.length`. Sacarla a una función pura `pestanaInicial(colas)` con prueba.
4. **H1-A** `src/components/ficha/ficha-actions.tsx`:
   - (~89 `share`, ~255 derivar): botón «Pasar por WhatsApp» que reusa `buildShareText` (`src/lib/ficha.ts`) y hace POST `/api/oportunidades/[id]` con `{accion:"derivar", destinatario}`;
   - datalist con los destinatarios ya usados del rubro;
   - también en `src/components/resumen/lista-en-lugar.tsx:~133`.
5. **H3** `conversation-thread.tsx:405`:
   - `textarea` con `enterKeyHint="send"` y Shift+Enter;
   - «Enviar y siguiente» con `leerQuienesEsperan` del mismo perfil;
   - respuestas rápidas en `src/lib/` con prueba.
6. **H2**:
   - motivo «sin crédito» al pasar a persona en `src/lib/captacion/index.ts:340` (`solicitarAtencion`);
   - devolución en lote o automática solo sin mensaje humano posterior.
7. **H5** `src/components/menu-perfil.tsx:217/290`: selector con «N esperan» por perfil (solo cifras).

Cuidados:

- La Preview comparte la base con producción: probar con contactos de prueba.
- No mezclar rubros ni líneas Meta y Wasender.
- No hay migración salvo que H2 la necesite: `01xx`, repetible, con RLS y sin borrados.
- No se suben datos de prospectos a pruebas ni documentos.
- H4-C y H8 gastan: se consultan antes.

## Historial

(primer traspaso)
