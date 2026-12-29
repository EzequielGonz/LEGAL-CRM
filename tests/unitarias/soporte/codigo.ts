/**
 * El código sin imports ni comentarios, para las pruebas que buscan una llamada en el texto de un archivo: así no la
 * cumple la línea del `import` ni un comentario que la nombra (o una llamada comentada). Usarlo solo con
 * `assert.match`: recorta de más antes que de menos, y con `doesNotMatch` eso aflojaría la prueba.
 */
export const soloCodigo = (texto: string) =>
  texto
    // El bloque tiene que abrir tras un espacio o un signo: así «image/*» dentro de un texto no cuenta.
    .replace(/(^|[\s{(,;=])\/\*[\s\S]*?\*\//g, "$1")
    .replace(/(^|\s)\/\/.*$/gm, "$1")
    .replace(/^import\s[^;]*?;[ \t]*$/gm, "");
