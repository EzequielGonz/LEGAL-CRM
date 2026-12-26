# Senior engineer · índice

| Slug | Qué es | Estado |
|---|---|---|
| `panel-trabajo-diario` | Revisión solo lectura de los flujos diarios de los dueños: responder, derivar, chats, Oficina, cambio de rubro, corte de crédito | Especificado (11/12). Falta implementar. |

## Principios que valen para todo el panel

- Cada acción diaria se resuelve en el lugar, con un toque. Si hace falta ir a otra pantalla, se vuelve sola al siguiente pendiente.
- La pantalla no promete lo que el servidor no confirmó: se revisa `res.ok` y, si falla, vuelve atrás.
- Lo automático va primero (DUENO.md). Lo que gasta se consulta (orden 3).
- Rubros separados: se muestran cifras por perfil y nunca listas mezcladas.
- Reglas de negocio en funciones puras de `src/lib/` con prueba unitaria antes de tocar la interfaz.
