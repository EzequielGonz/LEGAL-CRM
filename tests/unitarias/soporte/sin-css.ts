/** Importalo primero: deja cargar componentes que traen su hoja de estilo. */
import Module from "node:module";
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
