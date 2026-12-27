// Empaqueta la muestra de documentación. No accede al panel ni escribe la salida.
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(__dirname, '../../muestra-inicio');
const leer = (nombre, formato = 'utf8') => fs.readFileSync(path.join(base, nombre), formato);
const manrope = texto => texto.replace(/Inter Tight|Playfair Display/g, 'Manrope');

module.exports = function sala(css, fuente) {
  const html = leer('index.html');
  if (!/datos inventados/i.test(html) || !/datos inventados/i.test(leer('datos.js'))) {
    throw Error('Revisar la procedencia de la muestra de Inicio');
  }
  // Conserva el orden, la carga gradual y la ruta de recuperación al perder WebGL.
  function script(nombre) {
    let fuenteJS = manrope(leer(nombre));
    if (nombre === 'inicio.js') {
      // Si la aceleración está deshabilitada, entrar por la ruta de lista antes de importar la escena.
      const punto = "await parte('sala/escena.js')";
      if (!fuenteJS.includes(punto)) throw Error('Revisar la secuencia de carga de la sala');
      fuenteJS = fuenteJS.replace(punto,
        "const pruebaGL=document.createElement('canvas').getContext('webgl2');" +
        "if(!pruebaGL)throw Error('Vista sin aceleración');" +
        "pruebaGL.getExtension('WEBGL_lose_context')?.loseContext();" + punto);
      fuenteJS = fuenteJS.replace(/parte\(['"]((?:sala\/)?[\w-]+\.js)['"]\)/g, (_, archivo) => {
        const codigo = Buffer.from(manrope(leer(archivo))).toString('base64');
        return 'parte("data:text/javascript;charset=utf-8;base64,' + codigo + '")';
      });
    }
    return '<script>\n' + fuenteJS.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  }
  function estilos(_, nombre) {
    const reglas = manrope(leer(nombre)).replace(/url\(sala\/sala\.jpg\)/g,
      () => 'url(data:image/jpeg;base64,' + leer('sala/sala.jpg', 'base64') + ')');
    return '<style>' + reglas + '</style>';
  }
  const tipografia = '@font-face{font-family:Manrope;src:url(data:font/ttf;base64,' +
    fuente + ') format("truetype");font-weight:200 800;font-display:swap}';
  return html
    .replace(/<link\b[^>]*href="https:\/\/fonts\.(?:gstatic|googleapis)\.com[^"]*"[^>]*>/g, '')
    .replace(/<link rel="stylesheet" href="([\w-]+\.css)">/g, estilos)
    .replace(/<script src="((?:sala\/)?[\w-]+\.js)"><\/script>/g, (_, nombre) => script(nombre))
    .replace('</head>', () => '<style>' + tipografia + '\n' + css + '</style></head>');
};
