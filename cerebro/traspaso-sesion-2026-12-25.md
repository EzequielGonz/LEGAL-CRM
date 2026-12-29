---
description: Traspaso del 25/12 07:40 AR a una sesión nueva. Manda sobre los traspasos anteriores. Qué quedó hecho, qué se cortó por el límite de uso y cómo se retoma.
actualizado: 2026-12-25
---

# Traspaso · 25/12 07:40 AR

**Pedido del dueño (07:28):** «carga todos los agentes y todo en lo que te quedaste, recupera todo lee todo junta todo, e inicia otra sesion nueva, aca». Antes: orden 37 (ejecutar el plan de Codex entero, automático, sin esperar a Codex).

## Dónde quedó

| Frente | Estado real |
|---|---|
| Ola 1 (11 equipos) | **Cortada por el límite de uso a los 10 minutos.** Solo habían leído: no escribieron código. Se relanza desde cero |
| Planos de las etapas 2 a 7 (8 arquitectos) | **Cortados igual.** No hay ningún plano escrito |
| Pruebas de integración | **Hecho:** 93 de 93 pasan (antes 70 de 90). Los tres revisores independientes no llegaron a correr |
| Falla real encontrada | **Arreglada:** quien agotaba el tercer contacto desde el 13/11 no aparecía en «Base para campaña manual» (`src/lib/seguimiento/panel.ts`). Sin publicar |
| Unitarias, tipos | 2.737 en verde, tipos en cero |
| OpenCode | Abre desde el disco E (terminó bien 02:36). Corredor prendido, 77 de 633 en la última lectura |
| Publicado en main | Nada. Main sigue en `5fee5e9a` |

## Cómo se retoma

1. `bash docs/ejecucion-plan-2512/flujos/preparar.sh` (herramientas y PostgreSQL) y el laboratorio con `tests/laboratorio/LEEME.md` (panel en el 3100, que usan los lotes `velocidad` y `laboratorio-recorridos`).
2. **Lanzar por tandas de 3 o 4 equipos, no 19 juntos.** Las tres corridas juntas gastaron unos 7,8 millones de tokens y agotaron el cupo de 5 horas sin dejar código. Workflow con `scriptPath` y `args: { solo: [...] }`:
   - Tanda A (`flujos/ola-1.js`): `recepcion`, `campanas-motor`, `entorno`, `laboratorio-base`
   - Tanda B: `campanas-previa`, `jarvis-nucleo`, `ingreso`, `velocidad`
   - Tanda C: `oficina-empresa`, `cerebro-memoria`, `laboratorio-recorridos`
   - Después `flujos/planos.js`, de a 3 o 4 bloques.
3. **Commit y push al cerrar cada tanda**, para que un corte no se lleve nada. Al integrar: cablear lo que venga en `fuera_de_lote`, tipos, unitarias, integración, estilo, compilación y recorrido del laboratorio.
4. Actualizar `cerebro/ejecucion-plan-codex.md`, `cerebro/AHORA.md` y el PR 119.

## Pendiente aparte

- Revisor independiente para las pruebas de integración al día y sumar la integración a los controles automáticos.
- **Evaluación de bots:** la evaluación usa por defecto un generador simulado, y con frases fijas un bot puede aprobar. Hay que exigir evaluación real antes de publicar. No se comprobó si hay algo publicado así. Es código, no entrenamiento (orden 32).
- «Principal (base común)» se ofrece en dos pantallas de agentes y el servidor lo rechaza; y el documento dice que la base común se edita desde Configuración, pero esa pantalla no existe.
- Copia privada en la nube (1,9 GB en `E:\Users\Kevin\CRM-Kevin\Nube\respaldo-crm`): falta que el dueño cree el repositorio privado. **Nunca subirla a este repositorio, que es público.**
- Repetir la copia de la carpeta de Codex cuando Codex esté cerrado. No borrar nada de C sin su OK.
- Segunda base vacía en la cuenta (21/12): puede sumar costo; sirve como base de ensayo de la preview.
- Integración: la base se rearma con `tests/integracion/preparar_base.sh` antes de cada corrida completa.

## Límites que siguen firmes

Nada pago; Codex no se lanza (gasta créditos hasta el 26/12 23:38 AR); main, Vercel y la base real solo con su OK; bots sin tocar (orden 32); campañas e interruptor del motor, solo él; 0666 no se aplica; el motor queda prendido y no se le vuelve a preguntar.
