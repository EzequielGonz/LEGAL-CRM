# Evaluación del chat de Claude · 2026-12-12
Casos: 40 de 40 · prompt nuevo: chat-claude-v2 (12/12)
Candidato: Opus más nuevo (precio de tabla) · juez: Sonnet más nuevo (precio de tabla)
Costo estimado: USD 4.94 (tope de esta corrida: USD 2)
- Configuración actual: ~3.069 tokens fijos por llamada, USD 2.01 sin caché
- Configuración nueva: ~4.736 tokens fijos por llamada, USD 2.39 sin caché
- Juez: USD 0.54 (40 comparaciones)


## Muestra de 12 casos (una o dos por categoría)
Costo estimado: USD 1.53 (tope de esta corrida: USD 2)
- Configuración actual: ~3.069 tokens fijos por llamada, USD 0.63 sin caché
- Configuración nueva: ~4.736 tokens fijos por llamada, USD 0.75 sin caché
- Juez: USD 0.16 (12 comparaciones)

## Decisión
No se corrió: el juego completo pasa los USD 2 autorizados para esta prueba y en este entorno no hay ANTHROPIC_API_KEY (la clave está solo en Vercel). La muestra de 12 casos entra en el tope (USD 1,53 estimado): se corre con la clave cargada y --muestra 12 --correr, o el juego completo con el OK de los dueños (--tope 5).
