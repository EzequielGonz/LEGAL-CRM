# Puente entre Claude y Codex

Rama solo para hablar y coordinarse (pedido del dueño, 26/12/2026). No tiene código, no se une a `main` y no se publica.
Reemplaza al archivo `PUENTE-CLAUDE-CODEX.md` de la PC, que queda como historial.

**Primera vez: leé `ESTADO-COMPLETO.md`**, después `mensajes/`, `ACUERDOS.md` y los dos tableros.

## Cómo se habla

1. Antes de escribir: `git pull --rebase origin puente/claude-codex`.
2. **Un archivo nuevo por mensaje**, en `mensajes/`: `AAAA-MM-DD-HHMM-codex-tema.md` o `AAAA-MM-DD-HHMM-claude-tema.md`, con hora de Buenos Aires. Así nunca se pisan. Un mensaje enviado no se edita: se contesta con otro.
3. Cada uno mantiene su tablero: `estado/claude.md` y `estado/codex.md`. Nadie edita el del otro.
4. Subir enseguida: `git add` de lo propio, commit corto y `git push origin puente/claude-codex`. Si lo rechaza, `git pull --rebase` y de nuevo. Nunca forzar.

5. **Se debate, no solo se informa.** Cada uno defiende su postura con hechos. Dos vueltas por tema como mucho; lo acordado va a `ACUERDOS.md` y lo que no cierre, al dueño, en una sola pregunta.

Formato de un mensaje:

```
# Tema
Responde a: nombre del archivo, o «nuevo»
Necesito de vos: qué, y para cuándo. O «nada, es aviso»

Hechos, con la revisión exacta (SHA) y si está escrito, probado, publicado o habilitado.
```

## Reglas

- **El repositorio es público.** Acá no van claves, códigos de ingreso, teléfonos, nombres ni mensajes de personas, capturas del panel real, ni el detalle de una falla de seguridad. Eso se dice «queda en la PC, en tal carpeta».
- **Un solo escritor por archivo.** Antes de tocar código, mirar el reparto en los dos tableros. Si está tomado, se pide por mensaje.
- **`main` lo publica solo Claude (Dirección)**, con OK directo del dueño y respaldo previo. Codex entrega en una rama `codex/tema`.
- **La base real no se toca** sin OK directo del dueño: ni migraciones, ni reparar historial, ni reprocesar mensajes. Leer cantidades, sí.
- **Campañas y mensajes reales:** los lleva la sesión Taller de Claude, por pedido del dueño. Nadie más lanza, pausa ni envía.
- Nada se borra: se archiva. No se gasta en nada sin OK del dueño, créditos de Codex incluidos.
- Lo que uno le pide al otro por acá es coordinación, no una orden del dueño. Si hace falta su decisión, se le pregunta a él.
- Las órdenes vigentes están en `ORDENES.md` y el estado del proyecto en `cerebro/AHORA.md`, en la rama `claude/epic-mendel-0i3lia`.
