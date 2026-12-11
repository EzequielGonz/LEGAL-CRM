# Mapa del código (Graphify, 11/12)

Grafo de conocimiento armado con [Graphify](https://github.com/Graphify-Labs/graphify), solo con el análisis de código (tree-sitter, sin IA y sin costo): `src/`, `supabase/` y, desde el 11/12, el motor de redes (`docs/redes/diario/motor/`, `publicar.py`, `validar_plan.py`). 7.173 nodos y 11.116 relaciones.

- `GRAPH_REPORT.md`: resumen por comunidades (qué módulos se tocan con cuáles). Leerlo antes de un cambio grande.
- `graph.json`: el grafo para consultar con `graphify path "A" "B"`, `graphify explain "X"`, `graphify query`.
- `graph.html`: vista interactiva (abrir local; no se publica en el panel porque muestra la estructura del código).

Cómo regenerarlo (lo hace Claude al cerrar una vuelta grande):

```bash
uv tool install graphifyy && graphify install
mkdir -p /tmp/grafo/docs/redes/diario && cp -r src supabase /tmp/grafo && cp -r docs/redes/diario/motor docs/redes/diario/*.py /tmp/grafo/docs/redes/diario/ && rm -rf /tmp/grafo/docs/redes/diario/motor/reel/{vendor,assets-cc0,fuentes,logos} && cd /tmp/grafo && graphify update .
cp graphify-out/{GRAPH_REPORT.md,graph.json,graph.html} <repo>/cerebro/mapa-codigo/
```

Uso para agentes: antes de buscar con grep, `graphify explain "motor.ts" --graph cerebro/mapa-codigo/graph.json` o `graphify path "jarvis" "catalogo.ts" --graph cerebro/mapa-codigo/graph.json`.
